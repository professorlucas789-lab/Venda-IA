-- VendaFlow AI · Etapa C.5 · Passo 1 de 3 · ESCRITA TEMPORÁRIA
-- Onde correr: SQL Editor do projeto de TESTES (topo: "vendaflow-testes · FREE"). NUNCA em produção.
-- O que faz: cria duas funções temporárias, que só a chave secreta (service_role) pode executar.
--   1. public.vf_c5_diagnostico()  → V2: devolve statement_timeout, lock_timeout, o papel e auth.uid()
--      tal como são vistos por um pedido HTTP com a chave secreta.
--   2. public.vf_c5_reter_bloqueio(segundos) → C5: retém o bloqueio dos limites (o mesmo de
--      reservar_execucao) durante no máximo 7 s, para provar que uma reserva simultânea falha
--      por tempo limite sem criar nada.
-- Não lê nem altera dados. As duas funções são apagadas pelo passo 3 (C5_verificacao.sql).

begin;

create or replace function public.vf_c5_diagnostico()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'statement_timeout', pg_catalog.current_setting('statement_timeout'),
    'lock_timeout', pg_catalog.current_setting('lock_timeout'),
    'papel', current_user,
    'auth_uid', auth.uid()
  )
$$;

create or replace function public.vf_c5_reter_bloqueio(p_segundos numeric)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('vendaflow:limites_ia', 0));
  perform pg_catalog.pg_sleep(least(greatest(coalesce(p_segundos, 0), 0), 7));
  return pg_catalog.jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.vf_c5_diagnostico() from public, anon, authenticated;
revoke all on function public.vf_c5_reter_bloqueio(numeric) from public, anon, authenticated;
grant execute on function public.vf_c5_diagnostico() to service_role;
grant execute on function public.vf_c5_reter_bloqueio(numeric) to service_role;

commit;

-- Pede à Data API que leia as funções novas.
notify pgrst, 'reload schema';

-- Confirmação (deve dar 2 linhas, anon=false, authenticated=false, service_role=true).
select p.proname as funcao,
       has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
       has_function_privilege('service_role', p.oid, 'execute') as service_role
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('vf_c5_diagnostico', 'vf_c5_reter_bloqueio')
 order by 1;
