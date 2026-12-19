-- VendaFlow AI · Etapa C.5 · Passo 3 de 3 · Apaga as 2 funções temporárias e verifica (só leitura no resto)
-- Onde correr: SQL Editor do projeto de TESTES (topo: "vendaflow-testes · FREE"). NUNCA em produção.
-- Correr DEPOIS do script PowerShell (passo 2). Pode correr-se mais de uma vez.
-- Avalia a execução mais recente do script (a partir da última linha com agente 'vf_c5_ec4').

drop function if exists public.vf_c5_diagnostico();
drop function if exists public.vf_c5_reter_bloqueio(numeric);
notify pgrst, 'reload schema';

with
ini as (
  select max(e.criado_em) as t
    from public.execucoes e
   where e.tipo = 'vf_c5' and e.agente = 'vf_c5_ec4'
),
x as (
  select e.*
    from public.execucoes e, ini
   where e.tipo = 'vf_c5' and ini.t is not null and e.criado_em >= ini.t
),
ev as (
  select v.*, x.agente
    from public.execucoes_eventos v
    join x on x.id = v.execucao_id
),
seq as (
  select x.id, x.agente,
         string_agg(v.evento, ' → ' order by v.criado_em, v.id) as eventos
    from x left join public.execucoes_eventos v on v.execucao_id = x.id
   group by x.id, x.agente
),
dia as (
  select date_trunc('day', now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda' as d,
         date_trunc('month', now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda' as m
),
gasto as (
  select coalesce(sum(privado.custo_que_conta(e.estado, e.custo_estimado_usd, e.custo_previsto_usd, e.criado_em))
                    filter (where e.criado_em >= dia.d), 0) as hoje,
         coalesce(sum(privado.custo_que_conta(e.estado, e.custo_estimado_usd, e.custo_previsto_usd, e.criado_em)), 0) as mes
    from public.execucoes e, dia
   where e.criado_em >= dia.m
),
c as (
  select 'C5-2' as criterio,
         (select count(*) from x where agente = 'vf_c5_v1_sessao') = 0 as ok,
         'linhas da tentativa com sessão = ' || (select count(*) from x where agente = 'vf_c5_v1_sessao') as detalhe
  union all
  select 'C5-3',
         (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('vf_c5_diagnostico', 'vf_c5_reter_bloqueio')) = 0,
         'funções temporárias restantes = ' || (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('vf_c5_diagnostico', 'vf_c5_reter_bloqueio'))
  union all
  select 'C5-4',
         coalesce((select x.estado = 'falhou' and x.custo_estimado_usd = 0 and s.eventos = 'reservada → iniciada → por_reconciliar → reconciliada'
                     and exists (select 1 from ev where ev.execucao_id = x.id and ev.evento = 'por_reconciliar' and ev.ator = 'expiracao'
                                   and (ev.dados->>'custo_assumido')::numeric = 0.010000)
                     from x join seq s on s.id = x.id where x.agente = 'vf_c5_ec4'), false),
         coalesce((select s.eventos || ' | custo_assumido=' || coalesce((select ev.dados->>'custo_assumido' from ev
                     where ev.execucao_id = x.id and ev.evento = 'por_reconciliar'), 'nenhum') || ' | final ' || x.estado || ' $' || x.custo_estimado_usd
                     from x join seq s on s.id = x.id where x.agente = 'vf_c5_ec4'), 'sem linha EC4')
  union all
  select 'C5-5',
         (select count(*) from x where agente = 'vf_c5_c2') = 1,
         'linhas com a chave repetida = ' || (select count(*) from x where agente = 'vf_c5_c2')
  union all
  select 'C5-6',
         coalesce((select x.estado = 'concluida'
                     and ((x.tokens_entrada, x.tokens_saida, x.custo_estimado_usd) in ((10, 5, 0.000140), (20, 7, 0.000220)))
                     and (select count(*) from ev where ev.execucao_id = x.id and ev.evento = 'concluida') = 1
                     from x where x.agente = 'vf_c5_c3'), false),
         coalesce((select x.estado || ' ' || x.tokens_entrada || '+' || x.tokens_saida || ' tokens $' || x.custo_estimado_usd
                     || ' | eventos concluida = ' || (select count(*) from ev where ev.execucao_id = x.id and ev.evento = 'concluida')
                     from x where x.agente = 'vf_c5_c3'), 'sem linha C3')
  union all
  select 'C5-7',
         (select count(*) from x where agente = 'vf_c5_c5') = 0,
         'linhas da reserva com bloqueio retido = ' || (select count(*) from x where agente = 'vf_c5_c5')
  union all
  select 'C5-8',
         (select count(*) from x where agente = 'vf_c5_c1') = 10
         and (select string_agg(to_char((ev.dados->>'gasto_dia')::numeric, 'FM0.000000'), ',' order by (ev.dados->>'gasto_dia')::numeric)
                from ev where ev.agente = 'vf_c5_c1' and ev.evento = 'reservada') = '3.000000,3.500000,4.000000,4.500000'
         and (select count(*) from ev where ev.agente = 'vf_c5_c1' and ev.evento = 'bloqueada' and ev.dados->>'motivo' = 'dia') = 6,
         'linhas=' || (select count(*) from x where agente = 'vf_c5_c1')
         || ' aceites=' || (select count(*) from ev where ev.agente = 'vf_c5_c1' and ev.evento = 'reservada')
         || ' (gasto_dia ' || coalesce((select string_agg(to_char((ev.dados->>'gasto_dia')::numeric, 'FM0.000000'), ' / ' order by (ev.dados->>'gasto_dia')::numeric)
                from ev where ev.agente = 'vf_c5_c1' and ev.evento = 'reservada'), '-') || ')'
         || ' bloqueadas_dia=' || (select count(*) from ev where ev.agente = 'vf_c5_c1' and ev.evento = 'bloqueada' and ev.dados->>'motivo' = 'dia')
  union all
  select 'C5-9',
         (select count(*) from x where agente = 'vf_c5_c4') = 3
         and (select count(*) from ev where ev.agente = 'vf_c5_c4' and ev.evento = 'reservada') <= 1
         and not exists (select 1 from ev where ev.evento = 'reservada'
                           and (ev.dados->>'gasto_dia')::numeric + (ev.dados->>'reserva')::numeric > 5.00),
         'linhas=' || (select count(*) from x where agente = 'vf_c5_c4')
         || ' aceites=' || (select count(*) from ev where ev.agente = 'vf_c5_c4' and ev.evento = 'reservada')
         || ' | reservas desta execução acima de $5 = ' || (select count(*) from ev where ev.evento = 'reservada'
                           and (ev.dados->>'gasto_dia')::numeric + (ev.dados->>'reserva')::numeric > 5.00)
  union all
  select 'ORFAOS',
         (select count(*) from x where estado in ('pendente', 'em_curso', 'por_reconciliar')) = 0,
         'execuções desta corrida ainda abertas = ' || (select count(*) from x where estado in ('pendente', 'em_curso', 'por_reconciliar'))
)
select 'RESUMO' as criterio,
       'PASS=' || count(*) filter (where ok) || ' FAIL=' || count(*) filter (where not ok) as resultado,
       'linhas da corrida=' || (select count(*) from x) || ' | painel: hoje=$' || (select to_char(hoje, 'FM0.000000') from gasto)
       || ' mes=$' || (select to_char(mes, 'FM0.000000') from gasto) || ' | início ' ||
       coalesce((select to_char(t at time zone 'Africa/Luanda', 'YYYY-MM-DD HH24:MI:SS') from ini), 'sem corrida') || ' (Luanda)' as detalhe,
       0 as ordem
  from c
union all
select criterio, case when ok then 'PASS' else 'FAIL' end, detalhe, 1 from c
order by ordem, criterio;
