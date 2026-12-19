-- VendaFlow AI · Etapa D (ensaio em testes) · Verificação dos critérios DT1–DT3
--
-- Onde correr: SQL Editor do projeto de TESTES (vendaflow-testes), DEPOIS de aplicar
-- supabase/migrations/20261219120000_execucoes_so_leitura.sql. Nunca em produção.
--
-- O que faz:
--   - lê o catálogo (privilégios e políticas das 6 tabelas);
--   - simula a sessão do dono (papel `authenticated` + claims) e tenta INSERT, UPDATE e DELETE
--     em `execucoes`; compara o SELECT do dono com o total real e com outro utilizador;
--   - confirma que as funções financeiras continuam a escrever (reservar → falhar).
--   Cada teste com escrita corre numa subtransação que termina SEMPRE desfeita (exceção VFX01):
--   nenhuma linha de teste fica na base.
--
-- O que NÃO faz: não cria utilizadores, não altera permissões, não apaga dados reais.
-- O dono é o utilizador de auth.users com mais execuções (lido, nunca alterado). O "outro
-- utilizador" é um UUID aleatório que não existe.
--
-- Resultado: primeira linha RESUMO; depois uma linha por teste (PASS / FAIL).
-- DT4 (teste de ligação no Preview) e DT5 (Security Advisor) verificam-se à parte.

drop table if exists pg_temp.vf_d;
create temp table vf_d (
  ordem serial,
  criterio text not null,
  teste text not null,
  resultado text not null,
  detalhe text
);

do $vf$
declare
  v_a uuid;
  v_x uuid := gen_random_uuid();
  v_id uuid;
  v_n bigint;
  v_m bigint;
  v_res text;
  v_det text;
  r jsonb;
  rec record;
begin
  -- Dono: o utilizador com mais execuções (nos testes, o PO).
  select e.user_id into v_a
    from public.execucoes e
   group by e.user_id
   order by count(*) desc
   limit 1;
  if v_a is null then
    select u.id into v_a from auth.users u order by u.created_at limit 1;
  end if;

  -- =========================================================================
  -- DT1: catálogo
  -- =========================================================================
  insert into vf_d (criterio, teste, resultado, detalhe)
  select 'DT1', 'execucoes: authenticated só SELECT',
         case when has_table_privilege('authenticated', 'public.execucoes', 'SELECT')
               and not has_table_privilege('authenticated', 'public.execucoes', 'INSERT')
               and not has_table_privilege('authenticated', 'public.execucoes', 'UPDATE')
               and not has_table_privilege('authenticated', 'public.execucoes', 'DELETE')
               and not has_table_privilege('authenticated', 'public.execucoes', 'TRUNCATE,REFERENCES,TRIGGER')
              then 'PASS' else 'FAIL' end,
         'S=' || has_table_privilege('authenticated', 'public.execucoes', 'SELECT')
         || ' I=' || has_table_privilege('authenticated', 'public.execucoes', 'INSERT')
         || ' U=' || has_table_privilege('authenticated', 'public.execucoes', 'UPDATE')
         || ' D=' || has_table_privilege('authenticated', 'public.execucoes', 'DELETE');

  insert into vf_d (criterio, teste, resultado, detalhe)
  select 'DT1', 'execucoes: anon sem nenhum acesso',
         case when not has_table_privilege('anon', 'public.execucoes', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
              then 'PASS' else 'FAIL' end,
         null;

  select count(*) into v_n from pg_policies where schemaname = 'public' and tablename = 'execucoes';
  select count(*) into v_m from pg_policies where schemaname = 'public' and tablename = 'execucoes' and cmd = 'SELECT';
  insert into vf_d (criterio, teste, resultado, detalhe)
  values ('DT1', 'execucoes: 1 política, só SELECT',
          case when v_n = 1 and v_m = 1 then 'PASS' else 'FAIL' end,
          'politicas=' || v_n || ' select=' || v_m);

  for rec in
    select t from unnest(array['public.produtos', 'public.ofertas', 'public.entregaveis',
                               'public.preferencias', 'public.marcas']) as t
  loop
    insert into vf_d (criterio, teste, resultado, detalhe)
    select 'DT1', rec.t || ': authenticated mantém SELECT, INSERT, UPDATE, DELETE',
           case when has_table_privilege('authenticated', rec.t, 'SELECT')
                 and has_table_privilege('authenticated', rec.t, 'INSERT')
                 and has_table_privilege('authenticated', rec.t, 'UPDATE')
                 and has_table_privilege('authenticated', rec.t, 'DELETE')
                then 'PASS' else 'FAIL' end,
           null;
  end loop;

  select count(*) into v_n
    from pg_policies
   where schemaname = 'public'
     and tablename in ('produtos', 'ofertas', 'execucoes', 'entregaveis', 'preferencias', 'marcas');
  select count(*) into v_m
    from pg_policies
   where schemaname = 'public'
     and tablename in ('produtos', 'ofertas', 'entregaveis', 'preferencias', 'marcas');
  insert into vf_d (criterio, teste, resultado, detalhe)
  values ('DT1', 'Políticas: 21 nas 6 tabelas (20 nas outras 5 + 1 em execucoes)',
          case when v_n = 21 and v_m = 20 then 'PASS' else 'FAIL' end,
          'total=' || v_n || ' outras5=' || v_m);

  -- =========================================================================
  -- DT2: escrita do dono com a sessão → 42501 (nada fica gravado)
  -- =========================================================================
  for rec in select * from (values ('insert'), ('update'), ('delete')) as t(caso)
  loop
    v_res := null; v_det := null;
    begin
      -- Linha alvo criada pela função financeira (desfeita no fim da subtransação).
      set local role service_role;
      perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
      r := public.reservar_execucao(v_a, 'vf_d', 'vf_d', 'vf-d', 0.01, gen_random_uuid());
      v_id := (r ->> 'id')::uuid;
      reset role;

      set local role authenticated;
      perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
      if rec.caso = 'insert' then
        insert into public.execucoes (user_id, agente, tipo, estado, modelo)
        values (v_a, 'vf_d', 'vf_d', 'concluida', 'vf-d');
      elsif rec.caso = 'update' then
        update public.execucoes set custo_estimado_usd = 0 where id = v_id;
      else
        delete from public.execucoes where id = v_id;
      end if;
      v_res := 'FAIL'; v_det := rec.caso || ' aceite';
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when insufficient_privilege then v_res := 'PASS'; v_det := '42501: ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_d (criterio, teste, resultado, detalhe)
    values ('DT2', 'Dono com sessão: ' || upper(rec.caso) || ' em execucoes → 42501', v_res, v_det);
  end loop;

  -- =========================================================================
  -- DT3: leitura do dono igual ao total real; outro utilizador vê 0
  -- =========================================================================
  select count(*) into v_m from public.execucoes e where e.user_id = v_a;
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
    select count(*) into v_n from public.execucoes;
    reset role;
    insert into vf_d (criterio, teste, resultado, detalhe)
    values ('DT3', 'Dono com sessão lê todas as suas execuções',
            case when v_n = v_m and v_m > 0 then 'PASS' else 'FAIL' end,
            'sessão=' || v_n || ' real=' || v_m);

    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub', v_x, 'role', 'authenticated')::text, true);
    select count(*) into v_n from public.execucoes;
    reset role;
    insert into vf_d (criterio, teste, resultado, detalhe)
    values ('DT3', 'Outro utilizador lê 0 execuções',
            case when v_n = 0 then 'PASS' else 'FAIL' end,
            'linhas=' || v_n);
  exception
    when others then
      reset role;
      insert into vf_d (criterio, teste, resultado, detalhe)
      values ('DT3', 'Leitura com sessão', 'FAIL', sqlstate || ': ' || sqlerrm);
  end;

  -- =========================================================================
  -- Complemento de DT4: as funções financeiras continuam a escrever
  -- =========================================================================
  v_res := null; v_det := null;
  begin
    set local role service_role;
    perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
    r := public.reservar_execucao(v_a, 'vf_d', 'vf_d', 'vf-d', 0.01, gen_random_uuid());
    v_id := (r ->> 'id')::uuid;
    r := public.falhar_execucao(v_id, v_a, 'vf-d', 'nao');
    reset role;
    select count(*) into v_n from public.execucoes e where e.id = v_id and e.estado = 'falhou';
    v_res := case when v_n = 1 then 'PASS' else 'FAIL' end;
    v_det := 'reservar → falhar: linhas falhou=' || v_n;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_d (criterio, teste, resultado, detalhe)
  values ('DT4', 'Funções financeiras ainda gravam (service_role, desfeito)', v_res, v_det);

  -- Nenhum dado de teste ficou na base
  select count(*) into v_n from public.execucoes where agente = 'vf_d' or tipo = 'vf_d' or modelo = 'vf-d';
  insert into vf_d (criterio, teste, resultado, detalhe)
  values ('extra', 'Nenhuma linha de teste ficou em execucoes',
          case when v_n = 0 then 'PASS' else 'FAIL' end, 'n=' || v_n);
end
$vf$;

select 0 as ordem, 'RESUMO' as criterio,
       'PASS=' || count(*) filter (where resultado = 'PASS')
       || ' FAIL=' || count(*) filter (where resultado <> 'PASS') as teste,
       case when count(*) filter (where resultado <> 'PASS') = 0 then 'PASS' else 'FAIL' end as resultado,
       null as detalhe
  from vf_d
union all
select ordem, criterio, teste, resultado, detalhe
  from vf_d
 order by 1;
