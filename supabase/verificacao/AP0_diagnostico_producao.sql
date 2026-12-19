-- VendaFlow AI · Etapa A em produção · AP.0 Diagnóstico (SÓ LEITURA)
--
-- Onde correr: SQL Editor do projeto de PRODUÇÃO ("PRO / vendaflow"). Também corre em testes.
-- O que faz: lê o catálogo (histórico de migrações, tabelas, RLS, permissões, políticas,
-- funções, triggers, colunas e estados de `execucoes`) e conta linhas. Não altera nada:
-- a única escrita é numa tabela temporária da própria sessão, que desaparece no fim.
-- Não mostra emails, chaves nem conteúdos; só nomes de objetos e contagens.
-- Resultado: uma tabela (secção, item, valor).

drop table if exists pg_temp.vf_ap0;
create temp table vf_ap0 (ordem serial, seccao text, item text, valor text);

do $vf$
declare
  rec record;
begin
  -- 1. Histórico de migrações registado no projeto
  begin
    for rec in execute
      'select version, coalesce(name, ''(sem nome)'') as name from supabase_migrations.schema_migrations order by version'
    loop
      insert into vf_ap0 (seccao, item, valor) values ('1 migracoes', rec.version, rec.name);
    end loop;
    if not found then
      insert into vf_ap0 (seccao, item, valor) values ('1 migracoes', '(vazio)', '0 registos');
    end if;
  exception when others then
    insert into vf_ap0 (seccao, item, valor) values ('1 migracoes', '(erro)', sqlstate || ': ' || sqlerrm);
  end;

  -- 2. Tabelas, RLS e linhas
  for rec in
    select t.nome,
           c.oid is not null as existe,
           coalesce(c.relrowsecurity, false) as rls
      from unnest(array['produtos','ofertas','execucoes','entregaveis','preferencias','marcas','execucoes_eventos']) as t(nome)
      left join pg_class c on c.relname = t.nome and c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
  loop
    insert into vf_ap0 (seccao, item, valor)
    values ('2 tabelas', rec.nome, case when rec.existe then 'existe; RLS=' || rec.rls else 'NAO EXISTE' end);
  end loop;

  -- 3. Permissões por papel (S/I/U/D/T) nas 6 tabelas
  for rec in
    select t.nome, r.papel
      from unnest(array['produtos','ofertas','execucoes','entregaveis','preferencias','marcas']) as t(nome)
      cross join unnest(array['anon','authenticated','service_role']) as r(papel)
     where to_regclass('public.' || t.nome) is not null
  loop
    insert into vf_ap0 (seccao, item, valor)
    values ('3 permissoes', rec.nome || ' / ' || rec.papel,
            'S=' || has_table_privilege(rec.papel, 'public.' || rec.nome, 'SELECT')
            || ' I=' || has_table_privilege(rec.papel, 'public.' || rec.nome, 'INSERT')
            || ' U=' || has_table_privilege(rec.papel, 'public.' || rec.nome, 'UPDATE')
            || ' D=' || has_table_privilege(rec.papel, 'public.' || rec.nome, 'DELETE')
            || ' T=' || has_table_privilege(rec.papel, 'public.' || rec.nome, 'TRUNCATE'));
  end loop;

  -- 4. Políticas por tabela
  for rec in
    select tablename, count(*) as n, string_agg(cmd, ',' order by cmd) as cmds
      from pg_policies where schemaname = 'public' group by tablename order by tablename
  loop
    insert into vf_ap0 (seccao, item, valor) values ('4 politicas', rec.tablename, rec.n || ' (' || rec.cmds || ')');
  end loop;
  insert into vf_ap0 (seccao, item, valor)
  select '4 politicas', 'TOTAL public', count(*)::text from pg_policies where schemaname = 'public';

  -- 5. Esquema privado e funções em public/privado
  insert into vf_ap0 (seccao, item, valor)
  values ('5 funcoes', 'esquema privado', case when to_regnamespace('privado') is null then 'NAO EXISTE' else 'existe' end);
  for rec in
    select n.nspname || '.' || p.proname as nome, p.prosecdef,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') as ex_auth,
           has_function_privilege('anon', p.oid, 'EXECUTE') as ex_anon
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'privado')
     order by 1
  loop
    insert into vf_ap0 (seccao, item, valor)
    values ('5 funcoes', rec.nome, 'definer=' || rec.prosecdef || ' exec_auth=' || rec.ex_auth || ' exec_anon=' || rec.ex_anon);
  end loop;

  -- 6. Triggers (não internos) nas tabelas de public
  for rec in
    select c.relname || ' / ' || t.tgname as nome
      from pg_trigger t join pg_class c on c.oid = t.tgrelid
     where not t.tgisinternal and c.relnamespace = 'public'::regnamespace
     order by 1
  loop
    insert into vf_ap0 (seccao, item, valor) values ('6 triggers', rec.nome, 'existe');
  end loop;
  if not found then
    insert into vf_ap0 (seccao, item, valor) values ('6 triggers', '(nenhum)', '0');
  end if;

  -- 7. execucoes: colunas, regra de estado, linhas por estado
  if to_regclass('public.execucoes') is not null then
    insert into vf_ap0 (seccao, item, valor)
    select '7 execucoes', 'colunas', string_agg(column_name, ',' order by ordinal_position)
      from information_schema.columns where table_schema = 'public' and table_name = 'execucoes';
    insert into vf_ap0 (seccao, item, valor)
    select '7 execucoes', 'check ' || conname, pg_get_constraintdef(oid)
      from pg_constraint
     where conrelid = 'public.execucoes'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%estado%';
    for rec in execute 'select estado, count(*) as n from public.execucoes group by estado order by estado'
    loop
      insert into vf_ap0 (seccao, item, valor) values ('7 execucoes', 'estado ' || rec.estado, rec.n::text);
    end loop;
    insert into vf_ap0 (seccao, item, valor)
    select '7 execucoes', 'total / utilizadores', count(*) || ' / ' || count(distinct user_id) from public.execucoes;
  end if;

  -- 8. Contagens gerais (sem conteúdo)
  insert into vf_ap0 (seccao, item, valor)
  select '8 contagens', 'auth.users', count(*)::text from auth.users;
  for rec in
    select t.nome from unnest(array['produtos','ofertas','entregaveis','preferencias','marcas']) as t(nome)
     where to_regclass('public.' || t.nome) is not null
  loop
    execute format('insert into vf_ap0 (seccao, item, valor) select %L, %L, count(*)::text from public.%I',
                   '8 contagens', rec.nome, rec.nome);
  end loop;
end
$vf$;

select seccao, item, valor from vf_ap0 order by ordem;
