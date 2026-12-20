-- VendaFlow AI · Etapa E-b · REVERSÃO da migração 20261220120000_entregaveis_versoes_decisoes.sql
--
-- Onde correr: SQL Editor do projeto onde a migração foi aplicada, só se for preciso desfazê-la.
-- Depois, no PC do PO: `migration repair --status reverted 20261220120000` (dentro de C:\vf\Venda-IA).
--
-- Atenção: APAGA o histórico de decisões (`decisoes_entregaveis`) e as colunas novas de
-- `entregaveis`. Antes de correr em produção, confirmar que ambas estão vazias (a reversão
-- recusa-se a continuar se houver decisões, entregáveis em `falhou` ou versões além da 1.ª).
-- As preferências criadas por "Lembrar" ficam (são do utilizador).

begin;

set local lock_timeout = '5s';

do $$
begin
  if exists (select 1 from public.decisoes_entregaveis) then
    raise exception 'reversao_recusada: há decisões registadas';
  end if;
  if exists (select 1 from public.entregaveis where estado = 'falhou' or versao > 1) then
    raise exception 'reversao_recusada: há entregáveis em falhou ou com várias versões';
  end if;
end;
$$;

-- 4. decidir_entregavel e permissões
drop function if exists public.decidir_entregavel(uuid, text, text, uuid, boolean);
drop function if exists privado.decidir_entregavel(uuid, text, text, uuid, boolean);
revoke usage on schema privado from authenticated;

-- 3. histórico
drop table if exists public.decisoes_entregaveis;
drop function if exists privado.impedir_alteracao_decisao();

-- 2. trigger de transições
drop trigger if exists entregaveis_transicao on public.entregaveis;
drop function if exists privado.entregaveis_transicao();

-- 1. esquema de entregaveis
drop index if exists public.entregaveis_uma_geracao_por_oferta;
drop index if exists public.entregaveis_grupo_id_idx;
alter table public.entregaveis drop constraint if exists entregaveis_user_chave_key;
alter table public.entregaveis drop constraint if exists entregaveis_grupo_versao_key;
alter table public.entregaveis drop constraint if exists entregaveis_versao_inicial_check;
alter table public.entregaveis drop constraint if exists entregaveis_contexto_geracao_check;
alter table public.entregaveis drop constraint if exists entregaveis_moeda_check;
alter table public.entregaveis drop constraint if exists entregaveis_idioma_check;
alter table public.entregaveis drop constraint if exists entregaveis_mercado_check;
alter table public.entregaveis drop constraint if exists entregaveis_motivo_versao_check;

alter table public.entregaveis drop constraint if exists entregaveis_estado_check;
alter table public.entregaveis add constraint entregaveis_estado_check
  check (estado in ('rascunho', 'em_revisao', 'aguarda_aprovacao', 'aprovado', 'corrigir', 'rejeitado'));

alter table public.entregaveis
  drop column if exists contexto_geracao,
  drop column if exists chave_idempotencia,
  drop column if exists moeda,
  drop column if exists idioma,
  drop column if exists mercado,
  drop column if exists motivo_versao,
  drop column if exists grupo_id;

commit;
