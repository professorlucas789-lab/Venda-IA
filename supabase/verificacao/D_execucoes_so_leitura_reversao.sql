-- VendaFlow AI · Etapa D · REVERSÃO de 20261219120000_execucoes_so_leitura.sql
-- Onde correr: SQL Editor do projeto onde a etapa D foi aplicada, só se o PO decidir reverter.
-- Repõe exatamente o estado anterior: INSERT, UPDATE e DELETE para `authenticated` e as
-- 3 políticas de escrita, com o texto da migração MVP-0 (20261213120000_mvp0_execucoes_brain.sql).
-- Idempotente: pode ser repetida sem erro.

begin;

set local lock_timeout = '5s';

grant insert, update, delete on table public.execucoes to authenticated;

drop policy if exists "Dono cria as suas execuções" on public.execucoes;
drop policy if exists "Dono altera as suas execuções" on public.execucoes;
drop policy if exists "Dono apaga as suas execuções" on public.execucoes;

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

commit;

notify pgrst, 'reload schema';
