-- VendaFlow AI · Etapa A do contrato de integridade · Script de verificação (critérios 10.A)
--
-- Onde correr: SQL Editor do projeto de TESTES (vendaflow-testes), DEPOIS de aplicar
-- supabase/migrations/20261218120000_integridade_financeira.sql. Nunca em produção.
--
-- O que faz:
--   - lê o catálogo (objetos, permissões, corpos das funções);
--   - corre os testes F1–F11, idempotência, imutabilidade, papéis e fluxo do código atual.
--     Cada teste corre numa subtransação que termina SEMPRE desfeita (exceção VFX01):
--     nenhuma linha de teste fica na base;
--   - guarda os resultados numa tabela TEMPORÁRIA (desaparece ao fechar a ligação) e mostra-os.
--
-- O que NÃO faz: não cria utilizadores, não altera permissões, não apaga dados reais.
-- O utilizador A é o primeiro de auth.users (lido, nunca alterado). O "outro dono" é um UUID
-- aleatório que não existe.
--
-- Resultado: uma tabela com critério, teste, resultado (PASS / FAIL / MANUAL / NÃO VERIFICADO / INFO)
-- e detalhe. Os critérios 1 (projeto certo) e 8 (Security Advisor) verificam-se no painel.

drop table if exists pg_temp.vf_resultados;
create temp table vf_resultados (
  ordem serial,
  criterio text not null,
  teste text not null,
  resultado text not null,
  detalhe text
);

create function pg_temp.vf_reg(p_criterio text, p_teste text, p_resultado text, p_detalhe text)
returns void language sql as $$
  insert into vf_resultados (criterio, teste, resultado, detalhe)
  values (p_criterio, p_teste, coalesce(p_resultado, 'FAIL'), p_detalhe)
$$;

-- Linha sintética de teste (só dentro das subtransações desfeitas).
create function pg_temp.vf_ins(p_user uuid, p_estado text, p_previsto numeric, p_estimado numeric, p_criado timestamptz)
returns uuid language sql as $$
  insert into public.execucoes (user_id, agente, tipo, estado, modelo, custo_previsto_usd, custo_estimado_usd, criado_em, chave_idempotencia)
  values (p_user, 'vf_teste', 'vf_teste', p_estado, 'vf', p_previsto, p_estimado, p_criado, gen_random_uuid())
  returning id
$$;

-- Gasto já existente (dia e mês de Luanda), calculado à parte das funções em teste (regra 3.5).
create function pg_temp.vf_base(out dia numeric, out mes numeric)
language sql as $$
  with lim as (
    select date_trunc('day', now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda' as d,
           date_trunc('month', now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda' as m
  ), c as (
    select e.criado_em,
           case e.estado
             when 'concluida' then e.custo_estimado_usd
             when 'falhou' then e.custo_estimado_usd
             when 'pendente' then case when now() - e.criado_em > interval '10 minutes' then 0
                                       else greatest(e.custo_estimado_usd, e.custo_previsto_usd) end
             when 'em_curso' then greatest(e.custo_estimado_usd, e.custo_previsto_usd)
             when 'por_reconciliar' then greatest(e.custo_estimado_usd, e.custo_previsto_usd)
             else 0 end as valor
      from public.execucoes e, lim
     where e.criado_em >= lim.m
  )
  select coalesce(sum(c.valor) filter (where c.criado_em >= (select d from lim)), 0),
         coalesce(sum(c.valor), 0)
    from c
$$;

do $vf$
declare
  v_a uuid;
  v_x uuid := gen_random_uuid();
  v_dia timestamptz;
  v_mes timestamptz;
  b_dia numeric;
  b_mes numeric;
  v_ok_base boolean;
  r jsonb;
  r2 jsonb;
  v_id uuid;
  v_id2 uuid;
  v_k uuid;
  v_res text;
  v_det text;
  v_n integer;
  v_m integer;
  v_t text;
  rec record;
  c_fin constant text[] := array['reservar_execucao', 'iniciar_execucao', 'concluir_execucao', 'falhar_execucao', 'reconciliar_execucao'];
  c_aux constant text[] := array['custo_que_conta', 'validar_usd', 'formatar_usd', 'validar_tokens', 'teto_custo', 'expirar_reservas', 'impedir_alteracao_execucao_final'];
begin
  select u.id into v_a from auth.users u order by u.id limit 1;
  if v_a is null then
    perform pg_temp.vf_reg('0', 'Pré-condição: existe pelo menos um utilizador em auth.users', 'FAIL', 'Sem utilizadores: os testes não podem correr');
    return;
  end if;

  v_dia := date_trunc('day', now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda';
  v_mes := date_trunc('month', now() at time zone 'Africa/Luanda') at time zone 'Africa/Luanda';
  select dia, mes into b_dia, b_mes from pg_temp.vf_base();
  v_ok_base := b_dia <= 4.00 and b_mes <= 25.00 and v_dia > v_mes + interval '2 hours';
  perform pg_temp.vf_reg('0', 'Pré-condição: gasto existente (dia / mês de Luanda)',
    case when v_ok_base then 'INFO' else 'NÃO VERIFICADO' end,
    'dia=' || b_dia || ' mes=' || b_mes || ' inicio_dia=' || v_dia || ' inicio_mes=' || v_mes ||
    case when v_ok_base then '' else ' (gasto alto ou primeiro dia do mês: F3–F10 não são fiáveis hoje)' end);

  -- =========================================================================
  -- Critério 1: objetos criados (o projeto certo confirma-se no painel)
  -- =========================================================================
  perform pg_temp.vf_reg('1', 'Projeto onde o script corre é vendaflow-testes', 'MANUAL', 'Confirmar no painel (nome do projeto no topo do SQL Editor)');

  select count(*) into v_n from pg_namespace where nspname = 'privado';
  perform pg_temp.vf_reg('1', 'Esquema privado existe', case when v_n = 1 then 'PASS' else 'FAIL' end, 'n=' || v_n);

  select count(*) into v_n from information_schema.columns
   where table_schema = 'public' and table_name = 'execucoes'
     and column_name in ('chave_idempotencia', 'origem_custo', 'pedido_anthropic_id', 'excedeu_reserva', 'reconciliado_em');
  perform pg_temp.vf_reg('1', '5 colunas novas em execucoes', case when v_n = 5 then 'PASS' else 'FAIL' end, 'n=' || v_n);

  select pg_get_constraintdef(c.oid) into v_t from pg_constraint c
   where c.conrelid = 'public.execucoes'::regclass and c.conname = 'execucoes_estado_check';
  perform pg_temp.vf_reg('1', 'Check de estado inclui por_reconciliar',
    case when v_t like '%por_reconciliar%' then 'PASS' else 'FAIL' end, v_t);

  select count(*) into v_n from pg_constraint c
   where c.conrelid = 'public.execucoes'::regclass and c.contype = 'u' and c.conname = 'execucoes_user_chave_idempotencia_key';
  perform pg_temp.vf_reg('1', 'Unicidade (user_id, chave_idempotencia)', case when v_n = 1 then 'PASS' else 'FAIL' end, 'n=' || v_n);

  select count(*) into v_n from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'execucoes_eventos' and c.relrowsecurity;
  select count(*) into v_m from pg_policies where schemaname = 'public' and tablename = 'execucoes_eventos';
  perform pg_temp.vf_reg('1', 'execucoes_eventos com RLS e 1 política (leitura do dono)',
    case when v_n = 1 and v_m = 1 then 'PASS' else 'FAIL' end, 'rls=' || v_n || ' politicas=' || v_m);

  select count(*) into v_n from pg_trigger t
   where t.tgrelid = 'public.execucoes'::regclass and t.tgname = 'execucoes_imutavel_se_final' and t.tgenabled = 'O';
  perform pg_temp.vf_reg('1', 'Trigger de imutabilidade ativo', case when v_n = 1 then 'PASS' else 'FAIL' end, 'n=' || v_n);

  -- Forma das funções: DEFINER só nas financeiras privadas; search_path vazio em todas; dono postgres.
  for rec in
    select n.nspname, p.proname, p.prosecdef, pg_get_userbyid(p.proowner) as dono,
           coalesce(array_to_string(p.proconfig, ','), '') as cfg
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'privado')
        or (n.nspname = 'public' and p.proname = any (c_fin))
     order by 1, 2
  loop
    v_res := case
      when rec.cfg not like '%search_path=""%' then 'FAIL'
      when rec.dono <> 'postgres' then 'FAIL'
      when rec.nspname = 'privado' and rec.proname = any (c_fin) and not (rec.prosecdef and rec.cfg like '%lock_timeout=5s%') then 'FAIL'
      when not (rec.nspname = 'privado' and rec.proname = any (c_fin)) and rec.prosecdef then 'FAIL'
      else 'PASS' end;
    perform pg_temp.vf_reg('1', 'Forma de ' || rec.nspname || '.' || rec.proname, v_res,
      'definer=' || rec.prosecdef || ' dono=' || rec.dono || ' config=' || rec.cfg);
  end loop;

  select count(*) into v_n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'privado';
  select count(*) into v_m from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = any (c_fin);
  perform pg_temp.vf_reg('1', 'Número de funções: 12 em privado, 5 entradas em public',
    case when v_n = 12 and v_m = 5 then 'PASS' else 'FAIL' end, 'privado=' || v_n || ' public=' || v_m);

  -- =========================================================================
  -- Critério 2: matriz de permissões (6.2 / 6.3) em TODAS as funções de privado e public
  -- =========================================================================
  for rec in
    select n.nspname, p.proname, p.oid,
           has_function_privilege('anon', p.oid, 'EXECUTE') as a,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') as u,
           has_function_privilege('service_role', p.oid, 'EXECUTE') as s
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('privado', 'public')
     order by 1, 2
  loop
    if rec.proname = any (c_fin) then
      v_res := case when not rec.a and not rec.u and rec.s then 'PASS' else 'FAIL' end;
      v_t := 'financeira (esperado anon=f auth=f service=t)';
    elsif rec.nspname = 'privado' then
      v_res := case when not rec.a and not rec.u and not rec.s then 'PASS' else 'FAIL' end;
      v_t := 'auxiliar/trigger (esperado f/f/f)';
    else
      v_res := case when not rec.a and not rec.u then 'PASS' else 'FAIL' end;
      v_t := 'pré-existente, fora da etapa A (esperado anon=f auth=f)';
    end if;
    perform pg_temp.vf_reg('2', 'EXECUTE em ' || rec.nspname || '.' || rec.proname, v_res,
      v_t || ': anon=' || rec.a || ' auth=' || rec.u || ' service=' || rec.s);
  end loop;

  perform pg_temp.vf_reg('2', 'USAGE no esquema privado (anon=f, authenticated=f, service_role=t)',
    case when not has_schema_privilege('anon', 'privado', 'USAGE')
          and not has_schema_privilege('authenticated', 'privado', 'USAGE')
          and has_schema_privilege('service_role', 'privado', 'USAGE') then 'PASS' else 'FAIL' end,
    'anon=' || has_schema_privilege('anon', 'privado', 'USAGE')
      || ' auth=' || has_schema_privilege('authenticated', 'privado', 'USAGE')
      || ' service=' || has_schema_privilege('service_role', 'privado', 'USAGE'));

  perform pg_temp.vf_reg('2', 'execucoes_eventos: authenticated só SELECT; anon e service_role nada',
    case when has_table_privilege('authenticated', 'public.execucoes_eventos', 'SELECT')
          and not has_table_privilege('authenticated', 'public.execucoes_eventos', 'INSERT,UPDATE,DELETE,TRUNCATE')
          and not has_table_privilege('anon', 'public.execucoes_eventos', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
          and not has_table_privilege('service_role', 'public.execucoes_eventos', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
         then 'PASS' else 'FAIL' end, null);

  -- =========================================================================
  -- Critério 3: chamadas com a sessão do utilizador (e anónimas) → 42501
  -- =========================================================================
  for rec in
    select * from (values
      ('authenticated', 'public.reservar_execucao'),
      ('authenticated', 'public.iniciar_execucao'),
      ('authenticated', 'public.concluir_execucao'),
      ('authenticated', 'public.falhar_execucao'),
      ('authenticated', 'public.reconciliar_execucao'),
      ('authenticated', 'privado.reservar_execucao'),
      ('anon', 'public.reservar_execucao')
    ) as t(papel, funcao)
  loop
    v_res := null; v_det := null;
    begin
      if rec.papel = 'authenticated' then
        set local role authenticated;
      else
        set local role anon;
      end if;
      perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', rec.papel)::text, true);
      if rec.funcao = 'public.reservar_execucao' then
        r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.01, gen_random_uuid());
      elsif rec.funcao = 'public.iniciar_execucao' then
        r := public.iniciar_execucao(gen_random_uuid(), v_a);
      elsif rec.funcao = 'public.concluir_execucao' then
        r := public.concluir_execucao(gen_random_uuid(), v_a, 'vf', 1, 1, 0, null);
      elsif rec.funcao = 'public.falhar_execucao' then
        r := public.falhar_execucao(gen_random_uuid(), v_a, 'vf', 'nao');
      elsif rec.funcao = 'public.reconciliar_execucao' then
        r := public.reconciliar_execucao(gen_random_uuid(), v_a, 0, 'falhou', 'vf');
      else
        r := privado.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.01, gen_random_uuid());
      end if;
      v_res := 'FAIL'; v_det := 'chamada aceite: ' || coalesce(r::text, 'null');
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when insufficient_privilege then v_res := 'PASS'; v_det := '42501: ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg('3', rec.papel || ' chama ' || rec.funcao, v_res, v_det);
  end loop;

  -- =========================================================================
  -- Critério 4: fronteiras F1–F11 (como service_role, pela entrada pública)
  -- =========================================================================
  -- F1 e F2: limite por execução
  for rec in select * from (values ('F1', 0.500000::numeric, true, null::text), ('F2', 0.500001, false, 'execucao')) t(caso, reserva, permitido, motivo)
  loop
    v_res := null; v_det := null;
    begin
      set local role service_role;
      perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
      r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', rec.reserva, gen_random_uuid());
      v_det := r::text;
      v_res := case when (r ->> 'permitido')::boolean = rec.permitido and (r ->> 'motivo') is not distinct from rec.motivo then 'PASS' else 'FAIL' end;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg('4', rec.caso || ' reserva ' || rec.reserva, case when v_ok_base then v_res else 'NÃO VERIFICADO' end, v_det);
  end loop;

  -- F3 a F6: limites do dia e do mês (gasto preparado com linhas concluídas sintéticas)
  for rec in select * from (values
      ('F3',  'dia', 4.50::numeric, 0.500000::numeric, true,  null::text, 'Gasto do dia 4,50 + 0,50 = 5,00'),
      ('F4',  'dia', 4.50, 0.500001, false, 'execucao', 'Gasto do dia 4,50 + 0,500001 (texto do contrato: o limite por execução decide primeiro)'),
      ('F4b', 'dia', 4.60, 0.400001, false, 'dia', 'Gasto do dia 4,60 + 0,400001 = 5,000001 (fronteira do dia isolada)'),
      ('F4c', 'dia', 4.60, 0.400000, true,  null, 'Gasto do dia 4,60 + 0,40 = 5,00'),
      ('F5',  'mes', 29.90, 0.100000, true,  null, 'Gasto do mês 29,90 + 0,10 = 30,00'),
      ('F6',  'mes', 29.90, 0.100001, false, 'mes', 'Gasto do mês 29,90 + 0,100001')
    ) t(caso, ambito, gasto, reserva, permitido, motivo, descricao)
  loop
    v_res := null; v_det := null;
    begin
      if rec.ambito = 'dia' then
        perform pg_temp.vf_ins(v_a, 'concluida', 0, rec.gasto - b_dia, now() - interval '1 minute');
      else
        -- fora de hoje, dentro do mês (o dia fica com o gasto existente)
        perform pg_temp.vf_ins(v_a, 'concluida', 0, rec.gasto - b_mes, v_mes + interval '1 hour');
      end if;
      set local role service_role;
      perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
      r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', rec.reserva, gen_random_uuid());
      v_det := r::text;
      v_res := case when (r ->> 'permitido')::boolean = rec.permitido and (r ->> 'motivo') is not distinct from rec.motivo then 'PASS' else 'FAIL' end;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg('4', rec.caso || ' ' || rec.descricao, case when v_ok_base then v_res else 'NÃO VERIFICADO' end, v_det);
  end loop;

  -- F7: 23:59:59 de ontem (Luanda) não conta hoje; 00:00:00 de hoje conta
  for rec in select * from (values
      ('F7a', interval '-1 second', true,  null::text, '4,90 às 23:59:59 de ontem (Luanda) + 0,50 → permitido'),
      ('F7b', interval '0 second',  false, 'dia',      '4,90 às 00:00:00 de hoje (Luanda) + 0,50 → bloqueado (dia)')
    ) t(caso, desvio, permitido, motivo, descricao)
  loop
    v_res := null; v_det := null;
    begin
      perform pg_temp.vf_ins(v_a, 'concluida', 0, 4.90, v_dia + rec.desvio);
      set local role service_role;
      perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
      r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.50, gen_random_uuid());
      v_det := r::text || ' linha=' || to_char((v_dia + rec.desvio) at time zone 'Africa/Luanda', 'YYYY-MM-DD HH24:MI:SS') || ' Luanda';
      v_res := case when (r ->> 'permitido')::boolean = rec.permitido and (r ->> 'motivo') is not distinct from rec.motivo then 'PASS' else 'FAIL' end;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg('4', rec.caso || ' ' || rec.descricao, case when v_ok_base then v_res else 'NÃO VERIFICADO' end, v_det);
  end loop;

  -- F8: 23:30 UTC do último dia do mês anterior = 00:30 de Luanda do dia 1 → conta no mês novo
  for rec in select * from (values
      ('F8a', interval '30 minutes',  false, 'mes', '29,90 às 00:30 Luanda do dia 1 (23:30 UTC do último dia) + 0,50 → bloqueado (mês)'),
      ('F8b', interval '-30 minutes', true,  null::text, '29,90 às 23:30 Luanda do último dia do mês anterior + 0,50 → permitido')
    ) t(caso, desvio, permitido, motivo, descricao)
  loop
    v_res := null; v_det := null;
    begin
      perform pg_temp.vf_ins(v_a, 'concluida', 0, 29.90, v_mes + rec.desvio);
      set local role service_role;
      perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
      r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.50, gen_random_uuid());
      v_det := r::text || ' linha=' || to_char((v_mes + rec.desvio) at time zone 'UTC', 'YYYY-MM-DD HH24:MI') || ' UTC';
      v_res := case when (r ->> 'permitido')::boolean = rec.permitido and (r ->> 'motivo') is not distinct from rec.motivo then 'PASS' else 'FAIL' end;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg('4', rec.caso || ' ' || rec.descricao, case when v_ok_base then v_res else 'NÃO VERIFICADO' end, v_det);
  end loop;

  -- F9 e F10: validade da reserva (gasto do dia preparado a 4,50; reserva nova de 0,50)
  for rec in select * from (values
      ('F9a', 'pendente',        interval '9 minutes 59 seconds',  false, 'dia', 'pendente',        'pendente com 9:59 min conta a reserva'),
      ('F9b', 'pendente',        interval '10 minutes 1 second',   true,  null::text, 'falhou',     'pendente com 10:01 min conta 0 e passa a falhou'),
      ('F9c', 'em_curso',        interval '9 minutes 59 seconds',  false, 'dia', 'em_curso',        'em_curso com 9:59 min conta a reserva'),
      ('F9d', 'em_curso',        interval '10 minutes 1 second',   false, 'dia', 'por_reconciliar', 'em_curso com 10:01 min conta a reserva e passa a por_reconciliar'),
      ('F10', 'por_reconciliar', interval '1 hour',                false, 'dia', 'por_reconciliar', 'por_reconciliar conta a reserva inteira')
    ) t(caso, estado, idade, permitido, motivo, estado_depois, descricao)
  loop
    v_res := null; v_det := null;
    begin
      perform pg_temp.vf_ins(v_a, 'concluida', 0, 4.10 - b_dia, now() - interval '1 minute');
      v_id := pg_temp.vf_ins(v_a, rec.estado, 0.50, 0, now() - rec.idade);
      set local role service_role;
      perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
      r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.50, gen_random_uuid());
      reset role;
      select e.estado || ' origem=' || coalesce(e.origem_custo, '-') || ' estimado=' || e.custo_estimado_usd, e.estado
        into v_t, v_det from public.execucoes e where e.id = v_id;
      v_res := case when (r ->> 'permitido')::boolean = rec.permitido and (r ->> 'motivo') is not distinct from rec.motivo
                          and v_det = rec.estado_depois then 'PASS' else 'FAIL' end;
      v_det := r::text || ' | linha de teste: ' || v_t;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg('4', rec.caso || ' ' || rec.descricao || ' (dia 4,10 + 0,50 da linha, se contar, + 0,50 nova: 5,10 bloqueia, 4,60 passa)',
      case when v_ok_base then v_res else 'NÃO VERIFICADO' end, v_det);
  end loop;

  -- F11: valores inválidos recusados (22023)
  for rec in select * from (values
      ('reserva negativa', 1), ('reserva NaN', 2), ('reserva nula', 3), ('reserva > 1000', 4),
      ('tokens não inteiros em concluir', 5), ('tokens negativos em concluir', 6), ('custo negativo em concluir', 7),
      ('custo NaN em falhar (consumiu=sim)', 8), ('custo acima do teto dos tokens', 9), ('utilizador inexistente', 10)
    ) t(descricao, n)
  loop
    v_res := null; v_det := null;
    begin
      set local role service_role;
      perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
      case rec.n
        when 1 then r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', -0.01, gen_random_uuid());
        when 2 then r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 'NaN'::numeric, gen_random_uuid());
        when 3 then r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', null, gen_random_uuid());
        when 4 then r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 1000.01, gen_random_uuid());
        when 5 then r := public.concluir_execucao(gen_random_uuid(), v_a, 'vf', 1.5, 1, 0, null);
        when 6 then r := public.concluir_execucao(gen_random_uuid(), v_a, 'vf', -1, 1, 0, null);
        when 7 then r := public.concluir_execucao(gen_random_uuid(), v_a, 'vf', 1, 1, -0.000001, null);
        when 8 then r := public.falhar_execucao(gen_random_uuid(), v_a, 'vf', 'sim', 1, 1, 'NaN'::numeric);
        when 9 then r := public.concluir_execucao(gen_random_uuid(), v_a, 'vf', 1000, 1000, 0.060001, null);
        else r := public.reservar_execucao(v_x, 'vf_teste', 'vf_teste', 'vf', 0.01, gen_random_uuid());
      end case;
      v_res := 'FAIL'; v_det := 'aceite: ' || coalesce(r::text, 'null');
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when sqlstate '22023' then v_res := 'PASS'; v_det := '22023: ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg('4', 'F11 ' || rec.descricao, v_res, v_det);
  end loop;

  -- =========================================================================
  -- Critério 5: idempotência
  -- =========================================================================
  v_res := null; v_det := null;
  begin
    v_k := gen_random_uuid();
    set local role service_role;
    perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
    r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.01, v_k);
    r2 := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.01, v_k);
    reset role;
    select count(*) into v_n from public.execucoes e where e.user_id = v_a and e.chave_idempotencia = v_k;
    select count(*) into v_m from public.execucoes_eventos ev where ev.execucao_id = (r ->> 'id')::uuid;
    v_res := case when r ->> 'id' = r2 ->> 'id' and (r2 ->> 'repetido')::boolean and v_n = 1 and v_m = 1 then 'PASS' else 'FAIL' end;
    v_det := 'primeira=' || r::text || ' | segunda=' || r2::text || ' | linhas=' || v_n || ' eventos=' || v_m;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  perform pg_temp.vf_reg('5', 'Mesma chave devolve a mesma execução, sem linha nem evento novos', v_res, v_det);

  v_res := null; v_det := null;
  begin
    set local role service_role;
    r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.01, null);
    v_res := 'FAIL'; v_det := 'aceite: ' || r::text;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when sqlstate '22023' then v_res := 'PASS'; v_det := '22023: ' || sqlerrm;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  perform pg_temp.vf_reg('5', 'Chave nula recusada', v_res, v_det);

  -- =========================================================================
  -- Critério 6: UPDATE direto numa execução final é recusado (55000)
  -- =========================================================================
  for rec in select * from (values
      ('concluida', 'postgres'), ('falhou', 'postgres'), ('bloqueada_por_limite', 'postgres'),
      ('concluida', 'authenticated'), ('concluida', 'service_role')
    ) t(estado, papel)
  loop
    v_res := null; v_det := null;
    begin
      v_id := pg_temp.vf_ins(v_a, rec.estado, 0, 0, now());
      if rec.papel = 'authenticated' then
        set local role authenticated;
        perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
      elsif rec.papel = 'service_role' then
        set local role service_role;
        perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
      end if;
      update public.execucoes set custo_estimado_usd = 0.01 where id = v_id;
      get diagnostics v_n = row_count;
      v_res := 'FAIL'; v_det := 'UPDATE aceite (linhas=' || v_n || ')';
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when sqlstate '55000' then v_res := 'PASS'; v_det := '55000: ' || sqlerrm;
      when insufficient_privilege then
        v_res := case when rec.papel = 'service_role' then 'PASS' else 'FAIL' end;
        v_det := '42501 (service_role sem UPDATE em tabelas, 6.5): ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg('6', 'UPDATE a linha ' || rec.estado || ' como ' || rec.papel, v_res, v_det);
  end loop;

  -- =========================================================================
  -- Critério 7: fluxo do código atual (teste-ligacao.ts) como authenticated, sem alterações
  -- =========================================================================
  for rec in select * from (values ('concluida'), ('bloqueada_por_limite'), ('falhou')) t(final)
  loop
    v_res := null; v_det := null;
    begin
      set local role authenticated;
      perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
      insert into public.execucoes (agente, tipo, estado, modelo, custo_previsto_usd)
      values ('sistema', 'teste_ligacao', 'pendente', 'claude-opus-5-5', 0.001)
      returning id into v_id;
      if rec.final = 'bloqueada_por_limite' then
        update public.execucoes set estado = 'bloqueada_por_limite', erro = 'limite', concluido_em = now(), atualizado_em = now() where id = v_id;
      else
        update public.execucoes set estado = 'em_curso', atualizado_em = now() where id = v_id;
        if rec.final = 'concluida' then
          update public.execucoes set estado = 'concluida', modelo = 'claude-opus-5-5', tokens_entrada = 30, tokens_saida = 9,
                 custo_estimado_usd = 0.0003, erro = null, concluido_em = now(), atualizado_em = now() where id = v_id;
        else
          update public.execucoes set estado = 'falhou', erro = 'nao_autorizado: 401', concluido_em = now(), atualizado_em = now() where id = v_id;
        end if;
      end if;
      select e.estado into v_t from public.execucoes e where e.id = v_id;
      v_res := case when v_t = rec.final then 'PASS' else 'FAIL' end;
      v_det := 'estado final=' || v_t || ' (insert + updates como o dono, com o trigger ativo)';
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg('7', 'Fluxo atual pendente → ' || rec.final || ' como authenticated', v_res, v_det);
  end loop;

  -- =========================================================================
  -- Critério 8: Security Advisor
  -- =========================================================================
  perform pg_temp.vf_reg('8', 'Security Advisor com 0 alertas', 'MANUAL', 'Painel: Advisors > Security Advisor > Rerun');

  -- =========================================================================
  -- Critério 9: sem SQL dinâmico (V5)
  -- =========================================================================
  select count(*), string_agg(n.nspname || '.' || p.proname, ', ') into v_n, v_t
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where (n.nspname = 'privado' or (n.nspname = 'public' and p.proname = any (c_fin)))
     and p.prosrc ~* '\mexecute\M';
  perform pg_temp.vf_reg('9', '0 ocorrências de EXECUTE nos corpos das funções novas',
    case when v_n = 0 then 'PASS' else 'FAIL' end, 'n=' || v_n || coalesce(' em ' || v_t, ''));

  -- =========================================================================
  -- Critério 10: linhas antigas com chave distinta e não nula (dados reais, só leitura)
  -- =========================================================================
  select count(*), count(distinct (user_id, chave_idempotencia)) into v_n, v_m from public.execucoes;
  perform pg_temp.vf_reg('10', 'Chaves de idempotência distintas e não nulas nas linhas existentes',
    case when v_n = v_m and not exists (select 1 from public.execucoes where chave_idempotencia is null) then 'PASS' else 'FAIL' end,
    'linhas=' || v_n || ' pares distintos=' || v_m);

  -- =========================================================================
  -- Critério 11: auth.uid() nulo no caminho service_role (simulado; prova HTTP em V1)
  -- =========================================================================
  v_res := null; v_det := null;
  begin
    set local role service_role;
    perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
    v_t := coalesce(auth.uid()::text, 'null');
    r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.01, gen_random_uuid());
    reset role;
    select count(*) into v_n from public.execucoes e where e.id = (r ->> 'id')::uuid and e.user_id = v_a;
    v_res := case when v_t = 'null' and v_n = 1 then 'PASS' else 'FAIL' end;
    v_det := 'auth.uid()=' || v_t || '; execução gravada com user_id do parâmetro: ' || v_n;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  perform pg_temp.vf_reg('11', 'auth.uid() nulo com claims de service_role; user_id vem do parâmetro', v_res, v_det);

  -- =========================================================================
  -- Testes adicionais (3.3, 3.6, 3.8, 3.10)
  -- =========================================================================
  -- X1: ciclo normal com eventos; concluir duas vezes
  v_res := null; v_det := null;
  begin
    set local role service_role;
    perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
    r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.01, gen_random_uuid());
    v_id := (r ->> 'id')::uuid;
    r := public.iniciar_execucao(v_id, v_a);
    r := public.concluir_execucao(v_id, v_a, 'claude-opus-5-5', 30, 9, 0.0003, 'req_vf');
    r2 := public.concluir_execucao(v_id, v_a, 'claude-opus-5-5', 999, 999, 0.009, 'req_vf2');
    reset role;
    select string_agg(ev.evento || ':' || ev.ator, ' > ' order by ev.id) into v_t from public.execucoes_eventos ev where ev.execucao_id = v_id;
    select e.estado || ' tokens=' || e.tokens_entrada || '/' || e.tokens_saida || ' custo=' || e.custo_estimado_usd
           || ' origem=' || e.origem_custo || ' pedido=' || e.pedido_anthropic_id
      into v_det from public.execucoes e where e.id = v_id;
    v_res := case when (r ->> 'ok')::boolean and r2 ->> 'motivo' = 'ja_concluida'
                        and v_t = 'reservada:servidor > iniciada:servidor > concluida:servidor'
                        and v_det = 'concluida tokens=30/9 custo=0.000300 origem=tokens_reportados pedido=req_vf'
                   then 'PASS' else 'FAIL' end;
    v_det := v_det || ' | eventos: ' || v_t || ' | 2.ª conclusão: ' || r2::text;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  perform pg_temp.vf_reg('extra', 'Ciclo reservar → iniciar → concluir; 2.ª conclusão não altera nada', v_res, v_det);

  -- X2: excedeu_reserva
  v_res := null; v_det := null;
  begin
    set local role service_role;
    r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.000100, gen_random_uuid());
    v_id := (r ->> 'id')::uuid;
    r := public.iniciar_execucao(v_id, v_a);
    r := public.concluir_execucao(v_id, v_a, 'vf', 100, 100, 0.000200, null);
    reset role;
    select e.excedeu_reserva into v_t from public.execucoes e where e.id = v_id;
    v_res := case when v_t = 'true' then 'PASS' else 'FAIL' end;
    v_det := 'excedeu_reserva=' || v_t || ' ' || r::text;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  perform pg_temp.vf_reg('extra', 'Custo acima da reserva marca excedeu_reserva', v_res, v_det);

  -- X3: falhar nas três variantes a partir de em_curso; e a partir de pendente
  for rec in select * from (values
      ('em_curso', 'nao', 'falhou', 'sem_custo', 0.000000::numeric),
      ('em_curso', 'sim', 'falhou', 'tokens_reportados', 0.000300),
      ('em_curso', 'desconhecido', 'por_reconciliar', 'reserva_assumida', 0.010000),
      ('pendente', 'nao', 'falhou', 'sem_custo', 0.000000)
    ) t(de, consumiu, estado, origem, custo)
  loop
    v_res := null; v_det := null;
    begin
      set local role service_role;
      r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.01, gen_random_uuid());
      v_id := (r ->> 'id')::uuid;
      if rec.de = 'em_curso' then
        r := public.iniciar_execucao(v_id, v_a);
      end if;
      if rec.consumiu = 'sim' then
        r := public.falhar_execucao(v_id, v_a, 'vf erro', 'sim', 30, 9, 0.0003, null);
      else
        r := public.falhar_execucao(v_id, v_a, 'vf erro', rec.consumiu);
      end if;
      reset role;
      select e.estado, e.origem_custo || ' custo=' || e.custo_estimado_usd into v_t, v_det from public.execucoes e where e.id = v_id;
      v_res := case when v_t = rec.estado and v_det = rec.origem || ' custo=' || rec.custo then 'PASS' else 'FAIL' end;
      v_det := v_t || ' ' || v_det || ' ' || r::text;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg('extra', 'falhar a partir de ' || rec.de || ' com consumiu=' || rec.consumiu || ' → ' || rec.estado, v_res, v_det);
  end loop;

  v_res := null; v_det := null;
  begin
    set local role service_role;
    r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.01, gen_random_uuid());
    r := public.falhar_execucao((r ->> 'id')::uuid, v_a, 'vf erro', 'sim', 30, 9, 0.0003, null);
    v_res := 'FAIL'; v_det := 'aceite: ' || r::text;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when sqlstate '22023' then v_res := 'PASS'; v_det := '22023: ' || sqlerrm;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  perform pg_temp.vf_reg('extra', 'falhar um pendente com consumiu=sim é recusado (nunca chamou a IA)', v_res, v_det);

  -- X4: reconciliar
  for rec in select * from (values
      ('ok', 'por_reconciliar → concluida com custo confirmado'),
      ('estado', 'reconciliar uma execução concluída é recusado (55000)'),
      ('dono', 'reconciliar com outro user_id é recusado (P0002)'),
      ('nota', 'reconciliar sem nota é recusado (22023)')
    ) t(caso, descricao)
  loop
    v_res := null; v_det := null;
    begin
      set local role service_role;
      r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.01, gen_random_uuid());
      v_id := (r ->> 'id')::uuid;
      r := public.iniciar_execucao(v_id, v_a);
      if rec.caso = 'estado' then
        r := public.concluir_execucao(v_id, v_a, 'vf', 30, 9, 0.0003, null);
      else
        r := public.falhar_execucao(v_id, v_a, 'tempo esgotado', 'desconhecido');
      end if;
      r := public.reconciliar_execucao(v_id, case when rec.caso = 'dono' then v_x else v_a end, 0.0004, 'concluida',
                                       case when rec.caso = 'nota' then '' else 'confirmado na consola' end);
      reset role;
      select e.estado || ' custo=' || e.custo_estimado_usd || ' origem=' || e.origem_custo || ' reconciliado=' || (e.reconciliado_em is not null),
             (select ev.ator from public.execucoes_eventos ev where ev.execucao_id = v_id order by ev.id desc limit 1)
        into v_det, v_t from public.execucoes e where e.id = v_id;
      v_res := case when rec.caso = 'ok' and v_det = 'concluida custo=0.000400 origem=tokens_reportados reconciliado=true' and v_t = 'reconciliacao'
                    then 'PASS' else 'FAIL' end;
      v_det := v_det || ' último evento=' || v_t;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when sqlstate '55000' then v_res := case when rec.caso = 'estado' then 'PASS' else 'FAIL' end; v_det := '55000: ' || sqlerrm;
      when sqlstate 'P0002' then v_res := case when rec.caso = 'dono' then 'PASS' else 'FAIL' end; v_det := 'P0002: ' || sqlerrm;
      when sqlstate '22023' then v_res := case when rec.caso = 'nota' then 'PASS' else 'FAIL' end; v_det := '22023: ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg('extra', rec.descricao, v_res, v_det);
  end loop;

  -- X5: iniciar
  for rec in select * from (values
      ('expirada', 'iniciar um pendente expirado → falhou sem custo (reserva_expirada)'),
      ('dono', 'iniciar com outro user_id é recusado (P0002)'),
      ('duas', 'iniciar duas vezes → estado_invalido na segunda')
    ) t(caso, descricao)
  loop
    v_res := null; v_det := null;
    begin
      if rec.caso = 'expirada' then
        v_id := pg_temp.vf_ins(v_a, 'pendente', 0.01, 0, now() - interval '10 minutes 1 second');
        set local role service_role;
        r := public.iniciar_execucao(v_id, v_a);
        reset role;
        select e.estado || ' ' || e.origem_custo || ' custo=' || e.custo_estimado_usd into v_t from public.execucoes e where e.id = v_id;
        v_res := case when r ->> 'motivo' = 'reserva_expirada' and v_t = 'falhou sem_custo custo=0.000000' then 'PASS' else 'FAIL' end;
        v_det := r::text || ' | ' || v_t;
      else
        set local role service_role;
        r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.01, gen_random_uuid());
        v_id := (r ->> 'id')::uuid;
        if rec.caso = 'dono' then
          r := public.iniciar_execucao(v_id, v_x);
          v_res := 'FAIL'; v_det := 'aceite: ' || r::text;
        else
          r := public.iniciar_execucao(v_id, v_a);
          r2 := public.iniciar_execucao(v_id, v_a);
          v_res := case when (r ->> 'ok')::boolean and r2 ->> 'motivo' = 'estado_invalido' then 'PASS' else 'FAIL' end;
          v_det := r::text || ' | ' || r2::text;
        end if;
      end if;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when sqlstate 'P0002' then v_res := case when rec.caso = 'dono' then 'PASS' else 'FAIL' end; v_det := 'P0002: ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg('extra', rec.descricao, v_res, v_det);
  end loop;

  -- X6: bloqueio grava sem custo e não conta
  v_res := null; v_det := null;
  begin
    set local role service_role;
    r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.60, gen_random_uuid());
    reset role;
    select e.estado || ' ' || e.origem_custo || ' custo=' || e.custo_estimado_usd || ' concluido=' || (e.concluido_em is not null) || ' erro=' || (e.erro is not null)
      into v_t from public.execucoes e where e.id = (r ->> 'id')::uuid;
    v_res := case when v_t = 'bloqueada_por_limite sem_custo custo=0.000000 concluido=true erro=true' then 'PASS' else 'FAIL' end;
    v_det := v_t || ' | mensagem=' || coalesce(r ->> 'mensagem', '-');
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  perform pg_temp.vf_reg('extra', 'Execução bloqueada gravada como sem custo, com mensagem e data', v_res, v_det);

  -- X7: execucoes_eventos protegida para authenticated
  for rec in select * from (values ('insert'), ('update'), ('delete'), ('outro_dono')) t(caso)
  loop
    v_res := null; v_det := null;
    begin
      set local role service_role;
      r := public.reservar_execucao(v_a, 'vf_teste', 'vf_teste', 'vf', 0.01, gen_random_uuid());
      v_id := (r ->> 'id')::uuid;
      reset role;
      set local role authenticated;
      if rec.caso = 'outro_dono' then
        perform set_config('request.jwt.claims', json_build_object('sub', v_x, 'role', 'authenticated')::text, true);
        select count(*) into v_n from public.execucoes_eventos ev where ev.execucao_id = v_id;
        perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
        select count(*) into v_m from public.execucoes_eventos ev where ev.execucao_id = v_id;
        v_res := case when v_n = 0 and v_m = 1 then 'PASS' else 'FAIL' end;
        v_det := 'outro dono vê ' || v_n || ' eventos; o dono vê ' || v_m;
      else
        perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
        if rec.caso = 'insert' then
          insert into public.execucoes_eventos (execucao_id, user_id, evento, estado_novo, ator) values (v_id, v_a, 'concluida', 'concluida', 'servidor');
        elsif rec.caso = 'update' then
          update public.execucoes_eventos set dados = '{}'::jsonb where execucao_id = v_id;
        else
          delete from public.execucoes_eventos where execucao_id = v_id;
        end if;
        v_res := 'FAIL'; v_det := rec.caso || ' aceite';
      end if;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when insufficient_privilege then v_res := case when rec.caso <> 'outro_dono' then 'PASS' else 'FAIL' end; v_det := '42501: ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    perform pg_temp.vf_reg('extra', 'execucoes_eventos: ' || rec.caso || ' como authenticated', v_res, v_det);
  end loop;

  -- X8: nenhum dado de teste ficou na base
  select count(*) into v_n from public.execucoes where agente = 'vf_teste' or tipo = 'vf_teste' or modelo = 'vf';
  perform pg_temp.vf_reg('extra', 'Nenhuma linha de teste ficou em execucoes', case when v_n = 0 then 'PASS' else 'FAIL' end, 'n=' || v_n);
end
$vf$;

select ordem, criterio, teste, resultado, detalhe
  from vf_resultados
 order by ordem;
