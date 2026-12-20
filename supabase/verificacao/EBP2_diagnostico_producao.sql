-- VendaFlow AI · Etapa E-b em produção · EBP2: diagnóstico ANTES da migração (SÓ LEITURA)
--
-- Onde correr: SQL Editor do projeto de PRODUÇÃO (vendaflow, dfoxwpntwqrhnlppjzjp), ANTES de
-- supabase/migrations/20261220120000_entregaveis_versoes_decisoes.sql.
--
-- O que faz: confirma que a produção está no ponto de partida esperado (E-a aplicada, E-b não) e
-- procura dados que fariam a migração falhar:
--   - entregaveis_versao_inicial_check: as linhas antigas ficam com motivo 'inicial' e grupo_id = id,
--     por isso têm de ter versao = 1;
--   - entregaveis_uma_geracao_por_oferta: no máximo uma linha em 'rascunho'/'em_revisao' por oferta;
--   - entregaveis_estado_check: só os 6 estados atuais.
-- Não escreve nada.
--
-- Esperado: RESUMO "EBP2 = PASS". Com "EBP2 = FAIL", PARAR: não aplicar a migração.

with c as (
  select
    (select count(*) from public.entregaveis) as n_entregaveis,
    (select count(*) from public.preferencias) as n_preferencias,
    (select count(*) from public.execucoes) as n_execucoes,
    -- Violações que fariam a migração falhar
    (select count(*) from public.entregaveis where versao <> 1) as viola_versao,
    (select coalesce(sum(n - 1), 0) from (
        select count(*) as n from public.entregaveis
         where estado in ('rascunho', 'em_revisao') and oferta_id is not null
         group by oferta_id having count(*) > 1) d) as viola_geracao,
    (select count(*) from public.entregaveis
      where estado not in ('rascunho', 'em_revisao', 'aguarda_aprovacao', 'aprovado', 'corrigir', 'rejeitado')) as viola_estado,
    -- Ponto de partida: E-a aplicada
    (select count(*) from pg_trigger t join pg_class r on r.oid = t.tgrelid
      where not t.tgisinternal and r.relnamespace = 'public'::regnamespace
        and t.tgname = 'proteger_campos_sistema') as e_a_protecao,
    (select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'entregaveis'
        and column_name in ('parecer_revisor', 'revisor_execucao_id')) as e_a_colunas,
    -- Ponto de partida: nada da E-b aplicado
    (select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'entregaveis'
        and column_name in ('grupo_id', 'motivo_versao', 'mercado', 'idioma', 'moeda',
                            'chave_idempotencia', 'contexto_geracao')) as e_b_colunas,
    (select count(*) from pg_class where relnamespace = 'public'::regnamespace
        and relname = 'decisoes_entregaveis') as e_b_tabela,
    (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'privado')
        and p.proname in ('decidir_entregavel', 'entregaveis_transicao', 'impedir_alteracao_decisao')) as e_b_funcoes,
    has_schema_privilege('authenticated', 'privado', 'USAGE') as e_b_usage,
    -- Histórico de migrações: 8 versões, a última é 20261219140000
    (select count(*) from supabase_migrations.schema_migrations) as hist_n,
    (select max(version) from supabase_migrations.schema_migrations) as hist_max
)
select 'LINHAS (informativo)' as item,
       'entregaveis=' || n_entregaveis || ' preferencias=' || n_preferencias || ' execucoes=' || n_execucoes as valor
from c
union all
select 'VIOLACOES (esperado 0 0 0)',
       'versao<>1=' || viola_versao || ' geracao_duplicada=' || viola_geracao || ' estado_invalido=' || viola_estado
from c
union all
select 'E_A_APLICADA (esperado protecao=3 colunas=2)',
       'protecao=' || e_a_protecao || ' colunas=' || e_a_colunas
from c
union all
select 'E_B_JA_APLICADA (esperado 0 0 0 false)',
       'colunas=' || e_b_colunas || ' tabela=' || e_b_tabela || ' funcoes=' || e_b_funcoes || ' usage_privado=' || e_b_usage
from c
union all
select 'HISTORICO (esperado 8 versões, última 20261219140000)',
       'versoes=' || hist_n || ' ultima=' || hist_max
from c
union all
select 'RESUMO',
       case when viola_versao = 0 and viola_geracao = 0 and viola_estado = 0
             and e_a_protecao = 3 and e_a_colunas = 2
             and e_b_colunas = 0 and e_b_tabela = 0 and e_b_funcoes = 0 and not e_b_usage
             and hist_n = 8 and hist_max = '20261219140000'
            then 'EBP2 = PASS' else 'EBP2 = FAIL' end
from c;
