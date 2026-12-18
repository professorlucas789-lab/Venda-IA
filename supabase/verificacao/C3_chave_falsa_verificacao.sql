-- VendaFlow AI · Etapa C.3 (critério EC5) · Chave Anthropic falsa no Preview
-- Onde correr: SQL Editor do projeto de TESTES (vendaflow-testes). Nunca em produção.
-- Só leitura: não altera nada. Mostra as execuções de teste de ligação dos últimos 30 minutos,
-- com os eventos de cada uma e o veredicto dos critérios C3-4, C3-5 e C3-6.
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
  select coalesce(sum(case e.estado
           when 'concluida' then e.custo_estimado_usd
           when 'falhou' then e.custo_estimado_usd
           when 'pendente' then case when now() - e.criado_em > interval '10 minutes' then 0
                                     else greatest(e.custo_estimado_usd, e.custo_previsto_usd) end
           when 'em_curso' then greatest(e.custo_estimado_usd, e.custo_previsto_usd)
           when 'por_reconciliar' then greatest(e.custo_estimado_usd, e.custo_previsto_usd)
           else 0 end), 0) as gasto_mes
    from public.execucoes e
   where e.criado_em >= date_trunc('month', now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda'
)
select to_char(u.criado_em at time zone 'Africa/Luanda', 'HH24:MI:SS') as hora_luanda,
       u.estado,
       u.custo_estimado_usd as custo,
       u.custo_previsto_usd as reservado,
       u.origem_custo,
       left(u.erro, 80) as erro,
       ev.eventos,
       ev.consumiu,
       (select gasto_mes from dia) as gasto_mes_total,
       case when u.estado = 'falhou' and u.custo_estimado_usd = 0 and u.origem_custo = 'sem_custo'
             and u.erro is not null
             and ev.eventos = 'reservada → iniciada → falhou' and ev.consumiu = 'nao'
             and (select gasto_mes from dia) = 0
            then 'PASS' else 'FAIL' end as veredicto
  from ult u
  left join ev on ev.execucao_id = u.id
 order by u.criado_em desc;
