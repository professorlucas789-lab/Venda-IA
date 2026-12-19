-- VendaFlow AI · Etapa A em produção (bloco AP, 19/12/2026) · Consultas só de leitura
-- Correr cada bloco à parte no SQL Editor de produção ("PRO / vendaflow").
-- AP3 está em AP3_G1_verificacao.sql; AP.0 em AP0_diagnostico_producao.sql.

-- AP1 (critério corrigido): privilégios por omissão para tabelas novas em public.
-- PASS = anon e authenticated sem SELECT/INSERT/UPDATE/DELETE nas tabelas novas criadas por postgres.
-- As linhas de supabase_admin são o padrão da plataforma (iguais em testes) e não contam.
with acl as (
  select d.defaclrole::regrole::text as dono,
         a.grantee::regrole::text   as papel,
         a.privilege_type
  from pg_default_acl d, aclexplode(d.defaclacl) a
  where d.defaclnamespace = 'public'::regnamespace
    and d.defaclobjtype = 'r'
    and a.grantee <> 0
),
violacoes as (
  select 1 from acl
  where dono = 'postgres'
    and papel in ('anon', 'authenticated')
    and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')
)
select 'DETALHE' as linha, dono, papel,
       string_agg(privilege_type, ',' order by privilege_type) as privilegios
from acl
group by dono, papel
union all
select 'RESUMO', null, null,
       case when exists (select 1 from violacoes) then 'AP1 = FAIL' else 'AP1 = PASS' end;

-- AP6: resumo a acrescentar no fim de A_integridade_financeira_verificacao.sql (mesma execução).
-- select resultado, count(*) as n,
--        string_agg(criterio || ' · ' || teste, ' | ' order by ordem) filter (where resultado <> 'PASS') as nao_pass
-- from vf_resultados
-- group by resultado
-- order by resultado;

-- AP7: a execução antiga (MVP-0) ficou intacta depois da migração A.
with e as (select * from public.execucoes)
select 'DETALHE' as linha, e.estado, e.modelo, e.tokens_entrada, e.tokens_saida,
       e.custo_estimado_usd::text as custo, (e.chave_idempotencia is not null)::text as tem_chave
from e
union all
select 'RESUMO', null, null, null, null, null,
  case when (select count(*) from e) = 1
        and (select count(*) from e where estado = 'concluida') = 1
        and (select count(*) from e where chave_idempotencia is null) = 0
        and (select count(distinct (user_id, chave_idempotencia)) from e) = (select count(*) from e)
        and (select count(*) from e where custo_estimado_usd = 0.000300
                                     and tokens_entrada = 30 and tokens_saida = 9) = 1
       then 'AP7 = PASS' else 'AP7 = FAIL' end
from (select 1) x;

-- AP9: teste de ligação real em produção depois da migração A (painel = SQL).
with e as (select * from public.execucoes),
nova as (select * from e order by criado_em desc limit 1),
somas as (
  select
    coalesce(sum(custo_estimado_usd) filter (
      where (criado_em at time zone 'Africa/Luanda')::date = (now() at time zone 'Africa/Luanda')::date), 0) as hoje,
    coalesce(sum(custo_estimado_usd) filter (
      where date_trunc('month', criado_em at time zone 'Africa/Luanda') = date_trunc('month', now() at time zone 'Africa/Luanda')), 0) as mes
  from e
)
select 'NOVA' as linha, n.estado, n.modelo,
       n.tokens_entrada || '+' || n.tokens_saida as tokens,
       n.custo_estimado_usd::text as custo, (n.chave_idempotencia is not null)::text as tem_chave
from nova n
union all
select 'SOMAS', null, null, null, 'hoje=' || s.hoje || ' mes=' || s.mes, null from somas s
union all
select 'RESUMO', null, null, null, null,
  case when (select count(*) from e) = 2
        and (select estado from nova) = 'concluida'
        and (select custo_estimado_usd from nova) between 0.0001 and 0.001
        and (select count(*) from e where estado in ('pendente', 'em_curso')) = 0
        and (select count(*) from e where chave_idempotencia is null) = 0
        and (select round(hoje, 4) from somas) = 0.0003
        and (select round(mes, 4) from somas) = 0.0006
       then 'AP9 = PASS' else 'AP9 = FAIL' end;
