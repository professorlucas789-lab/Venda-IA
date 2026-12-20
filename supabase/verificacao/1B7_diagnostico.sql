-- 1B7.1 Diagnóstico de produção (SÓ LEITURA: não altera nada).
-- Correr no SQL Editor do projeto de PRODUÇÃO "vendaflow", antes da migração 1B1.
-- Esperado: todas as linhas PASS e RESUMO "PASS=9 FAIL=0".
with c as (
  select 'D1 E-b: tabela decisoes_entregaveis existe' as verificacao,
         (to_regclass('public.decisoes_entregaveis') is not null) as ok,
         coalesce(to_regclass('public.decisoes_entregaveis')::text, 'ausente') as encontrado
  union all
  select 'D2 E-b: funcao public.decidir_entregavel existe',
         exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'decidir_entregavel'),
         (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname = 'decidir_entregavel')
  union all
  select 'D3 E-b: entregaveis tem grupo_id',
         exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'entregaveis' and column_name = 'grupo_id'),
         (select count(*)::text from information_schema.columns
           where table_schema = 'public' and table_name = 'entregaveis' and column_name = 'grupo_id')
  union all
  select 'D4 1B1 ausente: execucoes sem entregavel_id',
         not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'execucoes' and column_name = 'entregavel_id'),
         (select count(*)::text from information_schema.columns
           where table_schema = 'public' and table_name = 'execucoes' and column_name = 'entregavel_id')
  union all
  select 'D5 1B1 ausente: entregaveis sem motivo_falha',
         not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'entregaveis' and column_name = 'motivo_falha'),
         (select count(*)::text from information_schema.columns
           where table_schema = 'public' and table_name = 'entregaveis' and column_name = 'motivo_falha')
  union all
  select 'D6 1B1 ausente: 0 funcoes novas (public e privado)',
         (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'privado')
             and p.proname in ('criar_versao_entregavel', 'ligar_execucao_entregavel', 'gravar_conteudo_entregavel',
                               'gravar_parecer_entregavel', 'marcar_falha_entregavel', 'exigir_execucao_concluida',
                               'validar_conteudo_copy', 'validar_parecer_revisor', 'texto_valido')) = 0,
         (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'privado')
             and p.proname in ('criar_versao_entregavel', 'ligar_execucao_entregavel', 'gravar_conteudo_entregavel',
                               'gravar_parecer_entregavel', 'marcar_falha_entregavel', 'exigir_execucao_concluida',
                               'validar_conteudo_copy', 'validar_parecer_revisor', 'texto_valido'))
  union all
  select 'D7 historico: 9 versoes',
         (select count(*) from supabase_migrations.schema_migrations) = 9,
         (select count(*)::text from supabase_migrations.schema_migrations)
  union all
  select 'D8 historico: ultima versao 20261220120000 (E-b)',
         (select max(version) from supabase_migrations.schema_migrations) = '20261220120000',
         (select max(version) from supabase_migrations.schema_migrations)
  union all
  select 'D9 0 execucoes abertas (pendente/em_curso)',
         (select count(*) from public.execucoes where estado in ('pendente', 'em_curso')) = 0,
         (select count(*)::text from public.execucoes where estado in ('pendente', 'em_curso'))
)
select verificacao, case when ok then 'PASS' else 'FAIL' end as resultado, encontrado from c
union all
select 'RESUMO', 'PASS=' || count(*) filter (where ok) || ' FAIL=' || count(*) filter (where not ok), '-' from c;
