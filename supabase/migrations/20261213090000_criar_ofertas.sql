-- VendaFlow · Bloco 5A · Tabela de ofertas (PRD, secção 4.3)
-- Cada oferta pertence a um produto e a um utilizador. Apagar o produto apaga as ofertas.

create table public.ofertas (
  id text primary key default gen_random_uuid()::text check (char_length(id) between 1 and 64),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  produto_id text not null references public.produtos (id) on delete cascade,

  nome text not null check (char_length(nome) between 1 and 120),
  angulo text not null check (angulo in ('dor', 'desejo')),
  headline text not null check (char_length(headline) between 1 and 200),
  promessa text not null check (char_length(promessa) between 1 and 2000),
  bonus text check (bonus is null or char_length(bonus) <= 2000),
  garantia text check (garantia is null or char_length(garantia) <= 2000),

  -- Valores em Kz; quantidade de unidades no kit
  preco_oferta numeric(14, 2) not null check (preco_oferta > 0),
  quantidade integer not null default 1 check (quantidade between 1 and 100),
  pagamento_na_entrega boolean not null default true,

  -- Lista de { objecao, resposta } (máximo 10)
  objecoes jsonb not null default '[]'::jsonb
    check (jsonb_typeof(objecoes) = 'array' and jsonb_array_length(objecoes) <= 10),

  -- Móvel angolano no formato internacional: 2449XXXXXXXX
  whatsapp text not null check (whatsapp ~ '^2449[0-9]{8}$'),
  mensagem_whatsapp text check (mensagem_whatsapp is null or char_length(mensagem_whatsapp) <= 1000),

  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

comment on table public.ofertas is 'VendaFlow: ofertas de um produto (ângulo, preço, textos e WhatsApp).';

create index ofertas_user_id_idx on public.ofertas (user_id);
create index ofertas_produto_id_idx on public.ofertas (produto_id);

alter table public.ofertas enable row level security;

create policy "Dono lê as suas ofertas"
  on public.ofertas for select to authenticated
  using ((select auth.uid()) = user_id);

-- Só pode ligar a oferta a um produto que também é seu.
create policy "Dono cria ofertas nos seus produtos"
  on public.ofertas for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.produtos p where p.id = produto_id and p.user_id = (select auth.uid()))
  );

create policy "Dono altera as suas ofertas"
  on public.ofertas for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.produtos p where p.id = produto_id and p.user_id = (select auth.uid()))
  );

create policy "Dono apaga as suas ofertas"
  on public.ofertas for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.ofertas from anon;
