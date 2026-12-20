-- VendaFlow AI · MVP-1B, etapa 1B1 (ensaio) · Verificação das funções de escrita do servidor
--
-- Onde correr: réplica local ou SQL Editor do projeto de TESTES (vendaflow-testes), DEPOIS de
-- aplicar supabase/migrations/20261221120000_entregaveis_escrita_servidor.sql. Antes da migração
-- também corre (sem erro) e dá FAIL nas linhas da 1B1: serve de "antes".
-- Em PRODUÇÃO não se corre (tem escritas, ainda que desfeitas): a produção terá um script só de
-- leitura na etapa 1B7.
--
-- O que faz: lê o catálogo e simula o servidor (papel `service_role`, como a chave secreta), o dono
-- com sessão (papel `authenticated` + claims) e o anónimo. Cria um produto e uma oferta de teste
-- dentro de cada subtransação, que termina SEMPRE desfeita (exceção VFX01): nenhuma linha de teste
-- fica na base.
-- O que NÃO faz: não cria utilizadores, não altera permissões, não apaga dados reais.
-- Precisa de: pelo menos 1 utilizador.
-- Resultado: primeira linha RESUMO; depois uma linha por teste (PASS / FAIL).

drop table if exists pg_temp.vf_w;
create temp table vf_w (
  ordem serial,
  criterio text not null,
  teste text not null,
  resultado text not null,
  detalhe text
);

-- Produto e oferta de teste do utilizador p_user (caminho privilegiado). Devolve o id da oferta.
create or replace function pg_temp.vf_w_oferta(p_user uuid)
returns text
language plpgsql
as $$
declare
  v_prod text;
  v_of text;
begin
  insert into public.produtos (user_id, nome, tipo, nicho, preco_venda, custo_produto, custo_entrega,
                               taxa_entrega_efetiva, promessa_principal, publico_alvo, avaliacao)
  values (p_user, 'vf_w produto', 'fisico', 'vf_w', 20000, 5000, 2000, 70, 'vf_w promessa', 'vf_w público', '{}')
  returning id into v_prod;
  insert into public.ofertas (user_id, produto_id, nome, angulo, headline, promessa, preco_oferta, whatsapp)
  values (p_user, v_prod, 'vf_w oferta', 'dor', 'vf_w headline', 'vf_w promessa', 20000, '244912345678')
  returning id into v_of;
  return v_of;
end;
$$;

-- Chama uma função como o servidor (service_role).
create or replace function pg_temp.vf_w_srv(p_sql text)
returns jsonb
language plpgsql
as $$
declare
  v_j jsonb;
begin
  set local role service_role;
  execute p_sql into v_j;
  reset role;
  return v_j;
exception when others then
  reset role;
  raise;
end;
$$;

-- Execução completa (reservar → ligar → iniciar → concluir) como o servidor. Devolve o id.
create or replace function pg_temp.vf_w_exec(p_user uuid, p_agente text, p_entregavel uuid, p_concluir boolean default true)
returns uuid
language plpgsql
as $$
declare
  v_j jsonb;
  v_id uuid;
begin
  set local role service_role;
  v_j := public.reservar_execucao(p_user, p_agente, 'textos', 'claude-opus-5-5', 0.20, gen_random_uuid());
  v_id := (v_j ->> 'id')::uuid;
  if p_entregavel is not null then
    perform public.ligar_execucao_entregavel(p_user, v_id, p_entregavel);
  end if;
  if p_concluir then
    perform public.iniciar_execucao(v_id, p_user);
    perform public.concluir_execucao(v_id, p_user, 'claude-opus-5-5', 100, 50, 0.0014, null);
  end if;
  reset role;
  return v_id;
exception when others then
  reset role;
  raise;
end;
$$;

-- Conteúdo e pareceres válidos de referência.
create or replace function pg_temp.vf_w_conteudo()
returns jsonb
language sql
as $$
  select '{"versaoEsquema": 1,
           "headlines": ["Título um", "Título dois", "Título três"],
           "anuncioCurto": "Anúncio curto.",
           "anuncioLongo": "Anúncio longo.",
           "mensagemWhatsapp": "Olá, quero saber mais.",
           "objecoes": [{"objecao": "É caro", "resposta": "Paga na entrega."},
                        {"objecao": "Funciona?", "resposta": "Veja os detalhes."},
                        {"objecao": "Demora?", "resposta": "Entrega em Luanda."}]}'::jsonb
$$;

create or replace function pg_temp.vf_w_parecer(p_tipo text)
returns jsonb
language sql
as $$
  select case p_tipo
    when 'aprovado' then
      '{"versaoEsquema": 1, "resultado": "aprovado", "revistoEm": "2026-12-21T10:00:00Z",
        "regras": {"termosRisco": [], "palavrasProibidasMarca": [], "precosDivergentes": []},
        "ia": {"resultado": "aprovado", "motivos": []}}'::jsonb
    when 'reprovado_regras' then
      '{"versaoEsquema": 1, "resultado": "reprovado", "revistoEm": "2026-12-21T10:00:00Z",
        "regras": {"termosRisco": [{"campo": "anuncioCurto", "encontrado": "cura", "motivo": "promessa de saúde"}],
                   "palavrasProibidasMarca": [], "precosDivergentes": []},
        "ia": null}'::jsonb
    when 'reprovado_ia' then
      '{"versaoEsquema": 1, "resultado": "reprovado", "revistoEm": "2026-12-21T10:00:00Z",
        "regras": {"termosRisco": [], "palavrasProibidasMarca": [], "precosDivergentes": []},
        "ia": {"resultado": "reprovado", "motivos": [{"campo": "anuncioLongo", "trecho": "x", "motivo": "promessa exagerada"}]}}'::jsonb
  end
$$;

-- Leva uma versão nova (oferta nova) até ao estado pedido, pelo caminho do servidor.
create or replace function pg_temp.vf_w_versao(p_user uuid, p_alvo text, out o_id uuid, out o_oferta text)
language plpgsql
as $$
declare
  v_j jsonb;
  v_exec uuid;
begin
  o_oferta := pg_temp.vf_w_oferta(p_user);
  v_j := pg_temp.vf_w_srv(format(
    'select public.criar_versao_entregavel(%L, %L, %L, ''inicial'', null, ''{"teste": "vf_w"}'')',
    p_user, o_oferta, gen_random_uuid()));
  o_id := (v_j ->> 'id')::uuid;
  if p_alvo = 'rascunho' then return; end if;
  if p_alvo = 'falhou' then
    perform pg_temp.vf_w_srv(format('select public.marcar_falha_entregavel(%L, %L, ''vf_w falha'')', p_user, o_id));
    return;
  end if;
  v_exec := pg_temp.vf_w_exec(p_user, 'copywriter', o_id);
  perform pg_temp.vf_w_srv(format('select public.gravar_conteudo_entregavel(%L, %L, %L, %L)',
    p_user, o_id, pg_temp.vf_w_conteudo(), v_exec));
  if p_alvo = 'em_revisao' then return; end if;
  if p_alvo = 'corrigir' then
    perform pg_temp.vf_w_srv(format('select public.gravar_parecer_entregavel(%L, %L, %L, null)',
      p_user, o_id, pg_temp.vf_w_parecer('reprovado_regras')));
    return;
  end if;
  v_exec := pg_temp.vf_w_exec(p_user, 'revisor', o_id);
  perform pg_temp.vf_w_srv(format('select public.gravar_parecer_entregavel(%L, %L, %L, %L)',
    p_user, o_id, pg_temp.vf_w_parecer('aprovado'), v_exec));
end;
$$;

do $vf$
declare
  v_a uuid;
  v_x uuid := gen_random_uuid();
  v_id uuid;
  v_id2 uuid;
  v_of text;
  v_of2 text;
  v_k uuid;
  v_exec uuid;
  v_exec2 uuid;
  v_n bigint;
  v_m bigint;
  v_res text;
  v_det text;
  v_j jsonb;
  v_j2 jsonb;
  v_txt text;
  rec record;
  r2 record;
  c_fn constant text[] := array[
    'criar_versao_entregavel(uuid,text,uuid,text,uuid,jsonb)',
    'ligar_execucao_entregavel(uuid,uuid,uuid)',
    'gravar_conteudo_entregavel(uuid,uuid,jsonb,uuid)',
    'gravar_parecer_entregavel(uuid,uuid,jsonb,uuid)',
    'marcar_falha_entregavel(uuid,uuid,text)'];
  v_fn text;
  v_ok_srv integer := 0;
  v_ok_auth integer := 0;
  v_existe integer := 0;
begin
  select e.user_id into v_a from public.execucoes e group by e.user_id order by count(*) desc limit 1;
  if v_a is null then
    select u.id into v_a from auth.users u order by u.id limit 1;
  end if;
  if v_a is null then
    insert into vf_w values (default, 'W0', 'Precisa de pelo menos 1 utilizador', 'FAIL', 'auth.users vazio');
    return;
  end if;

  -- =========================================================================
  -- W1: catálogo
  -- =========================================================================
  select count(*) into v_n from information_schema.columns
   where table_schema = 'public' and table_name = 'execucoes' and column_name = 'entregavel_id' and data_type = 'uuid';
  select count(*) into v_m from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
   where c.conrelid = 'public.execucoes'::regclass and c.contype = 'f' and a.attname = 'entregavel_id';
  insert into vf_w values (default, 'W1', 'execucoes.entregavel_id (uuid) existe, sem chave estrangeira (D-1B-9)',
    case when v_n = 1 and v_m = 0 then 'PASS' else 'FAIL' end, 'coluna=' || v_n || ' fk=' || v_m);

  select count(*) into v_n from information_schema.columns
   where table_schema = 'public' and table_name = 'entregaveis' and column_name = 'motivo_falha' and is_nullable = 'YES';
  insert into vf_w values (default, 'W1', 'entregaveis.motivo_falha existe (opcional)',
    case when v_n = 1 then 'PASS' else 'FAIL' end, 'coluna=' || v_n);

  select count(*) filter (where n.nspname = 'privado' and p.prosecdef and p.proconfig @> array['search_path=""']),
         count(*) filter (where n.nspname = 'public' and not p.prosecdef and p.proconfig @> array['search_path=""'])
    into v_n, v_m
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where p.proname in ('criar_versao_entregavel', 'ligar_execucao_entregavel', 'gravar_conteudo_entregavel',
                       'gravar_parecer_entregavel', 'marcar_falha_entregavel');
  insert into vf_w values (default, 'W1', '5 funções em privado (DEFINER, search_path vazio) e 5 entradas em public (INVOKER)',
    case when v_n = 5 and v_m = 5 then 'PASS' else 'FAIL' end, 'privado=' || v_n || ' public=' || v_m);

  foreach v_fn in array c_fn loop
    for rec in select s as esquema from unnest(array['privado', 'public']) s loop
      if to_regprocedure(rec.esquema || '.' || v_fn) is not null then
        v_existe := v_existe + 1;
        if has_function_privilege('service_role', rec.esquema || '.' || v_fn, 'EXECUTE') then
          v_ok_srv := v_ok_srv + 1;
        end if;
        if has_function_privilege('authenticated', rec.esquema || '.' || v_fn, 'EXECUTE')
           or has_function_privilege('anon', rec.esquema || '.' || v_fn, 'EXECUTE') then
          v_ok_auth := v_ok_auth + 1;
        end if;
      end if;
    end loop;
  end loop;
  insert into vf_w values (default, 'W1', 'EXECUTE nas 10 funções: service_role sim; authenticated e anon não (1B1.6)',
    case when v_existe = 10 and v_ok_srv = 10 and v_ok_auth = 0 then 'PASS' else 'FAIL' end,
    'existem=' || v_existe || ' service_role=' || v_ok_srv || ' authenticated/anon=' || v_ok_auth);

  select count(*) into v_n
    from unnest(array['produtos', 'ofertas', 'execucoes', 'entregaveis', 'preferencias', 'marcas', 'decisoes_entregaveis']) t,
         unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) pr
   where has_table_privilege('service_role', 'public.' || t, pr);
  insert into vf_w values (default, 'W1', 'service_role sem CRUD nas 7 tabelas (1B1.6)',
    case when v_n = 0 then 'PASS' else 'FAIL' end, 'privilegios=' || v_n);

  select count(*) into v_n
    from unnest(array['execucoes', 'entregaveis', 'decisoes_entregaveis']) t,
         unnest(array['INSERT', 'UPDATE', 'DELETE']) pr
   where has_table_privilege('authenticated', 'public.' || t, pr);
  insert into vf_w values (default, 'W1', 'authenticated só lê execucoes, entregaveis e decisoes_entregaveis',
    case when v_n = 0 then 'PASS' else 'FAIL' end, 'escritas=' || v_n);

  if v_existe < 10 then
    insert into vf_w values (default, 'W2–W9', 'Funções da 1B1 ausentes: testes de comportamento não corridos', 'FAIL', 'antes da migração');
    return;
  end if;

  -- =========================================================================
  -- W2: fluxo completo pelo servidor + decisão do dono
  -- =========================================================================
  v_res := null; v_det := null;
  begin
    select o_id, o_oferta into v_id, v_of from pg_temp.vf_w_versao(v_a, 'aguarda_aprovacao');
    select * into rec from public.entregaveis where id = v_id;
    v_det := 'estado=' || rec.estado || ' v=' || rec.versao || ' grupo=id:' || (rec.grupo_id = rec.id)
             || ' tecnica=' || rec.validado_tecnica || ' produto_ok='
             || (rec.produto_id = (select produto_id from public.ofertas where id = v_of))
             || ' execs_ligadas=' || (select count(*) from public.execucoes where entregavel_id = v_id and estado = 'concluida');
    perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
    set local role authenticated;
    v_j := public.decidir_entregavel(v_id, 'aprovar', null, gen_random_uuid(), false);
    reset role;
    perform set_config('request.jwt.claims', '', true);
    select estado into v_txt from public.entregaveis where id = v_id;
    v_det := v_det || ' depois=' || v_txt;
    v_res := case when rec.estado = 'aguarda_aprovacao' and rec.versao = 1 and rec.grupo_id = rec.id
                       and rec.validado_tecnica and v_txt = 'aprovado'
                       and rec.produto_id = (select produto_id from public.ofertas where id = v_of)
                       and (select count(*) from public.execucoes where entregavel_id = v_id and estado = 'concluida') = 2
                  then 'PASS' else 'FAIL' end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then reset role; perform set_config('request.jwt.claims', '', true);
                     v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_w values (default, 'W2', 'Fluxo: criar → copywriter → conteúdo → revisor → parecer aprovado → dono aprova', v_res, v_det);

  v_res := null; v_det := null;
  begin
    select o_id into v_id from pg_temp.vf_w_versao(v_a, 'corrigir');
    select * into rec from public.entregaveis where id = v_id;
    v_res := case when rec.estado = 'corrigir' and not rec.validado_tecnica and rec.revisor_execucao_id is null
                  then 'PASS' else 'FAIL' end;
    v_det := 'estado=' || rec.estado || ' tecnica=' || rec.validado_tecnica;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_w values (default, 'W2', 'Parecer reprovado só pelas regras (sem execução) → corrigir, sem validação técnica', v_res, v_det);

  v_res := null; v_det := null;
  begin
    select o_id into v_id from pg_temp.vf_w_versao(v_a, 'em_revisao');
    v_exec := pg_temp.vf_w_exec(v_a, 'revisor', v_id);
    v_j := pg_temp.vf_w_srv(format('select public.gravar_parecer_entregavel(%L, %L, %L, %L)',
      v_a, v_id, pg_temp.vf_w_parecer('reprovado_ia'), v_exec));
    select * into rec from public.entregaveis where id = v_id;
    v_res := case when rec.estado = 'corrigir' and not rec.validado_tecnica and rec.revisor_execucao_id = v_exec
                  then 'PASS' else 'FAIL' end;
    v_det := 'estado=' || rec.estado;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_w values (default, 'W2', 'Parecer reprovado pela IA (com execução do Revisor) → corrigir', v_res, v_det);

  -- =========================================================================
  -- W3: criar versão — idempotência, geração em curso, validações
  -- =========================================================================
  v_res := null; v_det := null;
  begin
    v_of := pg_temp.vf_w_oferta(v_a);
    v_k := gen_random_uuid();
    v_j := pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, %L, %L, ''inicial'', null, ''{}'')', v_a, v_of, v_k));
    v_j2 := pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, %L, %L, ''inicial'', null, ''{}'')', v_a, v_of, v_k));
    select count(*) into v_n from public.entregaveis where oferta_id = v_of;
    v_res := case when v_j ->> 'id' = v_j2 ->> 'id' and (v_j2 ->> 'repetida')::boolean and not (v_j ->> 'repetida')::boolean
                       and v_n = 1 then 'PASS' else 'FAIL' end;
    v_det := 'linhas=' || v_n || ' repetida=' || (v_j2 ->> 'repetida');
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_w values (default, 'W3', 'Mesma chave duas vezes → a mesma versão, 1 linha (T9)', v_res, v_det);

  for rec in
    select * from (values
      ('chave reutilizada noutra oferta', '22023'),
      ('2.ª chave na mesma oferta com geração em curso', '55000'),
      ('oferta inexistente', 'P0002'),
      ('utilizador inexistente', '22023'),
      ('inicial com grupo', '22023'),
      ('correção sem grupo', '22023'),
      ('motivo inválido', '22023'),
      ('contexto_geracao não é objeto', '22023'),
      ('correção de um grupo de outra oferta', 'P0002'),
      ('correção a partir de aguarda_aprovacao (trigger)', '55000')
    ) as t(caso, esperado)
  loop
    v_res := null; v_det := null;
    begin
      v_of := pg_temp.vf_w_oferta(v_a);
      v_k := gen_random_uuid();
      if rec.caso = 'chave reutilizada noutra oferta' then
        v_of2 := pg_temp.vf_w_oferta(v_a);
        perform pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, %L, %L, ''inicial'', null, ''{}'')', v_a, v_of, v_k));
        perform pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, %L, %L, ''inicial'', null, ''{}'')', v_a, v_of2, v_k));
      elsif rec.caso = '2.ª chave na mesma oferta com geração em curso' then
        perform pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, %L, %L, ''inicial'', null, ''{}'')', v_a, v_of, v_k));
        perform pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, %L, %L, ''inicial'', null, ''{}'')', v_a, v_of, gen_random_uuid()));
      elsif rec.caso = 'oferta inexistente' then
        perform pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, ''nao-existe'', %L, ''inicial'', null, ''{}'')', v_a, v_k));
      elsif rec.caso = 'utilizador inexistente' then
        perform pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, %L, %L, ''inicial'', null, ''{}'')', v_x, v_of, v_k));
      elsif rec.caso = 'inicial com grupo' then
        perform pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, %L, %L, ''inicial'', %L, ''{}'')', v_a, v_of, v_k, gen_random_uuid()));
      elsif rec.caso = 'correção sem grupo' then
        perform pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, %L, %L, ''correcao'', null, ''{}'')', v_a, v_of, v_k));
      elsif rec.caso = 'motivo inválido' then
        perform pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, %L, %L, ''outro'', null, ''{}'')', v_a, v_of, v_k));
      elsif rec.caso = 'contexto_geracao não é objeto' then
        perform pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, %L, %L, ''inicial'', null, ''[]'')', v_a, v_of, v_k));
      elsif rec.caso = 'correção de um grupo de outra oferta' then
        select o_id into v_id from pg_temp.vf_w_versao(v_a, 'corrigir');
        perform pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, %L, %L, ''correcao'', %L, ''{}'')', v_a, v_of, v_k, v_id));
      else
        select o_id, o_oferta into v_id, v_of2 from pg_temp.vf_w_versao(v_a, 'aguarda_aprovacao');
        perform pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, %L, %L, ''correcao'', %L, ''{}'')', v_a, v_of2, v_k, v_id));
      end if;
      v_res := 'FAIL'; v_det := 'aceite';
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then
        v_res := case when sqlstate = rec.esperado then 'PASS' else 'FAIL' end;
        v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_w values (default, 'W3', 'Recusa: ' || rec.caso || ' → ' || rec.esperado, v_res, v_det);
  end loop;

  -- Correção e nova tentativa válidas
  for rec in select * from (values ('corrigir', 'correcao'), ('falhou', 'nova_tentativa')) as t(alvo, motivo) loop
    v_res := null; v_det := null;
    begin
      select o_id, o_oferta into v_id, v_of from pg_temp.vf_w_versao(v_a, rec.alvo);
      v_j := pg_temp.vf_w_srv(format('select public.criar_versao_entregavel(%L, %L, %L, %L, %L, ''{}'')',
        v_a, v_of, gen_random_uuid(), rec.motivo, v_id));
      v_res := case when (v_j ->> 'versao')::int = 2 and v_j ->> 'grupo_id' = v_id::text and v_j ->> 'estado' = 'rascunho'
                    then 'PASS' else 'FAIL' end;
      v_det := v_j::text;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_w values (default, 'W3', 'Nova versão ' || rec.motivo || ' a partir de ' || rec.alvo || ' → v2 em rascunho, mesmo grupo', v_res, v_det);
  end loop;

  -- =========================================================================
  -- W4: validador do conteúdo
  -- =========================================================================
  for rec in
    select * from (values
      ('válido', pg_temp.vf_w_conteudo(), true),
      ('não é objeto', '[]'::jsonb, false),
      ('versaoEsquema 2', jsonb_set(pg_temp.vf_w_conteudo(), '{versaoEsquema}', '2'), false),
      ('2 headlines', jsonb_set(pg_temp.vf_w_conteudo(), '{headlines}', '["a", "b"]'), false),
      ('6 headlines', jsonb_set(pg_temp.vf_w_conteudo(), '{headlines}', '["a","b","c","d","e","f"]'), false),
      ('headline com 121 caracteres', jsonb_set(pg_temp.vf_w_conteudo(), '{headlines,0}', to_jsonb(repeat('x', 121))), false),
      ('anúncio curto só com espaços', jsonb_set(pg_temp.vf_w_conteudo(), '{anuncioCurto}', '"   "'), false),
      ('anúncio longo com 2201 caracteres', jsonb_set(pg_temp.vf_w_conteudo(), '{anuncioLongo}', to_jsonb(repeat('x', 2201))), false),
      ('WhatsApp em falta', pg_temp.vf_w_conteudo() - 'mensagemWhatsapp', false),
      ('2 objeções', jsonb_set(pg_temp.vf_w_conteudo(), '{objecoes}', '[{"objecao":"a","resposta":"b"},{"objecao":"c","resposta":"d"}]'), false),
      ('objeção sem resposta', jsonb_set(pg_temp.vf_w_conteudo(), '{objecoes,0}', '{"objecao":"a"}'), false),
      ('headline numérica', jsonb_set(pg_temp.vf_w_conteudo(), '{headlines,0}', '5'), false)
    ) as t(caso, conteudo, valido)
  loop
    v_txt := privado.validar_conteudo_copy(rec.conteudo);
    insert into vf_w values (default, 'W4', 'Conteúdo ' || rec.caso || ' → ' || case when rec.valido then 'aceite' else 'recusado' end,
      case when (v_txt is null) = rec.valido then 'PASS' else 'FAIL' end, coalesce(v_txt, 'válido'));
  end loop;

  -- =========================================================================
  -- W5: validador do parecer
  -- =========================================================================
  for rec in
    select * from (values
      ('aprovado', pg_temp.vf_w_parecer('aprovado'), true),
      ('reprovado pelas regras sem IA', pg_temp.vf_w_parecer('reprovado_regras'), true),
      ('reprovado pela IA', pg_temp.vf_w_parecer('reprovado_ia'), true),
      ('aprovado com termo de risco', jsonb_set(pg_temp.vf_w_parecer('aprovado'), '{regras,termosRisco}',
         '[{"campo":"x","encontrado":"cura","motivo":"m"}]'), false),
      ('aprovado sem camada de IA', jsonb_set(pg_temp.vf_w_parecer('aprovado'), '{ia}', 'null'), false),
      ('aprovado com IA reprovada', jsonb_set(pg_temp.vf_w_parecer('aprovado'), '{ia,resultado}', '"reprovado"'), false),
      ('reprovado sem nenhuma falha', jsonb_set(pg_temp.vf_w_parecer('aprovado'), '{resultado}', '"reprovado"'), false),
      ('sem IA e sem falhas nas regras', jsonb_set(jsonb_set(pg_temp.vf_w_parecer('aprovado'), '{ia}', 'null'), '{resultado}', '"reprovado"'), false),
      ('resultado inválido', jsonb_set(pg_temp.vf_w_parecer('aprovado'), '{resultado}', '"talvez"'), false),
      ('regras incompletas', pg_temp.vf_w_parecer('aprovado') #- '{regras,precosDivergentes}', false)
    ) as t(caso, parecer, valido)
  loop
    v_txt := privado.validar_parecer_revisor(rec.parecer);
    insert into vf_w values (default, 'W5', 'Parecer ' || rec.caso || ' → ' || case when rec.valido then 'aceite' else 'recusado' end,
      case when (v_txt is null) = rec.valido then 'PASS' else 'FAIL' end, coalesce(v_txt, 'válido'));
  end loop;

  -- =========================================================================
  -- W6: gravar conteúdo e parecer — recusas
  -- =========================================================================
  for rec in
    select * from (values
      ('conteúdo inválido (2 headlines)', '22023'),
      ('conteúdo sem execução concluída (pendente)', '22023'),
      ('conteúdo com execução do agente errado (revisor)', '22023'),
      ('conteúdo com execução ligada a outra versão', '22023'),
      ('conteúdo fora de rascunho (em_revisao)', '55000'),
      ('conteúdo de outro dono', 'P0002'),
      ('parecer aprovado sem execução do Revisor', '22023'),
      ('parecer só de regras com execução', '22023'),
      ('parecer inválido', '22023'),
      ('parecer fora de em_revisao (rascunho)', '55000')
    ) as t(caso, esperado)
  loop
    v_res := null; v_det := null;
    begin
      if rec.caso like 'conteúdo inválido%' then
        select o_id into v_id from pg_temp.vf_w_versao(v_a, 'rascunho');
        v_exec := pg_temp.vf_w_exec(v_a, 'copywriter', v_id);
        perform pg_temp.vf_w_srv(format('select public.gravar_conteudo_entregavel(%L, %L, %L, %L)', v_a, v_id,
          jsonb_set(pg_temp.vf_w_conteudo(), '{headlines}', '["a","b"]'), v_exec));
      elsif rec.caso like 'conteúdo sem execução%' then
        select o_id into v_id from pg_temp.vf_w_versao(v_a, 'rascunho');
        v_exec := pg_temp.vf_w_exec(v_a, 'copywriter', v_id, false);
        perform pg_temp.vf_w_srv(format('select public.gravar_conteudo_entregavel(%L, %L, %L, %L)', v_a, v_id, pg_temp.vf_w_conteudo(), v_exec));
      elsif rec.caso like 'conteúdo com execução do agente%' then
        select o_id into v_id from pg_temp.vf_w_versao(v_a, 'rascunho');
        v_exec := pg_temp.vf_w_exec(v_a, 'revisor', v_id);
        perform pg_temp.vf_w_srv(format('select public.gravar_conteudo_entregavel(%L, %L, %L, %L)', v_a, v_id, pg_temp.vf_w_conteudo(), v_exec));
      elsif rec.caso like 'conteúdo com execução ligada%' then
        select o_id into v_id from pg_temp.vf_w_versao(v_a, 'rascunho');
        select o_id into v_id2 from pg_temp.vf_w_versao(v_a, 'rascunho');
        v_exec := pg_temp.vf_w_exec(v_a, 'copywriter', v_id2);
        perform pg_temp.vf_w_srv(format('select public.gravar_conteudo_entregavel(%L, %L, %L, %L)', v_a, v_id, pg_temp.vf_w_conteudo(), v_exec));
      elsif rec.caso like 'conteúdo fora%' then
        select o_id into v_id from pg_temp.vf_w_versao(v_a, 'em_revisao');
        v_exec := pg_temp.vf_w_exec(v_a, 'copywriter', v_id);
        perform pg_temp.vf_w_srv(format('select public.gravar_conteudo_entregavel(%L, %L, %L, %L)', v_a, v_id, pg_temp.vf_w_conteudo(), v_exec));
      elsif rec.caso like 'conteúdo de outro%' then
        select o_id into v_id from pg_temp.vf_w_versao(v_a, 'rascunho');
        perform pg_temp.vf_w_srv(format('select public.gravar_conteudo_entregavel(%L, %L, %L, null)', v_x, v_id, pg_temp.vf_w_conteudo()));
      elsif rec.caso like 'parecer aprovado sem%' then
        select o_id into v_id from pg_temp.vf_w_versao(v_a, 'em_revisao');
        perform pg_temp.vf_w_srv(format('select public.gravar_parecer_entregavel(%L, %L, %L, null)', v_a, v_id, pg_temp.vf_w_parecer('aprovado')));
      elsif rec.caso like 'parecer só de regras%' then
        select o_id into v_id from pg_temp.vf_w_versao(v_a, 'em_revisao');
        v_exec := pg_temp.vf_w_exec(v_a, 'revisor', v_id);
        perform pg_temp.vf_w_srv(format('select public.gravar_parecer_entregavel(%L, %L, %L, %L)', v_a, v_id, pg_temp.vf_w_parecer('reprovado_regras'), v_exec));
      elsif rec.caso = 'parecer inválido' then
        select o_id into v_id from pg_temp.vf_w_versao(v_a, 'em_revisao');
        perform pg_temp.vf_w_srv(format('select public.gravar_parecer_entregavel(%L, %L, ''{"resultado":"aprovado"}'', null)', v_a, v_id));
      else
        select o_id into v_id from pg_temp.vf_w_versao(v_a, 'rascunho');
        perform pg_temp.vf_w_srv(format('select public.gravar_parecer_entregavel(%L, %L, %L, null)', v_a, v_id, pg_temp.vf_w_parecer('reprovado_regras')));
      end if;
      v_res := 'FAIL'; v_det := 'aceite';
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then
        v_res := case when sqlstate = rec.esperado then 'PASS' else 'FAIL' end;
        v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_w values (default, 'W6', 'Recusa: ' || rec.caso || ' → ' || rec.esperado, v_res, v_det);
  end loop;

  -- =========================================================================
  -- W7: marcar falha
  -- =========================================================================
  for rec in select * from (values ('rascunho'), ('em_revisao')) as t(alvo) loop
    v_res := null; v_det := null;
    begin
      select o_id into v_id from pg_temp.vf_w_versao(v_a, rec.alvo);
      v_j := pg_temp.vf_w_srv(format('select public.marcar_falha_entregavel(%L, %L, ''  erro da IA  '')', v_a, v_id));
      v_j2 := pg_temp.vf_w_srv(format('select public.marcar_falha_entregavel(%L, %L, ''outra vez'')', v_a, v_id));
      select * into r2 from public.entregaveis where id = v_id;
      v_res := case when r2.estado = 'falhou' and r2.motivo_falha = 'erro da IA' and (v_j2 ->> 'repetida')::boolean
                    then 'PASS' else 'FAIL' end;
      v_det := 'estado=' || r2.estado || ' motivo=' || coalesce(r2.motivo_falha, '∅');
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_w values (default, 'W7', 'Falha a partir de ' || rec.alvo || ' → falhou com motivo; repetir é idempotente', v_res, v_det);
  end loop;

  for rec in select * from (values ('aguarda_aprovacao', '55000'), ('corrigir', '55000'), ('motivo vazio', '22023')) as t(caso, esperado) loop
    v_res := null; v_det := null;
    begin
      if rec.caso = 'motivo vazio' then
        select o_id into v_id from pg_temp.vf_w_versao(v_a, 'rascunho');
        perform pg_temp.vf_w_srv(format('select public.marcar_falha_entregavel(%L, %L, ''   '')', v_a, v_id));
      else
        select o_id into v_id from pg_temp.vf_w_versao(v_a, rec.caso);
        perform pg_temp.vf_w_srv(format('select public.marcar_falha_entregavel(%L, %L, ''x'')', v_a, v_id));
      end if;
      v_res := 'FAIL'; v_det := 'aceite';
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then
        v_res := case when sqlstate = rec.esperado then 'PASS' else 'FAIL' end;
        v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_w values (default, 'W7', 'Recusa de falha: ' || rec.caso || ' → ' || rec.esperado, v_res, v_det);
  end loop;

  -- =========================================================================
  -- W8: ligar execução
  -- =========================================================================
  v_res := null; v_det := null;
  begin
    select o_id into v_id from pg_temp.vf_w_versao(v_a, 'rascunho');
    v_exec := pg_temp.vf_w_exec(v_a, 'copywriter', null, false);
    v_j := pg_temp.vf_w_srv(format('select public.ligar_execucao_entregavel(%L, %L, %L)', v_a, v_exec, v_id));
    v_j2 := pg_temp.vf_w_srv(format('select public.ligar_execucao_entregavel(%L, %L, %L)', v_a, v_exec, v_id));
    v_res := case when not (v_j ->> 'repetida')::boolean and (v_j2 ->> 'repetida')::boolean
                       and (select entregavel_id from public.execucoes where id = v_exec) = v_id then 'PASS' else 'FAIL' end;
    v_det := v_j::text || ' ' || v_j2::text;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_w values (default, 'W8', 'Ligar execução pendente → ligada; repetir é idempotente', v_res, v_det);

  for rec in
    select * from (values
      ('execução já ligada a outra versão', '55000'),
      ('execução já concluída (fechada)', '55000'),
      ('execução de outro dono', 'P0002'),
      ('versão inexistente', 'P0002')
    ) as t(caso, esperado)
  loop
    v_res := null; v_det := null;
    begin
      select o_id into v_id from pg_temp.vf_w_versao(v_a, 'rascunho');
      if rec.caso like 'execução já ligada%' then
        select o_id into v_id2 from pg_temp.vf_w_versao(v_a, 'rascunho');
        v_exec := pg_temp.vf_w_exec(v_a, 'copywriter', v_id2, false);
        perform pg_temp.vf_w_srv(format('select public.ligar_execucao_entregavel(%L, %L, %L)', v_a, v_exec, v_id));
      elsif rec.caso like 'execução já concluída%' then
        v_exec := pg_temp.vf_w_exec(v_a, 'copywriter', null, true);
        perform pg_temp.vf_w_srv(format('select public.ligar_execucao_entregavel(%L, %L, %L)', v_a, v_exec, v_id));
      elsif rec.caso like 'execução de outro%' then
        v_exec := pg_temp.vf_w_exec(v_a, 'copywriter', null, false);
        perform pg_temp.vf_w_srv(format('select public.ligar_execucao_entregavel(%L, %L, %L)', v_x, v_exec, v_id));
      else
        v_exec := pg_temp.vf_w_exec(v_a, 'copywriter', null, false);
        perform pg_temp.vf_w_srv(format('select public.ligar_execucao_entregavel(%L, %L, %L)', v_a, v_exec, gen_random_uuid()));
      end if;
      v_res := 'FAIL'; v_det := 'aceite';
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then
        v_res := case when sqlstate = rec.esperado then 'PASS' else 'FAIL' end;
        v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_w values (default, 'W8', 'Recusa: ' || rec.caso || ' → ' || rec.esperado, v_res, v_det);
  end loop;

  -- =========================================================================
  -- W9: acessos e cascatas
  -- =========================================================================
  for rec in select * from (values ('authenticated'), ('anon')) as t(papel) loop
    v_res := null; v_det := null;
    begin
      v_of := pg_temp.vf_w_oferta(v_a);
      perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', rec.papel)::text, true);
      execute format('set local role %I', rec.papel);
      perform public.criar_versao_entregavel(v_a, v_of, gen_random_uuid(), 'inicial', null, '{}');
      reset role;
      perform set_config('request.jwt.claims', '', true);
      v_res := 'FAIL'; v_det := 'aceite';
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then
        reset role; perform set_config('request.jwt.claims', '', true);
        v_res := case when sqlstate = '42501' then 'PASS' else 'FAIL' end;
        v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_w values (default, 'W9', rec.papel || ' não executa criar_versao_entregavel → 42501 (T8)', v_res, v_det);
  end loop;

  v_res := null; v_det := null;
  begin
    v_of := pg_temp.vf_w_oferta(v_a);
    set local role service_role;
    insert into public.entregaveis (user_id, tipo, oferta_id, conteudo) values (v_a, 'textos', v_of, '{}');
    reset role;
    v_res := 'FAIL'; v_det := 'aceite';
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then reset role;
      v_res := case when sqlstate = '42501' then 'PASS' else 'FAIL' end;
      v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_w values (default, 'W9', 'service_role não escreve diretamente em entregaveis → 42501', v_res, v_det);

  v_res := null; v_det := null;
  begin
    select o_id, o_oferta into v_id, v_of from pg_temp.vf_w_versao(v_a, 'corrigir');
    select id into v_exec from public.execucoes where entregavel_id = v_id limit 1;
    delete from public.produtos where id = (select produto_id from public.ofertas where id = v_of);
    select count(*) into v_n from public.entregaveis where id = v_id;
    select count(*) into v_m from public.execucoes where id = v_exec and entregavel_id = v_id and estado = 'concluida';
    v_res := case when v_n = 0 and v_m = 1 then 'PASS' else 'FAIL' end;
    v_det := 'versoes_restantes=' || v_n || ' execucao_com_historico=' || v_m;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_w values (default, 'W9', 'Apagar o produto apaga as versões; a execução concluída fica intacta com o id (D-1B-9)', v_res, v_det);
end;
$vf$;

select 'RESUMO' as criterio,
       'PASS=' || count(*) filter (where resultado = 'PASS') || ' FAIL=' || count(*) filter (where resultado = 'FAIL') as teste,
       case when count(*) filter (where resultado = 'FAIL') = 0 and count(*) > 0 then 'PASS' else 'FAIL' end as resultado,
       null as detalhe
  from vf_w
union all
select criterio, teste, resultado, detalhe from (select * from vf_w order by ordem) t;
