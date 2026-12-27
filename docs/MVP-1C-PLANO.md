# MVP-1C — Plano e critérios (proposta de oferta com IA)

VendaFlow AI · 27/12/2026 · Estado: **APROVADO** pelo PO a 27/12/2026 ("Aprovo plano e push"; D-1C-1 a D-1C-6 na opção recomendada) · 1C1 concluída

> Hierarquia: [`PRD-V2.md`](PRD-V2.md) → [`MVP-1A-CONTRATO.md`](MVP-1A-CONTRATO.md) → [`MVP-1B-PLANO.md`](MVP-1B-PLANO.md) (concluído) → este plano → código.
> Este plano não implementa nada. Cada push, cada teste real com custo e a publicação em produção precisam de autorização própria.

## 1. Objetivo

Na página "Nova oferta", o utilizador clica num botão. A IA propõe **duas ofertas** (ângulo dor e ângulo desejo) a partir dos dados do produto. O utilizador escolhe uma, revê o formulário já preenchido e guarda. **Guardar é a aprovação.** Nada é gravado como oferta nem publicado sem esse clique.

Origem: sugestão do PO de 19/12/2026 (backlog) e D-1B-1 (a).

## 2. Ponto de partida (CONFIRMADO no código a 27/12/2026, `ac39442`)

| Facto | Consequência |
|---|---|
| `criar_versao_entregavel` exige uma oferta existente e grava sempre `tipo = 'textos'`; o índice de "uma geração em curso" é por oferta | Guardar propostas em `entregaveis` exigia uma migração nova nos dois projetos (D-1C-1) |
| Público, provas e restrições são campos do **produto**, não da oferta; promessa e público já são obrigatórios no produto | Alterá-los muda todas as ofertas do produto (D-1C-2) |
| O Revisor dos textos trata a promessa, o bónus e a garantia da oferta como **factos** | Se a IA inventar uma garantia na proposta, o Revisor aceita-a depois como verdadeira. É o maior risco deste bloco (D-1C-3) |
| `reservar` aceita qualquer `agente` e `tipo` até 60 caracteres | A proposta fica registada em `execucoes` e conta para os limites sem migração |
| O formulário já valida os campos, calcula a margem e o CPA máximo e recusa margem ≤ 0 ao guardar | Reutiliza-se sem alterar regras de negócio |
| `regrasLingua`, `detetarTermosRisco`, IA simulada e reserva conservadora já existem | Reutilizam-se |

## 3. Quem decide o quê

| Campo | O que a IA faz | O que o utilizador faz |
|---|---|---|
| Nome, ângulo, headline, promessa | Propõe; preenchidos no formulário | Revê e edita |
| Objeções e respostas (3 a 5) | Propõe; preenchidas no formulário | Revê e edita |
| Bónus e garantia | Só **sugere**, fora do formulário, com o aviso "Só use se puder cumprir" | Clica em "Usar" se os puder cumprir |
| Provas | **Nunca escreve.** Diz que provas faltam recolher (ex.: "foto da luz acesa num quintal") | Recolhe-as e acrescenta-as ao produto |
| Público e restrições | Sugere melhorias em texto, com "Copiar" | Altera o produto, se quiser |
| Preço, quantidade, pagamento na entrega, WhatsApp | **Não mexe** | Define-os |

## 4. Decisões (aprovadas a 27/12/2026, na opção recomendada)

| # | Decisão | Opções | Recomendação | Porquê |
|---|---|---|---|---|
| D-1C-1 | Onde fica a proposta | a) no formulário, sem gravar; só a execução e o custo ficam registados · b) em `entregaveis`, com versões e decisões | **a** | Sem migração e sem risco para a base de produção. Desvantagem: se a página fechar antes de guardar, a proposta perde-se e uma nova custa ~$0,05. Passar a b mais tarde continua possível |
| D-1C-2 | Público e restrições | a) sugestões para copiar · b) a IA altera o produto | **a** | Mudar o produto afeta todas as ofertas e os textos seguintes |
| D-1C-3 | Bónus e garantia | a) sugestão que exige o clique "Usar" · b) preenchidos logo | **a** | Uma garantia é um compromisso com o cliente e o Revisor vai tratá-la como facto |
| D-1C-4 | Preço e kits | a) a IA não propõe · b) a IA propõe | **a** | Margem e CPA ficam nas fórmulas testadas. O PRD-V2 prevê preço e kits neste agente: fica no backlog, para depois de haver vendas reais (MVP-2) |
| D-1C-5 | Verificação da proposta | a) regras grátis + utilizador; o Revisor (IA) atua depois, nos textos · b) também o Revisor (IA) na proposta | **a** | b acrescenta ~$0,02 a $0,04 por proposta. O utilizador lê tudo antes de guardar |
| D-1C-6 | Número de propostas por clique | a) duas, dor e desejo, numa só chamada · b) uma | **a** | Dá para comparar ângulos com pouco custo a mais |

## 5. Custo (HIPÓTESE até medir na 1C4)

| Valor | Previsão | Base |
|---|---|---|
| Por proposta | ~$0,05 | ~1 700 tokens de entrada e ~2 200 de saída a $4 / $20 por milhão; o Copywriter real custou $0,048 a $0,058 |
| Reserva | ~$0,22 (limite $0,50) | `max_tokens` 4 000 ao preço conservador |
| Oferta completa (proposta + textos) | ~$0,13 | $0,05 + $0,083 medidos na MVP-1B |
| Testes reais deste bloco | ≤ $0,15 no Preview e ≤ $0,10 em produção | 2 + 1 propostas |

Limites iguais: $0,50 por execução, $5 por dia, $30 por mês.

## 6. Etapas e critérios de aceitação

### 1C1 — Lógica pura (sem rede)

| # | Critério | Evidência |
|---|---|---|
| 1C1.1 | Validador da proposta: aceita 2 propostas (uma de cada ângulo) com 3 a 5 objeções; recusa resposta incompleta, vazia, longa, JSON inválido, `max_tokens` e `refusal`, com motivo em português | `vitest` |
| 1C1.2 | Os campos propostos cabem nos limites do formulário (`validacao-oferta.ts`) | `vitest` |
| 1C1.3 | Regras grátis assinalam: termos de risco da Meta, palavras proibidas da marca, qualquer valor em Kz e **qualquer número que não esteja nos dados do produto** | `vitest` |
| 1C1.4 | As instruções proíbem inventar provas, números, bónus e garantias, e usam `regrasLingua` sem repetir as regras noutro ficheiro | `vitest` + `grep` |
| 1C1.5 | Reserva ≤ $0,50 no pior caso; dados demasiado longos são recusados antes da chamada | `vitest` |

### 1C2 — Rota do servidor (`POST /api/ia/oferta`)

| # | Critério | Evidência |
|---|---|---|
| 1C2.1 | Sem sessão → 401; produto de outro utilizador → 404; nos dois casos 0 execuções | `vitest` |
| 1C2.2 | Ordem: reservar → iniciar → IA → concluir ou falhar; só pelas funções da base, nunca por escrita direta | `vitest` + `grep` |
| 1C2.3 | A mesma chave de clique nunca gera uma segunda chamada paga. Se o resultado já não existir, a mensagem diz isso | `vitest` |
| 1C2.4 | Resposta inválida → execução com o custo efetivo registado e mensagem com ação | `vitest` |
| 1C2.5 | Limite atingido → recusa clara, $0; `IA_MODO=simulado` recusado em produção | `vitest` |

### 1C3 — Interface (página "Nova oferta")

| # | Critério | Evidência |
|---|---|---|
| 1C3.1 | Um botão "Propor oferta com IA (≈ $X)" com o máximo autorizado; a 375 px sem scroll horizontal | Browser |
| 1C3.2 | "Usar esta proposta" preenche só os campos da secção 3; preço, quantidade, pagamento na entrega e WhatsApp ficam iguais | `vitest` + browser |
| 1C3.3 | Se o formulário já tiver texto escrito, pede confirmação antes de o substituir | Browser |
| 1C3.4 | Bónus e garantia só entram com o clique "Usar"; provas em falta aparecem como lista do que recolher | Browser |
| 1C3.5 | Sem IA, ou com erro, o formulário manual funciona como hoje; os testes atuais das ofertas passam sem alterações | `vitest` + browser |

### 1C4 — Qualidade e Preview

| # | Critério | Evidência |
|---|---|---|
| 1C4.1 | `npm run check` e `npm run build` sem erros; os 541 testes atuais passam sem alterações | Saídas |
| 1C4.2 | Playwright com sessão e IA simulada: `ofertas.spec.ts`, `textos-ia.spec.ts` (em dívida da MVP-1B) e o novo da proposta | Relatório |
| 1C4.3 | 2 propostas reais (≤ $0,15): 0 provas, números, bónus ou garantias inventados fora da zona de sugestões; grafia de Angola; só "você" | Leitura integral + SQL |
| 1C4.4 | Painel = SQL, 0 execuções abertas, logs sem erros (lidos **sem** filtro de nível) | Captura + SQL + Vercel |

### 1C5 — Produção e registo

| # | Critério | Evidência |
|---|---|---|
| 1C5.1 | Publicação autorizada à parte, READY, com a reversão registada | Vercel |
| 1C5.2 | 1 proposta real num **produto verdadeiro** do PO, guardada como oferta, com os textos gerados e uma decisão tomada (≤ $0,20) | SQL |
| 1C5.3 | Custos medidos, `CLAUDE.md`, README e backlog atualizados | Documentos |

## 7. Riscos

| Risco | Impacto | Mitigação |
|---|---|---|
| A IA inventa uma garantia, um número ou uma prova | Anúncio enganoso ou reprovado | Secção 3, D-1C-3 e 1C1.3. A verificação dos números é automática; uma afirmação falsa **sem** números só é apanhada pelo utilizador |
| O utilizador guarda sem ler | O erro passa para os textos e o Revisor aceita-o | Afirmações a confirmar em destaque junto ao botão. Não elimina o risco |
| Dados do produto fracos dão propostas genéricas | Gasto sem valor | A proposta diz o que falta no produto |
| A proposta perde-se ao fechar a página | ~$0,05 | Aceite em D-1C-1 (a) |

## 8. Fora do âmbito

Preço e kits pela IA; pesquisa de mercado e concorrentes; alterar o produto automaticamente; histórico de propostas; imagens; publicação. O histórico dos textos de gerações anteriores continua no backlog.

## 9. Do lado do PO

1. Aprovar ou corrigir as decisões D-1C-1 a D-1C-6 e os critérios.
2. Antes da 1C4: reativar o `vendaflow-testes`, se estiver em pausa, e confirmar que a chave de testes do Preview não expirou.
3. Para a 1C4.2: um utilizador de testes no `vendaflow-testes`. A palavra-passe não passa pelo chat; o modo de correr os testes combina-se nessa etapa.
4. Antes da 1C5: um produto verdadeiro registado em produção.

## 10. Resultado da etapa 1C1 (27/12/2026, sem rede, sem bases remotas e sem custo de IA)

Módulos novos em `src/lib/ia/oferta/`: `esquema.ts`, `validacao.ts`, `regras.ts`, `instrucoes.ts`, `reserva.ts` (e `dados-teste.ts`, só para testes). Em `src/lib/ia/copy/`, `validacao.ts` e `revisor-regras.ts` passaram a exportar funções que já existiam; o comportamento é o mesmo e os testes antigos não mudaram.

| # | Resultado | Evidência |
|---|---|---|
| 1C1.1 | **PASS** | 14 casos inválidos, mais JSON inválido, `max_tokens`, `refusal` e fim inesperado, com motivo em português |
| 1C1.2 | **PASS** | Proposta no tamanho máximo aceite por `validarDadosOferta`; o tamanho conta-se como no formulário (um emoji vale 2) |
| 1C1.3 | **PASS** | Termos de risco, palavras proibidas, valores em Kz e números sem origem, em algarismos ou por extenso |
| 1C1.4 | **PASS** | Testes das instruções; `grep`: país, língua, moeda e regras de grafia só em `contexto.ts` |
| 1C1.5 | **PASS** | Produto com todos os campos no máximo do formulário cabe em $0,50; acima do limite é recusado antes da chamada |
| Qualidade | **PASS** | `npm run check` e `npm run build` sem erros; 587 testes (541 antigos sem alterações + 46 novos). Quatro defeitos introduzidos de propósito: todos detetados, o do tamanho com emojis só depois de se acrescentar um teste |

Acrescentado além do critério 1C1.3, por causa do risco da secção 2: as regras também assinalam **compromissos** que não estão nos dados do produto (garantia, troca, devolução, grátis ou bónus, desconto, entrega rápida, pagamento na entrega, escassez).

Limites: (1) as regras assinalam, não bloqueiam; (2) um número que exista nos dados com outro sentido passa (8 horas no produto, "8 anos" na proposta); (3) a lista de compromissos não é exaustiva; (4) o pagamento na entrega é sempre assinalado se não estiver nos dados do produto, mesmo que o utilizador o ative na oferta.
