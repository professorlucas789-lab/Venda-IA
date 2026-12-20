-- VendaFlow AI · MVP-1B, etapa 1B1 · Funções de escrita do servidor para os entregáveis
--
-- Estado: ENSAIO (plano MVP-1B aprovado pelo PO a 20/12/2026, docs/MVP-1B-PLANO.md, critérios 1B1.1–1B1.6).
-- Primeiro na réplica local e no vendaflow-testes; em PRODUÇÃO só na etapa 1B7, com autorização à parte.
--
-- O que faz (contrato MVP-1A 2.2, 3.2, 6.4, 7; contrato de integridade D-G6-1; plano D-1B-4, D-1B-6):
--   1. `execucoes.entregavel_id` (ligação de cada execução de IA à versão que a pediu) e
--      `entregaveis.motivo_falha` (motivo técnico visível na versão `falhou`);
--   2. validadores puros em SQL do conteúdo (`ConteudoCopy`) e do parecer (`ParecerRevisor`),
--      defesa em profundidade além do validador do servidor;
--   3. cinco funções de escrita em `privado` (SECURITY DEFINER, search_path vazio), com entradas em
--      `public` (SECURITY INVOKER), EXECUTE só para `service_role`:
--        criar_versao_entregavel   → nova versão em `rascunho` (idempotente; produto vem da oferta)
--        ligar_execucao_entregavel → execução pendente/em curso ↔ versão
--        gravar_conteudo_entregavel → `rascunho` → `em_revisao`
--        gravar_parecer_entregavel → `em_revisao` → `aguarda_aprovacao` | `corrigir`
--        marcar_falha_entregavel   → `rascunho` | `em_revisao` → `falhou`
--      A identidade (`p_user_id`) é passada pelo servidor a partir das claims verificadas
--      (getClaims), como nas funções financeiras; o navegador nunca chega a estas funções.
--
-- `execucoes.entregavel_id` NÃO tem chave estrangeira (D-1B-9 a, aprovada pelo PO a 21/12/2026): com `on delete set null`,
-- apagar uma oferta apagaria as versões em cascata e tentaria alterar execuções em estado final,
-- que o trigger `execucoes_imutavel_se_final` recusa (a oferta deixaria de se poder apagar).
-- A coerência é garantida por `ligar_execucao_entregavel` (mesmo dono, execução ainda aberta).
-- Depois de apagada a versão, o id fica na execução como histórico do custo.
--
-- Não altera: `produtos`, `ofertas`, políticas, funções financeiras, `decidir_entregavel`, os triggers
-- de transição e de imutabilidade, `anon`, `authenticated` (continua só a ler `entregaveis`).
-- Idempotente: pode ser repetida sem erro.
-- Reversão: supabase/verificacao/EBW_escrita_servidor_reversao.sql
-- Verificação: supabase/verificacao/EBW_escrita_servidor_verificacao.sql

begin;

set local lock_timeout = '5s';

-- ---------------------------------------------------------------------------
-- 1. Colunas
-- ---------------------------------------------------------------------------
alter table public.execucoes
  add column if not exists entregavel_id uuid;

create index if not exists execucoes_entregavel_id_idx on public.execucoes (entregavel_id);

alter table public.entregaveis
  add column if not exists motivo_falha text;

alter table public.entregaveis drop constraint if exists entregaveis_motivo_falha_check;
alter table public.entregaveis add constraint entregaveis_motivo_falha_check
  check (motivo_falha is null or pg_catalog.char_length(motivo_falha) between 1 and 500);

-- ---------------------------------------------------------------------------
-- 2. Validadores (devolvem null se válido, ou o motivo em português)
-- ---------------------------------------------------------------------------
-- Texto obrigatório com limite: não vazio depois de retirar espaços.
create or replace function privado.texto_valido(p_valor jsonb, p_max integer)
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $$
  select p_valor is not null
     and pg_catalog.jsonb_typeof(p_valor) = 'string'
     and pg_catalog.char_length(pg_catalog.btrim(p_valor #>> '{}')) >= 1
     and pg_catalog.char_length(p_valor #>> '{}') <= p_max
$$;

-- ConteudoCopy (contrato MVP-1A 2.1)
create or replace function privado.validar_conteudo_copy(p jsonb)
returns text
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v_el jsonb;
  v_n integer;
begin
  if p is null or pg_catalog.jsonb_typeof(p) <> 'object' then
    return 'conteúdo não é um objeto';
  end if;
  if (p -> 'versaoEsquema') is distinct from '1'::jsonb then
    return 'versaoEsquema diferente de 1';
  end if;

  if pg_catalog.jsonb_typeof(p -> 'headlines') is distinct from 'array' then
    return 'headlines em falta';
  end if;
  v_n := pg_catalog.jsonb_array_length(p -> 'headlines');
  if v_n not between 3 and 5 then
    return 'são precisas 3 a 5 headlines (vieram ' || v_n || ')';
  end if;
  for v_el in select pg_catalog.jsonb_array_elements(p -> 'headlines') loop
    if not privado.texto_valido(v_el, 120) then
      return 'headline vazia ou com mais de 120 caracteres';
    end if;
  end loop;

  if not privado.texto_valido(p -> 'anuncioCurto', 300) then
    return 'anúncio curto vazio ou com mais de 300 caracteres';
  end if;
  if not privado.texto_valido(p -> 'anuncioLongo', 2200) then
    return 'anúncio longo vazio ou com mais de 2200 caracteres';
  end if;
  if not privado.texto_valido(p -> 'mensagemWhatsapp', 500) then
    return 'mensagem de WhatsApp vazia ou com mais de 500 caracteres';
  end if;

  if pg_catalog.jsonb_typeof(p -> 'objecoes') is distinct from 'array' then
    return 'objeções em falta';
  end if;
  v_n := pg_catalog.jsonb_array_length(p -> 'objecoes');
  if v_n not between 3 and 8 then
    return 'são precisas 3 a 8 objeções (vieram ' || v_n || ')';
  end if;
  for v_el in select pg_catalog.jsonb_array_elements(p -> 'objecoes') loop
    if pg_catalog.jsonb_typeof(v_el) <> 'object'
       or not privado.texto_valido(v_el -> 'objecao', 200)
       or not privado.texto_valido(v_el -> 'resposta', 600) then
      return 'objeção inválida (objeção 1–200 e resposta 1–600 caracteres)';
    end if;
  end loop;

  return null;
end;
$$;

-- ParecerRevisor (contrato MVP-1A 2.1; 3.2). Aprovado só sem nenhuma falha nas regras e com a
-- camada de IA aprovada; a camada de IA só pode faltar (null) quando as regras já reprovaram.
create or replace function privado.validar_parecer_revisor(p jsonb)
returns text
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v_regras jsonb;
  v_ia jsonb;
  v_falhas_regras integer;
begin
  if p is null or pg_catalog.jsonb_typeof(p) <> 'object' then
    return 'parecer não é um objeto';
  end if;
  if (p -> 'versaoEsquema') is distinct from '1'::jsonb then
    return 'versaoEsquema diferente de 1';
  end if;
  if coalesce(p ->> 'resultado', '') not in ('aprovado', 'reprovado') then
    return 'resultado do parecer inválido';
  end if;
  if pg_catalog.jsonb_typeof(p -> 'revistoEm') is distinct from 'string' then
    return 'revistoEm em falta';
  end if;

  v_regras := p -> 'regras';
  if pg_catalog.jsonb_typeof(v_regras) is distinct from 'object'
     or pg_catalog.jsonb_typeof(v_regras -> 'termosRisco') is distinct from 'array'
     or pg_catalog.jsonb_typeof(v_regras -> 'palavrasProibidasMarca') is distinct from 'array'
     or pg_catalog.jsonb_typeof(v_regras -> 'precosDivergentes') is distinct from 'array' then
    return 'regras do parecer incompletas';
  end if;
  v_falhas_regras := pg_catalog.jsonb_array_length(v_regras -> 'termosRisco')
                   + pg_catalog.jsonb_array_length(v_regras -> 'palavrasProibidasMarca')
                   + pg_catalog.jsonb_array_length(v_regras -> 'precosDivergentes');

  v_ia := p -> 'ia';
  if v_ia is null or v_ia = 'null'::jsonb then
    if v_falhas_regras = 0 then
      return 'camada de IA em falta com as regras aprovadas';
    end if;
    if p ->> 'resultado' <> 'reprovado' then
      return 'parecer aprovado sem a camada de IA';
    end if;
    return null;
  end if;

  if pg_catalog.jsonb_typeof(v_ia) <> 'object'
     or coalesce(v_ia ->> 'resultado', '') not in ('aprovado', 'reprovado')
     or pg_catalog.jsonb_typeof(v_ia -> 'motivos') is distinct from 'array' then
    return 'camada de IA do parecer inválida';
  end if;

  if p ->> 'resultado' = 'aprovado' and (v_falhas_regras > 0 or v_ia ->> 'resultado' <> 'aprovado') then
    return 'parecer aprovado com falhas nas regras ou na IA';
  end if;
  if p ->> 'resultado' = 'reprovado' and v_falhas_regras = 0 and v_ia ->> 'resultado' = 'aprovado' then
    return 'parecer reprovado sem nenhuma falha';
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Funções de escrita (privado, SECURITY DEFINER)
-- ---------------------------------------------------------------------------
-- Erros: 22023 dados inválidos (utilizador, parâmetros, conteúdo, parecer, chave reutilizada);
-- P0002 oferta, versão ou execução inexistente ou de outro dono (mesma mensagem);
-- 55000 transição, versão não viva, limite (do trigger) ou geração em curso na oferta.

-- 3.1 Criar versão. O produto vem da oferta (coerência produto/oferta, D-1B-6).
--     Idempotente por (user_id, chave): a repetição devolve a versão existente.
create or replace function privado.criar_versao_entregavel(
  p_user_id uuid,
  p_oferta_id text,
  p_chave_idempotencia uuid,
  p_motivo text,
  p_grupo_id uuid,
  p_contexto_geracao jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v_existente public.entregaveis%rowtype;
  v_produto text;
  v_viva public.entregaveis%rowtype;
  v_id uuid := pg_catalog.gen_random_uuid();
  v_grupo uuid;
  v_versao integer;
  v_nova public.entregaveis%rowtype;
begin
  if p_user_id is null or not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'utilizador_invalido' using errcode = '22023';
  end if;
  if p_oferta_id is null or p_chave_idempotencia is null or p_motivo is null then
    raise exception 'parametros_obrigatorios' using errcode = '22023';
  end if;
  if p_motivo not in ('inicial', 'correcao', 'nova_tentativa') then
    raise exception 'motivo_invalido' using errcode = '22023';
  end if;
  if (p_motivo = 'inicial') <> (p_grupo_id is null) then
    raise exception 'grupo_invalido: a versão inicial não tem grupo; correções e novas tentativas têm' using errcode = '22023';
  end if;
  if p_contexto_geracao is null or pg_catalog.jsonb_typeof(p_contexto_geracao) <> 'object' then
    raise exception 'contexto_geracao_invalido' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'criar_versao_entregavel:' || p_user_id::text || ':' || p_chave_idempotencia::text, 0));

  select e.* into v_existente from public.entregaveis e
   where e.user_id = p_user_id and e.chave_idempotencia = p_chave_idempotencia;
  if found then
    if v_existente.oferta_id is distinct from p_oferta_id or v_existente.motivo_versao <> p_motivo
       or (p_grupo_id is not null and v_existente.grupo_id <> p_grupo_id) then
      raise exception 'chave_idempotencia_reutilizada' using errcode = '22023';
    end if;
    return pg_catalog.jsonb_build_object(
      'id', v_existente.id, 'grupo_id', v_existente.grupo_id, 'versao', v_existente.versao,
      'estado', v_existente.estado, 'produto_id', v_existente.produto_id, 'repetida', true);
  end if;

  select o.produto_id into v_produto from public.ofertas o
   where o.id = p_oferta_id and o.user_id = p_user_id;
  if not found then
    raise exception 'oferta_nao_encontrada' using errcode = 'P0002';
  end if;

  if p_motivo = 'inicial' then
    v_grupo := v_id;
    v_versao := 1;
  else
    select e.* into v_viva from public.entregaveis e
     where e.grupo_id = p_grupo_id and e.user_id = p_user_id
     order by e.versao desc
     limit 1;
    if not found or v_viva.oferta_id is distinct from p_oferta_id then
      raise exception 'grupo_nao_encontrado' using errcode = 'P0002';
    end if;
    v_grupo := p_grupo_id;
    v_versao := v_viva.versao + 1;
  end if;

  begin
    insert into public.entregaveis (
      id, user_id, tipo, produto_id, oferta_id, versao, conteudo, estado,
      grupo_id, motivo_versao, chave_idempotencia, contexto_geracao)
    values (
      v_id, p_user_id, 'textos', v_produto, p_oferta_id, v_versao, '{}'::jsonb, 'rascunho',
      v_grupo, p_motivo, p_chave_idempotencia, p_contexto_geracao)
    returning * into v_nova;
  exception
    when unique_violation then
      if sqlerrm like '%entregaveis_uma_geracao_por_oferta%' then
        raise exception 'geracao_em_curso: já há textos a ser gerados para esta oferta' using errcode = '55000';
      end if;
      raise;
  end;

  return pg_catalog.jsonb_build_object(
    'id', v_nova.id, 'grupo_id', v_nova.grupo_id, 'versao', v_nova.versao,
    'estado', v_nova.estado, 'produto_id', v_nova.produto_id, 'repetida', false);
end;
$$;

-- 3.2 Ligar uma execução (ainda aberta) à versão que a pediu. Idempotente.
create or replace function privado.ligar_execucao_entregavel(
  p_user_id uuid,
  p_execucao_id uuid,
  p_entregavel_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v_exec public.execucoes%rowtype;
begin
  if p_user_id is null or p_execucao_id is null or p_entregavel_id is null then
    raise exception 'parametros_obrigatorios' using errcode = '22023';
  end if;

  select x.* into v_exec from public.execucoes x
   where x.id = p_execucao_id and x.user_id = p_user_id
   for update;
  if not found then
    raise exception 'execucao_nao_encontrada' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.entregaveis e where e.id = p_entregavel_id and e.user_id = p_user_id) then
    raise exception 'entregavel_nao_encontrado' using errcode = 'P0002';
  end if;

  if v_exec.entregavel_id = p_entregavel_id then
    return pg_catalog.jsonb_build_object('ok', true, 'repetida', true);
  end if;
  if v_exec.entregavel_id is not null then
    raise exception 'execucao_ja_ligada: a execução pertence a outra versão' using errcode = '55000';
  end if;
  if v_exec.estado not in ('pendente', 'em_curso') then
    raise exception 'execucao_fechada: só se liga uma execução pendente ou em curso' using errcode = '55000';
  end if;

  update public.execucoes set entregavel_id = p_entregavel_id where id = p_execucao_id;
  return pg_catalog.jsonb_build_object('ok', true, 'repetida', false);
end;
$$;

-- Ajuda interna: a execução existe, é do dono, está ligada à versão, é do agente certo e terminou.
create or replace function privado.exigir_execucao_concluida(
  p_user_id uuid, p_execucao_id uuid, p_entregavel_id uuid, p_agente text
) returns void
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_execucao_id is null or not exists (
       select 1 from public.execucoes x
        where x.id = p_execucao_id and x.user_id = p_user_id
          and x.entregavel_id = p_entregavel_id and x.agente = p_agente
          and x.estado = 'concluida') then
    raise exception 'execucao_invalida: falta a execução % concluída e ligada a esta versão', p_agente
      using errcode = '22023';
  end if;
end;
$$;

-- 3.3 Gravar o conteúdo do Copywriter: rascunho → em_revisao.
create or replace function privado.gravar_conteudo_entregavel(
  p_user_id uuid,
  p_id uuid,
  p_conteudo jsonb,
  p_execucao_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v_e public.entregaveis%rowtype;
  v_motivo text;
begin
  if p_user_id is null or p_id is null then
    raise exception 'parametros_obrigatorios' using errcode = '22023';
  end if;
  select e.* into v_e from public.entregaveis e
   where e.id = p_id and e.user_id = p_user_id
   for update;
  if not found then
    raise exception 'entregavel_nao_encontrado' using errcode = 'P0002';
  end if;
  if v_e.estado <> 'rascunho' then
    raise exception 'transicao_invalida: o conteúdo só se grava em rascunho' using errcode = '55000';
  end if;

  v_motivo := privado.validar_conteudo_copy(p_conteudo);
  if v_motivo is not null then
    raise exception 'conteudo_invalido: %', v_motivo using errcode = '22023';
  end if;
  perform privado.exigir_execucao_concluida(p_user_id, p_execucao_id, p_id, 'copywriter');

  update public.entregaveis
     set conteudo = p_conteudo, estado = 'em_revisao'
   where id = p_id;

  return pg_catalog.jsonb_build_object('id', p_id, 'estado', 'em_revisao');
end;
$$;

-- 3.4 Gravar o parecer do Revisor: em_revisao → aguarda_aprovacao | corrigir.
--     Aprovado exige a execução do Revisor (camada de IA) concluída; reprovado só pelas regras
--     não tem execução (p_revisor_execucao_id null).
create or replace function privado.gravar_parecer_entregavel(
  p_user_id uuid,
  p_id uuid,
  p_parecer jsonb,
  p_revisor_execucao_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v_e public.entregaveis%rowtype;
  v_motivo text;
  v_aprovado boolean;
  v_estado text;
begin
  if p_user_id is null or p_id is null then
    raise exception 'parametros_obrigatorios' using errcode = '22023';
  end if;
  select e.* into v_e from public.entregaveis e
   where e.id = p_id and e.user_id = p_user_id
   for update;
  if not found then
    raise exception 'entregavel_nao_encontrado' using errcode = 'P0002';
  end if;
  if v_e.estado <> 'em_revisao' then
    raise exception 'transicao_invalida: o parecer só se grava em em_revisao' using errcode = '55000';
  end if;

  v_motivo := privado.validar_parecer_revisor(p_parecer);
  if v_motivo is not null then
    raise exception 'parecer_invalido: %', v_motivo using errcode = '22023';
  end if;

  if p_parecer -> 'ia' is not null and p_parecer -> 'ia' <> 'null'::jsonb then
    perform privado.exigir_execucao_concluida(p_user_id, p_revisor_execucao_id, p_id, 'revisor');
  elsif p_revisor_execucao_id is not null then
    raise exception 'execucao_invalida: parecer sem camada de IA não tem execução do Revisor' using errcode = '22023';
  end if;

  v_aprovado := p_parecer ->> 'resultado' = 'aprovado';
  v_estado := case when v_aprovado then 'aguarda_aprovacao' else 'corrigir' end;

  update public.entregaveis
     set parecer_revisor = p_parecer,
         revisor_execucao_id = p_revisor_execucao_id,
         validado_tecnica = v_aprovado,
         estado = v_estado
   where id = p_id;

  return pg_catalog.jsonb_build_object('id', p_id, 'estado', v_estado, 'validado_tecnica', v_aprovado);
end;
$$;

-- 3.5 Marcar falha técnica: rascunho | em_revisao → falhou, com o motivo. Idempotente.
create or replace function privado.marcar_falha_entregavel(
  p_user_id uuid,
  p_id uuid,
  p_motivo text
) returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v_e public.entregaveis%rowtype;
  v_motivo text := pg_catalog.left(pg_catalog.btrim(coalesce(p_motivo, '')), 500);
begin
  if p_user_id is null or p_id is null then
    raise exception 'parametros_obrigatorios' using errcode = '22023';
  end if;
  if v_motivo = '' then
    raise exception 'motivo_obrigatorio' using errcode = '22023';
  end if;
  select e.* into v_e from public.entregaveis e
   where e.id = p_id and e.user_id = p_user_id
   for update;
  if not found then
    raise exception 'entregavel_nao_encontrado' using errcode = 'P0002';
  end if;
  if v_e.estado = 'falhou' then
    return pg_catalog.jsonb_build_object('id', p_id, 'estado', 'falhou', 'repetida', true);
  end if;
  if v_e.estado not in ('rascunho', 'em_revisao') then
    raise exception 'transicao_invalida: só falha uma versão em rascunho ou em revisão' using errcode = '55000';
  end if;

  update public.entregaveis
     set estado = 'falhou', motivo_falha = v_motivo
   where id = p_id;

  return pg_catalog.jsonb_build_object('id', p_id, 'estado', 'falhou', 'repetida', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Entradas em public (SECURITY INVOKER): as que a Data API serve, só ao service_role
-- ---------------------------------------------------------------------------
create or replace function public.criar_versao_entregavel(
  p_user_id uuid, p_oferta_id text, p_chave_idempotencia uuid, p_motivo text, p_grupo_id uuid, p_contexto_geracao jsonb
) returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select privado.criar_versao_entregavel(p_user_id, p_oferta_id, p_chave_idempotencia, p_motivo, p_grupo_id, p_contexto_geracao)
$$;

create or replace function public.ligar_execucao_entregavel(p_user_id uuid, p_execucao_id uuid, p_entregavel_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select privado.ligar_execucao_entregavel(p_user_id, p_execucao_id, p_entregavel_id)
$$;

create or replace function public.gravar_conteudo_entregavel(p_user_id uuid, p_id uuid, p_conteudo jsonb, p_execucao_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select privado.gravar_conteudo_entregavel(p_user_id, p_id, p_conteudo, p_execucao_id)
$$;

create or replace function public.gravar_parecer_entregavel(p_user_id uuid, p_id uuid, p_parecer jsonb, p_revisor_execucao_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select privado.gravar_parecer_entregavel(p_user_id, p_id, p_parecer, p_revisor_execucao_id)
$$;

create or replace function public.marcar_falha_entregavel(p_user_id uuid, p_id uuid, p_motivo text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select privado.marcar_falha_entregavel(p_user_id, p_id, p_motivo)
$$;

-- ---------------------------------------------------------------------------
-- 5. Permissões: primeiro revogar; depois só o mínimo (service_role)
-- ---------------------------------------------------------------------------
revoke all on function privado.texto_valido(jsonb, integer) from public, anon, authenticated, service_role;
revoke all on function privado.validar_conteudo_copy(jsonb) from public, anon, authenticated, service_role;
revoke all on function privado.validar_parecer_revisor(jsonb) from public, anon, authenticated, service_role;
revoke all on function privado.exigir_execucao_concluida(uuid, uuid, uuid, text) from public, anon, authenticated, service_role;

revoke all on function privado.criar_versao_entregavel(uuid, text, uuid, text, uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function privado.ligar_execucao_entregavel(uuid, uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function privado.gravar_conteudo_entregavel(uuid, uuid, jsonb, uuid) from public, anon, authenticated, service_role;
revoke all on function privado.gravar_parecer_entregavel(uuid, uuid, jsonb, uuid) from public, anon, authenticated, service_role;
revoke all on function privado.marcar_falha_entregavel(uuid, uuid, text) from public, anon, authenticated, service_role;

revoke all on function public.criar_versao_entregavel(uuid, text, uuid, text, uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.ligar_execucao_entregavel(uuid, uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.gravar_conteudo_entregavel(uuid, uuid, jsonb, uuid) from public, anon, authenticated, service_role;
revoke all on function public.gravar_parecer_entregavel(uuid, uuid, jsonb, uuid) from public, anon, authenticated, service_role;
revoke all on function public.marcar_falha_entregavel(uuid, uuid, text) from public, anon, authenticated, service_role;

grant execute on function privado.criar_versao_entregavel(uuid, text, uuid, text, uuid, jsonb) to service_role;
grant execute on function privado.ligar_execucao_entregavel(uuid, uuid, uuid) to service_role;
grant execute on function privado.gravar_conteudo_entregavel(uuid, uuid, jsonb, uuid) to service_role;
grant execute on function privado.gravar_parecer_entregavel(uuid, uuid, jsonb, uuid) to service_role;
grant execute on function privado.marcar_falha_entregavel(uuid, uuid, text) to service_role;

grant execute on function public.criar_versao_entregavel(uuid, text, uuid, text, uuid, jsonb) to service_role;
grant execute on function public.ligar_execucao_entregavel(uuid, uuid, uuid) to service_role;
grant execute on function public.gravar_conteudo_entregavel(uuid, uuid, jsonb, uuid) to service_role;
grant execute on function public.gravar_parecer_entregavel(uuid, uuid, jsonb, uuid) to service_role;
grant execute on function public.marcar_falha_entregavel(uuid, uuid, text) to service_role;

commit;
