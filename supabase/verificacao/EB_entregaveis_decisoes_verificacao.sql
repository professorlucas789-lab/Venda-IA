-- VendaFlow AI · Etapa E-b (ensaio) · Verificação dos critérios EBT2–EBT10
--
-- Onde correr: réplica local ou SQL Editor do projeto de TESTES (vendaflow-testes), DEPOIS de
-- aplicar supabase/migrations/20261220120000_entregaveis_versoes_decisoes.sql. Antes da migração
-- também corre (sem erro) e dá FAIL nos testes da E-b: serve de "antes".
-- Em PRODUÇÃO não se corre (tem escritas, ainda que desfeitas): a produção terá um script só de
-- leitura no plano EBP.
--
-- O que faz: lê o catálogo e simula o dono com sessão (papel `authenticated` + claims), outro
-- utilizador (UUID aleatório que não existe), o `service_role` e o caminho privilegiado (postgres,
-- como dentro de uma função SECURITY DEFINER do servidor).
-- Cada teste com escrita corre numa subtransação que termina SEMPRE desfeita (exceção VFX01):
-- nenhuma linha de teste fica na base.
-- O que NÃO faz: não cria utilizadores, não altera permissões, não apaga dados reais.
-- Precisa de: pelo menos 1 utilizador e 1 execução (usada só como referência do Revisor).
-- Resultado: primeira linha RESUMO; depois uma linha por teste (PASS / FAIL).

drop table if exists pg_temp.vf_eb;
create temp table vf_eb (
  ordem serial,
  criterio text not null,
  teste text not null,
  resultado text not null,
  detalhe text
);

-- Ajuda: cria a versão 1 de um entregável e leva-a até ao estado pedido pelo caminho privilegiado.
create or replace function pg_temp.vf_eb_avancar(p_id uuid, p_exec uuid, p_alvo text)
returns uuid
language plpgsql
as $$
begin
  if p_alvo = 'rascunho' then return p_id; end if;
  if p_alvo = 'falhou' then
    update public.entregaveis set estado = 'falhou' where id = p_id;
    return p_id;
  end if;
  update public.entregaveis set conteudo = '{"headlines": ["vf_eb"]}', estado = 'em_revisao' where id = p_id;
  if p_alvo = 'em_revisao' then return p_id; end if;
  if p_alvo = 'corrigir' then
    update public.entregaveis set parecer_revisor = '{"resultado": "reprovado"}', estado = 'corrigir' where id = p_id;
    return p_id;
  end if;
  update public.entregaveis
     set parecer_revisor = '{"resultado": "aprovado"}', validado_tecnica = true,
         revisor_execucao_id = p_exec, estado = 'aguarda_aprovacao'
   where id = p_id;
  return p_id;
end;
$$;

create or replace function pg_temp.vf_eb_novo(p_user uuid, p_exec uuid, p_alvo text)
returns uuid
language plpgsql
as $$
declare
  v_id uuid;
begin
  insert into public.entregaveis (user_id, tipo, conteudo) values (p_user, 'textos', '{}') returning id into v_id;
  return pg_temp.vf_eb_avancar(v_id, p_exec, p_alvo);
end;
$$;

-- Nova versão do grupo (correção ou nova tentativa), levada até ao estado pedido.
create or replace function pg_temp.vf_eb_versao(p_grupo uuid, p_motivo text, p_exec uuid, p_alvo text)
returns uuid
language plpgsql
as $$
declare
  v_id uuid;
  v_ult record;
begin
  select * into v_ult from public.entregaveis where grupo_id = p_grupo order by versao desc limit 1;
  insert into public.entregaveis (user_id, tipo, conteudo, grupo_id, versao, motivo_versao)
  values (v_ult.user_id, v_ult.tipo, '{}', p_grupo, v_ult.versao + 1, p_motivo)
  returning id into v_id;
  return pg_temp.vf_eb_avancar(v_id, p_exec, p_alvo);
end;
$$;

-- Decide como o utilizador p_user com sessão (papel authenticated + claims).
create or replace function pg_temp.vf_eb_decidir(p_user uuid, p_id uuid, p_decisao text, p_comentario text,
                                                 p_chave uuid, p_lembrar boolean default false)
returns jsonb
language plpgsql
as $$
declare
  v_j jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_j := public.decidir_entregavel(p_id, p_decisao, p_comentario, p_chave, p_lembrar);
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return v_j;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  raise;
end;
$$;

do $vf$
declare
  v_a uuid;
  v_x uuid := gen_random_uuid();
  v_exec uuid;
  v_id uuid;
  v_id2 uuid;
  v_g uuid;
  v_k uuid;
  v_n bigint;
  v_m bigint;
  v_res text;
  v_det text;
  v_j jsonb;
  v_j2 jsonb;
  v_prod text;
  v_of text;
  rec record;
begin
  select e.user_id into v_a from public.execucoes e group by e.user_id order by count(*) desc limit 1;
  if v_a is null then
    select u.id into v_a from auth.users u order by u.created_at limit 1;
  end if;
  select e.id into v_exec from public.execucoes e order by e.criado_em desc limit 1;

  -- =========================================================================
  -- EBT2: esquema
  -- =========================================================================
  select count(*) into v_n from information_schema.columns
   where table_schema = 'public' and table_name = 'entregaveis'
     and column_name in ('grupo_id', 'motivo_versao', 'mercado', 'idioma', 'moeda', 'chave_idempotencia', 'contexto_geracao');
  select count(*) into v_m from information_schema.columns
   where table_schema = 'public' and table_name = 'entregaveis'
     and column_name in ('grupo_id', 'motivo_versao', 'mercado', 'idioma', 'moeda', 'chave_idempotencia')
     and is_nullable = 'NO';
  insert into vf_eb values (default, 'EBT2', 'entregaveis: 7 colunas novas; 6 obrigatórias (contexto_geracao opcional)',
    case when v_n = 7 and v_m = 6 then 'PASS' else 'FAIL' end, 'colunas=' || v_n || ' not_null=' || v_m);

  select count(*) into v_n from pg_constraint
   where conrelid = 'public.entregaveis'::regclass and conname = 'entregaveis_estado_check'
     and pg_get_constraintdef(oid) like '%falhou%';
  insert into vf_eb values (default, 'EBT2', 'Estado falhou aceite pelo check',
    case when v_n = 1 then 'PASS' else 'FAIL' end, 'n=' || v_n);

  select count(*) into v_n from pg_constraint
   where conrelid = 'public.entregaveis'::regclass
     and conname in ('entregaveis_motivo_versao_check', 'entregaveis_mercado_check', 'entregaveis_idioma_check',
                     'entregaveis_moeda_check', 'entregaveis_contexto_geracao_check', 'entregaveis_versao_inicial_check',
                     'entregaveis_grupo_versao_key', 'entregaveis_user_chave_key');
  insert into vf_eb values (default, 'EBT2', '8 restrições novas (checks e unicidades)',
    case when v_n = 8 then 'PASS' else 'FAIL' end, 'n=' || v_n);

  select count(*) into v_n from pg_indexes
   where schemaname = 'public' and tablename = 'entregaveis' and indexname = 'entregaveis_uma_geracao_por_oferta'
     and indexdef like 'CREATE UNIQUE INDEX%' and indexdef like '%rascunho%' and indexdef like '%em_revisao%';
  insert into vf_eb values (default, 'EBT2', 'Índice único parcial: uma geração em curso por oferta',
    case when v_n = 1 then 'PASS' else 'FAIL' end, 'n=' || v_n);

  v_res := null; v_det := null;
  begin
    select count(*) into v_n from public.entregaveis where versao = 1 and grupo_id <> id;
    select count(*) into v_m from public.entregaveis;
    v_res := case when v_n = 0 then 'PASS' else 'FAIL' end;
    v_det := 'linhas=' || v_m || ' v1_com_grupo_diferente=' || v_n;
  exception when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT2', 'Linhas existentes: versão 1 com grupo_id = id', v_res, v_det);

  v_res := null; v_det := null;
  begin
    insert into public.entregaveis (user_id, tipo, conteudo) values (v_a, 'textos', '{}')
    returning to_jsonb(entregaveis) into v_j;
    v_res := case when v_j ->> 'grupo_id' = v_j ->> 'id' and v_j ->> 'motivo_versao' = 'inicial'
                   and v_j ->> 'mercado' = 'AO' and v_j ->> 'idioma' = 'pt-AO' and v_j ->> 'moeda' = 'AOA'
                   and v_j ->> 'chave_idempotencia' is not null and v_j ->> 'estado' = 'rascunho'
                  then 'PASS' else 'FAIL' end;
    v_det := 'grupo=id:' || (v_j ->> 'grupo_id' = v_j ->> 'id') || ' motivo=' || (v_j ->> 'motivo_versao')
             || ' ' || (v_j ->> 'mercado') || '/' || (v_j ->> 'idioma') || '/' || (v_j ->> 'moeda');
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT2', 'Nova versão 1: grupo_id = id, motivo inicial, AO/pt-AO/AOA, chave gerada', v_res, v_det);

  -- Duas gerações em curso na mesma oferta → 23505 (produto e oferta de teste, desfeitos)
  v_res := null; v_det := null;
  begin
    insert into public.produtos (user_id, nome, tipo, nicho, preco_venda, comissao_percent, promessa_principal, publico_alvo, avaliacao)
    values (v_a, 'vf_eb', 'infoproduto', 'vf_eb', 1000, 50, 'vf_eb', 'vf_eb', '{}')
    returning id into v_prod;
    insert into public.ofertas (user_id, produto_id, nome, angulo, headline, promessa, preco_oferta, whatsapp)
    values (v_a, v_prod, 'vf_eb', 'dor', 'vf_eb', 'vf_eb', 1000, '244900000000')
    returning id into v_of;
    insert into public.entregaveis (user_id, tipo, conteudo, produto_id, oferta_id) values (v_a, 'textos', '{}', v_prod, v_of);
    insert into public.entregaveis (user_id, tipo, conteudo, produto_id, oferta_id) values (v_a, 'textos', '{}', v_prod, v_of);
    v_res := 'FAIL'; v_det := 'a 2.ª geração foi aceite';
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when unique_violation then v_res := case when sqlerrm like '%entregaveis_uma_geracao_por_oferta%' then 'PASS' else 'FAIL' end;
                               v_det := sqlstate || ': ' || sqlerrm;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT2', 'Segunda geração em curso na mesma oferta → 23505', v_res, v_det);

  v_res := null; v_det := null;
  begin
    v_k := gen_random_uuid();
    insert into public.entregaveis (user_id, tipo, conteudo, chave_idempotencia) values (v_a, 'textos', '{}', v_k);
    insert into public.entregaveis (user_id, tipo, conteudo, chave_idempotencia) values (v_a, 'textos', '{}', v_k);
    v_res := 'FAIL'; v_det := 'chave repetida aceite';
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when unique_violation then v_res := case when sqlerrm like '%entregaveis_user_chave_key%' then 'PASS' else 'FAIL' end;
                               v_det := sqlstate || ': ' || sqlerrm;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT2', 'Mesma chave de idempotência do mesmo dono → 23505', v_res, v_det);

  v_res := null; v_det := null;
  begin
    insert into public.entregaveis (user_id, tipo, conteudo, mercado) values (v_a, 'textos', '{}', 'ao');
    v_res := 'FAIL'; v_det := 'mercado inválido aceite';
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when check_violation then v_res := 'PASS'; v_det := sqlstate || ': ' || sqlerrm;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT2', 'Mercado fora do formato (ao) → 23514', v_res, v_det);

  -- =========================================================================
  -- EBT3: transições (caminho privilegiado)
  -- =========================================================================
  -- Permitidas (3.2): cada uma numa subtransação.
  for rec in
    select * from (values
      ('rascunho', 'em_revisao'), ('rascunho', 'falhou'),
      ('em_revisao', 'aguarda_aprovacao'), ('em_revisao', 'corrigir'), ('em_revisao', 'falhou'),
      ('aguarda_aprovacao', 'aprovado'), ('aguarda_aprovacao', 'corrigir'), ('aguarda_aprovacao', 'rejeitado'),
      ('corrigir', 'rejeitado')
    ) as t(de, para)
  loop
    v_res := null; v_det := null;
    begin
      v_id := pg_temp.vf_eb_novo(v_a, v_exec, rec.de);
      if rec.de = 'rascunho' or rec.de = 'em_revisao' and rec.para <> 'falhou' then
        v_id := pg_temp.vf_eb_avancar(v_id, v_exec, rec.para);
      elsif rec.para = 'falhou' then
        update public.entregaveis set estado = 'falhou' where id = v_id;
      elsif rec.para = 'aprovado' then
        update public.entregaveis set estado = 'aprovado', validado_preferencia = true where id = v_id;
      elsif rec.para = 'corrigir' then
        update public.entregaveis set estado = 'corrigir', comentario = 'vf_eb' where id = v_id;
      else
        update public.entregaveis set estado = 'rejeitado', comentario = 'vf_eb' where id = v_id;
      end if;
      select estado into v_det from public.entregaveis where id = v_id;
      v_res := case when v_det = rec.para then 'PASS' else 'FAIL' end;
      v_det := 'estado=' || v_det;
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_eb values (default, 'EBT3', 'Permitida: ' || rec.de || ' → ' || rec.para, v_res, v_det);
  end loop;

  -- Proibidas → 55000
  for rec in
    select * from (values
      ('rascunho', 'aprovado'), ('rascunho', 'aguarda_aprovacao'), ('em_revisao', 'aprovado'),
      ('aguarda_aprovacao', 'em_revisao'), ('corrigir', 'aguarda_aprovacao'), ('falhou', 'rascunho'),
      ('aprovado', 'corrigir'), ('rejeitado', 'aguarda_aprovacao')
    ) as t(de, para)
  loop
    v_res := null; v_det := null;
    begin
      if rec.de in ('aprovado', 'rejeitado') then
        v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
        if rec.de = 'aprovado' then
          update public.entregaveis set estado = 'aprovado', validado_preferencia = true where id = v_id;
        else
          update public.entregaveis set estado = 'rejeitado', comentario = 'vf_eb' where id = v_id;
        end if;
      else
        v_id := pg_temp.vf_eb_novo(v_a, v_exec, rec.de);
      end if;
      if rec.para = 'aprovado' then
        update public.entregaveis set estado = 'aprovado', validado_preferencia = true where id = v_id;
      else
        update public.entregaveis set estado = rec.para where id = v_id;
      end if;
      v_res := 'FAIL'; v_det := 'transição aceite';
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when sqlstate '55000' then v_res := 'PASS'; v_det := sqlstate || ': ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_eb values (default, 'EBT3', 'Proibida: ' || rec.de || ' → ' || rec.para || ' → 55000', v_res, v_det);
  end loop;

  -- Casos com condição
  for rec in
    select * from (values
      ('em_revisao sem conteúdo'),
      ('aguarda_aprovacao sem parecer aprovado'),
      ('Revisor manda corrigir sem parecer reprovado'),
      ('conteúdo alterado depois de gravado'),
      ('identidade alterada (versão)'),
      ('estado final alterado (comentário de um aprovado)'),
      ('versão nasce fora de rascunho'),
      ('validado_preferencia fora de aprovado')
    ) as t(caso)
  loop
    v_res := null; v_det := null;
    begin
      if rec.caso = 'em_revisao sem conteúdo' then
        v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'rascunho');
        update public.entregaveis set estado = 'em_revisao' where id = v_id;
      elsif rec.caso = 'aguarda_aprovacao sem parecer aprovado' then
        v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'em_revisao');
        update public.entregaveis set estado = 'aguarda_aprovacao' where id = v_id;
      elsif rec.caso = 'Revisor manda corrigir sem parecer reprovado' then
        v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'em_revisao');
        update public.entregaveis set estado = 'corrigir' where id = v_id;
      elsif rec.caso = 'conteúdo alterado depois de gravado' then
        v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'em_revisao');
        update public.entregaveis set conteudo = '{"headlines": ["outro"]}' where id = v_id;
      elsif rec.caso = 'identidade alterada (versão)' then
        v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'rascunho');
        update public.entregaveis set versao = 2 where id = v_id;
      elsif rec.caso = 'estado final alterado (comentário de um aprovado)' then
        v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
        update public.entregaveis set estado = 'aprovado', validado_preferencia = true where id = v_id;
        update public.entregaveis set comentario = 'vf_eb' where id = v_id;
      elsif rec.caso = 'versão nasce fora de rascunho' then
        insert into public.entregaveis (user_id, tipo, conteudo, estado) values (v_a, 'textos', '{}', 'em_revisao');
      else
        v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
        update public.entregaveis set validado_preferencia = true where id = v_id;
      end if;
      v_res := 'FAIL'; v_det := 'aceite';
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when sqlstate '55000' then v_res := 'PASS'; v_det := sqlstate || ': ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_eb values (default, 'EBT3', 'Recusado (55000): ' || rec.caso, v_res, v_det);
  end loop;

  -- Versões: correção aceite; a versão antiga deixa de mudar de estado
  v_res := null; v_det := null;
  begin
    v_g := pg_temp.vf_eb_novo(v_a, v_exec, 'corrigir');
    v_id := pg_temp.vf_eb_versao(v_g, 'correcao', v_exec, 'aguarda_aprovacao');
    select versao into v_n from public.entregaveis where id = v_id;
    begin
      update public.entregaveis set estado = 'rejeitado', comentario = 'vf_eb' where id = v_g;
      v_res := 'FAIL'; v_det := 'versão antiga mudou de estado';
    exception when sqlstate '55000' then
      v_res := case when v_n = 2 then 'PASS' else 'FAIL' end;
      v_det := 'v2 criada (versao=' || v_n || '); v1: ' || sqlerrm;
    end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT3', 'Correção cria a versão 2; a versão 1 fica só de leitura (versao_nao_viva)', v_res, v_det);

  -- Limite de 3 correções
  v_res := null; v_det := null;
  begin
    v_g := pg_temp.vf_eb_novo(v_a, v_exec, 'corrigir');
    perform pg_temp.vf_eb_versao(v_g, 'correcao', v_exec, 'corrigir');
    perform pg_temp.vf_eb_versao(v_g, 'correcao', v_exec, 'corrigir');
    perform pg_temp.vf_eb_versao(v_g, 'correcao', v_exec, 'corrigir');
    begin
      perform pg_temp.vf_eb_versao(v_g, 'correcao', v_exec, 'rascunho');
      v_res := 'FAIL'; v_det := '4.ª correção aceite';
    exception when sqlstate '55000' then
      v_res := case when sqlerrm like 'limite_correcoes%' then 'PASS' else 'FAIL' end; v_det := sqlerrm;
    end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT3', '3 correções aceites; a 4.ª → limite_correcoes', v_res, v_det);

  -- Limite de 2 novas tentativas
  v_res := null; v_det := null;
  begin
    v_g := pg_temp.vf_eb_novo(v_a, v_exec, 'falhou');
    perform pg_temp.vf_eb_versao(v_g, 'nova_tentativa', v_exec, 'falhou');
    perform pg_temp.vf_eb_versao(v_g, 'nova_tentativa', v_exec, 'falhou');
    begin
      perform pg_temp.vf_eb_versao(v_g, 'nova_tentativa', v_exec, 'rascunho');
      v_res := 'FAIL'; v_det := '3.ª tentativa aceite';
    exception when sqlstate '55000' then
      v_res := case when sqlerrm like 'limite_tentativas%' then 'PASS' else 'FAIL' end; v_det := sqlerrm;
    end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT3', '2 novas tentativas aceites; a 3.ª → limite_tentativas', v_res, v_det);

  -- Nova versão fora das regras
  for rec in select * from (values ('correção a partir de aguarda_aprovacao'), ('salto de versão'), ('nova tentativa sem falha')) as t(caso)
  loop
    v_res := null; v_det := null;
    begin
      if rec.caso = 'correção a partir de aguarda_aprovacao' then
        v_g := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
        perform pg_temp.vf_eb_versao(v_g, 'correcao', v_exec, 'rascunho');
      elsif rec.caso = 'salto de versão' then
        v_g := pg_temp.vf_eb_novo(v_a, v_exec, 'corrigir');
        insert into public.entregaveis (user_id, tipo, conteudo, grupo_id, versao, motivo_versao)
        values (v_a, 'textos', '{}', v_g, 3, 'correcao');
      else
        v_g := pg_temp.vf_eb_novo(v_a, v_exec, 'corrigir');
        perform pg_temp.vf_eb_versao(v_g, 'nova_tentativa', v_exec, 'rascunho');
      end if;
      v_res := 'FAIL'; v_det := 'aceite';
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when sqlstate '55000' or sqlstate '22023' then v_res := 'PASS'; v_det := sqlstate || ': ' || sqlerrm;
      when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_eb values (default, 'EBT3', 'Nova versão recusada: ' || rec.caso, v_res, v_det);
  end loop;

  -- =========================================================================
  -- EBT4 (D1): privilégios
  -- =========================================================================
  with f as (
    select p.oid, n.nspname || '.' || p.proname as nome
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'privado')
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  )
  select count(*) filter (where has_function_privilege('authenticated', oid, 'EXECUTE') and nome like '%.decidir_entregavel'),
         count(*) filter (where has_function_privilege('authenticated', oid, 'EXECUTE') and nome not like '%.decidir_entregavel')
    into v_n, v_m from f;
  insert into vf_eb values (default, 'EBT4', 'authenticated: EXECUTE só nas 2 decidir_entregavel (privado e public)',
    case when v_n = 2 and v_m = 0 then 'PASS' else 'FAIL' end, 'decidir=' || v_n || ' outras=' || v_m);

  with f as (
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'privado')
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  )
  select count(*) filter (where has_function_privilege('anon', oid, 'EXECUTE')) into v_n from f;
  insert into vf_eb values (default, 'EBT4', 'anon: EXECUTE em 0 funções de public e privado',
    case when v_n = 0 then 'PASS' else 'FAIL' end, 'n=' || v_n);

  select count(*) filter (where has_function_privilege('service_role', p.oid, 'EXECUTE')
                            and p.proname in ('reservar_execucao', 'iniciar_execucao', 'concluir_execucao',
                                              'falhar_execucao', 'reconciliar_execucao')),
         count(*) filter (where has_function_privilege('service_role', p.oid, 'EXECUTE')
                            and p.proname = 'decidir_entregavel')
    into v_n, v_m
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'privado');
  insert into vf_eb values (default, 'EBT4', 'service_role: EXECUTE nas 10 financeiras; não em decidir_entregavel',
    case when v_n = 10 and v_m = 0 then 'PASS' else 'FAIL' end, 'financeiras=' || v_n || ' decidir=' || v_m);

  insert into vf_eb values (default, 'EBT4', 'Esquema privado: USAGE para authenticated, não para anon',
    case when has_schema_privilege('authenticated', 'privado', 'USAGE') and not has_schema_privilege('anon', 'privado', 'USAGE')
         then 'PASS' else 'FAIL' end,
    'authenticated=' || has_schema_privilege('authenticated', 'privado', 'USAGE') || ' anon=' || has_schema_privilege('anon', 'privado', 'USAGE'));

  select count(*) into v_n
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'privado' and p.proname in ('entregaveis_transicao', 'impedir_alteracao_decisao')
     and not p.prosecdef and p.proconfig @> array['search_path=""']
     and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
     and not has_function_privilege('anon', p.oid, 'EXECUTE')
     and not has_function_privilege('service_role', p.oid, 'EXECUTE');
  insert into vf_eb values (default, 'EBT4', 'Funções de trigger novas: INVOKER, search_path vazio, sem EXECUTE (2)',
    case when v_n = 2 then 'PASS' else 'FAIL' end, 'n=' || v_n);

  select count(*) filter (where n.nspname = 'privado' and p.prosecdef and p.proconfig @> array['search_path=""']),
         count(*) filter (where n.nspname = 'public' and not p.prosecdef and p.proconfig @> array['search_path=""'])
    into v_n, v_m
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where p.proname = 'decidir_entregavel';
  insert into vf_eb values (default, 'EBT4', 'decidir_entregavel: privado DEFINER + public INVOKER, search_path vazio',
    case when v_n = 1 and v_m = 1 then 'PASS' else 'FAIL' end, 'privado=' || v_n || ' public=' || v_m);

  select count(*) into v_n
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'privado')
     and p.proname in ('decidir_entregavel', 'entregaveis_transicao', 'impedir_alteracao_decisao')
     and p.prosrc ~* '\mexecute\M';
  insert into vf_eb values (default, 'EBT4', 'V5: 0 EXECUTE dinâmico nas funções novas',
    case when v_n = 0 then 'PASS' else 'FAIL' end, 'n=' || v_n);

  -- =========================================================================
  -- EBT5 (D2): outro utilizador
  -- =========================================================================
  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
    begin
      perform pg_temp.vf_eb_decidir(v_x, v_id, 'aprovar', null, gen_random_uuid());
      v_res := 'FAIL'; v_det := 'decisão aceite';
    exception when sqlstate 'P0002' then
      select count(*) into v_n from public.decisoes_entregaveis where entregavel_id = v_id;
      select estado into v_det from public.entregaveis where id = v_id;
      v_res := case when v_n = 0 and v_det = 'aguarda_aprovacao' then 'PASS' else 'FAIL' end;
      v_det := 'P0002 ' || sqlerrm || '; estado=' || v_det || ' decisoes=' || v_n;
    end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT5', 'D2: outro utilizador → entregavel_nao_encontrado, sem alteração nem decisão', v_res, v_det);

  -- =========================================================================
  -- EBT6 (D3, D4)
  -- =========================================================================
  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'corrigir');
    begin
      perform pg_temp.vf_eb_decidir(v_a, v_id, 'aprovar', null, gen_random_uuid());
      v_res := 'FAIL'; v_det := 'aprovado sem parecer aprovado';
    exception when sqlstate '55000' then
      select estado into v_det from public.entregaveis where id = v_id;
      v_res := case when v_det = 'corrigir' then 'PASS' else 'FAIL' end;
      v_det := sqlerrm || '; estado=' || v_det;
    end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT6', 'D3: aprovar sem parecer aprovado do Revisor → recusado', v_res, v_det);

  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
    begin
      set local role service_role;
      perform public.decidir_entregavel(v_id, 'aprovar', null, gen_random_uuid(), false);
      reset role;
      v_res := 'FAIL'; v_det := 'service_role executou';
    exception when insufficient_privilege then
      reset role;
      v_res := 'PASS'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT6', 'D4: chave secreta (service_role) → 42501', v_res, v_det);

  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
    perform set_config('request.jwt.claims', '', true);
    begin
      perform privado.decidir_entregavel(v_id, 'aprovar', null, gen_random_uuid(), false);
      v_res := 'FAIL'; v_det := 'decisão sem sessão aceite';
    exception when insufficient_privilege then
      v_res := case when sqlerrm = 'sem_sessao' then 'PASS' else 'FAIL' end; v_det := sqlstate || ': ' || sqlerrm;
    end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT6', 'D4: sem sessão (auth.uid() nulo) → sem_sessao 42501', v_res, v_det);

  -- =========================================================================
  -- EBT7 (D5) e EBT8: fluxo completo
  -- =========================================================================
  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
    v_j := pg_temp.vf_eb_decidir(v_a, v_id, 'aprovar', null, gen_random_uuid());
    select count(*) into v_n from public.decisoes_entregaveis
     where entregavel_id = v_id and user_id = v_a and id = (v_j ->> 'decisao_id')::uuid;
    v_res := case when v_n = 1 then 'PASS' else 'FAIL' end;
    v_det := 'decisoes com user_id = sub: ' || v_n;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT7', 'D5: auth.uid() dentro da DEFINER = sub das claims (decisão gravada com esse user_id)', v_res, v_det);

  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
    v_j := pg_temp.vf_eb_decidir(v_a, v_id, 'aprovar', null, gen_random_uuid());
    select to_jsonb(e) into v_j2 from public.entregaveis e where e.id = v_id;
    select count(*) into v_n from public.decisoes_entregaveis
     where entregavel_id = v_id and estado_anterior = 'aguarda_aprovacao' and estado_novo = 'aprovado';
    v_res := case when v_j2 ->> 'estado' = 'aprovado' and (v_j2 ->> 'validado_preferencia')::boolean
                   and (v_j2 ->> 'validado_tecnica')::boolean and not (v_j2 ->> 'validado_comercial')::boolean
                   and v_j2 -> 'parecer_revisor' ->> 'resultado' = 'aprovado' and v_n = 1
                   and v_j ->> 'repetida' = 'false'
                  then 'PASS' else 'FAIL' end;
    v_det := 'estado=' || (v_j2 ->> 'estado') || ' pref=' || (v_j2 ->> 'validado_preferencia')
             || ' tecnica=' || (v_j2 ->> 'validado_tecnica') || ' comercial=' || (v_j2 ->> 'validado_comercial')
             || ' decisoes=' || v_n;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT8', 'Aprovar: aprovado, validado_preferencia = true, técnica intacta, comercial false, 1 decisão', v_res, v_det);

  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
    begin
      perform pg_temp.vf_eb_decidir(v_a, v_id, 'corrigir', '   ', gen_random_uuid());
      v_res := 'FAIL'; v_det := 'corrigir sem comentário aceite';
    exception when sqlstate '22023' then
      v_res := case when sqlerrm = 'comentario_obrigatorio' then 'PASS' else 'FAIL' end; v_det := sqlerrm;
    end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT8', 'Corrigir sem comentário → comentario_obrigatorio', v_res, v_det);

  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
    v_j := pg_temp.vf_eb_decidir(v_a, v_id, 'corrigir', 'Sem a palavra cura', gen_random_uuid(), true);
    select to_jsonb(p) into v_j2 from public.preferencias p where p.id = (v_j ->> 'preferencia_id')::uuid;
    select estado || '|' || comentario into v_det from public.entregaveis where id = v_id;
    v_res := case when v_det = 'corrigir|Sem a palavra cura'
                   and v_j2 ->> 'origem' = 'correcao' and v_j2 ->> 'ambito' = 'copy'
                   and (v_j2 ->> 'validado_preferencia')::boolean and (v_j2 ->> 'ativa')::boolean
                   and not (v_j2 ->> 'validado_tecnica')::boolean
                   and v_j2 ->> 'texto' = 'Sem a palavra cura'
                  then 'PASS' else 'FAIL' end;
    v_det := 'entregavel=' || v_det || ' pref=' || coalesce((v_j2 ->> 'origem') || '/' || (v_j2 ->> 'ambito')
             || '/validada=' || (v_j2 ->> 'validado_preferencia'), 'nenhuma');
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT8', 'Corrigir com "Lembrar": corrigir + preferência correcao/copy validada', v_res, v_det);

  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'corrigir');
    v_j := pg_temp.vf_eb_decidir(v_a, v_id, 'rejeitar', 'Não serve', gen_random_uuid());
    select estado || '|' || comentario into v_det from public.entregaveis where id = v_id;
    v_res := case when v_det = 'rejeitado|Não serve' and v_j ->> 'estado_anterior' = 'corrigir' then 'PASS' else 'FAIL' end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT8', 'Rejeitar a partir de corrigir, com motivo', v_res, v_det);

  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
    v_k := gen_random_uuid();
    v_j := pg_temp.vf_eb_decidir(v_a, v_id, 'aprovar', null, v_k);
    v_j2 := pg_temp.vf_eb_decidir(v_a, v_id, 'aprovar', null, v_k);
    select count(*) into v_n from public.decisoes_entregaveis where entregavel_id = v_id;
    v_res := case when v_n = 1 and v_j2 ->> 'repetida' = 'true' and v_j2 ->> 'decisao_id' = v_j ->> 'decisao_id'
                  then 'PASS' else 'FAIL' end;
    v_det := 'decisoes=' || v_n || ' repetida=' || (v_j2 ->> 'repetida');
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT8', 'Mesma chave duas vezes → mesma resposta, 1 decisão', v_res, v_det);

  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
    v_k := gen_random_uuid();
    perform pg_temp.vf_eb_decidir(v_a, v_id, 'corrigir', 'vf_eb', v_k);
    begin
      perform pg_temp.vf_eb_decidir(v_a, v_id, 'rejeitar', 'vf_eb', v_k);
      v_res := 'FAIL'; v_det := 'chave reutilizada aceite';
    exception when sqlstate '22023' then
      v_res := case when sqlerrm = 'chave_idempotencia_reutilizada' then 'PASS' else 'FAIL' end; v_det := sqlerrm;
    end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT8', 'Mesma chave com outra decisão → chave_idempotencia_reutilizada', v_res, v_det);

  v_res := null; v_det := null;
  begin
    v_g := pg_temp.vf_eb_novo(v_a, v_exec, 'corrigir');
    perform pg_temp.vf_eb_versao(v_g, 'correcao', v_exec, 'aguarda_aprovacao');
    begin
      perform pg_temp.vf_eb_decidir(v_a, v_g, 'rejeitar', 'vf_eb', gen_random_uuid());
      v_res := 'FAIL'; v_det := 'decisão numa versão antiga aceite';
    exception when sqlstate '55000' then
      v_res := case when sqlerrm like 'versao_nao_viva%' then 'PASS' else 'FAIL' end; v_det := sqlerrm;
    end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT8', 'Decisão numa versão antiga → versao_nao_viva', v_res, v_det);

  v_res := null; v_det := null;
  begin
    v_g := pg_temp.vf_eb_novo(v_a, v_exec, 'corrigir');
    perform pg_temp.vf_eb_versao(v_g, 'correcao', v_exec, 'corrigir');
    perform pg_temp.vf_eb_versao(v_g, 'correcao', v_exec, 'corrigir');
    v_id := pg_temp.vf_eb_versao(v_g, 'correcao', v_exec, 'aguarda_aprovacao');
    begin
      perform pg_temp.vf_eb_decidir(v_a, v_id, 'corrigir', 'vf_eb', gen_random_uuid());
      v_res := 'FAIL'; v_det := 'corrigir aceite com 3 correções usadas';
    exception when sqlstate '55000' then
      v_j := pg_temp.vf_eb_decidir(v_a, v_id, 'aprovar', null, gen_random_uuid());
      v_res := case when sqlerrm like 'limite_correcoes%' and v_j ->> 'estado_novo' = 'aprovado' then 'PASS' else 'FAIL' end;
      v_det := sqlerrm || '; aprovar → ' || (v_j ->> 'estado_novo');
    end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT8', 'Com 3 correções usadas: corrigir recusado, aprovar aceite', v_res, v_det);

  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
    begin
      perform pg_temp.vf_eb_decidir(v_a, v_id, 'aprovar', null, gen_random_uuid(), true);
      v_res := 'FAIL'; v_det := 'lembrar ao aprovar aceite';
    exception when sqlstate '22023' then
      v_res := case when sqlerrm like 'lembrar_invalido%' then 'PASS' else 'FAIL' end; v_det := sqlerrm;
    end;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT8', '"Lembrar" ao aprovar → lembrar_invalido', v_res, v_det);

  -- =========================================================================
  -- EBT9: decisoes_entregaveis
  -- =========================================================================
  select count(*) into v_n from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'decisoes_entregaveis' and c.relrowsecurity;
  insert into vf_eb values (default, 'EBT9', 'RLS ativo em decisoes_entregaveis',
    case when v_n = 1 then 'PASS' else 'FAIL' end, 'n=' || v_n);

  v_res := null; v_det := null;
  begin
    v_res := case when has_table_privilege('authenticated', 'public.decisoes_entregaveis', 'SELECT')
                   and not has_table_privilege('authenticated', 'public.decisoes_entregaveis', 'INSERT')
                   and not has_table_privilege('authenticated', 'public.decisoes_entregaveis', 'UPDATE')
                   and not has_table_privilege('authenticated', 'public.decisoes_entregaveis', 'DELETE')
                   and not has_table_privilege('anon', 'public.decisoes_entregaveis', 'SELECT,INSERT,UPDATE,DELETE')
                   and not has_table_privilege('service_role', 'public.decisoes_entregaveis', 'SELECT,INSERT,UPDATE,DELETE')
                  then 'PASS' else 'FAIL' end;
    v_det := 'auth S=' || has_table_privilege('authenticated', 'public.decisoes_entregaveis', 'SELECT')
             || ' IUD=' || has_table_privilege('authenticated', 'public.decisoes_entregaveis', 'INSERT,UPDATE,DELETE')
             || ' anon=' || has_table_privilege('anon', 'public.decisoes_entregaveis', 'SELECT,INSERT,UPDATE,DELETE')
             || ' service_role=' || has_table_privilege('service_role', 'public.decisoes_entregaveis', 'SELECT,INSERT,UPDATE,DELETE');
  exception when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT9', 'Privilégios: authenticated só SELECT; anon e service_role nada', v_res, v_det);

  select count(*) into v_n from pg_policies where schemaname = 'public' and tablename = 'decisoes_entregaveis' and cmd = 'SELECT';
  select count(*) into v_m from pg_policies where schemaname = 'public'
     and tablename in ('produtos', 'ofertas', 'execucoes', 'entregaveis', 'preferencias', 'marcas', 'decisoes_entregaveis');
  insert into vf_eb values (default, 'EBT9', 'Políticas: decisoes 1 (SELECT); 19 nas 6 tabelas + decisoes',
    case when v_n = 1 and v_m = 19 then 'PASS' else 'FAIL' end, 'decisoes=' || v_n || ' total=' || v_m);

  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
    perform pg_temp.vf_eb_decidir(v_a, v_id, 'aprovar', null, gen_random_uuid());
    perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into v_n from public.decisoes_entregaveis where entregavel_id = v_id;
    reset role;
    perform set_config('request.jwt.claims', json_build_object('sub', v_x, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into v_m from public.decisoes_entregaveis where entregavel_id = v_id;
    reset role;
    perform set_config('request.jwt.claims', '', true);
    v_res := case when v_n = 1 and v_m = 0 then 'PASS' else 'FAIL' end;
    v_det := 'dono=' || v_n || ' outro=' || v_m;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then reset role; v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT9', 'O dono lê a sua decisão; outro utilizador vê 0', v_res, v_det);

  for rec in select * from (values ('insert'), ('update'), ('delete')) as t(caso)
  loop
    v_res := null; v_det := null;
    begin
      v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
      v_j := pg_temp.vf_eb_decidir(v_a, v_id, 'aprovar', null, gen_random_uuid());
      perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
      set local role authenticated;
      if rec.caso = 'insert' then
        insert into public.decisoes_entregaveis (user_id, entregavel_id, grupo_id, versao, decisao, estado_anterior, estado_novo, chave_idempotencia)
        values (v_a, v_id, v_id, 1, 'aprovar', 'aguarda_aprovacao', 'aprovado', gen_random_uuid());
      elsif rec.caso = 'update' then
        update public.decisoes_entregaveis set comentario = 'vf_eb' where id = (v_j ->> 'decisao_id')::uuid;
      else
        delete from public.decisoes_entregaveis where id = (v_j ->> 'decisao_id')::uuid;
      end if;
      reset role;
      v_res := 'FAIL'; v_det := 'escrita aceite';
      raise exception using errcode = 'VFX01';
    exception
      when sqlstate 'VFX01' then null;
      when insufficient_privilege then reset role; v_res := 'PASS'; v_det := sqlstate || ': ' || sqlerrm;
      when others then reset role; v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
    end;
    insert into vf_eb values (default, 'EBT9', 'Dono com sessão: ' || upper(rec.caso) || ' em decisoes_entregaveis → 42501', v_res, v_det);
  end loop;

  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
    v_j := pg_temp.vf_eb_decidir(v_a, v_id, 'aprovar', null, gen_random_uuid());
    update public.decisoes_entregaveis set comentario = 'vf_eb' where id = (v_j ->> 'decisao_id')::uuid;
    v_res := 'FAIL'; v_det := 'decisão alterada';
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when sqlstate '55000' then v_res := case when sqlerrm = 'decisao_imutavel' then 'PASS' else 'FAIL' end; v_det := sqlerrm;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT9', 'Caminho privilegiado: UPDATE de uma decisão → decisao_imutavel', v_res, v_det);

  -- =========================================================================
  -- EBT10: regressão (E-a e D)
  -- =========================================================================
  v_res := null; v_det := null;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
    set local role authenticated;
    insert into public.entregaveis (user_id, tipo, conteudo) values (v_a, 'textos', '{}');
    reset role;
    v_res := 'FAIL'; v_det := 'INSERT do dono em entregaveis aceite';
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when insufficient_privilege then reset role; v_res := 'PASS'; v_det := sqlstate || ': ' || sqlerrm;
    when others then reset role; v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT10', 'E-a: entregaveis continua só de leitura para o dono (42501)', v_res, v_det);

  v_res := null; v_det := null;
  begin
    v_id := pg_temp.vf_eb_novo(v_a, v_exec, 'aguarda_aprovacao');
    update public.entregaveis set validado_comercial = true where id = v_id;
    v_res := 'FAIL'; v_det := 'validado_comercial aceite';
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when insufficient_privilege then v_res := 'PASS'; v_det := sqlstate || ': ' || sqlerrm;
    when others then v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT10', 'E-a: validado_comercial recusado mesmo no caminho privilegiado', v_res, v_det);

  v_res := null; v_det := null;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
    set local role authenticated;
    insert into public.preferencias (user_id, texto, validado_tecnica, origem) values (v_a, 'vf_eb', true, 'sistema')
    returning to_jsonb(preferencias) into v_j;
    reset role;
    v_res := case when not (v_j ->> 'validado_tecnica')::boolean and v_j ->> 'origem' = 'utilizador' then 'PASS' else 'FAIL' end;
    v_det := 'tecnica=' || (v_j ->> 'validado_tecnica') || ' origem=' || (v_j ->> 'origem');
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then reset role; v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT10', 'E-a: preferência do dono com campos do sistema → forçados aos valores por omissão', v_res, v_det);

  insert into vf_eb values (default, 'EBT10', 'D: execucoes só SELECT para authenticated',
    case when has_table_privilege('authenticated', 'public.execucoes', 'SELECT')
          and not has_table_privilege('authenticated', 'public.execucoes', 'INSERT,UPDATE,DELETE')
         then 'PASS' else 'FAIL' end,
    'S=' || has_table_privilege('authenticated', 'public.execucoes', 'SELECT')
    || ' IUD=' || has_table_privilege('authenticated', 'public.execucoes', 'INSERT,UPDATE,DELETE'));

  v_res := null; v_det := null;
  begin
    v_k := gen_random_uuid();
    set local role service_role;
    v_j := public.reservar_execucao(v_a, 'teste_ligacao', 'teste_ligacao', 'claude-opus-5-5', 0.01, v_k);
    v_id := (v_j ->> 'id')::uuid;
    perform public.iniciar_execucao(v_id, v_a);
    v_j := public.concluir_execucao(v_id, v_a, 'claude-opus-5-5', 30, 9, 0.0003, null);
    reset role;
    select estado into v_det from public.execucoes where id = v_id;
    v_res := case when v_det = 'concluida' then 'PASS' else 'FAIL' end;
    v_det := 'estado=' || v_det;
    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then reset role; v_res := 'FAIL'; v_det := sqlstate || ': ' || sqlerrm;
  end;
  insert into vf_eb values (default, 'EBT10', 'Fluxo financeiro (service_role): reservar → iniciar → concluir', v_res, v_det);
end;
$vf$;

select 'RESUMO' as criterio,
       'PASS=' || count(*) filter (where resultado = 'PASS') || ' FAIL=' || count(*) filter (where resultado = 'FAIL') as teste,
       case when count(*) filter (where resultado = 'FAIL') = 0 then 'PASS' else 'FAIL' end as resultado,
       null as detalhe
  from vf_eb
union all
select criterio, teste, resultado, detalhe from (select * from vf_eb order by ordem) t;
