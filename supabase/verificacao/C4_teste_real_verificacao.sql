-- VendaFlow AI · Etapa C.4 (critérios EC1, EC2, EC9) · Teste real com a chave de testes no Preview
-- Onde correr: SQL Editor do projeto de TESTES (vendaflow-testes). Nunca em produção.
-- Só leitura: não altera nada. Vê os testes de ligação feitos depois da publicação da C.4
-- (19/12/2026 14:56 UTC). Primeira linha: RESUMO; depois, uma linha por execução.
--   EC1: concluida, custo < $0,01, origem tokens_reportados, eventos reservada → iniciada → concluida;
--   EC2: nenhum par de execuções com menos de 3 s entre si (um duplo clique conta como uma);
--   EC9: custo = tokens ao preço do Opus 5.5 ($4 / $20 por milhão), uma só tentativa, sem exceder a reserva.
with ult as (
  select e.*,
         ceil(e.tokens_entrada * 4 + e.tokens_saida * 20) / 1e6 as custo_uma_tentativa,
         extract(epoch from e.criado_em - lag(e.criado_em) over (order by e.criado_em)) as seg_desde_anterior
    from public.execucoes e
   where e.tipo = 'teste_ligacao'
     and e.criado_em >= timestamptz '2026-12-19 14:56:08+00'
), ev as (
  select x.execucao_id, string_agg(x.evento, ' → ' order by x.id) as eventos
    from public.execucoes_eventos x
   where x.execucao_id in (select id from ult)
   group by x.execucao_id
), linhas as (
  select u.*, ev.eventos,
         (u.estado = 'concluida' and u.custo_estimado_usd < 0.01 and u.origem_custo = 'tokens_reportados'
          and ev.eventos = 'reservada → iniciada → concluida') as ec1,
         (u.custo_estimado_usd = u.custo_uma_tentativa and not u.excedeu_reserva
          and u.custo_estimado_usd <= u.custo_previsto_usd) as ec9
    from ult u left join ev on ev.execucao_id = u.id
), mes as (
  select coalesce(sum(case e.estado
           when 'concluida' then e.custo_estimado_usd
           when 'falhou' then e.custo_estimado_usd
           when 'pendente' then case when now() - e.criado_em > interval '10 minutes' then 0
                                     else greatest(e.custo_estimado_usd, e.custo_previsto_usd) end
           when 'em_curso' then greatest(e.custo_estimado_usd, e.custo_previsto_usd)
           when 'por_reconciliar' then greatest(e.custo_estimado_usd, e.custo_previsto_usd)
           else 0 end) filter (where e.criado_em >= date_trunc('day', now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda'), 0) as dia,
         coalesce(sum(case e.estado
           when 'concluida' then e.custo_estimado_usd
           when 'falhou' then e.custo_estimado_usd
           when 'pendente' then case when now() - e.criado_em > interval '10 minutes' then 0
                                     else greatest(e.custo_estimado_usd, e.custo_previsto_usd) end
           when 'em_curso' then greatest(e.custo_estimado_usd, e.custo_previsto_usd)
           when 'por_reconciliar' then greatest(e.custo_estimado_usd, e.custo_previsto_usd)
           else 0 end), 0) as mes
    from public.execucoes e
   where e.criado_em >= date_trunc('month', now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda'
)
select 'RESUMO' as hora_luanda,
       'execucoes=' || count(*) as estado,
       null::numeric as custo, null::numeric as reservado,
       null::integer as tok_in, null::integer as tok_out,
       'EC1=' || case when count(*) > 0 and bool_and(ec1) then 'PASS' else 'FAIL' end
       || ' EC2=' || case when count(*) > 0 and coalesce(min(seg_desde_anterior), 999) >= 3 then 'PASS' else 'FAIL' end
       || ' EC9=' || case when count(*) > 0 and bool_and(ec9) then 'PASS' else 'FAIL' end as eventos,
       'painel: hoje=$' || (select dia from mes) || ' mes=$' || (select mes from mes) as veredicto
  from linhas
union all
select to_char(l.criado_em at time zone 'Africa/Luanda', 'HH24:MI:SS'),
       l.estado, l.custo_estimado_usd, l.custo_previsto_usd, l.tokens_entrada, l.tokens_saida,
       l.eventos,
       case when l.ec1 and l.ec9 then 'PASS' else 'FAIL' end
       || coalesce(' | ' || round(l.seg_desde_anterior, 1) || ' s desde a anterior', '')
  from linhas l
order by 1 desc;
