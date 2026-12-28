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

\echo TODOS OS TESTES PASSARAM
