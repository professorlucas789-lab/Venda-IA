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

-- ===========================================================================
-- MVP-1C-D44: validar e gravar uma DECISÃO EXPERIMENTAL na mesma transação
-- ===========================================================================
-- Não é um ato comercial nem uma aprovação. Vive em prototipo_testes, e não em contador.sql, para nunca
-- ser confundida com a estrutura a levar para a migração 1.
-- Identidade experimental (MVP-1C-D46): a conta é a do papel com que a ligação foi aberta (`session_user`).
-- Quem não é administrador não o consegue trocar. Não simula o login nem os JWT do Supabase.
create table prototipo_testes.contas (papel name primary key, user_id uuid not null unique);
insert into prototipo_testes.contas values
  ('prototipo_app', '00000000-0000-0000-0000-000000000001'),
  ('prototipo_ana', '00000000-0000-0000-0000-00000000000a'),
  ('prototipo_rui', '00000000-0000-0000-0000-00000000000b');

create function prototipo_testes.quem_sou() returns uuid
language sql stable security definer set search_path = '' as
$$ select user_id from prototipo_testes.contas where papel = session_user $$;

-- Sem bloqueios. Não distingue "não existe" de "é de outra conta".
create function prototipo_testes.sao_da_conta(p_user_id uuid, p_oferta_id text, p_produto_id text) returns boolean
language sql volatile security invoker set search_path = '' as $$
  select exists (select 1 from prototipo.ofertas o where o.id = p_oferta_id and o.user_id = p_user_id)
     and exists (select 1 from prototipo.produtos p where p.id = p_produto_id and p.user_id = p_user_id);
$$;

create table prototipo_testes.decisoes_experimentais (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  chave_idempotencia text not null check (btrim(chave_idempotencia) <> ''),
  oferta_id text not null,
  produto_id text not null,
  revisao_oferta bigint not null,
  revisao_produto bigint not null,
  criada_em timestamptz not null default clock_timestamp(),
  unique (user_id, chave_idempotencia)
);

-- Resultados:
--   GRAVADA            par validado e decisão gravada agora
--   REPETIDA           pedido já gravado antes: devolve o registo histórico, NÃO diz que o par continua atual
--   PAR_RECUSADO       par antigo, inexistente ou de outra conta, sem dizer qual; nada gravado
--   SEM_IDENTIDADE     a ligação não tem conta; nada gravado
--   CHAVE_REUTILIZADA  a chave já pertence a um pedido com outros dados; nada gravado
--   CHAVE_OCUPADA      outro pedido com a mesma chave não terminou em 2 s; nada gravado, pode repetir-se
--
-- Bloqueios: primeiro a chave, só depois as linhas. Quem espera pela chave não segura a oferta nem o produto.
-- Os bloqueios das linhas ficam até ao fim da transação de quem chama; a função não faz commit nem rollback.
create function prototipo_testes.decidir_experimental(
  p_chave text,
  p_oferta_id text,
  p_produto_id text,
  p_revisao_oferta bigint,
  p_revisao_produto bigint
)
returns table (resultado text, decisao_id bigint, decidida_em timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
set lock_timeout = '2s'
as $$
declare
  v_decisao prototipo_testes.decisoes_experimentais;
  v_user_id uuid := prototipo_testes.quem_sou();
begin
  if v_user_id is null then
    return query select 'SEM_IDENTIDADE'::text, null::bigint, null::timestamptz;
    return;
  end if;

  begin
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('decisao_experimental:' || v_user_id || ':' || p_chave, 0));
  exception when lock_not_available or deadlock_detected then
    return query select 'CHAVE_OCUPADA'::text, null::bigint, null::timestamptz;
    return;
  end;

  select d.* into v_decisao from prototipo_testes.decisoes_experimentais d
   where d.user_id = v_user_id and d.chave_idempotencia = p_chave;
  if found then
    if (v_decisao.oferta_id, v_decisao.produto_id, v_decisao.revisao_oferta, v_decisao.revisao_produto)
       is not distinct from (p_oferta_id, p_produto_id, p_revisao_oferta, p_revisao_produto) then
      return query select 'REPETIDA'::text, v_decisao.id, v_decisao.criada_em;
    else
      return query select 'CHAVE_REUTILIZADA'::text, null::bigint, null::timestamptz;
    end if;
    return;
  end if;

  -- O dono é visto duas vezes: antes, para nunca esperar por linhas de outra conta (a demora denunciava que
  -- existem); depois, já com as linhas bloqueadas, porque pode ter mudado durante a espera.
  if not prototipo_testes.sao_da_conta(v_user_id, p_oferta_id, p_produto_id)
     or prototipo.validar_par_revisoes(p_oferta_id, p_produto_id, p_revisao_oferta, p_revisao_produto) <> 'ACEITE'
     or not prototipo_testes.sao_da_conta(v_user_id, p_oferta_id, p_produto_id) then
    return query select 'PAR_RECUSADO'::text, null::bigint, null::timestamptz;
    return;
  end if;

  insert into prototipo_testes.decisoes_experimentais (user_id, chave_idempotencia, oferta_id, produto_id, revisao_oferta, revisao_produto)
  values (v_user_id, p_chave, p_oferta_id, p_produto_id, p_revisao_oferta, p_revisao_produto)
  returning * into v_decisao;
  return query select 'GRAVADA'::text, v_decisao.id, v_decisao.criada_em;
end;
$$;

-- Só a função grava. Cada conta lê apenas as suas decisões.
grant usage on schema prototipo_testes to prototipo_dono;
alter table prototipo_testes.contas owner to prototipo_dono;
alter table prototipo_testes.decisoes_experimentais owner to prototipo_dono;
alter function prototipo_testes.quem_sou() owner to prototipo_dono;
alter function prototipo_testes.sao_da_conta(uuid, text, text) owner to prototipo_dono;
revoke all on function prototipo_testes.quem_sou() from public;
revoke all on function prototipo_testes.sao_da_conta(uuid, text, text) from public;
grant execute on function prototipo_testes.quem_sou() to prototipo_app;
alter table prototipo_testes.decisoes_experimentais enable row level security;
create policy "Cada conta lê as suas decisões" on prototipo_testes.decisoes_experimentais
  for select using (user_id = (select prototipo_testes.quem_sou()));
alter function prototipo_testes.decidir_experimental(text, text, text, bigint, bigint) owner to prototipo_dono;
revoke all on function prototipo_testes.decidir_experimental(text, text, text, bigint, bigint) from public;
grant execute on function prototipo_testes.decidir_experimental(text, text, text, bigint, bigint) to prototipo_app;
grant select on prototipo_testes.decisoes_experimentais to prototipo_app;

-- Apoio aos testes: falha ou demora entre a validação e a gravação, conforme a chave.
create function prototipo_testes.interferir() returns trigger language plpgsql as $$
begin
  if new.chave_idempotencia like 'falha%' then raise exception 'falha forçada' using errcode = 'P0044'; end if;
  if new.chave_idempotencia like 'pausa%' then perform pg_sleep(1); end if;
  return new;
end;
$$;
create trigger interferir before insert on prototipo_testes.decisoes_experimentais
  for each row execute function prototipo_testes.interferir();

-- Pedido com o par tal como está AGORA (o que o utilizador viu).
create function prototipo_testes.pedido(p_chave text, p_oferta text) returns text language sql as $$
  select format('select resultado from prototipo_testes.decidir_experimental(%L, %L, %L, %s, %s)',
                p_chave, o.id, p.id, o.revisao_material, p.revisao_material)
    from prototipo.ofertas o join prototipo.produtos p on p.id = o.produto_id where o.id = p_oferta;
$$;

-- Executa o pedido e confere o resultado e quantas decisões ficam com a chave.
create function prototipo_testes.decidir(p_teste text, p_pedido text, p_esperado text, p_chave text, p_decisoes bigint) returns void
language plpgsql as $$
declare
  v_resultado text;
begin
  execute p_pedido into v_resultado;
  perform prototipo_testes.igual(p_teste, v_resultado, p_esperado);
  perform prototipo_testes.igual(p_teste || ': decisões gravadas',
    (select count(*) from prototipo_testes.decisoes_experimentais where chave_idempotencia = p_chave), p_decisoes);
end;
$$;

create function prototipo_testes.decisoes(p_chave text) returns bigint language sql as
$$ select count(*) from prototipo_testes.decisoes_experimentais where chave_idempotencia = p_chave $$;

set session authorization prototipo_app;
select prototipo_testes.criar_produto('dp1');
select prototipo_testes.criar_produto('dp2');
select prototipo_testes.criar('d1');
update prototipo.ofertas set produto_id = 'dp1' where id = 'd1';

-- Atomicidade
select prototipo_testes.fotografia() as foto \gset
select prototipo_testes.pedido('a01', 'd1') as pedido \gset
select prototipo_testes.decidir('A01 par atual', :'pedido', 'GRAVADA', 'a01', 1);
select prototipo_testes.igual('A01 gravou exatamente o par visto', (select row(oferta_id, produto_id, revisao_oferta, revisao_produto)::text
    from prototipo_testes.decisoes_experimentais where chave_idempotencia = 'a01'),
  row('d1'::text, 'dp1'::text, prototipo_testes.revisao('d1'), prototipo_testes.revisao_produto('dp1'))::text);
select prototipo_testes.igual('A01 não altera ofertas, produtos nem contadores', prototipo_testes.fotografia(), :'foto');

select prototipo_testes.pedido('a02', 'd1') as pedido \gset
update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'd1';
select prototipo_testes.decidir('A02 oferta desatualizada', :'pedido', 'PAR_RECUSADO', 'a02', 0);

select prototipo_testes.pedido('a03', 'd1') as pedido \gset
update prototipo.produtos set preco_venda = preco_venda + 1 where id = 'dp1';
select prototipo_testes.decidir('A03 produto desatualizado', :'pedido', 'PAR_RECUSADO', 'a03', 0);

select prototipo_testes.pedido('a04', 'd1') as pedido \gset
update prototipo.ofertas set produto_id = 'dp2' where id = 'd1';
select prototipo_testes.decidir('A04 produto da oferta trocado', :'pedido', 'PAR_RECUSADO', 'a04', 0);

select prototipo_testes.pedido('a05', 'd1') as pedido \gset
begin;
select prototipo_testes.decidir('A05 antes do rollback', :'pedido', 'GRAVADA', 'a05', 1);
rollback;
select prototipo_testes.igual('A05 depois do rollback: nada gravado', prototipo_testes.decisoes('a05'), 0::bigint);
select prototipo_testes.decidir('A05 a mesma chave volta a poder ser usada', :'pedido', 'GRAVADA', 'a05', 1);

select prototipo_testes.recusa('A06 falha entre a validação e a gravação', prototipo_testes.pedido('falha-a06', 'd1'), 'P0044');
select prototipo_testes.igual('A06 nada gravado', prototipo_testes.decisoes('falha-a06'), 0::bigint);

select prototipo_testes.pedido('a07', 'd1') as pedido \gset
update prototipo.ofertas set promessa = 'B' where id = 'd1';
update prototipo.ofertas set promessa = 'Promessa A' where id = 'd1';
select prototipo_testes.decidir('A07 A → B → A', :'pedido', 'PAR_RECUSADO', 'a07', 0);

select prototipo_testes.pedido('a08', 'd1') as pedido \gset
update prototipo.ofertas set whatsapp = '244900000008' where id = 'd1';
update prototipo.produtos set estado = 'escalar', custo_produto = 2 where id = 'dp2';
select prototipo_testes.decidir('A08 alteração não material', :'pedido', 'GRAVADA', 'a08', 1);

select prototipo_testes.recusa('A09 gravar sem passar pela função',
  $$insert into prototipo_testes.decisoes_experimentais (chave_idempotencia, oferta_id, produto_id, revisao_oferta, revisao_produto) values ('x', 'd1', 'dp2', 1, 1)$$, '42501');
select prototipo_testes.recusa('A09 alterar uma decisão', $$update prototipo_testes.decisoes_experimentais set revisao_oferta = 99$$, '42501');
select prototipo_testes.recusa('A09 apagar decisões', $$delete from prototipo_testes.decisoes_experimentais$$, '42501');
select prototipo_testes.recusa('A10 chave nula',
  $$select prototipo_testes.decidir_experimental(null, 'd1', 'dp2', prototipo_testes.revisao('d1'), prototipo_testes.revisao_produto('dp2'))$$, '23502');
select prototipo_testes.recusa('A10 chave vazia', prototipo_testes.pedido(' ', 'd1'), '23514');

-- Idempotência
select prototipo_testes.pedido('d01', 'd1') as pedido \gset
select prototipo_testes.decidir('D01 primeiro pedido', :'pedido', 'GRAVADA', 'd01', 1);
select row(d.*)::text as registo from prototipo_testes.decisoes_experimentais d where chave_idempotencia = 'd01' \gset
select prototipo_testes.decidir('D01 o mesmo pedido outra vez', :'pedido', 'REPETIDA', 'd01', 1);
select prototipo_testes.igual('D01 devolve o id e a data da decisão gravada',
  (select row(r.decisao_id, r.decidida_em)::text from prototipo_testes.decidir_experimental('d01', 'd1', 'dp2', prototipo_testes.revisao('d1'), prototipo_testes.revisao_produto('dp2')) r),
  (select row(id, criada_em)::text from prototipo_testes.decisoes_experimentais where chave_idempotencia = 'd01'));

-- Um parâmetro diferente de cada vez.
select prototipo_testes.igual('D02 mesma chave, ' || caso, (select resultado from prototipo_testes.decidir_experimental('d01', o, p, ro, rp)), 'CHAVE_REUTILIZADA'::text)
  from (select prototipo_testes.revisao('d1') as r, prototipo_testes.revisao_produto('dp2') as q) atual,
  lateral (values ('outra oferta', 'v2', 'dp2', r, q), ('outro produto', 'd1', 'dp1', r, q), ('outra revisão da oferta', 'd1', 'dp2', r + 1, q),
                  ('outra revisão do produto', 'd1', 'dp2', r, q + 1), ('parâmetro nulo', 'd1', 'dp2', r, null)) as c(caso, o, p, ro, rp);
select prototipo_testes.igual('D02 a decisão original não mudou',
  (select row(d.*)::text from prototipo_testes.decisoes_experimentais d where chave_idempotencia = 'd01'), :'registo');

update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'd1';
select prototipo_testes.decidir('D05 pedido já gravado, depois de uma alteração material: histórico', :'pedido', 'REPETIDA', 'd01', 1);
select prototipo_testes.igual('D05 o par desse registo já não é válido',
  (select prototipo.validar_par_revisoes(oferta_id, produto_id, revisao_oferta, revisao_produto)
     from prototipo_testes.decisoes_experimentais where chave_idempotencia = 'd01'), 'RECUSADO'::text);
select prototipo_testes.decidir('D06 pedido novo com o par antigo', replace(:'pedido', quote_literal('d01'), quote_literal('d06')), 'PAR_RECUSADO', 'd06', 0);
reset session authorization;

-- Concorrência: 'a' começa (e, se for um pedido, tem de dar p_resultado), 'b' espera, 'a' termina com p_fim.
create function prototipo_testes.cruzar(p_teste text, p_primeira text, p_resultado text, p_fim text, p_segunda text)
returns text language plpgsql as $$
declare
  v_pid integer;
  v_resultado text;
begin
  select pid into v_pid from public.dblink('b', 'select pg_backend_pid()') as t(pid integer);
  perform public.dblink_exec('a', 'begin');
  if p_primeira like 'select %' then
    select r into v_resultado from public.dblink('a', p_primeira) as t(r text);
  else
    v_resultado := public.dblink_exec('a', p_primeira);
  end if;
  perform prototipo_testes.igual(p_teste || ': o primeiro', v_resultado, p_resultado);
  perform public.dblink_send_query('b', p_segunda);
  perform prototipo_testes.igual(p_teste || ': o segundo espera', prototipo_testes.esperar_bloqueio(v_pid), true);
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
select sum(deadlocks) as deadlocks from pg_stat_database where datname = current_database() \gset

select prototipo_testes.pedido('d03', 'd1') as pedido \gset
select prototipo_testes.igual('D03 dois pedidos iguais ao mesmo tempo',
  prototipo_testes.cruzar('D03', :'pedido', 'GRAVADA', 'commit', :'pedido'), 'REPETIDA'::text);
select prototipo_testes.igual('D03 uma só decisão', prototipo_testes.decisoes('d03'), 1::bigint);

select prototipo_testes.igual('D04 mesma chave, dados diferentes, ao mesmo tempo', prototipo_testes.cruzar('D04', prototipo_testes.pedido('d04', 'd1'),
  'GRAVADA', 'commit', prototipo_testes.pedido('d04', 'v2')), 'CHAVE_REUTILIZADA'::text);
select prototipo_testes.igual('D04 ficou só a primeira', (select string_agg(oferta_id, ',') from prototipo_testes.decisoes_experimentais where chave_idempotencia = 'd04'), 'd1'::text);

select prototipo_testes.pedido('d07', 'd1') as pedido \gset
select prototipo_testes.igual('D07 o primeiro é desfeito: o segundo valida e grava',
  prototipo_testes.cruzar('D07', :'pedido', 'GRAVADA', 'rollback', :'pedido'), 'GRAVADA'::text);
select prototipo_testes.igual('D07 uma só decisão', prototipo_testes.decisoes('d07'), 1::bigint);

select prototipo_testes.pedido('d08', 'd1') as pedido \gset
select public.dblink_exec('a', 'begin');
select * from public.dblink('a', :'pedido') as t(r text);
select prototipo_testes.igual('D08 a chave não fica livre em 2 s', (select r from public.dblink('b', :'pedido') as t(r text)), 'CHAVE_OCUPADA'::text);
select public.dblink_exec('a', 'commit');
select prototipo_testes.igual('D08 repetir depois', (select r from public.dblink('b', :'pedido') as t(r text)), 'REPETIDA'::text);

select prototipo_testes.igual('DC01 oferta em alteração antes da decisão', prototipo_testes.cruzar('DC01',
  $$update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'd1'$$, 'UPDATE 1', 'commit', prototipo_testes.pedido('dc01', 'd1')), 'PAR_RECUSADO'::text);

select prototipo_testes.revisao('d1') as antes \gset
select prototipo_testes.igual('DC02 decisão primeiro, edição da oferta depois', prototipo_testes.cruzar('DC02',
  prototipo_testes.pedido('dc02', 'd1'), 'GRAVADA', 'commit', $$update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'd1'$$), 'UPDATE 1'::text);
select prototipo_testes.igual('DC02 gravada a revisão vista e só depois somada a edição',
  (select revisao_oferta || ' ' || prototipo_testes.revisao('d1') from prototipo_testes.decisoes_experimentais where chave_idempotencia = 'dc02'), :antes || ' ' || (:antes + 1));

select prototipo_testes.igual('DC03 produto em alteração antes da decisão', prototipo_testes.cruzar('DC03',
  $$update prototipo.produtos set preco_venda = preco_venda + 1 where id = 'dp2'$$, 'UPDATE 1', 'commit', prototipo_testes.pedido('dc03', 'd1')), 'PAR_RECUSADO'::text);

select prototipo_testes.igual('DC04 troca de produto antes da decisão', prototipo_testes.cruzar('DC04',
  $$update prototipo.ofertas set produto_id = 'dp1' where id = 'd1'$$, 'UPDATE 1', 'commit', prototipo_testes.pedido('dc04', 'd1')), 'PAR_RECUSADO'::text);
select prototipo_testes.igual('DC04 decisão primeiro, troca depois', prototipo_testes.cruzar('DC04 inverso',
  prototipo_testes.pedido('dc04-inverso', 'd1'), 'GRAVADA', 'commit', $$update prototipo.ofertas set produto_id = 'dp2' where id = 'd1'$$), 'UPDATE 1'::text);
select prototipo_testes.igual('DC04 gravado o produto que estava associado',
  (select produto_id from prototipo_testes.decisoes_experimentais where chave_idempotencia = 'dc04-inverso'), 'dp1'::text);

select prototipo_testes.igual('DC05 edição desfeita', prototipo_testes.cruzar('DC05',
  $$update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'd1'$$, 'UPDATE 1', 'rollback', prototipo_testes.pedido('dc05', 'd1')), 'GRAVADA'::text);

select prototipo_testes.igual('DC01, DC03 e DC04: nada gravado pelos pedidos recusados',
  (select count(*) from prototipo_testes.decisoes_experimentais where chave_idempotencia in ('dc01', 'dc03', 'dc04')), 0::bigint);

-- A edição chega no intervalo entre validar e gravar: tem de esperar pela decisão.
create function prototipo_testes.no_intervalo() returns void language plpgsql as $$
declare
  v_pid integer;
  v_antes bigint := prototipo_testes.revisao('d1');
begin
  select pid into v_pid from public.dblink('b', 'select pg_backend_pid()') as t(pid integer);
  perform public.dblink_send_query('a', prototipo_testes.pedido('pausa-dc07', 'd1'));
  perform pg_sleep(0.3);
  perform public.dblink_send_query('b', $q$update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'd1'$q$);
  perform prototipo_testes.igual('DC07 edição entre a validação e a gravação: espera', prototipo_testes.esperar_bloqueio(v_pid), true);
  perform prototipo_testes.igual('DC07 a decisão é gravada', (select r from public.dblink_get_result('a') as t(r text)), 'GRAVADA'::text);
  perform prototipo_testes.igual('DC07 a edição passa depois', (select r from public.dblink_get_result('b') as t(r text)), 'UPDATE 1'::text);
  perform * from public.dblink_get_result('a', false) as t(r text);
  perform * from public.dblink_get_result('b', false) as t(r text);
  perform prototipo_testes.igual('DC07 gravada a revisão vista',
    (select revisao_oferta from prototipo_testes.decisoes_experimentais where chave_idempotencia = 'pausa-dc07'), v_antes);
end;
$$;
select prototipo_testes.no_intervalo();

-- `repeatable read`: a leitura antiga não vê a decisão já gravada. Falha pelo UNIQUE, sem duplicar.
select prototipo_testes.pedido('dc08', 'd1') as pedido \gset
select public.dblink_exec('b', 'begin isolation level repeatable read');
select * from public.dblink('b', 'select count(*) from prototipo.ofertas') as t(n bigint);
select * from public.dblink('a', :'pedido') as t(r text);
select prototipo_testes.recusa('DC08 repeatable read com a chave já gravada', format('select * from public.dblink(''b'', %L) as t(r text)', :'pedido'), '23505');
select public.dblink_exec('b', 'rollback');
select prototipo_testes.igual('DC08 uma só decisão', prototipo_testes.decisoes('dc08'), 1::bigint);

-- DC06: 6 ligações independentes, 30 chaves, o mesmo pedido enviado por todas ao mesmo tempo.
create table prototipo_testes.respostas (chave text, resultado text);
create function prototipo_testes.repetir() returns void language plpgsql as $$
declare
  v_chave text;
begin
  for l in 1..6 loop perform prototipo_testes.ligar('r' || l); end loop;
  for i in 1..30 loop
    v_chave := 'dc06-' || i;
    for l in 1..6 loop perform public.dblink_send_query('r' || l, prototipo_testes.pedido(v_chave, 'd1')); end loop;
    for l in 1..6 loop
      insert into prototipo_testes.respostas select v_chave, r from public.dblink_get_result('r' || l) as t(r text);
      perform * from public.dblink_get_result('r' || l) as t(r text);
    end loop;
  end loop;
  for l in 1..6 loop perform public.dblink_disconnect('r' || l); end loop;
end;
$$;
select prototipo_testes.repetir();
select prototipo_testes.igual('DC06 180 pedidos: uma gravação e 5 repetições por chave',
  (select string_agg(resultado || ' ' || n, ', ' order by resultado) from (select resultado, count(*) n from prototipo_testes.respostas group by 1) r), 'GRAVADA 30, REPETIDA 150'::text);
select prototipo_testes.igual('DC06 30 decisões, uma por chave',
  (select count(*) || ' ' || count(distinct chave_idempotencia) from prototipo_testes.decisoes_experimentais where chave_idempotencia like 'dc06-%'), '30 30'::text);

select public.dblink_disconnect('a');
select public.dblink_disconnect('b');
select pg_sleep(0.2);
select prototipo_testes.igual('DC nenhum bloqueio mútuo em toda a secção',
  (select sum(deadlocks) from pg_stat_database where datname = current_database()), :deadlocks::numeric);

-- ===========================================================================
-- MVP-1C-D46: isolamento por utilizador
-- ===========================================================================
-- Papéis de duas contas e de uma ligação sem conta. Herdam as permissões da aplicação, mas não podem passar a
-- ser esse papel (`set false`). O RLS abaixo imita as regras do projeto; não valida o RLS do Supabase.
do $$
declare
  v_papel text;
begin
  foreach v_papel in array array['prototipo_ana', 'prototipo_rui', 'prototipo_sem_conta'] loop
    if not exists (select 1 from pg_roles where rolname = v_papel) then
      execute format('create role %I login', v_papel);
      execute format('grant prototipo_app to %I with inherit true, set false', v_papel);
    end if;
  end loop;
end;
$$;

alter table prototipo.produtos enable row level security;
alter table prototipo.ofertas enable row level security;
create policy dono on prototipo.produtos
  using (user_id = (select prototipo_testes.quem_sou())) with check (user_id = (select prototipo_testes.quem_sou()));
create policy dono on prototipo.ofertas
  using (user_id = (select prototipo_testes.quem_sou()))
  with check (user_id = (select prototipo_testes.quem_sou())
    and exists (select 1 from prototipo.produtos p where p.id = produto_id and p.user_id = (select prototipo_testes.quem_sou())));

-- Ligação aberta de raiz com o papel: a sessão nunca foi de administrador.
create function prototipo_testes.ligar_como(p_nome text, p_papel text) returns void language plpgsql as $$
begin
  perform public.dblink_connect(p_nome, format('host=%s port=%s dbname=%s user=%s',
    split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port'), current_database(), p_papel));
  perform public.dblink_exec(p_nome, $q$set statement_timeout = '20s'$q$);
end;
$$;

-- Executa numa ligação e devolve a primeira coluna (ou 'UPDATE n').
create function prototipo_testes.em(p_ligacao text, p_sql text) returns text language sql as
$$ select r from public.dblink(p_ligacao, p_sql) as t(r text) $$;

create function prototipo_testes.recusa_em(p_teste text, p_ligacao text, p_sql text, p_codigo text) returns void language sql as
$$ select prototipo_testes.recusa(p_teste, format('select prototipo_testes.em(%L, %L)', p_ligacao, p_sql), p_codigo) $$;

-- Pedido que devolve a resposta inteira, para comparar tudo o que quem pede consegue ver.
create function prototipo_testes.resposta(p_chave text, p_oferta text, p_produto text, p_ro bigint default 1, p_rp bigint default 1)
returns text language sql as $$
  select format('select row(d.*)::text from prototipo_testes.decidir_experimental(%L, %L, %L, %s, %s) d', p_chave, p_oferta, p_produto, p_ro, p_rp)
$$;

create function prototipo_testes.decisoes_de(p_papel name, p_chave text) returns bigint language sql as $$
  select count(*) from prototipo_testes.decisoes_experimentais d join prototipo_testes.contas c using (user_id)
   where c.papel = p_papel and d.chave_idempotencia = p_chave;
$$;

select prototipo_testes.criar_produto(id) from unnest(array['mp_ana', 'mp_rui']) id;
select prototipo_testes.criar(id) from unnest(array['m_ana', 'm_rui', 'm_mista', 'm_passa']) id;
update prototipo.produtos p set user_id = c.user_id from prototipo_testes.contas c where p.id = replace(c.papel, 'prototipo_', 'mp_');
update prototipo.ofertas o set user_id = c.user_id, produto_id = replace(c.papel, 'prototipo_', 'mp_')
  from prototipo_testes.contas c where o.id = replace(c.papel, 'prototipo_', 'm_');
update prototipo.ofertas set user_id = '00000000-0000-0000-0000-00000000000a', produto_id = 'mp_ana' where id = 'm_passa';
-- Oferta da Ana num produto do Rui: a aplicação não a deixa criar; aqui é posta pelo administrador.
update prototipo.ofertas set user_id = '00000000-0000-0000-0000-00000000000a', produto_id = 'mp_rui' where id = 'm_mista';

select prototipo_testes.ligar_como('a', 'prototipo_ana');
select prototipo_testes.ligar_como('b', 'prototipo_ana');
select prototipo_testes.ligar_como('rui', 'prototipo_rui');
select prototipo_testes.ligar_como('nada', 'prototipo_sem_conta');
select prototipo_testes.ligar_como('admin', session_user::text);
select sum(deadlocks) as deadlocks from pg_stat_database where datname = current_database() \gset

select prototipo_testes.igual('U00 cada ligação tem a sua conta',
  (select string_agg(coalesce(right(prototipo_testes.em(l, 'select prototipo_testes.quem_sou()'), 1), '-'), '' order by n) from unnest(array['a', 'rui', 'nada']) with ordinality u(l, n)), 'ab-'::text);

select prototipo_testes.igual('U01 Ana decide', prototipo_testes.em('a', prototipo_testes.pedido('u01', 'm_ana')), 'GRAVADA'::text);
select prototipo_testes.igual('U01 Rui decide com a mesma chave', prototipo_testes.em('rui', prototipo_testes.pedido('u01', 'm_rui')), 'GRAVADA'::text);
select prototipo_testes.igual('U01 duas decisões, cada uma com a oferta do seu dono',
  (select string_agg(right(user_id::text, 1) || ':' || oferta_id, ' ' order by user_id) from prototipo_testes.decisoes_experimentais where chave_idempotencia = 'u01'), 'a:m_ana b:m_rui'::text);

select prototipo_testes.igual('U02 Ana usa a oferta e o produto do Rui, com as revisões certas',
  prototipo_testes.em('a', prototipo_testes.pedido('u02', 'm_rui')), 'PAR_RECUSADO'::text);
select prototipo_testes.igual('U03 oferta da Ana, produto do Rui, associação e revisões certas',
  prototipo_testes.em('a', prototipo_testes.pedido('u03', 'm_mista')), 'PAR_RECUSADO'::text);
select prototipo_testes.igual('U03 oferta do Rui, produto da Ana', prototipo_testes.em('a', prototipo_testes.resposta('u03', 'm_rui', 'mp_ana')), '(PAR_RECUSADO,,)'::text);
select prototipo_testes.igual('U02 e U03 nada gravado',
  (select count(*) from prototipo_testes.decisoes_experimentais where chave_idempotencia in ('u02', 'u03')), 0::bigint);

select prototipo_testes.igual('U04 oferta de outra conta = oferta inexistente (resposta inteira)',
  prototipo_testes.em('a', prototipo_testes.resposta('u04', 'm_rui', 'mp_ana')), prototipo_testes.em('a', prototipo_testes.resposta('u04', 'não-existe', 'mp_ana')));
select prototipo_testes.igual('U05 produto de outra conta = produto inexistente (resposta inteira)',
  prototipo_testes.em('a', prototipo_testes.resposta('u05', 'm_ana', 'mp_rui')), prototipo_testes.em('a', prototipo_testes.resposta('u05', 'm_ana', 'não-existe')));
-- A demora também não pode denunciar: com as linhas do Rui ocupadas, a Ana não espera por elas.
select public.dblink_exec('rui', 'begin');
select public.dblink_exec('rui', $$update prototipo.ofertas set preco_oferta = preco_oferta + 1 where id = 'm_rui'$$);
select public.dblink_exec('rui', $$update prototipo.produtos set preco_venda = preco_venda + 1 where id = 'mp_rui'$$);
select public.dblink_exec('a', $$set statement_timeout = '1s'$$);
select prototipo_testes.igual('U04 oferta ocupada de outra conta: recusa sem esperar', prototipo_testes.em('a', prototipo_testes.pedido('u04', 'm_rui')), 'PAR_RECUSADO'::text);
select prototipo_testes.igual('U05 produto ocupado de outra conta: recusa sem esperar', prototipo_testes.em('a', prototipo_testes.pedido('u05', 'm_mista')), 'PAR_RECUSADO'::text);
select public.dblink_exec('a', $$set statement_timeout = '20s'$$);
select public.dblink_exec('rui', 'rollback');

select prototipo_testes.igual('U06 sem identidade', prototipo_testes.em('nada', prototipo_testes.resposta('u06', 'm_ana', 'mp_ana')), '(SEM_IDENTIDADE,,)'::text);
select prototipo_testes.igual('U04 a U06 nada gravado',
  (select count(*) from prototipo_testes.decisoes_experimentais where chave_idempotencia in ('u04', 'u05', 'u06')), 0::bigint);

select prototipo_testes.igual('U07 Rui repete o pedido da Ana, com a chave e os dados dela',
  prototipo_testes.em('rui', prototipo_testes.resposta('u07', 'm_ana', 'mp_ana', prototipo_testes.revisao('m_ana'), prototipo_testes.revisao_produto('mp_ana'))), '(PAR_RECUSADO,,)'::text)
  from (select prototipo_testes.igual('U07 Ana decide primeiro', prototipo_testes.em('a', prototipo_testes.pedido('u07', 'm_ana')), 'GRAVADA'::text)) x;
select prototipo_testes.igual('U07 cada um recebe o id da sua decisão ao repetir a chave u01',
  (select string_agg(prototipo_testes.em(l, replace(prototipo_testes.pedido('u01', o), 'select resultado', 'select resultado || decisao_id')), ' ' order by l)
     from (values ('a', 'm_ana'), ('rui', 'm_rui')) v(l, o)),
  (select string_agg('REPETIDA' || id, ' ' order by user_id) from prototipo_testes.decisoes_experimentais where chave_idempotencia = 'u01'));

select public.dblink_exec('a', 'begin');
select prototipo_testes.igual('U08 Ana decide e deixa a transação aberta', prototipo_testes.em('a', prototipo_testes.pedido('u08', 'm_ana')), 'GRAVADA'::text);
select public.dblink_exec('rui', $$set statement_timeout = '1s'$$);
select prototipo_testes.igual('U08 Rui usa a mesma chave sem esperar', prototipo_testes.em('rui', prototipo_testes.pedido('u08', 'm_rui')), 'GRAVADA'::text);
select public.dblink_exec('rui', $$set statement_timeout = '20s'$$);
select public.dblink_exec('a', 'commit');

-- U09: tentativas de falsificar a identidade, a partir de uma ligação da Ana.
select prototipo_testes.recusa_em('U09 passar a ser o Rui (session authorization)', 'a', 'set session authorization prototipo_rui', '42501');
select prototipo_testes.recusa_em('U09 assumir o papel ' || papel, 'a', 'set role ' || papel, '42501')
  from unnest(array['prototipo_rui', 'prototipo_app', 'prototipo_dono', session_user::text]) papel;
select prototipo_testes.recusa_em('U09 abrir uma ligação como o Rui dentro da base', 'a', format('select public.dblink_connect(%L)',
  format('host=%s port=%s dbname=%s user=prototipo_rui', split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port'), current_database())), '2F003');
select prototipo_testes.recusa_em('U09 mudar a tabela de contas', 'a', $$update prototipo_testes.contas set user_id = '00000000-0000-0000-0000-00000000000b' where papel = 'prototipo_ana'$$, '42501');
select prototipo_testes.recusa_em('U09 ler a tabela de contas', 'a', 'select user_id from prototipo_testes.contas', '42501');
select prototipo_testes.recusa_em('U09 trocar a função de identidade', 'a',
  $$create or replace function prototipo_testes.quem_sou() returns uuid language sql as 'select null::uuid'$$, '42501');
select prototipo_testes.recusa_em('U09 mudar o nome do próprio papel', 'a', 'alter role prototipo_ana rename to outra', '0A000');
select prototipo_testes.recusa_em('U09 mudar o nome do papel do Rui', 'a', 'alter role prototipo_rui rename to outro', '42501');
select prototipo_testes.em('a', $$select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false)$$);
select prototipo_testes.em('a', $$select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', false)$$);
select prototipo_testes.igual('U09 variáveis de sessão não mudam a identidade', right(prototipo_testes.em('a', 'select prototipo_testes.quem_sou()'), 1), 'a'::text);
select prototipo_testes.igual('U09 depois de tudo, a Ana continua sem poder decidir pelo Rui', prototipo_testes.em('a', prototipo_testes.pedido('u09', 'm_rui')), 'PAR_RECUSADO'::text);

select prototipo_testes.pedido('u10', 'm_ana') as pedido \gset
select prototipo_testes.igual('U10 a Ana envia o mesmo pedido por duas ligações', prototipo_testes.cruzar('U10', :'pedido', 'GRAVADA', 'commit', :'pedido'), 'REPETIDA'::text);
select prototipo_testes.igual('U10 uma só decisão', prototipo_testes.decisoes_de('prototipo_ana', 'u10'), 1::bigint);

-- A oferta muda de dono enquanto a Ana espera por ela. O dono não é material: o par continua igual.
create function prototipo_testes.mudar_de_dono() returns text language plpgsql as $$
declare
  v_pid integer := prototipo_testes.em('a', 'select pg_backend_pid()');
  v_resultado text;
begin
  perform public.dblink_exec('admin', 'begin');
  perform public.dblink_exec('admin', $q$update prototipo.ofertas set user_id = '00000000-0000-0000-0000-00000000000b' where id = 'm_passa'$q$);
  perform public.dblink_send_query('a', prototipo_testes.pedido('u11', 'm_passa'));
  perform prototipo_testes.igual('U11 a Ana espera pela sua oferta', prototipo_testes.esperar_bloqueio(v_pid), true);
  perform public.dblink_exec('admin', 'commit');
  select r into v_resultado from public.dblink_get_result('a') as t(r text);
  perform * from public.dblink_get_result('a') as t(r text);
  return v_resultado;
end;
$$;
select prototipo_testes.igual('U11 a oferta mudou de dono durante a espera', prototipo_testes.mudar_de_dono(), 'PAR_RECUSADO'::text);

-- Permissões do papel comum
select prototipo_testes.recusa_em('U12 dar a sua oferta a outra conta', 'a', $$update prototipo.ofertas set user_id = '00000000-0000-0000-0000-00000000000b' where id = 'm_ana'$$, '42501');
select prototipo_testes.recusa_em('U12 dar o seu produto a outra conta', 'a', $$update prototipo.produtos set user_id = '00000000-0000-0000-0000-00000000000b' where id = 'mp_ana'$$, '42501');
select prototipo_testes.recusa_em('U12 ligar a sua oferta a um produto alheio', 'a', $$update prototipo.ofertas set produto_id = 'mp_rui' where id = 'm_ana'$$, '42501');
select prototipo_testes.igual('U12 ficar com a oferta ou o produto de outra conta',
  prototipo_testes.em('a', $$update prototipo.ofertas set user_id = prototipo_testes.quem_sou() where id = 'm_rui'$$) || ' ' ||
  prototipo_testes.em('a', $$update prototipo.produtos set user_id = prototipo_testes.quem_sou() where id = 'mp_rui'$$), 'UPDATE 0 UPDATE 0'::text);
select prototipo_testes.recusa_em('U12 mudar o dono de uma decisão', 'a', 'update prototipo_testes.decisoes_experimentais set user_id = prototipo_testes.quem_sou()', '42501');
select prototipo_testes.recusa_em('U12 gravar uma decisão em nome do Rui', 'a',
  $$insert into prototipo_testes.decisoes_experimentais (user_id, chave_idempotencia, oferta_id, produto_id, revisao_oferta, revisao_produto) values ('00000000-0000-0000-0000-00000000000b', 'x', 'm_rui', 'mp_rui', 1, 1)$$, '42501');
select prototipo_testes.recusa_em('U12 desligar o RLS das decisões', 'a', 'alter table prototipo_testes.decisoes_experimentais disable row level security', '42501');
select prototipo_testes.recusa_em('U12 substituir a função de decisão', 'a',
  $$create or replace function prototipo_testes.decidir_experimental(p_chave text, p_oferta_id text, p_produto_id text, p_revisao_oferta bigint, p_revisao_produto bigint) returns table (resultado text, decisao_id bigint, decidida_em timestamptz) language sql as 'select null::text, null::bigint, null::timestamptz'$$, '42501');
select prototipo_testes.recusa_em('U12 mudar a função de decisão', 'a', 'alter function prototipo_testes.decidir_experimental(text, text, text, bigint, bigint) security invoker', '42501');
select prototipo_testes.recusa_em('U12 consultar a titularidade de terceiros pela função interna', 'a',
  $$select prototipo_testes.sao_da_conta('00000000-0000-0000-0000-00000000000b', 'm_rui', 'mp_rui')$$, '42501');
select prototipo_testes.igual('U12 cada conta só lê as suas decisões, e sem conta não se lê nada',
  (select string_agg(prototipo_testes.em(l, $q$select coalesce(string_agg(distinct right(user_id::text, 1), ''), '-') from prototipo_testes.decisoes_experimentais$q$), ' ' order by n)
     from unnest(array['a', 'rui', 'nada']) with ordinality u(l, n)), 'a b -'::text);

select public.dblink_disconnect(l) from unnest(array['a', 'b', 'rui', 'nada', 'admin']) l;
select pg_sleep(0.2);
select prototipo_testes.igual('U nenhuma decisão sobre oferta ou produto de outra conta',
  (select count(*) from prototipo_testes.decisoes_experimentais d join prototipo.ofertas o on o.id = d.oferta_id join prototipo.produtos p on p.id = d.produto_id
    where d.user_id <> o.user_id or d.user_id <> p.user_id), 0::bigint);
select prototipo_testes.igual('U nenhum bloqueio mútuo em toda a secção',
  (select sum(deadlocks) from pg_stat_database where datname = current_database()), :deadlocks::numeric);

drop policy dono on prototipo.ofertas;
drop policy dono on prototipo.produtos;
alter table prototipo.ofertas disable row level security;
alter table prototipo.produtos disable row level security;

-- Repõe a tabela como contador.sql a criou, para se poder repetir.
alter table prototipo.ofertas drop constraint ensaio_produto_fk;

\echo TODOS OS TESTES PASSARAM
