-- VendaFlow AI · Etapa D em produção · Verificação DP2 / DP3 (SÓ LEITURA)
--
-- Onde correr: SQL Editor do projeto de PRODUÇÃO (vendaflow, dfoxwpntwqrhnlppjzjp).
-- Também serve no projeto de testes, mas aí o E-a já mudou `entregaveis` (linha 3 dá FAIL).
--
-- O que faz: lê só o catálogo (privilégios, políticas, RLS). Não escreve, não simula sessões,
-- não chama funções. Decisão D-DP-2 a (20/12/2026): sem testes de escrita em produção;
-- a recusa 42501 decorre da falta de privilégio e foi provada nos testes (DT2).
--
-- Quando correr:
--   DP2, ANTES de 20261219120000_execucoes_so_leitura.sql: esperado RESUMO "PASS=8 FAIL=3",
--        com FAIL só nas linhas 2, 4 e 5 (o utilizador ainda escreve em `execucoes`).
--   DP3, DEPOIS da migração: esperado RESUMO "PASS=11 FAIL=0".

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
pol as (
  select tablename, cmd
  from pg_policies
  where schemaname = 'public'
    and tablename in ('produtos', 'ofertas', 'execucoes', 'entregaveis', 'preferencias', 'marcas')
),
f as (
  select p.oid
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and p.proname in ('reservar_execucao', 'iniciar_execucao', 'concluir_execucao',
                      'falhar_execucao', 'reconciliar_execucao')
),
ev as (
  select case when a.grantee = 0 then 'public' else a.grantee::regrole::text end as papel,
         a.privilege_type
  from pg_class c, aclexplode(c.relacl) a
  where c.oid = 'public.execucoes_eventos'::regclass
),
chk as (
  select 1 as ordem, 'tabelas (esperado 6)' as item,
         (select count(*) from t)::text as valor,
         (select count(*) from t) = 6 as ok
  union all
  select 2, 'authenticated em execucoes (esperado S=1 IUD=0)',
         'S=' || (select count(*) from g where relname = 'execucoes' and papel = 'authenticated'
                    and privilege_type = 'SELECT')
         || ' IUD=' || (select count(*) from g where relname = 'execucoes' and papel = 'authenticated'
                    and privilege_type in ('INSERT', 'UPDATE', 'DELETE')),
         (select count(*) from g where relname = 'execucoes' and papel = 'authenticated'
            and privilege_type = 'SELECT') = 1
         and (select count(*) from g where relname = 'execucoes' and papel = 'authenticated'
            and privilege_type in ('INSERT', 'UPDATE', 'DELETE')) = 0
  union all
  select 3, 'authenticated SIUD nas outras 5 tabelas (esperado 20)',
         (select count(*) from g where relname <> 'execucoes' and papel = 'authenticated'
            and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE'))::text,
         (select count(*) from g where relname <> 'execucoes' and papel = 'authenticated'
            and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) = 20
  union all
  select 4, 'políticas em execucoes (esperado 1, só SELECT)',
         (select count(*) from pol where tablename = 'execucoes')::text || ' ['
         || coalesce((select string_agg(cmd, ',' order by cmd) from pol where tablename = 'execucoes'), '')
         || ']',
         (select count(*) from pol where tablename = 'execucoes') = 1
         and (select count(*) from pol where tablename = 'execucoes' and cmd = 'SELECT') = 1
  union all
  select 5, 'políticas nas 6 tabelas (esperado 21 = 20 + 1)',
         (select count(*) from pol)::text,
         (select count(*) from pol) = 21
  union all
  select 6, 'anon/public sem privilégios nas 6 tabelas (esperado 0)',
         (select count(*) from g where papel in ('anon', 'public'))::text,
         (select count(*) from g where papel in ('anon', 'public')) = 0
  union all
  select 7, 'service_role SIUD nas 6 tabelas (esperado 0)',
         (select count(*) from g where papel = 'service_role'
            and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE'))::text,
         (select count(*) from g where papel = 'service_role'
            and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) = 0
  union all
  select 8, 'service_role EXECUTE nas 5 funções de entrada (esperado 5)',
         (select count(*) from f where has_function_privilege('service_role', f.oid, 'EXECUTE'))::text,
         (select count(*) from f where has_function_privilege('service_role', f.oid, 'EXECUTE')) = 5
  union all
  select 9, 'authenticated/anon sem EXECUTE nas 5 funções (esperado 0)',
         (select count(*) from f where has_function_privilege('authenticated', f.oid, 'EXECUTE')
                                    or has_function_privilege('anon', f.oid, 'EXECUTE'))::text,
         (select count(*) from f where has_function_privilege('authenticated', f.oid, 'EXECUTE')
                                    or has_function_privilege('anon', f.oid, 'EXECUTE')) = 0
  union all
  select 10, 'execucoes_eventos: authenticated só SELECT, anon nada (esperado S=1 outros=0)',
         'S=' || (select count(*) from ev where papel = 'authenticated' and privilege_type = 'SELECT')
         || ' outros=' || (select count(*) from ev where (papel = 'authenticated' and privilege_type <> 'SELECT')
                                                     or papel in ('anon', 'public')),
         (select count(*) from ev where papel = 'authenticated' and privilege_type = 'SELECT') = 1
         and (select count(*) from ev where (papel = 'authenticated' and privilege_type <> 'SELECT')
                                         or papel in ('anon', 'public')) = 0
  union all
  select 11, 'RLS ativo nas 6 tabelas (esperado 6)',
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
