-- VendaFlow AI · Etapa C do contrato de integridade · Paridade SQL ↔ TypeScript (critério EC6)
--
-- GERADO por scripts/gerar-paridade-sql.mjs a partir de supabase/verificacao/casos-fronteira.json.
-- NÃO EDITAR À MÃO: alterar o JSON e voltar a gerar. Os mesmos casos correm em src/lib/ia/paridade.test.ts.
--
-- Onde correr: SQL Editor do projeto de TESTES (vendaflow-testes). Nunca em produção.
--
-- O que faz:
--   - para cada caso F1–F10: cria as linhas do histórico (instantes relativos a now(), ao início do
--     dia ou ao início do mês de Luanda), chama public.reservar_execucao como service_role e compara
--     "permitido" e "motivo" com o esperado; em F9/F10 confere também o estado da linha aberta depois;
--   - F11: confirma que as entradas inválidas são recusadas com o código 22023;
--   - cada caso corre numa subtransação que termina SEMPRE desfeita (exceção VFX01): nada fica gravado;
--   - no fim, mostra o gasto real do dia e do mês (regra 3.5, separado em gasto e reservado) para
--     comparar com o painel do Preview.
-- O que NÃO faz: não cria utilizadores, não altera permissões, não apaga dados reais.
-- Utilizador usado: o primeiro de auth.users (lido, nunca alterado).

drop table if exists pg_temp.vf_resultados;
create temp table vf_resultados (
  ordem serial,
  caso text not null,
  descricao text not null,
  resultado text not null,
  detalhe text
);

create or replace function pg_temp.vf_reg(p_caso text, p_descricao text, p_resultado text, p_detalhe text)
returns void language sql as $$
  insert into vf_resultados (caso, descricao, resultado, detalhe)
  values (p_caso, p_descricao, coalesce(p_resultado, 'FAIL'), p_detalhe)
$$;

do $vf$
declare
  c_json constant jsonb := $casos${"versao":1,"descricao":"Casos de fronteira F1–F11 do contrato de integridade (secções 5.3 e 5.4). Ficheiro ÚNICO, usado pelos testes de src/lib/ia/limites.ts e pelo script SQL da etapa C. Os instantes são relativos a uma âncora: 'agora', 'inicio_dia' (00:00 de hoje em Luanda) ou 'inicio_mes' (dia 1, 00:00 em Luanda), mais deslocamento_s segundos. O TypeScript usa agora_ts como 'agora'; o SQL usa now(). Em SQL, F3–F10 só são fiáveis com o gasto real do dia e do mês descontado e fora do primeiro dia do mês (ver A_integridade_financeira_verificacao.sql).","agora_ts":"2026-12-15T11:00:00Z","limites":{"por_execucao":0.5,"por_dia":5,"por_mes":30},"casos":[{"id":"F1","descricao":"Reserva de $0,500000 → permitido","historico":[],"reserva":0.5,"esperado":{"permitido":true,"motivo":null}},{"id":"F2","descricao":"Reserva de $0,500001 → bloqueado (execução)","historico":[],"reserva":0.500001,"esperado":{"permitido":false,"motivo":"execucao"}},{"id":"F3","descricao":"Gasto do dia $4,50 + reserva $0,50 = $5,00 → permitido","historico":[{"estado":"concluida","custo_estimado":4.5,"custo_previsto":0,"ancora":"agora","deslocamento_s":-60}],"reserva":0.5,"esperado":{"permitido":true,"motivo":null}},{"id":"F4","descricao":"Gasto do dia $4,50 + reserva $0,500001 → bloqueado pelo limite POR EXECUÇÃO, que é verificado primeiro (ordem execução → mês → dia). Texto corrigido na etapa B; a fronteira do dia está em F4b e F4c","historico":[{"estado":"concluida","custo_estimado":4.5,"custo_previsto":0,"ancora":"agora","deslocamento_s":-60}],"reserva":0.500001,"esperado":{"permitido":false,"motivo":"execucao"}},{"id":"F4b","descricao":"Gasto do dia $4,60 + reserva $0,400001 = $5,000001 → bloqueado (dia)","historico":[{"estado":"concluida","custo_estimado":4.6,"custo_previsto":0,"ancora":"agora","deslocamento_s":-60}],"reserva":0.400001,"esperado":{"permitido":false,"motivo":"dia"}},{"id":"F4c","descricao":"Gasto do dia $4,60 + reserva $0,40 = $5,00 → permitido","historico":[{"estado":"concluida","custo_estimado":4.6,"custo_previsto":0,"ancora":"agora","deslocamento_s":-60}],"reserva":0.4,"esperado":{"permitido":true,"motivo":null}},{"id":"F5","descricao":"Gasto do mês $29,90 (fora de hoje) + reserva $0,10 = $30,00 → permitido","historico":[{"estado":"concluida","custo_estimado":29.9,"custo_previsto":0,"ancora":"inicio_mes","deslocamento_s":3600}],"reserva":0.1,"esperado":{"permitido":true,"motivo":null}},{"id":"F6","descricao":"Gasto do mês $29,90 (fora de hoje) + reserva $0,100001 → bloqueado (mês)","historico":[{"estado":"concluida","custo_estimado":29.9,"custo_previsto":0,"ancora":"inicio_mes","deslocamento_s":3600}],"reserva":0.100001,"esperado":{"permitido":false,"motivo":"mes"}},{"id":"F7a","descricao":"$4,90 às 23:59:59 de ontem (Luanda) + reserva $0,50 → permitido (dias diferentes)","historico":[{"estado":"concluida","custo_estimado":4.9,"custo_previsto":0,"ancora":"inicio_dia","deslocamento_s":-1}],"reserva":0.5,"esperado":{"permitido":true,"motivo":null}},{"id":"F7b","descricao":"$4,90 às 00:00:00 de hoje (Luanda) + reserva $0,50 → bloqueado (dia)","historico":[{"estado":"concluida","custo_estimado":4.9,"custo_previsto":0,"ancora":"inicio_dia","deslocamento_s":0}],"reserva":0.5,"esperado":{"permitido":false,"motivo":"dia"}},{"id":"F8a","descricao":"$29,90 às 00:30 de Luanda do dia 1 (23:30 UTC do último dia do mês anterior) + reserva $0,50 → bloqueado (mês novo)","historico":[{"estado":"concluida","custo_estimado":29.9,"custo_previsto":0,"ancora":"inicio_mes","deslocamento_s":1800}],"reserva":0.5,"esperado":{"permitido":false,"motivo":"mes"}},{"id":"F8b","descricao":"$29,90 às 23:30 de Luanda do último dia do mês anterior + reserva $0,50 → permitido","historico":[{"estado":"concluida","custo_estimado":29.9,"custo_previsto":0,"ancora":"inicio_mes","deslocamento_s":-1800}],"reserva":0.5,"esperado":{"permitido":true,"motivo":null}},{"id":"F9a","descricao":"Dia $4,10 + pendente de $0,50 com 9:59 min (conta a reserva) + nova $0,50 = $5,10 → bloqueado (dia)","historico":[{"estado":"concluida","custo_estimado":4.1,"custo_previsto":0,"ancora":"agora","deslocamento_s":-60},{"estado":"pendente","custo_estimado":0,"custo_previsto":0.5,"ancora":"agora","deslocamento_s":-599}],"reserva":0.5,"esperado":{"permitido":false,"motivo":"dia"},"sql_estado_depois":"pendente"},{"id":"F9b","descricao":"Dia $4,10 + pendente de $0,50 com 10:01 min (conta 0) + nova $0,50 = $4,60 → permitido","historico":[{"estado":"concluida","custo_estimado":4.1,"custo_previsto":0,"ancora":"agora","deslocamento_s":-60},{"estado":"pendente","custo_estimado":0,"custo_previsto":0.5,"ancora":"agora","deslocamento_s":-601}],"reserva":0.5,"esperado":{"permitido":true,"motivo":null},"sql_estado_depois":"falhou"},{"id":"F9c","descricao":"Dia $4,10 + em_curso de $0,50 com 9:59 min (conta a reserva) + nova $0,50 → bloqueado (dia)","historico":[{"estado":"concluida","custo_estimado":4.1,"custo_previsto":0,"ancora":"agora","deslocamento_s":-60},{"estado":"em_curso","custo_estimado":0,"custo_previsto":0.5,"ancora":"agora","deslocamento_s":-599}],"reserva":0.5,"esperado":{"permitido":false,"motivo":"dia"},"sql_estado_depois":"em_curso"},{"id":"F9d","descricao":"Dia $4,10 + em_curso de $0,50 com 10:01 min (conta a reserva inteira, custo assumido) + nova $0,50 → bloqueado (dia)","historico":[{"estado":"concluida","custo_estimado":4.1,"custo_previsto":0,"ancora":"agora","deslocamento_s":-60},{"estado":"em_curso","custo_estimado":0,"custo_previsto":0.5,"ancora":"agora","deslocamento_s":-601}],"reserva":0.5,"esperado":{"permitido":false,"motivo":"dia"},"sql_estado_depois":"por_reconciliar"},{"id":"F10","descricao":"Dia $4,10 + por_reconciliar de $0,50 (há 1 hora; conta a reserva inteira) + nova $0,50 → bloqueado (dia)","historico":[{"estado":"concluida","custo_estimado":4.1,"custo_previsto":0,"ancora":"agora","deslocamento_s":-60},{"estado":"por_reconciliar","custo_estimado":0,"custo_previsto":0.5,"ancora":"agora","deslocamento_s":-3600}],"reserva":0.5,"esperado":{"permitido":false,"motivo":"dia"},"sql_estado_depois":"por_reconciliar"}],"invalidos":[{"id":"F11-1","descricao":"Reserva negativa","operacao":"reservar","reserva":-0.01},{"id":"F11-2","descricao":"Reserva NaN","operacao":"reservar","reserva":"NaN"},{"id":"F11-3","descricao":"Reserva nula","operacao":"reservar","reserva":null},{"id":"F11-4","descricao":"Reserva acima de 1000","operacao":"reservar","reserva":1000.01},{"id":"F11-5","descricao":"Tokens não inteiros ao concluir","operacao":"concluir","tokens_entrada":1.5,"tokens_saida":1,"custo":0},{"id":"F11-6","descricao":"Tokens negativos ao concluir","operacao":"concluir","tokens_entrada":-1,"tokens_saida":1,"custo":0},{"id":"F11-7","descricao":"Custo negativo ao concluir","operacao":"concluir","tokens_entrada":1,"tokens_saida":1,"custo":-0.000001},{"id":"F11-8","descricao":"Custo NaN ao falhar com consumo","operacao":"falhar_com_consumo","tokens_entrada":1,"tokens_saida":1,"custo":"NaN"},{"id":"F11-9","descricao":"Custo acima do teto dos tokens (1000 + 1000 tokens: teto $0,06)","operacao":"concluir","tokens_entrada":1000,"tokens_saida":1000,"custo":0.060001},{"id":"F11-10","descricao":"Utilizador inexistente (só verificável em SQL)","operacao":"reservar_utilizador_inexistente","reserva":0.01,"so_sql":true}]}$casos$::jsonb;
  v_a uuid;
  v_x uuid := gen_random_uuid();
  v_dia timestamptz;
  v_mes timestamptz;
  b_dia numeric;
  b_mes numeric;
  v_ok boolean;
  v_caso jsonb;
  v_linha jsonb;
  v_quando timestamptz;
  v_id uuid;
  v_abertas uuid[];
  v_estado_depois text;
  r jsonb;
  v_res text;
  v_det text;
  v_n integer;
begin
  select u.id into v_a from auth.users u order by u.id limit 1;
  if v_a is null then
    perform pg_temp.vf_reg('0', 'Pré-condição: existe pelo menos um utilizador', 'FAIL', 'Sem utilizadores: os testes não podem correr');
    return;
  end if;

  v_dia := date_trunc('day', now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda';
  v_mes := date_trunc('month', now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda';
  -- Gasto real (todos os utilizadores), pela regra 3.5 escrita aqui, sem usar as funções em teste.
  select
    coalesce(sum(c.custo) filter (where c.criado_em >= v_dia), 0),
    coalesce(sum(c.custo), 0)
    into b_dia, b_mes
    from (
      select e.criado_em,
             case e.estado
               when 'concluida' then e.custo_estimado_usd
               when 'falhou' then e.custo_estimado_usd
               when 'pendente' then case when now() - e.criado_em > interval '10 minutes' then 0
                                         else greatest(e.custo_estimado_usd, e.custo_previsto_usd) end
               when 'em_curso' then greatest(e.custo_estimado_usd, e.custo_previsto_usd)
               when 'por_reconciliar' then greatest(e.custo_estimado_usd, e.custo_previsto_usd)
               else 0
             end as custo
        from public.execucoes e
       where e.criado_em >= v_mes
    ) c;
  -- Os casos assumem que o histórico é SÓ o do caso: sem gasto real no dia/mês. As âncoras vão de
  -- 1 h antes de agora até 1 h depois do início do mês: não correr no dia 1 nem na 1.ª hora do dia.
  v_ok := b_dia = 0 and b_mes = 0 and v_dia >= v_mes + interval '1 day' and now() >= v_dia + interval '1 hour';
  perform pg_temp.vf_reg('0', 'Pré-condição: sem gasto real no dia/mês; não é o dia 1; passou 1 h do início do dia',
    case when v_ok then 'PASS' else 'NÃO VERIFICADO' end,
    'gasto_dia=' || b_dia || ' gasto_mes=' || b_mes || ' inicio_dia=' || v_dia || ' inicio_mes=' || v_mes);
  perform pg_temp.vf_reg('0', 'Projeto onde o script corre é vendaflow-testes', 'MANUAL', 'Confirmar no topo do painel');
  perform pg_temp.vf_reg('0', 'Versão do ficheiro de casos', 'INFO', 'versao=' || (c_json ->> 'versao') || ' casos=' || jsonb_array_length(c_json -> 'casos') || ' invalidos=' || jsonb_array_length(c_json -> 'invalidos'));

  -- F1–F10
  for v_caso in select * from jsonb_array_elements(c_json -> 'casos')
  loop
    v_res := null; v_det := null; v_abertas := array[]::uuid[];
    begin
      for v_linha in select * from jsonb_array_elements(v_caso -> 'historico')
      loop
        v_quando := case v_linha ->> 'ancora'
                      when 'agora' then now()
                      when 'inicio_dia' then v_dia
                      when 'inicio_mes' then v_mes
                    end + make_interval(secs => (v_linha ->> 'deslocamento_s')::numeric);
        if v_quando is null then
          raise exception 'âncora desconhecida: %', v_linha ->> 'ancora';
        end if;
        insert into public.execucoes (user_id, agente, tipo, estado, modelo, custo_previsto_usd, custo_estimado_usd, criado_em, chave_idempotencia)
        values (v_a, 'vf_teste', 'vf_teste', v_linha ->> 'estado', 'vf',
                (v_linha ->> 'custo_previsto')::numeric, (v_linha ->> 'custo_estimado')::numeric, v_quando, gen_random_uuid())
        returning id into v_id;
        if v_linha ->> 'estado' not in ('concluida', 'falhou', 'bloqueada_por_limite') then
          v_abertas := v_abertas || v_id;
        end if;
      end loop;

      set local role service_role;
      perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
      r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', (v_caso ->> 'reserva')::numeric, gen_random_uuid());
      reset role;

      v_estado_depois := null;
      if array_length(v_abertas, 1) = 1 then
        select e.estado into v_estado_depois from public.execucoes e where e.id = v_abertas[1];
      end if;

      v_res := case
        when (r ->> 'permitido')::boolean = (v_caso -> 'esperado' ->> 'permitido')::boolean
         and (r ->> 'motivo') is not distinct from (v_caso -> 'esperado' ->> 'motivo')
         and (v_caso ->> 'sql_estado_depois' is null or v_estado_depois = v_caso ->> 'sql_estado_depois')
        then 'PASS' else 'FAIL' end;
      v_det := 'base: permitido=' || (r ->> 'permitido') || ' motivo=' || coalesce(r ->> 'motivo', 'null')
            || ' | esperado: permitido=' || (v_caso -> 'esperado' ->> 'permitido') || ' motivo=' || coalesce(v_caso -> 'esperado' ->> 'motivo', 'null')
            || case when v_caso ->> 'sql_estado_depois' is null then ''
                    else ' | linha aberta depois: ' || coalesce(v_estado_depois, '?') || ' (esperado ' || (v_caso ->> 'sql_estado_depois') || ')' end;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg(v_caso ->> 'id', v_caso ->> 'descricao', case when v_ok then v_res else 'NÃO VERIFICADO' end, v_det);
  end loop;

  -- F11: entradas inválidas → 22023
  for v_caso in select * from jsonb_array_elements(c_json -> 'invalidos')
  loop
    v_res := null; v_det := null;
    begin
      set local role service_role;
      perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
      case v_caso ->> 'operacao'
        when 'reservar' then
          r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', (v_caso ->> 'reserva')::numeric, gen_random_uuid());
        when 'concluir' then
          r := public.concluir_execucao(gen_random_uuid(), v_a, 'vf', (v_caso ->> 'tokens_entrada')::numeric,
                                        (v_caso ->> 'tokens_saida')::numeric, (v_caso ->> 'custo')::numeric, null);
        when 'falhar_com_consumo' then
          r := public.falhar_execucao(gen_random_uuid(), v_a, 'vf', 'sim', (v_caso ->> 'tokens_entrada')::numeric,
                                      (v_caso ->> 'tokens_saida')::numeric, (v_caso ->> 'custo')::numeric);
        when 'reservar_utilizador_inexistente' then
          r := public.reservar_execucao(v_x, 'vf_teste', 'vf_teste', 'vf', (v_caso ->> 'reserva')::numeric, gen_random_uuid());
        else
          raise exception 'operação desconhecida: %', v_caso ->> 'operacao';
      end case;
      v_res := 'FAIL'; v_det := 'aceite: ' || coalesce(r::text, 'null');
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when sqlstate '22023' then v_res := 'PASS'; v_det := '22023: ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg(v_caso ->> 'id', v_caso ->> 'descricao', v_res, v_det);
  end loop;

  -- Nenhuma linha de teste ficou gravada
  select count(*) into v_n from public.execucoes e where e.agente = 'vf_teste';
  perform pg_temp.vf_reg('Z', 'Nenhuma linha de teste ficou na base', case when v_n = 0 then 'PASS' else 'FAIL' end, 'n=' || v_n);

  -- Valores reais para comparar com o painel do Preview (regra 3.5, como limites.ts)
  select count(*) into v_n from public.execucoes e where e.criado_em >= v_mes;
  perform pg_temp.vf_reg('P', 'Painel: valores reais pelo SQL (comparar com "Hoje" e "Este mês" na página)', 'INFO',
    'execucoes_do_mes=' || v_n || ' total_dia=' || b_dia || ' total_mes=' || b_mes);
end
$vf$;

-- Primeira linha: resumo (basta uma captura dela e das linhas que não sejam PASS/INFO/MANUAL).
select 0 as ordem, 'RESUMO' as caso,
       case when count(*) filter (where resultado in ('FAIL', 'NÃO VERIFICADO')) = 0 then 'PASS' else 'FAIL' end as resultado,
       'Total de verificações com resultado' as descricao,
       'PASS=' || count(*) filter (where resultado = 'PASS')
       || ' FAIL=' || count(*) filter (where resultado = 'FAIL')
       || ' NAO_VERIFICADO=' || count(*) filter (where resultado = 'NÃO VERIFICADO') as detalhe
  from vf_resultados
union all
select ordem, caso, resultado, descricao, detalhe from vf_resultados
order by ordem;
