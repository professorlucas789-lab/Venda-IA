-- 1B7.2 Verificação da migração 1B1 em PRODUÇÃO (SÓ LEITURA: só lê o catálogo, não escreve nada).
-- Correr no SQL Editor do projeto "vendaflow" ANTES e DEPOIS de aplicar
-- supabase/migrations/20261221120000_entregaveis_escrita_servidor.sql.
-- Esperado ANTES:  RESUMO "PASS=3 FAIL=6" (V1–V5 e V8 em FAIL, porque a 1B1 ainda não existe).
-- Esperado DEPOIS: RESUMO "PASS=9 FAIL=0".
with
f as (
  select n.nspname as esquema, p.proname as nome, p.oid, p.prosecdef as definer,
         coalesce(p.proconfig @> array['search_path=""'], false) as caminho_vazio
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'privado')
     and p.proname in ('criar_versao_entregavel', 'ligar_execucao_entregavel', 'gravar_conteudo_entregavel',
                       'gravar_parecer_entregavel', 'marcar_falha_entregavel')
),
aux as (
  select p.oid
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'privado'
     and p.proname in ('texto_valido', 'validar_conteudo_copy', 'validar_parecer_revisor', 'exigir_execucao_concluida')
),
c as (
  select 'V1 execucoes.entregavel_id (uuid) existe, sem chave estrangeira' as verificacao,
         (select count(*) from information_schema.columns
           where table_schema = 'public' and table_name = 'execucoes' and column_name = 'entregavel_id' and data_type = 'uuid') = 1
         and (select count(*) from pg_constraint k
                join pg_attribute a on a.attrelid = k.conrelid and a.attnum = any (k.conkey)
               where k.conrelid = 'public.execucoes'::regclass and k.contype = 'f' and a.attname = 'entregavel_id') = 0 as ok,
         'coluna=' || (select count(*) from information_schema.columns
           where table_schema = 'public' and table_name = 'execucoes' and column_name = 'entregavel_id') as encontrado
  union all
  select 'V2 entregaveis.motivo_falha existe (opcional)',
         (select count(*) from information_schema.columns
           where table_schema = 'public' and table_name = 'entregaveis' and column_name = 'motivo_falha' and is_nullable = 'YES') = 1,
         'coluna=' || (select count(*) from information_schema.columns
           where table_schema = 'public' and table_name = 'entregaveis' and column_name = 'motivo_falha')
  union all
  select 'V3 5 funcoes privado (DEFINER, search_path vazio) e 5 public (INVOKER)',
         (select count(*) from f where esquema = 'privado' and definer and caminho_vazio) = 5
         and (select count(*) from f where esquema = 'public' and not definer and caminho_vazio) = 5,
         'privado=' || (select count(*) from f where esquema = 'privado' and definer and caminho_vazio)
         || ' public=' || (select count(*) from f where esquema = 'public' and not definer and caminho_vazio)
  union all
  select 'V4 EXECUTE nas 10 funcoes: service_role sim; authenticated e anon nao',
         (select count(*) from f) = 10
         and (select count(*) from f where has_function_privilege('service_role', f.oid, 'EXECUTE')) = 10
         and (select count(*) from f where has_function_privilege('authenticated', f.oid, 'EXECUTE')
                                        or has_function_privilege('anon', f.oid, 'EXECUTE')) = 0,
         'existem=' || (select count(*) from f)
         || ' service_role=' || (select count(*) from f where has_function_privilege('service_role', f.oid, 'EXECUTE'))
         || ' auth/anon=' || (select count(*) from f where has_function_privilege('authenticated', f.oid, 'EXECUTE')
                                                         or has_function_privilege('anon', f.oid, 'EXECUTE'))
  union all
  select 'V5 4 funcoes auxiliares em privado, sem EXECUTE para ninguem da app',
         (select count(*) from aux) = 4
         and (select count(*) from aux where has_function_privilege('anon', aux.oid, 'EXECUTE')
                                          or has_function_privilege('authenticated', aux.oid, 'EXECUTE')
                                          or has_function_privilege('service_role', aux.oid, 'EXECUTE')) = 0,
         'existem=' || (select count(*) from aux)
  union all
  select 'V6 service_role sem CRUD nas 7 tabelas',
         (select count(*)
            from unnest(array['produtos', 'ofertas', 'execucoes', 'entregaveis', 'preferencias', 'marcas', 'decisoes_entregaveis']) t,
                 unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) pr
           where has_table_privilege('service_role', 'public.' || t, pr)) = 0,
         'privilegios=' || (select count(*)
            from unnest(array['produtos', 'ofertas', 'execucoes', 'entregaveis', 'preferencias', 'marcas', 'decisoes_entregaveis']) t,
                 unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) pr
           where has_table_privilege('service_role', 'public.' || t, pr))
  union all
  select 'V7 authenticated so le execucoes, entregaveis e decisoes_entregaveis',
         (select count(*)
            from unnest(array['execucoes', 'entregaveis', 'decisoes_entregaveis']) t,
                 unnest(array['INSERT', 'UPDATE', 'DELETE']) pr
           where has_table_privilege('authenticated', 'public.' || t, pr)) = 0,
         'escritas=' || (select count(*)
            from unnest(array['execucoes', 'entregaveis', 'decisoes_entregaveis']) t,
                 unnest(array['INSERT', 'UPDATE', 'DELETE']) pr
           where has_table_privilege('authenticated', 'public.' || t, pr))
  union all
  select 'V8 indice execucoes_entregavel_id_idx existe',
         to_regclass('public.execucoes_entregavel_id_idx') is not null,
         coalesce(to_regclass('public.execucoes_entregavel_id_idx')::text, 'ausente')
  union all
  select 'V9 0 execucoes abertas (pendente/em_curso)',
         (select count(*) from public.execucoes where estado in ('pendente', 'em_curso')) = 0,
         (select count(*)::text from public.execucoes where estado in ('pendente', 'em_curso'))
)
select verificacao, case when ok then 'PASS' else 'FAIL' end as resultado, encontrado from c
union all
select 'RESUMO', 'PASS=' || count(*) filter (where ok) || ' FAIL=' || count(*) filter (where not ok), '-' from c;
