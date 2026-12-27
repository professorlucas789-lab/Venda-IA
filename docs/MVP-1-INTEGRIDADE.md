# Contrato de Integridade — Custos de IA e Validações do Brain

VendaFlow AI · Etapa MVP-1A.2-G.7-A · 13/12/2026 · Revisto na G.7-A.3 (correções da revisão G.7-A.2, secção 13) · Estado: **APROVADO** pelo Product Owner a 18/12/2026 (decisões D-G6-1 a D-G6-4 e custo assumido da secção 3.8)

> Este documento é um **contrato técnico**. Não implementa nada. Define como os custos da IA e as validações do VendaFlow Brain ficam protegidos contra manipulação, e a ordem segura para lá chegar. Cada etapa de implementação só começa com aprovação expressa do Product Owner.
>
> Legenda usada nas afirmações de facto: **CONFIRMADO** (verificado no código, no catálogo da base ou na documentação oficial), **HIPÓTESE** (dedução ainda não testada), **NÃO VERIFICADO** (depende de algo a que não houve acesso).

---

## 0. Ponto de partida

### 0.1 Baseline (13/12/2026)

| Item | Valor |
|---|---|
| Ramo | `mvp-1` |
| HEAD local (na redação, G.7-A) | `c5d6a18` (commit G1; na redação só local, hoje também em `origin/mvp-1`) |
| Referência documental deste contrato | `8a13fec` (G.7-A.1: primeira versão preservada, só local). As correções da G.7-A.3 ficam num commit local seguinte |
| `origin/mvp-1` | `b78c53d` |
| `main` | `cc2f2ec` (produção) |
| Projeto Supabase de testes | `vendaflow-testes` (`xgslodqvuzpithhmpnwg`, Free, eu-west-1) |
| Base de testes | 6 tabelas · RLS em todas · 24 políticas · 4 migrações · 0 alertas de segurança |

### 0.2 Origem: auditoria G.6

Os testes G.1–G.5 confirmaram o **isolamento entre utilizadores** nas 6 tabelas (172 critérios PASS, com sessões simuladas em SQL; o login real pela API ainda não foi testado). A auditoria G.6 identificou o problema que este contrato resolve:

- **CONFIRMADO:** as rotas do servidor gravam em `execucoes` com a **sessão do utilizador** (chave publicável + JWT dos cookies), através de `clienteSupabaseServidor()` (`src/lib/supabase/servidor.ts`). A mesma sessão existe no navegador (`src/lib/supabase/cliente.ts`). A base não distingue uma escrita da rota de uma escrita direta do navegador.
- **Consequência:** tudo o que o servidor pode gravar, o navegador também pode. O dono (ou quem roubar a sessão) consegue apagar ou alterar os seus registos de custo e repor os limites de $0,50 / $5 / $30; e consegue marcar `validado_tecnica`, `validado_comercial` ou `origem = 'sistema'` sem qualquer validação.
- **Princípio deste contrato:** a proteção só é real se as escritas privilegiadas exigirem uma **credencial que o navegador não tem**. Triggers e checks sozinhos não chegam, porque não sabem quem chamou.

### 0.3 O que já está bem e se mantém

- Reserva gravada **antes** da verificação dos limites: em pedidos simultâneos, pelo menos um vê a reserva do outro; o pior caso é bloquear a mais, nunca gastar a mais (CONFIRMADO, `src/lib/ia/teste-ligacao.ts`).
- Preço conservador na reserva (`custoReservaUsd`, $10 / $50 por milhão de tokens) e custo real por tentativa (`custoDaResposta`, com `usage.iterations`) (CONFIRMADO, `src/lib/ia/custos.ts`).
- Limites em micro-dólares inteiros e fuso de Luanda (CONFIRMADO, `src/lib/ia/limites.ts`).
- Chave da Anthropic só no servidor (`server-only`, sem `NEXT_PUBLIC_`) (CONFIRMADO, `src/lib/ia/cliente.ts`).

---

## 1. Decisões (aprovadas a 18/12/2026)

O Product Owner aprovou as quatro decisões a 18/12/2026, tal como estão redigidas. A aprovação não autoriza implementação: cada etapa (A a F) continua a exigir autorização expressa. As verificações pendentes (D-G6-3, V4, 11.7, 11.8, 11.11) não ficam cumpridas por esta aprovação.

| # | Decisão proposta | Porquê | Alternativa | Estado |
|---|---|---|---|---|
| **D-G6-1** | As operações financeiras privilegiadas (reservar, iniciar, concluir, falhar, reconciliar) e as validações do sistema correm **só no servidor**, com uma credencial Supabase exclusiva do servidor. O navegador fica só com leitura em `execucoes`. | Única forma de impedir que o navegador, ou uma sessão roubada, falsifique custos ou validações (secção 0.2). | Funções SQL chamadas com a sessão do utilizador: atómicas e idempotentes, mas o dono continua a poder declarar um custo falso. Só aceitável com D3 (um só utilizador) **e** registo fechado. | **APROVADA** (18/12/2026) |
| **D-G6-2** | Limite financeiro **global** da chave da Anthropic ($5/dia, $30/mês, soma de todas as contas), com `user_id` em cada execução para manter a **contabilidade individual**. O limite de $0,50 por operação mantém-se. | A chave da Anthropic é uma só. Hoje cada conta tem os seus $30 (CONFIRMADO: a leitura é filtrada pelo RLS). Com D3 (um só utilizador), global = individual. | Limite só por utilizador: o risco total cresce com o número de contas. | **APROVADA** (18/12/2026) |
| **D-G6-3** | O **registo público de novas contas** no Supabase Auth fica **desativado** em produção e em testes. As contas são criadas só pelo dono, no painel. | A chave publicável é pública por natureza. Com o registo aberto, qualquer pessoa pode criar uma conta e usar a IA com a chave do dono. | Registo aberto com confirmação por e-mail: não impede contas de estranhos. | **APROVADA** (18/12/2026) · **cumprida nos dois projetos** (verificado no painel a 18/12/2026): produção já desativada; testes estava ativo e foi desativado com autorização do PO |
| **D-G6-4** | Credenciais, projetos e ambientes de **testes separados da produção**: base de testes no desenvolvimento local e no Preview, base de produção só no ambiente Production da Vercel, uma chave secreta Supabase por ambiente, e (para testes reais de IA) uma chave Anthropic de testes com limite próprio. | Na redação (13/12) o Preview usava a base de produção. As etapas B e C deste plano não podem ser testadas sem esta separação. | Testar só em produção com utilizadores de teste: risco de tocar em dados reais. | **APROVADA** (18/12/2026) · **parte da base APLICADA na Vercel** (Preview e Development → `xgslodqvuzpithhmpnwg`; Production → `dfoxwpntwqrhnlppjzjp`; reconfirmado na H.11-R, 18/12/2026). Chave secreta Supabase por ambiente e chave Anthropic de testes: por fazer |

---

## 2. Modelo de ameaças

| Ameaça | Exemplo | Hoje | Depois deste contrato |
|---|---|---|---|
| Erro do próprio dono | Edita um registo por engano | Possível | Impossível: o navegador só lê `execucoes` |
| Sessão roubada (XSS, cookie copiado) | Apaga o histórico para repor o limite e gastar mais | Possível | O atacante pode pedir execuções, mas sempre dentro dos limites globais; não apaga nem altera custos |
| Conta de estranho (registo aberto) | Cria conta e usa a chave do dono | Produção documentada como fechada (Bloco 4); não reverificado | Bloqueado por D-G6-3; o limite global (D-G6-2) limita o dano se falhar |
| Fuga da chave secreta Supabase | Chave publicada por engano | Não existe chave secreta em uso | Mitigado (secção 6.7); dano limitado por privilégios mínimos |
| Fuga da chave Anthropic | — | Mitigado (só no servidor) | Igual; travão final: limite mensal na consola da Anthropic (**NÃO VERIFICADO**) |

Fora do âmbito: um atacante com acesso ao painel do Supabase, à Vercel ou ao GitHub do dono.

---

## 3. Contrato financeiro

### 3.1 Tipos de custo (nunca confundir)

| Termo | Coluna | Significado | Quando existe |
|---|---|---|---|
| **Custo reservado** | `custo_previsto_usd` (existente) | Máximo que a execução **pode** custar: tokens de entrada estimados + `max_tokens` × número máximo de tentativas, ao preço conservador | Desde a reserva |
| **Custo estimado** | `custo_estimado_usd` (existente) | Calculado pelo VendaFlow a partir dos tokens que a Anthropic reportou em `usage` e da tabela de preços de `custos.ts` | Após resposta da IA |
| **Custo assumido (não reconciliado)** | `custo_estimado_usd` com `origem_custo = 'reserva_assumida'` (nova) | Quando não se sabe se a IA consumiu tokens (resposta perdida, gravação falhada, função interrompida): conta-se o **custo reservado inteiro**, nunca zero | Execução em `por_reconciliar` |
| **Custo efetivamente faturado** | — (não existe na base) | O que a Anthropic cobra. Só se conhece na consola da Anthropic (Usage/Cost). O VendaFlow **nunca** apresenta o reservado nem o estimado como faturado | Reconciliação mensal manual (secção 3.10) |

Regra de interface: o painel mostra "gasto estimado" (estimado + assumido) e "reservado agora" separados. A palavra "faturado" não aparece.

Colunas novas propostas em `execucoes` (migração aditiva, secção 10.A):

| Coluna | Tipo | Uso |
|---|---|---|
| `chave_idempotencia` | `uuid not null default gen_random_uuid()` | Proteção contra duplo clique; `unique (user_id, chave_idempotencia)`. O `default` existe **só** para preencher as linhas antigas na migração (cada uma recebe um UUID distinto, por isso o índice único não falha). As chamadas novas continuam a exigir chave explícita: `reservar_execucao` recusa `p_chave_idempotencia` nula e a rota recusa pedidos sem chave (400, secção 3.9); o `default` nunca é usado pelo caminho novo |
| `origem_custo` | `text check in ('tokens_reportados','reserva_assumida','sem_custo')` | Diz de onde vem `custo_estimado_usd` |
| `pedido_anthropic_id` | `text null` (≤ 200) | `request-id` da resposta, para reconciliar com a consola |
| `excedeu_reserva` | `boolean not null default false` | Custo estimado acima do reservado (secção 3.6) |
| `reconciliado_em` | `timestamptz null` | Data da última reconciliação manual |
| `entregavel_id` | `uuid null references entregaveis on delete set null` | Já previsto no contrato MVP-1A (2.2); só entra no MVP-1B |

Nenhuma coluna existente muda de nome ou de significado.

### 3.2 Ciclo de vida de uma execução

```
                 ┌──────────────── limites excedidos ───────────────► bloqueada_por_limite (final)
pedido ─► reservar ─┤
                 └─► pendente ─► iniciar ─► em_curso ─┬─ resposta + tokens ───► concluida (final)
                         │                            ├─ erro antes de consumir ► falhou (final)
                         │                            └─ resultado desconhecido ─► por_reconciliar
                         └── expirou sem iniciar (> 10 min) ──► falhou (final, sem custo)
por_reconciliar ─► reconciliar (manual, servidor) ─► concluida | falhou (final)
```

### 3.3 Operações (todas no servidor, todas transacionais)

| Operação | Entrada | O que faz | Resultado |
|---|---|---|---|
| **Criar + reservar** (`reservar_execucao`) | `user_id`, `agente`, `tipo`, `modelo`, `custo_reservado`, `chave_idempotencia` | Numa só transação: (1) se já existe execução com a mesma chave, devolve-a sem criar nada; (2) obtém o bloqueio global de limites; (3) expira reservas antigas (secção 3.8); (4) soma gastos do dia e do mês; (5) decide; (6) grava `pendente` ou `bloqueada_por_limite`; (7) regista o evento | `{id, estado, permitido, motivo, gasto_dia, gasto_mes}` |
| **Iniciar** (`iniciar_execucao`) | `id`, `user_id` | `pendente → em_curso`. Recusa se a reserva expirou | `ok` / erro |
| **Concluir** (`concluir_execucao`) | `id`, `user_id`, `modelo`, `tokens_entrada`, `tokens_saida`, `custo_estimado`, `pedido_anthropic_id` | `em_curso → concluida`; grava tokens e custo com `origem_custo = 'tokens_reportados'`; marca `excedeu_reserva` se aplicável. Só uma vez | `ok` / erro "já concluída" |
| **Falhar** (`falhar_execucao`) | `id`, `user_id`, `erro`, `consumiu` (sim / não / desconhecido) | Erro **antes** de qualquer consumo (`consumiu = não`): `→ falhou`, custo 0, `origem_custo = 'sem_custo'`. Com consumo conhecido: `→ falhou` com o custo dos tokens. Com consumo desconhecido (tempo esgotado, rede cortada a meio): `→ por_reconciliar` com custo assumido | `ok` |
| **Reconciliar** (`reconciliar_execucao`) | `id`, `user_id`, custo confirmado, nota | Valida que a execução pertence a `user_id` (vindo só de `getClaims()`, secção 6.6) e está em `por_reconciliar` (outro dono ou outro estado → erro, nada muda); acção manual do dono através de uma rota do servidor, após consultar a consola da Anthropic. Regista o valor anterior no histórico | `ok` |

A interface **nunca** chama estas operações diretamente. Chama as rotas `/api/ia/*`, que as invocam (secção 6).

### 3.4 Registo de tokens

- Fonte única: `response.usage` (e `usage.iterations` quando há tentativa de recurso). O cálculo continua em `custoDaResposta` (`custos.ts`), testado.
- A função SQL valida apenas a forma (inteiros ≥ 0; custo ≥ 0; custo coerente com tokens × preço conservador como teto). Não recalcula preços, para não duplicar a tabela.
- Tokens de cache contam ao preço de entrada (regra atual, estimativa por excesso).

### 3.5 Cálculo dos limites (fonte única: SQL)

| Limite | Valor | Âmbito |
|---|---|---|
| Por operação | $0,50 | Custo reservado da execução |
| Por dia | $5,00 | **Global** (D-G6-2), dia de Luanda (`Africa/Luanda`, UTC+1, sem hora de verão) |
| Por mês | $30,00 | **Global** (D-G6-2), mês de Luanda |

- O que conta (regra única para SQL, TypeScript e painel):

  | Estado | Dentro da validade (≤ 10 min) | Expirada (> 10 min) |
  |---|---|---|
  | `pendente` (nunca chamou a IA, porque a IA só é chamada depois de `iniciar`) | reserva | **0**: passa a `falhou` sem custo (`origem_custo = 'sem_custo'`) |
  | `em_curso` (a IA pode ter consumido tokens) | `max(estimado, reservado)` | **reserva inteira**: passa a `por_reconciliar` com custo assumido; enquanto a transição não for gravada, os cálculos já a contam como reserva inteira |
  | `por_reconciliar` | reserva inteira (custo assumido) | igual |
  | `concluida`, `falhou` | custo estimado | igual |
  | `bloqueada_por_limite` | 0 | 0 |

- Diferença face a hoje (`custoQueConta` em `limites.ts`, CONFIRMADO): hoje uma reserva expirada conta só o custo estimado, que é 0 se a gravação final falhou. Com este contrato, uma execução **`em_curso` expirada com resultado desconhecido nunca passa automaticamente a custo zero**. Só um `pendente` expirado (sem chamada à IA) conta 0.
- Chegar exatamente ao limite é permitido; passar, não (regra atual mantida).
- Contas em micro-dólares inteiros (`numeric` arredondado a 6 casas, sempre para cima).
- `limites.ts` mantém-se como função pura para o painel e para os testes, **atualizado na etapa B** para a regra acima; um **teste de paridade** garante que SQL, TypeScript e os valores apresentados no painel coincidem nos casos de fronteira (secção 5.4).
- Contabilidade individual: cada execução guarda `user_id`; o painel mostra o gasto do utilizador e o gasto global.

### 3.6 Reserva suficiente e excesso

- Fórmula: `reserva = custoReservaUsd(entrada_estimada, max_tokens) × M`, em que `custoReservaUsd` usa o preço conservador ($10 / $50 por milhão de tokens, CONFIRMADO em `custos.ts`) e `M` é o multiplicador de tentativas.
- **Valor de `M` no teste de ligação (MVP-0) e no MVP-1: `M = 1`.** Justificação: com `fallbacks: "default"` (CONFIRMADO em `teste-ligacao.ts`), uma recusa pode gerar **uma** segunda tentativa noutro modelo (**HIPÓTESE**: o número e o modelo de recurso não foram verificados). A tentativa principal no Opus 5.5 custa no máximo $4 / $20 por milhão; a diferença para o preço conservador ($6 / $30) cobre uma tentativa de recurso com os mesmos tokens num modelo que custe até $6 / $30 por milhão. Assim, `M = 1` já cobre "principal + 1 recurso" nesse intervalo de preços.
- `M` passa a **2** se se verificar uma destas condições: (a) o modelo de recurso custar mais de $6 / $30 por milhão; (b) puder haver mais de uma tentativa de recurso; (c) o modelo principal mudar para um mais caro do que o Opus 5.5. A verificação faz parte da etapa C, com `usage.iterations` de respostas reais. **Resultado (C.4, 19/12/2026):** nas 2 chamadas reais, o custo gravado ($0,000300 = 30 + 9 tokens a $4 / $20) é exatamente o de uma só tentativa e ficou abaixo da reserva ($0,015640), sem `excedeu_reserva`. **`M = 1` mantém-se.** Limite da prova: o campo `usage.iterations` não foi lido diretamente; a conclusão vem do custo, e uma recusa com recurso a outro modelo não ocorreu, por isso o caso (b) continua por observar.
- As repetições automáticas do SDK (`maxRetries: 2`, CONFIRMADO em `cliente.ts`) só ocorrem em erros temporários (429, 5xx, rede); a hipótese de que pedidos recusados com erro não são faturados está **NÃO VERIFICADA** e entra na reconciliação mensal (3.10).
- Se mesmo assim o custo estimado exceder o reservado, o registo guarda a verdade (`excedeu_reserva = true`) e o excesso entra nos limites a partir da execução seguinte. O excesso máximo possível fica documentado e testado.

### 3.7 Libertação de reservas

Uma reserva liberta-se **sempre por mudança de estado**, nunca por apagamento:
- `concluida` / `falhou` → passa a contar o custo estimado (normalmente menor que a reserva);
- `bloqueada_por_limite` → conta 0;
- expiração → ver 3.8.

### 3.8 Expiração e recuperação de falhas

| Situação | Hoje (CONFIRMADO) | Contrato |
|---|---|---|
| Gravação final falha (`atualizar()` só regista no log, `teste-ligacao.ts`) | Ao fim de 10 min a reserva expira e o custo conta **$0** | A rota repete `concluir_execucao` uma vez; se falhar de novo, a execução fica `em_curso`. Na reserva seguinte, `reservar_execucao` passa-a a `por_reconciliar` com **custo assumido = reserva** |
| A função do servidor para (tempo máximo 60 s) | Igual ao anterior | Distinguir os dois casos (mais de 10 min): **`pendente` expirado** vira `falhou`, custo 0, porque nunca chegou a chamar a IA; **`em_curso` expirado** vira `por_reconciliar` com custo assumido = reserva, nunca 0 |
| A IA respondeu mas a resposta perdeu-se | Custo 0 após 10 min | `por_reconciliar` com custo assumido; o `pedido_anthropic_id`, se existir, permite confirmar na consola |
| Erro da IA antes de consumir (401, 402, 429, sem rede antes do envio) | `falhou`, custo 0 | Igual (`consumiu = não`) |
| Tempo esgotado a meio | `falhou`, custo 0 | `por_reconciliar` (`consumiu = desconhecido`) |

Validade da reserva: 10 minutos (valor atual de `VALIDADE_RESERVA_MS`), mantida.

### 3.9 Idempotência e repetições

- **Chave de idempotência:** gerada pelo navegador **por ação do utilizador** (um UUID por clique em "Testar" ou "Gerar"), enviada no corpo do pedido à rota, guardada em `execucoes.chave_idempotencia`, única por `(user_id, chave_idempotencia)`.
- Pedido repetido com a mesma chave: não cria execução nem chama a IA; devolve o estado da execução existente (`em_curso` → "ainda a processar"; `concluida` → o mesmo resultado).
- Chave ausente ou inválida: a rota recusa (400). O servidor **não** inventa uma chave, porque isso anularia a proteção contra duplo clique.
- **Repetições automáticas:** só as do SDK da Anthropic (2, para erros temporários), **dentro da mesma execução e da mesma reserva**. Proibido acrescentar outro ciclo de repetições.
- **Nova tentativa** pedida pelo utilizador = nova execução, nova chave, nova verificação de limites. No MVP-1B, máximo de 2 tentativas técnicas por grupo (contrato MVP-1A, 3.3).
- **Harmonização com o contrato MVP-1A** (2.2, 3.4 e 3.5): a mesma regra aplica-se a `execucoes` e a `entregaveis`. Nos dois casos a chave é `uuid`, gerada pelo navegador por clique, reenviada igual nas repetições, única por `(user_id, chave_idempotencia)`, obrigatória nas chamadas novas e com `default gen_random_uuid()` só para as linhas antigas.
  - Uma geração usa **uma única chave**, enviada pela rota tanto a `reservar_execucao` como à criação do entregável. Por isso, uma repetição devolve a mesma execução e o mesmo entregável.
  - A decisão humana (`POST /api/entregaveis/{id}/decisao`, contrato MVP-1A 3.5) tem a sua própria chave, por clique.
  - Qualquer mudança a esta regra altera os dois contratos no mesmo commit.

### 3.10 Histórico de auditoria

- `execucoes`: os estados finais (`concluida`, `falhou`, `bloqueada_por_limite`) são **imutáveis**. Um trigger recusa qualquer UPDATE a uma linha final, exceto a reconciliação de `por_reconciliar`, feita pela função própria.
- Nova tabela `execucoes_eventos` (só acrescentar): `id`, `execucao_id`, `user_id`, `evento` (`reservada`, `bloqueada`, `iniciada`, `concluida`, `falhou`, `expirada`, `por_reconciliar`, `reconciliada`), `estado_anterior`, `estado_novo`, `dados jsonb` (valores antes e depois), `ator` (`servidor`, `expiracao`, `reconciliacao`), `criado_em` (relógio da base).
  - Escrita: só pelas funções privilegiadas.
  - Leitura: o dono lê os seus eventos (RLS com `user_id`).
  - Ninguém tem UPDATE nem DELETE (exceto a cascata ao apagar a conta em `auth.users`).
- Reconciliação mensal: o dono compara o total "estimado + assumido" do mês com o valor da consola da Anthropic e regista diferenças com `reconciliar_execucao`. Diferenças acima de 10% abrem uma revisão da tabela de preços.

---

## 4. Estados financeiros

### 4.1 Estados

`pendente` · `em_curso` · `concluida` · `falhou` · `bloqueada_por_limite` · **`por_reconciliar`** (novo; acrescentar ao check de `estado`).

### 4.2 Transições permitidas

| De | Para | Quem | Condição |
|---|---|---|---|
| — | `pendente` | Servidor (`reservar_execucao`) | Limites permitem; chave de idempotência nova |
| — | `bloqueada_por_limite` | Servidor (`reservar_execucao`) | Limite por operação, dia ou mês excedido |
| `pendente` | `em_curso` | Servidor (`iniciar_execucao`) | Reserva dentro da validade |
| `pendente` | `falhou` | Servidor (falha ou expiração) | Sem chamada à IA; custo 0 |
| `em_curso` | `concluida` | Servidor (`concluir_execucao`) | Resposta com `usage` |
| `em_curso` | `falhou` | Servidor (`falhar_execucao`) | Consumo conhecido (0 ou tokens) |
| `em_curso` | `por_reconciliar` | Servidor (`falhar_execucao` ou expiração) | Consumo desconhecido |
| `por_reconciliar` | `concluida` / `falhou` | Servidor (`reconciliar_execucao`, ação do dono) | Valor confirmado na consola da Anthropic |

### 4.3 Transições proibidas (exemplos)

- Qualquer transição a partir de `concluida`, `falhou` ou `bloqueada_por_limite`.
- `bloqueada_por_limite → pendente` (desbloquear à força).
- `concluida → por_reconciliar`.
- Qualquer escrita em `execucoes` feita pelo navegador (`authenticated`), depois da etapa D.
- DELETE de execuções por `authenticated` (só a cascata ao apagar a conta).
- Alterar `custo_previsto_usd`, `custo_estimado_usd`, `tokens_*`, `user_id`, `criado_em` depois do estado final.

---

## 5. Proteção transacional

### 5.1 Requisitos

| Requisito | Como |
|---|---|
| Reserva atómica | `reservar_execucao` decide e grava na **mesma transação** |
| Pedidos simultâneos | `pg_advisory_xact_lock` com uma chave fixa global (por exemplo `hashtextextended('vendaflow:limites_ia', 0)`): as reservas são feitas uma de cada vez; o bloqueio liberta-se no fim da transação. Com um só utilizador, a fila é irrelevante para o desempenho |
| Limites por período | Soma calculada dentro da transação, depois do bloqueio, com o relógio da base (`now()`) e o fuso `Africa/Luanda` |
| Bloqueio antes do consumo | A IA só é chamada depois de `reservar_execucao` devolver `permitido = true` **e** de `iniciar_execucao` ter sucesso |
| Dupla cobrança | Chave de idempotência única (3.9); `concluir_execucao` só aceita `em_curso` (segunda chamada → "já concluída", sem alterar valores) |
| Repetições controladas | Só as do SDK, dentro da mesma reserva (3.9) |
| Auditoria | Evento em `execucoes_eventos` em cada transição (3.10) |
| Tempo limite | Catálogo de testes (CONFIRMADO, leitura de `pg_roles` na G.7-A.2): `authenticator` tem `statement_timeout = 8s` e `lock_timeout = 8s`; `authenticated` tem `statement_timeout = 8s`; `anon` tem `3s`; `service_role` **não tem configuração própria**. Que os 8 s do `authenticator` se aplicam aos pedidos com a chave secreta (papel `service_role`) era HIPÓTESE e está **CONFIRMADO** pela V2 na etapa C (C.5, 19/12/2026): por HTTP com a chave secreta, `statement_timeout = 8s` e `lock_timeout = 8s`, papel `service_role`. As funções privilegiadas definem também um `lock_timeout` próprio (`set lock_timeout = '5s'` na definição), que é o que decide primeiro: com o bloqueio retido, a reserva falhou com `55P03` aos 5,36 s (C5). Bloqueio não obtido → a rota responde "tente de novo", nada é gasto |

### 5.2 Testes de concorrência (obrigatórios na etapa C)

| # | Cenário | Resultado esperado |
|---|---|---|
| C1 | 10 pedidos em paralelo, cada um com reserva de $0,50, com o gasto do dia em $3,00 | Exatamente 4 aceites (fica $5,00), 6 `bloqueada_por_limite` |
| C2 | 2 pedidos em paralelo com a **mesma** chave de idempotência | 1 execução criada; o outro recebe a mesma |
| C3 | `concluir_execucao` chamada 2 vezes em paralelo para o mesmo id | 1 sucesso, 1 "já concluída"; valores da primeira |
| C4 | Reserva em paralelo com uma conclusão que liberta reserva | Nenhum estado intermédio permite ultrapassar o limite |
| C5 | Bloqueio retido por uma transação longa | O segundo pedido falha com tempo limite, sem execução órfã nem custo |

Os testes de concorrência exigem ligações paralelas reais à base de testes (script Node com a chave secreta de **testes**, a partir de um ambiente com rede para o projeto). O contentor atual bloqueia o endereço do projeto (dependência 11.2).

### 5.3 Testes de fronteira (obrigatórios)

| # | Caso | Esperado |
|---|---|---|
| F1 | Reserva de $0,500000 | Permitido |
| F2 | Reserva de $0,500001 | Bloqueado (`motivo = execucao`) |
| F3 | Gasto do dia $4,50 + reserva $0,50 | Permitido (= $5,00) |
| F4 | Gasto do dia $4,50 + reserva $0,500001 | Bloqueado pelo limite **por execução** (`motivo = execucao`), verificado primeiro (ordem execução → mês → dia). Texto corrigido na etapa B; a fronteira do dia está em F4b ($4,60 + $0,400001 → `dia`) e F4c ($4,60 + $0,40 = $5,00 → permitido) |
| F5 | Gasto do mês $29,90 + reserva $0,10 | Permitido (= $30,00) |
| F6 | Gasto do mês $29,90 + reserva $0,100001 | Bloqueado (`mes`) |
| F7 | Execução às 23:59:59 de Luanda e outra às 00:00:00 | Contam em dias diferentes |
| F8 | Último dia do mês às 23:30 UTC (= 00:30 de Luanda do dia 1) | Conta no mês novo |
| F9 | Reserva com 9:59 min e com 10:01 min | 9:59: conta como reserva. 10:01: `pendente` conta 0 (passa a `falhou`); `em_curso` conta a reserva inteira (passa a `por_reconciliar`) (3.5, 3.8) |
| F10 | `por_reconciliar` | Conta a reserva inteira |
| F11 | Valores negativos, `NaN`, tokens não inteiros | Recusados |

### 5.4 Paridade SQL ↔ TypeScript

Os casos F1–F10 correm contra `avaliarLimites` (`limites.ts`) e contra `reservar_execucao`; os resultados têm de coincidir. Qualquer mudança de limites altera os dois sítios no mesmo commit.

Ficheiro único de casos (etapa B): [`supabase/verificacao/casos-fronteira.json`](../supabase/verificacao/casos-fronteira.json), com os instantes relativos a uma âncora (`agora`, `inicio_dia`, `inicio_mes`). É lido por `src/lib/ia/paridade.test.ts` e será lido pelo script SQL da etapa C. Diferença conhecida até à etapa E: a mensagem de "$0,500001" já está corrigida no TypeScript ("até $0,500001") e ainda não no SQL; a paridade compara `permitido` e `motivo`, não o texto.

---

## 6. Arquitetura privilegiada

### 6.1 Mecanismo de acesso escolhido

O servidor (rotas Next.js na Vercel) usa um **segundo cliente Supabase**, só do servidor, com a **chave secreta** (`sb_secret_…`). O pedido passa pela Data API (PostgREST), que o executa com o papel `service_role`.

### 6.2 Funções em esquema privado e a Data API (PostgREST)

- **Uma função num esquema privado NÃO fica acessível por RPC.** A Data API só serve os esquemas listados em "Exposed schemas" (por omissão `public` e `graphql_public`). A configuração atual dos dois projetos é **NÃO VERIFICADA** (fica no painel, em Integrations > Data API > Settings; não aparece no catálogo da base: o papel `authenticator` só tem `statement_timeout`, `lock_timeout` e `session_preload_libraries`, CONFIRMADO).
- **A documentação oficial do Supabase diz que funções `SECURITY DEFINER` nunca devem ser criadas num esquema exposto** (CONFIRMADO, guia de RLS do Supabase).
- Desenho que respeita as duas regras:
  1. **Lógica** em funções `SECURITY DEFINER` no esquema **`privado`** (não exposto), com dono `postgres`.
  2. **Ponto de entrada** em funções finas no esquema `public`, `SECURITY INVOKER`, que só chamam a função privada correspondente. São estas que a Data API serve por RPC.
  3. **Permissões (matriz completa):**

     | Objeto | `service_role` | `authenticated` | `anon` / `PUBLIC` |
     |---|---|---|---|
     | Esquema `privado` | `USAGE` | `USAGE` (só por causa da exceção da 7.4; sozinho não dá acesso a nenhuma função) | nada |
     | Funções financeiras (`reservar`, `iniciar`, `concluir`, `falhar`, `reconciliar`), privadas e de entrada | `EXECUTE` | **nada** | nada |
     | Funções de validação do sistema (Revisor, validação técnica), privadas e de entrada | `EXECUTE` | **nada** | nada |
     | `decidir_entregavel` (privada e de entrada), **única exceção** | nada (não precisa) | `EXECUTE` | nada |
     | Funções de trigger (7.3, 8.2) | nada | nada | nada |

     - **Regra:** `authenticated` **não pode executar nenhuma função financeira nem de validação do sistema**. A exceção mínima é `decidir_entregavel` (7.4).
     - Cada migração faz primeiro `REVOKE EXECUTE … FROM PUBLIC, anon, authenticated` em **todas** as funções novas e só depois concede o que está na matriz.
     - Nenhuma migração usa `GRANT … ON ALL FUNCTIONS IN SCHEMA privado` nem altera os privilégios por omissão do esquema `privado` para `authenticated`. Assim, uma função privada nova nasce inacessível a `authenticated`.
  4. Chamado com a sessão do utilizador, uma função financeira falha com `42501` no PostgreSQL (sem EXECUTE). O código HTTP que o PostgREST devolve nesse caso é **403** com código `42501` (**CONFIRMADO** em V1, etapa C, 19/12/2026), e a tentativa não cria nenhuma linha. Chamado com a chave secreta, funciona (HTTP 200).

### 6.3 Regras de EXECUTE (não confiar nos valores por omissão)

- **CONFIRMADO no catálogo de testes:** os privilégios por omissão para funções criadas por `postgres` no esquema `public` dão `EXECUTE` só a `postgres`; para tabelas, `anon`, `authenticated` e `service_role` recebem apenas `Dxtm` (sem leitura nem escrita). As funções criadas por `supabase_admin` dão `EXECUTE` a `anon`, `authenticated` e `service_role`.
- O PostgreSQL concede por omissão `EXECUTE` ao pseudo-papel `PUBLIC` em qualquer função nova, e uma regra por esquema só **acrescenta** privilégios a essa base. Por isso: **cada migração revoga explicitamente** `EXECUTE` de `PUBLIC`, `anon` e `authenticated` e concede só o necessário.
- Verificação obrigatória após cada migração: `has_function_privilege` para `anon`, `authenticated` e `service_role` em **cada** função dos esquemas `privado` e `public` (não só nas novas), comparada com a matriz da 6.2. Os resultados esperados entram nos critérios de aceite:
  - `has_function_privilege('authenticated', <função>, 'EXECUTE')` = **falso** em todas as funções, exceto `privado.decidir_entregavel` e `public.decidir_entregavel` (verdadeiro);
  - `has_function_privilege('anon', <função>, 'EXECUTE')` = **falso** em todas;
  - `has_function_privilege('service_role', <função>, 'EXECUTE')` = **verdadeiro** nas financeiras e de validação e **falso** em `decidir_entregavel`;
  - `has_schema_privilege('anon', 'privado', 'USAGE')` = **falso**.
- **Sem SQL dinâmico inseguro:** as migrações e funções não usam `EXECUTE` com texto construído (`EXECUTE format(…)`, `EXECUTE '…' ||`). Verificação estática em cada etapa: procurar `EXECUTE` dentro de corpos `plpgsql` nas migrações novas; resultado esperado: 0 ocorrências (verificação V5, secção 11.13).

### 6.4 `SECURITY DEFINER` e `search_path`

- Todas as funções (privadas e de entrada) com `set search_path = ''` e nomes totalmente qualificados (`public.execucoes`, `pg_catalog.now()`).
- Dono `postgres` (que tem `BYPASSRLS`, CONFIRMADO). As funções aplicam elas próprias as regras de dono, porque o RLS não se aplica ao dono da função:
  - nas funções do `service_role`, com `where user_id = p_user_id`;
  - em `decidir_entregavel`, com `where user_id = auth.uid()`, sem parâmetro de utilizador (7.4).
- Sem SQL dinâmico. Parâmetros com tipos estritos (`uuid`, `integer`, `numeric(10,6)`), validados no início de cada função.
- O Security Advisor tem de continuar com 0 alertas (`function_search_path_mutable` incluído).

### 6.5 Comportamento do `service_role`

| Facto | Estado |
|---|---|
| `service_role` tem `BYPASSRLS` | CONFIRMADO (catálogo) |
| `service_role` **não** tem SELECT/INSERT/UPDATE/DELETE nas 6 tabelas (só `Dxtm`) | CONFIRMADO (catálogo) |
| Com a chave secreta, `auth.uid()` é nulo dentro das funções (não há JWT de utilizador) | HIPÓTESE forte (o papel vem da chave, não de uma sessão); confirmar no teste B |
| A chave secreta devolve 401 se for usada num navegador (detetado pelo `User-Agent`) | CONFIRMADO (documentação oficial do Supabase) |
| As chaves antigas `service_role` (JWT) funcionam até ao fim de 2026 | CONFIRMADO (documentação oficial); usar só o formato novo `sb_secret_…` |

**Decisão de privilégios mínimos:** o `service_role` continua **sem** CRUD nas tabelas. Recebe apenas `USAGE` em `privado` e `EXECUTE` nas funções financeiras e de validação. Assim, uma chave secreta exposta não lê nem escreve diretamente nas tabelas pela Data API; só consegue chamar funções que impõem as regras. (Continua a poder usar a API de administração do Auth; ver 6.7.)

### 6.6 Identidade e risco de falsificação do `user_id`

- Como `auth.uid()` não existe no caminho privilegiado, as funções recebem `p_user_id`.
- **Regra:** a rota obtém o `user_id` **só** de `supabase.auth.getClaims()` (assinatura do JWT verificada, como já faz `utilizadorAutenticado`), **nunca** do corpo, da query ou de cabeçalhos do pedido.
- A função valida: `p_user_id` não nulo e existente em `auth.users`; em `iniciar`, `concluir`, `falhar` e `reconciliar`, que a execução pertence a `p_user_id`.
- Um único módulo do servidor (proposta: `src/lib/ia/financeiro.ts`) recebe o cliente da sessão, obtém o `user_id` e chama as funções. As rotas não chamam o cliente privilegiado diretamente.
- Teste obrigatório: nenhuma rota lê `user_id` do pedido (verificação estática + teste unitário do módulo).
- Risco residual: um erro no código do servidor que passe o `user_id` errado. Mitigação: o módulo único, os testes e a revisão.

### 6.7 Proteção da credencial

| Medida | Detalhe |
|---|---|
| Nome da variável | `SUPABASE_SECRET_KEY`, **sem** `NEXT_PUBLIC_` |
| Onde existe | Só nas variáveis da Vercel (uma por ambiente, D-G6-4) e no `.env.local` do programador (que não vai para o Git). Nunca no chat, no código, na base ou nos registos |
| Onde é lida | Só em `src/lib/supabase/admin.ts` (novo), com `import "server-only"` |
| Verificação no build | A chave não aparece em `.next/static` nem no repositório (o mesmo teste já feito à chave da Anthropic no MVP-0) |
| Navegador | A chave secreta é recusada pelo Supabase com 401 se usada num navegador (CONFIRMADO) |
| Rotação | Uma chave por ambiente; em caso de suspeita, revogar no painel e criar outra sem afetar as restantes |
| Dano máximo se fugir | Chamar as funções privilegiadas (sempre limitadas pelas regras e pelos limites globais); usar a API de administração do Auth. Mitigação: revogação imediata da chave |

### 6.8 Alternativas avaliadas

| Alternativa | Avaliação |
|---|---|
| Expor o esquema `privado` na Data API | **Rejeitada**: contraria a documentação (definer em esquema exposto) e a configuração fica fora das migrações (diverge entre ambientes) |
| Funções `SECURITY DEFINER` diretamente em `public`, `EXECUTE` só ao `service_role` | Funciona, mas contraria a recomendação oficial; **rejeitada** em favor de 6.2 |
| Ligação direta ao Postgres a partir da Vercel, com um papel dedicado | **Rejeitada no MVP**: exige a palavra-passe da base como segredo, gestão de ligações e uma dependência nova (`pg`) |
| Edge Function do Supabase | **Rejeitada no MVP**: infraestrutura nova; a chave da Anthropic teria de viver num segundo sítio |
| Funções chamadas com a sessão do utilizador (opção B da G.6) | Mantida como **alternativa** se D-G6-1 não for aprovada: dá atomicidade e idempotência, mas não protege contra custos declarados falsos |

---

## 7. Proteção das validações do Brain

### 7.1 Conceitos (PRD-V2, 6.3; contrato MVP-1A, 3–4)

| Conceito | Significado | Quem decide | Evidência exigida |
|---|---|---|---|
| **Aprovação humana** | O dono aprova um entregável | Utilizador | Decisão registada com identidade e data |
| **Parecer do Revisor** | Resultado da revisão (regras + IA) | Servidor (Revisor) | `parecer_revisor` (jsonb) + execução do Revisor |
| **Validação técnica** | Cumpre regras: políticas, formato, cálculos | Servidor | Parecer "aprovado" |
| **Validação comercial** | Funcionou no mercado | Servidor, a partir de resultados reais (MVP-2) | Dados do Monitor (por exemplo, CPA real abaixo do máximo com 30+ pedidos entregues). **Nunca por clique** |
| **Preferência autorizada** | Regra de estilo que os agentes devem respeitar | Utilizador | Criada por ação explícita ("Lembrar para as próximas vezes" ou registo no ecrã) |

### 7.2 Quem pode alterar cada campo

| Campo | entregaveis | preferencias | marcas |
|---|---|---|---|
| `validado_preferencia` | Só `decidir_entregavel` (ao aprovar) | Utilizador (é a sua preferência) | Utilizador (confirma a marca) |
| `validado_tecnica` | Só servidor, com parecer aprovado | Só servidor | Só servidor |
| `validado_comercial` | Só servidor, a partir do MVP-2; até lá, sempre `false` | Igual | Igual |
| `origem` | — | Utilizador: `utilizador` ou `correcao`; **`sistema` só servidor** | — |
| `estado` | Transições do servidor (secção 3.2 do contrato MVP-1A) só pelo servidor; decisões humanas só por `decidir_entregavel` | — | — |
| `parecer_revisor` (MVP-1B) | Só servidor | — | — |

### 7.3 Mecanismo

1. **Trigger de campos protegidos** (`BEFORE INSERT OR UPDATE`) em `entregaveis`, `preferencias` e `marcas`:
   - **A função do trigger é obrigatoriamente `SECURITY INVOKER`** (o valor por omissão do PostgreSQL, declarado de forma explícita na migração), com `set search_path = ''`.
     - Motivo: numa função `SECURITY DEFINER`, `current_user` é sempre o dono da função (`postgres`). A verificação seria sempre falsa e a proteção nunca atuaria.
     - Numa função INVOKER, `current_user` é o papel de quem executou a instrução que disparou o trigger.
   - **Caminho `authenticated`** (navegador, ou rota com a sessão do utilizador):
     - `current_user = 'authenticated'`;
     - no UPDATE, o trigger recusa (erro, nada muda) qualquer alteração de `validado_tecnica`, `validado_comercial`, `parecer_revisor`, `revisor_execucao_id` e a passagem para `origem = 'sistema'`;
     - no INSERT, força esses campos aos valores por omissão (`false`, `null`, `origem ≠ 'sistema'`).
   - **Caminho privilegiado** (funções `SECURITY DEFINER` de `privado`, chamadas pelo `service_role` ou, no caso de `decidir_entregavel`, por `authenticated`):
     - a instrução que dispara o trigger corre dentro da DEFINER, por isso `current_user = 'postgres'` (dono da função) e o trigger deixa gravar;
     - as regras de negócio (parecer aprovado, dono, transição válida) são aplicadas pela própria função e pelos checks da base (ponto 3).
   - **Distinção de privilégios:** a proteção assenta em dois factos.
     - (a) Só as funções DEFINER mudam `current_user` para `postgres`.
     - (b) `authenticated` não tem EXECUTE em nenhuma função que grave campos do sistema. A única que pode executar, `decidir_entregavel`, só grava `estado`, `validado_preferencia` e a decisão, nunca `validado_tecnica`, `validado_comercial` nem `parecer_revisor` (7.4).
     - **Esta distinção só funciona porque o caminho privilegiado usa outro papel** (D-G6-1).
   - **Testes obrigatórios (etapa E):**
     - T1. Com `set local role authenticated` e claims de A: INSERT com `validado_tecnica = true` → gravado como `false`. UPDATE para `validado_tecnica = true`, `validado_comercial = true`, `parecer_revisor` ou `origem = 'sistema'` → recusado. Testar nas 3 tabelas.
     - T2. Com `set local role service_role`, a função privilegiada de validação grava `validado_tecnica = true` com parecer aprovado → aceite. Sem parecer aprovado → recusado pelo check.
     - T3. `decidir_entregavel` chamada por `authenticated` aprova (`validado_preferencia = true`), mas não consegue alterar `validado_tecnica`.
     - T4. `pg_proc.prosecdef = false` para a função do trigger.
     - Os testes T1–T4 correspondem à verificação V6 (secção 11.13).
2. **`entregaveis` sem escrita direta:** depois da etapa E, `authenticated` fica só com SELECT em `entregaveis`. Todas as escritas passam por funções (geração e revisão pelo servidor; decisões humanas por `decidir_entregavel`).
3. **Checks na base** (defesa em profundidade, já previstos no contrato MVP-1A, 2.2):
   - `estado <> 'aprovado' or (parecer_revisor->>'resultado' = 'aprovado' and validado_tecnica)`;
   - `not validado_tecnica or (parecer_revisor->>'resultado' = 'aprovado' and revisor_execucao_id is not null)` (coluna nova `revisor_execucao_id uuid references execucoes`);
   - `estado <> 'rejeitado' or comentario is not null`.
4. **Validação comercial:** o trigger recusa `validado_comercial = true` até ao MVP-2, mesmo vindo do servidor; no MVP-2 só uma função própria, alimentada pelos resultados do Monitor e com a evidência gravada, a pode ativar.

### 7.4 Decisão humana com histórico imutável

- Função `decidir_entregavel(id, decisao, comentario, chave_idempotencia)` (lógica em `privado`, entrada em `public`). É a **única exceção** à regra de que `authenticated` não executa funções privilegiadas (6.2). Aqui a identidade vem de `auth.uid()`, porque quem decide é mesmo o utilizador; não há parâmetro `user_id`.
- **Permissões mínimas** (concedidas só na etapa E, nunca antes):
  - `GRANT USAGE ON SCHEMA privado TO authenticated`;
  - `GRANT EXECUTE` em `privado.decidir_entregavel` e em `public.decidir_entregavel` a `authenticated`;
  - todas as outras funções de `privado` continuam sem EXECUTE para `authenticated` (matriz da 6.2).
  - O `USAGE` no esquema não dá acesso a nenhuma função sem `EXECUTE` próprio, nem a tabelas: `privado` não tem tabelas.
- **Validação do proprietário:** `auth.uid()` não nulo (anónimo ou chave secreta → erro); o entregável pertence a `auth.uid()` (outro dono → erro igual ao de "não existe", para não revelar ids).
- **Proteção contra decisões falsas:**
  - a função só aceita `decisao in ('aprovar','corrigir','rejeitar')`;
  - só atua na versão viva do grupo e só em transições da tabela do contrato MVP-1A (3.2);
  - `corrigir` e `rejeitar` exigem comentário (1–1000 caracteres);
  - aprovar exige `parecer_revisor->>'resultado' = 'aprovado'` e `validado_tecnica = true`, que só o servidor grava (7.3);
  - a função **nunca** escreve `validado_tecnica`, `validado_comercial`, `parecer_revisor` nem `origem = 'sistema'`;
  - a chave de idempotência evita decisões duplicadas (3.9);
  - cada decisão fica registada em `decisoes_entregaveis`.
- **Testes obrigatórios (etapa E):**
  - D1. `has_function_privilege('authenticated', 'public.decidir_entregavel(…)', 'EXECUTE')` = verdadeiro, e falso para todas as outras funções de `privado` e `public` (6.3).
  - D2. Utilizador B a decidir sobre um entregável de A → recusado, sem alteração e sem evento.
  - D3. Aprovar sem parecer aprovado → recusado.
  - D4. Chamada com a chave secreta (`auth.uid()` nulo) → recusada.
  - D5. `auth.uid()` dentro da DEFINER devolve o `sub` das claims da sessão. É **HIPÓTESE forte** (`auth.uid()` lê `request.jwt.claims`, um parâmetro da sessão, e não o papel) e é verificada aqui (verificação V3, secção 11.13).
- Ao aprovar: `estado = 'aprovado'`, `validado_preferencia = true`.
- Nova tabela **`decisoes_entregaveis`** (só acrescentar): `id`, `entregavel_id`, `user_id`, `versao`, `decisao` (`aprovar`/`corrigir`/`rejeitar`), `estado_anterior`, `estado_novo`, `comentario`, `criado_em` (relógio da base). Escrita só pela função; o dono lê as suas; ninguém altera nem apaga (exceto a cascata ao apagar a conta).
- "Lembrar para as próximas vezes": a mesma função cria a preferência com `origem = 'correcao'`, `ambito = 'copy'`, `validado_preferencia = true` (contrato MVP-1A, secção 4).

### 7.5 Preferências e marcas no ecrã

O utilizador continua a criar, editar, desativar e apagar as suas preferências e marcas diretamente (o RLS de dono mantém-se). O trigger só bloqueia os campos do sistema. Os agentes usam só preferências com `ativa = true` e `validado_preferencia = true`.

---

## 8. `atualizado_em`

### 8.1 Situação atual (CONFIRMADO)

| Tabela | Quem define hoje |
|---|---|
| `produtos`, `ofertas` | Relógio do **navegador** (`src/lib/use-produtos.ts`, `src/lib/supabase/mapeamento.ts`) |
| `execucoes` | Relógio do **servidor** Vercel (`teste-ligacao.ts`) |
| `entregaveis`, `preferencias`, `marcas` | Ainda nenhum código; só o `default now()` do INSERT |

Não há triggers (0 no esquema `public`). Um PC com o relógio errado grava datas erradas; a fusão de dados importados (`mesclarRegistos`, `src/lib/armazenamento.ts`) escolhe a versão "mais recente" por esta data.

### 8.2 Estratégia

- Uma função `public.definir_atualizado_em()` (`SECURITY INVOKER`, `set search_path = ''`) e um trigger **`BEFORE UPDATE`** em cada uma das 6 tabelas: `NEW.atualizado_em := now()` (relógio da base).
- **INSERT não é alterado:** a importação de dados locais (`migracao-local.tsx`) continua a conservar as datas originais de `criado_em` e `atualizado_em`.
- Efeito numa importação que atualize uma linha existente: a data passa a ser a do momento da importação. Aceite e documentado.
- O código pode continuar a enviar `atualizado_em`; o valor é ignorado no UPDATE. A interface passa a usar a linha devolvida pela base (o `mudarEstado` atualiza hoje a cache com a hora local; corrigir na etapa B ou E).
- `EXECUTE` da função de trigger: revogado de `PUBLIC`, `anon` e `authenticated`. Que o PostgreSQL não verifica o `EXECUTE` de uma função de trigger quando o trigger dispara é **HIPÓTESE forte**. É verificado na etapa E: um UPDATE feito como `authenticated` tem de atualizar `atualizado_em` mesmo sem EXECUTE (verificação V6, secção 11.13).
- **Nenhum trigger é criado nesta etapa.** Entra na etapa E (secção 10).

---

## 9. Efeito na referência da base

Depois das etapas A–E, a referência atual (22 objetos, 1 função, 0 triggers, md5 das políticas `b8188440…`) deixa de valer. Cada etapa regista a nova referência (contagens, md5 das políticas, ACL de tabelas e funções) no seu relatório. A G.6 / G.7-A fica como a última referência do estado anterior.

---

## 10. Plano de migrações

Ordem obrigatória: **A → B → C → D → E → F**. Cada etapa aplica-se primeiro no projeto de **testes**; a produção só recebe uma migração depois de a etapa equivalente passar em testes, numa etapa própria e com autorização para a organização Pro. **Nenhuma permissão atual é revogada antes de B e C estarem concluídas e validadas.**

Pré-requisitos comuns:
- decisões D-G6-1 a D-G6-4 aprovadas (**cumprido a 18/12/2026**);
- **separação de ambientes (D-G6-4) em vigor antes de B**, ou seja, antes de qualquer push com a adaptação dos serviços. A separação das bases já está em vigor (11.1, fechada a 18/12/2026); falta a chave secreta Supabase exclusiva de testes (V4);
- **antes de qualquer alteração em produção** (A, B, D ou E em produção): G1 aplicada em produção (11.3) e o histórico de migrações alinhado entre os ficheiros do repositório e os dois projetos (11.5). Uma etapa em produção não começa enquanto `list_migrations` de produção e os ficheiros de `supabase/migrations/` não coincidirem em versões e ordem.

### A. Funções financeiras aditivas

| Item | Conteúdo |
|---|---|
| Pré-requisitos | Este contrato aprovado; D-G6-1 e D-G6-2 aprovadas |
| Ficheiros | `supabase/migrations/…_integridade_financeira.sql` (novo) |
| Conteúdo | Esquema `privado`; colunas novas em `execucoes` (3.1); estado `por_reconciliar`; tabela `execucoes_eventos` com RLS de leitura do dono; funções `reservar`, `iniciar`, `concluir`, `falhar`, `reconciliar` (privadas + entrada em `public`); trigger de imutabilidade dos estados finais; `GRANT/REVOKE` de 6.2–6.3. **Não revoga nada existente** |
| Segurança | `search_path = ''`; `EXECUTE` só para `service_role`; RLS em `execucoes_eventos`; Security Advisor 0 alertas |
| Critérios | (1) migração aplicada só em testes; (2) `has_function_privilege` conforme a matriz da 6.2 em todas as funções (6.3): falso para `anon` e `authenticated`, verdadeiro para `service_role` nas funções financeiras; (3) chamada simulada em SQL com `set local role authenticated` → `42501`; (4) F1–F11 PASS em SQL; (5) a mesma chave de idempotência devolve a mesma execução; chave nula → recusada; (6) UPDATE direto numa execução final é recusado; (7) o código atual (teste de ligação) continua a funcionar sem alterações; (8) Security Advisor 0 alertas; (9) 0 ocorrências de SQL dinâmico nas funções novas (V5); (10) linhas antigas com `chave_idempotencia` distinta e não nula; (11) `auth.uid()` nulo dentro das funções no caminho `service_role` (simulado em SQL; prova HTTP em V1) |
| Testes | Fronteiras F1–F11; idempotência; imutabilidade; permissões por papel |
| Riscos | Baixo: nada usa ainda as funções. A chave de idempotência por omissão nas linhas antigas tem de ser única |
| Reversão | `drop schema privado cascade`; `drop table execucoes_eventos`; `drop function` das entradas em `public`; `alter table … drop column` das colunas novas; repor o check de `estado` |

#### Resultado da etapa A em testes (18/12/2026)

**Estado: CONCLUÍDA EM TESTES** (com uma exceção aceite no critério 8). Produção: **aplicada a 19/12/2026** (ver "Resultado da etapa A em produção", abaixo).

| Passo | O quê | Evidência |
|---|---|---|
| A.1 | Migração `supabase/migrations/20261218120000_integridade_financeira.sql`, verificação `supabase/verificacao/A_integridade_financeira_verificacao.sql` e reversão `supabase/verificacao/A_integridade_financeira_reversao.sql` (commit `aa00e77`) | PostgreSQL 16 local descartável: 110 PASS, 0 FAIL, antes e depois de reverter e reaplicar; reversão repõe o esquema anterior e recusa correr com execuções em `por_reconciliar`; `npm run check` com 192 testes |
| A.2 | Aplicada pelo dono no SQL Editor do `vendaflow-testes` | Leitura prévia (esquema `privado` 0, check de estado 1, colunas novas 0, `execucoes` 0, abertas 0, utilizadores 2); "Success. No rows returned" |
| A.3 | Script de verificação no `vendaflow-testes` | 114 linhas: **111 PASS**, 2 MANUAL, 1 INFO, **0 FAIL, 0 NÃO VERIFICADO** |

| Critério 10.A | Resultado |
|---|---|
| 1 Só em testes | PASS (topo do painel "vendaflow-testes · FREE"; em produção só houve uma consulta de leitura, por engano de separador, sem alterações) |
| 2 Matriz de EXECUTE | PASS (todas as funções de `privado` e `public`, incluindo a pré-existente `public.rls_auto_enable`: `anon` e `authenticated` sem EXECUTE) |
| 3 `42501` para `authenticated` e `anon` | PASS |
| 4 F1–F11 | PASS (ver desvio 1) |
| 5 Idempotência | PASS |
| 6 Imutabilidade dos estados finais | PASS |
| 7 Fluxo atual do teste de ligação | PASS, simulado em SQL como `authenticated` com os mesmos comandos do código; prova pela aplicação na etapa C |
| 8 Security Advisor | **PASS com exceção aceite pelo PO**: 0 erros, 0 sugestões e 0 avisos sobre a base de dados; 1 aviso de Auth fora do âmbito ("Leaked Password Protection Disabled"), ver 11.16 |
| 9 Sem SQL dinâmico (V5) | PASS |
| 10 Chaves das linhas antigas | PASS sem conteúdo em testes (`execucoes` vazia); provado na base local com linhas antigas |
| 11 `auth.uid()` nulo no caminho `service_role` | PASS simulado em SQL; prova HTTP: **PASS** (V2/V3, C.5, 19/12/2026) |

Desvios e decisões registados na A.1:
1. **F4:** com $4,50 + $0,500001 decide o limite por execução (`motivo = execucao`), porque a ordem é execução → mês → dia (igual a `limites.ts`). A fronteira do dia testa-se em F4b ($4,60 + $0,400001 → `dia`) e F4c ($4,60 + $0,40 = $5,00 → permitido). Corrigir o texto de F4 na etapa B, quando o ficheiro de casos partilhado (10.B critério 7) for criado.
2. **Reconciliação:** `origem_custo = 'tokens_reportados'` se o custo confirmado for > 0; `'sem_custo'` se for 0.
3. **Esquema `privado`:** `authenticated` sem USAGE nesta etapa (mais restritivo do que a matriz 6.2); o USAGE só entra com `decidir_entregavel` (etapa E).
4. **Mensagens:** o SQL formata os valores como `formatarUsd` (`custos.ts`) para manter a paridade. Defeito herdado nos dois lados: uma reserva de $0,500001 aparece como "$0,50, acima do limite de $0,50". Corrigir em SQL e TypeScript na etapa B.
5. **Triggers (parte de V6):** o trigger de imutabilidade dispara nas escritas de `authenticated`, que não tem USAGE em `privado` nem EXECUTE na função de trigger (critério 7).

#### Etapa A em produção: plano e critérios (AP0), aprovado a 19/12/2026

**Estado: PLANO APROVADO; nenhuma escrita em produção feita.** Aprovação do PO: "Aprovo AP0–AP11 e D-AP-1 a, D-AP-2 b, D-AP-3 a".

**Diagnóstico AP.0 em produção** (`supabase/verificacao/AP0_diagnostico_producao.sql`, só leitura; topo do painel "PRO / vendaflow"; 47 linhas; 19/12/2026):

| Secção | Resultado |
|---|---|
| Histórico (`supabase_migrations.schema_migrations`) | 3 registos com versões geradas pelo painel: `20261212133126 criar_produtos`, `20261212143350 criar_ofertas`, `20261212154250 mvp0_execucoes_brain`. Não coincidem com os ficheiros do repositório (`20261212120000`, `20261213090000`, `20261213120000`, `20261213150000` G1, `20261218120000` A, `20261219120000` D, `20261219130000` E) |
| Tabelas | As 6 existem, todas com RLS; `execucoes_eventos` não existe |
| Permissões | `anon`: nenhuma; `authenticated`: S/I/U/D e **TRUNCATE**; **`service_role`: S/I/U/D/T nas 6 tabelas** (em testes não tem nenhuma, 6.5) |
| Políticas | 24 (4 por tabela) |
| Funções | Esquema `privado` não existe; nenhuma função em `public` |
| Triggers | Nenhum |
| `execucoes` | 1 linha `concluida` (teste de ligação do MVP-0), 1 utilizador |
| Contagens | `auth.users` 1; `produtos`, `ofertas`, `entregaveis`, `preferencias`, `marcas`: 0 |

**Critérios de aceitação (binários):**

| # | Critério |
|---|---|
| AP0 | Plano, decisões e critérios registados neste contrato antes de qualquer escrita em produção |
| AP1 | 11.14: "Automatically expose new tables" desligado na Data API de produção (captura) |
| AP2 | 11.16: "Leaked password protection" ligado no Auth de produção (captura; Security Advisor sem esse aviso) |
| AP3 | G1 (`20261213150000_permissoes_authenticated.sql`) em produção: `authenticated` só S/I/U/D (sem TRUNCATE), `anon` sem nada, as mesmas 24 políticas. Com D-AP-1 (a), o `service_role` mantém o acesso atual |
| AP4 | Depois da G1, a app de produção funciona: login, criar, editar e apagar um produto de teste |
| AP5 | Histórico alinhado: produção com exatamente os 5 primeiros ficheiros (até `20261218120000`), com as mesmas versões e pela mesma ordem; testes com os 7; D e E assinalados "só testes" neste contrato |
| AP6 | Migração A aplicada em produção; verificação da A com 0 FAIL e 0 NÃO VERIFICADO |
| AP7 | A execução antiga continua `concluida`, com `chave_idempotencia` não nula e única; custos inalterados |
| AP8 | Security Advisor de produção com 0 erros e 0 avisos |
| AP9 | Teste de ligação real em produção (`main` sem alterações) → `concluida`, cerca de $0,0003, painel igual ao SQL |
| AP10 | Nenhum push para o `main` neste bloco; reversão da A pronta (`A_integridade_financeira_reversao.sql`) |
| AP11 | Relatório neste contrato e no `CLAUDE.md`; 11.3, 11.5, 11.14 e 11.16 fechadas |

**Decisões do PO:**

| Decisão | Escolha | Consequência registada |
|---|---|---|
| D-AP-1 | (a) Manter as permissões do `service_role` nas tabelas de produção | **Divergência conhecida face aos testes** (onde o `service_role` não tem acesso, 6.5). Na B em produção, o painel lê o gasto global diretamente com a chave secreta, um caminho que o Preview nunca testou (lá cai no recurso B.2a). Rever antes de a B chegar a produção (alinhar ou testar esse caminho) |
| D-AP-2 | (b) Reparar o histórico com a CLI do Supabase no PC do PO | Credenciais só por `Read-Host -AsSecureString`, nunca no chat nem em ficheiros. Os comandos são ensaiados primeiro na réplica local. Sequência prevista: `supabase migration repair --status reverted 20261212133126 20261212143350 20261212154250` e depois `--status applied` com as versões dos ficheiros. HIPÓTESE a confirmar no ensaio: `repair --status applied` exige os ficheiros locais em `supabase/migrations`. Os testes também precisam de alinhamento |
| D-AP-3 | (a) Teste de ligação real em produção aprovado | Custo previsto cerca de $0,0003, com a chave de produção que já está na Vercel |

**Ordem prevista:** AP1 → AP2 → AP3 → AP4 → AP5 → AP6 → AP7 → AP8 → AP9 → AP11. Cada passo em produção pede autorização própria e é confirmado pelo topo do painel ("PRO / vendaflow").

**Riscos:**
1. A verificação da A foi escrita para testes. Antes de a correr em produção, confirmar na réplica local que desfaz todas as escritas e não exige um segundo utilizador (a produção só tem 1).
2. A G1 retira o TRUNCATE a `authenticated`. A app não o usa (CONFIRMADO no código: só select/insert/update/delete), mas o AP4 prova-o em produção.
3. A reparação do histórico mexe só em `supabase_migrations.schema_migrations`, não no esquema. Um erro deixa o histórico inconsistente, mas não afeta dados; corrige-se com novo `repair`.

#### Resultado da etapa A em produção (19/12/2026)

**Estado: CONCLUÍDA EM PRODUÇÃO.** AP0–AP11 PASS. Nenhum push para o `main`; o código em produção continua o do `main` (o teste de ligação ainda grava diretamente em `execucoes`, com a migração A já ativa).

| # | O quê | Evidência | Resultado |
|---|---|---|---|
| AP0 | Plano, critérios e decisões registados antes de escrever em produção | commit `2b67ec5` | PASS |
| AP1 | "Automatically expose new tables" desligado na Data API de produção | Captura depois de recarregar a página; consulta de `pg_default_acl` (`AP_consultas_producao.sql`): tabelas novas criadas por `postgres` sem SELECT/INSERT/UPDATE/DELETE para `anon` e `authenticated`, igual a testes | PASS |
| AP2 | "Prevent use of leaked passwords" ligado no Auth de produção | Captura (Attack Protection: ENABLED); Security Advisor sem o aviso (AP8) | PASS |
| AP3 | G1 aplicada em produção (SQL Editor) | `AP3_G1_verificacao.sql`: PASS=7 FAIL=0 (6 tabelas com RLS; 24 políticas; `anon`/`public` 0; `authenticated` só SIUD 24; `service_role` SIUDT 30 inalterado) | PASS |
| AP4 | App de produção depois da G1 | vendaflow-ten.vercel.app: criar "Teste AP4", editar o nicho, apagar, F5 sem o produto | PASS (a oferta não foi exercitada; fora do critério; permissões de `ofertas` iguais às de `produtos` no AP3) |
| AP5 | Histórico alinhado (CLI do Supabase 3.7.0 no PC do PO, `migration repair`) | Produção: as 5 primeiras versões em Local = Remote; D e E só locais. Testes: as 7 em Local = Remote. Os registos do painel (3 em produção, 4 em testes) foram marcados `reverted` | PASS |
| AP6 | Migração A aplicada em produção (SQL Editor, uma transação) | "Success"; `A_integridade_financeira_verificacao.sql` + resumo: 110 PASS, 0 FAIL, 0 NÃO VERIFICADO, 2 MANUAL (projeto no topo: "PRO / vendaflow"; Security Advisor: AP8), 1 INFO (gasto do mês $0,000300) | PASS |
| AP7 | Execução antiga intacta | `concluida`, `claude-opus-5-5`, 30+9 tokens, $0,000300, `chave_idempotencia` preenchida e única | PASS |
| AP8 | Security Advisor de produção | 0 erros, 0 avisos, 0 sugestões | PASS |
| AP9 | Teste de ligação real em produção (`main` sem alterações) | Um clique: "Ligação OK.", $0,0003; painel hoje $0,0003 / mês $0,0006; SQL: 2 execuções, a nova `concluida` 30+9 tokens $0,000300 com chave, 0 reservas abertas, hoje = 0,000300, mês = 0,000600 | PASS |
| AP10 | Sem push para o `main`; reversão pronta | `main` sem commits novos; `A_integridade_financeira_reversao.sql` testada na A.1 | PASS |
| AP11 | Relatório neste contrato e no `CLAUDE.md`; 11.3, 11.5, 11.14 e 11.16 fechadas | Esta secção e a secção 11 | PASS |

Desvios e decisões registados durante o bloco:
1. **Ordem alterada (aprovada pelo PO):** AP5a (4 versões até à G1) → AP6 (A) → AP5b (A no histórico), para o histórico nunca indicar a A antes de ela existir.
2. **Critério AP1 corrigido a meio:** a primeira consulta contava qualquer privilégio de `anon`/`authenticated` (FAIL indevido). O critério certo são os privilégios de acesso a dados (SIUD) nas tabelas criadas por `postgres`. Resíduo conhecido: as tabelas novas continuam a receber TRUNCATE, REFERENCES, TRIGGER e MAINTAIN por omissão (padrão da plataforma, igual a testes); a Data API não usa TRUNCATE, e cada migração define as permissões explicitamente (G1).
3. **Ensaios na réplica local antes de cada escrita:** G1 (FAIL antes, PASS depois, repetível); `migration repair` (não executa SQL; `--status applied` exige o ficheiro local, HIPÓTESE confirmada); migração A + verificação numa cópia do estado de produção (1 utilizador, 1 execução antiga): 110 PASS, escritas de teste desfeitas.
4. **Palavras-passe das bases:** a de produção foi exposta no chat por engano e substituída por uma gerada pelo painel (confirmado pela ligação da CLI); a de testes também foi substituída. A app não usa estas palavras-passe (verificado no código). Ligações apagadas da memória do PowerShell no fim.
5. **Divergência D-AP-1 (a):** em produção o `service_role` mantém SIUDT nas 6 tabelas; em testes não tem nada (6.5). Rever antes da B em produção.
6. **Cabeçalhos desatualizados (só comentários):** a G1 ainda diz "PENDENTE DE APROVAÇÃO" (11.4) e a verificação da A diz "Nunca em produção". Ficam como estão: os ficheiros devem continuar iguais ao que foi aplicado; esta secção prevalece.

### B. Adaptação dos serviços

| Item | Conteúdo |
|---|---|
| Pré-requisitos | A concluída; **D-G6-4 em vigor antes de qualquer push desta etapa** (Preview e desenvolvimento ligados à base de testes; nenhum Preview ligado à produção); **chave secreta exclusiva de testes** (`sb_secret_…` do projeto `vendaflow-testes`), criada pelo dono no painel e colocada por ele na Vercel só nos ambientes Preview e Development (nunca no chat; nunca a de produção nesses ambientes) |
| Ficheiros | `src/lib/supabase/admin.ts` (novo, `server-only`); `src/lib/ia/financeiro.ts` (novo); `src/lib/ia/teste-ligacao.ts`; `src/app/api/ia/teste-ligacao/route.ts` (aceita `chave_idempotencia`); `src/components/ia/painel-assistente.tsx` (gera a chave por clique); **`src/lib/ia/limites.ts`** (regra de expiração da 3.5); **`src/lib/ia/limites.test.ts`** (testes da regra nova e das fronteiras); `src/lib/ia/execucoes.ts` e `estado.ts` (leituras mantêm-se; passam a ler `origem_custo` e o gasto global); `.env.example` (documenta a variável, sem valor) |
| Segurança | `user_id` só de `getClaims()`; chave secreta só em `admin.ts`; sem `NEXT_PUBLIC_`; repetição única de `concluir`; `falhar` com `consumiu` correto por tipo de erro |
| Regra nova em `limites.ts` | `custoQueConta` passa a seguir a tabela da 3.5: `pendente` expirado → 0; `em_curso` expirado → reserva inteira; `por_reconciliar` → reserva inteira. Hoje um `em_curso` expirado conta o custo estimado, que é 0 se a gravação final falhou. Os testes atuais que fixam o comportamento antigo (`"reserva com mais de 10 minutos expira (execução interrompida)"`, em `limites.test.ts`) são **reescritos** para a regra nova, nunca apagados sem substituto |
| Critérios | (1) `teste-ligacao.ts` sem INSERT/UPDATE diretos em `execucoes`; (2) nenhuma rota lê `user_id` do pedido; (3) a chave secreta não aparece em `.next/static` nem no Git; (4) todos os testes unitários existentes passam, mais os novos (idempotência, mapeamento de erros para `consumiu`, módulo financeiro com cliente simulado); (5) `npm run check` e `npm run build` passam; (6) `limites.test.ts` cobre a regra da 3.5 (os 5 estados, dentro e fora da validade, incluindo 9:59 e 10:01 min) e as fronteiras: **$0,500000 permitido / $0,500001 bloqueado por operação; dia $4,50 + $0,50 = $5,00 permitido / + $0,500001 bloqueado; mês $29,90 + $0,10 = $30,00 permitido / + $0,100001 bloqueado**; (7) **paridade**: um ficheiro único de casos (F1–F11) é usado pelos testes de `limites.ts` e pelo script SQL da etapa C, com resultados esperados iguais; (8) o painel mostra os valores calculados por `limites.ts` a partir das mesmas linhas de `execucoes` (teste de componente ou de browser com dados simulados), separando "gasto estimado" de "reservado agora" (3.1) |
| Testes | Unitários (vitest) com o cliente Supabase simulado; nenhum pedido real à Anthropic nesta etapa |
| Riscos | Médio: é o único fluxo de IA em produção. Mitigação: as permissões atuais continuam em vigor, por isso a versão anterior do código continua a funcionar se for preciso voltar atrás |
| Reversão | Reverter o commit; as funções da etapa A ficam sem uso e não incomodam |

#### Etapa B em produção: plano e critérios (BP0), aprovado a 19/12/2026

Ponto de partida (CONFIRMADO no Git): o `main` (`cc2f2ec`) é antecessor do `mvp-1`, por isso a publicação é um fast-forward. Dos commits do `mvp-1` posteriores à B, só o `dc08b1a` (ensaio E-a) muda código: `mudarEstado` deixa de enviar `atualizado_em` e conta com o trigger da migração E, que ainda não existe em produção. O `bb72846` tem o código da B tal como foi testado no Preview durante a C.

Decisões do PO:
- **D-BP-1 (a):** o `main` avança só até `bb72846`. O código do E-a vai com a E em produção.
- **D-BP-2 (b):** antes de criar a chave secreta de produção, o `service_role` perde SELECT/INSERT/UPDATE/DELETE nas 6 tabelas (migração `20261219140000_service_role_sem_crud.sql`). Resolve a divergência D-AP-1 e repõe a regra da 6.5. Aplica-se também em testes, onde não muda nada, só para manter o histórico igual. Esta migração fica no `mvp-1` e chega ao `main` mais tarde, com a E.
- **D-BP-3 (a):** um teste de ligação real em produção pelo caminho novo (≈ $0,0003). É pré-requisito da D em produção.

| # | Critério | Onde |
|---|---|---|
| BP0 | Plano, critérios e decisões neste contrato; commit e push do `mvp-1` | sessão |
| BP1 | No `bb72846`: `npm ci`, `check` e `build` passam; 0 escritas diretas em `execucoes`; nenhuma rota lê `user_id` do pedido; nenhum `sb_secret_` no repositório nem `SUPABASE_SECRET_KEY` em `.next/static` | contentor da sessão |
| BP2 | Migração `20261219140000` aplicada em produção pelo SQL Editor; `BP2_service_role_sem_crud_verificacao.sql` com RESUMO `PASS=6 FAIL=0`; aplicada em testes; registada no histórico dos dois projetos com `migration repair --status applied` | SQL Editor + CLI no PC do PO |
| BP3 | Security Advisor da produção: 0 erros, 0 avisos, 0 sugestões | painel |
| BP4 | Chave secreta da produção criada pelo PO e colocada por ele na Vercel como `SUPABASE_SECRET_KEY`, só em **Production**, marcada como Sensitive. Preview e Development continuam com a chave de testes. Verificado pelos nomes e ambientes das variáveis, sem desencriptar | painel + Vercel |
| BP5 | Push de `bb72846` para o `main` (fast-forward, com autorização própria); publicação de produção READY a partir desse commit, sem erros no build | Git + Vercel |
| BP6 | App em produção: login; criar, editar e apagar um produto; o Assistente mostra "Gasto estimado" e "Reservado agora" | navegador do PO |
| BP7 | Um clique no teste de ligação → "Ligação OK". SQL: execução `concluida`, `origem_custo = 'tokens_reportados'`, eventos `reservada → iniciada → concluida`, 0 reservas abertas, valores de hoje e do mês do painel iguais aos do SQL | navegador + SQL Editor |
| BP8 | Logs da Vercel sem erros em `/api/ia/*` na janela do teste | Vercel |
| BP9 | Relatório neste contrato e no `CLAUDE.md`; push do `mvp-1`; reversão documentada | sessão |

Ordem: BP0 → BP1 → BP2/BP3 → BP4 → BP5 → BP6 → BP7 → BP8 → BP9.

Reversão:
- **Código:** "Instant Rollback" na Vercel para a publicação de produção anterior. O código antigo continua a funcionar, porque a A só acrescentou coisas e esse código não usa o `service_role`.
- **BP2:** `BP2_service_role_sem_crud_reversao.sql`, seguido de `migration repair --status reverted 20261219140000`.

Riscos:
1. O push para o `main` publica logo em produção. Mitigação: BP1 antes, rollback imediato disponível.
2. Uma chave errada em Production (a de testes) dá 401 antes de qualquer reserva e não grava nada. Sem chave, o teste recusa com mensagem clara e não gasta nada.
3. A chave secreta da produção nunca passa pelo chat nem por ficheiros. Só o PO a vê.

Ensaio do BP2 na réplica local (19/12/2026): no estado da produção (`service_role` com SIUD), a verificação dá FAIL (24 permissões); depois da migração, PASS=6 (0 permissões). Repetir a migração não dá erro, e a reversão repõe as 24. Como `service_role`, `reservar_execucao` continua a funcionar (escrita desfeita) e a leitura direta de `execucoes` é recusada com `42501`.

#### Resultado da etapa B em produção (20/12/2026)

**Estado: CONCLUÍDA EM PRODUÇÃO.** BP0–BP9 PASS. O `main` está em `bb72846`, com o código da B tal como foi testado na C. O código do E-a e a migração BP2 continuam só no `mvp-1`.

| # | Evidência | Resultado |
|---|---|---|
| BP0 | Plano e decisões D-BP-1 a, D-BP-2 b, D-BP-3 a (commit `0875b00`, com push) | PASS |
| BP1 | No `bb72846`: lint, tipos, 314/314 testes e build; 0 escritas diretas em `execucoes`; `user_id` só de `getClaims`; nenhum `sb_secret_` no repositório nem `SUPABASE_SECRET_KEY` em `.next/static` | PASS |
| BP2 | `20261219140000_service_role_sem_crud.sql`: produção "Success" e verificação 6/6 PASS (`service_role` SIUD = 0, EXECUTE nas 5 funções de entrada, `authenticated` 24, `anon`/`public` 0, RLS 6); testes "Success" (não muda nada); `migration repair --status applied` nos dois projetos; `migration list`: produção com 6 versões iguais (D e E só locais), testes com 8 iguais | PASS |
| BP3 | Security Advisor da produção: 0 erros, 0 avisos, 0 sugestões | PASS |
| BP4 | Chave secreta `vercel_production` criada no Supabase de produção; `SUPABASE_SECRET_KEY` na Vercel só em Production, Sensitive (verificado pela API, sem desencriptar); a de testes só em Preview. A primeira tentativa não ficou guardada e foi repetida no dia seguinte | PASS |
| BP5 | Push `cc2f2ec..bb72846` para o `main` (fast-forward); publicação `dpl_C8Vd9qSZ…` READY a partir do `bb72846`; sem sessão: `/api/health` 200, `/api/ia/estado` 401, POST `/api/ia/teste-ligacao` 401; bundle com a URL da produção e nenhuma referência à base de testes | PASS |
| BP6 | vendaflow-ten.vercel.app: login; "Teste BP6" criado, editado ("Teste BP6 editado", preço 15 600 Kz), estado Ideia → Aprovado, apagado ("Ainda não há produtos."); Assistente com chave configurada, mês $0,0006 antes do teste | PASS |
| BP7 | Um clique: "Ligação OK", $0,0003. SQL (`BP7_teste_ligacao_producao.sql`): 3 execuções; a nova `concluida`, `tokens_reportados`, 30+9, $0,000300; eventos `reservada>iniciada>concluida`; 0 abertas; hoje = 0,0006 e mês = 0,0009, iguais ao painel; `BP7 = PASS` | PASS |
| BP8 | Logs de produção (2 h): 0 erros em `/api/ia/*`. 6 linhas "error" em `GET /assistente`, todas "gasto global indisponível… permission denied for table execucoes": é o recurso previsto da B.2a, depois do BP2 | PASS |
| BP9 | Este relatório, `CLAUDE.md` e push do `mvp-1` | PASS |

Notas:
1. **Primeiras capturas do BP6 vinham do Preview** (base de testes: "Teste E-a", mês $3,00, sem chave Anthropic). Foram rejeitadas e o BP6 repetiu-se em vendaflow-ten.vercel.app. As ações feitas no Preview ficaram só na base de testes.
2. **D-AP-1 resolvida:** a produção fica igual aos testes e à 6.5. Uma chave secreta exposta só chama as funções financeiras; não lê nem escreve as tabelas pela Data API.
3. **Hora do AP9:** a execução do AP9 ficou registada a 20/12/2026 00:22 (Luanda), por isso conta no "hoje" de 20/12.
4. **Pré-requisitos da D em produção (10.D) cumpridos:** C PASS em testes, G1 e histórico (11.3, 11.5), A e B em produção e teste real pelo caminho novo (BP7).
5. **Reversão disponível:** Instant Rollback para `dpl_3dKT5Hhi…` (`cc2f2ec`); BP2 com `BP2_service_role_sem_crud_reversao.sql`.

### C. Validação funcional

| Item | Conteúdo |
|---|---|
| Pré-requisitos | B concluída e publicada no Preview ligado à base de testes |
| Ficheiros | Nenhum de código; relatório da etapa |
| Critérios | (1) teste de ligação no Preview grava `concluida` com custo < $0,01, `origem_custo = 'tokens_reportados'` e eventos `reservada → iniciada → concluida`; (2) duplo clique → 1 execução; (3) C1–C5 PASS; (4) erro forçado na gravação final → `por_reconciliar` com custo assumido = reserva (nunca $0); (5) 401 com chave Anthropic falsa → `falhou`, custo 0; (6) paridade 5.4 PASS (SQL, TypeScript e painel); (7) **V1**: RPC real por HTTP com a chave secreta de testes funciona, e a mesma RPC com a sessão de um utilizador é recusada (registar o código HTTP devolvido); (8) **V2**: `current_setting('statement_timeout')` e `current_setting('lock_timeout')` devolvidos por uma função de diagnóstico temporária, só em testes, chamada por RPC com a chave secreta (registar os valores; apagar a função no fim); (9) `usage.iterations` das respostas reais confirma ou revê `M` (3.6) |
| Testes | C1–C5 (script com ligações paralelas, chave secreta de testes); F1–F11; testes de browser do assistente |
| Custos | Teste real com a Anthropic só com autorização expressa e chave de testes com limite próprio (D-G6-4); custo previsto < $0,05 |
| Riscos | Baixo (só testes) |
| Reversão | Não aplicável (não altera nada) |

#### Resultado da etapa C em testes (19/12/2026)

**Estado: CONCLUÍDA EM TESTES.** Critérios EC1–EC9 (= critérios 1–9 desta tabela) todos **PASS**, com evidência no Preview do `mvp-1` e no SQL Editor do `vendaflow-testes`. Produção: não tocada.

| Passo | O quê | Evidência |
|---|---|---|
| C.0 | Rede da sessão de trabalho só com o Preview e a base de testes (produção retirada) | Ambiente aprovado pelo PO; a chave secreta nunca passou pela sessão (recusada pelo PO) |
| C.1 | Paridade SQL ↔ TypeScript: `supabase/verificacao/C_paridade_verificacao.sql`, gerado de `casos-fronteira.json` por `scripts/gerar-paridade-sql.mjs` (commit `c4aae80`) | Local: 29/29 PASS, 3/3 mutações detetadas. `vendaflow-testes`: **29 PASS, 0 FAIL, 0 NÃO VERIFICADO**, nada gravado |
| C.2 | Preview com sessão real | Login, botão, "Gasto estimado" e "Reservado agora" visíveis (fecha 11.2 no lado do browser) |
| C.3 | Chave Anthropic **falsa** no Preview (`C3_chave_falsa_verificacao.sql`) | `falhou`, custo 0, `sem_custo`, `chave_invalida: 401`, eventos `reservada → iniciada → falhou`, `consumiu = nao` |
| C.4 | Chave Anthropic **de testes** (workspace `vendaflow-testes`, limite $5/mês) só em Preview/`mvp-1` (`C4_teste_real_verificacao.sql`) | 2 execuções `concluida`, $0,000300 cada (30 + 9 tokens), `tokens_reportados`; duplo clique = 1 execução; painel hoje = mês = $0,000600, igual ao SQL |
| C.5 | Provas por HTTP no PC do PO: `C5_preparar.sql` → `scripts/c5-provas-http.ps1` → `C5_verificacao.sql` (commit `faf9059`) | Réplica local (PostgreSQL 16 + PostgREST 12): 9/9 PASS e 4/4 mutações detetadas. `vendaflow-testes`: **9/9 PASS por HTTP e 9/9 PASS no SQL**, 0 execuções abertas, funções temporárias apagadas |

| Critério 10.C | Resultado |
|---|---|
| 1 Teste real (EC1) | PASS (C.4) |
| 2 Duplo clique (EC2) | PASS (C.4): 1 execução. Limite: não distingue se o segundo clique foi travado na página ou no servidor; cada clique gera uma chave nova, por isso a proteção contra cliques repetidos é a da página; a do servidor (mesma chave) é a C2 |
| 3 C1–C5 (EC3) | PASS (C.5): C1 4 aceites (gasto do dia 3,00 / 3,50 / 4,00 / 4,50) e 6 bloqueados por `dia`; C2 o mesmo id e 1 linha; C3 1 `ok` + 1 `ja_concluida`, 1 evento; C4 ≤ 1 aceite e nenhuma reserva acima de $5; C5 `55P03` aos 5,36 s, 0 linhas |
| 4 Gravação final que não acontece (EC4) | PASS (C.5): `reservada → iniciada → por_reconciliar` (ator `expiracao`, `custo_assumido = 0.010000`, nunca $0) → reconciliada como `falhou`, custo 0 |
| 5 Chave Anthropic falsa (EC5) | PASS (C.3) |
| 6 Paridade (EC6) | PASS: SQL e TypeScript (C.1); painel igual ao SQL a $0 (C.1), $0,000600 (C.4) e $3,000400 (C.5, só no SQL) |
| 7 V1 (EC7) | PASS: chave secreta → HTTP 200; sessão do utilizador → **HTTP 403, `42501`**, 0 linhas |
| 8 V2 (EC8) | PASS: `statement_timeout = 8s`, `lock_timeout = 8s`, papel `service_role`, `auth.uid()` nulo; função apagada (SQL: 0 restantes) |
| 9 `M` (EC9) | PASS: `M = 1` mantém-se (3.6) |

Desvios e notas:
1. **Redeploy da Vercel:** um "Redeploy" de uma publicação antiga herda as variáveis dessa publicação. Depois de mudar variáveis, publica-se de novo a partir do Git (verificado na C.3).
2. **Reserva do teste de ligação:** $0,015640 (64 + 300 tokens ao preço conservador). É a reserva que conta nos limites enquanto a execução está aberta.
3. **C5 sem coordenação manual:** a retenção do bloqueio foi feita por uma segunda função temporária, só `service_role`, que retém o bloqueio dos limites 7 s; apagada no passo 3 (mudança comunicada ao PO antes da execução).
4. **Dados sintéticos deixados no `vendaflow-testes`:** 23 execuções da C.5 (`tipo = 'vf_c5'`, `agente` `vf_c5_*`, modelo `vf-c5-sem-ia`), todas fechadas; o gasto de 19/12/2026 na base de testes ficou em $3,000400 (quase todo sintético). Não há DELETE: o histórico é só de acrescentar.
5. **Chave Anthropic de testes:** fica em Preview/`mvp-1` até decisão do PO (expira a 18/01/2027; limite do workspace $5/mês).

### D. Revogação da escrita direta em `execucoes`

| Item | Conteúdo |
|---|---|
| Pré-requisitos | C com todos os critérios PASS **em testes**; G1 em produção e histórico de migrações alinhado (11.3, 11.5); B publicada em produção (depois de A aplicada em produção) e um teste de ligação real em produção concluído pelo caminho novo. **Todos cumpridos a 20/12/2026** (etapa B em produção, BP7). **D aplicada em produção a 20/12/2026 (DP0–DP8 PASS)** |
| Ficheiros | `supabase/migrations/…_execucoes_so_leitura.sql` (novo) |
| Conteúdo | `revoke insert, update, delete on public.execucoes from authenticated`; remover as políticas de INSERT, UPDATE e DELETE de `execucoes` (SELECT mantém-se) |
| Critérios | (1) o dono, com a sua sessão, recebe `42501` em INSERT/UPDATE/DELETE; (2) SELECT funciona e o painel mostra os mesmos valores; (3) o teste de ligação funciona; (4) repetir G.3 adaptada (acesso cruzado continua 0; o próprio dono já não escreve); (5) Security Advisor 0 alertas |
| Riscos | **Alto se aplicada antes de B em produção** (partiria o teste de ligação). Por isso os pré-requisitos são obrigatórios |
| Reversão | `grant insert, update, delete on public.execucoes to authenticated` + recriar as 3 políticas (texto na migração MVP-0) |

#### Emenda D-testes (aprovada pelo PO a 19/12/2026)

- **Ensaio só em testes.** A migração `supabase/migrations/20261219120000_execucoes_so_leitura.sql` pode ser aplicada **apenas** no `vendaflow-testes`, como ensaio, antes dos pré-requisitos acima. Motivo: nos testes, o Preview do `mvp-1` já usa o caminho novo (etapa B), que só lê `execucoes` e grava através das funções financeiras.
- **Produção sem alterações a esta regra:** a D em produção mantém **todos** os pré-requisitos da tabela acima (11.3, 11.5, A e B em produção, teste real em produção). O ensaio não conta como cumprimento de nenhum deles.
- **Critérios do ensaio (DT0–DT7):** (DT0) esta emenda; (DT1) catálogo: `authenticated` só SELECT em `execucoes`, `anon` sem nada, 1 política (SELECT) em `execucoes`, as outras 5 tabelas iguais, 21 políticas no total; (DT2) dono com sessão simulada: INSERT, UPDATE e DELETE → `42501`, nada gravado; (DT3) SELECT do dono = total real; outro utilizador → 0; (DT4) teste de ligação no Preview com a chave Anthropic de testes revogada → `falhou`, custo 0, eventos `reservada → iniciada → falhou`, painel igual ao SQL; (DT5) Security Advisor sem alertas da base de dados (mantém-se a exceção de Auth, 11.16); (DT6) reversão escrita e testada na réplica local; (DT7) `npm run check` passa e `src/` sem escritas diretas em `execucoes`.
- **Ficheiros:** verificação `supabase/verificacao/D_execucoes_so_leitura_verificacao.sql` (DT1–DT3 e complemento de DT4, com linha RESUMO); reversão `supabase/verificacao/D_execucoes_so_leitura_reversao.sql`.
- **Nota técnica:** a revogação é necessária. Só com as políticas apagadas, UPDATE e DELETE do dono afetam 0 linhas **sem erro** (verificado na réplica local); com a revogação dão `42501`.

#### Resultado do ensaio D em testes (19/12/2026)

**Estado: ENSAIO CONCLUÍDO EM TESTES.** DT0–DT7 todos **PASS**. A D em produção continua por fazer e mantém todos os pré-requisitos.

| Passo | O quê | Evidência |
|---|---|---|
| D.1 | Migração, verificação, reversão e emenda (commit `b627ced`) | Réplica local: 16/16 PASS depois da migração; 6 FAIL antes e depois da reversão; migração repetida sem erro; mutação "políticas apagadas sem revogação" detetada (UPDATE/DELETE aceites sem erro) |
| D.2 | Chave Anthropic de testes `vendaflow-preview-mvp1` **apagada** na consola (workspace `vendaflow-testes`) | Workspace com 0 chaves; organização passou de 9 para 8 chaves; a chave de produção não foi tocada |
| D.3 | Migração aplicada no SQL Editor do `vendaflow-testes` | "Success. No rows returned" |
| D.4 | `D_execucoes_so_leitura_verificacao.sql` | **RESUMO PASS=16 FAIL=0** |
| D.5 | Teste de ligação no Preview do `mvp-1` com a chave revogada; `D5_teste_ligacao_verificacao.sql` | Ecrã: "A chave da IA foi recusada (inválida ou apagada)"; painel $3,00 / $3,00, reservado $0,00. SQL: `falhou`, custo 0, `sem_custo`, `chave_invalida: 401`, `reservada → iniciada → falhou`, `consumiu = nao`, painel `hoje = mês = $3.000400` |
| D.6 | Security Advisor | 0 erros, 0 sugestões; 1 aviso de Auth (exceção 11.16) |
| D.7 | Variável `ANTHROPIC_API_KEY` de Preview/`mvp-1` apagada na Vercel | Lista de variáveis (só nomes e ambientes): uma só `ANTHROPIC_API_KEY`, em Production; `SUPABASE_SECRET_KEY` só em Preview, intacta |

| Critério | Resultado |
|---|---|
| DT0 Emenda | PASS (commit `b627ced`) |
| DT1 Catálogo | PASS: `authenticated` em `execucoes` S=true, I/U/D=false; `anon` nada; 1 política (SELECT); outras 5 tabelas com S/I/U/D; 21 políticas (20 + 1) |
| DT2 Escrita do dono | PASS: INSERT, UPDATE e DELETE → `42501: permission denied for table execucoes`; 0 linhas de teste na base |
| DT3 Leitura | PASS: dono lê 26 de 26 (23 da C.5 + 3 da C.3/C.4); outro utilizador 0 |
| DT4 Funções ainda gravam | PASS: em SQL (reservar → falhar, desfeito) e no Preview (teste de ligação registado só pelas funções) |
| DT5 Security Advisor | PASS com a exceção de Auth já aceite. Limite: as capturas não mostram se o linter foi corrido de novo depois da migração; a migração só retira privilégios, por isso não pode criar avisos |
| DT6 Reversão | PASS na réplica local; não corrida nos testes reais |
| DT7 Código | PASS: `npm run check` (314/314); `src/` sem INSERT/UPDATE/DELETE em `execucoes` |

Notas:
1. **Preview sem chave Anthropic:** a partir da próxima publicação do `mvp-1`, o passo 1 do Assistente mostra "chave em falta" e o teste de ligação não chega à base. Um novo teste real em Preview exige uma chave de testes nova (workspace `vendaflow-testes`, limite $5/mês).
2. **Consumo da organização Anthropic sem relação com o VendaFlow:** durante o D.2 o saldo desceu de US$ 13,37 para US$ 13,24, com a chave do VendaFlow a US$ 0,00. Fica no backlog já registado (chave que consome Haiku e Sonnet).

#### Etapa D em produção: plano e critérios (DP0), aprovado a 20/12/2026

- **Âmbito:** aplicar `supabase/migrations/20261219120000_execucoes_so_leitura.sql` no projeto de produção (`dfoxwpntwqrhnlppjzjp`). O `main` não muda: o código em produção (`bb72846`) já não escreve diretamente em `execucoes` (BP1). Não há publicação na Vercel.
- **Decisões do PO:** D-DP-1 a (teste de ligação real em produção depois da migração, ~$0,0003); D-DP-2 a (sem testes de escrita em produção; verificação só pelo catálogo, porque a recusa `42501` decorre da falta de privilégio e foi provada em testes, DT2).
- **Ficheiros:** verificação só de leitura `supabase/verificacao/DP_execucoes_so_leitura_producao.sql` (11 verificações, linha RESUMO); consulta do teste real `supabase/verificacao/DP6_teste_ligacao_producao.sql`; reversão `supabase/verificacao/D_execucoes_so_leitura_reversao.sql` (a mesma do ensaio), seguida de `migration repair --status reverted 20261219120000`.

| Critério | O que se verifica | Onde |
|---|---|---|
| DP0 | Esta secção e os scripts DP; commit e push só com autorização | Sessão |
| DP1 | Ensaio numa cópia local da produção: antes `PASS=8 FAIL=3`; migração; depois `PASS=11 FAIL=0`; reversão volta a `PASS=8 FAIL=3`; migração repetida sem erro; funções continuam a gravar como `service_role`; INSERT/UPDATE do dono → `42501` | Réplica local |
| DP2 | Script DP **antes** da migração: `PASS=8 FAIL=3`, FAIL só nas linhas 2, 4 e 5 | SQL Editor da produção (leitura) |
| DP3 | Migração aplicada ("Success") e script DP: `PASS=11 FAIL=0` | SQL Editor da produção (escrita autorizada à parte) |
| DP4 | `migration repair --status applied 20261219120000`; `migration list`: 7 versões iguais em Local e Remote, só a E (`20261219130000`) em Local | PowerShell do PO |
| DP5 | Security Advisor da produção 0/0/0 | Painel |
| DP6 | Teste de ligação real: `DP6 = PASS` (4 execuções, nova `concluida`, `tokens_reportados`, eventos `reservada>iniciada>concluida`, 0 abertas) e painel = SQL | Produção e SQL Editor |
| DP7 | Logs de produção sem erros em `/api/ia/*` (o aviso "gasto global indisponível" é o esperado da B.2a) | Vercel |
| DP8 | Relatório nesta secção e no `CLAUDE.md`; commit local, push com autorização | Sessão |

**DP1 executado a 20/12/2026 (PASS)** na base `vf_dp1`, cópia de `vf_bp2` (réplica da produção com a B aplicada): antes `PASS=8 FAIL=3` (linha 2 `S=1 IUD=3`, linha 4 `4 [DELETE,INSERT,SELECT,UPDATE]`, linha 5 `24`); depois da migração `PASS=11 FAIL=0`; reversão → `PASS=8 FAIL=3`; migração aplicada duas vezes seguidas sem erro → `PASS=11 FAIL=0`; `reservar_execucao` como `service_role` grava (desfeito); INSERT e UPDATE como `authenticated` → `permission denied for table execucoes`; SELECT do dono continua a funcionar.

#### Resultado da etapa D em produção (20/12/2026)

**Estado: CONCLUÍDA EM PRODUÇÃO.** DP0–DP8 todos **PASS**. `execucoes` é só de leitura para `authenticated` em produção; só as funções financeiras (`privado`, SECURITY DEFINER, chamadas pelo servidor com a chave secreta) gravam. `main` não tocado (`bb72846`), sem publicação.

| Critério | Resultado | Evidência |
|---|---|---|
| DP0 | PASS | Plano, `DP_execucoes_so_leitura_producao.sql` e `DP6_teste_ligacao_producao.sql` (commit `05add33`) |
| DP1 | PASS | Réplica local `vf_dp1`: antes 8/3, depois 11/0, reversão 8/3, migração repetida sem erro, funções gravam, escrita direta → `42501` |
| DP2 | PASS | Produção antes da migração: 8 PASS, 3 FAIL nas linhas 2 (`S=1 IUD=3`), 4 (`4 [DELETE,INSERT,SELECT,UPDATE]`) e 5 (`24`). O RESUMO apareceu cortado no ecrã; contagem feita pelas 11 linhas |
| DP3 | PASS | Migração: "Success. No rows returned"; verificação `PASS=11 FAIL=0` (`S=1 IUD=0`, `1 [SELECT]`, `21`) |
| DP4 | PASS | `repair --status applied 20261219120000`; `migration list`: 7 versões iguais em Local e Remote, só `20261219130000` (E) em Local. A primeira tentativa falhou sem alterar nada (bloco sem `Set-Location C:\vf\Venda-IA`; a CLI não encontrou a pasta de migrações) |
| DP5 | PASS | Security Advisor da produção: 0 erros, 0 avisos, 0 sugestões. Limite: as capturas não mostram se o Refresh foi carregado depois da migração; a migração só retira privilégios |
| DP6 | PASS | Site: "Ligação OK", $0,0003; painel hoje $0,0009, mês $0,0012. SQL: EXEC 4 (2026-12-20 12:11 Luanda) `concluida`, `tokens_reportados`, 30+9, 0.000300; eventos `reservada>iniciada>concluida`; ABERTAS 0; SOMAS `hoje=0.0009 mes=0.0012` = painel; `DP6 = PASS` |
| DP7 | PASS | Logs de produção (2 h, `dpl_C8Vd9qSZkVrudanZfw1YpbTfrzcw`): 0 registos em `/api/ia/*`; 8 linhas em `GET /assistente`, todas "gasto global indisponível… permission denied for table execucoes" (recurso esperado da B.2a, backlog) |
| DP8 | PASS | Este relatório e `CLAUDE.md` |

Notas:
1. **Teste de escrita direta não feito em produção** (D-DP-2 a): a recusa `42501` decorre da falta do privilégio (linha 2 do DP3) e foi provada em testes (DT2) e na réplica (DP1).
2. **Reversão:** `supabase/verificacao/D_execucoes_so_leitura_reversao.sql` no SQL Editor da produção e depois `migration repair --status reverted 20261219120000` (com `Set-Location C:\vf\Venda-IA`).
3. **Próximo:** E-a em produção (migração `20261219130000` e código do `dc08b1a` no `main`), ou E-b com o esquema MVP-1B.

### E. Proteção das validações e `atualizado_em`

| Item | Conteúdo |
|---|---|
| Pré-requisitos | D concluída; contrato MVP-1A aprovado nas partes de entregáveis; antes de qualquer código de entregáveis do MVP-1B |
| Ficheiros | `supabase/migrations/…_validacoes_protegidas.sql` (novo); `supabase/migrations/…_atualizado_em.sql` (novo); opcional: limpeza de `use-produtos.ts` e `mapeamento.ts` |
| Conteúdo | Trigger de campos protegidos (7.3); colunas `parecer_revisor`, `revisor_execucao_id`; checks (7.3); `decidir_entregavel` + `decisoes_entregaveis` (7.4); `entregaveis` só leitura para `authenticated`; trigger `atualizado_em` nas 6 tabelas (8.2) |
| Critérios | (0) testes T1–T4 (7.3) e D1–D5 (7.4) PASS; `has_function_privilege` conforme a matriz da 6.2, com a exceção de `decidir_entregavel` e mais nenhuma; (1) `authenticated` não grava `validado_tecnica`/`validado_comercial = true` nem `origem = 'sistema'` (INSERT e UPDATE, 3 tabelas); (2) o dono aprova, corrige e rejeita pela função e cada decisão fica em `decisoes_entregaveis` com `user_id` e data; (3) aprovar sem parecer aprovado → recusado; (4) `validado_comercial = true` → recusado; (5) UPDATE em qualquer tabela → `atualizado_em` = relógio da base, mesmo sem EXECUTE de `authenticated` na função de trigger (V6); INSERT conserva a data enviada; (6) preferências e marcas continuam editáveis no ecrã; (7) Security Advisor 0 alertas |
| Riscos | Baixo hoje (sem código que use estes campos); alto se o MVP-1B começar sem esta etapa |
| Reversão | `drop trigger`/`drop function`; `drop table decisoes_entregaveis`; repor os privilégios de `entregaveis`; remover colunas e checks novos |

#### Emenda E-a-testes (aprovada pelo PO a 19/12/2026)

- **Divisão da etapa E em duas partes:**
  - **E-a (agora, ensaio):** trigger `atualizado_em` nas 6 tabelas; trigger de campos protegidos em `entregaveis`, `preferencias` e `marcas`; colunas `parecer_revisor` e `revisor_execucao_id` e os 3 checks; `entregaveis` só de leitura para `authenticated`; `mudarEstado` passa a usar a linha devolvida pela base. Um só ficheiro: `supabase/migrations/20261219130000_validacoes_protegidas.sql` (substitui os dois ficheiros previstos na tabela acima).
  - **E-b (depois):** `decidir_entregavel`, `decisoes_entregaveis` e testes D1–D5 (7.4). Entram com a migração do esquema MVP-1B (`grupo_id`, `chave_idempotencia`, `motivo_versao`, estado `falhou`), **antes de qualquer código do MVP-1B**. Motivo: a função depende de colunas que ainda não existem; criá-la agora obrigaria a reescrevê-la.
- **Ensaio só em testes.** A E-a pode ser aplicada **apenas** no `vendaflow-testes`. Em produção, mantém **todos** os pré-requisitos (A, B e D em produção, 11.3, 11.5). O ensaio não conta como cumprimento de nenhum deles.
- **Critérios do ensaio (ET0–ET9):**

| # | Critério |
|---|---|
| ET0 | Esta emenda |
| ET1 | As 2 funções de trigger com `prosecdef = false` e `search_path = ''`, sem EXECUTE para public, anon, authenticated e service_role (T4) |
| ET2 | T1: como `authenticated`, INSERT com `validado_tecnica`/`validado_comercial = true` ou `origem = 'sistema'` → gravado `false`/`utilizador`; UPDATE desses campos → `42501` |
| ET3 | T2: no caminho privilegiado (postgres), `validado_tecnica = true` com parecer aprovado e `revisor_execucao_id` → aceite; sem parecer → check (`23514`); `validado_comercial = true` → recusado (`42501`) mesmo no caminho privilegiado |
| ET4 | `aprovado` sem parecer aprovado → recusado; `rejeitado` sem comentário → recusado |
| ET5 | `entregaveis`: `authenticated` só SELECT (INSERT/UPDATE/DELETE → `42501`); o dono lê; outro utilizador vê 0; 18 políticas nas 6 tabelas |
| ET6 | O dono cria, edita e apaga os campos normais de preferências e marcas |
| ET7 | V6: UPDATE como `authenticated` em `produtos` → `atualizado_em = now()` da base, sem EXECUTE na função; INSERT conserva a data enviada |
| ET8 | `mudarEstado` usa a linha devolvida pela base, com teste unitário; `npm run check` passa |
| ET9 | Security Advisor sem alertas da base; reversão testada na réplica local; o Preview continua a gravar e a editar produtos (teste manual curto) |

- **Nota sobre o T1 em `entregaveis`:** como `authenticated` deixa de ter INSERT/UPDATE em `entregaveis` (ET5), a recusa por permissão (`42501`) cobre o T1 dessa tabela. O trigger é testado como `authenticated` em `preferencias` e `marcas`, e no caminho privilegiado em `entregaveis` (ET3).
- **Nota sobre a verificação D:** depois da E-a, `D_execucoes_so_leitura_verificacao.sql` dá 14/16. Os 2 FAIL são esperados (o script D confirmava que `entregaveis` mantinha S/I/U/D e que havia 21 políticas; a E-a muda exatamente isso). Os testes da D sobre `execucoes` continuam PASS.
- **Ficheiros:** verificação `supabase/verificacao/E_validacoes_protegidas_verificacao.sql` (28 testes + RESUMO, escritas sempre desfeitas); reversão `supabase/verificacao/E_validacoes_protegidas_reversao.sql`.

#### Resultado do ensaio E-a em testes (19/12/2026)

**Estado: ENSAIO E-a CONCLUÍDO EM TESTES.** ET0–ET9 todos **PASS**. **Atualização (20/12/2026): E-a aplicada em produção (EP0–EP9 PASS; ver "Resultado da etapa E-a em produção").** A E-b continua por fazer (entra com a migração do esquema MVP-1B).

| Passo | O quê | Evidência |
|---|---|---|
| E.1 | Migração, verificação, reversão, `mudarEstado` e emenda (commit `dc08b1a`) | Réplica local: 22 FAIL antes; 28/28 PASS depois; migração repetida sem erro; reversão volta aos 22 FAIL e às 4 políticas em `entregaveis`; reaplicação 28/28; mutações detetadas (função de proteção como SECURITY DEFINER → 6 FAIL; trigger de data apagado em `produtos` → 2 FAIL); fluxo `reservar → iniciar → concluir` intacto com o trigger novo em `execucoes` e imutabilidade (`55000`) mantida |
| E.3 | Migração aplicada no SQL Editor do `vendaflow-testes` | "Success. No rows returned" |
| E.4 | `E_validacoes_protegidas_verificacao.sql` | **RESUMO PASS=28 FAIL=0**; nenhuma linha de teste ficou na base (`n=0`) |
| E.5 | Security Advisor | 0 erros, 0 sugestões; 1 aviso de Auth (Leaked Password Protection, exceção 11.16); nenhum aviso sobre as funções novas. O Health Advisor também mostra 0/0/0 |
| E.6 | Preview do `mvp-1` (`dc08b1a`): criar "Teste E-a", mudar o estado para Aprovado (`mudarEstado`), editar o nicho para "E-a 2" | Sem erros no ecrã; na base: `nicho = E-a 2`, `estado = aprovado`, `criado_em` 20:53:19.502 (navegador, milissegundos), `atualizado_em` 20:58:07.635129 (relógio da base, microssegundos), `et9_preview = PASS` |

| Critério | Resultado |
|---|---|
| ET0 Emenda | PASS (commit `dc08b1a`) |
| ET1 Funções | PASS: as 2 com `prosecdef = false`, `search_path=""`, sem EXECUTE para authenticated, anon e service_role; triggers: proteção em 3 tabelas, `atualizado_em` em 6 |
| ET2 T1 | PASS: INSERT do dono em `preferencias` e `marcas` com validações `true` e origem `sistema` → gravado `false`/`false`/`utilizador`; 5 UPDATE de campos do sistema → `42501 campo_protegido` |
| ET3 T2 | PASS: caminho privilegiado aceita `validado_tecnica` com parecer aprovado e `revisor_execucao_id`; sem parecer → `23514`; `validado_comercial = true` → `42501` em `entregaveis` e `preferencias` |
| ET4 Checks | PASS: `aprovado` sem parecer → `23514`; `rejeitado` sem comentário → `23514`; controlo positivo aceite |
| ET5 Só leitura | PASS: `authenticated` S=true, I/U/D=false; INSERT/UPDATE/DELETE → `42501 permission denied`; dono lê 1, outro utilizador 0; 1 política em `entregaveis`, 18 no total |
| ET6 Brain editável | PASS: o dono cria, edita e apaga preferências e marcas (campos normais) |
| ET7 V6 | PASS: como `authenticated`, INSERT conserva `2000-01-01`; UPDATE com data enviada `2000-01-02` grava `now()` da base |
| ET8 Código | PASS: `mudarEstado` envia só `{ estado }` e usa a linha devolvida; 4 testes novos (falham todos com o código antigo); `npm run check` 318/318 |
| ET9 Advisor, reversão, Preview | PASS: Security Advisor como em E.5; reversão testada na réplica local (não corrida nos testes reais); Preview grava e edita produtos (E.6). Limite: as capturas não mostram o clique em Refresh no Security Advisor; o resultado é posterior à migração |

Notas:
1. **Produto de teste:** "Teste E-a" fica no `vendaflow-testes` (dados de teste, sem impacto). Pode ser apagado pela app quando o PO quiser.
2. **Verificação D depois da E-a:** 14/16 por desenho (ver a nota da emenda acima).
3. **Sugestão do PO (19/12/2026):** no bloco "Oferta", a IA propõe promessa, público, provas e restrições e o utilizador só avalia e valida. Registada no backlog para o MVP-1B (Copywriter de Oferta); depende da E-b.


#### Etapa E-a em produção: plano e critérios (EP0), aprovado a 20/12/2026

- **Âmbito:** aplicar `supabase/migrations/20261219130000_validacoes_protegidas.sql` em produção e publicar o código do `mvp-1` no `main` (fast-forward de `bb72846`). **Ordem obrigatória: migração antes da publicação.** O código em produção (`bb72846`) é compatível com a migração (envia `atualizado_em`, que o trigger substitui pelo relógio da base); o código novo sem a migração deixaria a data parada ao mudar o estado de um produto. Nenhum código escreve em `entregaveis`, `preferencias` ou `marcas` (verificado no `mvp-1`).
- **Decisões do PO:** D-EP-1 a (teste de ligação real depois da migração, ~$0,0003); D-EP-2 a (a mensagem "gasto global indisponível" passa de `console.error` para `console.warn`, com teste); D-EP-3 a (fast-forward do `main` para o `mvp-1`). Mantém-se D-DP-2 a: sem testes de escrita em produção, verificação pelo catálogo.
- **Ficheiros:** diagnóstico `supabase/verificacao/EP2_diagnostico_producao.sql`; verificação `supabase/verificacao/EP_validacoes_protegidas_producao.sql` (12 verificações; antes `PASS=5 FAIL=7`, depois `PASS=12 FAIL=0`); teste real `supabase/verificacao/EP6_teste_ligacao_producao.sql`; data da base `supabase/verificacao/EP8_atualizado_em_producao.sql`; reversão `supabase/verificacao/E_validacoes_protegidas_reversao.sql` + `migration repair --status reverted 20261219130000`; código: promover de novo `dpl_C8Vd9qSZkVrudanZfw1YpbTfrzcw`.
- **Nota:** depois da E-a, o script `DP_execucoes_so_leitura_producao.sql` deixa de servir (dá `PASS=9 FAIL=2`, porque `entregaveis` perde a escrita); a verificação da D passa a estar incluída no script EP (linha 7).

| Critério | O que se verifica | Onde |
|---|---|---|
| EP0 | Esta secção, scripts EP e a mudança `console.warn` com teste; commit e push do `mvp-1` com autorização | Sessão |
| EP1 | Réplica da produção (depois da D): diagnóstico PASS; antes 5/7; migração; depois 12/0; fluxo financeiro completo; escritas do utilizador recusadas; data da base; reversão; repetição. `npm run check` e `build`. Preview do `mvp-1` (testes): produto criado, editado, com estado mudado e apagado; logs com aviso e sem erro | Sessão e Preview |
| EP2 | Diagnóstico em produção: `EP2 = PASS` (0 violações). Com FAIL, parar | SQL Editor (leitura) |
| EP3 | Migração ("Success") e verificação `PASS=12 FAIL=0` | SQL Editor (escrita autorizada à parte) |
| EP4 | `repair --status applied 20261219130000`: 8 versões iguais em Local e Remote | PowerShell em `C:\vf\Venda-IA` |
| EP5 | Security Advisor 0/0/0 | Painel |
| EP6 | Teste de ligação real, ainda com o código antigo: `EP6 = PASS` (5 execuções; nova `concluida`; eventos `reservada>iniciada>concluida`; 0 abertas) e painel = SQL | Site e SQL Editor |
| EP7 | Push do `main` (autorização própria): publicação READY; `/api/health` 200, `/api/ia/estado` 401, POST `/api/ia/teste-ligacao` 401, `/login` 200; bundle com `dfox…` e sem `xgslo…` | GitHub e Vercel |
| EP8 | Produto "Teste EP8": criar, mudar só o estado, `EP8 = PASS` no SQL, apagar. Logs sem erros; a mensagem do gasto global aparece como aviso | Site, SQL Editor e Vercel |
| EP9 | Relatório aqui e no `CLAUDE.md`; commit local, push com autorização | Sessão |

**EP1, parte da base, executada a 20/12/2026 (PASS)** em `vf_ep1`, cópia de `vf_dp1` (réplica da produção depois da D): diagnóstico `EP2 = PASS` (0 linhas nas 3 tabelas, 0 violações, `atualizado_em` nas 6 tabelas); verificação antes `PASS=5 FAIL=7`; migração sem erro; depois `PASS=12 FAIL=0`; como `service_role`: reservar → iniciar → concluir (`concluida`, `reservada>iniciada>concluida`), falhar com `desconhecido` → `por_reconciliar` → reconciliar (`concluida`), falhar com `nao` → `falhou`; `atualizado_em = now()` nas 3 execuções (desfeito); utilizador: INSERT em `entregaveis` → `permission denied`; `validado_tecnica = true` em `preferencias` → `campo_protegido` (42501); mudança de estado de um produto e tentativa de gravar `atualizado_em = 2000-01-01` → data da base; consulta EP8 → `EP8 = PASS` (desfeito); reversão → `PASS=5 FAIL=7` e `EP2 = PASS`; migração aplicada duas vezes seguidas sem erro → `PASS=12 FAIL=0`. Código: `npm run check` (lint, typecheck, 319/319) e `build` sem erros.

#### Resultado da etapa E-a em produção (20/12/2026)

**Estado: CONCLUÍDA EM PRODUÇÃO.** EP0–EP9 todos **PASS**. Campos de validação protegidos por trigger em `entregaveis`, `preferencias` e `marcas`; `entregaveis` só de leitura para `authenticated`; `atualizado_em` gravado pelo relógio da base nas 6 tabelas. `main` = `mvp-1` = `2e76085` (fast-forward de `bb72846`), publicado em `dpl_65nZ3dxQ1qsPVFDXj4UtUpmjVeZU`.

| Critério | Resultado | Evidência |
|---|---|---|
| EP0 | PASS | Plano, scripts EP e `console.warn` com teste (commit `2e76085`); `npm run check` 319/319; `build` sem erros |
| EP1 | PASS | Réplica `vf_ep1` (ver acima). Preview do `mvp-1` (`dpl_9iCd9WJeUoSJBSWqmBphC4Yp83Lf`, testes): "Teste EP1" criado, editado, com estado mudado e apagado; Assistente carrega; logs com 1 `warn` e 0 erros |
| EP2 | PASS | Produção: 0 linhas em `entregaveis`, `preferencias` e `marcas`; 0 violações; 6 tabelas com `atualizado_em`; triggers=0, colunas=0; `EP2 = PASS` |
| EP3 | PASS | Migração: "Success. No rows returned"; verificação `PASS=12 FAIL=0` |
| EP4 | PASS | `repair --status applied 20261219130000`; `migration list`: 8 versões iguais em Local e Remote |
| EP5 | PASS | Security Advisor da produção: 0 erros, 0 avisos, 0 sugestões. Limite: as capturas não mostram o clique em Refresh |
| EP6 | PASS | Com o código antigo e a base migrada. Site: "Ligação OK", $0,0003. SQL: EXEC 5 (2026-12-20 12:45 Luanda) `concluida`, `tokens_reportados`, 30+9, 0.000300; eventos `reservada>iniciada>concluida`; ABERTAS 0; SOMAS `hoje=0.0012 mes=0.0015` = painel; `EP6 = PASS` |
| EP7 | PASS | `main` `bb72846..2e76085` (fast-forward); `dpl_65nZ3dxQ1qsPVFDXj4UtUpmjVeZU` READY com o alias `vendaflow-ten.vercel.app`; `/api/health` 200, `/api/ia/estado` 401, POST `/api/ia/teste-ligacao` 401, `/login` 200; JS de `/login`: `dfox…` 1, `xgslo…` 0 |
| EP8 | PASS | "Teste EP8" criado (12:54:12), estado mudado pelo seletor da ficha para `escalar` (13:01:38, hora da base); `EP8 = PASS`; produto apagado (lista vazia). Logs da nova publicação: 0 erros; 1 `warn` em `GET /assistente` ("gasto global indisponível… permission denied for table execucoes") |
| EP9 | PASS | Este relatório e `CLAUDE.md` |

Notas:
1. **Mudança de estado pelo formulário de edição:** antes da mudança pelo seletor, o PO pôs o produto em "Aprovado" (captura do ecrã "Editar produto"). A última mudança (`escalar`) foi feita pelo seletor da ficha, o caminho alterado (`mudarEstado`); o SQL mediu essa.
2. **Região:** a Vercel indica `dub1` na publicação, mas o registo de `GET /assistente` mostra `region=cpt1` (como no DP7). Fica no backlog (manutenção); sem impacto funcional observado.
3. **Reversão:** código: promover de novo `dpl_C8Vd9qSZkVrudanZfw1YpbTfrzcw`; base: `E_validacoes_protegidas_reversao.sql` e `migration repair --status reverted 20261219130000`. Reverter a base com o código novo publicado deixa a data do produto parada ao mudar o estado: reverter primeiro o código.
4. **Próximo:** E-b (`decidir_entregavel`) com a migração do esquema MVP-1B; F (regressão) depois da E-b.

#### Etapa E-b: plano e critérios (EB0), aprovado a 20/12/2026

- **Âmbito (D-EB-1 a):** uma migração aditiva, `supabase/migrations/20261220120000_entregaveis_versoes_decisoes.sql`:
  - `entregaveis` com o esquema MVP-1B (contrato MVP-1A, 2.2): `grupo_id` (= `id` na 1.ª versão), `motivo_versao`, `mercado`/`idioma`/`moeda` (AO/pt-AO/AOA), `chave_idempotencia` (única por dono), `contexto_geracao`, estado `falhou`, `unique (grupo_id, versao)` e uma geração em curso por oferta;
  - trigger `privado.entregaveis_transicao` (INVOKER, `search_path` vazio, sem EXECUTE): só as transições da tabela 3.2 do contrato MVP-1A; só a versão viva muda de estado; identidade, contexto e conteúdo gravado imutáveis; estados finais imutáveis; no máximo 3 correções e 2 novas tentativas por grupo; `validado_preferencia` só em `aprovado`;
  - tabela `decisoes_entregaveis` (7.4): o dono só lê; ninguém escreve diretamente; UPDATE recusado mesmo no caminho privilegiado (`decisao_imutavel`); apagada só em cascata (conta, ou entregável apagado com a oferta ou o produto, contrato MVP-1A 3.3); `preferencia_id` sem chave estrangeira (o dono pode apagar a preferência e o histórico mantém o id);
  - `decidir_entregavel(p_id, p_decisao, p_comentario, p_chave_idempotencia, p_lembrar)`: lógica em `privado` (DEFINER), entrada em `public` (INVOKER); identidade por `auth.uid()`; outro dono e inexistente dão o mesmo erro (`entregavel_nao_encontrado`, P0002); aprovar exige parecer aprovado e `validado_tecnica`; corrigir e rejeitar exigem comentário (1–1000); corrigir recusado com 3 correções usadas; "Lembrar" (D-EB-3 a) só ao corrigir ou rejeitar e cria a preferência `correcao`/`copy` validada; idempotência por chave (repetição devolve a mesma decisão; a mesma chave com outra decisão é recusada); nunca escreve `validado_tecnica`, `validado_comercial`, `parecer_revisor` nem `origem = 'sistema'`;
  - permissões (matriz 6.2): `USAGE` em `privado` e EXECUTE nas duas `decidir_entregavel` só para `authenticated`; `service_role` e `anon` sem EXECUTE nelas.
- **Fora (D-EB-1 a, D-EB-2 a):** as funções de escrita do servidor (criar versão, gravar conteúdo, gravar parecer, marcar falha) e `execucoes.entregavel_id` entram com o código da geração do MVP-1B. A coluna `entregaveis.execucao_id` (MVP-0) fica como está até lá. Nenhum código da app muda.
- **Percurso (D-EB-4 a):** réplica local e `vendaflow-testes` (EBT); produção depois, com um plano próprio (EBP) e um script só de leitura.
- **Ficheiros:** verificação `supabase/verificacao/EB_entregaveis_decisoes_verificacao.sql` (74 testes + RESUMO; escritas sempre desfeitas; antes da migração `PASS=15 FAIL=59`, depois `PASS=74 FAIL=0`); reversão `supabase/verificacao/EB_entregaveis_decisoes_reversao.sql` (recusa-se a correr se houver decisões, entregáveis em `falhou` ou versões além da 1.ª) + `migration repair --status reverted 20261220120000`.
- **Efeito nos scripts anteriores (por desenho):**
  - `E_validacoes_protegidas_verificacao.sql` passa de 28/0 a `PASS=23 FAIL=5`: os 5 testes inseriam entregáveis diretamente em `aguarda_aprovacao`, `aprovado` ou `rejeitado`, o que o trigger de transições agora recusa (`uma versão nasce em rascunho`). As regras que testavam continuam cobertas pelos testes EBT3, EBT6 e EBT8 e pelos checks da E-a;
  - `A_integridade_financeira_verificacao.sql` passa de 4 FAIL (da D) a 9 FAIL: os 5 novos são a exceção prevista da `decidir_entregavel` (EXECUTE e `USAGE` em `privado` para `authenticated`, 15 funções em `privado`);
  - `EP_validacoes_protegidas_producao.sql` continua `PASS=12 FAIL=0`.

| Critério | O que se verifica |
|---|---|
| EBT0 | Esta secção, migração, verificação e reversão; commit local; push com autorização |
| EBT1 | Réplica local da produção: antes 15/59; migração; depois 74/0; reversão → 15/59; migração duas vezes → 74/0 |
| EBT2 | Esquema: colunas, valores por omissão, checks, unicidades, índice parcial, `falhou`; linhas antigas com `grupo_id = id` |
| EBT3 | Transições permitidas aceites; proibidas recusadas; conteúdo e identidade imutáveis; limites de 3 correções e 2 tentativas |
| EBT4 | D1: matriz de EXECUTE e `USAGE`; funções de trigger sem EXECUTE; 0 `EXECUTE` dinâmico |
| EBT5 | D2: outro utilizador → `entregavel_nao_encontrado`, sem alteração nem decisão |
| EBT6 | D3: aprovar sem parecer aprovado → recusado. D4: `service_role` → 42501; sem sessão → `sem_sessao` |
| EBT7 | D5: decisão gravada com o `user_id` das claims |
| EBT8 | Aprovar, corrigir (com e sem comentário, com "Lembrar"), rejeitar, idempotência, versão antiga, limite de correções |
| EBT9 | `decisoes_entregaveis`: RLS, privilégios, 19 políticas, dono lê e outro vê 0, escrita direta → 42501, UPDATE privilegiado → `decisao_imutavel` |
| EBT10 | Regressão: proteções da E-a e da D, fluxo financeiro, Security Advisor de testes (só a exceção 11.16), `npm run check` |

**EBT1, réplica local, executada a 20/12/2026 (PASS)** em `vf_eb1`, cópia de `vf_ep1` (réplica da produção depois da E-a): verificação antes `PASS=15 FAIL=59` (os 15 são as transições que já existiam e as regressões); migração sem erro; depois `PASS=74 FAIL=0`; nenhuma linha de teste ficou (entregáveis 0, decisões 0, preferências 0, produtos 0, execuções iguais); reversão → `PASS=15 FAIL=59`, EP `PASS=12 FAIL=0` e A com os mesmos 4 FAIL da D; migração aplicada duas vezes seguidas → `PASS=74 FAIL=0`; reversão com uma linha em `falhou` → recusada, nada alterado. `npm run check`: lint, typecheck e 319/319.

**Ensaio E-b no `vendaflow-testes`, executado a 20/12/2026 (EBT2–EBT10 PASS; ensaio concluído):**

| Passo | Evidência | Resultado |
|---|---|---|
| 1. Verificação antes | SQL Editor ("vendaflow-testes · FREE"): `PASS=15 FAIL=59`, 75 linhas, sem erros; os FAIL por falta de colunas (`42703`), função (`42883`), tabela (`42P01`) e check de `falhou` (`23514`) | PASS |
| 2. Migração `20261220120000` | SQL Editor: "Success. No rows returned" (ficheiro inteiro, até `commit;`); provavelmente corrida duas vezes (HIPÓTESE), sem efeito porque é idempotente (EBT1) | PASS |
| 3. Verificação depois | `PASS=74 FAIL=0`, 75 linhas; EBT2–EBT10 todos PASS, incluindo regressões da E-a e da D e o fluxo financeiro (`concluida`) | PASS |
| 4. Histórico | CLI 3.7.0: `Repaired migration history: [20261220120000] => applied`; `migration list` com 9 versões iguais em Local e Remote | PASS |
| 5. Security Advisor | 0 errors, 1 warning (só "Leaked Password Protection Disabled", exceção 11.16), 0 info | PASS |

Notas: (1) o clique em Refresh do Security Advisor não aparece nas capturas; o resultado é coerente com a migração (sem avisos sobre `decisoes_entregaveis`, `decidir_entregavel` nem `privado`). (2) Nenhum código da app mudou; o Preview do `mvp-1` continua a funcionar sem alterações. (3) Próximo passo: plano EBP para a produção (diagnóstico só de leitura, critérios próprios e autorização expressa antes de qualquer escrita).

#### Etapa E-b em produção: plano e critérios (EBP0), aprovado a 20/12/2026 (com D-EBP-1 a)

- **O quê:** aplicar na produção (`vendaflow`, `dfoxwpntwqrhnlppjzjp`) a mesma migração `20261220120000_entregaveis_versoes_decisoes.sql`, sem mudanças, já provada na réplica local (EBT1) e no `vendaflow-testes` (EBT2–EBT10, 74/0).
- **Sem código novo:** nenhum ficheiro de `src/` muda. A app ainda não escreve em `entregaveis` nem chama `decidir_entregavel` (isso entra com a geração do MVP-1B). Por isso não há push para o `main` (**D-EBP-1 a**, recomendada; a alternativa b seria avançar o `main` para o `mvp-1` só para alinhar o repositório, com uma publicação de produção sem efeito na app).
- **Sem testes de escrita em produção (D-DP-2 a, mantida):** a verificação é só de catálogo. O comportamento já foi provado em testes.
- **Reversão:** `EB_entregaveis_decisoes_reversao.sql` + `migration repair --status reverted 20261220120000`. Recusa-se a correr se já houver decisões, entregáveis em `falhou` ou versões além da 1.ª, ou seja, só serve enquanto a funcionalidade não for usada.
- **Ficheiros (só leitura):**
  - `supabase/verificacao/EBP2_diagnostico_producao.sql`: ponto de partida (E-a aplicada, E-b não, histórico com 8 versões até `20261219140000`) e dados que fariam a migração falhar (versão diferente de 1, duas gerações em curso na mesma oferta, estado inválido). Esperado `EBP2 = PASS`; depois da migração dá FAIL por desenho;
  - `supabase/verificacao/EBP_entregaveis_decisoes_producao.sql`: 18 verificações de catálogo (esquema, restrições, índices, triggers, funções, EXECUTE e `USAGE`, RLS, privilégios e políticas de `decisoes_entregaveis`, chaves estrangeiras e regressões da A, B, D e E-a). Antes `PASS=8 FAIL=10`, depois `PASS=18 FAIL=0`;
  - `supabase/verificacao/EBP6_teste_ligacao_producao.sql`: teste de ligação real depois da migração (6 execuções; a nova `concluida`). Esperado `EBP6 = PASS`.
- **Ensaio dos scripts na réplica (20/12/2026, `vf_ebp`, cópia de `vf_ep1` com o histórico de 8 versões):** EBP2 `PASS` antes; EBP `PASS=8 FAIL=10` antes; migração sem erro; EBP `PASS=18 FAIL=0` depois; EB (comportamento) `PASS=74 FAIL=0`; EP `PASS=12 FAIL=0`; EBP2 `FAIL` depois (por desenho).

| Critério | O que se verifica | Onde |
|---|---|---|
| EBP0 | Esta secção e os 3 scripts EBP, ensaiados na réplica; commit local; push do `mvp-1` com autorização | Sessão |
| EBP1 | Diagnóstico em produção: `EBP2 = PASS` (0 violações, E-a aplicada, E-b ausente, 8 versões). Com FAIL, parar | SQL Editor (leitura) |
| EBP2 | Verificação antes `PASS=8 FAIL=10`; migração ("Success", **autorização própria**); verificação depois `PASS=18 FAIL=0` | SQL Editor |
| EBP3 | `repair --status applied 20261220120000`: 9 versões iguais em Local e Remote | PowerShell em `C:\vf\Venda-IA` |
| EBP4 | Security Advisor da produção 0/0/0, com o Refresh visível na captura | Painel |
| EBP5 | Teste de ligação real: "Ligação OK"; `EBP6 = PASS`; painel = SQL (hoje e mês) | Site e SQL Editor |
| EBP6 | Logs da produção sem erros novos depois do teste (o `warn` do gasto global é esperado) | Vercel |
| EBP7 | Relatório aqui e no `CLAUDE.md`; commit local; push do `mvp-1` com autorização | Sessão |

#### Resultado da etapa E-b em produção (20/12/2026): EBP0–EBP7 PASS

| Critério | Resultado | Evidência |
|---|---|---|
| EBP0 | PASS | Plano e scripts ensaiados na réplica `vf_ebp` (commit `c3b365a`); critérios e D-EBP-1 a aprovados (`4477ae0`); push autorizado |
| EBP1 | PASS | Produção: `entregaveis=0 preferencias=0 execucoes=5`; violações `0 0 0`; E-a aplicada (`protecao=3 colunas=2`); E-b ausente (`0 0 0 false`); histórico `versoes=8 ultima=20261219140000`; `EBP2 = PASS` |
| EBP2 | PASS | Antes `PASS=8 FAIL=10` (linhas 1–10 em FAIL, 11–18 em PASS); migração autorizada à parte: "Success. No rows returned" (ficheiro inteiro, até `commit;`, corrido uma vez); depois as 18 linhas em PASS (RESUMO cortado na captura em `PASS=18 FAIL=`; as 18 linhas visíveis em PASS) |
| EBP3 | PASS | `repair --status applied 20261220120000` (utilizador `postgres.dfoxwpntwqrhnlppjzjp`, 16 caracteres); `migration list`: 9 versões iguais em Local e Remote |
| EBP4 | PASS | Security Advisor da produção: 0 erros, 0 avisos, 0 sugestões. Limite: o botão Refresh aparece, mas o clique e a análise em curso não estão nas capturas (como no EP5) |
| EBP5 | PASS | Painel antes: hoje $0,0012, mês $0,0015. Um clique: "Ligação OK", $0,0003. Painel depois: hoje $0,0015, mês $0,0018. SQL: 6 execuções; EXEC 6 (2026-12-20 14:20 Luanda) `concluida`, `tokens_reportados`, 30+9, 0.000300; eventos `reservada>iniciada>concluida`; abertas 0; `SOMAS hoje=0.0015 mes=0.0018` = painel; `EBP6 = PASS` |
| EBP6 | PASS | Logs de produção desde 13:00 UTC (MCP da Vercel): só 2 registos, ambos `warn` em `GET /assistente` (gasto global indisponível, esperado); 0 erros; publicação `dpl_65nZ3dxQ1qsPVFDXj4UtUpmjVeZU` (`main`, sem alterações); região `cpt1` nos logs |
| EBP7 | PASS | Este relatório e o `CLAUDE.md`; commit local; push do `mvp-1` com autorização |

Notas: (1) A E-b está agora em produção e em testes com o mesmo esquema; o `main` não mudou (D-EBP-1 a). (2) A reversão (`EB_entregaveis_decisoes_reversao.sql`) só serve enquanto não houver decisões nem versões além da 1.ª. (3) O contrato de integridade fica com as etapas A, B, C, D, E-a e E-b concluídas; o passo seguinte do roadmap é o MVP-1B (geração com o Copywriter de Oferta e o Revisor, funções de escrita do servidor e `execucoes.entregavel_id`, D-EB-1 a e D-EB-2 a).


### F. Testes de regressão

| Item | Conteúdo |
|---|---|
| Pré-requisitos | E concluída |
| Critérios | (1) repetir G.1–G.5 (172 critérios) com o mesmo resultado, ajustado a D e E; (2) testes unitários e de browser (produtos, ofertas, assistente) passam no PC e no Preview; (3) Security Advisor 0 alertas; (4) nova referência da base registada; (5) teste independente do `ensure_rls` (criar uma tabela de teste, confirmar RLS ativo, apagá-la) |
| Reversão | Não aplicável |

---

## 11. Dependências e pendências

| # | Pendência | Bloqueia | Estado |
|---|---|---|---|
| 11.1 | ~~Preview ligado à base de produção~~. Os Previews novos usam a base de testes; os 11 Previews antigos continuam ligados à produção e não devem ser usados | B, C | **Fechada** (H.11-R, 18/12/2026) |
| 11.2 | ~~**Login real** (Auth → JWT → PostgREST) não testado~~. Testado no Preview (C.2) e por HTTP no PC do PO (C.5: login → sessão → RPC recusada com 403) | C (concorrência e teste real) | **Fechada** (19/12/2026) |
| 11.3 | ~~**G1 aplicada só em testes**; falta produção~~. G1 aplicada em produção (AP3, PASS=7) | **Qualquer etapa em produção** (pré-requisito comum, secção 10) | **Fechada** (19/12/2026) |
| 11.4 | ~~Commits só locais~~: G1 (`c5d6a18`), contrato (`8a13fec`) e correção G.7-A.3 já estão em `origin/mvp-1` (HEAD `c154725`). Resta: o cabeçalho do ficheiro G1 diz "PENDENTE DE APROVAÇÃO (não aplicada)", mas a G1 está aplicada em testes (falta produção, 11.3). Corrigir o cabeçalho exige uma etapa própria, porque o ficheiro deve ficar igual ao aplicado | Rastreabilidade | Parcialmente fechada |
| 11.5 | **Versões das migrações divergentes**: testes `20261213191415…` contra ficheiros `20261212120000…`. **Acréscimo (18/12/2026):** a migração `20261218120000_integridade_financeira` foi aplicada em testes pelo SQL Editor e **não está** no histórico de migrações do projeto. **Resolvida (AP5):** histórico reparado com a CLI do Supabase; produção com as 5 versões até `20261218120000`, testes com as 7, ambas iguais aos ficheiros. Regra a partir daqui: depois de aplicar uma migração pelo SQL Editor, registá-la com `migration repair --status applied <versão>` | **Qualquer etapa em produção** (pré-requisito comum, secção 10) | **Fechada** (19/12/2026) |
| 11.6 | **Coerência produto/oferta** em `entregaveis` não obrigatória. Garantida por `criar_versao_entregavel`, que lê o produto a partir da oferta (D-1B-6 a) | MVP-1B (decisão) | **Fechada** (1B8, 27/12/2026) |
| 11.7 | **Limite mensal na consola da Anthropic**: o `CLAUDE.md` dizia $30, mas o limite da organização é **US$ 200.000** (máximo do nível). A organização é partilhada com outras apps (US$ 132,85 gastos em dezembro, quase tudo Haiku 4.5 e Sonnet 4.6 de outras chaves; a chave do VendaFlow gastou ≈ $0,0006 em 30 dias). Travão real hoje: **saldo pré-pago com recarga automática desativada**. Limite próprio do VendaFlow: workspace dedicado com limite e chave próprios, antes do teste real do MVP-1B (D-1A-12, contrato MVP-1A 9.3) | Travão final | **Fechada como não cumprida** (18/12/2026); **resolvida** a 27/12/2026 com o workspace `vendaflow`, US$ 30/mês e chave própria (1B0.3) |
| 11.8 | **Registo público de contas**: desativado em produção (verificado); em testes estava ativo e foi desativado com autorização do PO (verificado após recarregar a página) | D-G6-3 | **Fechada** (18/12/2026) |
| 11.9 | **Teste independente do `ensure_rls`** | F | Aberto |
| 11.10 | **Divergências no `CLAUDE.md`** (avisos vs bloqueios; contrato MVP-1A, 0.1). Texto corrigido, regra igual | MVP-1B | **Fechada** (1B8, 27/12/2026) |
| 11.11 | **Esquemas expostos** na Data API: só `public` e `graphql_public` nos dois projetos. As 6 tabelas aparecem com permissões à medida ("custom grants", 0 de 6 com as permissões padrão), sem acesso de `anon`. Funções expostas: nenhuma (testes tem `public.rls_auto_enable`, não exposta, origem por confirmar em 11.9) | A | **Fechada** (18/12/2026) |
| 11.14 | **"Automatically expose new tables" ligado em produção** (desligado em testes): tabelas novas recebem automaticamente as permissões padrão para `anon` e `authenticated`, contra o princípio de permissões explícitas. Desligar só afeta tabelas futuras. **Desligado em produção (AP1)** | **A em produção** (pré-requisito, junto com 11.3) | **Fechada** (19/12/2026) |
| 11.15 | **Regra:** nunca selecionar uma tabela na lista "Exposed tables" da Data API. A seleção substitui as permissões à medida (G1) pelas permissões padrão para `anon`, `authenticated` e `service_role`, sem migração | Permanente | Em vigor |
| 11.12 | `service_role` sem CRUD nas tabelas | — | Passa a ser **intencional** (6.5) em testes. **Produção: o `service_role` mantém SIUDT nas 6 tabelas (D-AP-1 a, 19/12/2026)**; divergência resolvida a 20/12/2026: migração `20261219140000` (D-BP-2 b), produção igual aos testes |
| 11.16 | **Security Advisor de testes: 1 aviso de Auth** ("Leaked Password Protection Disabled"), fora do âmbito da base de dados. Aceite pelo PO como exceção do critério 8 da etapa A (18/12/2026). HIPÓTESE: a proteção só existe nos planos pagos, por isso não se liga no projeto de testes (Free). Em produção (Pro): verificar e ligar antes da etapa A em produção. **Produção: ligado (AP2) e Security Advisor 0/0/0 (AP8).** Em testes a exceção mantém-se | **A em produção** (pré-requisito, junto com 11.3, 11.5 e 11.14) | **Fechada em produção** (19/12/2026) |

### 11.13 Verificações técnicas ainda não demonstradas

Cada uma tem uma etapa e um critério; enquanto não passar, o ponto continua HIPÓTESE ou NÃO VERIFICADO. Estado atualizado na etapa C (19/12/2026).

| # | Verificação | Como | Etapa | Estado |
|---|---|---|---|---|
| V1 | RPC real por HTTP (Data API → entrada `public` → função `privado`) com a chave secreta; recusa com a sessão do utilizador | Script a partir de um ambiente com rede para o projeto de testes (o contentor atual bloqueia o endereço) | C (critério 7) | **PASS** (C.5, 19/12/2026: 200 com a chave secreta; 403 `42501` com a sessão, 0 linhas) |
| V2 | `statement_timeout` / `lock_timeout` efetivos no caminho `service_role` | Função de diagnóstico temporária, só em testes | C (critério 8) | **CONFIRMADO** (C.5, 19/12/2026: 8s / 8s; função apagada) |
| V3 | `auth.uid()` dentro de `SECURITY DEFINER` devolve o `sub` da sessão; nulo com a chave secreta | SQL com claims simuladas (A, E) e HTTP real (C) | A (11), E (D5) | Caminho `service_role` **PASS** em SQL (A.3) e por HTTP real (C.5, 19/12/2026: `auth.uid()` nulo); falta o caminho com sessão (E) |
| V4 | Chave secreta **exclusiva de testes**, só em Preview e Development; a de produção só em Production | Lista de variáveis da Vercel por ambiente (nomes, nunca valores), verificada pelo dono | Antes de B | NÃO VERIFICADO |
| V5 | Ausência de SQL dinâmico inseguro | Procurar `EXECUTE` em corpos `plpgsql` das migrações novas: 0 | A, E | **PASS na etapa A** (catálogo de testes e ficheiro, 18/12/2026); repetir na E |
| V6 | Comportamento dos triggers: INVOKER (T1–T4) e trigger sem EXECUTE a disparar | SQL em testes | E | HIPÓTESE forte |
| V7 | EXECUTE das funções privadas conforme a matriz da 6.2 | `has_function_privilege` (6.3) | A, E, F | **PASS na etapa A** (testes, 18/12/2026); repetir na E e na F |
| V8 | Separação do Preview (D-G6-4) antes de qualquer push da etapa B | Variáveis da Vercel por ambiente + Preview novo a apontar para `xgslodqvuzpithhmpnwg` | Antes de B | **PASS** (H.11-R, 18/12/2026: `dpl_D3zNXaS8LAgPqfP8Hag5Q8NGry4Y`, `c154725`) |
| V9 | G1 em produção e histórico de migrações alinhado antes de qualquer alteração em produção | `list_migrations` de produção contra `supabase/migrations/` | Antes de A em produção | **Fechada** (AP3 e AP5, 19/12/2026) |

---

## 12. Questões em aberto para o Product Owner

1. ~~Aprovar ou rejeitar D-G6-1 a D-G6-4 (secção 1).~~ **Respondida:** aprovadas a 18/12/2026.
2. ~~Confirmar no painel do Supabase (produção e testes): registo público de contas (11.8) e esquemas expostos (11.11); e na Vercel, por ambiente, a separação das chaves (V4, V8).~~ **Respondida a 18/12/2026:** 11.8 e 11.11 fechadas, V8 PASS; V4 (chave secreta Supabase por ambiente) fica para antes de B, porque essa chave ainda não existe.
3. ~~Confirmar na consola da Anthropic o limite mensal de $30 (11.7).~~ **Respondida a 18/12/2026:** não existe limite de $30 (ver 11.7).
4. Autorizar, na etapa C, um teste real com a Anthropic com chave de testes (custo previsto < $0,05).
5. ~~Aceitar que uma execução de resultado desconhecido conta a **reserva inteira** até ser reconciliada (3.8).~~ **Respondida:** aceite a 18/12/2026.

---

## 13. Correspondência com a revisão G.7-A.2

Correções aplicadas na G.7-A.3. A numeração é a da secção 9 do relatório G.7-A.2.

| # | Ponto da revisão | Onde foi corrigido |
|---|---|---|
| 1 | Trigger da 7.3 obrigatoriamente `SECURITY INVOKER`, com testes dos dois caminhos | 7.3 (T1–T4); 11.13 V6; 10.E critério 0 |
| 2 | Contradição 6.2/6.3 contra 7.4: exceção mínima para `decidir_entregavel` | 6.2 (matriz); 6.3 (`has_function_privilege`); 6.4; 7.4 (permissões, dono, D1–D5) |
| 3 | `limites.ts` e `limites.test.ts` na etapa B; regra de expiração; paridade SQL / TypeScript / painel; fronteiras $0,50 / $5 / $30 | 3.5; 10.B (ficheiros, regra nova, critérios 6–8); 10.C critério 6 |
| 4 | Commit `8a13fec` como referência documental | 0.1 |
| 5 | 3.5: `em_curso` expirado nunca passa a custo zero; `pendente` expirado sem chamada à IA diferenciado | 3.5 (tabela); 3.8 |
| 6 | `user_id` em `reconciliar` | 3.3 |
| 7 | `default gen_random_uuid()` só para as linhas antigas; chave explícita obrigatória nas chamadas novas | 3.1; 10.A critérios 5 e 10 |
| 8 | Multiplicador de reserva | 3.6 (`M = 1` justificado; condições para `M = 2`); 10.C critério 9 |
| 9 | `statement_timeout` reclassificado como hipótese no caminho `service_role` | 5.1; 11.13 V2 |
| 10 | Verificações técnicas por demonstrar (RPC real, chave de testes, `auth.uid()` em DEFINER, SQL dinâmico, EXECUTE, triggers) | 6.2(4); 6.3; 7.4 D5; 8.2; 10.A (9, 11); 10.C (7, 8); 11.13 V1–V7 |
| 11 | Harmonização da idempotência com o contrato MVP-1A | 3.9 |
| 12 | Preview separado antes de B; G1 e histórico de migrações antes de qualquer alteração em produção | 10 (pré-requisitos comuns); 10.B; 10.D; 11.3; 11.4; 11.5; 11.13 V8–V9 |

As decisões D-G6-1 a D-G6-4 foram **aprovadas** a 18/12/2026. Os limites ($0,50 / $5 / $30), as regras de negócio e as colunas existentes não mudam.

---

ESTADO: APROVADO (18/12/2026). IMPLEMENTAÇÃO: ETAPA A CONCLUÍDA EM TESTES (18/12/2026); ETAPAS SEGUINTES AGUARDAM AUTORIZAÇÃO.
