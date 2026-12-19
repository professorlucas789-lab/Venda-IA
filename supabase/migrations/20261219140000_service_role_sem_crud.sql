-- VendaFlow AI · Etapa B em produção · BP2 (decisão D-BP-2 b, 19/12/2026)
-- O service_role deixa de ter SELECT/INSERT/UPDATE/DELETE nas 6 tabelas (contrato de integridade, 6.5).
-- Motivo: em produção estas permissões vinham da opção "Automatically expose new tables" (ligada até ao AP1);
-- em testes nunca existiram. Com elas retiradas, uma chave secreta exposta só consegue chamar as funções
-- financeiras (que impõem as regras) e não lê nem escreve diretamente nas tabelas pela Data API.
-- Não mexe em authenticated, anon, RLS, políticas nem funções. No projeto de testes não muda nada
-- (as permissões já não existem); aplica-se lá só para manter o histórico de migrações igual.
-- Reversão: supabase/verificacao/BP2_service_role_sem_crud_reversao.sql

begin;

revoke select, insert, update, delete
  on table public.produtos, public.ofertas, public.execucoes,
           public.entregaveis, public.preferencias, public.marcas
  from service_role;

commit;
