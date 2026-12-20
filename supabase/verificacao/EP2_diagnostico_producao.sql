-- VendaFlow AI · Etapa E-a em produção · EP2: diagnóstico ANTES da migração (SÓ LEITURA)
--
-- Onde correr: SQL Editor do projeto de PRODUÇÃO (vendaflow, dfoxwpntwqrhnlppjzjp), ANTES de
-- supabase/migrations/20261219130000_validacoes_protegidas.sql.
--
-- O que faz: conta linhas e procura dados que fariam a migração falhar (os 3 checks novos de
-- `entregaveis` são validados contra as linhas existentes) ou que o trigger novo de
-- `atualizado_em` não suportaria (coluna em falta). Não escreve nada.
--
-- Esperado: RESUMO "EP2 = PASS". Com "EP2 = FAIL", PARAR: não aplicar a migração.

with c as (
  select
    (select count(*) from public.entregaveis) as n_entregaveis,
    (select count(*) from public.preferencias) as n_preferencias,
    (select count(*) from public.marcas) as n_marcas,
    -- Check entregaveis_aprovado_exige_parecer: antes da migração não há parecer → qualquer 'aprovado' viola
    (select count(*) from public.entregaveis where estado = 'aprovado') as viola_aprovado,
    -- Check entregaveis_tecnica_exige_parecer: qualquer validado_tecnica = true viola
    (select count(*) from public.entregaveis where validado_tecnica) as viola_tecnica,
    -- Check entregaveis_rejeitado_exige_comentario
    (select count(*) from public.entregaveis where estado = 'rejeitado' and comentario is null) as viola_rejeitado,
    -- Informativo: validado_comercial = true já gravado (o trigger só recusa novas passagens a true)
    (select count(*) from public.entregaveis where validado_comercial)
      + (select count(*) from public.preferencias where validado_comercial)
      + (select count(*) from public.marcas where validado_comercial) as comercial_true,
    -- O trigger de atualizado_em precisa da coluna nas 6 tabelas
    (select count(*) from information_schema.columns
      where table_schema = 'public' and column_name = 'atualizado_em'
        and table_name in ('produtos', 'ofertas', 'execucoes', 'entregaveis', 'preferencias', 'marcas')) as tabelas_com_data,
    -- Estado de partida: nada da E-a aplicado
    (select count(*) from pg_trigger t
      where not t.tgisinternal and t.tgname in ('proteger_campos_sistema', 'definir_atualizado_em')) as triggers_e,
    (select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'entregaveis'
        and column_name in ('parecer_revisor', 'revisor_execucao_id')) as colunas_e
)
select 'LINHAS' as item,
       'entregaveis=' || n_entregaveis || ' preferencias=' || n_preferencias || ' marcas=' || n_marcas as valor
from c
union all
select 'VIOLACOES (esperado 0 0 0)',
       'aprovado=' || viola_aprovado || ' tecnica=' || viola_tecnica || ' rejeitado_sem_comentario=' || viola_rejeitado
from c
union all
select 'COMERCIAL_TRUE (informativo)', comercial_true::text from c
union all
select 'TABELAS_COM_ATUALIZADO_EM (esperado 6)', tabelas_com_data::text from c
union all
select 'E_JA_APLICADA (esperado triggers=0 colunas=0)', 'triggers=' || triggers_e || ' colunas=' || colunas_e from c
union all
select 'RESUMO',
       case when viola_aprovado = 0 and viola_tecnica = 0 and viola_rejeitado = 0
             and tabelas_com_data = 6 and triggers_e = 0 and colunas_e = 0
            then 'EP2 = PASS' else 'EP2 = FAIL' end
from c;
