-- VendaFlow AI · Etapa E-a (ensaio em testes) · Verificação dos critérios ET1–ET7
--
-- Onde correr: SQL Editor do projeto de TESTES (vendaflow-testes), DEPOIS de aplicar
-- supabase/migrations/20261219130000_validacoes_protegidas.sql. Nunca em produção.
--
-- O que faz: lê o catálogo e simula o dono com sessão (papel `authenticated` + claims) e o
-- caminho privilegiado (postgres, como dentro de uma função SECURITY DEFINER).
-- Cada teste com escrita corre numa subtransação que termina SEMPRE desfeita (exceção VFX01):
-- nenhuma linha de teste fica na base.
-- O que NÃO faz: não cria utilizadores, não altera permissões, não apaga dados reais.
-- O dono é o utilizador com mais execuções (lido, nunca alterado); o "outro utilizador" é um
-- UUID aleatório que não existe.
-- Resultado: primeira linha RESUMO; depois uma linha por teste (PASS / FAIL).

drop table if exists pg_temp.vf_e;
create temp table vf_e (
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
  v_exec uuid;
  v_id uuid;
  v_txt text;
  v_n bigint;
  v_m bigint;
  v_res text;
  v_det text;
  v_t timestamptz;
  v_j jsonb;
  rec record;
begin
  select e.user_id into v_a from public.execucoes e group by e.user_id order by count(*) desc limit 1;
  if v_a is null then
    select u.id into v_a from auth.users u order by u.created_at limit 1;
  end if;
  select e.id into v_exec from public.execucoes e where e.user_id = v_a order by e.criado_em desc limit 1;

  -- =========================================================================
  -- ET1: catálogo (T4)
  -- =========================================================================
  for rec in
    select p.proname, p.prosecdef, p.proconfig, p.oid
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname in ('proteger_campos_sistema', 'definir_atualizado_em')
  loop
    insert into vf_e (criterio, teste, resultado, detalhe)
    values ('ET1', rec.proname || ': INVOKER, search_path vazio, sem EXECUTE para public/anon/authenticated/service_role',
            case when not rec.prosecdef
                  and rec.proconfig @> array['search_path=""']
                  and not has_function_privilege('authenticated', rec.oid, 'EXECUTE')
                  and not has_function_privilege('anon', rec.oid, 'EXECUTE')
                  and not has_function_privilege('service_role', rec.oid, 'EXECUTE')
                 then 'PASS' else 'FAIL' end,
            'prosecdef=' || rec.prosecdef || ' config=' || coalesce(array_to_string(rec.proconfig, ','), 'null')
            || ' exec_auth=' || has_function_privilege('authenticated', rec.oid, 'EXECUTE'));
  end loop;
  select count(*) into v_n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('proteger_campos_sistema', 'definir_atualizado_em');
  insert into vf_e (criterio, teste, resultado, detalhe)
  values ('ET1', 'As 2 funções de trigger existem', case when v_n = 2 then 'PASS' else 'FAIL' end, 'n=' || v_n);

  select count(*) into v_n from pg_trigger t join pg_class c on c.oid = t.tgrelid
   where not t.tgisinternal and t.tgname = 'proteger_campos_sistema'
     and c.relname in ('entregaveis', 'preferencias', 'marcas');
  select count(*) into v_m from pg_trigger t join pg_class c on c.oid = t.tgrelid
   where not t.tgisinternal and t.tgname = 'definir_atualizado_em'
     and c.relname in ('produtos', 'ofertas', 'execucoes', 'entregaveis', 'preferencias', 'marcas');
  insert into vf_e (criterio, teste, resultado, detalhe)
  values ('ET1', 'Triggers: proteção em 3 tabelas, atualizado_em em 6',
          case when v_n = 3 and v_m = 6 then 'PASS' else 'FAIL' end, 'protecao=' || v_n || ' atualizado_em=' || v_m);

  -- =========================================================================
  -- ET2 (T1): o dono com sessão não grava campos do sistema
  -- =========================================================================
  -- INSERT com valores do sistema → forçados aos valores por omissão
  for rec in select * from (values ('preferencias'), ('marcas')) as t(tabela)
  loop
    v_res := null; v_det := null;
    begin
      set local role authenticated;
      perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
      if rec.tabela = 'preferencias' then
        insert into public.preferencias (user_id, texto, origem, validado_tecnica, validado_comercial)
        values (v_a, 'vf_e', 'sistema', true, true)
        returning to_jsonb(preferencias) into v_j;
      else
        insert into public.marcas (user_id, nome, validado_tecnica, validado_comercial)
        values (v_a, 'vf_e', true, true)
        returning to_jsonb(marcas) into v_j;
      end if;
      reset role;
      v_res := case when (v_j ->> 'validado_tecnica')::boolean = false
                     and (v_j ->> 'validado_comercial')::boolean = false
                     and coalesce(v_j ->> 'origem', 'utilizador') <> 'sistema'
                    then 'PASS' else 'FAIL' end;
      v_det := 'tecnica=' || (v_j ->> 'validado_tecnica') || ' comercial=' || (v_j ->> 'validado_comercial')
               || ' origem=' || coalesce(v_j ->> 'origem', '-');
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_e (criterio, teste, resultado, detalhe)
    values ('ET2', rec.tabela || ': INSERT do dono com validações = true / origem sistema → gravado false / utilizador', v_res, v_det);
  end loop;

  -- UPDATE de campos do sistema → 42501
  for rec in
    select * from (values
      ('preferencias', 'validado_tecnica'),
      ('preferencias', 'validado_comercial'),
      ('preferencias', 'origem'),
      ('marcas', 'validado_tecnica'),
      ('marcas', 'validado_comercial')
    ) as t(tabela, campo)
  loop
    v_res := null; v_det := null;
    begin
      set local role authenticated;
      perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
      if rec.tabela = 'preferencias' then
        insert into public.preferencias (user_id, texto) values (v_a, 'vf_e') returning id into v_id;
        if rec.campo = 'validado_tecnica' then
          update public.preferencias set validado_tecnica = true where id = v_id;
        elsif rec.campo = 'validado_comercial' then
          update public.preferencias set validado_comercial = true where id = v_id;
        else
          update public.preferencias set origem = 'sistema' where id = v_id;
        end if;
      else
        insert into public.marcas (user_id, nome) values (v_a, 'vf_e') returning id into v_id;
        if rec.campo = 'validado_tecnica' then
          update public.marcas set validado_tecnica = true where id = v_id;
        else
          update public.marcas set validado_comercial = true where id = v_id;
        end if;
      end if;
      v_res := 'FAIL'; v_det := 'update aceite';
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when insufficient_privilege then v_res := 'PASS'; v_det := '42501: ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_e (criterio, teste, resultado, detalhe)
    values ('ET2', rec.tabela || ': UPDATE do dono em ' || rec.campo || ' → 42501', v_res, v_det);
  end loop;

  -- =========================================================================
  -- ET3 (T2): caminho privilegiado (postgres, como numa função DEFINER)
  -- =========================================================================
  for rec in select * from (values ('com_parecer'), ('sem_parecer'), ('comercial'), ('comercial_pref')) as t(caso)
  loop
    v_res := null; v_det := null;
    begin
      if rec.caso = 'com_parecer' then
        insert into public.entregaveis (user_id, tipo, conteudo, estado, validado_tecnica, parecer_revisor, revisor_execucao_id)
        values (v_a, 'textos', '{}', 'aguarda_aprovacao', true, '{"resultado":"aprovado"}', v_exec)
        returning id into v_id;
        v_res := case when v_exec is not null then 'PASS' else 'FAIL' end;
        v_det := 'aceite (validado_tecnica = true com parecer aprovado e revisor_execucao_id)';
      elsif rec.caso = 'sem_parecer' then
        insert into public.entregaveis (user_id, tipo, conteudo, estado, validado_tecnica)
        values (v_a, 'textos', '{}', 'aguarda_aprovacao', true);
        v_res := 'FAIL'; v_det := 'aceite sem parecer';
      elsif rec.caso = 'comercial' then
        insert into public.entregaveis (user_id, tipo, conteudo, validado_comercial)
        values (v_a, 'textos', '{}', true);
        v_res := 'FAIL'; v_det := 'validado_comercial aceite';
      else
        insert into public.preferencias (user_id, texto, validado_comercial) values (v_a, 'vf_e', true);
        v_res := 'FAIL'; v_det := 'validado_comercial aceite';
      end if;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when check_violation then
        v_res := case when rec.caso = 'sem_parecer' then 'PASS' else 'FAIL' end; v_det := '23514: ' || sqlerrm;
      when insufficient_privilege then
        v_res := case when rec.caso in ('comercial', 'comercial_pref') then 'PASS' else 'FAIL' end; v_det := '42501: ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_e (criterio, teste, resultado, detalhe)
    values ('ET3', 'Privilegiado: ' || case rec.caso
              when 'com_parecer' then 'validado_tecnica com parecer aprovado → aceite'
              when 'sem_parecer' then 'validado_tecnica sem parecer → recusado (check)'
              when 'comercial' then 'entregaveis.validado_comercial = true → recusado (até ao MVP-2)'
              else 'preferencias.validado_comercial = true → recusado (até ao MVP-2)' end,
            v_res, v_det);
  end loop;

  -- =========================================================================
  -- ET4: checks de estado
  -- =========================================================================
  for rec in select * from (values ('aprovado_sem_parecer'), ('rejeitado_sem_comentario'), ('aprovado_valido')) as t(caso)
  loop
    v_res := null; v_det := null;
    begin
      if rec.caso = 'aprovado_sem_parecer' then
        insert into public.entregaveis (user_id, tipo, conteudo, estado) values (v_a, 'textos', '{}', 'aprovado');
        v_res := 'FAIL'; v_det := 'aceite';
      elsif rec.caso = 'rejeitado_sem_comentario' then
        insert into public.entregaveis (user_id, tipo, conteudo, estado) values (v_a, 'textos', '{}', 'rejeitado');
        v_res := 'FAIL'; v_det := 'aceite';
      else
        insert into public.entregaveis (user_id, tipo, conteudo, estado, validado_tecnica, parecer_revisor, revisor_execucao_id)
        values (v_a, 'textos', '{}', 'aprovado', true, '{"resultado":"aprovado"}', v_exec);
        v_res := 'PASS'; v_det := 'aceite (controlo positivo)';
      end if;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when check_violation then
        v_res := case when rec.caso <> 'aprovado_valido' then 'PASS' else 'FAIL' end; v_det := '23514: ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_e (criterio, teste, resultado, detalhe)
    values ('ET4', case rec.caso
              when 'aprovado_sem_parecer' then 'aprovado sem parecer aprovado → recusado'
              when 'rejeitado_sem_comentario' then 'rejeitado sem comentário → recusado'
              else 'aprovado com parecer e validação técnica → aceite' end,
            v_res, v_det);
  end loop;

  -- =========================================================================
  -- ET5: entregaveis só de leitura para authenticated
  -- =========================================================================
  insert into vf_e (criterio, teste, resultado, detalhe)
  select 'ET5', 'entregaveis: authenticated só SELECT',
         case when has_table_privilege('authenticated', 'public.entregaveis', 'SELECT')
               and not has_table_privilege('authenticated', 'public.entregaveis', 'INSERT')
               and not has_table_privilege('authenticated', 'public.entregaveis', 'UPDATE')
               and not has_table_privilege('authenticated', 'public.entregaveis', 'DELETE')
              then 'PASS' else 'FAIL' end,
         'S=' || has_table_privilege('authenticated', 'public.entregaveis', 'SELECT')
         || ' I=' || has_table_privilege('authenticated', 'public.entregaveis', 'INSERT')
         || ' U=' || has_table_privilege('authenticated', 'public.entregaveis', 'UPDATE')
         || ' D=' || has_table_privilege('authenticated', 'public.entregaveis', 'DELETE');

  select count(*) into v_n from pg_policies where schemaname = 'public' and tablename = 'entregaveis';
  select count(*) into v_m from pg_policies where schemaname = 'public'
     and tablename in ('produtos', 'ofertas', 'execucoes', 'entregaveis', 'preferencias', 'marcas');
  insert into vf_e (criterio, teste, resultado, detalhe)
  values ('ET5', 'Políticas: entregaveis 1 (SELECT); 18 nas 6 tabelas',
          case when v_n = 1 and v_m = 18 then 'PASS' else 'FAIL' end, 'entregaveis=' || v_n || ' total=' || v_m);

  for rec in select * from (values ('insert'), ('update'), ('delete')) as t(caso)
  loop
    v_res := null; v_det := null;
    begin
      insert into public.entregaveis (user_id, tipo, conteudo) values (v_a, 'textos', '{}') returning id into v_id;
      set local role authenticated;
      perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
      if rec.caso = 'insert' then
        insert into public.entregaveis (user_id, tipo, conteudo) values (v_a, 'textos', '{}');
      elsif rec.caso = 'update' then
        update public.entregaveis set comentario = 'vf_e' where id = v_id;
      else
        delete from public.entregaveis where id = v_id;
      end if;
      v_res := 'FAIL'; v_det := rec.caso || ' aceite';
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when insufficient_privilege then v_res := 'PASS'; v_det := '42501: ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_e (criterio, teste, resultado, detalhe)
    values ('ET5', 'Dono com sessão: ' || upper(rec.caso) || ' em entregaveis → 42501', v_res, v_det);
  end loop;

  v_res := null; v_det := null;
  begin
    insert into public.entregaveis (user_id, tipo, conteudo) values (v_a, 'textos', '{}') returning id into v_id;
    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
    select count(*) into v_n from public.entregaveis where id = v_id;
    perform set_config('request.jwt.claims', json_build_object('sub', v_x, 'role', 'authenticated')::text, true);
    select count(*) into v_m from public.entregaveis where id = v_id;
    reset role;
    v_res := case when v_n = 1 and v_m = 0 then 'PASS' else 'FAIL' end;
    v_det := 'dono=' || v_n || ' outro=' || v_m;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_e (criterio, teste, resultado, detalhe)
  values ('ET5', 'entregaveis: o dono lê; outro utilizador vê 0', v_res, v_det);

  -- =========================================================================
  -- ET6: preferências e marcas continuam editáveis pelo dono (campos normais)
  -- =========================================================================
  for rec in select * from (values ('preferencias'), ('marcas')) as t(tabela)
  loop
    v_res := null; v_det := null;
    begin
      set local role authenticated;
      perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
      if rec.tabela = 'preferencias' then
        insert into public.preferencias (user_id, texto, ambito, origem, validado_preferencia)
        values (v_a, 'vf_e', 'copy', 'correcao', true) returning id into v_id;
        update public.preferencias set texto = 'vf_e2', ativa = false, validado_preferencia = false where id = v_id;
        get diagnostics v_n = row_count;
        delete from public.preferencias where id = v_id;
        get diagnostics v_m = row_count;
      else
        insert into public.marcas (user_id, nome, validado_preferencia) values (v_a, 'vf_e', true) returning id into v_id;
        update public.marcas set nome = 'vf_e2', tom_de_voz = 'direto', validado_preferencia = false where id = v_id;
        get diagnostics v_n = row_count;
        delete from public.marcas where id = v_id;
        get diagnostics v_m = row_count;
      end if;
      reset role;
      v_res := case when v_n = 1 and v_m = 1 then 'PASS' else 'FAIL' end;
      v_det := 'criar=1 editar=' || v_n || ' apagar=' || v_m;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_e (criterio, teste, resultado, detalhe)
    values ('ET6', rec.tabela || ': o dono cria, edita e apaga (campos normais)', v_res, v_det);
  end loop;

  -- =========================================================================
  -- ET7 (V6): atualizado_em = relógio da base no UPDATE, mesmo sem EXECUTE; INSERT conserva
  -- =========================================================================
  v_res := null; v_det := null;
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
    insert into public.produtos (id, user_id, nome, tipo, nicho, preco_venda, comissao_percent,
                                 promessa_principal, publico_alvo, avaliacao, criado_em, atualizado_em)
    values ('vf_e_produto', v_a, 'vf_e', 'infoproduto', 'vf_e', 1, 10, 'vf_e', 'vf_e', '{}',
            '2000-01-01T00:00:00Z', '2000-01-01T00:00:00Z')
    returning atualizado_em into v_t;
    v_det := 'insert=' || to_char(v_t at time zone 'UTC', 'YYYY-MM-DD');
    update public.produtos set estado = 'em_analise', atualizado_em = '2000-01-02T00:00:00Z'
     where id = 'vf_e_produto'
    returning atualizado_em into v_t;
    reset role;
    v_res := case when v_det = 'insert=2000-01-01' and v_t = now() then 'PASS' else 'FAIL' end;
    v_det := v_det || ' update=' || case when v_t = now() then 'now() da base' else v_t::text end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_e (criterio, teste, resultado, detalhe)
  values ('ET7', 'produtos (authenticated): INSERT conserva a data; UPDATE grava now() da base', v_res, v_det);

  -- Nenhum dado de teste ficou na base
  select (select count(*) from public.preferencias where texto like 'vf_e%')
       + (select count(*) from public.marcas where nome like 'vf_e%')
       + (select count(*) from public.produtos where id = 'vf_e_produto')
       + (select count(*) from public.entregaveis where comentario = 'vf_e' or (tipo = 'textos' and conteudo = '{}'::jsonb and user_id = v_a and criado_em = now()))
    into v_n;
  insert into vf_e (criterio, teste, resultado, detalhe)
  values ('extra', 'Nenhuma linha de teste ficou na base', case when v_n = 0 then 'PASS' else 'FAIL' end, 'n=' || v_n);
end
$vf$;

select 0 as ordem, 'RESUMO' as criterio,
       'PASS=' || count(*) filter (where resultado = 'PASS')
       || ' FAIL=' || count(*) filter (where resultado <> 'PASS') as teste,
       case when count(*) filter (where resultado <> 'PASS') = 0 then 'PASS' else 'FAIL' end as resultado,
       null as detalhe
  from vf_e
union all
select ordem, criterio, teste, resultado, detalhe
  from vf_e
 order by 1;
