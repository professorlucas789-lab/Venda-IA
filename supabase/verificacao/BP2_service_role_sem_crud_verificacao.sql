-- VendaFlow AI · Etapa B em produção · BP2: verificação (só leitura, PRODUÇÃO)
-- Correr no SQL Editor DEPOIS de aplicar 20261219140000_service_role_sem_crud.sql.
-- Esperado: 6 linhas PASS e RESUMO "PASS=6 FAIL=0".
-- A linha 4 (authenticated 6 x 4 = 24) só vale para a produção: em testes a D e o E-a já retiraram escrita.

with t as (
  select c.relname, c.relrowsecurity, c.relacl
  from pg_class c
  where c.relnamespace = 'public'::regnamespace
    and c.relkind = 'r'
    and c.relname in ('produtos', 'ofertas', 'execucoes', 'entregaveis', 'preferencias', 'marcas')
),
g as (
  select t.relname,
         case when a.grantee = 0 then 'public' else a.grantee::regrole::text end as papel,
         a.privilege_type
  from t, aclexplode(t.relacl) a
),
f as (
  select p.oid
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and p.proname in ('reservar_execucao', 'iniciar_execucao', 'concluir_execucao',
                      'falhar_execucao', 'reconciliar_execucao')
),
chk as (
  select 1 as ordem, 'tabelas' as item,
         (select count(*) from t)::text as valor,
         (select count(*) from t) = 6 as ok
  union all
  select 2, 'service_role_SIUD (esperado 0)',
         (select count(*) from g
           where papel = 'service_role'
             and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE'))::text,
         (select count(*) from g
           where papel = 'service_role'
             and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) = 0
  union all
  select 3, 'service_role_EXECUTE funções de entrada (esperado 5)',
         (select count(*) from f where has_function_privilege('service_role', f.oid, 'EXECUTE'))::text,
         (select count(*) from f where has_function_privilege('service_role', f.oid, 'EXECUTE')) = 5
  union all
  select 4, 'authenticated_SIUD inalterado (6 x 4, só produção)',
         (select count(*) from g
           where papel = 'authenticated'
             and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE'))::text,
         (select count(*) from g
           where papel = 'authenticated'
             and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) = 24
  union all
  select 5, 'anon_public_privilegios (esperado 0)',
         (select count(*) from g where papel in ('anon', 'public'))::text,
         (select count(*) from g where papel in ('anon', 'public')) = 0
  union all
  select 6, 'rls_ativo',
         (select count(*) from t where relrowsecurity)::text,
         (select count(*) from t where relrowsecurity) = 6
)
select ordem, item, valor, case when ok then 'PASS' else 'FAIL' end as resultado
from chk
union all
select 99, 'RESUMO', null,
       'PASS=' || count(*) filter (where ok) || ' FAIL=' || count(*) filter (where not ok)
from chk
order by ordem;
