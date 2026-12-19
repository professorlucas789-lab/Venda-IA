-- VendaFlow AI · Contrato de integridade, etapa D · `execucoes` só de leitura para o utilizador
--
-- Estado: ENSAIO SÓ EM TESTES (vendaflow-testes), aprovado pelo PO a 19/12/2026 (critérios DT0–DT7).
-- Em PRODUÇÃO só pode ser aplicada depois dos pré-requisitos da secção 10.D do contrato:
-- G1 em produção e histórico de migrações alinhado (11.3, 11.5), etapas A e B em produção e
-- um teste de ligação real em produção pelo caminho novo. Aplicada antes da B em produção,
-- partiria o teste de ligação (o código antigo grava em `execucoes` com a sessão).
--
-- O que faz:
--   1. retira a `authenticated` o INSERT, UPDATE e DELETE em `public.execucoes`
--      (SELECT mantém-se). Sem esta revogação, UPDATE e DELETE sem política afetariam
--      0 linhas sem erro; com ela, qualquer tentativa dá 42501;
--   2. apaga as 3 políticas de escrita de `execucoes` (a de leitura mantém-se).
--
-- Quem continua a escrever: só as funções financeiras do esquema `privado`
-- (SECURITY DEFINER, chamadas pelo servidor com a chave secreta).
--
-- Não altera: dados, estruturas, as outras 5 tabelas, `execucoes_eventos`, funções,
-- `anon` (já sem acesso), `service_role` nem as permissões por omissão do esquema.
-- Idempotente: pode ser repetida sem erro.
-- Reversão: supabase/verificacao/D_execucoes_so_leitura_reversao.sql
-- Verificação: supabase/verificacao/D_execucoes_so_leitura_verificacao.sql

begin;

set local lock_timeout = '5s';

revoke insert, update, delete on table public.execucoes from authenticated;

drop policy if exists "Dono cria as suas execuções" on public.execucoes;
drop policy if exists "Dono altera as suas execuções" on public.execucoes;
drop policy if exists "Dono apaga as suas execuções" on public.execucoes;

commit;

notify pgrst, 'reload schema';
