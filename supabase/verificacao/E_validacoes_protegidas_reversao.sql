-- VendaFlow AI · Etapa E-a · REVERSÃO de 20261219130000_validacoes_protegidas.sql
-- Onde correr: SQL Editor do projeto onde a etapa E-a foi aplicada, só se o PO decidir reverter.
-- Repõe o estado anterior: sem triggers nem funções novas, sem as colunas e checks novos de
-- `entregaveis`, e com INSERT/UPDATE/DELETE + as 3 políticas de escrita de `entregaveis`
-- (texto da migração MVP-0, 20261213120000_mvp0_execucoes_brain.sql).
-- ATENÇÃO: apagar `parecer_revisor` e `revisor_execucao_id` apaga o que lá estiver gravado
-- (no ensaio em testes: nada, porque nenhum código os escreve).
-- Idempotente: pode ser repetida sem erro.

begin;

set local lock_timeout = '5s';

-- 4. atualizado_em
drop trigger if exists definir_atualizado_em on public.produtos;
drop trigger if exists definir_atualizado_em on public.ofertas;
drop trigger if exists definir_atualizado_em on public.execucoes;
drop trigger if exists definir_atualizado_em on public.entregaveis;
drop trigger if exists definir_atualizado_em on public.preferencias;
drop trigger if exists definir_atualizado_em on public.marcas;
drop function if exists public.definir_atualizado_em();

-- 2. campos protegidos
drop trigger if exists proteger_campos_sistema on public.entregaveis;
drop trigger if exists proteger_campos_sistema on public.preferencias;
drop trigger if exists proteger_campos_sistema on public.marcas;
drop function if exists public.proteger_campos_sistema();

-- 1. colunas e checks
alter table public.entregaveis drop constraint if exists entregaveis_aprovado_exige_parecer;
alter table public.entregaveis drop constraint if exists entregaveis_tecnica_exige_parecer;
alter table public.entregaveis drop constraint if exists entregaveis_rejeitado_exige_comentario;
drop index if exists public.entregaveis_revisor_execucao_id_idx;
alter table public.entregaveis drop column if exists revisor_execucao_id;
alter table public.entregaveis drop column if exists parecer_revisor;

-- 3. escrita de `entregaveis` para o dono
grant insert, update, delete on table public.entregaveis to authenticated;

drop policy if exists "Dono cria os seus entregáveis" on public.entregaveis;
drop policy if exists "Dono altera os seus entregáveis" on public.entregaveis;
drop policy if exists "Dono apaga os seus entregáveis" on public.entregaveis;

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

commit;

notify pgrst, 'reload schema';
