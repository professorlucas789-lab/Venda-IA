-- VendaFlow AI · Contrato de integridade, etapa E-b · Versões dos entregáveis e decisão humana
--
-- Estado: ENSAIO (critérios EBT0–EBT10, aprovados pelo PO a 20/12/2026). Primeiro na réplica local
-- e no vendaflow-testes; em PRODUÇÃO só com um plano próprio (EBP) e autorização à parte.
-- Decisões do PO (20/12/2026): D-EB-1 a (só esquema, transições, decisão e histórico; as funções
-- de escrita do servidor entram com o código da geração do MVP-1B); D-EB-2 a (`execucoes.entregavel_id`
-- adiado para a geração); D-EB-3 a ("Lembrar" dentro de `decidir_entregavel`); D-EB-4 a.
--
-- O que faz (contrato MVP-1A 2.2, 3.2, 3.3; contrato de integridade 6.2, 7.4):
--   1. `entregaveis`: colunas do esquema MVP-1B (grupo_id, motivo_versao, mercado, idioma, moeda,
--      chave_idempotencia, contexto_geracao), estado `falhou`, unicidades e uma geração em curso
--      por oferta;
--   2. trigger de transições `privado.entregaveis_transicao` (INVOKER): só as transições da 3.2,
--      versão viva, conteúdo imutável depois de gravado, limites de 3 correções e 2 tentativas;
--   3. tabela `decisoes_entregaveis` (histórico só de acrescentar; o dono só lê);
--   4. `decidir_entregavel` (lógica em `privado`, SECURITY DEFINER; entrada em `public`, INVOKER),
--      única função que `authenticated` executa.
--
-- Não altera: `produtos`, `ofertas`, `execucoes`, funções financeiras, `anon`, `service_role`
-- (que continua sem CRUD nas tabelas e sem EXECUTE em `decidir_entregavel`).
-- Linhas existentes em `entregaveis` (0 em produção a 20/12/2026): recebem grupo_id = id,
-- motivo_versao 'inicial', contexto AO/pt-AO/AOA e uma chave de idempotência nova.
-- Idempotente: pode ser repetida sem erro.
-- Reversão: supabase/verificacao/EB_entregaveis_decisoes_reversao.sql
-- Verificação: supabase/verificacao/EB_entregaveis_decisoes_verificacao.sql

begin;

set local lock_timeout = '5s';

-- ---------------------------------------------------------------------------
-- 1. `entregaveis`: esquema MVP-1B (contrato MVP-1A, 2.2)
-- ---------------------------------------------------------------------------
alter table public.entregaveis
  add column if not exists grupo_id uuid,
  add column if not exists motivo_versao text not null default 'inicial',
  add column if not exists mercado text not null default 'AO',
  add column if not exists idioma text not null default 'pt-AO',
  add column if not exists moeda text not null default 'AOA',
  add column if not exists chave_idempotencia uuid not null default gen_random_uuid(),
  add column if not exists contexto_geracao jsonb;

-- Linhas antigas: a 1.ª versão de um grupo tem grupo_id = id.
update public.entregaveis set grupo_id = id where grupo_id is null;
alter table public.entregaveis alter column grupo_id set not null;

alter table public.entregaveis drop constraint if exists entregaveis_motivo_versao_check;
alter table public.entregaveis add constraint entregaveis_motivo_versao_check
  check (motivo_versao in ('inicial', 'correcao', 'nova_tentativa'));

alter table public.entregaveis drop constraint if exists entregaveis_mercado_check;
alter table public.entregaveis add constraint entregaveis_mercado_check
  check (mercado ~ '^[A-Z]{2}$');

alter table public.entregaveis drop constraint if exists entregaveis_idioma_check;
alter table public.entregaveis add constraint entregaveis_idioma_check
  check (char_length(idioma) <= 35 and idioma ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$');

alter table public.entregaveis drop constraint if exists entregaveis_moeda_check;
alter table public.entregaveis add constraint entregaveis_moeda_check
  check (moeda ~ '^[A-Z]{3}$');

alter table public.entregaveis drop constraint if exists entregaveis_contexto_geracao_check;
alter table public.entregaveis add constraint entregaveis_contexto_geracao_check
  check (contexto_geracao is null or jsonb_typeof(contexto_geracao) = 'object');

-- Estado `falhou` (D-1A-5)
alter table public.entregaveis drop constraint if exists entregaveis_estado_check;
alter table public.entregaveis add constraint entregaveis_estado_check
  check (estado in ('rascunho', 'em_revisao', 'aguarda_aprovacao', 'aprovado', 'corrigir', 'rejeitado', 'falhou'));

-- A 1.ª versão é a única com motivo 'inicial' e versão 1
alter table public.entregaveis drop constraint if exists entregaveis_versao_inicial_check;
alter table public.entregaveis add constraint entregaveis_versao_inicial_check
  check ((motivo_versao = 'inicial') = (versao = 1 and grupo_id = id));

alter table public.entregaveis drop constraint if exists entregaveis_grupo_versao_key;
alter table public.entregaveis add constraint entregaveis_grupo_versao_key unique (grupo_id, versao);

alter table public.entregaveis drop constraint if exists entregaveis_user_chave_key;
alter table public.entregaveis add constraint entregaveis_user_chave_key unique (user_id, chave_idempotencia);

-- Uma geração em curso por oferta (contrato MVP-1A, 2.2 e 6.4)
create unique index if not exists entregaveis_uma_geracao_por_oferta
  on public.entregaveis (oferta_id)
  where estado in ('rascunho', 'em_revisao');

create index if not exists entregaveis_grupo_id_idx on public.entregaveis (grupo_id);

-- ---------------------------------------------------------------------------
-- 2. Trigger de transições (contrato MVP-1A, 3.2 e 3.3)
-- ---------------------------------------------------------------------------
-- SECURITY INVOKER, search_path vazio, sem EXECUTE para ninguém. Corre para qualquer papel
-- (também dentro das funções SECURITY DEFINER), por isso as regras valem para o servidor e para
-- a decisão humana. Erros: 55000 (transição ou estado inválido), 22023 (dados inválidos).
create or replace function privado.entregaveis_transicao()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_viva record;
  v_n_correcoes integer;
  v_n_tentativas integer;
  v_novo jsonb;
  v_antigo jsonb;
begin
  if tg_op = 'INSERT' then
    new.grupo_id := coalesce(new.grupo_id, new.id);

    if new.estado <> 'rascunho' then
      raise exception 'transicao_invalida: uma versão nasce em rascunho' using errcode = '55000';
    end if;
    if new.validado_preferencia then
      raise exception 'transicao_invalida: validado_preferencia só ao aprovar' using errcode = '55000';
    end if;

    if new.grupo_id = new.id then
      if new.versao <> 1 or new.motivo_versao <> 'inicial' then
        raise exception 'versao_invalida: a 1.ª versão é a versão 1, motivo inicial' using errcode = '22023';
      end if;
      return new;
    end if;

    -- Nova versão de um grupo existente: só a partir da versão viva em `corrigir` ou `falhou`.
    select e.* into v_viva
      from public.entregaveis e
     where e.grupo_id = new.grupo_id
     order by e.versao desc
     limit 1
     for update;
    if not found then
      raise exception 'grupo_inexistente' using errcode = '22023';
    end if;
    if v_viva.user_id <> new.user_id
       or v_viva.tipo <> new.tipo
       or v_viva.produto_id is distinct from new.produto_id
       or v_viva.oferta_id is distinct from new.oferta_id
       or v_viva.mercado <> new.mercado or v_viva.idioma <> new.idioma or v_viva.moeda <> new.moeda then
      raise exception 'versao_invalida: dono, tipo, produto, oferta e contexto iguais aos do grupo' using errcode = '22023';
    end if;
    if new.versao <> v_viva.versao + 1 then
      raise exception 'versao_invalida: esperada a versão %', v_viva.versao + 1 using errcode = '22023';
    end if;

    select count(*) filter (where e.motivo_versao = 'correcao'),
           count(*) filter (where e.motivo_versao = 'nova_tentativa')
      into v_n_correcoes, v_n_tentativas
      from public.entregaveis e
     where e.grupo_id = new.grupo_id;

    if new.motivo_versao = 'correcao' then
      if v_viva.estado <> 'corrigir' then
        raise exception 'transicao_invalida: correção só a partir de corrigir' using errcode = '55000';
      end if;
      if v_n_correcoes >= 3 then
        raise exception 'limite_correcoes: já usou as 3 correções' using errcode = '55000';
      end if;
    elsif new.motivo_versao = 'nova_tentativa' then
      if v_viva.estado <> 'falhou' then
        raise exception 'transicao_invalida: nova tentativa só a partir de falhou' using errcode = '55000';
      end if;
      if v_n_tentativas >= 2 then
        raise exception 'limite_tentativas: já usou as 2 novas tentativas' using errcode = '55000';
      end if;
    else
      raise exception 'versao_invalida: motivo inicial só na 1.ª versão' using errcode = '22023';
    end if;
    return new;
  end if;

  -- UPDATE ------------------------------------------------------------------
  -- Campos de identidade e contexto: nunca mudam.
  if new.id <> old.id or new.user_id <> old.user_id or new.grupo_id <> old.grupo_id
     or new.versao <> old.versao or new.motivo_versao <> old.motivo_versao or new.tipo <> old.tipo
     or new.produto_id is distinct from old.produto_id or new.oferta_id is distinct from old.oferta_id
     or new.mercado <> old.mercado or new.idioma <> old.idioma or new.moeda <> old.moeda
     or new.chave_idempotencia <> old.chave_idempotencia or new.criado_em <> old.criado_em then
    raise exception 'campo_imutavel: identidade e contexto da versão não mudam' using errcode = '55000';
  end if;

  -- Estados finais: nada muda (exceto a ligação à execução, posta a null em cascata).
  if old.estado in ('aprovado', 'rejeitado') then
    v_novo := to_jsonb(new) - 'atualizado_em' - 'execucao_id';
    v_antigo := to_jsonb(old) - 'atualizado_em' - 'execucao_id';
    if v_novo <> v_antigo then
      raise exception 'estado_final_imutavel: %', old.estado using errcode = '55000';
    end if;
    return new;
  end if;

  -- Conteúdo e contexto de geração: só se gravam em `rascunho`; depois ficam imutáveis.
  if (new.conteudo is distinct from old.conteudo or new.contexto_geracao is distinct from old.contexto_geracao)
     and old.estado <> 'rascunho' then
    raise exception 'campo_imutavel: conteúdo gravado não muda' using errcode = '55000';
  end if;

  if new.validado_preferencia and new.estado <> 'aprovado' then
    raise exception 'transicao_invalida: validado_preferencia só ao aprovar' using errcode = '55000';
  end if;

  if new.estado is distinct from old.estado then
    -- Só a versão viva muda de estado.
    if exists (select 1 from public.entregaveis e where e.grupo_id = old.grupo_id and e.versao > old.versao) then
      raise exception 'versao_nao_viva' using errcode = '55000';
    end if;

    if not ((old.estado, new.estado) in (
              ('rascunho', 'em_revisao'), ('rascunho', 'falhou'),
              ('em_revisao', 'aguarda_aprovacao'), ('em_revisao', 'corrigir'), ('em_revisao', 'falhou'),
              ('aguarda_aprovacao', 'aprovado'), ('aguarda_aprovacao', 'corrigir'),
              ('aguarda_aprovacao', 'rejeitado'), ('corrigir', 'rejeitado'))) then
      raise exception 'transicao_invalida: % → %', old.estado, new.estado using errcode = '55000';
    end if;

    if new.estado = 'em_revisao' and new.conteudo = '{}'::jsonb then
      raise exception 'transicao_invalida: em_revisao exige conteúdo' using errcode = '55000';
    end if;
    if new.estado = 'aguarda_aprovacao'
       and not (new.parecer_revisor ->> 'resultado' = 'aprovado' and new.validado_tecnica) then
      raise exception 'transicao_invalida: aguarda_aprovacao exige parecer aprovado' using errcode = '55000';
    end if;
    if old.estado = 'em_revisao' and new.estado = 'corrigir'
       and coalesce(new.parecer_revisor ->> 'resultado', '') <> 'reprovado' then
      raise exception 'transicao_invalida: o Revisor só manda corrigir com parecer reprovado' using errcode = '55000';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function privado.entregaveis_transicao() from public, anon, authenticated, service_role;

drop trigger if exists entregaveis_transicao on public.entregaveis;
create trigger entregaveis_transicao
  before insert or update on public.entregaveis
  for each row execute function privado.entregaveis_transicao();

-- ---------------------------------------------------------------------------
-- 3. `decisoes_entregaveis`: histórico só de acrescentar (7.4)
-- ---------------------------------------------------------------------------
-- Apagada só em cascata (conta apagada, ou entregável apagado ao apagar a oferta ou o produto,
-- contrato MVP-1A 3.3). `preferencia_id` sem chave estrangeira: o dono pode apagar a preferência
-- e o histórico mantém o id.
create table if not exists public.decisoes_entregaveis (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entregavel_id uuid not null references public.entregaveis (id) on delete cascade,
  grupo_id uuid not null,
  versao integer not null check (versao >= 1),
  decisao text not null check (decisao in ('aprovar', 'corrigir', 'rejeitar')),
  estado_anterior text not null,
  estado_novo text not null,
  comentario text check (comentario is null or char_length(comentario) between 1 and 1000),
  lembrar boolean not null default false,
  preferencia_id uuid,
  chave_idempotencia uuid not null,
  criado_em timestamptz not null default now(),
  constraint decisoes_entregaveis_user_chave_key unique (user_id, chave_idempotencia),
  constraint decisoes_entregaveis_comentario_exigido
    check (decisao = 'aprovar' or comentario is not null),
  constraint decisoes_entregaveis_lembrar_exige_preferencia
    check (lembrar = (preferencia_id is not null))
);

create index if not exists decisoes_entregaveis_entregavel_id_idx on public.decisoes_entregaveis (entregavel_id);
create index if not exists decisoes_entregaveis_user_id_idx on public.decisoes_entregaveis (user_id);

alter table public.decisoes_entregaveis enable row level security;

drop policy if exists "Dono lê as suas decisões" on public.decisoes_entregaveis;
create policy "Dono lê as suas decisões" on public.decisoes_entregaveis
  for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.decisoes_entregaveis from public, anon, authenticated, service_role;
grant select on table public.decisoes_entregaveis to authenticated;

-- Ninguém altera uma decisão (nem o caminho privilegiado).
create or replace function privado.impedir_alteracao_decisao()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'decisao_imutavel' using errcode = '55000';
end;
$$;

revoke all on function privado.impedir_alteracao_decisao() from public, anon, authenticated, service_role;

drop trigger if exists decisoes_entregaveis_imutavel on public.decisoes_entregaveis;
create trigger decisoes_entregaveis_imutavel
  before update on public.decisoes_entregaveis
  for each row execute function privado.impedir_alteracao_decisao();

-- ---------------------------------------------------------------------------
-- 4. `decidir_entregavel` (7.4)
-- ---------------------------------------------------------------------------
-- A identidade vem de auth.uid() (claims da sessão); não há parâmetro user_id.
-- Nunca escreve validado_tecnica, validado_comercial, parecer_revisor nem origem 'sistema'.
-- Erros: 42501 sem sessão; P0002 entregável inexistente ou de outro dono (mesma mensagem);
-- 22023 dados inválidos; 55000 transição, versão ou limite.
create or replace function privado.decidir_entregavel(
  p_id uuid,
  p_decisao text,
  p_comentario text,
  p_chave_idempotencia uuid,
  p_lembrar boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v_uid uuid := auth.uid();
  v_comentario text := nullif(btrim(coalesce(p_comentario, '')), '');
  v_lembrar boolean := coalesce(p_lembrar, false);
  v_e public.entregaveis%rowtype;
  v_d public.decisoes_entregaveis%rowtype;
  v_estado_novo text;
  v_n_correcoes integer;
  v_pref uuid;
begin
  if v_uid is null then
    raise exception 'sem_sessao' using errcode = '42501';
  end if;
  if p_id is null or p_chave_idempotencia is null or p_decisao is null then
    raise exception 'parametros_obrigatorios' using errcode = '22023';
  end if;
  if p_decisao not in ('aprovar', 'corrigir', 'rejeitar') then
    raise exception 'decisao_invalida' using errcode = '22023';
  end if;
  if v_comentario is not null and char_length(v_comentario) > 1000 then
    raise exception 'comentario_longo: máximo 1000 caracteres' using errcode = '22023';
  end if;
  if p_decisao in ('corrigir', 'rejeitar') and v_comentario is null then
    raise exception 'comentario_obrigatorio' using errcode = '22023';
  end if;
  if v_lembrar and p_decisao = 'aprovar' then
    raise exception 'lembrar_invalido: só ao corrigir ou rejeitar' using errcode = '22023';
  end if;

  -- Serializa as decisões do mesmo utilizador com a mesma chave.
  perform pg_advisory_xact_lock(hashtextextended('decidir_entregavel:' || v_uid::text || ':' || p_chave_idempotencia::text, 0));

  select d.* into v_d from public.decisoes_entregaveis d
   where d.user_id = v_uid and d.chave_idempotencia = p_chave_idempotencia;
  if found then
    if v_d.entregavel_id <> p_id or v_d.decisao <> p_decisao then
      raise exception 'chave_idempotencia_reutilizada' using errcode = '22023';
    end if;
    return jsonb_build_object(
      'decisao_id', v_d.id, 'entregavel_id', v_d.entregavel_id, 'decisao', v_d.decisao,
      'estado_anterior', v_d.estado_anterior, 'estado_novo', v_d.estado_novo,
      'preferencia_id', v_d.preferencia_id, 'repetida', true);
  end if;

  select e.* into v_e from public.entregaveis e
   where e.id = p_id and e.user_id = v_uid
   for update;
  if not found then
    raise exception 'entregavel_nao_encontrado' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.entregaveis e where e.grupo_id = v_e.grupo_id and e.versao > v_e.versao) then
    raise exception 'versao_nao_viva: só a versão mais recente aceita decisões' using errcode = '55000';
  end if;

  if p_decisao = 'aprovar' then
    if v_e.estado <> 'aguarda_aprovacao' then
      raise exception 'transicao_invalida: aprovar só em aguarda_aprovacao' using errcode = '55000';
    end if;
    if not (v_e.parecer_revisor ->> 'resultado' = 'aprovado' and v_e.validado_tecnica) then
      raise exception 'revisor_reprovou: sem parecer aprovado do Revisor' using errcode = '55000';
    end if;
    v_estado_novo := 'aprovado';
  elsif p_decisao = 'corrigir' then
    if v_e.estado <> 'aguarda_aprovacao' then
      raise exception 'transicao_invalida: corrigir só em aguarda_aprovacao' using errcode = '55000';
    end if;
    select count(*) into v_n_correcoes from public.entregaveis e
     where e.grupo_id = v_e.grupo_id and e.motivo_versao = 'correcao';
    if v_n_correcoes >= 3 then
      raise exception 'limite_correcoes: já usou as 3 correções; aprove ou rejeite' using errcode = '55000';
    end if;
    v_estado_novo := 'corrigir';
  else
    if v_e.estado not in ('aguarda_aprovacao', 'corrigir') then
      raise exception 'transicao_invalida: rejeitar só em aguarda_aprovacao ou corrigir' using errcode = '55000';
    end if;
    v_estado_novo := 'rejeitado';
  end if;

  update public.entregaveis
     set estado = v_estado_novo,
         comentario = case when p_decisao = 'aprovar' then comentario else v_comentario end,
         validado_preferencia = (p_decisao = 'aprovar') or validado_preferencia
   where id = v_e.id;

  if v_lembrar then
    insert into public.preferencias (user_id, texto, ambito, origem, validado_preferencia)
    values (v_uid, v_comentario, 'copy', 'correcao', true)
    returning id into v_pref;
  end if;

  insert into public.decisoes_entregaveis (
    user_id, entregavel_id, grupo_id, versao, decisao, estado_anterior, estado_novo,
    comentario, lembrar, preferencia_id, chave_idempotencia)
  values (
    v_uid, v_e.id, v_e.grupo_id, v_e.versao, p_decisao, v_e.estado, v_estado_novo,
    v_comentario, v_lembrar, v_pref, p_chave_idempotencia)
  returning * into v_d;

  return jsonb_build_object(
    'decisao_id', v_d.id, 'entregavel_id', v_d.entregavel_id, 'decisao', v_d.decisao,
    'estado_anterior', v_d.estado_anterior, 'estado_novo', v_d.estado_novo,
    'preferencia_id', v_d.preferencia_id, 'repetida', false);
end;
$$;

create or replace function public.decidir_entregavel(
  p_id uuid,
  p_decisao text,
  p_comentario text,
  p_chave_idempotencia uuid,
  p_lembrar boolean default false
) returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select privado.decidir_entregavel(p_id, p_decisao, p_comentario, p_chave_idempotencia, p_lembrar)
$$;

-- ---------------------------------------------------------------------------
-- 5. Permissões (matriz da 6.2): primeiro revogar; depois só o mínimo.
-- ---------------------------------------------------------------------------
revoke all on function privado.decidir_entregavel(uuid, text, text, uuid, boolean) from public, anon, authenticated, service_role;
revoke all on function public.decidir_entregavel(uuid, text, text, uuid, boolean) from public, anon, authenticated, service_role;

grant usage on schema privado to authenticated;
grant execute on function privado.decidir_entregavel(uuid, text, text, uuid, boolean) to authenticated;
grant execute on function public.decidir_entregavel(uuid, text, text, uuid, boolean) to authenticated;

commit;
