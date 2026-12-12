-- VendaFlow AI · MVP-0 · Execuções de IA (registo + fila) e Brain v1 (PRD-V2, secções 6 e 13.2)
-- Migração só ADITIVA: não altera produtos nem ofertas.
-- Todas as tabelas: user_id + RLS com o padrão (select auth.uid()) = user_id; sem acesso anónimo.

-- ---------------------------------------------------------------------------
-- Execuções de agentes: cada chamada à IA fica registada (custo, tokens, estado).
-- Também serve de fila (estado 'pendente'). O custo previsto funciona como reserva
-- enquanto a execução não termina, para os limites de gasto contarem com ela.
-- ---------------------------------------------------------------------------
create table public.execucoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,

  agente text not null check (char_length(agente) between 1 and 60),
  tipo text not null check (char_length(tipo) between 1 and 60),
  estado text not null default 'pendente'
    check (estado in ('pendente', 'em_curso', 'concluida', 'falhou', 'bloqueada_por_limite')),
  modelo text check (modelo is null or char_length(modelo) <= 80),

  tokens_entrada integer not null default 0 check (tokens_entrada >= 0),
  tokens_saida integer not null default 0 check (tokens_saida >= 0),
  custo_previsto_usd numeric(10, 6) not null default 0 check (custo_previsto_usd >= 0),
  custo_estimado_usd numeric(10, 6) not null default 0 check (custo_estimado_usd >= 0),

  erro text check (erro is null or char_length(erro) <= 2000),

  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  concluido_em timestamptz
);

comment on table public.execucoes is 'VendaFlow AI: registo e fila das execuções de agentes de IA (tokens, custo, estado).';

create index execucoes_user_criado_idx on public.execucoes (user_id, criado_em desc);

alter table public.execucoes enable row level security;

create policy "Dono lê as suas execuções"
  on public.execucoes for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Dono cria as suas execuções"
  on public.execucoes for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Dono altera as suas execuções"
  on public.execucoes for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Dono apaga as suas execuções"
  on public.execucoes for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.execucoes from anon;

-- ---------------------------------------------------------------------------
-- Entregáveis: o trabalho dos agentes, com versões e ciclo de aprovação (PRD-V2, 7.2).
-- ---------------------------------------------------------------------------
create table public.entregaveis (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,

  tipo text not null check (tipo in ('oferta', 'textos', 'guiao_conversa', 'revisao', 'plano', 'outro')),
  produto_id text references public.produtos (id) on delete cascade,
  oferta_id text references public.ofertas (id) on delete cascade,
  execucao_id uuid references public.execucoes (id) on delete set null,

  versao integer not null default 1 check (versao >= 1),
  conteudo jsonb not null check (jsonb_typeof(conteudo) = 'object'),
  estado text not null default 'rascunho'
    check (estado in ('rascunho', 'em_revisao', 'aguarda_aprovacao', 'aprovado', 'corrigir', 'rejeitado')),
  comentario text check (comentario is null or char_length(comentario) <= 2000),

  -- Três tipos de validação, sempre distintos (PRD-V2, 6.3)
  validado_preferencia boolean not null default false,
  validado_tecnica boolean not null default false,
  validado_comercial boolean not null default false,

  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

comment on table public.entregaveis is 'VendaFlow AI: entregáveis dos agentes, versionados, com estado de aprovação e tipo de validação.';

create index entregaveis_user_id_idx on public.entregaveis (user_id);
create index entregaveis_produto_id_idx on public.entregaveis (produto_id);
create index entregaveis_oferta_id_idx on public.entregaveis (oferta_id);
create index entregaveis_execucao_id_idx on public.entregaveis (execucao_id);

alter table public.entregaveis enable row level security;

create policy "Dono lê os seus entregáveis"
  on public.entregaveis for select to authenticated
  using ((select auth.uid()) = user_id);

-- Só pode ligar o entregável a produtos, ofertas e execuções que também são seus.
create policy "Dono cria os seus entregáveis"
  on public.entregaveis for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (produto_id is null or exists (select 1 from public.produtos p where p.id = produto_id and p.user_id = (select auth.uid())))
    and (oferta_id is null or exists (select 1 from public.ofertas o where o.id = oferta_id and o.user_id = (select auth.uid())))
    and (execucao_id is null or exists (select 1 from public.execucoes e where e.id = execucao_id and e.user_id = (select auth.uid())))
  );

create policy "Dono altera os seus entregáveis"
  on public.entregaveis for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (produto_id is null or exists (select 1 from public.produtos p where p.id = produto_id and p.user_id = (select auth.uid())))
    and (oferta_id is null or exists (select 1 from public.ofertas o where o.id = oferta_id and o.user_id = (select auth.uid())))
    and (execucao_id is null or exists (select 1 from public.execucoes e where e.id = execucao_id and e.user_id = (select auth.uid())))
  );

create policy "Dono apaga os seus entregáveis"
  on public.entregaveis for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.entregaveis from anon;

-- ---------------------------------------------------------------------------
-- Brain v1: preferências aprovadas e identidade das marcas.
-- ---------------------------------------------------------------------------
create table public.preferencias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,

  texto text not null check (char_length(texto) between 1 and 1000),
  ambito text not null default 'geral' check (ambito in ('geral', 'copy', 'conversa', 'marca', 'campanha')),
  origem text not null default 'utilizador' check (origem in ('utilizador', 'correcao', 'sistema')),
  ativa boolean not null default true,

  validado_preferencia boolean not null default false,
  validado_tecnica boolean not null default false,
  validado_comercial boolean not null default false,

  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

comment on table public.preferencias is 'VendaFlow AI (Brain v1): preferências e aprendizagens que os agentes devem respeitar.';

create index preferencias_user_id_idx on public.preferencias (user_id);

alter table public.preferencias enable row level security;

create policy "Dono lê as suas preferências"
  on public.preferencias for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Dono cria as suas preferências"
  on public.preferencias for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Dono altera as suas preferências"
  on public.preferencias for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Dono apaga as suas preferências"
  on public.preferencias for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.preferencias from anon;

create table public.marcas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,

  nome text not null check (char_length(nome) between 1 and 120),
  tom_de_voz text check (tom_de_voz is null or char_length(tom_de_voz) <= 1000),
  publico text check (publico is null or char_length(publico) <= 1000),
  palavras_proibidas text[] not null default '{}' check (cardinality(palavras_proibidas) <= 100),
  paleta jsonb not null default '{}'::jsonb check (jsonb_typeof(paleta) = 'object'),

  validado_preferencia boolean not null default false,
  validado_tecnica boolean not null default false,
  validado_comercial boolean not null default false,

  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

comment on table public.marcas is 'VendaFlow AI (Brain v1): identidade das marcas (tom de voz, público, palavras proibidas, paleta).';

create index marcas_user_id_idx on public.marcas (user_id);

alter table public.marcas enable row level security;

create policy "Dono lê as suas marcas"
  on public.marcas for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Dono cria as suas marcas"
  on public.marcas for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Dono altera as suas marcas"
  on public.marcas for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Dono apaga as suas marcas"
  on public.marcas for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.marcas from anon;
