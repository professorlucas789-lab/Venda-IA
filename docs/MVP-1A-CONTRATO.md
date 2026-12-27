# MVP-1A — Contrato dos entregáveis de copywriting

VendaFlow AI · Etapa MVP-1A · 13/12/2026 · Estado: **APROVADO** pelo Product Owner a 18/12/2026 (decisões D-1A-1 a D-1A-12, tal como redigidas) · **Implementado** na MVP-1B (27/12/2026; resultado e custos em [`MVP-1B-PLANO.md`](MVP-1B-PLANO.md), secção 16)

> Este documento define **o contrato técnico** dos entregáveis de copywriting e da sua aprovação. **Não implementa nada.** A implementação é o MVP-1B e só começa com aprovação expressa.
> Hierarquia: [`PRD-V2.md`](PRD-V2.md) (oficial) → este contrato → código. As regras de negócio da secção 5 do [`PRD-MVP.md`](PRD-MVP.md) mantêm-se sem alterações.

---

## 0. Baseline confirmado

| Item | Esperado | Verificado (13/12/2026) |
|---|---|---|
| Commit de referência | `cc2f2ec` | `HEAD` local = `cc2f2ec` = `main` no GitHub |
| MVP-0 | Concluído | `CLAUDE.md`: "✅ Concluído (12/12/2026)", com a verificação em produção registada |
| Testes unitários | 192 | `vitest run`: **192 aprovados** (11 ficheiros), executado nesta etapa |
| Testes de browser | 12 | `playwright --list`: **12 testes em 3 ficheiros**. Não foram reexecutados nesta etapa (exigiriam utilizadores de teste na base); último resultado documentado: 12/12 no PC e em produção a 12/12/2026 |
| Alterações pendentes | 0 | `git status`: limpo antes e depois dos testes |
| PRD-V2 | Aprovado | Cabeçalho "Estado: **APROVADO** (12/12/2026)"; decisões na secção 14 |
| Etapa 00C | Aprovada | Commit `764c9ae` ("Etapa 00C: PRD-V2 aprovado…"), integrado no `main` em `53391d6`; roadmap do `CLAUDE.md`: "00A–00C ✅" |

**Infraestrutura do MVP-0 reutilizada** (não muda nesta etapa):
- tabelas `execucoes`, `entregaveis`, `preferencias` e `marcas`, com RLS;
- funções puras em `src/lib/ia/`: `custos.ts`, `limites.ts`, `erros.ts`;
- cliente da Anthropic só no servidor (`cliente.ts`), com recursos no servidor (`fallbacks: "default"`);
- proxy com 401 nas rotas `/api/*` sem sessão;
- reserva de custo gravada antes da verificação dos limites (falha fechada).

### 0.1 Divergência encontrada (não bloqueia, exige confirmação)

O resumo do `CLAUDE.md` ("Bloqueios automáticos para margem ≤ 0, CPA máximo < 1.000 Kz e suplementos com risco de políticas = 1") e a proposta de critérios do MVP-1 ("bloqueio com CPA máximo < 1.000 Kz") **não coincidem com a regra em vigor**:

- PRD-MVP 5.4 e código (`analise.ts`, `oferta.ts`): **só a margem ≤ 0 é bloqueio**;
- CPA máximo < 1.000 Kz e suplemento com risco de políticas = 1 são **avisos**.

Este contrato **preserva a regra em vigor** (secção 5). Transformar os avisos em bloqueios da IA seria uma alteração de regra de negócio e precisa de decisão expressa (D-1A-3). O `CLAUDE.md` não foi alterado nesta etapa: a correção do texto fica para o MVP-1B.

> **Resolvida (1B8, 27/12/2026):** o texto do `CLAUDE.md` foi corrigido. A regra não mudou: só a margem ≤ 0 bloqueia.

---

## 1. Princípios do contrato

1. **Um entregável é uma versão.** Cada geração ou correção cria uma linha nova. Nada é sobrescrito.
2. **A IA escreve; o Revisor filtra; o utilizador decide.** Um texto reprovado pelo Revisor **não pode** ser aprovado.
3. **Custo zero antes da verificação financeira.** A IA só é chamada se a oferta não tiver margem ≤ 0 e se os limites de gasto o permitirem.
4. **Uma única fonte para custos:** tokens e custo vivem em `execucoes`; o entregável mostra a soma das suas execuções.
5. **Mercado, idioma e moeda são dados, não código.** Angola, `pt-AO` e `AOA` são o padrão do MVP, guardados em cada entregável e passados como parâmetros.
6. **Simplicidade (princípio 7):** um botão para gerar, um resumo, três decisões (Aprovar · Corrigir · Rejeitar).

---

## 2. Contrato do entregável de copywriting

### 2.1 Tipo de domínio (TypeScript, referência para o MVP-1B)

```ts
/** Contexto de mercado: padrão do MVP = { mercado: "AO", idioma: "pt-AO", moeda: "AOA" }. */
type ContextoMercado = {
  mercado: string; // ISO 3166-1 alfa-2, ex.: "AO"
  idioma: string;  // etiqueta BCP 47, ex.: "pt-AO"
  moeda: string;   // ISO 4217, ex.: "AOA"
};

type EstadoEntregavel =
  | "rascunho"           // a gerar ou gerado, ainda não revisto
  | "em_revisao"         // o Revisor está a avaliar
  | "corrigir"           // correção necessária (Revisor reprovou ou o utilizador pediu)
  | "aguarda_aprovacao"  // Revisor aprovou; falta a decisão humana
  | "aprovado"
  | "rejeitado"
  | "falhou";            // erro técnico (IA, validação, limite); nunca em silêncio

type MotivoVersao = "inicial" | "correcao" | "nova_tentativa";

type ConteudoCopy = {
  versaoEsquema: 1;
  headlines: string[];                                // 3 a 5; cada uma 1–120 caracteres
  anuncioCurto: string;                               // 1–300
  anuncioLongo: string;                               // 1–2200
  mensagemWhatsapp: string;                           // 1–500 (mensagem inicial do cliente, usada no link wa.me)
  objecoes: { objecao: string; resposta: string }[];  // 3 a 8; objeção 1–200, resposta 1–600
};

type ParecerRevisor = {
  versaoEsquema: 1;
  resultado: "aprovado" | "reprovado";
  regras: {                                           // camada 1, grátis, determinística
    termosRisco: { campo: string; encontrado: string; motivo: string }[]; // politicas-meta.ts
    palavrasProibidasMarca: { campo: string; palavra: string }[];
    precosDivergentes: { campo: string; encontrado: string; esperado: string }[];
  };
  ia: {                                               // camada 2, Opus 5.5 com effort "low"
    resultado: "aprovado" | "reprovado";
    motivos: { campo: string; trecho: string; motivo: string; sugestao?: string }[];
  } | null;                                           // null só se a camada 1 já reprovou (poupa custo)
  revistoEm: string;                                  // ISO 8601
};

type EntregavelCopy = {
  id: string;                    // uuid da versão
  grupoId: string;               // igual em todas as versões do mesmo trabalho
  userId: string;                // proprietário (auth.uid())
  produtoId: string;
  ofertaId: string;
  contexto: ContextoMercado;
  versao: number;                // 1, 2, 3…
  motivoVersao: MotivoVersao;
  conteudo: ConteudoCopy | null; // null enquanto "rascunho" a gerar e em "falhou" antes do conteúdo
  parecerRevisor: ParecerRevisor | null;
  comentario: string | null;     // pedido de correção ou motivo de rejeição (humano)
  validacao: { preferencia: boolean; tecnica: boolean; comercial: boolean };
  // Derivados das execuções ligadas a esta versão (fonte única: tabela execucoes)
  modelos: string[];             // ex.: ["claude-opus-5-5"]; o modelo que respondeu, incluindo recursos
  tokens: { entrada: number; saida: number };
  custoUsd: { estimado: number; autorizado: number; efetivo: number };
  estado: EstadoEntregavel;
  criadoEm: string;
  atualizadoEm: string;
};
```

### 2.2 Mapeamento para a base de dados

A tabela `entregaveis` do MVP-0 cobre a maior parte. O MVP-1B precisa de uma **migração só aditiva** (nenhuma coluna existente muda de significado; `produtos` e `ofertas` não são tocadas):

| Campo do contrato | Hoje (MVP-0) | Alteração aditiva no MVP-1B |
|---|---|---|
| `id`, `userId`, `produtoId`, `ofertaId`, `versao`, `comentario`, `criadoEm`, `atualizadoEm` | ✅ existem | — |
| `conteudo` | `jsonb not null`, objeto | Mantém-se. Versão a gerar ou falhada usa `{}`, e o tipo devolve `null` |
| `validacao.*` | `validado_preferencia`, `validado_tecnica`, `validado_comercial` | — |
| `tipo` | `'textos'` já previsto | O entregável de copy usa `tipo = 'textos'` |
| `estado` | 6 estados | **Acrescentar `'falhou'`** ao check |
| `grupoId` | não existe | `grupo_id uuid not null`; na 1.ª versão = `id` (trigger) |
| `motivoVersao` | não existe | `motivo_versao text check in ('inicial','correcao','nova_tentativa')` |
| `contexto` | não existe | `mercado text default 'AO'` (`^[A-Z]{2}$`), `idioma text default 'pt-AO'`, `moeda text default 'AOA'` (`^[A-Z]{3}$`) |
| `parecerRevisor` | não existe | `parecer_revisor jsonb null` |
| Idempotência | não existe | `chave_idempotencia uuid`, único por `(user_id, chave_idempotencia)` |
| `modelos`, `tokens`, `custoUsd` | em `execucoes` | `execucoes.entregavel_id uuid references entregaveis on delete set null` + índice; a soma é feita na leitura |
| Contexto usado (rastreabilidade) | não existe | `contexto_geracao jsonb`: instantâneo dos dados da oferta usados (preço, quantidade, promessa), da marca e dos ids das preferências aplicadas |

**Restrições na base (defesa em profundidade, além da validação no servidor):**
- `unique (grupo_id, versao)`;
- uma geração em curso por oferta: índice único parcial em `(oferta_id) where estado in ('rascunho','em_revisao')`;
- **aprovação inválida impossível:** `check (estado <> 'aprovado' or (parecer_revisor->>'resultado' = 'aprovado' and validado_tecnica))`;
- rejeição exige motivo: `check (estado <> 'rejeitado' or comentario is not null)`;
- trigger `entregaveis_transicao` (secção 3.3): rejeita transições fora da tabela; torna `conteudo`, `versao`, `grupo_id`, `produto_id`, `oferta_id` e os campos de contexto **imutáveis** depois de o conteúdo ser gravado;
- `validado_comercial` só pode passar a `true` no MVP-2 (resultados reais). Até lá, o trigger recusa-o.

---

## 3. Estados e transições

### 3.1 Diagrama

```
pedido (clique) ─► rascunho ──conteúdo válido──► em_revisao ──Revisor aprova──► aguarda_aprovacao
                     │                              │                               │
                     │ erro IA / resposta inválida  │ Revisor reprova               ├─ Aprovar ─────► aprovado (final)
                     │ / limite de gasto            ▼                               ├─ Corrigir ───► corrigir
                     └──────────────────────► falhou            corrigir ◄──────────┘   (comentário)
                                                                   │                └─ Rejeitar ───► rejeitado (final)
                                                                   ├─ Reprocessar (≤ 3 correções) ─► NOVA versão em rascunho
                                                                   └─ Rejeitar ──────────────────────► rejeitado (final)
falhou ─► Tentar de novo ─► NOVA versão (motivo "nova_tentativa"; não conta como correção)
```

### 3.2 Tabela de transições permitidas

| De | Para | Quem | Condição |
|---|---|---|---|
| — | `rascunho` | Servidor (clique do utilizador) | Verificação financeira OK; sem outra geração em curso na oferta; chave de idempotência nova |
| `rascunho` | `em_revisao` | Servidor | `conteudo` válido segundo o esquema (secção 2.1) |
| `rascunho` | `falhou` | Servidor | Erro da IA, resposta incompleta ou inválida, recusa da IA, limite de gasto atingido ou interrupção |
| `em_revisao` | `aguarda_aprovacao` | Servidor (Revisor) | `parecer_revisor.resultado = 'aprovado'`; grava `validado_tecnica = true` |
| `em_revisao` | `corrigir` | Servidor (Revisor) | `parecer_revisor.resultado = 'reprovado'` |
| `em_revisao` | `falhou` | Servidor | Erro técnico na revisão por IA (as regras da camada 1 nunca falham) |
| `aguarda_aprovacao` | `aprovado` | **Utilizador** | Parecer aprovado (garantido pelo check); grava `validado_preferencia = true` |
| `aguarda_aprovacao` | `corrigir` | Utilizador | Comentário obrigatório (1–1000 caracteres) |
| `aguarda_aprovacao` | `rejeitado` | Utilizador | Motivo obrigatório |
| `corrigir` | `rejeitado` | Utilizador | Motivo obrigatório |
| `corrigir` | *(nova versão)* | Utilizador | Correções do grupo < 3. A versão atual **fica em `corrigir`** (histórico); a nova nasce em `rascunho` com `motivo_versao = 'correcao'` |
| `falhou` | *(nova versão)* | Utilizador | Tentativas técnicas do grupo < 2; `motivo_versao = 'nova_tentativa'` |

Estados finais: `aprovado`, `rejeitado`. Tudo o que não está na tabela é recusado pelo servidor **e** pelo trigger.

### 3.3 Regras decorrentes

- **Aprovação inválida impedida em três camadas:**
  - a interface não mostra o botão Aprovar em `corrigir`;
  - o servidor recusa com o código `revisor_reprovou`;
  - a base recusa pelo check (2.2).
- **Versões anteriores preservadas:** nenhuma versão é apagada nem editada depois de ter conteúdo. Só se apagam em cascata, se o utilizador apagar a oferta ou o produto (comportamento do 5A).
- **Limite de correções:** no máximo **3 versões com `motivo_versao = 'correcao'`** por grupo, além da geração inicial. Com o limite atingido, as únicas ações são Aprovar (se o Revisor aprovou) ou Rejeitar. A interface explica: "Já usou as 3 correções. Aprove ou rejeite esta versão."
- **Falhas técnicas não gastam correções:** no máximo 2 versões `nova_tentativa` por grupo. Teto absoluto: 1 + 3 + 2 = **6 versões por grupo**.
- **Uma versão "viva" por grupo:** só a versão mais recente aceita decisões; as anteriores ficam só para leitura.
- **Interromper:** o utilizador pode cancelar uma geração em curso. A versão passa a `falhou` com o motivo "interrompido pelo utilizador". O custo já consumido fica registado.

---

## 4. Integração com o VendaFlow Brain

| Elemento | Leitura (antes de gerar) | Escrita (depois) |
|---|---|---|
| **Preferências autorizadas** (`preferencias`, `ativa = true`, âmbito `geral` ou `copy`/`conversa`) | Entram no pedido à IA como regras de estilo; os ids ficam em `contexto_geracao` | Só com **"Lembrar para as próximas vezes"** marcado ao corrigir ou rejeitar. Cria uma linha com `origem = 'correcao'`, `ambito = 'copy'`, `validado_preferencia = true`. Sem a opção marcada, o comentário fica só no entregável |
| **Marca** (`marcas`) | Tom de voz, público e palavras proibidas entram no pedido. As palavras proibidas são verificadas pelo Revisor (camada 1) | — (a gestão de marcas não faz parte do MVP-1; usa-se a marca mais recente do utilizador, se existir) |
| **Validação técnica** | — | `validado_tecnica = true` só quando o parecer do Revisor é "aprovado" |
| **Aprovação humana** | — | `validado_preferencia = true` só no estado `aprovado` |
| **Validação comercial (futura)** | No MVP-3 (Arquiteto), os textos com validação comercial têm mais peso | Só no **MVP-2**, a partir de resultados reais (por exemplo, CPA real abaixo do máximo com 30 ou mais pedidos entregues). **Nunca por clique** |

Regras:
- os três tipos de validação nunca se confundem (PRD-V2 6.3), e cada entregável mostra quais tem;
- nenhuma preferência é criada automaticamente a partir de comentários, rejeições ou pareceres do Revisor;
- segredos nunca entram no Brain;
- o pedido à IA leva só os dados do próprio utilizador, lidos com a sessão dele e sob RLS.

---

## 5. Internacionalização

- `ContextoMercado` é guardado **em cada entregável** (colunas `mercado`, `idioma`, `moeda`). Os agentes recebem-no como **parâmetro**.
- Um único módulo de configuração define o padrão `CONTEXTO_PADRAO = { mercado: "AO", idioma: "pt-AO", moeda: "AOA" }`. Nenhum agente escreve "Angola", "Kz" ou "português" no código da lógica.
- As instruções à IA são modelos que recebem o idioma e a moeda, e os valores são formatados com `Intl.NumberFormat(idioma, { style: "currency", currency: moeda })`.
- O Revisor verifica os preços na moeda do contexto: um valor monetário no texto que não corresponda ao preço da oferta (total ou por unidade) reprova o texto.
- **Limitações conhecidas** (registadas para a P6, multi-país):
  - `whatsapp.ts` só valida números angolanos;
  - `politicas-meta.ts` só tem regras em português;
  - o produto não tem campo de moeda.

  No MVP, outro contexto é recusado com a mensagem "Por agora só Angola (pt-AO, Kz)."

---

## 6. Controlos financeiros

### 6.1 Verificação financeira antes da IA (custo zero)

Feita no servidor, com as **mesmas funções puras** já testadas (`calcularEconomiaOferta`, `analisarProduto`), sem as alterar.

| Condição (regra em vigor) | Efeito no MVP-1 |
|---|---|
| Margem da oferta ≤ 0 | **Bloqueio.** A IA não é chamada, não se cria entregável nem execução, e o custo é $0. Mensagem: "Esta oferta dá prejuízo em cada venda. Ajuste o preço ou os custos antes de gerar textos." |
| CPA máximo da oferta < 1.000 Kz | **Aviso** no resumo antes de gerar; o utilizador decide |
| Suplemento com risco de políticas = 1 | **Aviso** no resumo antes de gerar; o Revisor fica mais rigoroso (regras de suplemento) |

Se o utilizador quiser que os dois avisos passem a bloqueios, é preciso alterar a regra de negócio (decisão D-1A-3).

### 6.2 Limites de gasto (do MVP-0, sem alterações)

| Limite | Âmbito | Onde é verificado |
|---|---|---|
| **$0,50 por execução** | Cada chamada à IA (uma linha em `execucoes`). Além disso, **a reserva total de uma geração** (Copywriter + Revisor) não pode passar de $0,50 | `avaliarLimites` + verificação da soma das reservas antes da 1.ª chamada |
| **$5 por dia** | Gasto efetivo + reservas abertas de todas as execuções do utilizador desde as 00:00 de Luanda | `avaliarLimites` |
| **$30 por mês** | Idem, desde o dia 1, 00:00 de Luanda | `avaliarLimites` |
| Meta de **$0,10 por geração** | Custo **efetivo** da geração completa. É um **objetivo medido**, não um bloqueio | Relatório do MVP-1B. Acima da meta nas primeiras 5 gerações, baixa-se o `effort` e o tamanho das respostas |

### 6.3 Três valores de custo (sempre distintos)

| Valor | Quando | Como se calcula | Onde aparece |
|---|---|---|---|
| **Estimado** | Antes do clique | Tokens previstos (entrada medida pelo tamanho do pedido; saída típica) × preço do Opus 5.5. Previsão atual: Copywriter ~$0,06 + Revisor ~$0,02 ≈ **$0,08** | No botão: "Gerar textos (≈ $0,08)" |
| **Autorizado** (reserva) | Antes da chamada, gravado em `custo_previsto_usd` | `max_tokens` × **preço conservador** ($10 / $50 por milhão), que cobre um modelo de recurso. Proposta: Copywriter `max_tokens` 5000 (~$0,28) + Revisor 2000 (~$0,14) ≈ **$0,42** ≤ $0,50 | No resumo: "Máximo autorizado: $0,42" |
| **Efetivo** | Depois da resposta, em `custo_estimado_usd` | `custoDaResposta` (soma cada tentativa ao preço do modelo que respondeu) | No resultado e no histórico |

### 6.4 Pedidos simultâneos e cliques duplicados

1. **Reserva antes da avaliação** (padrão do MVP-0). As execuções são gravadas como `pendente`, com a reserva, antes de se contarem os limites. Dois pedidos ao mesmo tempo veem a reserva um do outro; o pior caso é bloquear os dois (falha fechada), nunca gastar a mais.
2. **Reforço proposto para o MVP-1B:** uma função SQL `reservar_execucao` que conta os gastos e insere a reserva na mesma transação, com `pg_advisory_xact_lock` por utilizador. Assim, a verificação passa a ser atómica.
3. **Idempotência:** o navegador gera uma `chave_idempotencia` (UUID) por clique e reenvia a mesma em repetições. O índice único `(user_id, chave_idempotencia)` faz com que a 2.ª tentativa devolva a geração já existente, sem nova chamada à IA.
4. **Uma geração em curso por oferta:** o índice único parcial (2.2) recusa uma segunda geração na mesma oferta enquanto a primeira está em `rascunho` ou `em_revisao`. Resposta 409: "Já há textos a ser gerados para esta oferta."
5. **Interface:** o botão fica desativado durante o pedido. A página mostra "A escrever… cerca de 30 s".
6. **Reservas presas:** uma reserva com mais de 10 minutos expira (MVP-0), acima do tempo máximo da função (proposta: `maxDuration = 120` s).

---

## 7. Fluxo técnico de uma geração (referência para o MVP-1B)

1. `POST /api/ia/copy` com `{ ofertaId, chaveIdempotencia, grupoId?, comentario?, lembrar? }`. Exige sessão; sem sessão, o proxy responde 401.
2. Ler o produto e a oferta (RLS) e fazer a verificação financeira (6.1). Bloqueio → 422, custo $0.
3. Inserir a versão (`rascunho`, conteúdo `{}`, chave de idempotência). Chave repetida → devolver a existente.
4. Reservar o Copywriter e o Revisor (6.3) e avaliar os limites. Acima do limite → execuções `bloqueada_por_limite`, versão `falhou`, mensagem do MVP-0.
5. **Copywriter de Oferta + Copywriter de Conversa:** uma chamada ao Opus 5.5, com:
   - `output_config.format = { type: "json_schema", schema }` (esquema da secção 2.1);
   - `effort: "medium"`;
   - `fallbacks: "default"`.

   A resposta é validada por uma função pura no servidor (o formato da API não substitui a validação). Se não for válida → `falhou` com o motivo.
6. **Revisor:**
   - camada 1 (regras: `politicas-meta.ts`, palavras proibidas da marca, preços);
   - se passar, camada 2 (IA, `effort: "low"`, também com saída estruturada).

   Resultado → `aguarda_aprovacao` ou `corrigir`.
7. Decisões do utilizador: `POST /api/entregaveis/{id}/decisao` com `{ acao: "aprovar" | "corrigir" | "rejeitar", comentario?, lembrar?, chaveIdempotencia }`. Ao corrigir, gera-se de imediato a nova versão (um só clique), dentro do limite de 3 correções.
8. Os textos gratuitos por modelos (`copy.ts`, 5A) continuam disponíveis e sem alterações. Os textos aprovados aparecem na ficha da oferta com o botão Copiar e o link `wa.me`. **Nada é publicado.**

---

## 8. Plano de testes (MVP-1B)

| # | Cenário | Camada | Verificação esperada |
|---|---|---|---|
| T1 | Resposta estruturada válida | Unitário (validador puro) | 3–5 headlines, anúncios, WhatsApp e 3–8 objeções aceites; versão passa a `em_revisao` |
| T2 | Resposta incompleta ou inválida | Unitário + integração (IA simulada) | Faltam objeções, há campos vazios, texto demasiado longo, JSON inválido, `stop_reason` `max_tokens` ou `refusal` → `falhou` com motivo em português; custo efetivo registado |
| T3 | Bloqueio financeiro | Unitário + integração | Margem ≤ 0 → 422, 0 execuções, 0 entregáveis, $0. Avisos de CPA < 1.000 Kz e de suplemento não bloqueiam |
| T4 | Reprovação pelo Revisor | Unitário + base | Termo de risco, palavra proibida da marca ou preço divergente → `corrigir`; tentativa de aprovar é recusada pelo servidor (`revisor_reprovou`) **e** pela base (check) |
| T5 | Aprovação e rejeição | Integração + browser | Aprovar grava `validado_preferencia`; rejeitar sem motivo é recusado; os estados finais não aceitam novas transições |
| T6 | Versionamento | Base + integração | Corrigir cria a versão n+1 no mesmo `grupo_id`; a anterior fica intacta (conteúdo imutável, verificado pelo trigger) |
| T7 | Limite de correções | Unitário + integração | 4.ª correção recusada; falhas técnicas não contam; teto de 6 versões |
| T8 | Isolamento entre utilizadores | Base (SQL em transação desfeita, como no MVP-0) + browser | O outro utilizador vê 0 entregáveis, não decide sobre eles nem se liga a ofertas alheias; o anónimo não tem acesso |
| T9 | Pedidos simultâneos | Integração | Duas chamadas com a mesma chave → 1 geração; duas chaves na mesma oferta → a 2.ª dá 409; reservas no limite diário → pelo menos uma bloqueada, nunca gasto acima de $5 |
| T10 | Preservação dos textos gratuitos | Unitário + browser | Os testes de `copy.ts` mantêm-se iguais e passam; a ficha da oferta continua a mostrar os textos por modelos; os 192 unitários e os 12 de browser passam |
| T11 | Lembrar | Integração | Sem a opção, 0 preferências novas; com a opção, 1 preferência com `origem = 'correcao'` |
| T12 | Contexto de mercado | Unitário | Formatação e instruções seguem o `ContextoMercado` recebido; um contexto diferente de AO / pt-AO / AOA é recusado com a mensagem da secção 5 |
| T13 | Simplicidade a 375 px | Browser | Um botão para gerar, resumo com custo, três decisões, sem scroll horizontal, erros com ação |

**IA simulada para os testes:**
- um modo `IA_MODO=simulado`, só no servidor, devolve respostas fixas (válidas, inválidas, recusa ou erro 529) sem rede e sem custo;
- o código **recusa** este modo quando `VERCEL_ENV === "production"`;
- os testes automáticos nunca chamam a IA real.

**Teste real:** 1 a 2 gerações (≤ $0,20 no total), só depois de aprovado e no ambiente decidido na secção 9.

---

## 9. Bloqueio do Preview

### 9.1 Diagnóstico (verificado na Vercel, só leitura)

> **Atualização (27/12/2026):** o Preview já tem uma chave Anthropic de testes (workspace `vendaflow-testes`, US$ 5/mês) e Production tem a sua (workspace `vendaflow`, US$ 30/mês). O bloqueio está fechado; o texto abaixo é o estado de 18/12/2026.

**Estado atual (reconfirmado na H.11-R, 18/12/2026, metadados da Vercel, sem valores):**

| Variável | Production | Preview | Development |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | ✅ (Sensitive) | ❌ | ❌ |
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ produção (`dfoxwpntwqrhnlppjzjp`) | ✅ **testes** (`xgslodqvuzpithhmpnwg`) | ✅ **testes** (`xgslodqvuzpithhmpnwg`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ✅ produção | ✅ **testes** | ✅ **testes** |

O último Preview do `mvp-1` (`c154725`, `dpl_D3zNXaS8LAgPqfP8Hag5Q8NGry4Y`, READY) foi criado depois da alteração das variáveis de Preview e usa a base de testes.

> **Histórico (13/12/2026, diagnóstico original):** nessa data as variáveis do Supabase eram as mesmas nos três ambientes e as versões de pré-visualização usavam a base de produção. Este ponto cego foi fechado com os passos 3 e 4 da secção 9.3. Os 11 Previews antigos, anteriores à separação, continuam a apontar para a produção.

Consequências (estado atual):
1. Sem a chave em Preview, **não é possível testar a IA real antes de publicar**: a primeira geração real aconteceria em produção.
2. ~~As versões de pré-visualização usam a base de dados de produção.~~ **Resolvido:** os Previews novos usam a base de testes. Os Previews antigos não devem ser usados para testes.
3. As versões de pré-visualização podem estar protegidas por autenticação da Vercel. Testes automáticos precisam de um mecanismo de acesso (*Protection Bypass for Automation*, um segredo só para os testes).

### 9.2 Necessidades

- **Chave dedicada ao ambiente de testes:** sim. Copiar a chave de produção para Preview misturava os gastos e aumentava a exposição.
- **Base de dados isolada para Preview:** sim, porque os testes de IA criam execuções, entregáveis e preferências.

### 9.3 Solução proposta (passos 1 a 4 feitos; passo 5 aplicado de outra forma; passo 6, opcional, por fazer)

| Passo | Quem | Detalhe |
|---|---|---|
| 1 | Utilizador | **FEITO (1B0.1).** Na consola da Anthropic, criar um **workspace "vendaflow-testes"** com limite de gasto próprio (por exemplo, **$5/mês**) e uma **chave própria**. A disponibilidade de workspaces com limite próprio na conta não foi verificada; confirmar na consola. Alternativa: uma segunda chave na mesma conta, com o limite mensal de $30 a cobrir as duas |
| 2 | Utilizador | **FEITO (1B0.2).** Na Vercel, `ANTHROPIC_API_KEY` **só em Preview**, com a chave de testes (Sensitive). Production mantém a sua |
| 3 | Claude (com aprovação) | **FEITO.** Projeto Supabase separado `vendaflow-testes` (`xgslodqvuzpithhmpnwg`, Free, eu-west-1), com as mesmas tabelas, RLS e 24 políticas (H.11) |
| 4 | Utilizador | **FEITO.** Na Vercel, `NEXT_PUBLIC_SUPABASE_*` de **Preview** e **Development** apontam para o projeto de testes; Production aponta para a produção (reconfirmado na H.11-R, 18/12/2026) |
| 5 | Claude | **Aplicado de outra forma (1B6):** o modo simulado está só no ramo `mvp-1-simulado`; o Preview do `mvp-1` usa a IA real com a chave de testes. Proposta original: `IA_MODO=simulado` por omissão em Preview; gerações reais em Preview só quando pedidas, com a chave de testes |
| 6 | Utilizador (opcional) | Ativar o acesso para testes automáticos nas versões protegidas |

Resultado esperado: o MVP-1B pode ser validado em Preview, com dados e gastos separados, **antes** de qualquer merge no `main`. A base já está separada; falta a chave de testes (passos 1 e 2). Até lá, a alternativa segura é validar em Preview com a IA simulada e fazer só 1 a 2 gerações reais em produção, com utilizadores de teste.

---

## 10. Decisões técnicas

**Aprovação (18/12/2026):** o Product Owner aprovou as 12 decisões tal como estão nesta tabela. A D-1A-11 é aprovada nos termos da D-G6-1 (`MVP-1-INTEGRIDADE.md`). A aprovação não autoriza implementação: cada etapa do MVP-1B continua a exigir autorização expressa.

| # | Decisão | Recomendação | Porquê |
|---|---|---|---|
| D-1A-1 | Copywriter de Oferta e de Conversa numa **única chamada** | Sim | Menos custo e menos espera; os dois papéis ficam identificados nas instruções e no registo (`agente = 'copywriter'`). Podem separar-se mais tarde |
| D-1A-2 | Revisor em **duas camadas** (regras + IA) | Sim | As regras apanham termos; a IA apanha promessas mal formuladas. A camada de IA não corre se as regras já reprovaram |
| D-1A-3 | Verificação financeira: só a margem ≤ 0 bloqueia; CPA < 1.000 Kz e risco de suplemento são avisos | Sim (preserva a regra em vigor) | Alterar exige decisão expressa (secção 0.1) |
| D-1A-4 | Versões como linhas com `grupo_id` | Sim | Histórico completo, sem sobrescrever |
| D-1A-5 | Acrescentar o estado `falhou` (migração aditiva) | Sim | Falhas visíveis no próprio entregável, nunca em silêncio |
| D-1A-6 | Tokens e custo só em `execucoes` (soma na leitura) | Sim | Uma única fonte de verdade |
| D-1A-7 | Idempotência por chave + uma geração em curso por oferta | Sim | Protege contra cliques duplicados e gastos em dobro |
| D-1A-8 | Contexto de mercado gravado por entregável | Sim | Prepara a P6 sem mudar o MVP |
| D-1A-9 | 3 correções + 2 novas tentativas técnicas (teto de 6 versões) | Sim | Cumpre o pedido e impede ciclos de custo |
| D-1A-10 | Saída estruturada com esquema JSON nativo do SDK (`output_config.format`, sem instalar Zod) + validador próprio | Sim | Não exige dependências novas; o SDK 1.20.0 suporta `type: "json_schema"` |
| D-1A-11 | Função SQL atómica `reservar_execucao` | Sim, no MVP-1B, **nos termos da D-G6-1** (`MVP-1-INTEGRIDADE.md`): chamada só pelo servidor, com a credencial exclusiva do servidor, nunca com a sessão do utilizador | Fecha a janela de pedidos simultâneos; a D-G6-1 impede que o navegador declare custos falsos |
| D-1A-12 | Ambiente de testes (chave + base separadas) | Sim, antes do teste real do MVP-1B. **Base separada e chave Anthropic de testes em vigor (1B0)** | Ver a secção 9 |

---

## 11. Riscos e bloqueios

| Risco | Probabilidade | Impacto | Mitigação |
|---|---|---|---|
| ~~Preview usa a base de produção~~ | Resolvido (H.11-R, 18/12/2026) | — | Base de testes separada em Preview e Development (9.3, passos 3 e 4). Não usar os 11 Previews antigos |
| ~~Sem chave Anthropic em Preview~~ | Resolvido (1B0.2, 20/12/2026) | — | Chave de testes dedicada (9.3, passos 1 e 2) ou validação simulada + 1–2 gerações reais em produção |
| O navegador do dono pode escrever diretamente nas tabelas (o RLS permite ao dono atualizar as suas linhas) | Baixa (um só utilizador; o risco é um erro, não um ataque) | Médio | Trigger de transições + check de aprovação na base. Opção futura: escrita só através de funções SQL chamadas pelo servidor |
| Custo efetivo acima de $0,10 | Baixa: média de $0,083 nas primeiras 5 gerações, máximo $0,090 (27/12/2026) | Baixo | Medir nas primeiras 5 gerações; ajustar `effort` e tamanhos. O teto de $0,50 mantém-se |
| Resposta estruturada inválida ou cortada | Baixa | Baixo | Validador próprio, `max_tokens` com margem, estado `falhou` com nova tentativa |
| Reprovação de anúncios na Meta apesar do Revisor | Média | Médio | O Revisor reduz o risco mas não o elimina; o aviso "não substitui a revisão da Meta" mantém-se |
| Tempo de geração de 20–40 s | Média | Baixo | `maxDuration = 120` s, mensagem de progresso, botão Interromper |
| ~~Texto do `CLAUDE.md` diverge da regra em vigor (0.1)~~ | Resolvido (1B8, 27/12/2026) | — | Corrigir o texto no MVP-1B, sem mudar a regra |

**Bloqueios para o MVP-1B:** nenhum técnico. Para o **teste real** antes do merge é preciso decidir a secção 9.

---

## 12. Fora do âmbito do MVP-1

Ficam fora:
- publicação em qualquer canal;
- envio automático de WhatsApp;
- imagens e vídeos;
- gestão de marcas no ecrã: no MVP-1 só se usa a marca, se existir;
- Arquiteto e orquestração (MVP-3);
- validação comercial (MVP-2);
- multi-país (P6).
