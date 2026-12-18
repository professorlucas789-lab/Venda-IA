-- VendaFlow AI · Etapa A do contrato de integridade · REVERSÃO
--
-- Desfaz supabase/migrations/20261218120000_integridade_financeira.sql (contrato, 10.A "Reversão").
-- Correr só com autorização expressa do Product Owner e só no projeto onde a migração foi aplicada.
--
-- ATENÇÃO:
--   - apaga o histórico de auditoria (execucoes_eventos) e as colunas novas de execucoes
--     (chave de idempotência, origem do custo, id do pedido, excesso, data de reconciliação);
--   - recusa-se a correr se existir alguma execução em por_reconciliar: reconciliar primeiro,
--     porque o check antigo de estado não aceita esse valor;
--   - não toca nas linhas de execucoes nem nas permissões anteriores à etapa A.
-- Tudo numa transação: ou reverte tudo, ou nada.

begin;

do $reversao$
begin
  if exists (select 1 from public.execucoes where estado = 'por_reconciliar') then
    raise exception 'Existem execuções em por_reconciliar. Reconcilie-as antes de reverter a etapa A.'
      using errcode = '55000';
  end if;
end
$reversao$;

drop trigger execucoes_imutavel_se_final on public.execucoes;

drop function public.reservar_execucao(uuid, text, text, text, numeric, uuid);
drop function public.iniciar_execucao(uuid, uuid);
drop function public.concluir_execucao(uuid, uuid, text, numeric, numeric, numeric, text);
drop function public.falhar_execucao(uuid, uuid, text, text, numeric, numeric, numeric, text);
drop function public.reconciliar_execucao(uuid, uuid, numeric, text, text);

drop table public.execucoes_eventos;

drop schema privado cascade;

alter table public.execucoes drop constraint execucoes_user_chave_idempotencia_key;
alter table public.execucoes drop constraint execucoes_estado_check;
alter table public.execucoes
  add constraint execucoes_estado_check
  check (estado in ('pendente', 'em_curso', 'concluida', 'falhou', 'bloqueada_por_limite'));

alter table public.execucoes
  drop column chave_idempotencia,
  drop column origem_custo,
  drop column pedido_anthropic_id,
  drop column excedeu_reserva,
  drop column reconciliado_em;

commit;
