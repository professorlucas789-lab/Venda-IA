# MVP-1B — Plano e critérios (geração de textos com IA)

VendaFlow AI · 20/12/2026 · Estado: **CONCLUÍDO** a 27/12/2026 (relatório na secção 16) · **APROVADO** pelo PO a 20/12/2026 (plano 1B0–1B8 e decisões D-1B-1 a D-1B-8, todas na opção recomendada)

> Hierarquia: [`PRD-V2.md`](PRD-V2.md) → [`MVP-1A-CONTRATO.md`](MVP-1A-CONTRATO.md) (aprovado a 18/12/2026) → [`MVP-1-INTEGRIDADE.md`](MVP-1-INTEGRIDADE.md) (A, B, C, D, E-a, E-b concluídas) → este plano → código.
> Este plano **não implementa nada**. Cada etapa precisa de autorização própria; cada push e cada escrita numa base precisam de autorização própria.

---

## 1. Ponto de partida (CONFIRMADO no repositório a 20/12/2026)

| Item | Estado |
|---|---|
| Esquema de `entregaveis` (E-b) | Em testes e em produção: `grupo_id`, `motivo_versao`, contexto AO/pt-AO/AOA, `chave_idempotencia`, `contexto_geracao`, estado `falhou`, trigger de transições, uma geração em curso por oferta |
| Decisões do utilizador | `public.decidir_entregavel` (aprovar · corrigir · rejeitar, com "lembrar") e `decisoes_entregaveis` imutável, nos dois projetos |
| Escrita em `entregaveis` pela app | **Não existe.** `authenticated` só lê (E-a); `service_role` não tem CRUD (6.5) |
| Funções financeiras | `reservar`, `iniciar`, `concluir`, `falhar`, `reconciliar` (só `service_role`), usadas pelo teste de ligação |
| `execucoes.entregavel_id` | **Não existe** (D-EB-2 a: entra no MVP-1B) |
| Chave Anthropic | Só em Production. Preview sem chave (apagada na etapa D) |
| SDK | `@anthropic-ai/sdk` 1.20.0 (fixado) |
| Ramos | `main` = `2e76085` (produção); `mvp-1` = `2ed8383` |

**Consequência:** a geração precisa de **funções de escrita no servidor** (SQL `security definer`, só `service_role`, identidade passada pelo servidor a partir de `getClaims`, como as financeiras — D-G6-1). O navegador nunca escreve conteúdo, parecer nem estado técnico.

---

## 2. Âmbito

**Dentro (contrato MVP-1A):**
1. Copywriter de Oferta + Copywriter de Conversa numa só chamada (D-1A-1): 3–5 headlines, anúncio curto e longo, mensagem de WhatsApp, 3–8 objeções.
2. Revisor em duas camadas (D-1A-2): regras grátis (`politicas-meta.ts`, palavras proibidas da marca, preços) e IA (`effort: "low"`).
3. Analista Financeiro = verificação financeira **determinística** (6.1), com as funções puras atuais, sem IA (D-1B-2).
4. Funções de escrita do servidor e `execucoes.entregavel_id` (D-EB-1 a, D-EB-2 a).
5. Interface na ficha da oferta: resumo com custo, botão Gerar, progresso, Interromper, três decisões, histórico de versões, Copiar e `wa.me`.
6. `IA_MODO=simulado` para testes (recusado em produção).
7. Correção do texto do `CLAUDE.md` sobre avisos e bloqueios (contrato 0.1, risco 11.10), **sem mudar a regra**.

**Fora:** proposta de oferta por IA (D-1B-1), publicação, WhatsApp automático, imagens, gestão de marcas, Arquiteto, validação comercial, multi-país (contrato 12).

---

## 3. Etapas e critérios de aceitação (binários)

### 1B0 — Pré-requisitos do PO (fora do código)

| # | Critério | Evidência |
|---|---|---|
| 1B0.1 | Na consola da Anthropic existe uma chave **só para testes**, num workspace com limite de gasto próprio (≤ $5/mês) | Captura do workspace com o limite (sem a chave) |
| 1B0.2 | `ANTHROPIC_API_KEY` de **Preview** = chave de testes (Sensitive); Production inalterada | Metadados da Vercel (sem valores) |
| 1B0.3 | (D-1B-3) Workspace "vendaflow" com limite de $30/mês e chave própria para Production | Captura do limite; troca da chave em Production feita pelo PO |

A disponibilidade de limites por workspace na conta está **NÃO VERIFICADA**: confirmar na consola. Se não existir, a alternativa é a da secção 9.3 do contrato (segunda chave; o travão real continua a ser o saldo pré-pago sem recarga automática).

### 1B1 — Migração de escrita (SQL)

Migração `20261221120000_entregaveis_escrita_servidor.sql`, só aditiva:
- `execucoes.entregavel_id uuid null references entregaveis on delete set null` + índice;
- em `privado` (DEFINER, `search_path = ''`, `lock_timeout`), com entradas em `public` (INVOKER), **EXECUTE só para `service_role`**:
  - `criar_versao_entregavel(user_id, oferta_id, chave, motivo, grupo_id?, contexto_geracao)` → idempotente por chave; verifica dono e **coerência produto/oferta** (D-1B-6); nasce em `rascunho`;
  - `ligar_execucao_entregavel(user_id, execucao_id, entregavel_id)` (D-1B-4);
  - `gravar_conteudo_entregavel(user_id, id, conteudo)` → `rascunho` → `em_revisao`;
  - `gravar_parecer_entregavel(user_id, id, parecer)` → `aguarda_aprovacao` (com `validado_tecnica = true`) ou `corrigir`;
  - `marcar_falha_entregavel(user_id, id, motivo)` → `falhou`.
- Sem alterar `reservar`/`iniciar`/`concluir`/`falhar`, `decidir_entregavel` nem as políticas.

| # | Critério | Evidência |
|---|---|---|
| 1B1.1 | Réplica local: verificação de comportamento com PASS em todas as linhas (escritas sempre desfeitas) | Saída do script `EBW_*` |
| 1B1.2 | Regressão na réplica: EB 74/0, EP 12/0, paridade C 29/29 | Saídas |
| 1B1.3 | `vendaflow-testes`: antes com FAIL nas linhas novas, migração sem erro, depois 0 FAIL | Capturas do SQL Editor |
| 1B1.4 | Histórico de migrações: 10 versões iguais em Local e Remote (testes) | Saída do `migration list` |
| 1B1.5 | Security Advisor de testes: só a exceção 11.16 | Captura |
| 1B1.6 | `authenticated` e `anon` sem EXECUTE nas funções novas; `service_role` sem CRUD nas tabelas | Linha da verificação |

### 1B2 — Lógica pura (TypeScript, sem rede)

Módulos novos em `src/lib/ia/copy/`: esquema JSON e validador de `ConteudoCopy` e `ParecerRevisor`, Revisor camada 1, contexto de mercado (`CONTEXTO_PADRAO`), modelos de instruções, estimativa e reserva da geração.

| # | Critério | Evidência |
|---|---|---|
| 1B2.1 | T1 e T2 (validador): casos válidos aceites; incompleto, vazio, longo, JSON inválido, `max_tokens`, `refusal` → falha com motivo em português | `vitest` |
| 1B2.2 | T4 (camada 1): termo de risco, palavra proibida e preço divergente reprovam; texto limpo passa | `vitest` |
| 1B2.3 | T12: contexto diferente de AO/pt-AO/AOA recusado com "Por agora só Angola (pt-AO, Kz)."; valores formatados com `Intl.NumberFormat(idioma, moeda)` | `vitest` |
| 1B2.4 | Reserva da geração (Copywriter + Revisor) ≤ $0,50, calculada com o preço conservador; testes de fronteira | `vitest` |
| 1B2.5 | Nenhum agente escreve "Angola", "Kz" ou "português" fora do módulo de configuração | `grep` documentado |
| 1B2.6 | Os parâmetros da API usados (`output_config.format`, `effort`, `fallbacks`) existem no SDK 1.20.0 | Leitura dos tipos do SDK em `node_modules` + typecheck |

### 1B3 — Rotas do servidor

`POST /api/ia/copy`, `POST /api/entregaveis/[id]/decisao`, `GET /api/entregaveis?ofertaId=`; `maxDuration = 120`; Interromper (`falhou` "interrompido pelo utilizador", custo registado).

Fluxo (contrato 7, com as funções da 1B1): verificação financeira → `criar_versao` → `reservar` Copywriter **e** Revisor antes da 1.ª chamada → ligar → IA → validar → `gravar_conteudo` → Revisor → `gravar_parecer`. Qualquer erro → `falhar` a execução e `marcar_falha` a versão. Corrigir = `decidir_entregavel` (sessão) + nova versão `correcao` num só clique.

| # | Critério | Evidência |
|---|---|---|
| 1B3.1 | Sem sessão → 401 e 0 chamadas (proxy) | `vitest`/browser |
| 1B3.2 | T3: margem ≤ 0 → 422, 0 execuções, 0 entregáveis, $0; avisos não bloqueiam | Integração (IA simulada) |
| 1B3.3 | T9: mesma chave → 1 geração; 2.ª chave na mesma oferta → 409; limite diário → bloqueio, nunca gasto acima do limite | Integração |
| 1B3.4 | T2 integrado: resposta inválida → versão `falhou`, execução `falhou` com custo efetivo registado | Integração |
| 1B3.5 | T11: sem "lembrar" 0 preferências; com "lembrar" 1, `origem = 'correcao'` | Integração |
| 1B3.6 | `IA_MODO=simulado` recusado quando `VERCEL_ENV === "production"` | `vitest` |
| 1B3.7 | A rota nunca escreve diretamente em tabelas: só RPC às funções (grep + revisão) | `grep` documentado |
| 1B3.8 | A chave da Anthropic e a chave secreta do Supabase ausentes de `.next/static` | Verificação do build |

### 1B4 — Interface

| # | Critério | Evidência |
|---|---|---|
| 1B4.1 | T13: a 375 px, um botão "Gerar textos (≈ $X)", resumo com máximo autorizado e avisos, sem scroll horizontal | Playwright |
| 1B4.2 | T5: Aprovar só visível em `aguarda_aprovacao`; rejeitar sem motivo recusado; finais sem botões | Playwright (simulado) |
| 1B4.3 | Mensagem do limite de correções: "Já usou as 3 correções. Aprove ou rejeite esta versão." | Playwright |
| 1B4.4 | T10: textos por modelos (5A) iguais; testes de `copy.ts` sem alterações | `vitest` + Playwright |
| 1B4.5 | Erros com ação em português, nunca em silêncio | Playwright |

### 1B5 — Qualidade (definição de pronto)

| # | Critério | Evidência |
|---|---|---|
| 1B5.1 | `npm run check` e `npm run build` sem erros (nesta sessão, não no PC do PO) | Saídas |
| 1B5.2 | Todos os testes unitários anteriores passam (número registado antes e depois) | `vitest` |
| 1B5.3 | T8 (isolamento): outro utilizador e anónimo sem acesso, na réplica e em testes | Script SQL |

### 1B6 — Preview (testes)

| # | Critério | Evidência |
|---|---|---|
| 1B6.1 | Preview do `mvp-1` READY, com sessão, em modo simulado: fluxo completo gerar → rever → aprovar/corrigir/rejeitar | Capturas + SQL |
| 1B6.2 | 1 a 2 gerações reais com a chave de testes, total ≤ $0,20 | Painel + SQL |
| 1B6.3 | Painel = SQL (hoje e mês); 0 reservas abertas; eventos `reservada>iniciada>concluida` em cada execução | Script SQL |
| 1B6.4 | Custo efetivo por geração medido e comparado com a meta de $0,10 (objetivo, não bloqueio) | Relatório |
| 1B6.5 | Logs do Preview sem erros novos | MCP da Vercel |

### 1B7 — Produção

| # | Critério | Evidência |
|---|---|---|
| 1B7.1 | Diagnóstico só de leitura: E-b presente, 1B1 ausente, histórico com 9 versões | Script `1B7_diagnostico` |
| 1B7.2 | Migração 1B1 (autorizada à parte): antes/depois com 0 FAIL depois | Capturas |
| 1B7.3 | Repair: 10 versões iguais; Security Advisor 0/0/0 | Saídas |
| 1B7.4 | Push do `mvp-1` para o `main` (autorizado à parte); publicação READY | Vercel |
| 1B7.5 | 1 geração real em produção: estados certos, painel = SQL, 0 reservas abertas | Capturas + SQL |
| 1B7.6 | Logs de produção: só o `warn` esperado | MCP da Vercel |

### 1B8 — Relatório

Contrato e `CLAUDE.md` atualizados (roadmap, "Onde está cada coisa", correção 0.1); custos medidos; backlog revisto.

---

## 4. Decisões em aberto (com recomendação)

| # | Decisão | Opções | Recomendação | Porquê |
|---|---|---|---|---|
| D-1B-1 | Proposta de oferta por IA (sugestão do PO de 19/12: promessa, público, provas, restrições) | a) MVP-1C, logo a seguir, com a mesma infraestrutura · b) dentro do MVP-1B | **a** | O contrato aprovado só define `ConteudoCopy`. Um segundo esquema e um segundo agente duplicam testes e risco no primeiro bloco com escrita real |
| D-1B-2 | Analista Financeiro | a) determinístico (6.1), sem IA · b) com IA | **a** | As regras de margem e CPA já são funções puras testadas; IA aqui só acrescenta custo e erro |
| D-1B-3 | Chave de Production | a) mover para um workspace "vendaflow" com $30/mês · b) manter a atual | **a**, se a consola permitir | Fecha a 11.7 (limite próprio do VendaFlow) antes da 1.ª geração real em produção |
| D-1B-4 | Ligar execução a entregável | a) função nova `ligar_execucao_entregavel` · b) novo parâmetro em `reservar` | **a** | Não toca na função financeira auditada (C, paridade). Se a ligação falhar, o custo continua contado; só o vínculo fica em falta |
| D-1B-5 | Ordem em produção | a) migração 1B1 primeiro, push do código no fim · b) tudo junto | **a** | Mesmo padrão das etapas A–E-b: a base aceita o código antes de ele existir |
| D-1B-6 | Coerência produto/oferta (11.6) | a) verificar em `criar_versao` · b) deixar como está | **a** | Impede um entregável ligado a uma oferta de outro produto |
| D-1B-7 | Teste real antes do merge | a) Preview com chave de testes (precisa da 1B0) · b) só simulado + 1 geração em produção | **a** | D-1A-12 já aprovou; evita que a 1.ª geração real seja em produção |
| D-1B-8 | `entregaveis.execucao_id` (MVP-0, sem uso) | a) deixar · b) remover | **a** | Remover é destrutivo e não traz benefício agora; registar no backlog |
| D-1B-9 (nova, 21/12, **aprovada na opção a** pelo PO) | `execucoes.entregavel_id` com ou sem chave estrangeira | a) **sem** chave estrangeira; coerência garantida por `ligar_execucao_entregavel` · b) `references entregaveis on delete set null` (contrato 2.2) · c) b + abrir exceção no trigger de imutabilidade das execuções | **a** | Com b, apagar uma oferta apaga as versões em cascata e tenta pôr `entregavel_id = null` em execuções concluídas: o trigger `execucoes_imutavel_se_final` recusa (`execucao_final_imutavel`, provado na réplica) e a oferta deixa de se poder apagar. c mexe num trigger financeiro auditado. Com a, a execução guarda o id como histórico do custo |

---

## 5. Riscos novos (HIPÓTESE até medir)

| Risco | Impacto | Mitigação |
|---|---|---|
| O Opus 5.5 **pensa sempre** (o raciocínio não se desliga) e os tokens de raciocínio contam para `max_tokens`. Com 5000 tokens, a resposta pode ser cortada (`max_tokens`) | Gerações `falhou` e custo sem resultado | `effort: "medium"` no Copywriter e `"low"` no Revisor; medir na 1B6; ajustar `max_tokens` sem passar a reserva de $0,50 |
| Reserva com `max_tokens` maior pode passar $0,50 | Bloqueio da geração | Fórmula testada na 1B2.4; se não couber, reduzir tamanhos ou separar a revisão |
| Tempo de resposta acima de 120 s | Função cortada pela Vercel; reserva fica aberta até expirar (10 min) | Medir na 1B6; o `reconciliar` fecha a reserva; Interromper disponível |
| Workspaces com limite próprio indisponíveis na conta | 1B0.1/1B0.3 não cumpridos | Alternativa 9.3 (segunda chave + saldo pré-pago); marcar NÃO CUMPRIDO, sem bloquear o código |

---

## 6. Percurso e autorizações

Réplica local → `vendaflow-testes` → Preview → produção. Autorizações separadas: (1) aprovação deste plano; (2) cada push; (3) cada migração em testes e em produção; (4) cada teste real com custo; (5) o push para o `main`.

Próximo passo depois da aprovação: **1B1 na réplica local** (sem escrita em bases remotas) e, em paralelo, a 1B0 pelo PO.

---

## 7. Resultado da etapa 1B1 na réplica local (20/12/2026)

Migração `supabase/migrations/20261221120000_entregaveis_escrita_servidor.sql`; verificação `supabase/verificacao/EBW_escrita_servidor_verificacao.sql` (68 testes, escritas sempre desfeitas); reversão `supabase/verificacao/EBW_escrita_servidor_reversao.sql`. Réplica `vf_1b1` = cópia da `vf_ebp` (esquema da produção depois da E-b).

| Critério | Resultado | Evidência |
|---|---|---|
| 1B1.1 | **PASS** | Antes (`vf_ebp`): `PASS=2 FAIL=5` (só as linhas de permissões que já existiam). Migração aplicada 2 vezes sem erro (idempotente). Depois: `PASS=68 FAIL=0`; 0 linhas de teste deixadas |
| 1B1.2 | **PASS** | EB 74/0; EBP 18/0; EP 12/0; paridade C 29/29 numa cópia descartável sem gasto (na réplica normal dá 11 PASS e 18 NÃO VERIFICADO, igual antes e depois, porque há gasto real no mês); DP 9/2 (esperado desde a E-a) |
| Reversão | **PASS** | Numa cópia: 0 funções e 0 colunas restantes; EBW volta a 2/5; EB 74/0; reaplicar → 68/0 |
| D-1B-9 | Prova | Com a chave estrangeira `on delete set null` (num ensaio desfeito), apagar a oferta dá `execucao_final_imutavel` |
| 1B1.3 | **PASS** (21/12) | `vendaflow-testes`: antes `PASS=2 FAIL=5`; migração autorizada pelo PO, "Success. No rows returned"; depois `PASS=68 FAIL=0` (69 linhas) |
| 1B1.4 | **PASS** (21/12) | Repair `20261221120000` (utilizador `postgres.xgslodqvuzpithhmpnwg`, 16 caracteres): 10 versões iguais em Local e Remote |
| 1B1.5 | **PASS** (21/12) | Security Advisor de testes: 0 errors, 1 warning (só "Leaked Password Protection Disabled", exceção 11.16), 0 info |
| 1B1.6 | **PASS** (21/12) | Linhas W1 no `vendaflow-testes`: `service_role=10 authenticated/anon=0`; `service_role` sem CRUD nas 7 tabelas; `authenticated` só lê |

**Etapa 1B1 concluída (réplica + `vendaflow-testes`).** Produção só na 1B7. Próximo: 1B2 (lógica pura em TypeScript, sem rede).

Notas: (1) `motivo_falha` é uma coluna nova (motivo técnico da versão `falhou`, 1–500 caracteres); o `comentario` fica só para o texto humano, como diz o contrato. (2) O SQL valida o conteúdo e o parecer além do validador do servidor (defesa em profundidade). (3) `gravar_conteudo` e `gravar_parecer` exigem a execução do agente certo, concluída e ligada à mesma versão; o parecer aprovado exige sempre a execução do Revisor.


---

## 8. Resultado da etapa 1B2 (20/12/2026, nesta sessão, sem rede e sem bases remotas)

Módulos novos em `src/lib/ia/copy/`: `contexto.ts` (único sítio com o país, a língua e a moeda), `esquemas.ts` (tipos `ConteudoCopy` e `ParecerRevisor`, limites, esquemas JSON da saída), `validacao.ts` (validadores alinhados com o SQL da 1B1, leitura das respostas da API, `montarParecer`), `revisor-regras.ts` (camada 1), `instrucoes.ts` (modelos do Copywriter e do Revisor), `reserva.ts` (estimativa e reserva), `pedidos.ts` (corpo dos pedidos, tipado com o SDK). 102 testes novos em 6 ficheiros.

| Critério | Resultado | Evidência |
|---|---|---|
| 1B2.1 | **PASS** | `validacao.test.ts`: T1 (mínimos, máximos, emoji contado como 1 carácter, campos extra ignorados) e T2 (16 casos de conteúdo inválido, JSON inválido, JSON que não é objeto, `max_tokens`, `refusal`, outro `stop_reason`), todos com motivo em português. Paridade com o SQL na réplica `vf_1b1`: 37/38 iguais; a diferença é intencional (texto só com quebra de linha: o servidor recusa, a base aceita; o servidor é mais exigente) |
| 1B2.2 | **PASS** | `revisor-regras.test.ts`: termo de risco, regra extra de suplemento, palavra proibida (sem distinguir maiúsculas nem acentos, palavra inteira, expressões) e preço divergente reprovam, com o campo; texto limpo dá 0 falhas; extração de valores em 8 formatos ("12 500 Kz", "12.500 Kz", "Kz 9 900", espaço fino, decimais, "kwanzas") |
| 1B2.3 | **PASS** | `contexto.test.ts`: 7 contextos diferentes recusados com "Por agora só Angola (pt-AO, Kz)."; `formatarMoeda` = `Intl.NumberFormat(idioma, { style: "currency", currency: moeda })` ("12 500 Kz", "3 333,33 Kz"); as instruções usam a língua e o país vindos da configuração |
| 1B2.4 | **PASS** | `reserva.test.ts`: fronteiras (total = $0,50 cabe; $0,50001 não cabe; um pedido sozinho acima de $0,50 nunca cabe); caso real (oferta típica + Revisor no pior caso): Copywriter $0,26396 + Revisor $0,14611 = **$0,41007** (contrato: ≈ $0,42); estimativa típica **$0,086** (contrato: ≈ $0,08); dados de 40 000 caracteres são recusados antes de chamar a IA |
| 1B2.5 | **PASS** | `grep -rniE "angola|\bkz\b|portugu[eê]s" src/lib/ia/copy --include=*.ts` sem testes: 5 linhas, todas em `contexto.ts`; 0 fora dele |
| 1B2.6 | **PASS** | Tipos do SDK 1.20.0 em `node_modules`: `OutputConfig.effort` e `OutputConfig.format` (`json_schema`) existem nos dois endpoints; **`fallbacks` só existe no endpoint beta** (`BetaFallbacksParam = Array<BetaFallbackParam> \| 'default'`, cabeçalho `server-side-fallback-2026-07-01`). `pedidos.ts` é tipado com `Anthropic.Beta.Messages.MessageCreateParamsNonStreaming`; o typecheck passa, e um `@ts-expect-error` prova que `fallbacks` no endpoint normal é recusado |
| Qualidade | **PASS** | `npm run check`: lint e typecheck sem erros, 421 testes (319 antigos + 102 novos); `npm run build` sem erros |

**Etapa 1B2 concluída.** Próximo: 1B3 (rotas do servidor). A 1B0 (chave de testes com limite próprio) continua pendente do PO e é precisa antes da 1B6.

Notas: (1) Consequência da 1B2.6 para a 1B3: as chamadas usam `client.beta.messages` com `betas: ["server-side-fallback-2026-07-01"]`. (2) O resultado do parecer é sempre calculado pelo servidor (`montarParecer`), nunca copiado da IA. (3) O Revisor (IA) que reprova sem motivos é tratado como resposta inválida. (4) A estimativa de tokens usa 1 token por 3 caracteres, por excesso; o valor real mede-se na 1B6.

## 9. Resultado da etapa 1B3 (20/12/2026, nesta sessão, sem rede e sem bases remotas)

**Como foi testado:** a "integração" da tabela da secção 3 foi feita com uma **base simulada** (`src/lib/ia/copy/base-simulada.ts`, que imita as funções `privado.*` da 1B1: estados, idempotência, uma geração em curso por oferta, limites e validação) e com a **IA simulada** (`respostaSimulada`). Nenhum pedido saiu para a rede, nenhuma base foi alterada e não houve custo. O comportamento real das funções SQL está provado pela EBW (68/0, 1B1). As rotas e a base real juntas testam-se na 1B6 (Preview).

| Critério | Resultado | Evidência |
|---|---|---|
| 1B3.1 Sem sessão → 401, 0 chamadas | **PASS** | `src/app/api/rotas-copy.test.ts`: as 4 rotas novas → 401 `sem_sessao`; 0 chamadas à base, à chave secreta, à geração e à IA. O proxy também responde 401 em `/api/*` (`src/proxy.ts`) |
| 1B3.2 T3 | **PASS** | `geracao.test.ts`: margem ≤ 0 → 422, 0 execuções, 0 versões, $0; avisos (suplemento) não bloqueiam |
| 1B3.3 T9 e limites | **PASS** | Mesma chave → 1 geração (resposta repetida, sem reservas novas); 2.ª chave na mesma oferta → 409; versão presa há mais de 10 min → fechada e refeita; limite diário no Copywriter e no Revisor → 429, nada gasto acima do limite, execuções fechadas |
| 1B3.4 T2 integrado | **PASS** | 4 casos (JSON inválido, resposta cortada, recusa, esquema inválido) → versão `falhou`, Copywriter `falhou` com o custo efetivo (tokens) registado; Revisor libertado sem custo |
| 1B3.5 T11 | **PASS** | Corrigir sem "lembrar" → 0 preferências; com "lembrar" → 1, `origem = 'correcao'`, `ambito = 'copy'` |
| 1B3.6 `IA_MODO=simulado` em produção | **PASS** | `simulado.test.ts`: com `VERCEL_ENV=production` → recusado (`MOTIVO_SIMULADO_EM_PRODUCAO`); valor desconhecido → recusado; nunca cai para a IA real sem aviso |
| 1B3.7 Rotas sem escrita direta | **PASS** | `grep -rnE "\.from\([^)]*\)\s*\.(insert\|update\|delete\|upsert)" src/app/api src/lib/ia` → 0 linhas. `\.(insert\|update\|delete\|upsert)\(` → 6 linhas, todas `Set.delete` (`geracao.ts`) e `hash.update` (`chaves.ts`), nenhuma numa tabela. Todas as escritas passam por RPC (`escrita.ts`, `financeiro.ts`, `decidir_entregavel`) |
| 1B3.8 Chaves ausentes de `.next/static` | **PASS** | `SUPABASE_SECRET_KEY`, `sk-ant-` e `IA_MODO`: 0 ficheiros. `ANTHROPIC_API_KEY`: 1 ficheiro, só o **nome** no texto de ajuda do Assistente (já existia no MVP-0). `sb_secret_`: 1 ficheiro, o teste de prefixo da biblioteca supabase-js. Dos valores do `.env.local` deste contentor, só o URL e a chave publicável (públicos) aparecem. As chaves secretas não existem neste contentor, por isso o build não as podia embutir |

Qualidade: `npm run check` → lint e typecheck sem erros, **492 testes** (30 ficheiros); `npm run build` sem erros, com as 4 rotas novas (`/api/ia/copy`, `/api/entregaveis`, `/api/entregaveis/[id]/decisao`, `/api/entregaveis/[id]/interromper`). O `next-env.d.ts` foi reposto.

**Etapa 1B3 concluída.** Próximo: 1B4 (interface). A 1B0 (chave de testes com limite próprio) continua pendente do PO e é precisa antes da 1B6.

Notas: (1) Tempos limite: Copywriter 75 s e Revisor 35 s, sem repetições automáticas do SDK, dentro dos 120 s da função (HIPÓTESE até medir na 1B6). (2) Um erro 429/529 da Anthropic aparece com "tente de novo" (503); o caso 529 foi verificado com o erro gerado como o SDK o gera (`APIError.generate`). (3) "Interromper" marca a versão como `falhou`; a geração em curso para no passo seguinte e o custo já gasto fica registado.

## 10. Resultado da etapa 1B4 (20/12/2026, nesta sessão, sem rede e sem bases remotas)

**Como foi testado:** sem utilizador de teste nem chave secreta neste contentor, o Playwright com sessão não pode correr aqui. A verificação foi feita em três camadas: (1) lógica pura da interface (`src/lib/ia/copy/interface.ts`, testes `interface.test.ts`); (2) o painel renderizado em HTML (`painel-textos-ia.test.tsx`, como o `painel-limites`); (3) um harness local (fora do repositório) que renderiza o painel em 9 estados com o CSS real do build e mede a página no Chromium a 375 px. O fluxo completo no browser (`e2e/textos-ia.spec.ts`, só com a IA simulada) fica escrito e corre na 1B6.

| Critério | Resultado | Evidência |
|---|---|---|
| 1B4.1 T13: um botão "Gerar textos (≈ $X)", máximo autorizado, avisos, 375 px | **PASS** (renderização e harness) · Playwright com sessão: **NÃO VERIFICADO** (1B6) | Rótulo "Gerar textos (≈ $0,09)", "Máximo autorizado: $0,41 por geração", avisos visíveis sem bloquear, bloqueio por prejuízo desativa o botão. O máximo mostrado é igual à soma das reservas que a geração faz (`geracao.test.ts`, mesma função `planoDaGeracao`). Harness: 9/9 estados com `scrollWidth = 375` |
| 1B4.2 T5: Aprovar só em `aguarda_aprovacao`; rejeitar sem motivo recusado; finais sem botões | **PASS** (lógica e renderização) · Playwright: **NÃO VERIFICADO** (1B6) | `acoesDaVersao` testada nos 7 estados; "Rejeitar versão" desativado com o comentário vazio (e a rota recusa, `pedido-http.test.ts`); aprovado e rejeitado sem botões; botões desativados durante um pedido |
| 1B4.3 Mensagem do limite de correções | **PASS** | Com 3 correções: "Já usou as 3 correções. Aprove ou rejeite esta versão." e sem "Pedir correção"; a mesma constante é usada pelo servidor (`ERROS_GERACAO.limiteCorrecoes`) |
| 1B4.4 T10: textos por modelos (5A) iguais | **PASS** | `src/lib/copy.ts` e `copy.test.ts` sem alterações (`git diff` vazio); na ficha só foram acrescentadas linhas (0 removidas); a secção nova fica entre os textos por modelos e o link do WhatsApp |
| 1B4.5 Erros com ação, nunca em silêncio | **PASS** (lógica e renderização) · Playwright: **NÃO VERIFICADO** (1B6) | `erroDaResposta`: mensagem e ação do servidor; sem corpo útil → mensagem com ação (401, 5xx, outros); sem rede → "Sem ligação ao VendaFlow."; erro ao carregar com "Tentar de novo"; IA indisponível explicada junto do botão; versão falhada com o motivo |

Correção feita durante a verificação: com uma palavra muito longa sem espaços, as grelhas CSS alargavam até 1022 px a 375 px. Passaram a `grid-cols-1` (coluna `minmax(0, 1fr)`); depois da correção, 9/9 estados a 375 px.

Qualidade: `npm run check` → lint e typecheck sem erros, **536 testes** (32 ficheiros; antes 492); `npm run build` sem erros; chaves ausentes de `.next/static` (0 ficheiros com `SUPABASE_SECRET_KEY`, `sk-ant-` ou `IA_MODO`). O `next-env.d.ts` foi reposto.

O que mudou:
- `GET /api/entregaveis` devolve também `previsao` (estimativa, máximo, avisos, bloqueio) e `ia` (disponibilidade). Continua só com leituras.
- `planoDaGeracao` é usada pela geração e pela pré-visualização.
- Componentes: `src/components/ia/painel-textos-ia.tsx` (apresentação) e `textos-ia.tsx` (pedidos HTTP, uma chave por clique, atualização a cada 4 s enquanto há uma geração em curso, Interromper).

**Etapa 1B4 concluída no código.** As partes marcadas NÃO VERIFICADO correm no browser real na 1B6. Decisão a tomar antes da 1B6 (HIPÓTESE): o `e2e/textos-ia.spec.ts` precisa de `IA_MODO=simulado` no ambiente testado. Como a geração simulada também usa as funções da base (precisa da `SUPABASE_SECRET_KEY` de testes), só pode correr no Preview, antes do teste real com a chave da 1B0, ou numa publicação do Preview separada.

## 11. Resultado da etapa 1B5 (20/12/2026)

| Critério | Resultado | Evidência |
|---|---|---|
| 1B5.1 `npm run check` e `npm run build` sem erros (nesta sessão) | **PASS** | Lint e typecheck sem erros; 536 testes (32 ficheiros); build sem erros com as 4 rotas novas; 0 ficheiros de `.next/static` com `SUPABASE_SECRET_KEY`, `sk-ant-` ou `IA_MODO`; `next-env.d.ts` reposto |
| 1B5.2 Testes anteriores passam (número antes e depois) | **PASS** | Antes do MVP-1B (commit `a1a3a6e`, 1B1): **319 testes** em 19 ficheiros, medidos numa cópia desse commit. Depois: **536** em 32 ficheiros (+217). `git diff --diff-filter=MD a1a3a6e HEAD` nos ficheiros de teste: **0 alterados ou apagados**, por isso os 319 correm sem mudanças e passam |
| 1B5.3 T8 (isolamento) na réplica | **PASS** | `supabase/verificacao/1B5_T8_isolamento_verificacao.sql` na réplica `vf_1b1`: **PASS=25 FAIL=0**. O dono A lê a versão, a decisão, as 2 execuções ligadas, a preferência do "lembrar" e a oferta (controlo). O utilizador B (só um id nas claims, sem criar utilizadores) lê 0 linhas e o anónimo recebe `42501` nas 5. As escritas diretas de B são recusadas (`42501`) ou não têm efeito (0 linhas). B a decidir sobre a versão de A → `P0002` e estado intacto. O anónimo não executa `decidir_entregavel` e B não executa `criar_versao_entregavel` nem `marcar_falha_entregavel` (`42501`). Nenhuma linha de teste ficou |
| 1B5.3 T8 no `vendaflow-testes` | **PASS** | O mesmo script, no SQL Editor do "vendaflow-testes · FREE", corrido pelo PO a 20/12/2026: RESUMO `PASS=25`, detalhe `PASS`, 26 linhas (RESUMO + 25 testes, todos PASS, iguais à réplica). A última linha confirma que não ficou nenhuma linha de teste (`produtos_vf_t8=0`). Evidência: 4 capturas do PO |

Revisão da definição de pronto: 0 `TODO`/`FIXME`/`console.log` nos ficheiros novos; 0 exportações sem uso (todas as exportações novas são usadas noutro ficheiro ou no próprio).

**Etapa 1B5 concluída (20/12/2026): 1B5.1–1B5.3 PASS.** Próxima: 1B6 (Preview). Precisa da 1B0, que está do lado do PO: uma chave Anthropic de testes, com limite próprio, só no Preview. Precisa também da decisão sobre `IA_MODO=simulado` no Preview (secção 10).

## 12. Resultado da etapa 1B0 (20–27/12/2026, pelo PO, concluída)

| Critério | Resultado | Evidência |
|---|---|---|
| 1B0.1 Chave só para testes, num workspace com limite próprio (≤ $5/mês) | **PASS** | Chave `vendaflow-preview-1b6` criada na consola da Anthropic: escopo só no workspace `vendaflow-testes`, sem acesso à Admin API, expira a 27/12/2026, ligada à conta do PO. Workspace `vendaflow-testes`: limite de gasto mensal **US$ 5**, gasto US$ 0,00, renova a 01/01/2027. Evidência: capturas do formulário e dos limites, sem a chave. A chave não passou pelo chat |
| 1B0.2 `ANTHROPIC_API_KEY` de Preview = chave de testes (Sensitive); Production inalterada | **PASS** | Metadados da Vercel lidos sem desencriptar: entrada nova `sensitive`, alvo só `preview`, sem ramo específico; a entrada de `production` (12/12/2026) está igual, sem `updatedBy`. Ainda sem publicação nova: o Preview só recebe a chave na próxima publicação a partir do Git |
| 1B0.3 (D-1B-3) Workspace "vendaflow" com $30/mês e chave própria para Production | **PASS** (27/12/2026) | Workspace `vendaflow` com limite de gasto mensal **US$ 30** (captura do PO). Chave `vendaflow-production`: escopo só nesse workspace, sem Admin API, sem expiração; não passou pelo chat. Vercel (metadados, sem desencriptar): entrada de `production` atualizada às 18:45 de Luanda, `sensitive`, alvo só `production`. Nova publicação a partir do Git, autorizada pelo PO ("Autorizo publicar"): `main` em `e0528fd` (sem mudança de código), `dpl_HMEAGBYAMekBssHtyQj8tJjfiMKR` READY. Testes de ligação em produção às 18:49 e às 18:55, o segundo já com a chave antiga `Venda-flou-ai` desativada: `concluida`, 30+9 tokens, $0,0003 cada, `reservada>iniciada>concluida`, 0 execuções abertas; logs de produção sem erros, só com o `warn` esperado do gasto global |

Renovação da chave de testes (27/12/2026): a `vendaflow-preview-1b6` expira a 27/12/2026. O PO guardou uma chave nova na entrada de `preview` (atualizada às 19:00 de Luanda, `sensitive`, só `preview`; Production inalterada). O Preview só a recebe na próxima publicação a partir do Git; teste real ainda por fazer.

Reversão da chave de produção: a publicação anterior (`dpl_33LT4aGC4PpD9A8Wa2Jt4gmxSjMF`) usa a chave antiga; antes de a promover, é preciso reativar a `Venda-flou-ai` na consola.

Nota: as datas das secções 7 a 11 foram corrigidas de 21/12 para 20/12/2026. A consola da Anthropic mostra que "1 dia" de validade termina a 21/12, por isso hoje é 20/12.

## 13. Resultado da etapa 1B6 (20/12/2026, concluída)

Preparação: dois Previews sobre a base `vendaflow-testes`, sem mexer no `main` (`2e76085`):
- `mvp-1` (`6cebc30`, `dpl_8qPNGanhs8fUeC6R9RThHRCFU3L8`): IA real, com a chave de testes da 1B0;
- `mvp-1-simulado` (`0251d02`, commit vazio, `dpl_Hk51tZn89T7Mat9ZyZFuRPtqDQNG`): `IA_MODO=simulado`, variável de Preview limitada a este ramo. Na criação, a variável foi também para Production por engano; foi apagada antes de qualquer publicação de produção (metadados da Vercel confirmados: só a entrada de Preview no ramo `mvp-1-simulado`).

| Critério | Resultado | Evidência |
|---|---|---|
| 1B6.1 Fluxo completo em modo simulado (gerar → rever → aprovar/corrigir/rejeitar) | **PASS** | Browser, pelo PO, com o utilizador de testes, na oferta "Teste 1B6" do produto "Teste E-a" (infoproduto): aviso "IA simulada"; botão "Gerar textos (≈ $0,09)" com o máximo de $0,41; v1 à espera de decisão, $0,00, Revisor sem problemas; comentário vazio recusado na correção e na rejeição; correção → v2 "(correção)" com total acumulado; rejeição → v2 "Rejeitado" com o comentário e botão "Gerar textos novos"; nova geração → v1 aprovada, sem botões de decisão. SQL só de leitura no `vendaflow-testes`: 3 versões (grupo `2a51ad3b`: v1 `inicial` `corrigir`, v2 `correcao` `rejeitado`; grupo `9012f13e`: v1 `inicial` `aprovado`), cada uma com a decisão `aguarda_aprovacao>…` certa; 6 execuções (copywriter e revisor por versão) `concluida`, modelo `simulado`, $0, 0 tokens, eventos `reservada>iniciada>concluida`; 0 execuções abertas |
| 1B6.1 "Nova tentativa" depois de uma falha | **NÃO VERIFICADO no browser** | Só aparece em `falhou`; no modo simulado a geração é instantânea e não dá para interromper. Coberto pelos testes de `interface.ts` e do painel |
| 1B6.2 Gerações reais com a chave de testes, total ≤ $0,20 | **PASS** | Autorizadas pelo PO ("Autorizo geração real", "Autorizo a correção"). Preview `vendaflow-git-mvp-1-alberto-sapato.vercel.app` sem o aviso "IA simulada". Grupo `d451d756`: v1 `inicial` → Revisor reprovou com 3 motivos (personalização sem apoio nos dados, repetição, afirmação absoluta) → estado `corrigir`, "Custo desta versão: $0,08"; v2 `correcao` resolveu os 3 motivos, "Custo desta versão: $0,09 · total com as anteriores: $0,17", Revisor voltou a reprovar com 3 motivos novos e menores (mistura tu/você; grafia "direção" e "objetivo" em vez da de Angola). Textos em pt de Angola e em Kz; tipo infoproduto respeitado ("não há entrega física") |
| 1B6.3 Painel = SQL; 0 reservas abertas; eventos | **PASS** | SQL: 4 execuções `claude-opus-5-5` `concluida`, cada uma com `reservada>iniciada>concluida`, 0 execuções abertas. Painel "IA": Hoje $0,17 = SQL (0,166668); Este mês $3,17 = SQL (0,0006 + 2,9998 + 0,166668 = 3,167068). Os $3,00 são execuções fictícias `vf-c5-sem-ia` das provas C.5 de 19/12 (sem chamada à Anthropic) |
| 1B6.4 Custo efetivo por geração vs meta $0,10 | **PASS** | v1: copywriter $0,050316 (1 564/2 203 tokens) + revisor $0,029552 (2 853/907) = $0,0799; v2: copywriter $0,054624 + revisor $0,032176 = $0,0868; média $0,083 < $0,10. Reserva por geração $0,41 (nada ficou reservado) |
| 1B6.5 Logs do Preview sem erros novos | **PASS** | `get_runtime_logs` (Preview, erro/fatal/aviso, últimos 50 min, 20/12/2026 ~21:15 UTC): 0 registos |

Observações (não bloqueiam): o texto simulado é fixo e fala de entrega num infoproduto (verificar na IA real que o tipo de produto é respeitado); o histórico só mostra a geração atual (registado no backlog) Na IA real o tipo de produto foi respeitado. Gasto real total na 1B6: $0,17 (limite $0,20).

Observações novas (backlog, não bloqueiam): (1) o Copywriter escreve com a grafia do Acordo de 1990, que Angola não aplica, e o Revisor reprova por isso: pôr a regra de grafia angolana nas instruções do Copywriter, ou as correções esgotam-se; (2) o assistente "Preparar a IA" mostra "Ligação testada: a chave foi recusada", resultado de um teste antigo (HIPÓTESE: da chave apagada na D), apesar de a chave atual funcionar; (3) no `vendaflow-testes`, o gasto do mês inclui $3,00 fictícios das provas C.5 (só em testes).

## 14. Resultado da etapa 1B7 (20–27/12/2026, concluída)

| Critério | Resultado | Evidência |
|---|---|---|
| 1B7.1 Diagnóstico só de leitura (`supabase/verificacao/1B7_diagnostico.sql`) | **PASS** | SQL Editor de produção ("Org PRO / vendaflow"): `PASS=9 FAIL=0` (E-b presente; 1B1 ausente; histórico com 9 versões, a última `20261220120000`; 0 execuções abertas) |
| 1B7.2 Migração 1B1 (autorizada pelo PO: "Autorizo a migração") | **PASS** | Verificação só de leitura `supabase/verificacao/1B7_verificacao_producao.sql` (ensaiada numa cópia do esquema de produção: antes 3/6, depois 9/0). Produção: antes `PASS=3 FAIL=6` (V1–V5, V8); `20261221120000_entregaveis_escrita_servidor.sql` no SQL Editor: "Success. No rows returned"; depois V1–V9 todas PASS (colunas, 5+5 funções, EXECUTE só `service_role`, 4 auxiliares sem EXECUTE, `service_role` sem CRUD, `authenticated` só lê, índice, 0 abertas) |
| 1B7.3 Histórico e Security Advisor | **PASS** | CLI 3.7.0 no PC do PO (palavra-passe por `Read-Host -AsSecureString`, 16 caracteres): `repair --status applied 20261221120000`; `migration list`: 10 versões iguais em Local e Remote. Security Advisor de produção: 0 errors, 0 warnings, 0 suggestions |
| 1B7.4 Push para o `main` (autorizado pelo PO: "Autorizo publicar") | **PASS** | Antes: 536 testes PASS e `tsc` sem erros no `mvp-1`. O `main` avançou por fast-forward (32 commits) para `e0528fd`; `dpl_33LT4aGC4PpD9A8Wa2Jt4gmxSjMF` READY; o site devolve 307 para `/login`. Reversão: promover `dpl_65nZ3dxQ1qsPVFDXj4UtUpmjVeZU` |
| 1B7.5 Uma geração real em produção (autorizada pelo PO a 27/12/2026: "Autorizo a geração") | **PASS** | A conta de produção não tinha produtos; o PO criou um produto e a oferta "Teste AP4". Sem o aviso "IA simulada". Versão 1 "Precisa de correção": o Revisor reprovou (pagamento na entrega não declarado na oferta). SQL: copywriter `concluida` $0,048264 (1 596/2 094 tokens); revisor `concluida` $0,041840 (2 735/1 545); total $0,0901 = "Custo desta versão: $0,09"; eventos `reservada>iniciada>concluida` nas 2; 0 execuções abertas; modelo `claude-opus-5-5` |
| 1B7.6 Logs de produção | **PASS** | Última hora: 0 registos error/fatal/warning. Relidos sem filtro de nível na 1B8 (o filtro não devolve os `warn`): 0 registos de qualquer nível na publicação `dpl_33LT4aGC4PpD9A8Wa2Jt4gmxSjMF` |

Observações (não bloqueiam): (1) o produto está como "Infoproduto", mas as provas falam de entrega física (dados introduzidos pelo PO); (2) os textos misturam "você" e "tu" e usam a grafia do Brasil, o que confirma a necessidade da regra da grafia de Angola antes da 1B8.

Correção depois de ler a base e o código (27/12/2026, só leitura): (a) a oferta "Teste AP4" tem `pagamento_na_entrega = true`. A reprovação da 1B7.5 foi um **falso positivo**: os 9 motivos do Revisor são sobre o pagamento na entrega, mas `instrucoesRevisor` (`src/lib/ia/copy/instrucoes.ts`) não lhe envia esse campo, que o Copywriter recebe. Pode repetir-se em qualquer oferta com pagamento na entrega; correção no backlog, antes da 1B8. (b) O produto está agora como `fisico` na base. (c) No texto gravado da versão 1 há "você" e a grafia do Acordo de 1990 ("direto"), mas não se encontrou "tu"; a mistura "você"/"tu" foi vista na 1B6.2.


## 15. Etapa 1B7.7 — grafia de Angola e pagamento na entrega no Revisor (27/12/2026, concluída e publicada)

Critérios aprovados pelo PO a 27/12/2026 ("Aprovo os critérios"). Grafia anterior ao Acordo de 1990 e tratamento por "você".

| # | Critério | Resultado |
|---|---|---|
| 1B7.7-1 | Regra de grafia e tratamento só em `contexto.ts` (`regrasLingua`), usada pelo Copywriter e pelo Revisor | **PASS** (teste + `grep`) |
| 1B7.7-2 | O Revisor recebe `pagamentoNaEntrega`, ativo ou inativo | **PASS** (2 testes) |
| 1B7.7-3 | Com o pagamento na entrega inativo, prometê-lo continua a ser motivo de reprovação | **PASS** (teste das instruções) |
| 1B7.7-4 | Reserva por geração ≤ $0,50 | **PASS** (`reserva.test.ts`) |
| 1B7.7-5 | 536 testes anteriores + novos; `check` e `build` sem erros | **PASS** (541 testes) |
| 1B7.7-6 | 2 gerações reais no Preview, total ≤ $0,25: 0 reprovações por pagamento na entrega ativo, 0 "tu", 0 palavras com a grafia de 1990 | **PASS**. Autorizado pelo PO ("Autorizo push e teste"). Preview do `85ec1c5` (`dpl_BcmREdPzPcerWbfRxjUj7edghKqB`), produto "Luz solar com sensor", 2 ofertas com pagamento na entrega ativo. "Teste 1B7.7": Revisor aprovou, 0 motivos, $0,079780. "Teste 1B7.7-B", com os dados escritos na grafia de 1990 ("ativa", "direta", "ativação"): os textos saíram com "activa", "directa", "activação"; Revisor aprovou, 0 motivos, $0,076984. Total $0,156764. 0 "tu" nas duas |
| 1B7.7-7 | Painel = SQL, 0 execuções abertas, 0 erros nos logs | **PASS**. SQL: 4 execuções `concluida`, 0 outras, 0 abertas, `reservada>iniciada>concluida`; hoje $0,156764 = painel $0,16; mês $3,323832 = painel $3,32 (inclui os $3,00 fictícios da C.5). Logs do Preview: 0 erros, só o `warn` esperado do gasto global |

Incluído também: o Copywriter só promete pagamento na entrega se a oferta o tiver. As citações de clientes e os nomes vindos dos dados não são alterados.

Limites da prova: 2 gerações não medem a taxa de erro; o caso do pagamento na entrega inativo só está provado nas instruções, não numa resposta real da IA. A chave de testes nova ficou provada por estas gerações.

Nota sobre os logs: o filtro `warning` do MCP da Vercel não devolve os registos `warn`. Para confirmar "só o `warn` esperado", ler os logs sem filtro de nível.

Publicação em produção (27/12/2026, autorizada pelo PO: "Autorizo publicar"): `main` de `e0528fd` para `fe45bff` por fast-forward (5 commits, sem migrações); `dpl_DsJwUCgtE444woK6F17juEZgMbaq` READY em `vendaflow-ten.vercel.app`; `/login` e `/api/health` 200; `/api/ia/estado` sem sessão 401; 0 registos nos logs logo após a publicação. Reversão: promover `dpl_HMEAGBYAMekBssHtyQj8tJjfiMKR`, que já usa a chave `vendaflow-production`. Ainda não houve uma geração real em produção com este código.

## 16. Relatório final da MVP-1B (etapa 1B8, 27/12/2026)

Critérios aprovados pelo PO a 27/12/2026 ("Aprovo a 1B8"). Só documentação.

### 16.1 Resultado por etapa

| Etapa | Resultado | Secção |
|---|---|---|
| 1B0 Pré-requisitos | **PASS** (3/3) | 12 |
| 1B1 Migração de escrita | **PASS** (6/6) | 7 |
| 1B2 Lógica pura | **PASS** (6/6) | 8 |
| 1B3 Rotas do servidor | **PASS** (8/8) | 9 |
| 1B4 Interface | **PASS** por lógica, renderização e harness; Playwright com sessão por correr | 10 |
| 1B5 Qualidade | **PASS** (3/3) | 11 |
| 1B6 Preview | **PASS** (5/5); "Nova tentativa" não verificada no browser | 13 |
| 1B7 Produção | **PASS** (6/6) | 14 |
| 1B7.7 Grafia de Angola e pagamento na entrega | **PASS** (7/7), publicada | 15 |

Testes automáticos: 319 antes da MVP-1B, **541** no fim.

### 16.2 Custos medidos

Valores calculados pela app a partir dos tokens reportados pela IA; o valor cobrado só se confirma na consola da Anthropic.

| Geração real | Ambiente | Copywriter + Revisor | Decisão do Revisor |
|---|---|---|---|
| 1B6, v1 | Preview | $0,079868 | Reprovou (3 motivos) |
| 1B6, v2 (correção) | Preview | $0,086800 | Reprovou (3 motivos novos) |
| 1B7.5 "Teste AP4" | Produção | $0,090104 | Reprovou (falso positivo, corrigido na 1B7.7) |
| 1B7.7 "Teste 1B7.7" | Preview | $0,079780 | Aprovou |
| 1B7.7 "Teste 1B7.7-B" | Preview | $0,076984 | Aprovou |
| **Total / média** | 5 gerações | **$0,413536 / $0,0827** | |

- Meta de $0,10 por geração (contrato 6.2, primeiras 5 gerações): **cumprida nas 5**; a mais cara custou $0,0901. Não é preciso baixar o `effort`.
- Previsto no contrato: $0,08. Reserva por geração: $0,41 (limite $0,50).
- Total de produção (SQL, 27/12/2026): $0,092504 = 1 geração ($0,090104) + 8 testes de ligação ($0,0024); 0 execuções abertas.
- Uma oferta que use as 3 correções custa cerca de $0,33 (4 × $0,0827, estimativa).

### 16.3 O que ficou por verificar

| Ponto | Estado | Como fechar |
|---|---|---|
| Geração real em produção com o código da 1B7.7 | NÃO VERIFICADO (só no Preview) | Na próxima geração real do PO (~$0,09) |
| Decisões (aprovar, corrigir, rejeitar) em produção | NÃO VERIFICADO: 0 decisões na base de produção. Provadas no Preview: as três com IA simulada, a correção também com IA real | Na próxima geração real do PO |
| Pagamento na entrega inativo, com IA real | NÃO VERIFICADO; provado nas instruções | Oferta sem pagamento na entrega |
| `e2e/textos-ia.spec.ts` (Playwright com sessão) | NÃO VERIFICADO; o fluxo foi feito à mão pelo PO na 1B6.1 | Preview com `IA_MODO=simulado` e utilizador de teste |
| "Nova tentativa" depois de uma falha, no browser | NÃO VERIFICADO; coberto por testes unitários | Na primeira falha real, ou com uma falha simulada |
| Taxa de aprovação do Revisor e qualidade comercial dos textos | SEM DADOS: 5 gerações não chegam, e nenhum texto foi usado num anúncio | Uso real e MVP-2 |

### 16.4 Pendências fechadas

- 11.6 (coerência produto/oferta): `criar_versao_entregavel` lê o produto a partir da oferta e do dono; o servidor não o recebe de fora. Produção: 0 entregáveis incoerentes.
- 11.7 (limite próprio do VendaFlow na Anthropic): workspace `vendaflow` com US$ 30/mês (1B0.3).
- 11.10 e contrato 0.1 (avisos e bloqueios): texto do `CLAUDE.md` corrigido; a regra não mudou.

### 16.5 Riscos em aberto

1. O saldo pré-pago da Anthropic é partilhado com outra chave (`claude-mem`, US$ 175,35 gastos; saldo US$ 93,63 a 27/12/2026). Se acabar, a IA do VendaFlow para, mesmo dentro do limite do workspace.
2. A data em que expira a chave de testes do Preview não está registada. Quando expirar, só a IA do Preview deixa de funcionar.
3. A regra da grafia depende das instruções à IA; não há verificação automática das palavras.

### 16.6 Bloco seguinte (recomendação, por decidir pelo PO)

O MVP-1 do PRD-V2 (13.2) inclui a **geração de ofertas** com IA, que ainda não existe. Pela D-1B-1 (a), entra na **MVP-1C**, logo a seguir. Recomendação: manter esta ordem e só depois passar à MVP-2. Em paralelo, o PO usa os textos num produto real, porque a MVP-2 precisa de campanhas e pedidos verdadeiros.

### 16.7 Critérios da 1B8

| # | Critério | Resultado |
|---|---|---|
| 1 | Resultado de cada etapa e o que ficou por verificar | **PASS** (16.1, 16.3) |
| 2 | Custos medidos por geração e por ambiente, face à meta de $0,10 | **PASS** (16.2) |
| 3 | Contrato MVP-1A e `CLAUDE.md` atualizados, com a correção 0.1 sem mudar a regra | **PASS** |
| 4 | Backlog revisto: cada sugestão com bloco e estado | **PASS** |
| 5 | Publicação da 1B7.7 registada, com a reversão | **PASS** (15) |
| 6 | Só ficheiros de documentação alterados | **PASS** |
