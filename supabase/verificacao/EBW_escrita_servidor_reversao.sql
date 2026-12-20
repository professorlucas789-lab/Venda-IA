-- VendaFlow AI · MVP-1B, etapa 1B1 · Reversão da migração 20261221120000_entregaveis_escrita_servidor.sql
--
-- Onde correr: réplica local ou SQL Editor do projeto de TESTES, só se for preciso desfazer a 1B1.
-- Em PRODUÇÃO só com autorização expressa e à parte.
-- Segurança: aborta sem alterar nada se alguma execução já estiver ligada a uma versão ou se alguma
-- versão tiver motivo de falha (a reversão perderia esse histórico).
-- Depois de correr: registar a reversão no histórico de migrações com a CLI
-- (migration repair --status reverted 20261221120000).

begin;

set local lock_timeout = '5s';

do $$
begin
  if exists (select 1 from public.execucoes where entregavel_id is not null)
     or exists (select 1 from public.entregaveis where motivo_falha is not null) then
    raise exception 'reversao_recusada: já há execuções ligadas ou versões com motivo de falha' using errcode = '55000';
  end if;
end;
$$;

drop function if exists public.criar_versao_entregavel(uuid, text, uuid, text, uuid, jsonb);
drop function if exists public.ligar_execucao_entregavel(uuid, uuid, uuid);
drop function if exists public.gravar_conteudo_entregavel(uuid, uuid, jsonb, uuid);
drop function if exists public.gravar_parecer_entregavel(uuid, uuid, jsonb, uuid);
drop function if exists public.marcar_falha_entregavel(uuid, uuid, text);

drop function if exists privado.criar_versao_entregavel(uuid, text, uuid, text, uuid, jsonb);
drop function if exists privado.ligar_execucao_entregavel(uuid, uuid, uuid);
drop function if exists privado.gravar_conteudo_entregavel(uuid, uuid, jsonb, uuid);
drop function if exists privado.gravar_parecer_entregavel(uuid, uuid, jsonb, uuid);
drop function if exists privado.marcar_falha_entregavel(uuid, uuid, text);
drop function if exists privado.exigir_execucao_concluida(uuid, uuid, uuid, text);
drop function if exists privado.validar_parecer_revisor(jsonb);
drop function if exists privado.validar_conteudo_copy(jsonb);
drop function if exists privado.texto_valido(jsonb, integer);

alter table public.entregaveis drop constraint if exists entregaveis_motivo_falha_check;
alter table public.entregaveis drop column if exists motivo_falha;

drop index if exists public.execucoes_entregavel_id_idx;
alter table public.execucoes drop column if exists entregavel_id;

commit;

select 'REVERSAO' as etapa,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('public', 'privado')
           and p.proname in ('criar_versao_entregavel', 'ligar_execucao_entregavel', 'gravar_conteudo_entregavel',
                             'gravar_parecer_entregavel', 'marcar_falha_entregavel', 'validar_conteudo_copy',
                             'validar_parecer_revisor', 'exigir_execucao_concluida', 'texto_valido')) as funcoes_restantes,
       (select count(*) from information_schema.columns
         where table_schema = 'public'
           and ((table_name = 'execucoes' and column_name = 'entregavel_id')
             or (table_name = 'entregaveis' and column_name = 'motivo_falha'))) as colunas_restantes;
