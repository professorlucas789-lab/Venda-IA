-- VendaFlow AI · Contrato de integridade, etapa E-a · Validações protegidas e `atualizado_em`
--
-- Estado: ENSAIO SÓ EM TESTES (vendaflow-testes), aprovado pelo PO a 19/12/2026 (critérios ET0–ET9).
-- Em PRODUÇÃO só depois das etapas A, B e D em produção (secção 10 do contrato).
-- A etapa E-b (`decidir_entregavel` + `decisoes_entregaveis`) entra com a migração do esquema
-- MVP-1B (grupo_id, versões, idempotência), antes de qualquer código do MVP-1B.
--
-- O que faz (contrato de integridade, 7.3 e 8.2):
--   1. `entregaveis`: colunas `parecer_revisor` e `revisor_execucao_id` + 3 checks;
--   2. trigger de campos protegidos em `entregaveis`, `preferencias` e `marcas`
--      (função SECURITY INVOKER: decide por `current_user`);
--   3. `entregaveis` só de leitura para `authenticated` (as escritas passam a ser só do servidor);
--   4. trigger BEFORE UPDATE de `atualizado_em` (relógio da base) nas 6 tabelas.
--
-- Não altera: dados existentes (os checks são validados contra as linhas atuais; se alguma
-- violar, a migração falha e nada muda), `produtos`/`ofertas` além do trigger de data,
-- funções financeiras, `anon`, `service_role`.
-- Idempotente: pode ser repetida sem erro.
-- Reversão: supabase/verificacao/E_validacoes_protegidas_reversao.sql
-- Verificação: supabase/verificacao/E_validacoes_protegidas_verificacao.sql

begin;

set local lock_timeout = '5s';

-- ---------------------------------------------------------------------------
-- 1. Colunas e checks de `entregaveis` (7.3, ponto 3)
-- ---------------------------------------------------------------------------
alter table public.entregaveis
  add column if not exists parecer_revisor jsonb
    check (parecer_revisor is null or jsonb_typeof(parecer_revisor) = 'object'),
  add column if not exists revisor_execucao_id uuid references public.execucoes (id);

create index if not exists entregaveis_revisor_execucao_id_idx on public.entregaveis (revisor_execucao_id);

alter table public.entregaveis drop constraint if exists entregaveis_aprovado_exige_parecer;
alter table public.entregaveis add constraint entregaveis_aprovado_exige_parecer
  check (estado <> 'aprovado' or (parecer_revisor ->> 'resultado' = 'aprovado' and validado_tecnica));

alter table public.entregaveis drop constraint if exists entregaveis_tecnica_exige_parecer;
alter table public.entregaveis add constraint entregaveis_tecnica_exige_parecer
  check (not validado_tecnica or (parecer_revisor ->> 'resultado' = 'aprovado' and revisor_execucao_id is not null));

alter table public.entregaveis drop constraint if exists entregaveis_rejeitado_exige_comentario;
alter table public.entregaveis add constraint entregaveis_rejeitado_exige_comentario
  check (estado <> 'rejeitado' or comentario is not null);

-- ---------------------------------------------------------------------------
-- 2. Trigger de campos protegidos (7.2, 7.3)
-- ---------------------------------------------------------------------------
-- SECURITY INVOKER (obrigatório): `current_user` é o papel de quem executou a instrução.
--   - Caminho privilegiado: dentro de uma função SECURITY DEFINER de `privado` (dona: postgres),
--     ou o SQL Editor/migrações → current_user em ('postgres', 'supabase_admin') → pode gravar.
--   - Qualquer outro papel (authenticated, anon, service_role direto) é tratado como utilizador:
--       INSERT → campos do sistema forçados aos valores por omissão;
--       UPDATE → alteração de um campo do sistema é recusada (42501).
--   - `validado_comercial = true` é recusado em todos os caminhos até ao MVP-2 (7.3, ponto 4).
-- Funciona nas 3 tabelas: colunas que uma tabela não tem são lidas como nulas (to_jsonb) e
-- ignoradas ao escrever (jsonb_populate_record).
create or replace function public.proteger_campos_sistema()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_privilegiado boolean := current_user in ('postgres', 'supabase_admin');
  v_novo jsonb := to_jsonb(new);
  v_antigo jsonb;
begin
  if (v_novo ->> 'validado_comercial')::boolean
     and (tg_op = 'INSERT' or not coalesce((to_jsonb(old) ->> 'validado_comercial')::boolean, false)) then
    if v_privilegiado then
      raise exception 'validado_comercial só a partir do MVP-2 (resultados reais)' using errcode = '42501';
    end if;
  end if;

  if v_privilegiado then
    return new;
  end if;

  if tg_op = 'INSERT' then
    return jsonb_populate_record(
      new,
      jsonb_build_object(
        'validado_tecnica', false,
        'validado_comercial', false,
        'parecer_revisor', null,
        'revisor_execucao_id', null
      )
      || case when v_novo ->> 'origem' = 'sistema'
              then jsonb_build_object('origem', 'utilizador')
              else '{}'::jsonb end
    );
  end if;

  -- UPDATE pelo utilizador
  v_antigo := to_jsonb(old);
  if (v_novo -> 'validado_tecnica') is distinct from (v_antigo -> 'validado_tecnica')
     or (v_novo -> 'validado_comercial') is distinct from (v_antigo -> 'validado_comercial')
     or (v_novo -> 'parecer_revisor') is distinct from (v_antigo -> 'parecer_revisor')
     or (v_novo -> 'revisor_execucao_id') is distinct from (v_antigo -> 'revisor_execucao_id')
     or ((v_novo ->> 'origem') is distinct from (v_antigo ->> 'origem')
         and 'sistema' in (coalesce(v_novo ->> 'origem', ''), coalesce(v_antigo ->> 'origem', ''))) then
    raise exception 'campo_protegido: só o servidor altera validações, parecer e origem "sistema"'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.proteger_campos_sistema() from public, anon, authenticated, service_role;

drop trigger if exists proteger_campos_sistema on public.entregaveis;
create trigger proteger_campos_sistema
  before insert or update on public.entregaveis
  for each row execute function public.proteger_campos_sistema();

drop trigger if exists proteger_campos_sistema on public.preferencias;
create trigger proteger_campos_sistema
  before insert or update on public.preferencias
  for each row execute function public.proteger_campos_sistema();

drop trigger if exists proteger_campos_sistema on public.marcas;
create trigger proteger_campos_sistema
  before insert or update on public.marcas
  for each row execute function public.proteger_campos_sistema();

-- ---------------------------------------------------------------------------
-- 3. `entregaveis` só de leitura para `authenticated` (7.3, ponto 2)
-- ---------------------------------------------------------------------------
revoke insert, update, delete on table public.entregaveis from authenticated;

drop policy if exists "Dono cria os seus entregáveis" on public.entregaveis;
drop policy if exists "Dono altera os seus entregáveis" on public.entregaveis;
drop policy if exists "Dono apaga os seus entregáveis" on public.entregaveis;

-- ---------------------------------------------------------------------------
-- 4. `atualizado_em` com o relógio da base (8.2)
-- ---------------------------------------------------------------------------
-- Só no UPDATE: o INSERT conserva a data enviada (importação de dados locais).
create or replace function public.definir_atualizado_em()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

revoke all on function public.definir_atualizado_em() from public, anon, authenticated, service_role;

drop trigger if exists definir_atualizado_em on public.produtos;
create trigger definir_atualizado_em
  before update on public.produtos
  for each row execute function public.definir_atualizado_em();

drop trigger if exists definir_atualizado_em on public.ofertas;
create trigger definir_atualizado_em
  before update on public.ofertas
  for each row execute function public.definir_atualizado_em();

drop trigger if exists definir_atualizado_em on public.execucoes;
create trigger definir_atualizado_em
  before update on public.execucoes
  for each row execute function public.definir_atualizado_em();

drop trigger if exists definir_atualizado_em on public.entregaveis;
create trigger definir_atualizado_em
  before update on public.entregaveis
  for each row execute function public.definir_atualizado_em();

drop trigger if exists definir_atualizado_em on public.preferencias;
create trigger definir_atualizado_em
  before update on public.preferencias
  for each row execute function public.definir_atualizado_em();

drop trigger if exists definir_atualizado_em on public.marcas;
create trigger definir_atualizado_em
  before update on public.marcas
  for each row execute function public.definir_atualizado_em();

commit;

notify pgrst, 'reload schema';
