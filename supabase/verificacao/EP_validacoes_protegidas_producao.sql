-- VendaFlow AI · Etapa E-a em produção · Verificação EP3 (SÓ LEITURA, catálogo)
--
-- Onde correr: SQL Editor do projeto de PRODUÇÃO (vendaflow, dfoxwpntwqrhnlppjzjp), DEPOIS de
-- supabase/migrations/20261219130000_validacoes_protegidas.sql.
-- Decisão D-DP-2 a mantida: em produção, sem testes de escrita; o comportamento dos triggers foi
-- provado em testes (ET2–ET7, 28/28) e na réplica local (EP1).
--
-- Esperado DEPOIS da migração: RESUMO "PASS=12 FAIL=0".
-- Antes da migração (só para o ensaio): "PASS=5 FAIL=7" (FAIL nas linhas 1 a 6 e 8).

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
fn as (
  select p.oid, p.proname, p.prosecdef, p.proconfig
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and p.proname in ('proteger_campos_sistema', 'definir_atualizado_em')
),
f as (
  select p.oid
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and p.proname in ('reservar_execucao', 'iniciar_execucao', 'concluir_execucao',
                      'falhar_execucao', 'reconciliar_execucao')
),
tr as (
  select t.tgname, c.relname
  from pg_trigger t join pg_class c on c.oid = t.tgrelid
  where not t.tgisinternal and c.relnamespace = 'public'::regnamespace
    and t.tgname in ('proteger_campos_sistema', 'definir_atualizado_em')
),
ck as (
  select conname, convalidated
  from pg_constraint
  where conrelid = 'public.entregaveis'::regclass
    and conname in ('entregaveis_aprovado_exige_parecer', 'entregaveis_tecnica_exige_parecer',
                    'entregaveis_rejeitado_exige_comentario')
),
chk as (
  select 1 as ordem, 'funções de trigger: 2, INVOKER, search_path vazio, sem EXECUTE para public/anon/authenticated/service_role' as item,
         (select count(*) from fn)::text || ' funções; conformes='
         || (select count(*) from fn where not prosecdef and proconfig @> array['search_path=""']
               and not has_function_privilege('public', oid, 'EXECUTE')
               and not has_function_privilege('anon', oid, 'EXECUTE')
               and not has_function_privilege('authenticated', oid, 'EXECUTE')
               and not has_function_privilege('service_role', oid, 'EXECUTE')) as valor,
         (select count(*) from fn) = 2
         and (select count(*) from fn where not prosecdef and proconfig @> array['search_path=""']
               and not has_function_privilege('public', oid, 'EXECUTE')
               and not has_function_privilege('anon', oid, 'EXECUTE')
               and not has_function_privilege('authenticated', oid, 'EXECUTE')
               and not has_function_privilege('service_role', oid, 'EXECUTE')) = 2 as ok
  union all
  select 2, 'triggers: proteção em 3 tabelas, atualizado_em em 6',
         'protecao=' || (select count(*) from tr where tgname = 'proteger_campos_sistema'
                           and relname in ('entregaveis', 'preferencias', 'marcas'))
         || ' atualizado_em=' || (select count(*) from tr where tgname = 'definir_atualizado_em'),
         (select count(*) from tr where tgname = 'proteger_campos_sistema'
            and relname in ('entregaveis', 'preferencias', 'marcas')) = 3
         and (select count(*) from tr where tgname = 'definir_atualizado_em') = 6
  union all
  select 3, 'entregaveis: colunas parecer_revisor e revisor_execucao_id (esperado 2)',
         (select count(*) from information_schema.columns
           where table_schema = 'public' and table_name = 'entregaveis'
             and column_name in ('parecer_revisor', 'revisor_execucao_id'))::text,
         (select count(*) from information_schema.columns
           where table_schema = 'public' and table_name = 'entregaveis'
             and column_name in ('parecer_revisor', 'revisor_execucao_id')) = 2
  union all
  select 4, 'entregaveis: 3 checks novos, validados (esperado 3)',
         (select count(*) from ck where convalidated)::text,
         (select count(*) from ck where convalidated) = 3
  union all
  select 5, 'authenticated em entregaveis (esperado S=1 IUD=0)',
         'S=' || (select count(*) from g where relname = 'entregaveis' and papel = 'authenticated' and privilege_type = 'SELECT')
         || ' IUD=' || (select count(*) from g where relname = 'entregaveis' and papel = 'authenticated'
                          and privilege_type in ('INSERT', 'UPDATE', 'DELETE')),
         (select count(*) from g where relname = 'entregaveis' and papel = 'authenticated' and privilege_type = 'SELECT') = 1
         and (select count(*) from g where relname = 'entregaveis' and papel = 'authenticated'
                and privilege_type in ('INSERT', 'UPDATE', 'DELETE')) = 0
  union all
  select 6, 'políticas: entregaveis 1 (SELECT), total nas 6 tabelas 18',
         'entregaveis=' || (select count(*) from pol where tablename = 'entregaveis') || ' ['
         || coalesce((select string_agg(cmd, ',' order by cmd) from pol where tablename = 'entregaveis'), '')
         || '] total=' || (select count(*) from pol),
         (select count(*) from pol where tablename = 'entregaveis') = 1
         and (select count(*) from pol where tablename = 'entregaveis' and cmd = 'SELECT') = 1
         and (select count(*) from pol) = 18
  union all
  select 7, 'authenticated em execucoes continua S=1 IUD=0 (etapa D)',
         'S=' || (select count(*) from g where relname = 'execucoes' and papel = 'authenticated' and privilege_type = 'SELECT')
         || ' IUD=' || (select count(*) from g where relname = 'execucoes' and papel = 'authenticated'
                          and privilege_type in ('INSERT', 'UPDATE', 'DELETE')),
         (select count(*) from g where relname = 'execucoes' and papel = 'authenticated' and privilege_type = 'SELECT') = 1
         and (select count(*) from g where relname = 'execucoes' and papel = 'authenticated'
                and privilege_type in ('INSERT', 'UPDATE', 'DELETE')) = 0
  union all
  select 8, 'authenticated SIUD em produtos, ofertas, preferencias, marcas (esperado 16)',
         (select count(*) from g where relname in ('produtos', 'ofertas', 'preferencias', 'marcas')
            and papel = 'authenticated' and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE'))::text
         || ' (entregaveis SIUD=' || (select count(*) from g where relname = 'entregaveis' and papel = 'authenticated'
            and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) || ')',
         (select count(*) from g where relname in ('produtos', 'ofertas', 'preferencias', 'marcas')
            and papel = 'authenticated' and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) = 16
         and (select count(*) from g where relname = 'entregaveis' and papel = 'authenticated'
            and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) = 1
  union all
  select 9, 'anon/public sem privilégios nas 6 tabelas (esperado 0)',
         (select count(*) from g where papel in ('anon', 'public'))::text,
         (select count(*) from g where papel in ('anon', 'public')) = 0
  union all
  select 10, 'service_role: SIUD nas 6 tabelas = 0 e EXECUTE nas 5 funções de entrada = 5',
         'SIUD=' || (select count(*) from g where papel = 'service_role'
                       and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE'))
         || ' EXECUTE=' || (select count(*) from f where has_function_privilege('service_role', f.oid, 'EXECUTE')),
         (select count(*) from g where papel = 'service_role'
            and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) = 0
         and (select count(*) from f where has_function_privilege('service_role', f.oid, 'EXECUTE')) = 5
  union all
  select 11, 'authenticated/anon sem EXECUTE nas 5 funções de entrada (esperado 0)',
         (select count(*) from f where has_function_privilege('authenticated', f.oid, 'EXECUTE')
                                    or has_function_privilege('anon', f.oid, 'EXECUTE'))::text,
         (select count(*) from f where has_function_privilege('authenticated', f.oid, 'EXECUTE')
                                    or has_function_privilege('anon', f.oid, 'EXECUTE')) = 0
  union all
  select 12, 'RLS ativo nas 6 tabelas (esperado 6)',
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
