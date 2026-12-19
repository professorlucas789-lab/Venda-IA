-- VendaFlow AI · Etapa B em produção · BP2: reversão (só com autorização do PO)
-- Repõe no service_role as permissões que a produção tinha antes da migração 20261219140000.
-- Depois de correr, marcar a versão como revertida no histórico:
--   migration repair --status reverted 20261219140000

begin;

grant select, insert, update, delete
  on table public.produtos, public.ofertas, public.execucoes,
           public.entregaveis, public.preferencias, public.marcas
  to service_role;

commit;
