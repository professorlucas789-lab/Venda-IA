-- VendaFlow AI · MVP-1A.2-E.2 · Permissões explícitas das seis tabelas (migração G1)
-- Estado: PENDENTE DE APROVAÇÃO (não aplicada).
--
-- Porquê: as migrações anteriores contavam com as permissões por omissão do Supabase.
-- Em projetos novos, essas permissões já não incluem SELECT/INSERT/UPDATE/DELETE para
-- "authenticated" (só TRUNCATE, REFERENCES, TRIGGER e MAINTAIN). Esta migração deixa de
-- depender das permissões por omissão e define, tabela a tabela, exatamente o que cada
-- papel pode fazer. O RLS e as 24 políticas existentes continuam a decidir QUAIS linhas
-- cada utilizador vê ou altera; aqui só se define QUE operações são permitidas.
--
-- Menor privilégio:
--   authenticated → apenas SELECT, INSERT, UPDATE, DELETE (o que a aplicação usa,
--                   incluindo o upsert da importação, que precisa de INSERT + UPDATE).
--                   Sem TRUNCATE (ignora o RLS), REFERENCES, TRIGGER nem MAINTAIN.
--   anon          → nenhum acesso (visitantes sem sessão).
--   public        → nenhum acesso.
-- Não se altera: service_role e postgres (o dono das tabelas), nem as permissões por
-- omissão do esquema (ALTER DEFAULT PRIVILEGES), que afetariam tabelas futuras.
--
-- Idempotente: REVOKE e GRANT podem ser repetidos sem erro e chegam sempre ao mesmo
-- estado. Não altera dados, estruturas, políticas nem autenticação.
-- Requer as migrações 20261212120000, 20261213090000 e 20261213120000 (as seis tabelas).

-- 1. Retirar tudo o que vem das permissões por omissão (ou de concessões anteriores).
revoke all privileges on table
  public.produtos,
  public.ofertas,
  public.execucoes,
  public.entregaveis,
  public.preferencias,
  public.marcas
from public, anon, authenticated;

-- 2. Conceder apenas as quatro operações de dados ao utilizador com sessão.
grant select, insert, update, delete on table
  public.produtos,
  public.ofertas,
  public.execucoes,
  public.entregaveis,
  public.preferencias,
  public.marcas
to authenticated;

-- O RLS já está ativo nas seis tabelas (migrações anteriores) e não é tocado aqui:
-- sem ALTER TABLE, para não alterar estruturas nem obter bloqueios exclusivos em produção.
-- A verificação (relrowsecurity = true e 24 políticas) faz parte da validação pós-aplicação.
