-- VendaFlow AI · MVP-1B, etapa 1B5 (critério 1B5.3, T8) · Isolamento entre utilizadores
--
-- Onde correr: réplica local ou SQL Editor do projeto de TESTES (vendaflow-testes), depois das
-- migrações da E-b (20261220120000) e da 1B1 (20261221120000).
-- Em PRODUÇÃO não se corre (tem escritas, ainda que desfeitas).
--
-- O que faz: o dono A (um utilizador existente) gera uma versão pelo caminho do servidor, decide
-- "corrigir" com "lembrar" (cria uma decisão e uma preferência) e fica com 2 execuções ligadas.
-- Depois, um utilizador B (só um id aleatório nas claims da sessão: NÃO é criado nenhum utilizador)
-- e o anónimo tentam ler, alterar e decidir sobre esses dados. O dono A serve de controlo positivo.
-- Tudo corre numa subtransação que termina SEMPRE desfeita (exceção VFX01): nenhuma linha fica.
-- O que NÃO faz: não cria utilizadores, não altera permissões, não apaga dados reais.
-- Resultado: primeira linha RESUMO (esperado PASS=25 FAIL=0); depois uma linha por teste.

drop table if exists pg_temp.vf_t8;
create temp table vf_t8 (ordem serial, teste text not null, resultado text not null, detalhe text);

-- Executa uma consulta com o papel e as claims de uma sessão; devolve o número de linhas
-- (count) ou 'ERRO <sqlstate>'. p_sub null = anónimo.
create or replace function pg_temp.vf_t8_como(p_sub uuid, p_sql text)
returns text
language plpgsql
as $$
declare
  v_n bigint;
begin
  if p_sub is null then
    perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
    set local role anon;
  else
    perform set_config('request.jwt.claims', json_build_object('sub', p_sub, 'role', 'authenticated')::text, true);
    set local role authenticated;
  end if;
  execute p_sql into v_n;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return coalesce(v_n, 0)::text;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return 'ERRO ' || sqlstate;
end;
$$;

-- Como o servidor (chave secreta → service_role).
create or replace function pg_temp.vf_t8_srv(p_sql text)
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

do $vf$
declare
  v_a uuid;
  v_b uuid := gen_random_uuid();
  v_prod text;
  v_of text;
  v_id uuid;
  v_e1 uuid;
  v_e2 uuid;
  v_pref uuid;
  v_j jsonb;
  v_r text;
  v_estado text;
  -- Resultados guardados em variáveis: sobrevivem ao desfazer da subtransação.
  t text[] := '{}';
  r text[] := '{}';
  d text[] := '{}';
  q record;
  i integer;
  c_conteudo constant jsonb := '{"versaoEsquema": 1,
     "headlines": ["Título um", "Título dois", "Título três"],
     "anuncioCurto": "Anúncio curto.", "anuncioLongo": "Anúncio longo.",
     "mensagemWhatsapp": "Olá, quero saber mais.",
     "objecoes": [{"objecao": "É caro", "resposta": "Paga na entrega."},
                  {"objecao": "Funciona?", "resposta": "Veja os detalhes."},
                  {"objecao": "Demora?", "resposta": "Entrega em Luanda."}]}'::jsonb;
  c_parecer constant jsonb := '{"versaoEsquema": 1, "resultado": "aprovado", "revistoEm": "2026-12-21T10:00:00Z",
     "regras": {"termosRisco": [], "palavrasProibidasMarca": [], "precosDivergentes": []},
     "ia": {"resultado": "aprovado", "motivos": []}}'::jsonb;
begin
  select e.user_id into v_a from public.execucoes e group by e.user_id order by count(*) desc limit 1;
  if v_a is null then select u.id into v_a from auth.users u order by u.id limit 1; end if;
  if v_a is null then
    insert into vf_t8 values (default, 'Precisa de pelo menos 1 utilizador', 'FAIL', 'auth.users vazio');
    return;
  end if;

  begin
    -- ---------------------------------------------------------------------
    -- Preparação (dono A, pelo caminho do servidor)
    -- ---------------------------------------------------------------------
    insert into public.produtos (user_id, nome, tipo, nicho, preco_venda, custo_produto, custo_entrega,
                                 taxa_entrega_efetiva, promessa_principal, publico_alvo, avaliacao)
    values (v_a, 'vf_t8 produto', 'fisico', 'vf_t8', 20000, 5000, 2000, 70, 'vf_t8 promessa', 'vf_t8 público', '{}')
    returning id into v_prod;
    insert into public.ofertas (user_id, produto_id, nome, angulo, headline, promessa, preco_oferta, whatsapp)
    values (v_a, v_prod, 'vf_t8 oferta', 'dor', 'vf_t8 headline', 'vf_t8 promessa', 20000, '244912345678')
    returning id into v_of;

    v_j := pg_temp.vf_t8_srv(format('select public.criar_versao_entregavel(%L, %L, %L, ''inicial'', null, ''{"teste": "vf_t8"}'')',
                                    v_a, v_of, gen_random_uuid()));
    v_id := (v_j ->> 'id')::uuid;
    foreach v_r in array array['copywriter', 'revisor'] loop
      v_j := pg_temp.vf_t8_srv(format('select public.reservar_execucao(%L, %L, ''textos'', ''claude-opus-5-5'', 0.20, %L)',
                                      v_a, v_r, gen_random_uuid()));
      if v_r = 'copywriter' then v_e1 := (v_j ->> 'id')::uuid; else v_e2 := (v_j ->> 'id')::uuid; end if;
      perform pg_temp.vf_t8_srv(format('select to_jsonb(public.ligar_execucao_entregavel(%L, %L, %L))', v_a, (v_j ->> 'id'), v_id));
      perform pg_temp.vf_t8_srv(format('select to_jsonb(public.iniciar_execucao(%L, %L))', (v_j ->> 'id'), v_a));
      perform pg_temp.vf_t8_srv(format('select to_jsonb(public.concluir_execucao(%L, %L, ''claude-opus-5-5'', 100, 50, 0.0014, null))', (v_j ->> 'id'), v_a));
      if v_r = 'copywriter' then
        perform pg_temp.vf_t8_srv(format('select to_jsonb(public.gravar_conteudo_entregavel(%L, %L, %L, %L))', v_a, v_id, c_conteudo, v_e1));
      else
        perform pg_temp.vf_t8_srv(format('select to_jsonb(public.gravar_parecer_entregavel(%L, %L, %L, %L))', v_a, v_id, c_parecer, v_e2));
      end if;
    end loop;

    -- O dono pede uma correção com "lembrar" (cria decisão e preferência).
    perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
    set local role authenticated;
    v_j := public.decidir_entregavel(v_id, 'corrigir', 'vf_t8 mais curto', gen_random_uuid(), true);
    reset role;
    perform set_config('request.jwt.claims', '', true);
    v_pref := (v_j ->> 'preferencia_id')::uuid;

    -- ---------------------------------------------------------------------
    -- Leituras: A vê (controlo); B e anónimo não veem
    -- ---------------------------------------------------------------------
    for q in
      select * from (values
        ('a versão', format('select count(*) from public.entregaveis where id = %L', v_id), '1'),
        ('a decisão', format('select count(*) from public.decisoes_entregaveis where entregavel_id = %L', v_id), '1'),
        ('as execuções ligadas', format('select count(*) from public.execucoes where entregavel_id = %L', v_id), '2'),
        ('a preferência do "lembrar"', format('select count(*) from public.preferencias where id = %L', v_pref), '1'),
        ('a oferta', format('select count(*) from public.ofertas where id = %L', v_of), '1')
      ) as x(nome, sql, esperado_a)
    loop
      v_r := pg_temp.vf_t8_como(v_a, q.sql);
      t := t || ('Dono A lê ' || q.nome || ' (controlo)'); r := r || case when v_r = q.esperado_a then 'PASS' else 'FAIL' end; d := d || ('linhas=' || v_r);
      v_r := pg_temp.vf_t8_como(v_b, q.sql);
      t := t || ('Utilizador B não lê ' || q.nome); r := r || case when v_r = '0' then 'PASS' else 'FAIL' end; d := d || ('linhas=' || v_r);
      v_r := pg_temp.vf_t8_como(null, q.sql);
      t := t || ('Anónimo não lê ' || q.nome); r := r || case when v_r in ('0', 'ERRO 42501') then 'PASS' else 'FAIL' end; d := d || v_r;
    end loop;

    -- ---------------------------------------------------------------------
    -- Escritas diretas de B: recusadas (42501) ou sem efeito (0 linhas)
    -- ---------------------------------------------------------------------
    for q in
      select * from (values
        ('altera a versão', format('with x as (update public.entregaveis set comentario = ''vf_t8 B'' where id = %L returning 1) select count(*) from x', v_id)),
        ('apaga a versão', format('with x as (delete from public.entregaveis where id = %L returning 1) select count(*) from x', v_id)),
        ('apaga a decisão', format('with x as (delete from public.decisoes_entregaveis where entregavel_id = %L returning 1) select count(*) from x', v_id)),
        ('altera a preferência', format('with x as (update public.preferencias set texto = ''vf_t8 B'' where id = %L returning 1) select count(*) from x', v_pref)),
        ('altera a execução', format('with x as (update public.execucoes set custo_estimado_usd = 0 where id = %L returning 1) select count(*) from x', v_e1))
      ) as x(nome, sql)
    loop
      v_r := pg_temp.vf_t8_como(v_b, q.sql);
      t := t || ('Utilizador B não ' || q.nome); r := r || case when v_r in ('0', 'ERRO 42501') then 'PASS' else 'FAIL' end; d := d || v_r;
    end loop;

    -- ---------------------------------------------------------------------
    -- Funções: B e anónimo não decidem nem criam versões no lugar de A
    -- ---------------------------------------------------------------------
    v_r := pg_temp.vf_t8_como(v_b, format('select count(*) from public.decidir_entregavel(%L, ''rejeitar'', ''vf_t8 B'', %L, false)', v_id, gen_random_uuid()));
    select estado into v_estado from public.entregaveis where id = v_id;
    t := t || 'Utilizador B não decide sobre a versão de A (estado intacto)'::text;
    r := r || case when v_r like 'ERRO %' and v_estado = 'corrigir' then 'PASS' else 'FAIL' end; d := d || (v_r || ' estado=' || v_estado);

    v_r := pg_temp.vf_t8_como(null, format('select count(*) from public.decidir_entregavel(%L, ''aprovar'', null, %L, false)', v_id, gen_random_uuid()));
    t := t || 'Anónimo não executa decidir_entregavel'::text; r := r || case when v_r = 'ERRO 42501' then 'PASS' else 'FAIL' end; d := d || v_r;

    v_r := pg_temp.vf_t8_como(v_b, format('select count(*) from public.criar_versao_entregavel(%L, %L, %L, ''inicial'', null, ''{}'')', v_a, v_of, gen_random_uuid()));
    t := t || 'Utilizador B não executa criar_versao_entregavel (nem com o id de A)'::text; r := r || case when v_r = 'ERRO 42501' then 'PASS' else 'FAIL' end; d := d || v_r;

    v_r := pg_temp.vf_t8_como(v_b, format('select count(*) from public.marcar_falha_entregavel(%L, %L, ''vf_t8 B'')', v_a, v_id));
    t := t || 'Utilizador B não executa marcar_falha_entregavel (Interromper)'::text; r := r || case when v_r = 'ERRO 42501' then 'PASS' else 'FAIL' end; d := d || v_r;

    raise exception using errcode = 'VFX01';
  exception
    when sqlstate 'VFX01' then null;
    when others then
      reset role;
      perform set_config('request.jwt.claims', '', true);
      t := t || 'Preparação e testes'::text; r := r || 'FAIL'::text; d := d || (sqlstate || ': ' || sqlerrm);
  end;

  for i in 1 .. coalesce(array_length(t, 1), 0) loop
    insert into vf_t8 values (default, t[i], r[i], d[i]);
  end loop;

  -- Prova de que nada ficou na base.
  insert into vf_t8 values (default, 'Nenhuma linha de teste ficou na base',
    case when (select count(*) from public.produtos where nicho = 'vf_t8') = 0
          and (select count(*) from public.entregaveis where id = v_id) = 0 then 'PASS' else 'FAIL' end,
    'produtos_vf_t8=' || (select count(*) from public.produtos where nicho = 'vf_t8'));
end;
$vf$;

select 'RESUMO' as teste,
       'PASS=' || count(*) filter (where resultado = 'PASS') || ' FAIL=' || count(*) filter (where resultado = 'FAIL') as resultado,
       case when count(*) filter (where resultado = 'FAIL') = 0 and count(*) > 0 then 'PASS' else 'FAIL' end as detalhe
  from vf_t8
union all
select teste, resultado, detalhe from (select * from vf_t8 order by ordem) x;
