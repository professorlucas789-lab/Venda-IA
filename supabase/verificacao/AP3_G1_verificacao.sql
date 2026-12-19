-- VendaFlow AI · Etapa A em produção · AP3: verificação da G1 (só leitura)
-- Correr no SQL Editor DEPOIS de aplicar 20261213150000_permissoes_authenticated.sql.
-- Esperado: 7 linhas PASS e RESUMO "PASS=7 FAIL=0".
-- service_role: em produção mantém S/I/U/D/T nas 6 tabelas (decisão D-AP-1 a);
-- em testes não tem nada, por isso esta linha só se aplica à produção.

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
chk as (
  select 1 as ordem, 'tabelas' as item,
         (select count(*) from t)::text as valor,
         (select count(*) from t) = 6 as ok
  union all
  select 2, 'rls_ativo',
         (select count(*) from t where relrowsecurity)::text,
         (select count(*) from t where relrowsecurity) = 6
  union all
  select 3, 'politicas',
         (select count(*) from pg_policies
           where schemaname = 'public'
             and tablename in ('produtos', 'ofertas', 'execucoes', 'entregaveis', 'preferencias', 'marcas'))::text,
         (select count(*) from pg_policies
           where schemaname = 'public'
             and tablename in ('produtos', 'ofertas', 'execucoes', 'entregaveis', 'preferencias', 'marcas')) = 24
  union all
  select 4, 'anon_e_public_sem_privilegios',
         (select count(*) from g where papel in ('anon', 'public'))::text,
         not exists (select 1 from g where papel in ('anon', 'public'))
  union all
  select 5, 'authenticated_so_SIUD (extras)',
         coalesce((select string_agg(distinct privilege_type, ',') from g
                    where papel = 'authenticated'
                      and privilege_type not in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')), 'nenhum'),
         not exists (select 1 from g
                      where papel = 'authenticated'
                        and privilege_type not in ('SELECT', 'INSERT', 'UPDATE', 'DELETE'))
  union all
  select 6, 'authenticated_SIUD (6 x 4)',
         (select count(*) from g
           where papel = 'authenticated'
             and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE'))::text,
         (select count(*) from g
           where papel = 'authenticated'
             and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) = 24
  union all
  select 7, 'service_role_SIUDT inalterado (6 x 5, D-AP-1 a)',
         (select count(*) from g
           where papel = 'service_role'
             and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'))::text,
         (select count(*) from g
           where papel = 'service_role'
             and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')) = 30
)
select ordem, item, valor, case when ok then 'PASS' else 'FAIL' end as resultado
from chk
union all
select 99, 'RESUMO', null,
       'PASS=' || count(*) filter (where ok) || ' FAIL=' || count(*) filter (where not ok)
from chk
order by ordem;
