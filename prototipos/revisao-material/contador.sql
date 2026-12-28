-- VendaFlow AI · MVP-1C-D38 · PROTÓTIPO do contador de revisão material de ofertas
--
-- EXPERIMENTAL. Não é uma migração e não pode ser aplicado ao Supabase.
-- Só corre numa base local descartável chamada `vendaflow_prototipo` (ver README.md).
-- Apaga e recria os esquemas `prototipo` e `prototipo_testes` dessa base.

\set ON_ERROR_STOP on

begin;

-- ---------------------------------------------------------------------------
-- 0. Travão: recusa qualquer base que não seja a descartável
-- ---------------------------------------------------------------------------
do $$
begin
  if current_database() <> 'vendaflow_prototipo' then
    raise exception 'recusado: este protótipo só corre na base local vendaflow_prototipo';
  end if;
  if inet_server_addr() is not null then
    raise exception 'recusado: ligação por rede; use só o socket local';
  end if;
  if exists (select 1 from pg_namespace where nspname in ('auth', 'storage', 'supabase_migrations')) then
    raise exception 'recusado: esta base parece ser do Supabase';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. Papéis: dono da estrutura e utilizador da aplicação (faz de `authenticated`)
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'prototipo_dono') then
    create role prototipo_dono nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'prototipo_app') then
    create role prototipo_app nologin;
  end if;
end;
$$;

drop schema if exists prototipo_testes cascade;
drop schema if exists prototipo cascade;
create schema prototipo authorization prototipo_dono;

set local role prototipo_dono;

-- ---------------------------------------------------------------------------
-- 2. Oferta fictícia: as mesmas colunas de `public.ofertas`, sem ligações a contas e produtos
-- ---------------------------------------------------------------------------
create table prototipo.ofertas (
  id text primary key,
  user_id uuid not null,

  -- Campos materiais (15.1, com a lista da 14.1)
  produto_id text not null,
  nome text not null,
  angulo text not null check (angulo in ('dor', 'desejo')),
  headline text not null,
  promessa text not null,
  bonus text,
  garantia text,
  preco_oferta numeric(14, 2) not null check (preco_oferta > 0),
  quantidade integer not null default 1 check (quantidade between 1 and 100),
  pagamento_na_entrega boolean not null default true,
  objecoes jsonb not null default '[]'::jsonb,
  mensagem_whatsapp text,

  -- Campos operacionais
  whatsapp text not null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),

  -- Controlado pela base. O valor inicial não tem significado comercial: não é uma aprovação.
  revisao_material bigint not null default 1 check (revisao_material >= 1)
);

-- ---------------------------------------------------------------------------
-- 3. Comparação material
-- ---------------------------------------------------------------------------
-- `is distinct from` trata null como um valor. Compara os valores já convertidos para o tipo da
-- coluna: 15000 = 15000.00 e a ordem das chaves do jsonb não conta.
-- Uma coluna nova tem de ser classificada aqui ou em testes.sql (E02 falha se não for).
create function prototipo.oferta_mudou_materialmente(antiga prototipo.ofertas, nova prototipo.ofertas)
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $$
  select (antiga.produto_id, antiga.nome, antiga.angulo, antiga.headline, antiga.promessa, antiga.bonus,
          antiga.garantia, antiga.preco_oferta, antiga.quantidade, antiga.pagamento_na_entrega,
          antiga.objecoes, antiga.mensagem_whatsapp)
         is distinct from
         (nova.produto_id, nova.nome, nova.angulo, nova.headline, nova.promessa, nova.bonus,
          nova.garantia, nova.preco_oferta, nova.quantidade, nova.pagamento_na_entrega,
          nova.objecoes, nova.mensagem_whatsapp);
$$;

-- ---------------------------------------------------------------------------
-- 4. Contador
-- ---------------------------------------------------------------------------
-- A regra não depende do papel: ninguém escreve o contador, nem o dono da tabela.
--   INSERT → começa sempre em 1; o valor enviado é ignorado.
--   UPDATE → pedir outro valor é recusado (42501); uma alteração material soma exatamente 1.
-- O UPDATE já tem a linha bloqueada, por isso `old` é a última versão gravada e não se perdem somas.
create function prototipo.controlar_revisao_material()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.revisao_material := 1;
    return new;
  end if;

  if new.revisao_material is distinct from old.revisao_material then
    raise exception 'campo_protegido: a revisão material só é alterada pela base' using errcode = '42501';
  end if;

  if prototipo.oferta_mudou_materialmente(old, new) then
    new.revisao_material := old.revisao_material + 1;
  end if;
  return new;
end;
$$;

-- Réplica do trigger que já existe em `public.ofertas` (migração 20261219130000).
create function prototipo.definir_atualizado_em()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

-- Triggers BEFORE correm por ordem alfabética: o contador tem de ser o último, para ver os valores finais.
create trigger definir_atualizado_em
  before update on prototipo.ofertas
  for each row execute function prototipo.definir_atualizado_em();

create trigger zz_controlar_revisao_material
  before insert or update on prototipo.ofertas
  for each row execute function prototipo.controlar_revisao_material();

-- ---------------------------------------------------------------------------
-- 5. Permissões
-- ---------------------------------------------------------------------------
-- De propósito, iguais às de hoje no projeto: escrita na tabela inteira. É o pior caso, e prova que a
-- proteção do contador vem do trigger e não das permissões. O RLS não protege colunas.
revoke all on all functions in schema prototipo from public;
grant usage on schema prototipo to prototipo_app;
grant select, insert, update, delete on prototipo.ofertas to prototipo_app;
-- O trigger corre com o papel de quem grava, que precisa de poder comparar. A função só devolve sim ou não.
grant execute on function prototipo.oferta_mudou_materialmente(prototipo.ofertas, prototipo.ofertas) to prototipo_app;

-- ===========================================================================
-- 6. Produto (MVP-1C-D40): contador próprio, independente do da oferta
-- ===========================================================================
-- Mudar o produto não mexe no contador das ofertas dele, e vice-versa. Quem precisar de saber se algo
-- mudou compara o par (revisão do produto, revisão da oferta).

reset role;
set local role prototipo_dono;

-- As mesmas colunas de `public.produtos`, sem ligação a contas. `ofertas.produto_id` não tem aqui chave
-- estrangeira, para o protótipo da oferta ficar igual; testes.sql cria-a nos ensaios I01 a I05.
create table prototipo.produtos (
  id text primary key,
  user_id uuid not null,

  -- Campos materiais (15.1, com a lista da 14.1)
  nome text not null,
  tipo text not null check (tipo in ('fisico', 'suplemento', 'infoproduto')),
  publico_alvo text not null,
  promessa_principal text not null,
  provas text,
  restricoes text,
  preco_venda numeric(14, 2) not null check (preco_venda > 0),

  -- Não materiais, mas verificados à parte: a margem é recalculada ao aprovar e ao gerar (14.1)
  custo_produto numeric(14, 2) check (custo_produto >= 0),
  custo_entrega numeric(14, 2) check (custo_entrega >= 0),
  comissao_percent numeric(5, 2) check (comissao_percent > 0 and comissao_percent <= 100),
  taxa_entrega_efetiva numeric(5, 2) check (taxa_entrega_efetiva > 0 and taxa_entrega_efetiva <= 100),

  -- Campos operacionais
  nicho text not null,
  link_fonte text,
  estado text not null default 'ideia'
    check (estado in ('ideia', 'em_analise', 'aprovado', 'em_teste', 'escalar', 'descartado')),
  avaliacao jsonb not null check (jsonb_typeof(avaliacao) = 'object'),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),

  -- Controlado pela base. O valor inicial não tem significado comercial: não é uma aprovação.
  revisao_material bigint not null default 1 check (revisao_material >= 1),

  constraint campos_por_tipo check (
    (tipo = 'infoproduto' and comissao_percent is not null)
    or (tipo in ('fisico', 'suplemento')
        and custo_produto is not null and custo_entrega is not null and taxa_entrega_efetiva is not null)
  )
);

-- Uma coluna nova tem de ser classificada aqui ou em testes.sql (P11 falha se não for).
create function prototipo.produto_mudou_materialmente(antigo prototipo.produtos, novo prototipo.produtos)
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $$
  select (antigo.nome, antigo.tipo, antigo.publico_alvo, antigo.promessa_principal,
          antigo.provas, antigo.restricoes, antigo.preco_venda)
         is distinct from
         (novo.nome, novo.tipo, novo.publico_alvo, novo.promessa_principal,
          novo.provas, novo.restricoes, novo.preco_venda);
$$;

-- As mesmas regras do contador da oferta (secção 4).
create function prototipo.controlar_revisao_produto()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.revisao_material := 1;
    return new;
  end if;

  if new.revisao_material is distinct from old.revisao_material then
    raise exception 'campo_protegido: a revisão material só é alterada pela base' using errcode = '42501';
  end if;

  if prototipo.produto_mudou_materialmente(old, new) then
    new.revisao_material := old.revisao_material + 1;
  end if;
  return new;
end;
$$;

create trigger definir_atualizado_em
  before update on prototipo.produtos
  for each row execute function prototipo.definir_atualizado_em();

create trigger zz_controlar_revisao_produto
  before insert or update on prototipo.produtos
  for each row execute function prototipo.controlar_revisao_produto();

-- Permissões iguais às da oferta (secção 5): escrita na tabela inteira, de propósito.
revoke all on function prototipo.produto_mudou_materialmente(prototipo.produtos, prototipo.produtos) from public;
revoke all on function prototipo.controlar_revisao_produto() from public;
grant select, insert, update, delete on prototipo.produtos to prototipo_app;
grant execute on function prototipo.produto_mudou_materialmente(prototipo.produtos, prototipo.produtos) to prototipo_app;

-- ===========================================================================
-- 7. Validação do par de revisões (MVP-1C-D42)
-- ===========================================================================
-- Diz se a oferta e o produto continuam nas revisões que o utilizador analisou.
-- 'ACEITE' é só o resultado desta verificação: não aprova, não grava e não autoriza nada. Vale enquanto
-- a transação de quem chama estiver aberta, porque é ela que segura os bloqueios das duas linhas.
--
-- Bloqueios. `for share` impede alterações e deixa passar as chaves estrangeiras (`for key share`).
-- Uma ordem fixa com espera não chega: quem edita a oferta e depois o produto usa a ordem inversa e há
-- bloqueio mútuo. Por isso a função só espera quando não segura nenhuma das linhas: espera pela primeira
-- e pede a segunda com `nowait`. Se esta estiver ocupada, larga a primeira (o bloco com `exception` é
-- desfeito) e recomeça pela que estava ocupada.
--
-- Cada espera dura no máximo 2 s. Sem os dois bloqueios em 6 tentativas, recusa.
create function prototipo.validar_par_revisoes(
  p_oferta_id text,
  p_produto_id text,
  p_revisao_oferta bigint,
  p_revisao_produto bigint
)
returns text
language plpgsql
volatile
security invoker
set search_path = ''
set lock_timeout = '2s'
as $$
declare
  v_produto_da_oferta text;
  v_revisao_oferta bigint;
  v_revisao_produto bigint;
begin
  for v_tentativa in 1..6 loop
    begin
      if v_tentativa % 2 = 1 then
        select p.revisao_material into v_revisao_produto
          from prototipo.produtos p where p.id = p_produto_id for share;
        select o.produto_id, o.revisao_material into v_produto_da_oferta, v_revisao_oferta
          from prototipo.ofertas o where o.id = p_oferta_id for share nowait;
      else
        select o.produto_id, o.revisao_material into v_produto_da_oferta, v_revisao_oferta
          from prototipo.ofertas o where o.id = p_oferta_id for share;
        select p.revisao_material into v_revisao_produto
          from prototipo.produtos p where p.id = p_produto_id for share nowait;
      end if;

      -- Valores lidos já com as duas linhas bloqueadas. Uma linha inexistente ou um parâmetro nulo
      -- dá null, e null nunca é aceite.
      if v_produto_da_oferta = p_produto_id
         and v_revisao_oferta = p_revisao_oferta
         and v_revisao_produto = p_revisao_produto then
        return 'ACEITE';
      end if;
      return 'RECUSADO';
    exception
      when lock_not_available or deadlock_detected then
        null; -- larga o que tinha e tenta pela outra ordem
      when serialization_failure then
        return 'RECUSADO'; -- `repeatable read`: a linha mudou depois do início da transação
    end;
  end loop;
  return 'RECUSADO';
end;
$$;

revoke all on function prototipo.validar_par_revisoes(text, text, bigint, bigint) from public;
grant execute on function prototipo.validar_par_revisoes(text, text, bigint, bigint) to prototipo_app;

commit;
