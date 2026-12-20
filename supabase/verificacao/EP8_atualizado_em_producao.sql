-- VendaFlow AI · Etapa E-a em produção · EP8: data de alteração gravada pela base (SÓ LEITURA)
--
-- Onde correr: SQL Editor da PRODUÇÃO, DEPOIS da publicação do código novo (EP7), com um produto de
-- teste chamado exatamente "Teste EP8" que foi criado e depois só mudou de ESTADO (sem editar).
-- O código novo (`mudarEstado`) já não envia `atualizado_em`: se a data mudou, foi o trigger
-- `definir_atualizado_em` (relógio da base) que a gravou.
--
-- Esperado: 1 produto; estado diferente de 'ideia'; atualizado_em > criado_em; atualizado_em há
-- menos de 30 minutos; RESUMO "EP8 = PASS". Depois disto, apagar o produto na aplicação.

with p as (
  select nome, estado, criado_em, atualizado_em
  from public.produtos
  where nome = 'Teste EP8'
)
select 'PRODUTO' as linha,
       nome || ' · estado=' || estado
       || ' · criado=' || to_char(criado_em at time zone 'Africa/Luanda', 'HH24:MI:SS')
       || ' · alterado=' || to_char(atualizado_em at time zone 'Africa/Luanda', 'HH24:MI:SS')
       || ' (Luanda)' as valor
from p
union all
select 'RESUMO',
       case when (select count(*) from p) = 1
             and (select estado from p) <> 'ideia'
             and (select atualizado_em > criado_em from p)
             and (select atualizado_em > now() - interval '30 minutes' from p)
            then 'EP8 = PASS' else 'EP8 = FAIL' end;
