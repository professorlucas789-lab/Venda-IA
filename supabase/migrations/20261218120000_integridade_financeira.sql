-- VendaFlow AI · Contrato de integridade (docs/MVP-1-INTEGRIDADE.md) · Etapa A
-- Funções financeiras aditivas, só para o servidor (D-G6-1, D-G6-2, aprovadas a 18/12/2026).
--
-- O que esta migração faz (secções 3, 4, 5, 6.2–6.4 e 10.A do contrato):
--   1. Esquema `privado` (não exposto na Data API).
--   2. Colunas novas em `execucoes` (3.1) e o estado `por_reconciliar` (4.1).
--   3. Tabela `execucoes_eventos` (3.10): só acrescentar; o dono lê os seus eventos.
--   4. Funções financeiras: lógica `SECURITY DEFINER` em `privado`, entrada fina
--      `SECURITY INVOKER` em `public` (6.2). EXECUTE só para `service_role`.
--   5. Trigger que torna imutáveis as execuções em estado final (3.10, 4.3).
--
-- O que NÃO faz (etapas seguintes):
--   - não revoga nenhuma permissão existente (a etapa D retira a escrita ao navegador);
--   - não altera o código da aplicação (etapa B);
--   - não cria `entregavel_id` (MVP-1B) nem triggers de `atualizado_em` (etapa E).
--
-- Regras de segurança:
--   - todas as funções com `search_path = ''` e nomes qualificados;
--   - sem SQL dinâmico;
--   - cada função nova: REVOKE de PUBLIC, anon e authenticated antes de qualquer GRANT;
--   - `service_role` continua sem SELECT/INSERT/UPDATE/DELETE nas tabelas (6.5).
--
-- Aplicar primeiro e só no projeto de TESTES (vendaflow-testes). Reversão:
-- supabase/verificacao/A_integridade_financeira_reversao.sql

begin;

-- ---------------------------------------------------------------------------
-- 1. Esquema privado
-- ---------------------------------------------------------------------------
create schema privado;
comment on schema privado is 'VendaFlow AI: lógica financeira privilegiada. NÃO expor na Data API.';
revoke all on schema privado from public, anon, authenticated;
grant usage on schema privado to service_role;

-- ---------------------------------------------------------------------------
-- 2. Colunas novas e estado por_reconciliar em execucoes
-- ---------------------------------------------------------------------------
-- O default de chave_idempotencia é volátil: cada linha antiga recebe um UUID distinto.
-- As chamadas novas exigem chave explícita (reservar_execucao recusa chave nula).
alter table public.execucoes
  add column chave_idempotencia uuid not null default gen_random_uuid(),
  add column origem_custo text
    check (origem_custo is null or origem_custo in ('tokens_reportados', 'reserva_assumida', 'sem_custo')),
  add column pedido_anthropic_id text
    check (pedido_anthropic_id is null or char_length(pedido_anthropic_id) between 1 and 200),
  add column excedeu_reserva boolean not null default false,
  add column reconciliado_em timestamptz;

alter table public.execucoes
  add constraint execucoes_user_chave_idempotencia_key unique (user_id, chave_idempotencia);

alter table public.execucoes drop constraint execucoes_estado_check;
alter table public.execucoes
  add constraint execucoes_estado_check
  check (estado in ('pendente', 'em_curso', 'concluida', 'falhou', 'bloqueada_por_limite', 'por_reconciliar'));

comment on column public.execucoes.chave_idempotencia is 'Uma por clique do utilizador; única por utilizador (contrato de integridade 3.9).';
comment on column public.execucoes.origem_custo is 'De onde vem custo_estimado_usd: tokens_reportados, reserva_assumida ou sem_custo (3.1).';
comment on column public.execucoes.excedeu_reserva is 'Custo estimado acima do custo reservado (3.6).';

-- ---------------------------------------------------------------------------
-- 3. Histórico de auditoria
-- ---------------------------------------------------------------------------
create table public.execucoes_eventos (
  id bigint generated always as identity primary key,
  -- Sem cascata: uma execução com eventos não pode ser apagada sozinha. A cascata a partir
  -- de auth.users apaga execução e eventos na mesma instrução (NO ACTION verifica no fim).
  execucao_id uuid not null references public.execucoes (id),
  user_id uuid not null references auth.users (id) on delete cascade,
  evento text not null
    check (evento in ('reservada', 'bloqueada', 'iniciada', 'concluida', 'falhou', 'expirada', 'por_reconciliar', 'reconciliada')),
  estado_anterior text,
  estado_novo text not null,
  dados jsonb not null default '{}'::jsonb,
  ator text not null check (ator in ('servidor', 'expiracao', 'reconciliacao')),
  criado_em timestamptz not null default now()
);

comment on table public.execucoes_eventos is 'VendaFlow AI: histórico imutável das transições financeiras (contrato de integridade 3.10).';

create index execucoes_eventos_execucao_idx on public.execucoes_eventos (execucao_id, id);
create index execucoes_eventos_user_idx on public.execucoes_eventos (user_id, criado_em desc);

alter table public.execucoes_eventos enable row level security;

create policy "Dono lê os seus eventos"
  on public.execucoes_eventos for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.execucoes_eventos from public, anon, authenticated, service_role;
grant select on table public.execucoes_eventos to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Funções auxiliares (privadas; só o dono, postgres, as executa)
-- ---------------------------------------------------------------------------

-- Quanto uma execução conta para os limites (secção 3.5). Validade da reserva: 10 minutos.
create function privado.custo_que_conta(
  p_estado text,
  p_custo_estimado numeric,
  p_custo_previsto numeric,
  p_criado_em timestamptz
) returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select case p_estado
    when 'concluida' then p_custo_estimado
    when 'falhou' then p_custo_estimado
    when 'pendente' then
      case when pg_catalog.now() - p_criado_em > interval '10 minutes' then 0::numeric
           else greatest(p_custo_estimado, p_custo_previsto) end
    when 'em_curso' then greatest(p_custo_estimado, p_custo_previsto)
    when 'por_reconciliar' then greatest(p_custo_estimado, p_custo_previsto)
    else 0::numeric
  end
$$;

-- Valida um valor em USD: não nulo, não NaN, não negativo, finito e razoável.
-- Arredonda para cima a 6 casas (micro-dólares).
create function privado.validar_usd(p_valor numeric, p_nome text)
returns numeric
language plpgsql
immutable
security invoker
set search_path = ''
as $$
begin
  if p_valor is null or p_valor = 'NaN'::numeric or p_valor < 0 or p_valor > 1000 then
    raise exception 'valor_invalido: %', p_nome using errcode = '22023';
  end if;
  return pg_catalog.round(pg_catalog.ceil(p_valor * 1000000) / 1000000, 6);
end;
$$;

-- Formata USD como formatarUsd (src/lib/ia/custos.ts): 4 casas abaixo de $0,01, 2 casas no resto,
-- vírgula decimal. Mantém as mensagens iguais às de limites.ts.
create function privado.formatar_usd(p_valor numeric)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select '$' || pg_catalog.replace(
    case when p_valor > 0 and p_valor < 0.01
         then pg_catalog.to_char(pg_catalog.round(p_valor, 4), 'FM9999990.0000')
         else pg_catalog.to_char(pg_catalog.round(p_valor, 2), 'FM9999990.00') end,
    '.', ',')
$$;

-- Valida uma contagem de tokens: inteiro não negativo dentro do intervalo de integer.
create function privado.validar_tokens(p_valor numeric, p_nome text)
returns integer
language plpgsql
immutable
security invoker
set search_path = ''
as $$
begin
  if p_valor is null or p_valor = 'NaN'::numeric or p_valor < 0 or p_valor > 2147483647
     or p_valor <> pg_catalog.trunc(p_valor) then
    raise exception 'tokens_invalidos: %', p_nome using errcode = '22023';
  end if;
  return p_valor::integer;
end;
$$;

-- Teto de coerência (3.4): custo ≤ tokens × preço conservador ($10 / $50 por milhão).
create function privado.teto_custo(p_tokens_entrada integer, p_tokens_saida integer)
returns numeric
language sql
immutable
security invoker
set search_path = ''
as $$
  select pg_catalog.round(pg_catalog.ceil(p_tokens_entrada::numeric * 10 + p_tokens_saida::numeric * 50) / 1000000, 6)
$$;

-- Expiração (3.8): pendente > 10 min → falhou sem custo; em_curso > 10 min → por_reconciliar
-- com custo assumido = reserva inteira. Só é chamada dentro de reservar_execucao (com o bloqueio).
create function privado.expirar_reservas()
returns void
language sql
security invoker
set search_path = ''
as $$
  with expiradas as (
    update public.execucoes e
       set estado = 'falhou',
           custo_estimado_usd = 0,
           origem_custo = 'sem_custo',
           erro = coalesce(e.erro, 'Reserva expirada sem chamada à IA.'),
           concluido_em = pg_catalog.now(),
           atualizado_em = pg_catalog.now()
     where e.estado = 'pendente'
       and pg_catalog.now() - e.criado_em > interval '10 minutes'
    returning e.id, e.user_id
  )
  insert into public.execucoes_eventos (execucao_id, user_id, evento, estado_anterior, estado_novo, dados, ator)
  select x.id, x.user_id, 'expirada', 'pendente', 'falhou', '{"custo_contado": 0}'::jsonb, 'expiracao'
    from expiradas x;

  with suspensas as (
    update public.execucoes e
       set estado = 'por_reconciliar',
           custo_estimado_usd = greatest(e.custo_estimado_usd, e.custo_previsto_usd),
           origem_custo = 'reserva_assumida',
           atualizado_em = pg_catalog.now()
     where e.estado = 'em_curso'
       and pg_catalog.now() - e.criado_em > interval '10 minutes'
    returning e.id, e.user_id, e.custo_estimado_usd
  )
  insert into public.execucoes_eventos (execucao_id, user_id, evento, estado_anterior, estado_novo, dados, ator)
  select s.id, s.user_id, 'por_reconciliar', 'em_curso', 'por_reconciliar',
         pg_catalog.jsonb_build_object('custo_assumido', s.custo_estimado_usd), 'expiracao'
    from suspensas s;
$$;

-- ---------------------------------------------------------------------------
-- 5. Funções financeiras (lógica em privado, SECURITY DEFINER, dono postgres)
-- ---------------------------------------------------------------------------

-- Criar + reservar (3.3). Limites GLOBAIS (D-G6-2): $0,50 por execução, $5 por dia, $30 por mês,
-- dia e mês de Luanda. Chegar ao limite é permitido; passar, não. Ordem: execução, mês, dia
-- (igual a avaliarLimites em src/lib/ia/limites.ts).
create function privado.reservar_execucao(
  p_user_id uuid,
  p_agente text,
  p_tipo text,
  p_modelo text,
  p_custo_reservado numeric,
  p_chave_idempotencia uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  c_limite_execucao constant numeric := 0.50;
  c_limite_dia constant numeric := 5.00;
  c_limite_mes constant numeric := 30.00;
  v_reserva numeric;
  v_existente public.execucoes%rowtype;
  v_inicio_dia timestamptz;
  v_inicio_mes timestamptz;
  v_gasto_dia numeric;
  v_gasto_mes numeric;
  v_motivo text;
  v_mensagem text;
  v_id uuid;
begin
  if p_user_id is null or not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'utilizador_invalido' using errcode = '22023';
  end if;
  if p_chave_idempotencia is null then
    raise exception 'chave_idempotencia_obrigatoria' using errcode = '22023';
  end if;
  if p_agente is null or pg_catalog.char_length(p_agente) not between 1 and 60 then
    raise exception 'agente_invalido' using errcode = '22023';
  end if;
  if p_tipo is null or pg_catalog.char_length(p_tipo) not between 1 and 60 then
    raise exception 'tipo_invalido' using errcode = '22023';
  end if;
  if p_modelo is null or pg_catalog.char_length(p_modelo) not between 1 and 80 then
    raise exception 'modelo_invalido' using errcode = '22023';
  end if;
  v_reserva := privado.validar_usd(p_custo_reservado, 'custo_reservado');

  -- Uma reserva de cada vez (5.1). O bloqueio liberta-se no fim da transação.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('vendaflow:limites_ia', 0));

  -- Idempotência (3.9), verificada depois do bloqueio para cobrir pedidos simultâneos.
  select * into v_existente
    from public.execucoes e
   where e.user_id = p_user_id
     and e.chave_idempotencia = p_chave_idempotencia;
  if found then
    return pg_catalog.jsonb_build_object(
      'id', v_existente.id,
      'estado', v_existente.estado,
      'permitido', v_existente.estado <> 'bloqueada_por_limite',
      'motivo', null,
      'repetido', true
    );
  end if;

  perform privado.expirar_reservas();

  v_inicio_dia := pg_catalog.date_trunc('day', pg_catalog.now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda';
  v_inicio_mes := pg_catalog.date_trunc('month', pg_catalog.now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda';

  select
    coalesce(pg_catalog.sum(privado.custo_que_conta(e.estado, e.custo_estimado_usd, e.custo_previsto_usd, e.criado_em))
      filter (where e.criado_em >= v_inicio_dia), 0),
    coalesce(pg_catalog.sum(privado.custo_que_conta(e.estado, e.custo_estimado_usd, e.custo_previsto_usd, e.criado_em)), 0)
    into v_gasto_dia, v_gasto_mes
    from public.execucoes e
   where e.criado_em >= v_inicio_mes;

  if v_reserva > c_limite_execucao then
    v_motivo := 'execucao';
    v_mensagem := 'Este pedido pode custar até ' || privado.formatar_usd(v_reserva) || ', acima do limite de '
                  || privado.formatar_usd(c_limite_execucao) || ' por execução. Nada foi gasto.';
  elsif v_gasto_mes + v_reserva > c_limite_mes then
    v_motivo := 'mes';
    v_mensagem := 'Chegou ao limite de ' || privado.formatar_usd(c_limite_mes) || ' deste mês (já usou '
                  || privado.formatar_usd(v_gasto_mes) || '). Nada foi gasto. O limite renova no dia 1.';
  elsif v_gasto_dia + v_reserva > c_limite_dia then
    v_motivo := 'dia';
    v_mensagem := 'Chegou ao limite de ' || privado.formatar_usd(c_limite_dia) || ' de hoje (já usou '
                  || privado.formatar_usd(v_gasto_dia) || '). Nada foi gasto. Pode continuar amanhã.';
  end if;

  if v_motivo is not null then
    insert into public.execucoes (user_id, agente, tipo, estado, modelo, custo_previsto_usd, custo_estimado_usd,
                                  origem_custo, erro, chave_idempotencia, concluido_em)
    values (p_user_id, p_agente, p_tipo, 'bloqueada_por_limite', p_modelo, v_reserva, 0,
            'sem_custo', v_mensagem, p_chave_idempotencia, pg_catalog.now())
    returning id into v_id;

    insert into public.execucoes_eventos (execucao_id, user_id, evento, estado_anterior, estado_novo, dados, ator)
    values (v_id, p_user_id, 'bloqueada', null, 'bloqueada_por_limite',
            pg_catalog.jsonb_build_object('motivo', v_motivo, 'reserva', v_reserva, 'gasto_dia', v_gasto_dia, 'gasto_mes', v_gasto_mes),
            'servidor');

    return pg_catalog.jsonb_build_object(
      'id', v_id, 'estado', 'bloqueada_por_limite', 'permitido', false, 'motivo', v_motivo,
      'mensagem', v_mensagem, 'gasto_dia', v_gasto_dia, 'gasto_mes', v_gasto_mes, 'repetido', false
    );
  end if;

  insert into public.execucoes (user_id, agente, tipo, estado, modelo, custo_previsto_usd, custo_estimado_usd, chave_idempotencia)
  values (p_user_id, p_agente, p_tipo, 'pendente', p_modelo, v_reserva, 0, p_chave_idempotencia)
  returning id into v_id;

  insert into public.execucoes_eventos (execucao_id, user_id, evento, estado_anterior, estado_novo, dados, ator)
  values (v_id, p_user_id, 'reservada', null, 'pendente',
          pg_catalog.jsonb_build_object('reserva', v_reserva, 'gasto_dia', v_gasto_dia, 'gasto_mes', v_gasto_mes),
          'servidor');

  return pg_catalog.jsonb_build_object(
    'id', v_id, 'estado', 'pendente', 'permitido', true, 'motivo', null,
    'gasto_dia', v_gasto_dia, 'gasto_mes', v_gasto_mes, 'repetido', false
  );
end;
$$;

-- Iniciar (3.3): pendente → em_curso. Reserva expirada → falhou sem custo (nunca chamou a IA).
create function privado.iniciar_execucao(p_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v public.execucoes%rowtype;
begin
  if p_id is null or p_user_id is null then
    raise exception 'parametros_obrigatorios' using errcode = '22023';
  end if;

  select * into v from public.execucoes e where e.id = p_id and e.user_id = p_user_id for update;
  if not found then
    raise exception 'execucao_nao_encontrada' using errcode = 'P0002';
  end if;

  if v.estado <> 'pendente' then
    return pg_catalog.jsonb_build_object('ok', false, 'motivo', 'estado_invalido', 'estado', v.estado);
  end if;

  if pg_catalog.now() - v.criado_em > interval '10 minutes' then
    update public.execucoes e
       set estado = 'falhou', custo_estimado_usd = 0, origem_custo = 'sem_custo',
           erro = 'Reserva expirada sem chamada à IA.', concluido_em = pg_catalog.now(), atualizado_em = pg_catalog.now()
     where e.id = p_id;
    insert into public.execucoes_eventos (execucao_id, user_id, evento, estado_anterior, estado_novo, dados, ator)
    values (p_id, p_user_id, 'expirada', 'pendente', 'falhou', '{"custo_contado": 0}'::jsonb, 'expiracao');
    return pg_catalog.jsonb_build_object('ok', false, 'motivo', 'reserva_expirada', 'estado', 'falhou');
  end if;

  update public.execucoes e set estado = 'em_curso', atualizado_em = pg_catalog.now() where e.id = p_id;
  insert into public.execucoes_eventos (execucao_id, user_id, evento, estado_anterior, estado_novo, dados, ator)
  values (p_id, p_user_id, 'iniciada', 'pendente', 'em_curso', '{}'::jsonb, 'servidor');

  return pg_catalog.jsonb_build_object('ok', true, 'estado', 'em_curso');
end;
$$;

-- Concluir (3.3, 3.4, 3.6): em_curso → concluida, só uma vez.
create function privado.concluir_execucao(
  p_id uuid,
  p_user_id uuid,
  p_modelo text,
  p_tokens_entrada numeric,
  p_tokens_saida numeric,
  p_custo_estimado numeric,
  p_pedido_anthropic_id text
) returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v public.execucoes%rowtype;
  v_entrada integer;
  v_saida integer;
  v_custo numeric;
begin
  if p_id is null or p_user_id is null then
    raise exception 'parametros_obrigatorios' using errcode = '22023';
  end if;
  if p_modelo is null or pg_catalog.char_length(p_modelo) not between 1 and 80 then
    raise exception 'modelo_invalido' using errcode = '22023';
  end if;
  if p_pedido_anthropic_id is not null and pg_catalog.char_length(p_pedido_anthropic_id) not between 1 and 200 then
    raise exception 'pedido_anthropic_id_invalido' using errcode = '22023';
  end if;
  v_entrada := privado.validar_tokens(p_tokens_entrada, 'tokens_entrada');
  v_saida := privado.validar_tokens(p_tokens_saida, 'tokens_saida');
  v_custo := privado.validar_usd(p_custo_estimado, 'custo_estimado');
  if v_custo > privado.teto_custo(v_entrada, v_saida) then
    raise exception 'custo_incoerente_com_tokens' using errcode = '22023';
  end if;

  select * into v from public.execucoes e where e.id = p_id and e.user_id = p_user_id for update;
  if not found then
    raise exception 'execucao_nao_encontrada' using errcode = 'P0002';
  end if;

  if v.estado = 'concluida' then
    return pg_catalog.jsonb_build_object('ok', false, 'motivo', 'ja_concluida', 'estado', v.estado);
  end if;
  if v.estado <> 'em_curso' then
    return pg_catalog.jsonb_build_object('ok', false, 'motivo', 'estado_invalido', 'estado', v.estado);
  end if;

  update public.execucoes e
     set estado = 'concluida',
         modelo = p_modelo,
         tokens_entrada = v_entrada,
         tokens_saida = v_saida,
         custo_estimado_usd = v_custo,
         origem_custo = 'tokens_reportados',
         excedeu_reserva = v_custo > v.custo_previsto_usd,
         pedido_anthropic_id = p_pedido_anthropic_id,
         concluido_em = pg_catalog.now(),
         atualizado_em = pg_catalog.now()
   where e.id = p_id;

  insert into public.execucoes_eventos (execucao_id, user_id, evento, estado_anterior, estado_novo, dados, ator)
  values (p_id, p_user_id, 'concluida', 'em_curso', 'concluida',
          pg_catalog.jsonb_build_object('tokens_entrada', v_entrada, 'tokens_saida', v_saida, 'custo_estimado', v_custo,
                                        'custo_reservado', v.custo_previsto_usd, 'excedeu_reserva', v_custo > v.custo_previsto_usd),
          'servidor');

  return pg_catalog.jsonb_build_object('ok', true, 'estado', 'concluida', 'excedeu_reserva', v_custo > v.custo_previsto_usd);
end;
$$;

-- Falhar (3.3, 3.8). p_consumiu: 'nao' (erro antes de consumir), 'sim' (consumo conhecido,
-- exige tokens e custo) ou 'desconhecido' (→ por_reconciliar com a reserva inteira).
create function privado.falhar_execucao(
  p_id uuid,
  p_user_id uuid,
  p_erro text,
  p_consumiu text,
  p_tokens_entrada numeric default null,
  p_tokens_saida numeric default null,
  p_custo_estimado numeric default null,
  p_pedido_anthropic_id text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v public.execucoes%rowtype;
  v_entrada integer := 0;
  v_saida integer := 0;
  v_custo numeric := 0;
  v_assumido numeric;
begin
  if p_id is null or p_user_id is null then
    raise exception 'parametros_obrigatorios' using errcode = '22023';
  end if;
  if p_erro is null or pg_catalog.char_length(p_erro) not between 1 and 2000 then
    raise exception 'erro_invalido' using errcode = '22023';
  end if;
  if p_consumiu is null or p_consumiu not in ('sim', 'nao', 'desconhecido') then
    raise exception 'consumiu_invalido' using errcode = '22023';
  end if;
  if p_pedido_anthropic_id is not null and pg_catalog.char_length(p_pedido_anthropic_id) not between 1 and 200 then
    raise exception 'pedido_anthropic_id_invalido' using errcode = '22023';
  end if;
  if p_consumiu = 'sim' then
    v_entrada := privado.validar_tokens(p_tokens_entrada, 'tokens_entrada');
    v_saida := privado.validar_tokens(p_tokens_saida, 'tokens_saida');
    v_custo := privado.validar_usd(p_custo_estimado, 'custo_estimado');
    if v_custo > privado.teto_custo(v_entrada, v_saida) then
      raise exception 'custo_incoerente_com_tokens' using errcode = '22023';
    end if;
  end if;

  select * into v from public.execucoes e where e.id = p_id and e.user_id = p_user_id for update;
  if not found then
    raise exception 'execucao_nao_encontrada' using errcode = 'P0002';
  end if;

  if v.estado = 'pendente' then
    -- Um pendente nunca chamou a IA: só pode falhar sem consumo.
    if p_consumiu <> 'nao' then
      raise exception 'pendente_sem_consumo' using errcode = '22023';
    end if;
  elsif v.estado <> 'em_curso' then
    return pg_catalog.jsonb_build_object('ok', false, 'motivo', 'estado_invalido', 'estado', v.estado);
  end if;

  if p_consumiu = 'desconhecido' then
    v_assumido := greatest(v.custo_estimado_usd, v.custo_previsto_usd);
    update public.execucoes e
       set estado = 'por_reconciliar',
           custo_estimado_usd = v_assumido,
           origem_custo = 'reserva_assumida',
           erro = p_erro,
           pedido_anthropic_id = p_pedido_anthropic_id,
           atualizado_em = pg_catalog.now()
     where e.id = p_id;
    insert into public.execucoes_eventos (execucao_id, user_id, evento, estado_anterior, estado_novo, dados, ator)
    values (p_id, p_user_id, 'por_reconciliar', v.estado, 'por_reconciliar',
            pg_catalog.jsonb_build_object('custo_assumido', v_assumido, 'erro', p_erro), 'servidor');
    return pg_catalog.jsonb_build_object('ok', true, 'estado', 'por_reconciliar');
  end if;

  update public.execucoes e
     set estado = 'falhou',
         tokens_entrada = v_entrada,
         tokens_saida = v_saida,
         custo_estimado_usd = v_custo,
         origem_custo = case when p_consumiu = 'sim' then 'tokens_reportados' else 'sem_custo' end,
         excedeu_reserva = v_custo > v.custo_previsto_usd,
         erro = p_erro,
         pedido_anthropic_id = p_pedido_anthropic_id,
         concluido_em = pg_catalog.now(),
         atualizado_em = pg_catalog.now()
   where e.id = p_id;
  insert into public.execucoes_eventos (execucao_id, user_id, evento, estado_anterior, estado_novo, dados, ator)
  values (p_id, p_user_id, 'falhou', v.estado, 'falhou',
          pg_catalog.jsonb_build_object('consumiu', p_consumiu, 'tokens_entrada', v_entrada, 'tokens_saida', v_saida,
                                        'custo_estimado', v_custo, 'erro', p_erro),
          'servidor');
  return pg_catalog.jsonb_build_object('ok', true, 'estado', 'falhou');
end;
$$;

-- Reconciliar (3.3, 3.10): por_reconciliar → concluida | falhou, por ação do dono,
-- depois de consultar a consola da Anthropic. Outro dono ou outro estado → erro, nada muda.
create function privado.reconciliar_execucao(
  p_id uuid,
  p_user_id uuid,
  p_custo_confirmado numeric,
  p_estado_final text,
  p_nota text
) returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v public.execucoes%rowtype;
  v_custo numeric;
begin
  if p_id is null or p_user_id is null then
    raise exception 'parametros_obrigatorios' using errcode = '22023';
  end if;
  if p_estado_final is null or p_estado_final not in ('concluida', 'falhou') then
    raise exception 'estado_final_invalido' using errcode = '22023';
  end if;
  if p_nota is null or pg_catalog.char_length(p_nota) not between 1 and 1000 then
    raise exception 'nota_obrigatoria' using errcode = '22023';
  end if;
  v_custo := privado.validar_usd(p_custo_confirmado, 'custo_confirmado');

  select * into v from public.execucoes e where e.id = p_id and e.user_id = p_user_id for update;
  if not found then
    raise exception 'execucao_nao_encontrada' using errcode = 'P0002';
  end if;
  if v.estado <> 'por_reconciliar' then
    raise exception 'estado_invalido: %', v.estado using errcode = '55000';
  end if;

  update public.execucoes e
     set estado = p_estado_final,
         custo_estimado_usd = v_custo,
         origem_custo = case when v_custo > 0 then 'tokens_reportados' else 'sem_custo' end,
         excedeu_reserva = v_custo > v.custo_previsto_usd,
         reconciliado_em = pg_catalog.now(),
         concluido_em = pg_catalog.now(),
         atualizado_em = pg_catalog.now()
   where e.id = p_id;

  insert into public.execucoes_eventos (execucao_id, user_id, evento, estado_anterior, estado_novo, dados, ator)
  values (p_id, p_user_id, 'reconciliada', 'por_reconciliar', p_estado_final,
          pg_catalog.jsonb_build_object('custo_anterior', v.custo_estimado_usd, 'custo_confirmado', v_custo, 'nota', p_nota),
          'reconciliacao');

  return pg_catalog.jsonb_build_object('ok', true, 'estado', p_estado_final);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Pontos de entrada em public (SECURITY INVOKER): só chamam a função privada.
--    São os que a Data API serve por RPC, e só ao service_role.
-- ---------------------------------------------------------------------------
create function public.reservar_execucao(
  p_user_id uuid, p_agente text, p_tipo text, p_modelo text, p_custo_reservado numeric, p_chave_idempotencia uuid
) returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select privado.reservar_execucao(p_user_id, p_agente, p_tipo, p_modelo, p_custo_reservado, p_chave_idempotencia)
$$;

create function public.iniciar_execucao(p_id uuid, p_user_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select privado.iniciar_execucao(p_id, p_user_id)
$$;

create function public.concluir_execucao(
  p_id uuid, p_user_id uuid, p_modelo text, p_tokens_entrada numeric, p_tokens_saida numeric,
  p_custo_estimado numeric, p_pedido_anthropic_id text
) returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select privado.concluir_execucao(p_id, p_user_id, p_modelo, p_tokens_entrada, p_tokens_saida, p_custo_estimado, p_pedido_anthropic_id)
$$;

create function public.falhar_execucao(
  p_id uuid, p_user_id uuid, p_erro text, p_consumiu text,
  p_tokens_entrada numeric default null, p_tokens_saida numeric default null,
  p_custo_estimado numeric default null, p_pedido_anthropic_id text default null
) returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select privado.falhar_execucao(p_id, p_user_id, p_erro, p_consumiu, p_tokens_entrada, p_tokens_saida, p_custo_estimado, p_pedido_anthropic_id)
$$;

create function public.reconciliar_execucao(
  p_id uuid, p_user_id uuid, p_custo_confirmado numeric, p_estado_final text, p_nota text
) returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select privado.reconciliar_execucao(p_id, p_user_id, p_custo_confirmado, p_estado_final, p_nota)
$$;

-- ---------------------------------------------------------------------------
-- 7. Imutabilidade dos estados finais (3.10, 4.3)
-- ---------------------------------------------------------------------------
-- SECURITY INVOKER (por omissão, declarado): não depende de quem chama.
-- Recusa qualquer UPDATE a uma linha em estado final, venha de onde vier.
-- por_reconciliar não é final: só reconciliar_execucao o altera.
create function privado.impedir_alteracao_execucao_final()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.estado in ('concluida', 'falhou', 'bloqueada_por_limite') then
    raise exception 'execucao_final_imutavel' using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger execucoes_imutavel_se_final
  before update on public.execucoes
  for each row
  execute function privado.impedir_alteracao_execucao_final();

-- ---------------------------------------------------------------------------
-- 8. Permissões (matriz da secção 6.2). Primeiro revogar tudo; depois conceder o mínimo.
-- ---------------------------------------------------------------------------
revoke all on function privado.custo_que_conta(text, numeric, numeric, timestamptz) from public, anon, authenticated, service_role;
revoke all on function privado.validar_usd(numeric, text) from public, anon, authenticated, service_role;
revoke all on function privado.validar_tokens(numeric, text) from public, anon, authenticated, service_role;
revoke all on function privado.teto_custo(integer, integer) from public, anon, authenticated, service_role;
revoke all on function privado.formatar_usd(numeric) from public, anon, authenticated, service_role;
revoke all on function privado.expirar_reservas() from public, anon, authenticated, service_role;
revoke all on function privado.impedir_alteracao_execucao_final() from public, anon, authenticated, service_role;

revoke all on function privado.reservar_execucao(uuid, text, text, text, numeric, uuid) from public, anon, authenticated;
revoke all on function privado.iniciar_execucao(uuid, uuid) from public, anon, authenticated;
revoke all on function privado.concluir_execucao(uuid, uuid, text, numeric, numeric, numeric, text) from public, anon, authenticated;
revoke all on function privado.falhar_execucao(uuid, uuid, text, text, numeric, numeric, numeric, text) from public, anon, authenticated;
revoke all on function privado.reconciliar_execucao(uuid, uuid, numeric, text, text) from public, anon, authenticated;

revoke all on function public.reservar_execucao(uuid, text, text, text, numeric, uuid) from public, anon, authenticated;
revoke all on function public.iniciar_execucao(uuid, uuid) from public, anon, authenticated;
revoke all on function public.concluir_execucao(uuid, uuid, text, numeric, numeric, numeric, text) from public, anon, authenticated;
revoke all on function public.falhar_execucao(uuid, uuid, text, text, numeric, numeric, numeric, text) from public, anon, authenticated;
revoke all on function public.reconciliar_execucao(uuid, uuid, numeric, text, text) from public, anon, authenticated;

grant execute on function privado.reservar_execucao(uuid, text, text, text, numeric, uuid) to service_role;
grant execute on function privado.iniciar_execucao(uuid, uuid) to service_role;
grant execute on function privado.concluir_execucao(uuid, uuid, text, numeric, numeric, numeric, text) to service_role;
grant execute on function privado.falhar_execucao(uuid, uuid, text, text, numeric, numeric, numeric, text) to service_role;
grant execute on function privado.reconciliar_execucao(uuid, uuid, numeric, text, text) to service_role;

grant execute on function public.reservar_execucao(uuid, text, text, text, numeric, uuid) to service_role;
grant execute on function public.iniciar_execucao(uuid, uuid) to service_role;
grant execute on function public.concluir_execucao(uuid, uuid, text, numeric, numeric, numeric, text) to service_role;
grant execute on function public.falhar_execucao(uuid, uuid, text, text, numeric, numeric, numeric, text) to service_role;
grant execute on function public.reconciliar_execucao(uuid, uuid, numeric, text, text) to service_role;

commit;
