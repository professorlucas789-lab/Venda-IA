-- VendaFlow AI · MVP-1C-D38 · Testes do contador de revisão material
--
-- Correr depois de contador.sql, na mesma base descartável. O primeiro erro interrompe tudo:
-- só há sucesso se aparecer "TODOS OS TESTES PASSARAM" e o psql terminar com código 0.

\set ON_ERROR_STOP on
\set QUIET on
\pset format unaligned
\pset tuples_only on
set client_min_messages = notice;

do $$
begin
  if current_database() <> 'vendaflow_prototipo' or inet_server_addr() is not null then
    raise exception 'recusado: só na base local vendaflow_prototipo';
  end if;
end;
$$;

drop schema if exists prototipo_testes cascade;
create schema prototipo_testes;
create extension if not exists dblink with schema public;
truncate prototipo.ofertas;

create function prototipo_testes.revisao(p_id text) returns bigint language sql as
$$ select revisao_material from prototipo.ofertas where id = p_id $$;

create function prototipo_testes.igual(p_teste text, p_obtido anyelement, p_esperado anyelement) returns void
language plpgsql as $$
begin
  if p_obtido is distinct from p_esperado then
    raise exception 'FALHOU %: obtido %, esperado %', p_teste, p_obtido, p_esperado;
  end if;
  raise notice 'PASS %', p_teste;
end;
$$;

-- Executa a instrução e exige o código de erro indicado.
create function prototipo_testes.recusa(p_teste text, p_sql text, p_codigo text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlstate = p_codigo then
      raise notice 'PASS % (recusado: %)', p_teste, sqlstate;
      return;
    end if;
    raise exception 'FALHOU %: erro % (%), esperado %', p_teste, sqlstate, sqlerrm, p_codigo;
  end;
  raise exception 'FALHOU %: a operação foi aceite', p_teste;
end;
$$;

create function prototipo_testes.criar(p_id text) returns void language sql as $$
  insert into prototipo.ofertas (id, user_id, produto_id, nome, angulo, headline, promessa, preco_oferta, whatsapp, objecoes)
  values (p_id, '00000000-0000-0000-0000-000000000001', 'produto-1', 'Oferta fictícia', 'dor', 'Título', 'Promessa A',
          10000, '244900000000', '[{"objecao": "Preço", "resposta": "Kit"}]');
$$;

grant usage on schema prototipo_testes to prototipo_app;

-- Daqui em diante, tudo corre com o papel da aplicação, salvo indicação em contrário.
-- `session authorization` e não `set role`: assim a própria sessão fica sem privilégios de administrador.
set session authorization prototipo_app;

-- ---------------------------------------------------------------------------
-- T01 a T10
-- ---------------------------------------------------------------------------
select prototipo_testes.criar('o1');
select prototipo_testes.igual('T01 criar oferta: contador começa em 1', prototipo_testes.revisao('o1'), 1::bigint);

update prototipo.ofertas set preco_oferta = 12000 where id = 'o1';
select prototipo_testes.igual('T02 alterar preço: +1', prototipo_testes.revisao('o1'), 2::bigint);

update prototipo.ofertas set preco_oferta = 12000.00, promessa = promessa, nome = nome, bonus = bonus,
  objecoes = '[{"resposta": "Kit", "objecao": "Preço"}]' where id = 'o1';
select prototipo_testes.igual('T03 guardar sem mudanças: igual', prototipo_testes.revisao('o1'), 2::bigint);

update prototipo.ofertas set whatsapp = '244900000001', atualizado_em = now() + interval '1 day' where id = 'o1';
select prototipo_testes.igual('T04 campo não material: igual', prototipo_testes.revisao('o1'), 2::bigint);
select prototipo_testes.igual('T04 a alteração operacional ficou gravada',
  (select whatsapp from prototipo.ofertas where id = 'o1'), '244900000001'::text);

update prototipo.ofertas set promessa = 'Promessa B' where id = 'o1';
select prototipo_testes.igual('T05 alterar promessa: +1', prototipo_testes.revisao('o1'), 3::bigint);

select prototipo_testes.criar('o2');
update prototipo.ofertas set promessa = 'Promessa B' where id = 'o2';
update prototipo.ofertas set promessa = 'Promessa A' where id = 'o2';
select prototipo_testes.igual('T06 A → B → A: +2', prototipo_testes.revisao('o2'), 3::bigint);
select prototipo_testes.igual('T06 o conteúdo voltou mesmo a A',
  (select promessa from prototipo.ofertas where id = 'o2'), 'Promessa A'::text);

select prototipo_testes.recusa('T07 reduzir o contador',
  $$update prototipo.ofertas set revisao_material = 1 where id = 'o2'$$, '42501');
select prototipo_testes.recusa('T08 aumentar o contador',
  $$update prototipo.ofertas set revisao_material = revisao_material + 1 where id = 'o2'$$, '42501');
select prototipo_testes.recusa('T08 aumentar junto com uma alteração material',
  $$update prototipo.ofertas set preco_oferta = 1, revisao_material = 99 where id = 'o2'$$, '42501');
select prototipo_testes.igual('T07/T08 contador intacto', prototipo_testes.revisao('o2'), 3::bigint);

update prototipo.ofertas set preco_oferta = 13000 where id = 'o2';
update prototipo.ofertas set quantidade = 2 where id = 'o2';
select prototipo_testes.igual('T09 duas alterações seguidas: +2', prototipo_testes.revisao('o2'), 5::bigint);

begin;
update prototipo.ofertas set preco_oferta = 14000 where id = 'o2';
select prototipo_testes.igual('T10 dentro da transação: +1', prototipo_testes.revisao('o2'), 6::bigint);
rollback;
select prototipo_testes.igual('T10 depois do rollback: igual', prototipo_testes.revisao('o2'), 5::bigint);
select prototipo_testes.recusa('T10 gravação inválida',
  $$update prototipo.ofertas set preco_oferta = -1 where id = 'o2'$$, '23514');
select prototipo_testes.igual('T10 depois da falha: igual', prototipo_testes.revisao('o2'), 5::bigint);

-- ---------------------------------------------------------------------------
-- E: ensaios adicionais
-- ---------------------------------------------------------------------------
select prototipo_testes.criar('o3');
do $$
declare
  v_alteracao text;
  v_antes bigint;
begin
  foreach v_alteracao in array array[
    $q$produto_id = 'produto-2'$q$, $q$nome = 'Outro nome'$q$, $q$angulo = 'desejo'$q$, $q$headline = 'Outro título'$q$,
    $q$promessa = 'Outra'$q$, $q$bonus = 'Bónus'$q$, $q$garantia = '7 dias'$q$, $q$preco_oferta = 9000$q$,
    $q$quantidade = 3$q$, $q$pagamento_na_entrega = false$q$, $q$objecoes = '[]'$q$, $q$mensagem_whatsapp = 'Olá'$q$,
    $q$bonus = null$q$] loop
    v_antes := prototipo_testes.revisao('o3');
    execute 'update prototipo.ofertas set ' || v_alteracao || $q$ where id = 'o3'$q$;
    perform prototipo_testes.igual('E01 ' || v_alteracao || ': +1', prototipo_testes.revisao('o3'), v_antes + 1);
  end loop;
end;
$$;

select prototipo_testes.igual('E02 todas as colunas estão classificadas (12 materiais + 6 não materiais)',
  (select array_agg(attname::text order by attname::text) from pg_attribute
    where attrelid = 'prototipo.ofertas'::regclass and attnum > 0 and not attisdropped),
  (select array_agg(c order by c) from unnest(array[
    'produto_id', 'nome', 'angulo', 'headline', 'promessa', 'bonus', 'garantia', 'preco_oferta', 'quantidade',
    'pagamento_na_entrega', 'objecoes', 'mensagem_whatsapp',
    'id', 'user_id', 'whatsapp', 'criado_em', 'atualizado_em', 'revisao_material']) c));

select prototipo_testes.criar('o4');
update prototipo.ofertas set preco_oferta = 5000, quantidade = 5, garantia = '30 dias' where id = 'o4';
select prototipo_testes.igual('E03 vários campos numa gravação: só +1', prototipo_testes.revisao('o4'), 2::bigint);

insert into prototipo.ofertas (id, user_id, produto_id, nome, angulo, headline, promessa, preco_oferta, whatsapp, revisao_material)
values ('o5', '00000000-0000-0000-0000-000000000001', 'produto-1', 'N', 'dor', 'H', 'P', 1000, '244900000000', 999);
select prototipo_testes.igual('E04 INSERT com contador falso: ignorado', prototipo_testes.revisao('o5'), 1::bigint);

-- Importação por upsert, como faz a aplicação
insert into prototipo.ofertas (id, user_id, produto_id, nome, angulo, headline, promessa, preco_oferta, whatsapp)
values ('o5', '00000000-0000-0000-0000-000000000001', 'produto-1', 'N', 'dor', 'H', 'P', 2000, '244900000000')
on conflict (id) do update set preco_oferta = excluded.preco_oferta, promessa = excluded.promessa;
select prototipo_testes.igual('E05 upsert com alteração material: +1', prototipo_testes.revisao('o5'), 2::bigint);
insert into prototipo.ofertas (id, user_id, produto_id, nome, angulo, headline, promessa, preco_oferta, whatsapp)
values ('o5', '00000000-0000-0000-0000-000000000001', 'produto-1', 'N', 'dor', 'H', 'P', 2000, '244900000000')
on conflict (id) do update set preco_oferta = excluded.preco_oferta, promessa = excluded.promessa;
select prototipo_testes.igual('E05 upsert sem alterações: igual', prototipo_testes.revisao('o5'), 2::bigint);
select prototipo_testes.recusa('E05 upsert que tenta repor o contador',
  $$insert into prototipo.ofertas (id, user_id, produto_id, nome, angulo, headline, promessa, preco_oferta, whatsapp)
    values ('o5', '00000000-0000-0000-0000-000000000001', 'produto-1', 'N', 'dor', 'H', 'P', 2000, '244900000000')
    on conflict (id) do update set revisao_material = excluded.revisao_material$$, '42501');

-- Contornar a proteção pela estrutura ou pelas funções
select prototipo_testes.recusa('E06 desligar o trigger',
  'alter table prototipo.ofertas disable trigger zz_controlar_revisao_material', '42501');
select prototipo_testes.recusa('E06 apagar o trigger',
  'drop trigger zz_controlar_revisao_material on prototipo.ofertas', '42501');
select prototipo_testes.recusa('E06 saltar triggers da sessão', 'set session_replication_role = replica', '42501');
select prototipo_testes.recusa('E06 substituir a função do contador',
  $$create or replace function prototipo.controlar_revisao_material() returns trigger language plpgsql as 'begin return new; end'$$, '42501');
select prototipo_testes.recusa('E06 executar a função do contador',
  'select prototipo.controlar_revisao_material()', '42501');
select prototipo_testes.recusa('E06 usar a função do contador numa tabela própria',
  $$create temp table t_falsa (revisao_material bigint);
    create trigger t before insert on t_falsa for each row execute function prototipo.controlar_revisao_material()$$, '42501');
select prototipo_testes.recusa('E06 assumir o papel do dono', 'set role prototipo_dono', '42501');

-- O dono da estrutura também não escreve o contador por engano
reset session authorization;
set role prototipo_dono;
update prototipo.ofertas set revisao_material = revisao_material where id = 'o5';
do $$
begin
  update prototipo.ofertas set revisao_material = 50 where id = 'o5';
  raise exception 'FALHOU E07: o dono alterou o contador';
exception when insufficient_privilege then
  raise notice 'PASS E07 dono da tabela: escrita direta recusada';
end;
$$;
reset role;

-- LIMITAÇÕES confirmadas (não são garantias): ver README.md
set session authorization prototipo_app;
delete from prototipo.ofertas where id = 'o4';
select prototipo_testes.criar('o4');
select prototipo_testes.igual('L01 LIMITAÇÃO: apagar e recriar com o mesmo id volta a 1', prototipo_testes.revisao('o4'), 1::bigint);
update prototipo.ofertas set id = 'o4-b' where id = 'o4';
select prototipo_testes.igual('L02 LIMITAÇÃO: mudar o id é aceite e não conta', prototipo_testes.revisao('o4-b'), 1::bigint);
reset session authorization;

-- ---------------------------------------------------------------------------
-- C: concorrência, com duas ligações reais (dblink)
-- ---------------------------------------------------------------------------
create function prototipo_testes.ligar(p_nome text) returns void language plpgsql as $$
begin
  perform public.dblink_connect(p_nome, format('host=%s port=%s dbname=%s',
    split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port'), current_database()));
  perform public.dblink_exec(p_nome, 'set session authorization prototipo_app');
  perform public.dblink_exec(p_nome, $q$set statement_timeout = '20s'$q$);
end;
$$;

-- Espera (até 10 s) que a ligação indicada fique parada à espera de um bloqueio.
create function prototipo_testes.esperar_bloqueio(p_pid integer) returns boolean language plpgsql as $$
begin
  for i in 1..200 loop
    if cardinality(pg_blocking_pids(p_pid)) > 0 then return true; end if;
    perform pg_sleep(0.05);
  end loop;
  return false;
end;
$$;

-- Duas edições materiais sobrepostas. A primeira termina com p_fim (commit ou rollback).
-- Devolve o resultado da segunda: 'UPDATE 1' ou o código do erro.
create function prototipo_testes.disputar(p_teste text, p_isolamento text, p_fim text, p_segunda text) returns text
language plpgsql as $$
declare
  v_pid integer;
  v_resultado text;
begin
  select pid into v_pid from public.dblink('b', 'select pg_backend_pid()') as t(pid integer);
  perform public.dblink_exec('a', 'begin');
  perform public.dblink_exec('b', 'begin isolation level ' || p_isolamento);
  perform * from public.dblink('b', $q$select revisao_material from prototipo.ofertas where id = 'c1'$q$) as t(r bigint);
  perform public.dblink_exec('a', $q$update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'c1'$q$);
  perform public.dblink_send_query('b', p_segunda);
  perform prototipo_testes.igual(p_teste || ': a segunda gravação espera pela primeira',
    prototipo_testes.esperar_bloqueio(v_pid), true);
  perform public.dblink_exec('a', p_fim);
  begin
    select r into v_resultado from public.dblink_get_result('b') as t(r text);
  exception when others then
    v_resultado := sqlstate;
  end;
  perform * from public.dblink_get_result('b', false) as t(r text);
  perform public.dblink_exec('b', case when v_resultado = 'UPDATE 1' then 'commit' else 'rollback' end);
  return v_resultado;
end;
$$;

select prototipo_testes.criar('c1');
select prototipo_testes.ligar('a');
select prototipo_testes.ligar('b');

select prototipo_testes.igual('C01 campos diferentes: as duas gravações são aceites',
  prototipo_testes.disputar('C01', 'read committed', 'commit',
    $$update prototipo.ofertas set promessa = 'Promessa concorrente' where id = 'c1'$$), 'UPDATE 1'::text);
select prototipo_testes.igual('C01 duas alterações concorrentes: +2', prototipo_testes.revisao('c1'), 3::bigint);
select prototipo_testes.igual('C01 as duas alterações ficaram gravadas',
  (select preco_oferta::text || ' ' || promessa from prototipo.ofertas where id = 'c1'), '10001.00 Promessa concorrente'::text);

select prototipo_testes.igual('C02 a primeira faz rollback: a segunda é aceite',
  prototipo_testes.disputar('C02', 'read committed', 'rollback',
    $$update prototipo.ofertas set quantidade = 9 where id = 'c1'$$), 'UPDATE 1'::text);
select prototipo_testes.igual('C02 só conta a que ficou: +1', prototipo_testes.revisao('c1'), 4::bigint);

select prototipo_testes.igual('C03 repeatable read: a segunda falha com erro explícito',
  prototipo_testes.disputar('C03', 'repeatable read', 'commit',
    $$update prototipo.ofertas set quantidade = 8 where id = 'c1'$$), '40001'::text);
select prototipo_testes.igual('C03 só conta a que ficou: +1', prototipo_testes.revisao('c1'), 5::bigint);

select public.dblink_disconnect('a');
select public.dblink_disconnect('b');

-- ===========================================================================
-- MVP-1C-D40: contador do produto
-- ===========================================================================
truncate prototipo.produtos;

create function prototipo_testes.revisao_produto(p_id text) returns bigint language sql as
$$ select revisao_material from prototipo.produtos where id = p_id $$;

create function prototipo_testes.criar_produto(p_id text) returns void language sql as $$
  insert into prototipo.produtos (id, user_id, nome, tipo, publico_alvo, promessa_principal, preco_venda, custo_produto,
                                  custo_entrega, taxa_entrega_efetiva, nicho, avaliacao)
  values (p_id, '00000000-0000-0000-0000-000000000001', 'Produto fictício', 'fisico', 'Público', 'Promessa A', 15000, 4000,
          1500, 70, 'casa', '{"procura": 3, "dor": 4}');
$$;

-- Aplica cada alteração em separado e exige sempre a mesma soma.
create function prototipo_testes.somar(p_teste text, p_id text, p_soma bigint, p_alteracoes text[]) returns void
language plpgsql as $$
declare
  v_alteracao text;
  v_antes bigint;
  v_linhas integer;
begin
  foreach v_alteracao in array p_alteracoes loop
    v_antes := prototipo_testes.revisao_produto(p_id);
    execute format('update prototipo.produtos set %s where id = %L and (%s) is distinct from (%s)', v_alteracao, p_id,
                   split_part(v_alteracao, ' = ', 1), split_part(v_alteracao, ' = ', 2));
    get diagnostics v_linhas = row_count;
    -- Se o valor já fosse esse, o teste não provava nada.
    if v_linhas <> 1 then raise exception 'FALHOU %: "%" não alterou nada', p_teste, v_alteracao; end if;
    perform prototipo_testes.igual(p_teste || ' ' || v_alteracao || ': +' || p_soma,
      prototipo_testes.revisao_produto(p_id), v_antes + p_soma);
  end loop;
end;
$$;

set session authorization prototipo_app;

select prototipo_testes.criar_produto('p1');
select prototipo_testes.igual('P01 criar produto: contador começa em 1', prototipo_testes.revisao_produto('p1'), 1::bigint);

select prototipo_testes.somar('P02', 'p1', 1, array[
  $q$nome = 'Outro nome'$q$, $q$tipo = 'suplemento'$q$, $q$publico_alvo = 'Outro público'$q$,
  $q$promessa_principal = 'Outra promessa'$q$, $q$provas = 'Prova'$q$, $q$restricoes = 'Restrição'$q$, $q$preco_venda = 16000$q$]);
select prototipo_testes.igual('P02 sete campos: de 1 a 8', prototipo_testes.revisao_produto('p1'), 8::bigint);

update prototipo.produtos set preco_venda = 16000.00, nome = nome, provas = provas, avaliacao = '{"dor": 4, "procura": 3}' where id = 'p1';
select prototipo_testes.igual('P03 guardar sem mudanças: igual', prototipo_testes.revisao_produto('p1'), 8::bigint);

select prototipo_testes.somar('P04', 'p1', 0, array[$q$estado = 'em_teste'$q$, $q$estado = 'aprovado'$q$]);
select prototipo_testes.somar('P05', 'p1', 0, array[$q$nicho = 'saúde'$q$]);
select prototipo_testes.somar('P06', 'p1', 0, array[$q$avaliacao = '{"procura": 5}'::jsonb$q$]);
select prototipo_testes.somar('P07', 'p1', 0, array[
  $q$custo_produto = 5000$q$, $q$custo_entrega = 2000$q$, $q$taxa_entrega_efetiva = 60$q$, $q$comissao_percent = 40$q$]);

select prototipo_testes.criar_produto('p2');
update prototipo.produtos set promessa_principal = 'Promessa B' where id = 'p2';
update prototipo.produtos set promessa_principal = 'Promessa A' where id = 'p2';
select prototipo_testes.igual('P08 A → B → A: +2', prototipo_testes.revisao_produto('p2'), 3::bigint);
select prototipo_testes.igual('P08 o conteúdo voltou mesmo a A',
  (select promessa_principal from prototipo.produtos where id = 'p2'), 'Promessa A'::text);

select prototipo_testes.recusa('P09 reduzir o contador',
  $$update prototipo.produtos set revisao_material = 1 where id = 'p2'$$, '42501');
select prototipo_testes.recusa('P09 aumentar o contador',
  $$update prototipo.produtos set revisao_material = revisao_material + 1 where id = 'p2'$$, '42501');
select prototipo_testes.recusa('P09 aumentar junto com uma alteração material',
  $$update prototipo.produtos set preco_venda = 1, revisao_material = 99 where id = 'p2'$$, '42501');
select prototipo_testes.recusa('P09 desligar o trigger',
  'alter table prototipo.produtos disable trigger zz_controlar_revisao_produto', '42501');
select prototipo_testes.recusa('P09 apagar o trigger',
  'drop trigger zz_controlar_revisao_produto on prototipo.produtos', '42501');
select prototipo_testes.recusa('P09 trocar o trigger',
  $$create or replace trigger zz_controlar_revisao_produto before update on prototipo.produtos
    for each row execute function prototipo.definir_atualizado_em()$$, '42501');
select prototipo_testes.recusa('P09 substituir a função do contador',
  $$create or replace function prototipo.controlar_revisao_produto() returns trigger language plpgsql as 'begin return new; end'$$, '42501');
select prototipo_testes.recusa('P09 substituir a função de comparação',
  $$create or replace function prototipo.produto_mudou_materialmente(antigo prototipo.produtos, novo prototipo.produtos)
    returns boolean language sql as 'select false'$$, '42501');
select prototipo_testes.recusa('P09 executar a função do contador', 'select prototipo.controlar_revisao_produto()', '42501');
select prototipo_testes.recusa('P09 assumir o papel do dono', 'set role prototipo_dono', '42501');
select prototipo_testes.igual('P09 contador intacto', prototipo_testes.revisao_produto('p2'), 3::bigint);
insert into prototipo.produtos (id, user_id, nome, tipo, publico_alvo, promessa_principal, preco_venda, comissao_percent, nicho, avaliacao, revisao_material)
values ('p3', '00000000-0000-0000-0000-000000000001', 'N', 'infoproduto', 'P', 'P', 1000, 50, 'n', '{}', 999);
select prototipo_testes.igual('P09 INSERT com contador falso: ignorado', prototipo_testes.revisao_produto('p3'), 1::bigint);

begin;
update prototipo.produtos set preco_venda = 14000 where id = 'p2';
select prototipo_testes.igual('P10 dentro da transação: +1', prototipo_testes.revisao_produto('p2'), 4::bigint);
rollback;
select prototipo_testes.igual('P10 depois do rollback: igual', prototipo_testes.revisao_produto('p2'), 3::bigint);
select prototipo_testes.recusa('P10 gravação inválida',
  $$update prototipo.produtos set preco_venda = -1 where id = 'p2'$$, '23514');
select prototipo_testes.igual('P10 depois da falha: igual', prototipo_testes.revisao_produto('p2'), 3::bigint);

select prototipo_testes.igual('P11 todas as colunas estão classificadas (7 materiais + 13 não materiais)',
  (select array_agg(attname::text order by attname::text) from pg_attribute
    where attrelid = 'prototipo.produtos'::regclass and attnum > 0 and not attisdropped),
  (select array_agg(c order by c) from unnest(array[
    'nome', 'tipo', 'publico_alvo', 'promessa_principal', 'provas', 'restricoes', 'preco_venda',
    'custo_produto', 'custo_entrega', 'comissao_percent', 'taxa_entrega_efetiva', 'nicho', 'link_fonte', 'estado', 'avaliacao',
    'id', 'user_id', 'criado_em', 'atualizado_em', 'revisao_material']) c));
select prototipo_testes.somar('P11', 'p1', 0, array[$q$link_fonte = 'fonte'$q$]);
reset session authorization;

-- ---------------------------------------------------------------------------
-- I: independência dos dois contadores, com a ligação oferta → produto que existe no projeto
-- ---------------------------------------------------------------------------
truncate prototipo.ofertas, prototipo.produtos;
alter table prototipo.ofertas add constraint ensaio_produto_fk
  foreign key (produto_id) references prototipo.produtos (id) on delete cascade;

-- Par de revisões guardado num dado momento. É só um apoio de teste, não um desenho para os atos.
create table prototipo_testes.pares (nome text primary key, produto_id text, revisao_produto bigint, revisao_oferta bigint);

create function prototipo_testes.guardar_par(p_nome text) returns void language sql as $$
  insert into prototipo_testes.pares
  select p_nome, p.id, p.revisao_material, o.revisao_material
    from prototipo.ofertas o join prototipo.produtos p on p.id = o.produto_id where o.id = 'i1';
$$;

-- Compara o par guardado com os valores atuais e diz o que mudou.
create function prototipo_testes.o_que_mudou(p_nome text) returns text language sql as $$
  select case
           when a.produto_id <> o.produto_id then 'produto trocado'
           when a.revisao_produto <> p.revisao_material and a.revisao_oferta <> o.revisao_material then 'ambos'
           when a.revisao_produto <> p.revisao_material then 'produto'
           when a.revisao_oferta <> o.revisao_material then 'oferta'
           else 'nada'
         end
    from prototipo_testes.pares a, prototipo.ofertas o join prototipo.produtos p on p.id = o.produto_id
   where a.nome = p_nome and o.id = 'i1';
$$;

create function prototipo_testes.par() returns text language sql as $$
  select format('produto %s, oferta %s', p.revisao_material, o.revisao_material)
    from prototipo.ofertas o join prototipo.produtos p on p.id = o.produto_id where o.id = 'i1';
$$;
grant select, insert on prototipo_testes.pares to prototipo_app;

set session authorization prototipo_app;
select prototipo_testes.criar_produto('produto-1');
select prototipo_testes.criar('i1');
select prototipo_testes.igual('I00 início', prototipo_testes.par(), 'produto 1, oferta 1'::text);

select prototipo_testes.guardar_par('antes de I01');
update prototipo.produtos set preco_venda = 17000 where id = 'produto-1';
select prototipo_testes.igual('I01 mudar o produto: só o produto +1', prototipo_testes.par(), 'produto 2, oferta 1'::text);

select prototipo_testes.guardar_par('antes de I02');
update prototipo.ofertas set preco_oferta = 11000 where id = 'i1';
select prototipo_testes.igual('I02 mudar a oferta: só a oferta +1', prototipo_testes.par(), 'produto 2, oferta 2'::text);

select prototipo_testes.guardar_par('antes de I03');
begin;
update prototipo.produtos set promessa_principal = 'Promessa B' where id = 'produto-1';
update prototipo.ofertas set promessa = 'Promessa B' where id = 'i1';
commit;
select prototipo_testes.igual('I03 mudar ambos: cada um +1', prototipo_testes.par(), 'produto 3, oferta 3'::text);

select prototipo_testes.guardar_par('antes de I04');
update prototipo.produtos set nome = nome, preco_venda = preco_venda where id = 'produto-1';
select prototipo_testes.igual('I04 guardar o produto sem mudanças: igual', prototipo_testes.par(), 'produto 3, oferta 3'::text);
select prototipo_testes.igual('I05 depois de I04, o par diz', prototipo_testes.o_que_mudou('antes de I04'), 'nada'::text);

update prototipo.produtos set promessa_principal = 'Promessa C' where id = 'produto-1';
update prototipo.produtos set promessa_principal = 'Promessa B' where id = 'produto-1';
select prototipo_testes.igual('I05 A → B → A no produto, o par diz', prototipo_testes.o_que_mudou('antes de I04'), 'produto'::text);
select prototipo_testes.guardar_par('antes de mudar só a oferta');
update prototipo.ofertas set garantia = '7 dias' where id = 'i1';
select prototipo_testes.igual('I05 só a oferta, o par diz', prototipo_testes.o_que_mudou('antes de mudar só a oferta'), 'oferta'::text);
select prototipo_testes.igual('I05 produto e oferta, o par diz', prototipo_testes.o_que_mudou('antes de I03'), 'ambos'::text);

-- Trocar o produto por outro com a mesma revisão: conta como alteração da oferta.
select prototipo_testes.criar_produto('produto-2');
update prototipo.produtos set preco_venda = preco_venda + 1 where id = 'produto-2';
update prototipo.produtos set preco_venda = preco_venda + 1 where id = 'produto-2';
update prototipo.produtos set preco_venda = preco_venda + 1 where id = 'produto-2';
update prototipo.produtos set preco_venda = preco_venda + 1 where id = 'produto-2';
select prototipo_testes.guardar_par('antes da troca');
select prototipo_testes.igual('I05 os dois produtos têm a mesma revisão',
  prototipo_testes.revisao_produto('produto-2'), prototipo_testes.revisao_produto('produto-1'));
update prototipo.ofertas set produto_id = 'produto-2' where id = 'i1';
select prototipo_testes.igual('I05 trocar de produto aumenta a oferta', prototipo_testes.par(), 'produto 5, oferta 5'::text);
select prototipo_testes.igual('I05 a troca é reconhecida', prototipo_testes.o_que_mudou('antes da troca'), 'produto trocado'::text);

-- LIMITAÇÃO, como L01 na oferta
delete from prototipo.produtos where id = 'produto-1';
select prototipo_testes.criar_produto('produto-1');
select prototipo_testes.igual('L03 LIMITAÇÃO: apagar e recriar o produto com o mesmo id volta a 1',
  prototipo_testes.revisao_produto('produto-1'), 1::bigint);
reset session authorization;

-- ---------------------------------------------------------------------------
-- CP: concorrência no produto
-- ---------------------------------------------------------------------------
-- Como `disputar`, mas no produto 'cp1'.
create function prototipo_testes.disputar_produto(p_teste text, p_isolamento text, p_fim text, p_segunda text) returns text
language plpgsql as $$
declare
  v_pid integer;
  v_resultado text;
begin
  select pid into v_pid from public.dblink('b', 'select pg_backend_pid()') as t(pid integer);
  perform public.dblink_exec('a', 'begin');
  perform public.dblink_exec('b', 'begin isolation level ' || p_isolamento);
  perform * from public.dblink('b', $q$select revisao_material from prototipo.produtos where id = 'cp1'$q$) as t(r bigint);
  perform public.dblink_exec('a', $q$update prototipo.produtos set preco_venda = preco_venda + 1 where id = 'cp1'$q$);
  perform public.dblink_send_query('b', p_segunda);
  perform prototipo_testes.igual(p_teste || ': a segunda gravação espera pela primeira',
    prototipo_testes.esperar_bloqueio(v_pid), true);
  perform public.dblink_exec('a', p_fim);
  begin
    select r into v_resultado from public.dblink_get_result('b') as t(r text);
  exception when others then
    v_resultado := sqlstate;
  end;
  perform * from public.dblink_get_result('b', false) as t(r text);
  perform public.dblink_exec('b', case when v_resultado = 'UPDATE 1' then 'commit' else 'rollback' end);
  return v_resultado;
end;
$$;

select prototipo_testes.criar_produto('cp1');
select prototipo_testes.ligar('a');
select prototipo_testes.ligar('b');

select prototipo_testes.igual('CP01 campos diferentes: as duas gravações são aceites',
  prototipo_testes.disputar_produto('CP01', 'read committed', 'commit',
    $$update prototipo.produtos set nome = 'Nome concorrente' where id = 'cp1'$$), 'UPDATE 1'::text);
select prototipo_testes.igual('CP01 duas alterações concorrentes: +2', prototipo_testes.revisao_produto('cp1'), 3::bigint);
select prototipo_testes.igual('CP01 as duas alterações ficaram gravadas',
  (select preco_venda::text || ' ' || nome from prototipo.produtos where id = 'cp1'), '15001.00 Nome concorrente'::text);

select prototipo_testes.igual('CP02 a primeira faz rollback: a segunda é aceite',
  prototipo_testes.disputar_produto('CP02', 'read committed', 'rollback',
    $$update prototipo.produtos set provas = 'Prova' where id = 'cp1'$$), 'UPDATE 1'::text);
select prototipo_testes.igual('CP02 só conta a que ficou: +1', prototipo_testes.revisao_produto('cp1'), 4::bigint);

select prototipo_testes.igual('CP03 repeatable read: a segunda falha com erro explícito',
  prototipo_testes.disputar_produto('CP03', 'repeatable read', 'commit',
    $$update prototipo.produtos set provas = 'Outra' where id = 'cp1'$$), '40001'::text);
select prototipo_testes.igual('CP03 só conta a que ficou: +1', prototipo_testes.revisao_produto('cp1'), 5::bigint);

-- Editar a oferta enquanto o produto dela está a ser editado: não esperam uma pela outra.
select public.dblink_exec('a', 'begin');
select public.dblink_exec('a', $$update prototipo.produtos set nome = 'Em edição' where id = 'produto-2'$$);
select public.dblink_exec('b', $$set lock_timeout = '2s'$$);
select prototipo_testes.igual('CP04 editar a oferta com o produto em edição: aceite sem esperar',
  public.dblink_exec('b', $$update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'i1'$$), 'UPDATE 1'::text);
select public.dblink_exec('a', 'commit');
select prototipo_testes.igual('CP04 cada contador +1', prototipo_testes.par(), 'produto 6, oferta 6'::text);

select public.dblink_disconnect('a');
select public.dblink_disconnect('b');

-- ===========================================================================
-- MVP-1C-D42: validação do par de revisões (com a chave estrangeira ainda ativa)
-- ===========================================================================
-- Instrução que valida o par tal como está AGORA: é o que o utilizador viu. Guarda-se antes de mudar os dados.
create function prototipo_testes.visto(p_oferta text) returns text language sql as $$
  select format('select prototipo.validar_par_revisoes(%L, %L, %s, %s)', o.id, p.id, o.revisao_material, p.revisao_material)
    from prototipo.ofertas o join prototipo.produtos p on p.id = o.produto_id where o.id = p_oferta;
$$;

create function prototipo_testes.validar(p_teste text, p_validacao text, p_esperado text) returns void
language plpgsql as $$
declare
  v_resultado text;
begin
  execute p_validacao into v_resultado;
  perform prototipo_testes.igual(p_teste, v_resultado, p_esperado);
end;
$$;

-- Fotografia de todos os dados: prova que validar não grava nada.
create function prototipo_testes.fotografia() returns text language sql as $$
  select md5(coalesce((select string_agg(o::text, '|' order by id) from prototipo.ofertas o), '')
          || coalesce((select string_agg(p::text, '|' order by id) from prototipo.produtos p), ''));
$$;

set session authorization prototipo_app;
select prototipo_testes.criar_produto('vp1');
select prototipo_testes.criar_produto('vp2');
select prototipo_testes.criar('v1');
update prototipo.ofertas set produto_id = 'vp1' where id = 'v1';

select prototipo_testes.fotografia() as foto \gset
select prototipo_testes.visto('v1') as visto \gset
select prototipo_testes.validar('V01 par atual', :'visto', 'ACEITE');
select prototipo_testes.igual('V01 validar não altera nenhum dado', prototipo_testes.fotografia(), :'foto');

update prototipo.ofertas set preco_oferta = 11111 where id = 'v1';
select prototipo_testes.validar('V02 oferta alterada antes', :'visto', 'RECUSADO');

select prototipo_testes.visto('v1') as visto \gset
update prototipo.produtos set preco_venda = 22222 where id = 'vp1';
select prototipo_testes.validar('V03 produto alterado antes', :'visto', 'RECUSADO');

select prototipo_testes.visto('v1') as visto \gset
update prototipo.ofertas set nome = 'Outra' where id = 'v1';
update prototipo.produtos set nome = 'Outro' where id = 'vp1';
select prototipo_testes.validar('V04 ambos alterados', :'visto', 'RECUSADO');

select prototipo_testes.visto('v1') as visto \gset
update prototipo.ofertas set promessa = 'B' where id = 'v1';
update prototipo.ofertas set promessa = 'Promessa A' where id = 'v1';
select prototipo_testes.validar('V05 A → B → A na oferta', :'visto', 'RECUSADO');

select prototipo_testes.visto('v1') as visto \gset
update prototipo.produtos set promessa_principal = 'B' where id = 'vp1';
update prototipo.produtos set promessa_principal = 'Promessa A' where id = 'vp1';
select prototipo_testes.validar('V06 A → B → A no produto', :'visto', 'RECUSADO');

-- V07: vp2 fica com a mesma revisão de vp1, para a igualdade dos números não bastar.
do $$
begin
  while prototipo_testes.revisao_produto('vp2') < prototipo_testes.revisao_produto('vp1') loop
    update prototipo.produtos set preco_venda = preco_venda + 1 where id = 'vp2';
  end loop;
end;
$$;
select prototipo_testes.igual('V07 os dois produtos têm a mesma revisão',
  prototipo_testes.revisao_produto('vp2'), prototipo_testes.revisao_produto('vp1'));
select prototipo_testes.igual('V07 revisões certas, mas produto que não é o da oferta',
  prototipo.validar_par_revisoes('v1', 'vp2', prototipo_testes.revisao('v1'), prototipo_testes.revisao_produto('vp2')), 'RECUSADO'::text);
select prototipo_testes.visto('v1') as visto \gset
update prototipo.ofertas set produto_id = 'vp2' where id = 'v1';
select prototipo_testes.validar('V07 produto trocado', :'visto', 'RECUSADO');
select prototipo_testes.igual('V07 produto antigo, com a revisão atual da oferta',
  prototipo.validar_par_revisoes('v1', 'vp1', prototipo_testes.revisao('v1'), prototipo_testes.revisao_produto('vp1')), 'RECUSADO'::text);
select prototipo_testes.validar('V07 par novo', prototipo_testes.visto('v1'), 'ACEITE');

select prototipo_testes.igual('V08 oferta inexistente', prototipo.validar_par_revisoes('não-existe', 'vp1', 1, 1), 'RECUSADO'::text);
select prototipo_testes.igual('V09 produto inexistente',
  prototipo.validar_par_revisoes('v1', 'não-existe', prototipo_testes.revisao('v1'), 1), 'RECUSADO'::text);
select prototipo_testes.igual('V09 parâmetros nulos', prototipo.validar_par_revisoes('v1', 'vp2', null, null), 'RECUSADO'::text);
select prototipo_testes.igual('V09 tudo nulo', prototipo.validar_par_revisoes(null, null, null, null), 'RECUSADO'::text);

select prototipo_testes.visto('v1') as visto \gset
update prototipo.ofertas set whatsapp = '244900000009', preco_oferta = preco_oferta where id = 'v1';
update prototipo.produtos set estado = 'escalar', custo_produto = 1 where id = 'vp2';
select prototipo_testes.validar('V10 gravação não material', :'visto', 'ACEITE');
reset session authorization;

-- Concorrência. A ligação 'a' começa e fica com a transação aberta; 'b' tem de esperar por ela; 'a' termina
-- com p_fim. Devolve o resultado de 'b' ou o código do erro. A segunda instrução de 'a' é opcional.
create function prototipo_testes.sobrepor(p_teste text, p_primeira text, p_fim text, p_segunda text, p_primeira_2 text default null)
returns text language plpgsql as $$
declare
  v_pid integer;
  v_resultado text;
begin
  select pid into v_pid from public.dblink('b', 'select pg_backend_pid()') as t(pid integer);
  perform public.dblink_exec('a', 'begin');
  if p_primeira like 'select %' then
    select r into v_resultado from public.dblink('a', p_primeira) as t(r text);
    perform prototipo_testes.igual(p_teste || ': a validação que chega primeiro', v_resultado, 'ACEITE');
  else
    perform public.dblink_exec('a', p_primeira);
  end if;
  perform public.dblink_send_query('b', p_segunda);
  perform prototipo_testes.igual(p_teste || ': quem chega depois espera', prototipo_testes.esperar_bloqueio(v_pid), true);
  if p_primeira_2 is not null then
    perform prototipo_testes.igual(p_teste || ': a segunda alteração de quem edita não fica presa',
      public.dblink_exec('a', p_primeira_2), 'UPDATE 1');
  end if;
  perform public.dblink_exec('a', p_fim);
  begin
    select r into v_resultado from public.dblink_get_result('b') as t(r text);
  exception when others then
    v_resultado := sqlstate;
  end;
  perform * from public.dblink_get_result('b', false) as t(r text);
  return v_resultado;
end;
$$;

select prototipo_testes.ligar('a');
select prototipo_testes.ligar('b');
-- Quem edita nunca pode esperar por uma validação que está ela própria à espera.
select public.dblink_exec('a', $$set lock_timeout = '500ms'$$);
update prototipo.ofertas set produto_id = 'vp1' where id = 'v1';
select sum(deadlocks) as deadlocks from pg_stat_database where datname = current_database() \gset

select prototipo_testes.igual('VC01 oferta alterada antes da validação', prototipo_testes.sobrepor('VC01',
  $$update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'v1'$$, 'commit', prototipo_testes.visto('v1')), 'RECUSADO'::text);

select prototipo_testes.visto('v1') as visto \gset
select prototipo_testes.igual('VC02 validação primeiro, oferta alterada depois', prototipo_testes.sobrepor('VC02',
  :'visto', 'commit', $$update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'v1'$$), 'UPDATE 1'::text);
select prototipo_testes.validar('VC02 depois da alteração, o mesmo par', :'visto', 'RECUSADO');
select prototipo_testes.visto('v1') as visto \gset
select prototipo_testes.igual('VC02 validação primeiro, produto alterado depois', prototipo_testes.sobrepor('VC02 produto',
  :'visto', 'commit', $$update prototipo.produtos set preco_venda = preco_venda + 1 where id = 'vp1'$$), 'UPDATE 1'::text);
select prototipo_testes.validar('VC02 produto: depois da alteração, o mesmo par', :'visto', 'RECUSADO');

select prototipo_testes.igual('VC03 produto alterado antes da validação', prototipo_testes.sobrepor('VC03',
  $$update prototipo.produtos set preco_venda = preco_venda + 1 where id = 'vp1'$$, 'commit', prototipo_testes.visto('v1')), 'RECUSADO'::text);

select prototipo_testes.revisao('v1') as antes \gset
select prototipo_testes.igual('VC04 produto trocado antes da validação', prototipo_testes.sobrepor('VC04',
  $$update prototipo.ofertas set produto_id = 'vp2' where id = 'v1'$$, 'commit', prototipo_testes.visto('v1')), 'RECUSADO'::text);
select prototipo_testes.igual('VC04 a troca ficou completa',
  (select produto_id || ' ' || (revisao_material - :antes) from prototipo.ofertas where id = 'v1'), 'vp2 1'::text);
select prototipo_testes.visto('v1') as visto \gset
select prototipo_testes.igual('VC04 validação primeiro, troca depois', prototipo_testes.sobrepor('VC04 inverso',
  :'visto', 'commit', $$update prototipo.ofertas set produto_id = 'vp1' where id = 'v1'$$), 'UPDATE 1'::text);
select prototipo_testes.validar('VC04 depois da troca, o mesmo par', :'visto', 'RECUSADO');
-- Validar já com o produto novo, enquanto a troca para ele está por terminar.
select prototipo_testes.igual('VC04 validação com o produto de destino', prototipo_testes.sobrepor('VC04 destino',
  $$update prototipo.ofertas set produto_id = 'vp2' where id = 'v1'$$, 'commit',
  format($$select prototipo.validar_par_revisoes('v1', 'vp2', %s, %s)$$, prototipo_testes.revisao('v1'), prototipo_testes.revisao_produto('vp2'))),
  'RECUSADO'::text);
select prototipo_testes.igual('VC04 a troca é desfeita', prototipo_testes.sobrepor('VC04 rollback',
  $$update prototipo.ofertas set produto_id = 'vp1' where id = 'v1'$$, 'rollback', prototipo_testes.visto('v1')), 'ACEITE'::text);

select prototipo_testes.igual('VC05 quem edita segue a ordem oferta → produto', prototipo_testes.sobrepor('VC05 oferta → produto',
  $$update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'v1'$$, 'commit', prototipo_testes.visto('v1'),
  $$update prototipo.produtos set preco_venda = preco_venda + 1 where id = 'vp2'$$), 'RECUSADO'::text);
select prototipo_testes.igual('VC05 quem edita segue a ordem produto → oferta', prototipo_testes.sobrepor('VC05 produto → oferta',
  $$update prototipo.produtos set preco_venda = preco_venda + 1 where id = 'vp2'$$, 'commit', prototipo_testes.visto('v1'),
  $$update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'v1'$$), 'RECUSADO'::text);

select prototipo_testes.igual('VC06 rollback na oferta', prototipo_testes.sobrepor('VC06',
  $$update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'v1'$$, 'rollback', prototipo_testes.visto('v1')), 'ACEITE'::text);
select prototipo_testes.igual('VC06 rollback no produto', prototipo_testes.sobrepor('VC06 produto',
  $$update prototipo.produtos set preco_venda = preco_venda + 1 where id = 'vp2'$$, 'rollback', prototipo_testes.visto('v1')), 'ACEITE'::text);

-- Duas validações ao mesmo tempo não se bloqueiam.
select public.dblink_exec('a', 'begin');
select prototipo_testes.igual('VC07 primeira de duas validações',
  (select r from public.dblink('a', prototipo_testes.visto('v1')) as t(r text)), 'ACEITE'::text);
select prototipo_testes.igual('VC07 segunda, com a primeira aberta',
  (select r from public.dblink('b', prototipo_testes.visto('v1')) as t(r text)), 'ACEITE'::text);
select public.dblink_exec('a', 'commit');

-- `repeatable read`: a leitura antiga não serve para aceitar.
select prototipo_testes.visto('v1') as visto \gset
select public.dblink_exec('b', 'begin isolation level repeatable read');
select prototipo_testes.igual('VC08 repeatable read, sem alterações', (select r from public.dblink('b', :'visto') as t(r text)), 'ACEITE'::text);
select public.dblink_exec('b', 'rollback');
select public.dblink_exec('b', 'begin isolation level repeatable read');
select * from public.dblink('b', 'select count(*) from prototipo.ofertas') as t(n bigint);
select public.dblink_exec('a', $$update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'v1'$$);
select prototipo_testes.igual('VC08 repeatable read, alterada depois do início', (select r from public.dblink('b', :'visto') as t(r text)), 'RECUSADO'::text);
select public.dblink_exec('b', 'rollback');

select prototipo_testes.igual('VC09 produto apagado, com as ofertas, antes da validação', prototipo_testes.sobrepor('VC09',
  $$delete from prototipo.produtos where id = 'vp2'$$, 'commit', prototipo_testes.visto('v1')), 'RECUSADO'::text);

-- Linha ocupada para lá do limite: recusa em vez de ficar à espera sem fim.
select prototipo_testes.criar('v2');
select public.dblink_exec('b', $$set statement_timeout = '30s'$$);
select public.dblink_exec('a', 'begin');
select public.dblink_exec('a', $$update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'v2'$$);
select clock_timestamp() as inicio \gset
select prototipo_testes.igual('VC10 linha sempre ocupada', (select r from public.dblink('b', prototipo_testes.visto('v2')) as t(r text)), 'RECUSADO'::text);
select prototipo_testes.igual('VC10 no máximo 12 s', clock_timestamp() - :'inicio'::timestamptz < interval '13 seconds', true);
select public.dblink_exec('a', 'rollback');

select public.dblink_disconnect('a');
select public.dblink_disconnect('b');
select pg_sleep(0.2);
select prototipo_testes.igual('VC nenhum bloqueio mútuo em toda a secção',
  (select sum(deadlocks) from pg_stat_database where datname = current_database()), :deadlocks::numeric);
select prototipo_testes.igual('VC o esquema só tem ofertas e produtos: não existe onde gravar atos ou aprovações',
  (select string_agg(relname, ', ' order by relname) from pg_class where relnamespace = 'prototipo'::regnamespace and relkind in ('r', 'p', 'v', 'm', 'S')),
  'ofertas, produtos'::text);

-- Repõe a tabela como contador.sql a criou, para se poder repetir.
alter table prototipo.ofertas drop constraint ensaio_produto_fk;

\echo TODOS OS TESTES PASSARAM
