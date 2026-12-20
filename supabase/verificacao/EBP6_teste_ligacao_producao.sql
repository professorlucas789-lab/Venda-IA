-- VendaFlow AI · Etapa E-b em produção · EBP6: teste de ligação real DEPOIS da migração E-b (só leitura, PRODUÇÃO)
-- Correr no SQL Editor da produção DEPOIS de um único clique em "Testar ligação" (código publicado sem alterações).
-- Esperado: 6 execuções; a nova 'concluida', 'tokens_reportados', custo ~$0,0003, eventos
-- 'reservada>iniciada>concluida'; 0 execuções abertas; RESUMO "EBP6 = PASS".
-- Prova que as funções financeiras continuam a gravar depois da E-b (USAGE novo em privado para authenticated).
-- Comparar HOJE e MES com o painel do Assistente (devem ser iguais, arredondados a 4 casas).

with e as (select * from public.execucoes),
nova as (select * from e order by criado_em desc limit 1),
ev as (
  select string_agg(x.evento, '>' order by x.id) as seq, count(*) as n
  from public.execucoes_eventos x
  where x.execucao_id = (select id from nova)
),
somas as (
  select
    coalesce(sum(custo_estimado_usd) filter (
      where (criado_em at time zone 'Africa/Luanda')::date = (now() at time zone 'Africa/Luanda')::date), 0) as hoje,
    coalesce(sum(custo_estimado_usd) filter (
      where date_trunc('month', criado_em at time zone 'Africa/Luanda') = date_trunc('month', now() at time zone 'Africa/Luanda')), 0) as mes
  from e
),
abertas as (
  select count(*) as n from e where estado in ('pendente', 'em_curso', 'por_reconciliar')
)
select 'EXEC ' || row_number() over (order by criado_em) as linha,
       to_char(criado_em at time zone 'Africa/Luanda', 'YYYY-MM-DD HH24:MI') || ' Luanda' as quando,
       estado, coalesce(origem_custo, '-') as origem,
       tokens_entrada || '+' || tokens_saida as tokens,
       custo_estimado_usd::text as custo
from e
union all
select 'EVENTOS_NOVA', null, null, null, (select n from ev)::text, (select seq from ev)
union all
select 'SOMAS', null, null, null, null, 'hoje=' || round(s.hoje, 4) || ' mes=' || round(s.mes, 4) from somas s
union all
select 'ABERTAS', null, null, null, null, (select n from abertas)::text
union all
select 'RESUMO', null, null, null, null,
  case when (select count(*) from e) = 6
        and (select estado from nova) = 'concluida'
        and (select origem_custo from nova) = 'tokens_reportados'
        and (select custo_estimado_usd from nova) between 0.0001 and 0.001
        and (select seq from ev) = 'reservada>iniciada>concluida'
        and (select n from abertas) = 0
        and (select count(*) from e where chave_idempotencia is null) = 0
       then 'EBP6 = PASS' else 'EBP6 = FAIL' end
order by 1;
