-- VendaFlow · Bloco 4 · Tabela de produtos (PRD, secção 4.1)
-- Cada produto pertence a um utilizador. O RLS garante que só o dono o vê e altera.

create table public.produtos (
  -- Texto (e não uuid) para aceitar os ids criados no navegador antes da migração.
  id text primary key default gen_random_uuid()::text check (char_length(id) between 1 and 64),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,

  nome text not null check (char_length(nome) between 1 and 120),
  tipo text not null check (tipo in ('fisico', 'suplemento', 'infoproduto')),
  nicho text not null check (char_length(nicho) between 1 and 120),
  link_fonte text check (link_fonte is null or link_fonte ~* '^https?://'),

  -- Valores em Kz
  preco_venda numeric(14, 2) not null check (preco_venda > 0),
  custo_produto numeric(14, 2) check (custo_produto >= 0),
  custo_entrega numeric(14, 2) check (custo_entrega >= 0),
  -- Percentagens de 0 a 100
  comissao_percent numeric(5, 2) check (comissao_percent > 0 and comissao_percent <= 100),
  taxa_entrega_efetiva numeric(5, 2) check (taxa_entrega_efetiva > 0 and taxa_entrega_efetiva <= 100),

  promessa_principal text not null check (char_length(promessa_principal) between 1 and 2000),
  publico_alvo text not null check (char_length(publico_alvo) between 1 and 2000),
  provas text check (provas is null or char_length(provas) <= 2000),
  restricoes text check (restricoes is null or char_length(restricoes) <= 2000),

  estado text not null default 'ideia'
    check (estado in ('ideia', 'em_analise', 'aprovado', 'em_teste', 'escalar', 'descartado')),

  -- Notas de 1 a 5: procura, dor, criativo, concorrencia, riscoPoliticas, riscoLogistico
  avaliacao jsonb not null check (jsonb_typeof(avaliacao) = 'object'),

  -- Definidas pela app, para que a importação mantenha "a versão mais recente ganha".
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),

  -- Campos de custo coerentes com o tipo (PRD 4.1)
  constraint campos_por_tipo check (
    (tipo = 'infoproduto' and comissao_percent is not null)
    or (
      tipo in ('fisico', 'suplemento')
      and custo_produto is not null
      and custo_entrega is not null
      and taxa_entrega_efetiva is not null
    )
  )
);

comment on table public.produtos is 'VendaFlow: produtos avaliados para tráfego pago (um dono por linha).';

create index produtos_user_id_idx on public.produtos (user_id);

-- Segurança: sem política, ninguém lê nem escreve. As políticas abaixo só abrem o acesso ao dono.
alter table public.produtos enable row level security;

create policy "Dono lê os seus produtos"
  on public.produtos for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Dono cria os seus produtos"
  on public.produtos for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Dono altera os seus produtos"
  on public.produtos for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Dono apaga os seus produtos"
  on public.produtos for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Visitantes sem sessão não têm qualquer acesso à tabela.
revoke all on public.produtos from anon;
