-- VendaFlow AI · Etapa E-b em produção · Verificação EBP3 (SÓ LEITURA, catálogo)
--
-- Onde correr: SQL Editor do projeto de PRODUÇÃO (vendaflow, dfoxwpntwqrhnlppjzjp), DEPOIS de
-- supabase/migrations/20261220120000_entregaveis_versoes_decisoes.sql.
-- Decisão D-DP-2 a mantida: em produção, sem testes de escrita. O comportamento (transições,
-- limites, decidir_entregavel, idempotência, imutabilidade) foi provado na réplica local (EBT1) e no
-- vendaflow-testes (EBT2–EBT10, 74/0). Aqui só se confirma que o catálogo ficou igual.
--
-- Esperado DEPOIS da migração: RESUMO "PASS=18 FAIL=0".
-- Antes da migração (só para o ensaio): "PASS=8 FAIL=10" (FAIL nas linhas 1 a 10).

with fn as (
  select p.oid, n.nspname, p.proname, p.prosecdef, p.proconfig, p.prosrc
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'privado')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
),
t7 as (
  select c.oid, c.relname, c.relrowsecurity
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    and c.relname in ('produtos', 'ofertas', 'execucoes', 'entregaveis', 'preferencias', 'marcas',
                      'decisoes_entregaveis')
),
pol as (
  select tablename, cmd from pg_policies
  where schemaname = 'public'
    and tablename in ('produtos', 'ofertas', 'execucoes', 'entregaveis', 'preferencias', 'marcas',
                      'decisoes_entregaveis')
),
tr as (
  select t.tgname, r.relname, t.tgenabled, t.tgtype
  from pg_trigger t join pg_class r on r.oid = t.tgrelid
  where not t.tgisinternal and r.relnamespace = 'public'::regnamespace
),
ck as (
  select conname, convalidated, pg_get_constraintdef(oid) as def
  from pg_constraint
  where conrelid = 'public.entregaveis'::regclass
),
fk as (
  select a.attname, confrelid::regclass::text as alvo, confdeltype
  from pg_constraint k
  join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
  where k.conrelid = to_regclass('public.decisoes_entregaveis') and k.contype = 'f'
),
chk as (
  select 1 as ordem, 'entregaveis: 7 colunas novas; 6 obrigatórias; omissões AO / pt-AO / AOA / inicial' as item,
         'colunas=' || (select count(*) from information_schema.columns
                          where table_schema = 'public' and table_name = 'entregaveis'
                            and column_name in ('grupo_id', 'motivo_versao', 'mercado', 'idioma', 'moeda',
                                                'chave_idempotencia', 'contexto_geracao'))
         || ' not_null=' || (select count(*) from information_schema.columns
                          where table_schema = 'public' and table_name = 'entregaveis' and is_nullable = 'NO'
                            and column_name in ('grupo_id', 'motivo_versao', 'mercado', 'idioma', 'moeda',
                                                'chave_idempotencia'))
         || ' omissoes=' || (select count(*) from information_schema.columns
                          where table_schema = 'public' and table_name = 'entregaveis'
                            and ((column_name = 'mercado' and column_default like '''AO''%')
                              or (column_name = 'idioma' and column_default like '''pt-AO''%')
                              or (column_name = 'moeda' and column_default like '''AOA''%')
                              or (column_name = 'motivo_versao' and column_default like '''inicial''%'))) as valor,
         (select count(*) from information_schema.columns
           where table_schema = 'public' and table_name = 'entregaveis'
             and column_name in ('grupo_id', 'motivo_versao', 'mercado', 'idioma', 'moeda',
                                 'chave_idempotencia', 'contexto_geracao')) = 7
         and (select count(*) from information_schema.columns
           where table_schema = 'public' and table_name = 'entregaveis' and is_nullable = 'NO'
             and column_name in ('grupo_id', 'motivo_versao', 'mercado', 'idioma', 'moeda',
                                 'chave_idempotencia')) = 6
         and (select count(*) from information_schema.columns
           where table_schema = 'public' and table_name = 'entregaveis'
             and ((column_name = 'mercado' and column_default like '''AO''%')
               or (column_name = 'idioma' and column_default like '''pt-AO''%')
               or (column_name = 'moeda' and column_default like '''AOA''%')
               or (column_name = 'motivo_versao' and column_default like '''inicial''%'))) = 4 as ok
  union all
  select 2, 'entregaveis: 8 restrições novas validadas; check de estado com falhou',
         'novas=' || (select count(*) from ck where convalidated and conname in (
                        'entregaveis_motivo_versao_check', 'entregaveis_mercado_check', 'entregaveis_idioma_check',
                        'entregaveis_moeda_check', 'entregaveis_contexto_geracao_check',
                        'entregaveis_versao_inicial_check', 'entregaveis_grupo_versao_key',
                        'entregaveis_user_chave_key'))
         || ' estado_com_falhou=' || (select count(*) from ck where conname = 'entregaveis_estado_check'
                                         and def like '%falhou%'),
         (select count(*) from ck where convalidated and conname in (
            'entregaveis_motivo_versao_check', 'entregaveis_mercado_check', 'entregaveis_idioma_check',
            'entregaveis_moeda_check', 'entregaveis_contexto_geracao_check',
            'entregaveis_versao_inicial_check', 'entregaveis_grupo_versao_key',
            'entregaveis_user_chave_key')) = 8
         and (select count(*) from ck where conname = 'entregaveis_estado_check' and def like '%falhou%') = 1
  union all
  select 3, 'índices: único parcial uma geração por oferta (rascunho, em_revisao) e grupo_id',
         'parcial=' || (select count(*) from pg_indexes where schemaname = 'public' and tablename = 'entregaveis'
                          and indexname = 'entregaveis_uma_geracao_por_oferta'
                          and indexdef like 'CREATE UNIQUE INDEX%' and indexdef like '%rascunho%'
                          and indexdef like '%em_revisao%')
         || ' grupo=' || (select count(*) from pg_indexes where schemaname = 'public' and tablename = 'entregaveis'
                          and indexname = 'entregaveis_grupo_id_idx'),
         (select count(*) from pg_indexes where schemaname = 'public' and tablename = 'entregaveis'
            and indexname = 'entregaveis_uma_geracao_por_oferta'
            and indexdef like 'CREATE UNIQUE INDEX%' and indexdef like '%rascunho%' and indexdef like '%em_revisao%') = 1
         and (select count(*) from pg_indexes where schemaname = 'public' and tablename = 'entregaveis'
            and indexname = 'entregaveis_grupo_id_idx') = 1
  union all
  select 4, 'triggers novos ativos: entregaveis_transicao (BEFORE INSERT OR UPDATE) e decisoes_entregaveis_imutavel',
         'transicao=' || (select count(*) from tr where tgname = 'entregaveis_transicao' and relname = 'entregaveis'
                            and tgenabled = 'O' and (tgtype & 2) = 2 and (tgtype & 4) = 4 and (tgtype & 16) = 16)
         || ' imutavel=' || (select count(*) from tr where tgname = 'decisoes_entregaveis_imutavel'
                            and relname = 'decisoes_entregaveis' and tgenabled = 'O'),
         (select count(*) from tr where tgname = 'entregaveis_transicao' and relname = 'entregaveis'
            and tgenabled = 'O' and (tgtype & 2) = 2 and (tgtype & 4) = 4 and (tgtype & 16) = 16) = 1
         and (select count(*) from tr where tgname = 'decisoes_entregaveis_imutavel'
            and relname = 'decisoes_entregaveis' and tgenabled = 'O') = 1
  union all
  select 5, 'funções de trigger novas: 2, INVOKER, search_path vazio, sem EXECUTE (public/anon/authenticated/service_role)',
         (select count(*) from fn where nspname = 'privado'
            and proname in ('entregaveis_transicao', 'impedir_alteracao_decisao')
            and not prosecdef and proconfig @> array['search_path=""']
            and not has_function_privilege('public', oid, 'EXECUTE')
            and not has_function_privilege('anon', oid, 'EXECUTE')
            and not has_function_privilege('authenticated', oid, 'EXECUTE')
            and not has_function_privilege('service_role', oid, 'EXECUTE'))::text,
         (select count(*) from fn where nspname = 'privado'
            and proname in ('entregaveis_transicao', 'impedir_alteracao_decisao')
            and not prosecdef and proconfig @> array['search_path=""']
            and not has_function_privilege('public', oid, 'EXECUTE')
            and not has_function_privilege('anon', oid, 'EXECUTE')
            and not has_function_privilege('authenticated', oid, 'EXECUTE')
            and not has_function_privilege('service_role', oid, 'EXECUTE')) = 2
  union all
  select 6, 'decidir_entregavel: privado DEFINER + public INVOKER, search_path vazio; 0 EXECUTE dinâmico',
         'privado=' || (select count(*) from fn where nspname = 'privado' and proname = 'decidir_entregavel'
                          and prosecdef and proconfig @> array['search_path=""'])
         || ' public=' || (select count(*) from fn where nspname = 'public' and proname = 'decidir_entregavel'
                          and not prosecdef and proconfig @> array['search_path=""'])
         || ' dinamico=' || (select count(*) from fn where proname in ('decidir_entregavel', 'entregaveis_transicao',
                          'impedir_alteracao_decisao') and prosrc ~* '\mexecute\M'),
         (select count(*) from fn where nspname = 'privado' and proname = 'decidir_entregavel'
            and prosecdef and proconfig @> array['search_path=""']) = 1
         and (select count(*) from fn where nspname = 'public' and proname = 'decidir_entregavel'
            and not prosecdef and proconfig @> array['search_path=""']) = 1
         and (select count(*) from fn where proname in ('decidir_entregavel', 'entregaveis_transicao',
            'impedir_alteracao_decisao') and prosrc ~* '\mexecute\M') = 0
  union all
  select 7, 'authenticated: EXECUTE só nas 2 decidir_entregavel; USAGE em privado',
         'decidir=' || (select count(*) from fn where proname = 'decidir_entregavel'
                          and has_function_privilege('authenticated', oid, 'EXECUTE'))
         || ' outras=' || (select count(*) from fn where proname <> 'decidir_entregavel'
                          and has_function_privilege('authenticated', oid, 'EXECUTE'))
         || ' usage=' || has_schema_privilege('authenticated', 'privado', 'USAGE'),
         (select count(*) from fn where proname = 'decidir_entregavel'
            and has_function_privilege('authenticated', oid, 'EXECUTE')) = 2
         and (select count(*) from fn where proname <> 'decidir_entregavel'
            and has_function_privilege('authenticated', oid, 'EXECUTE')) = 0
         and has_schema_privilege('authenticated', 'privado', 'USAGE')
  union all
  select 8, 'decisoes_entregaveis: RLS ativo; authenticated só SELECT; anon, public e service_role nada',
         'rls=' || (select count(*) from t7 where relname = 'decisoes_entregaveis' and relrowsecurity)
         || ' privilegios=' || coalesce((select string_agg(
              case when a.grantee = 0 then 'public' else a.grantee::regrole::text end || ':' || a.privilege_type,
              ',' order by 1)
              from pg_class c, aclexplode(c.relacl) a
              where c.oid = to_regclass('public.decisoes_entregaveis')
                and a.grantee <> c.relowner), '-'),
         (select count(*) from t7 where relname = 'decisoes_entregaveis' and relrowsecurity) = 1
         and coalesce((select string_agg(
              case when a.grantee = 0 then 'public' else a.grantee::regrole::text end || ':' || a.privilege_type,
              ',' order by 1)
              from pg_class c, aclexplode(c.relacl) a
              where c.oid = to_regclass('public.decisoes_entregaveis')
                and a.grantee <> c.relowner), '-') = 'authenticated:SELECT'
  union all
  select 9, 'políticas: decisoes 1 (SELECT); total nas 7 tabelas 19',
         'decisoes=' || (select count(*) from pol where tablename = 'decisoes_entregaveis' and cmd = 'SELECT')
         || ' total=' || (select count(*) from pol),
         (select count(*) from pol where tablename = 'decisoes_entregaveis') = 1
         and (select count(*) from pol where tablename = 'decisoes_entregaveis' and cmd = 'SELECT') = 1
         and (select count(*) from pol) = 19
  union all
  select 10, 'decisoes_entregaveis: FK user_id → auth.users e entregavel_id → entregaveis, ambas em cascata',
         coalesce((select string_agg(attname || '>' || alvo || ':' || confdeltype::text, ' ' order by attname) from fk), '-'),
         (select count(*) from fk where attname = 'user_id' and alvo = 'auth.users' and confdeltype = 'c') = 1
         and (select count(*) from fk where attname = 'entregavel_id' and alvo = 'entregaveis' and confdeltype = 'c') = 1
  union all
  select 11, 'linhas existentes em entregaveis: todas na versão 1 (o resto garante o check versao_inicial, linha 2)',
         'linhas=' || (select count(*) from public.entregaveis)
         || ' violacoes=' || (select count(*) from public.entregaveis where versao <> 1),
         (select count(*) from public.entregaveis where versao <> 1) = 0
  union all
  select 12, 'anon: EXECUTE em 0 funções de public e privado; sem USAGE em privado',
         'n=' || (select count(*) from fn where has_function_privilege('anon', oid, 'EXECUTE'))
         || ' usage=' || has_schema_privilege('anon', 'privado', 'USAGE'),
         (select count(*) from fn where has_function_privilege('anon', oid, 'EXECUTE')) = 0
         and not has_schema_privilege('anon', 'privado', 'USAGE')
  union all
  select 13, 'service_role: EXECUTE nas 10 financeiras; não em decidir_entregavel',
         'financeiras=' || (select count(*) from fn where has_function_privilege('service_role', oid, 'EXECUTE')
                              and proname in ('reservar_execucao', 'iniciar_execucao', 'concluir_execucao',
                                              'falhar_execucao', 'reconciliar_execucao'))
         || ' decidir=' || (select count(*) from fn where has_function_privilege('service_role', oid, 'EXECUTE')
                              and proname = 'decidir_entregavel'),
         (select count(*) from fn where has_function_privilege('service_role', oid, 'EXECUTE')
            and proname in ('reservar_execucao', 'iniciar_execucao', 'concluir_execucao',
                            'falhar_execucao', 'reconciliar_execucao')) = 10
         and (select count(*) from fn where has_function_privilege('service_role', oid, 'EXECUTE')
            and proname = 'decidir_entregavel') = 0
  union all
  select 14, 'E-a: proteção em 3 tabelas e atualizado_em em 6 (triggers ativos)',
         'protecao=' || (select count(*) from tr where tgname = 'proteger_campos_sistema' and tgenabled = 'O'
                           and relname in ('entregaveis', 'preferencias', 'marcas'))
         || ' atualizado_em=' || (select count(*) from tr where tgname = 'definir_atualizado_em' and tgenabled = 'O'),
         (select count(*) from tr where tgname = 'proteger_campos_sistema' and tgenabled = 'O'
            and relname in ('entregaveis', 'preferencias', 'marcas')) = 3
         and (select count(*) from tr where tgname = 'definir_atualizado_em' and tgenabled = 'O') = 6
  union all
  select 15, 'E-a e D: authenticated em entregaveis e execucoes só SELECT',
         'entregaveis S=' || has_table_privilege('authenticated', 'public.entregaveis', 'SELECT')
         || ' IUD=' || has_table_privilege('authenticated', 'public.entregaveis', 'INSERT,UPDATE,DELETE')
         || ' execucoes S=' || has_table_privilege('authenticated', 'public.execucoes', 'SELECT')
         || ' IUD=' || has_table_privilege('authenticated', 'public.execucoes', 'INSERT,UPDATE,DELETE'),
         has_table_privilege('authenticated', 'public.entregaveis', 'SELECT')
         and not has_table_privilege('authenticated', 'public.entregaveis', 'INSERT,UPDATE,DELETE')
         and has_table_privilege('authenticated', 'public.execucoes', 'SELECT')
         and not has_table_privilege('authenticated', 'public.execucoes', 'INSERT,UPDATE,DELETE')
  union all
  select 16, 'service_role sem SIUD nas 6 tabelas (B); anon sem privilégios nas 6 tabelas',
         'service_role=' || (select count(*) from t7 where relname <> 'decisoes_entregaveis'
                               and has_table_privilege('service_role', oid, 'SELECT,INSERT,UPDATE,DELETE'))
         || ' anon=' || (select count(*) from t7 where relname <> 'decisoes_entregaveis'
                               and has_table_privilege('anon', oid, 'SELECT,INSERT,UPDATE,DELETE')),
         (select count(*) from t7 where relname <> 'decisoes_entregaveis'
            and has_table_privilege('service_role', oid, 'SELECT,INSERT,UPDATE,DELETE')) = 0
         and (select count(*) from t7 where relname <> 'decisoes_entregaveis'
            and has_table_privilege('anon', oid, 'SELECT,INSERT,UPDATE,DELETE')) = 0
  union all
  select 17, 'RLS ativo nas 6 tabelas da app (esperado 6)',
         (select count(*) from t7 where relname <> 'decisoes_entregaveis' and relrowsecurity)::text,
         (select count(*) from t7 where relname <> 'decisoes_entregaveis' and relrowsecurity) = 6
  union all
  select 18, 'execuções abertas (pendente, em_curso, por_reconciliar) = 0',
         (select count(*) from public.execucoes where estado in ('pendente', 'em_curso', 'por_reconciliar'))::text,
         (select count(*) from public.execucoes where estado in ('pendente', 'em_curso', 'por_reconciliar')) = 0
)
select ordem, item, valor, case when ok then 'PASS' else 'FAIL' end as resultado
from chk
union all
select 99, 'RESUMO', null,
       'PASS=' || count(*) filter (where ok) || ' FAIL=' || count(*) filter (where not ok)
from chk
order by ordem;
