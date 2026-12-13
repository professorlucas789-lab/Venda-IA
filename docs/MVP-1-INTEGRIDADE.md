# Contrato de Integridade — Custos de IA e Validações do Brain

VendaFlow AI · Etapa MVP-1A.2-G.7-A · 13/12/2026 · Estado: **PROPOSTA (aguarda aprovação)**

> Este documento é um **contrato técnico**. Não implementa nada. Define como os custos da IA e as validações do VendaFlow Brain ficam protegidos contra manipulação, e a ordem segura para lá chegar. Cada etapa de implementação só começa com aprovação expressa do Product Owner.
>
> Legenda usada nas afirmações de facto: **CONFIRMADO** (verificado no código, no catálogo da base ou na documentação oficial), **HIPÓTESE** (dedução ainda não testada), **NÃO VERIFICADO** (depende de algo a que não houve acesso).

---

## 0. Ponto de partida

### 0.1 Baseline (13/12/2026)

| Item | Valor |
|---|---|
| Ramo | `mvp-1` |
| HEAD local | `c5d6a18` (commit G1, só local) |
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

## 1. Decisões propostas (NÃO aprovadas)

Estas decisões estão **sujeitas à aprovação do Product Owner**. Nenhuma está aprovada por este documento. Enquanto não forem aprovadas, a implementação não começa.

| # | Decisão proposta | Porquê | Alternativa | Estado |
|---|---|---|---|---|
| **D-G6-1** | As operações financeiras privilegiadas (reservar, iniciar, concluir, falhar, reconciliar) e as validações do sistema correm **só no servidor**, com uma credencial Supabase exclusiva do servidor. O navegador fica só com leitura em `execucoes`. | Única forma de impedir que o navegador, ou uma sessão roubada, falsifique custos ou validações (secção 0.2). | Funções SQL chamadas com a sessão do utilizador: atómicas e idempotentes, mas o dono continua a poder declarar um custo falso. Só aceitável com D3 (um só utilizador) **e** registo fechado. | PROPOSTA |
| **D-G6-2** | Limite financeiro **global** da chave da Anthropic ($5/dia, $30/mês, soma de todas as contas), com `user_id` em cada execução para manter a **contabilidade individual**. O limite de $0,50 por operação mantém-se. | A chave da Anthropic é uma só. Hoje cada conta tem os seus $30 (CONFIRMADO: a leitura é filtrada pelo RLS). Com D3 (um só utilizador), global = individual. | Limite só por utilizador: o risco total cresce com o número de contas. | PROPOSTA |
| **D-G6-3** | O **registo público de novas contas** no Supabase Auth fica **desativado** em produção e em testes. As contas são criadas só pelo dono, no painel. | A chave publicável é pública por natureza. Com o registo aberto, qualquer pessoa pode criar uma conta e usar a IA com a chave do dono. | Registo aberto com confirmação por e-mail: não impede contas de estranhos. | PROPOSTA · produção: **documentado como desativado** no Bloco 4 (`CLAUDE.md`, 12/12/2026), não reverificado nesta etapa; testes: **NÃO VERIFICADO** |
| **D-G6-4** | Credenciais, projetos e ambientes de **testes separados da produção**: base de testes no desenvolvimento local e no Preview, base de produção só no ambiente Production da Vercel, uma chave secreta Supabase por ambiente, e (para testes reais de IA) uma chave Anthropic de testes com limite próprio. | Hoje o Preview usa a base de produção (CONFIRMADO no contrato MVP-1A, secção 11). As etapas B e C deste plano não podem ser testadas sem esta separação. | Testar só em produção com utilizadores de teste: risco de tocar em dados reais. | PROPOSTA |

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
| `chave_idempotencia` | `uuid not null` (preenchida por omissão nas linhas antigas) | Proteção contra duplo clique; `unique (user_id, chave_idempotencia)` |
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
| **Reconciliar** (`reconciliar_execucao`) | `id`, custo confirmado, nota | Só para `por_reconciliar`; acção manual do dono através de uma rota do servidor, após consultar a consola da Anthropic. Regista o valor anterior no histórico | `ok` |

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

- O que conta: `concluida` e `falhou` → custo estimado; `por_reconciliar` → custo assumido (reserva inteira); `pendente`/`em_curso` dentro da validade → `max(estimado, reservado)`; `bloqueada_por_limite` → 0. Diferença face a hoje: uma reserva expirada **nunca** passa a contar zero (secção 3.8).
- Chegar exatamente ao limite é permitido; passar, não (regra atual mantida).
- Contas em micro-dólares inteiros (`numeric` arredondado a 6 casas, sempre para cima).
- `limites.ts` mantém-se como função pura para o painel e para os testes; um **teste de paridade** garante que TypeScript e SQL dão o mesmo resultado nos casos de fronteira (secção 5.4).
- Contabilidade individual: cada execução guarda `user_id`; o painel mostra o gasto do utilizador e o gasto global.

### 3.6 Reserva suficiente e excesso

- A reserva cobre o pior caso: tokens de entrada estimados por excesso + `max_tokens` × **(1 + número máximo de tentativas de recurso do servidor)**, ao preço conservador. **HIPÓTESE** a confirmar no MVP-1B: com `fallbacks: "default"`, uma recusa pode gerar uma segunda tentativa que também gasta tokens.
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
| A função do servidor para (tempo máximo 60 s) | Igual ao anterior | Igual: `pendente`/`em_curso` com mais de 10 min → `pendente` sem início vira `falhou` (sem custo, nunca chegou a chamar a IA); `em_curso` vira `por_reconciliar` |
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
| Tempo limite | As funções correm com o `statement_timeout` de 8 s e o `lock_timeout` de 8 s do papel `authenticator` (CONFIRMADO no catálogo). Bloqueio não obtido → a rota responde "tente de novo", nada é gasto |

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
| F4 | Gasto do dia $4,50 + reserva $0,500001 | Bloqueado (`dia`) |
| F5 | Gasto do mês $29,90 + reserva $0,10 | Permitido (= $30,00) |
| F6 | Gasto do mês $29,90 + reserva $0,100001 | Bloqueado (`mes`) |
| F7 | Execução às 23:59:59 de Luanda e outra às 00:00:00 | Contam em dias diferentes |
| F8 | Último dia do mês às 23:30 UTC (= 00:30 de Luanda do dia 1) | Conta no mês novo |
| F9 | Reserva com 9:59 min e com 10:01 min | A primeira conta como reserva; a segunda é expirada (3.8) |
| F10 | `por_reconciliar` | Conta a reserva inteira |
| F11 | Valores negativos, `NaN`, tokens não inteiros | Recusados |

### 5.4 Paridade SQL ↔ TypeScript

Os casos F1–F10 correm contra `avaliarLimites` (`limites.ts`) e contra `reservar_execucao`; os resultados têm de coincidir. Qualquer mudança de limites altera os dois sítios no mesmo commit.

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
  3. **Permissões:**
     - `privado`: `USAGE` só para `service_role` (e `authenticated` apenas se houver funções do Brain chamadas pelo utilizador, secção 7.4);
     - funções privadas e de entrada: `REVOKE EXECUTE … FROM PUBLIC, anon, authenticated`, depois `GRANT EXECUTE … TO service_role`.
  4. Chamado com a sessão do utilizador, o RPC falha com `42501` (sem EXECUTE). Chamado com a chave secreta, funciona.

### 6.3 Regras de EXECUTE (não confiar nos valores por omissão)

- **CONFIRMADO no catálogo de testes:** os privilégios por omissão para funções criadas por `postgres` no esquema `public` dão `EXECUTE` só a `postgres`; para tabelas, `anon`, `authenticated` e `service_role` recebem apenas `Dxtm` (sem leitura nem escrita). As funções criadas por `supabase_admin` dão `EXECUTE` a `anon`, `authenticated` e `service_role`.
- O PostgreSQL concede por omissão `EXECUTE` ao pseudo-papel `PUBLIC` em qualquer função nova, e uma regra por esquema só **acrescenta** privilégios a essa base. Por isso: **cada migração revoga explicitamente** `EXECUTE` de `PUBLIC`, `anon` e `authenticated` e concede só o necessário.
- Verificação obrigatória após cada migração: `has_function_privilege` para `anon`, `authenticated` e `service_role` em cada função nova. O resultado esperado entra nos critérios de aceite.

### 6.4 `SECURITY DEFINER` e `search_path`

- Todas as funções (privadas e de entrada) com `set search_path = ''` e nomes totalmente qualificados (`public.execucoes`, `pg_catalog.now()`).
- Dono `postgres` (que tem `BYPASSRLS`, CONFIRMADO). As funções aplicam elas próprias as regras de dono (`where user_id = p_user_id`), porque o RLS não se aplica ao dono da função.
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
   - quando `current_user = 'authenticated'` (pedido do navegador ou da rota com a sessão), recusa qualquer alteração de `validado_tecnica`, `validado_comercial`, `parecer_revisor` e `origem = 'sistema'`; no INSERT força esses campos aos valores por omissão.
   - Dentro das funções `SECURITY DEFINER`, `current_user` é o dono da função (`postgres`), por isso o servidor consegue gravar. **Esta distinção só funciona porque o caminho privilegiado usa outro papel** (D-G6-1).
2. **`entregaveis` sem escrita direta:** depois da etapa E, `authenticated` fica só com SELECT em `entregaveis`. Todas as escritas passam por funções (geração e revisão pelo servidor; decisões humanas por `decidir_entregavel`).
3. **Checks na base** (defesa em profundidade, já previstos no contrato MVP-1A, 2.2):
   - `estado <> 'aprovado' or (parecer_revisor->>'resultado' = 'aprovado' and validado_tecnica)`;
   - `not validado_tecnica or (parecer_revisor->>'resultado' = 'aprovado' and revisor_execucao_id is not null)` (coluna nova `revisor_execucao_id uuid references execucoes`);
   - `estado <> 'rejeitado' or comentario is not null`.
4. **Validação comercial:** o trigger recusa `validado_comercial = true` até ao MVP-2, mesmo vindo do servidor; no MVP-2 só uma função própria, alimentada pelos resultados do Monitor e com a evidência gravada, a pode ativar.

### 7.4 Decisão humana com histórico imutável

- Função `decidir_entregavel(id, decisao, comentario)` (lógica em `privado`, entrada em `public`), **executável por `authenticated`**. Aqui a identidade vem de `auth.uid()`, porque quem decide é mesmo o utilizador; não há parâmetro `user_id`.
- Valida: o entregável pertence a `auth.uid()`; é a versão viva do grupo; a transição está na tabela do contrato MVP-1A (3.2); `corrigir` e `rejeitar` têm comentário (1–1000 caracteres); aprovar exige parecer aprovado.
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
- `EXECUTE` da função de trigger: revogado de `PUBLIC`, `anon` e `authenticated` (os triggers não precisam dele).
- **Nenhum trigger é criado nesta etapa.** Entra na etapa E (secção 10).

---

## 9. Efeito na referência da base

Depois das etapas A–E, a referência atual (22 objetos, 1 função, 0 triggers, md5 das políticas `b8188440…`) deixa de valer. Cada etapa regista a nova referência (contagens, md5 das políticas, ACL de tabelas e funções) no seu relatório. A G.6 / G.7-A fica como a última referência do estado anterior.

---

## 10. Plano de migrações

Ordem obrigatória: **A → B → C → D → E → F**. Cada etapa aplica-se primeiro no projeto de **testes**; a produção só recebe uma migração depois de a etapa equivalente passar em testes, numa etapa própria e com autorização para a organização Pro. **Nenhuma permissão atual é revogada antes de B e C estarem concluídas e validadas.**

Pré-requisitos comuns: decisões D-G6-1 a D-G6-4 aprovadas; G1 aplicada em produção (dependência 11.3); separação de ambientes (D-G6-4) antes de B.

### A. Funções financeiras aditivas

| Item | Conteúdo |
|---|---|
| Pré-requisitos | Este contrato aprovado; D-G6-1 e D-G6-2 aprovadas |
| Ficheiros | `supabase/migrations/…_integridade_financeira.sql` (novo) |
| Conteúdo | Esquema `privado`; colunas novas em `execucoes` (3.1); estado `por_reconciliar`; tabela `execucoes_eventos` com RLS de leitura do dono; funções `reservar`, `iniciar`, `concluir`, `falhar`, `reconciliar` (privadas + entrada em `public`); trigger de imutabilidade dos estados finais; `GRANT/REVOKE` de 6.2–6.3. **Não revoga nada existente** |
| Segurança | `search_path = ''`; `EXECUTE` só para `service_role`; RLS em `execucoes_eventos`; Security Advisor 0 alertas |
| Critérios | (1) migração aplicada só em testes; (2) `has_function_privilege` = falso para `anon` e `authenticated`, verdadeiro para `service_role`, em todas as funções novas; (3) RPC com sessão de utilizador → `42501`; (4) F1–F11 PASS em SQL; (5) a mesma chave de idempotência devolve a mesma execução; (6) UPDATE direto numa execução final é recusado; (7) o código atual (teste de ligação) continua a funcionar sem alterações; (8) Security Advisor 0 alertas |
| Testes | Fronteiras F1–F11; idempotência; imutabilidade; permissões por papel |
| Riscos | Baixo: nada usa ainda as funções. A chave de idempotência por omissão nas linhas antigas tem de ser única |
| Reversão | `drop schema privado cascade`; `drop table execucoes_eventos`; `drop function` das entradas em `public`; `alter table … drop column` das colunas novas; repor o check de `estado` |

### B. Adaptação dos serviços

| Item | Conteúdo |
|---|---|
| Pré-requisitos | A concluída; D-G6-4 em vigor (Preview e desenvolvimento ligados à base de testes); chave secreta de testes criada pelo dono no painel e colocada por ele na Vercel (nunca no chat) |
| Ficheiros | `src/lib/supabase/admin.ts` (novo, `server-only`); `src/lib/ia/financeiro.ts` (novo); `src/lib/ia/teste-ligacao.ts`; `src/app/api/ia/teste-ligacao/route.ts` (aceita `chave_idempotencia`); `src/components/ia/painel-assistente.tsx` (gera a chave por clique); `src/lib/ia/execucoes.ts` e `estado.ts` (leituras mantêm-se); `.env.example` (documenta a variável, sem valor) |
| Segurança | `user_id` só de `getClaims()`; chave secreta só em `admin.ts`; sem `NEXT_PUBLIC_`; repetição única de `concluir`; `falhar` com `consumiu` correto por tipo de erro |
| Critérios | (1) `teste-ligacao.ts` sem INSERT/UPDATE diretos em `execucoes`; (2) nenhuma rota lê `user_id` do pedido; (3) a chave secreta não aparece em `.next/static` nem no Git; (4) todos os testes unitários existentes passam, mais os novos (idempotência, mapeamento de erros para `consumiu`, módulo financeiro com cliente simulado); (5) `npm run check` e `npm run build` passam |
| Testes | Unitários (vitest) com o cliente Supabase simulado; nenhum pedido real à Anthropic nesta etapa |
| Riscos | Médio: é o único fluxo de IA em produção. Mitigação: as permissões atuais continuam em vigor, por isso a versão anterior do código continua a funcionar se for preciso voltar atrás |
| Reversão | Reverter o commit; as funções da etapa A ficam sem uso e não incomodam |

### C. Validação funcional

| Item | Conteúdo |
|---|---|
| Pré-requisitos | B concluída e publicada no Preview ligado à base de testes |
| Ficheiros | Nenhum de código; relatório da etapa |
| Critérios | (1) teste de ligação no Preview grava `concluida` com custo < $0,01, `origem_custo = 'tokens_reportados'` e eventos `reservada → iniciada → concluida`; (2) duplo clique → 1 execução; (3) C1–C5 PASS; (4) erro forçado na gravação final → `por_reconciliar` com custo assumido = reserva (nunca $0); (5) 401 com chave Anthropic falsa → `falhou`, custo 0; (6) paridade 5.4 PASS |
| Testes | C1–C5 (script com ligações paralelas, chave secreta de testes); F1–F11; testes de browser do assistente |
| Custos | Teste real com a Anthropic só com autorização expressa e chave de testes com limite próprio (D-G6-4); custo previsto < $0,05 |
| Riscos | Baixo (só testes) |
| Reversão | Não aplicável (não altera nada) |

### D. Revogação da escrita direta em `execucoes`

| Item | Conteúdo |
|---|---|
| Pré-requisitos | C com todos os critérios PASS **em testes**; B publicada em produção (depois de A aplicada em produção) e um teste de ligação real em produção concluído pelo caminho novo |
| Ficheiros | `supabase/migrations/…_execucoes_so_leitura.sql` (novo) |
| Conteúdo | `revoke insert, update, delete on public.execucoes from authenticated`; remover as políticas de INSERT, UPDATE e DELETE de `execucoes` (SELECT mantém-se) |
| Critérios | (1) o dono, com a sua sessão, recebe `42501` em INSERT/UPDATE/DELETE; (2) SELECT funciona e o painel mostra os mesmos valores; (3) o teste de ligação funciona; (4) repetir G.3 adaptada (acesso cruzado continua 0; o próprio dono já não escreve); (5) Security Advisor 0 alertas |
| Riscos | **Alto se aplicada antes de B em produção** (partiria o teste de ligação). Por isso os pré-requisitos são obrigatórios |
| Reversão | `grant insert, update, delete on public.execucoes to authenticated` + recriar as 3 políticas (texto na migração MVP-0) |

### E. Proteção das validações e `atualizado_em`

| Item | Conteúdo |
|---|---|
| Pré-requisitos | D concluída; contrato MVP-1A aprovado nas partes de entregáveis; antes de qualquer código de entregáveis do MVP-1B |
| Ficheiros | `supabase/migrations/…_validacoes_protegidas.sql` (novo); `supabase/migrations/…_atualizado_em.sql` (novo); opcional: limpeza de `use-produtos.ts` e `mapeamento.ts` |
| Conteúdo | Trigger de campos protegidos (7.3); colunas `parecer_revisor`, `revisor_execucao_id`; checks (7.3); `decidir_entregavel` + `decisoes_entregaveis` (7.4); `entregaveis` só leitura para `authenticated`; trigger `atualizado_em` nas 6 tabelas (8.2) |
| Critérios | (1) `authenticated` não grava `validado_tecnica`/`validado_comercial = true` nem `origem = 'sistema'` (INSERT e UPDATE, 3 tabelas); (2) o dono aprova, corrige e rejeita pela função e cada decisão fica em `decisoes_entregaveis` com `user_id` e data; (3) aprovar sem parecer aprovado → recusado; (4) `validado_comercial = true` → recusado; (5) UPDATE em qualquer tabela → `atualizado_em` = relógio da base; INSERT conserva a data enviada; (6) preferências e marcas continuam editáveis no ecrã; (7) Security Advisor 0 alertas |
| Riscos | Baixo hoje (sem código que use estes campos); alto se o MVP-1B começar sem esta etapa |
| Reversão | `drop trigger`/`drop function`; `drop table decisoes_entregaveis`; repor os privilégios de `entregaveis`; remover colunas e checks novos |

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
| 11.1 | **Preview ligado à base de produção** (11 Previews antigos) | B, C | Aberta (D-G6-4) |
| 11.2 | **Login real** (Auth → JWT → PostgREST) não testado; o contentor de trabalho bloqueia o endereço do projeto de testes | C (concorrência e teste real) | NÃO VERIFICADO |
| 11.3 | **G1 aplicada só em testes**; falta produção | A em produção | Aberta |
| 11.4 | **Commit G1 (`c5d6a18`) só local**; cabeçalho do ficheiro desatualizado ("PENDENTE") | Rastreabilidade | Aberta |
| 11.5 | **Versões das migrações divergentes**: testes `20261213191415…` contra ficheiros `20261212120000…` | Aplicação ordenada em produção | Aberta |
| 11.6 | **Coerência produto/oferta** em `entregaveis` não obrigatória | MVP-1B (decisão) | Aberta |
| 11.7 | **Limite mensal na consola da Anthropic** ($30 documentado no `CLAUDE.md`) | Travão final | NÃO VERIFICADO |
| 11.8 | **Registo público de contas**: produção documentada como desativada (Bloco 4, `CLAUDE.md`), por reconfirmar; projeto de testes por verificar | D-G6-3 | Por reconfirmar |
| 11.9 | **Teste independente do `ensure_rls`** | F | Aberto |
| 11.10 | **Divergências no `CLAUDE.md`** (avisos vs bloqueios; contrato MVP-1A, 0.1) | MVP-1B | Aberta |
| 11.11 | **Esquemas expostos** na Data API (testes e produção) | A | NÃO VERIFICADO |
| 11.12 | `service_role` sem CRUD nas tabelas | — | Passa a ser **intencional** (6.5) |

---

## 12. Questões em aberto para o Product Owner

1. Aprovar ou rejeitar D-G6-1 a D-G6-4 (secção 1).
2. Confirmar no painel do Supabase de produção: registo público de contas (11.8) e esquemas expostos (11.11).
3. Confirmar na consola da Anthropic o limite mensal de $30 (11.7).
4. Autorizar, na etapa C, um teste real com a Anthropic com chave de testes (custo previsto < $0,05).
5. Aceitar que uma execução de resultado desconhecido conta a **reserva inteira** até ser reconciliada (3.8).

---

ESTADO: PROPOSTA — AGUARDA APROVAÇÃO.
