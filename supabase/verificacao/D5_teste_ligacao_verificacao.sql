-- VendaFlow AI · Etapa D (ensaio em testes) · DT4: teste de ligação depois da revogação
-- Onde correr: SQL Editor do projeto de TESTES (vendaflow-testes). Nunca em produção.
-- Só leitura: não altera nada.
-- Mostra os testes de ligação dos últimos 30 minutos, com os eventos de cada um, o veredicto de DT4
-- e o gasto que o painel deve mostrar (hoje e mês, dia e mês de Luanda).
with ult as (
  select e.*
    from public.execucoes e
   where e.tipo = 'teste_ligacao'
     and e.criado_em > now() - interval '30 minutes'
), ev as (
  select x.execucao_id,
         string_agg(x.evento, ' → ' order by x.id) as eventos,
         max(x.dados ->> 'consumiu') filter (where x.evento = 'falhou') as consumiu
    from public.execucoes_eventos x
   where x.execucao_id in (select id from ult)
   group by x.execucao_id
), dia as (
  select date_trunc('day', now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda' as d,
         date_trunc('month', now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda' as m
), gasto as (
  select coalesce(sum(privado.custo_que_conta(e.estado, e.custo_estimado_usd, e.custo_previsto_usd, e.criado_em))
                    filter (where e.criado_em >= dia.d), 0) as hoje,
         coalesce(sum(privado.custo_que_conta(e.estado, e.custo_estimado_usd, e.custo_previsto_usd, e.criado_em)), 0) as mes
    from public.execucoes e, dia
   where e.criado_em >= dia.m
)
select to_char(u.criado_em at time zone 'Africa/Luanda', 'HH24:MI:SS') as hora_luanda,
       u.estado,
       u.custo_estimado_usd as custo,
       u.origem_custo,
       left(u.erro, 60) as erro,
       ev.eventos,
       ev.consumiu,
       'hoje=$' || (select to_char(hoje, 'FM0.000000') from gasto)
         || ' mes=$' || (select to_char(mes, 'FM0.000000') from gasto) as painel,
       case when u.estado = 'falhou' and u.custo_estimado_usd = 0 and u.origem_custo = 'sem_custo'
             and u.erro is not null
             and ev.eventos = 'reservada → iniciada → falhou' and ev.consumiu = 'nao'
            then 'PASS' else 'FAIL' end as dt4
  from ult u
  left join ev on ev.execucao_id = u.id
 order by u.criado_em desc;
