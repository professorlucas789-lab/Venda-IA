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

## 11. Validação e rastreabilidade das afirmações comerciais

> Estado: **PROPOSTA POR APROVAR** (MVP-1C-D01, 27/12/2026). Nada nesta secção está em vigor até o PO a aprovar. As secções 1 a 10 e as decisões D-1C-1 a D-1C-6 ficam como estavam; os conflitos estão em 11.2 e as decisões em falta em 11.11.
> Estado da 1C1: correção R01 implementada e testada (`7ad35ce`), auditada na R04, **ainda NÃO APROVADA**. As menções "1C1 concluída" (cabeçalho) e "PASS" (secção 10) são anteriores à auditoria AUD-01 e não valem como aprovação.

**Princípio:** nem as regras nem a IA sabem se uma afirmação é verdadeira. O sistema mostra o que falta confirmar, guarda quem confirmou e com que fonte, e trava o que não pode seguir. Confirmar é um ato do utilizador.

### 11.1 O que a auditoria R04 mostrou

As frases foram escolhidas para encontrar falhas: os números não medem a taxa de erro em uso real.

| # | Resultado | Classificação |
|---|---|---|
| 1 | 16 de 16 frases residuais sem aviso ("A melhor lâmpada de Angola", "Segundo a OMS", "Restituímos o valor", "Vagas limitadas"…) | LIMITAÇÃO CONHECIDA (secção 7: uma afirmação sem números só é apanhada pelo utilizador) |
| 2 | "O número um", "Metade de Luanda" e "Dura o dobro" passam, e o critério 1C1.3 diz "qualquer número" | PENDENTE DE DECISÃO (D-1C-14): defeito, se o critério for lido à letra |
| 3 | 7 de 18 factos confirmados geram aviso indevido; "Garantia: 30 dias" não confirma "Garantia de 30 dias" | DEFEITO CONFIRMADO (não bloqueia; cansa o utilizador) |
| 4 | 7 de 18 frases normais geram um aviso desnecessário ("Três razões para trocar de luz") | LIMITAÇÃO CONHECIDA |
| 5 | 12 de 15 casos difíceis em silêncio: "A concorrência dá garantia" ou "Vou testar em laboratório" contam como prova | DEFEITO CONFIRMADO |
| 6 | Palavras-chave: basta um sinónimo para escapar. Acrescentar frases não resolve a causa | LIMITAÇÃO CONHECIDA |
| 7 | O campo `provas` é texto livre: não tem fonte, data nem estado de verificação | LIMITAÇÃO CONHECIDA |
| 8 | Uma afirmação falsa guardada na oferta passa a facto para o Copywriter e para o Revisor (MVP-1B) | RISCO POTENCIAL (já indicado na secção 2) |
| 9 | O Revisor não recebe a headline nem as objeções da oferta, e as suas regras grátis não incluem estas | RISCO POTENCIAL |
| 10 | `contexto_geracao` não guarda a promessa, o preço nem a quantidade, como prevê o contrato MVP-1A (2.2) | DEFEITO CONFIRMADO |
| 11 | A ficha da oferta mostra textos prontos a copiar (`gerarTextos`, sem IA) logo depois de guardar, sem Revisor | RISCO POTENCIAL (encontrado nesta etapa; anterior à MVP-1C) |
| 12 | A secção 7 promete "afirmações a confirmar em destaque", mas nenhum critério da 1C3 o exige | DEFEITO CONFIRMADO do plano |
| 13 | Confirmação humana obrigatória, com fonte e registo | MELHORIA PROPOSTA |

### 11.2 Conflitos com o que está aprovado

Não resolvidos aqui. Até haver decisão, vale o texto aprovado.

| Aprovado | Pedido na D01 | Decisão |
|---|---|---|
| Secção 1: "**Guardar é a aprovação**" | Guardar não significa aprovar | D-1C-7 |
| D-1C-5 (a) e secção 10: as regras assinalam, não bloqueiam | Impedir a aprovação com bloqueios por resolver | D-1C-8 |
| 1C3.5: o formulário manual "funciona como hoje" | A mesma confirmação para qualquer oferta | D-1C-10 |
| MVP-1A, princípio 6: um botão para gerar e três decisões | Um passo de confirmação antes de gerar | D-1C-9 |

### 11.3 Categorias e tratamento

Definições:
- **Aviso:** informa e não trava.
- **Confirmação:** o utilizador declara que é verdade ou que cumpre; sem ela, a oferta não passa ao estado D.
- **Bloqueio:** não se resolve só com um clique; é preciso indicar a fonte, corrigir ou retirar.

| Categoria | Exige evidência | Exige confirmação humana | Aviso | Bloqueio até corrigir ou comprovar |
|---|---|---|---|---|
| Características do produto | Se tiver número, medida ou norma | Se não estiver nos dados do produto | Número ou unidade sem origem | Contradiz os dados ou as restrições |
| Benefícios comerciais | Não, se for subjetivo ("mais conforto") | Se for absoluto ("nunca avaria") | Termos absolutos | Termo de risco da Meta |
| Garantias, trocas e devoluções | Condições: prazo e o que cobre | **Sempre** | Sem apoio nos dados | Sem prazo ou condições; contradiz uma restrição |
| Descontos e ofertas grátis | Preço de referência ou custo do bónus | **Sempre** | Sem apoio nos dados | Desconto sem preço anterior real |
| Testemunhos | **Sempre:** quem, quando e autorização | **Sempre** | Citação ou nome de cliente | Sem fonte, ou escrito pela IA |
| Resultados e estatísticas | **Sempre:** fonte e data | **Sempre** | Número ou proporção sem origem | Sem fonte |
| Certificações e autoridades | **Sempre:** documento ou referência | **Sempre** | Qualquer referência a entidade, estudo ou profissão | Sem fonte |
| Origem e qualidade | Se indicar país, marca ou fabricante | Se indicar origem | Origem sem apoio | Contradiz os dados |
| Stock e escassez | Quantidade ou data-limite real | **Sempre** | Expressão de urgência | Sem quantidade nem data |
| Prazos de entrega | Prazo e zona | **Sempre** | Sem apoio nos dados | Contradiz os dados |
| Condições de pagamento | O campo da oferta (`pagamentoNaEntrega`) | Pelo campo da oferta | Texto sem correspondência no campo | Texto contradiz o campo |
| Alegações de superioridade | Se for verificável ("n.º 1 em vendas") | **Sempre** que for verificável | Opinião ("a melhor") | Verificável e sem fonte |

Uma expressão não tem tratamento igual em todos os casos: "a melhor para a sua família" é opinião; "a mais vendida de Luanda" é um facto verificável.

**A categoria pode falhar.** Por isso, a revisão mostra **todos** os campos da oferta que vão para o cliente, e não só os assinalados (1C3.7).

### 11.4 Contrato de evidência (conceito, sem SQL nem TypeScript)

| Campo | Conteúdo | Quando |
|---|---|---|
| Afirmação original | Trecho e campo da oferta onde está | MVP |
| Categoria | Uma das 12 da 11.3 | MVP |
| Origem da informação | Dados do produto · escrita pelo utilizador · sem origem | MVP |
| Fonte ou documento | Texto curto ou ligação; obrigatório só nos bloqueios | MVP |
| Estado de verificação | `sem_apoio` · `apoiada_nos_dados` · `com_fonte_indicada` | MVP |
| Estado de confirmação humana | `pendente` · `confirmada` · `corrigida` · `retirada` | MVP |
| Data da confirmação | Relógio do servidor, nunca o do navegador | MVP, com D-1C-9 (b) ou (c) |
| Versão da oferta | Cópia dos campos usados (a tabela `ofertas` não tem versões) | MVP, com D-1C-9 (b) ou (c) |
| Agente que produziu a afirmação | IA ou utilizador | Posterior: depois de guardar, a oferta não distingue os dois |
| Ficheiro de prova (imagem, PDF) | Anexo | Posterior: precisa de armazenamento |
| Prova reutilizável por produto | A mesma prova em várias ofertas | Posterior: precisa de tabela |

Regras:
1. `com_fonte_indicada` quer dizer que o utilizador indicou uma fonte. **Não quer dizer que o sistema a verificou.** Nenhum estado se chama "verificado".
2. O campo `restricoes` e as frases negativas nunca apoiam uma afirmação.
3. As `sugestoes` da IA nunca apoiam uma afirmação, nem depois de "Usar": ficam `pendente` até serem confirmadas.
4. Se mudar o texto da afirmação, a fonte ou os dados do produto que a apoiam, a confirmação volta a `pendente`.

### 11.5 Estados de decisão

| Estado | Significado | Quem o dá | Não significa |
|---|---|---|---|
| A. Proposta gerada | A IA propôs; nada foi gravado | IA | Que é verdadeira |
| B. Rascunho guardado | A oferta existe na base | Utilizador, ao guardar | Aprovação |
| C. Afirmações revistas | Todas confirmadas, corrigidas ou retiradas; 0 bloqueios | Utilizador | Aprovação da oferta |
| D. Oferta aprovada | O proprietário aceita a oferta, com C cumprido | Utilizador, num ato próprio | Autorização para publicar |
| E. Material pronto | Texto aprovado pelo Revisor **e** pelo utilizador, feito a partir de uma oferta em D e ainda atual | Revisor + utilizador | Que está publicado |
| F. Publicação autorizada | Ordem explícita para publicar | Utilizador | — |

- A ordem é obrigatória: nenhum estado se salta nem se ganha por omissão.
- Uma oferta sem registo de confirmação está em **B**. Isto inclui todas as que já existem.
- Alterar a oferta ou os dados do produto que a apoiam faz D voltar a B.
- **F fica fora da MVP-1C.** Hoje a publicação é feita à mão, fora da aplicação, que não a pode impedir. O PRD-V2 (7.3) continua a exigir ativação explícita.
- Estes estados não substituem os três tipos de validação do PRD-V2 (6.3). Nenhum deles é "validação comercial", que só vem de resultados reais.

### 11.6 Critérios da interface (acrescentam-se à 1C3)

| # | Critério | Evidência | Sem migração? |
|---|---|---|---|
| 1C3.6 | Cada afirmação pendente aparece com o trecho, o campo, a categoria e o motivo; o contador de pendentes é igual ao número de itens | `vitest` + browser | Sim |
| 1C3.7 | A revisão mostra todos os campos que vão para o cliente (headline, promessa, bónus, garantia e objeções), mesmo com 0 avisos | Browser | Sim |
| 1C3.8 | Cada item mostra a origem: o texto do produto que o apoia, ou "Sem evidência nos dados" | `vitest` + browser | Sim |
| 1C3.9 | Os compromissos (garantia, desconto, escassez, entrega, pagamento) aparecem num grupo próprio, separado das opiniões | Browser | Sim |
| 1C3.10 | Cada item tem Confirmar, Corrigir e Retirar; num bloqueio, Confirmar só fica ativo com a fonte preenchida | `vitest` + browser | Sim |
| 1C3.11 | Com 0 avisos, lê-se "Sem avisos automáticos. Isto não confirma que o texto é verdadeiro." As palavras "verificado", "comprovado" e "seguro" não aparecem como estado | `grep` + browser | Sim |
| 1C3.12 | Não existe "Confirmar tudo": cada compromisso é confirmado um a um | Browser | Sim |
| 1C3.13 | "Guardar" diz "Guardar rascunho"; aprovar é outro botão, desativado enquanto houver pendentes, com o motivo escrito | Browser | Sim (depende de D-1C-7) |
| 1C3.14 | A 375 px, a revisão funciona sem scroll horizontal e só com o teclado | Browser | Sim |

### 11.7 Critérios de validação

| # | Critério | Evidência | Sem migração? |
|---|---|---|---|
| 1CV.1 | Uma restrição ou frase negativa nunca dá `apoiada_nos_dados` | `vitest` (já coberto na R01 para os casos testados) | Sim |
| 1CV.2 | Uma sugestão da IA aceite com "Usar" fica `pendente` | `vitest` | Sim |
| 1CV.3 | Guardar a oferta não muda nenhuma afirmação para `confirmada` nem dá o estado D | `vitest` | Sim |
| 1CV.4 | Com 1 pendente ou 1 bloqueio, o **servidor** recusa a passagem a D, mesmo que o pedido não venha da interface | `vitest` | Sim, com D-1C-9 (b) |
| 1CV.5 | O servidor recalcula os avisos; não confia na lista enviada pelo navegador | `vitest` | Sim |
| 1CV.6 | Mudar uma palavra da afirmação confirmada volta a pô-la `pendente` | `vitest` | Sim |
| 1CV.7 | Cada versão de textos guarda a oferta usada, as confirmações, as fontes e a data, e não pode ser alterada depois | `vitest` + SQL | Sim, com D-1C-9 (b) |
| 1CV.8 | A revisão e a confirmação fazem **0 chamadas à IA** e criam 0 execuções | `vitest` | Sim |
| 1CV.9 | Os limites continuam $0,50 / $5 / $30; uma recusa por pendentes acontece antes da reserva e custa $0 | `vitest` | Sim |
| 1CV.10 | Preço, quantidade (kits), margem e CPA máximo são iguais antes e depois de usar uma proposta e de confirmar afirmações | `vitest` | Sim |
| 1CV.11 | Confirmar ou aprovar não publica nem envia nada para fora da aplicação | `vitest` + `grep` | Sim |
| 1CV.12 | Guardar o estado de uma oferta que ainda não gerou textos | SQL | **Não:** PENDENTE DE DECISÃO (D-1C-9 c) |

### 11.8 Dados económicos

Sem alterações a D-1C-4. A IA não propõe nem altera preço, kits, quantidade, margem ou CPA máximo. `calcularEconomiaOferta` continua a ser a única fonte de cálculo, e o servidor continua a recusar a geração com margem ≤ 0. Um desconto confirmado como texto não muda o preço: se houver desconto, é o utilizador que altera o preço no formulário.

### 11.9 Percurso até à aprovação

| Passo | Hoje | Proposto |
|---|---|---|
| Produto | `provas` em texto livre | Igual no MVP; prova estruturada mais tarde |
| Oferta | Guardada sem estado | B ao guardar; C e D num ato próprio |
| Copywriter | Recebe a oferta inteira como factos | Só corre com a oferta em D |
| Revisor | Compara com a promessa, o bónus e a garantia guardados | Recebe também o estado e a fonte de cada afirmação (D-1C-12) |
| Aprovação | Exige parecer aprovado | Exige também que a oferta não tenha mudado (D-1C-13) |

**Risco de alteração posterior:** `ofertas` pode ser alterada a qualquer momento e os textos aprovados não mudam. Exemplo: o texto diz "garantia de 30 dias", o utilizador retira a garantia e o texto continua aprovado e pronto a copiar. Proposta: guardar a oferta usada em cada versão e, ao abrir, comparar com a atual; se for diferente, mostrar "A oferta mudou desde este texto" e tirar o estado E. A decisão antiga fica no histórico e não se apaga.

**Saída sem IA:** os textos imediatos da ficha da oferta (11.1, n.º 11) ficam disponíveis logo em B. Validar só a geração com IA não chega (D-1C-11).

### 11.10 Dependências técnicas

| Dependência | Situação (CONFIRMADO no código) | Efeito |
|---|---|---|
| `contexto_geracao` (jsonb) | Existe; só o servidor o escreve | Pode guardar a oferta usada e as confirmações **sem migração** |
| `criar_versao_entregavel` | Uma chave repetida devolve a versão existente e não compara o contexto | Uma confirmação nova precisa de uma chave de clique nova |
| `geracao.ts`, `pedido-http.ts`, `decisao.ts` (MVP-1B) | O pedido não leva confirmações; "Corrigir" gera logo outra versão | 1CV.4 e 1CV.7 exigem alterar a MVP-1B, em etapa autorizada à parte |
| `ofertas` | Sem estado, sem versões, escrita direta do navegador sob RLS | Guardar o estado na própria oferta exige migração |
| Regras da 1C1 | Dependem de listas de expressões | Ajudam a encontrar; não decidem sozinhas |

### 11.11 Decisões em falta (PENDENTE DE DECISÃO)

| # | Decisão | Opções | Recomendação | Porquê |
|---|---|---|---|---|
| D-1C-7 | O que significa guardar | a) guardar é aprovar, como na secção 1 · b) guardar é rascunho; aprovar é um ato próprio | **b** | Substitui a frase "Guardar é a aprovação" |
| D-1C-8 | Força das regras | a) só avisam · b) confirmação obrigatória e bloqueio nos casos da 11.3 | **b** | Completa a D-1C-5: continua sem IA e sem custo |
| D-1C-9 | Onde fica a confirmação | a) só no ecrã, sem registo · b) em `contexto_geracao`, ao gerar os textos · c) na base, junto da oferta | **b** | Tem registo e histórico sem migração. Limites: altera código da MVP-1B, acrescenta um passo antes de gerar, e uma oferta revista que não gere textos perde a confirmação ao fechar a página |
| D-1C-10 | Ofertas escritas à mão | a) sem confirmação · b) a mesma confirmação, antes de aprovar | **b** | O risco é igual. Guardar continua como hoje, por isso a 1C3.5 só muda no passo de aprovar |
| D-1C-11 | Textos imediatos sem IA | a) como hoje · b) só com a oferta em D · c) como hoje, com aviso "rascunho por confirmar" | **c** | Não retira uma função em uso; b é mais seguro, mas com D-1C-9 (b) não há registo de D antes de gerar |
| D-1C-12 | Revisor da MVP-1B | a) igual · b) recebe o estado das afirmações e aplica também as regras da 1C1 | **b**, em etapa própria | Fecha o risco n.º 8 sem mais chamadas à IA; altera o contrato MVP-1A |
| D-1C-13 | Oferta alterada depois do texto aprovado | a) nada · b) aviso ao abrir e perda do estado E | **b** | Calcula-se ao ler, sem migração |
| D-1C-14 | Leitura do critério 1C1.3 | a) "número" são algarismos e números por extenso; "metade", "dobro" e "número um" ficam para a confirmação humana · b) incluir também esses | **a** | A confirmação de todos os campos (1C3.7) cobre estes casos. Com b, a 1C1 precisa de mais uma correção |

**Ordem de dependência:** D-1C-7 e D-1C-8 primeiro; D-1C-9 decide a arquitetura; as restantes dependem dela. A 1C2 e a 1C3 não começam por efeito desta secção.

## 12. Consolidação D06: guardar, validar e registar (D-1C-7, D-1C-8 e D-1C-9)

> Estado: **PROPOSTA PARA APROVAÇÃO FINAL DO PROPRIETÁRIO** (MVP-1C-D06, 27/12/2026). Nada nesta secção está aprovado nem em vigor. As secções 1 a 11 ficam como estavam; onde esta secção propõe outra coisa, vale o texto aprovado até haver decisão expressa.
> Não inclui SQL e não autoriza a 1C2, a 1C3 nem nenhuma migração.

### 12.1 Evidências usadas

| Auditoria | O que trouxe | Situação |
|---|---|---|
| D03 | Comparação das alternativas e recomendação da C mínima | Usada |
| D04 | Contrato de persistência, permissões, concorrência e vias de contorno; correção da D03: duas migrações, e não uma | Usada |
| D05 | O projeto `vendaflow-testes` respondeu a 27/12/2026; Preview e Development apontam para testes, Production para produção; a ligação usada na auditoria não lhe dá acesso | Usada |
| D05-V01 a D05-V07 | Verificações pedidas para esta consolidação | **NÃO RECEBIDAS:** não estão no repositório nem foram entregues na D06. Nenhuma conclusão desta secção depende delas. Até serem juntas, as migrações, o RLS e as permissões da base de testes ficam NÃO VERIFICADOS aqui |

### 12.2 D-1C-7: guardar não é aprovar (PROPOSTA)

| Ato | O que faz | O que não faz |
|---|---|---|
| **Guardar** | Grava a oferta como rascunho, como hoje | Não confirma afirmações nem aprova |
| **Rever afirmações** | O utilizador confirma, corrige ou retira cada uma | Não aprova a oferta |
| **Aprovar oferta** | Decisão explícita, com a revisão completa e a margem > 0 | Não aprova textos e **não autoriza publicação** |

- Uma oferta sem aprovação registada é rascunho. Isto inclui todas as que já existem e as importadas.
- Aprovar textos (MVP-1B) e autorizar a publicação (PRD-V2, 7.3) continuam a ser decisões separadas.

| # | Critério | Evidência |
|---|---|---|
| D7.1 | Guardar, editar ou importar uma oferta cria 0 aprovações | `vitest` + SQL |
| D7.2 | Uma revisão completa, sem o ato de aprovar, deixa a oferta em rascunho | `vitest` + SQL |
| D7.3 | O servidor e a base recusam aprovar sem uma revisão completa da versão atual | `vitest` + SQL |
| D7.4 | Aprovar uma oferta não muda o estado de nenhum texto e não faz pedidos para fora da aplicação | `vitest` |

### 12.3 D-1C-8: três níveis de validação (PROPOSTA)

| Nível | Quando se aplica | Como se resolve | Trava a aprovação? |
|---|---|---|---|
| **A. Aviso informativo** | Opinião ou benefício subjetivo ("mais conforto") | Não precisa de resposta | Não |
| **B. Confirmação humana obrigatória** | Compromisso ou facto que só o utilizador conhece: garantia com condições, entrega, pagamento, bónus, stock com data | Confirmar, corrigir ou retirar, um a um | Sim, enquanto estiver pendente |
| **C. Bloqueio** | Sem evidência onde ela é exigida (11.3); contradiz os dados ou as restrições; termo de risco da Meta | Ver abaixo | Sim, até ser resolvido |

Saídas de um bloqueio:
- **Falta de evidência:** corrigir, retirar ou indicar a fonte.
- **Contradição ou termo de risco:** só corrigir ou retirar. Uma fonte não resolve a contradição.

**Evidência adequada (MVP):** identifica o documento, a pessoa ou a ligação, e a data. O sistema verifica se os dois estão preenchidos, **não se são verdadeiros**.

Se uma afirmação couber em dois níveis, aplica-se o mais exigente. A tabela 11.3 continua a definir as 12 categorias.

**Limites que a interface tem de mostrar:**
1. A confirmação humana é uma declaração do utilizador. **Não é uma verificação independente.**
2. Zero avisos quer dizer que as regras não encontraram nada. **Não prova que o texto é verdadeiro.**

| # | Critério | Evidência |
|---|---|---|
| D8.1 | Só com avisos A, a revisão pode ficar completa; com 1 item B pendente, não | `vitest` |
| D8.2 | Um item C por falta de evidência não aceita "Confirmar" sem fonte e data | `vitest` + SQL |
| D8.3 | Um item C por contradição ou termo de risco não aceita "Confirmar", mesmo com fonte | `vitest` |
| D8.4 | Com dois níveis possíveis, o resultado é o mais exigente | `vitest` |
| D8.5 | Com 0 avisos, todos os campos que vão para o cliente aparecem na revisão, com o texto do critério 1C3.11 | Browser |
| D8.6 | Classificar e rever faz 0 chamadas à IA e cria 0 execuções | `vitest` |

### 12.4 D-1C-9: histórico próprio de revisões e aprovações (PROPOSTA)

**Alternativa C mínima:** uma tabela nova, só de acrescentar, onde cada linha é uma revisão ou uma aprovação. Substitui a recomendação **b** da 11.11: em `contexto_geracao` só se podia registar uma aprovação ao gerar textos, e gerar custa dinheiro.

| Conteúdo de cada ato | Obrigatório |
|---|---|
| Tipo (`revisao` ou `aprovacao`), oferta e número de ordem | Sim |
| Responsável (utilizador da sessão) e data (relógio da base) | Sim |
| Instantâneo dos campos materiais da oferta e do produto, construído pela base | Sim |
| Afirmações: campo, trecho exato, categoria, nível, origem e estado (`pendente`, `confirmada`, `corrigida`, `retirada`) | Sim |
| Fonte e data da fonte | Só nos bloqueios por falta de evidência |
| Revisão que a aprovação aceita | Só na aprovação |
| Versão das regras e dos modelos; chave do clique | Sim |
| Nota do utilizador | Não |

**Campos materiais.** Oferta: nome, ângulo, headline, promessa, bónus, garantia, preço, quantidade, pagamento na entrega, objeções e mensagem de WhatsApp. Produto: nome, tipo, público, promessa, provas e restrições. O número de WhatsApp e os custos ficam de fora; a margem é recalculada ao aprovar e ao gerar.

**Invariantes:**

| # | Regra |
|---|---|
| I1 | Um ato nunca é alterado; corrigir é acrescentar outro |
| I2 | Só o servidor escreve, por funções da base. O utilizador só lê os seus atos |
| I3 | O responsável vem da sessão verificada, nunca do pedido do navegador |
| I4 | Não há aprovação com pendentes, com bloqueios por resolver ou com margem ≤ 0 |
| I5 | Aprovar exige uma revisão completa com o mesmo instantâneo |
| I6 | A oferta está aprovada só se o instantâneo da última aprovação for igual aos dados atuais. O estado é calculado, não gravado |
| I7 | Qualquer alteração material, na oferta ou no produto e por qualquer via, retira a aprovação. Repor o conteúdo aprovado volta a dá-la |
| I8 | A mesma chave de clique nunca cria dois atos |
| I9 | Um texto só pode ser aprovado se foi feito a partir da oferta aprovada e atual |
| I10 | Nenhum ato publica, gasta dinheiro ou chama a IA |

| # | Critério | Evidência |
|---|---|---|
| D9.1 | Outro utilizador e o anónimo veem 0 atos | SQL |
| D9.2 | Inserir, alterar, apagar ou esvaziar a tabela é recusado a `anon`, `authenticated` e `service_role` | SQL |
| D9.3 | Alterar cada campo material, um a um, retira a aprovação; mudar o número de WhatsApp não | `vitest` + SQL |
| D9.4 | Alteração e aprovação simultâneas nunca deixam aprovado um conteúdo que não foi revisto | Teste com duas ligações |
| D9.5 | Uma falha a meio deixa 0 atos gravados; um clique repetido devolve o mesmo ato | SQL |
| D9.6 | Security Advisor sem alertas novos | Painel do Supabase |

### 12.5 Duas migrações separadas

| | Migração 1: acrescentar | Migração 2: ativar |
|---|---|---|
| Conteúdo | Tabela, RLS e funções novas | Verificações em `criar_versao_entregavel` e `decidir_entregavel` |
| Efeito no que existe | Nenhum | Passa a recusar gerar ou aprovar textos sem oferta aprovada e atual |
| Quando | Depois do contrato aprovado e da base de testes verificada | Depois de o servidor e a interface estarem publicados e validados, sem gerações em curso |
| Reversão | Remover só se não houver atos; com atos, a reversão recusa-se | Repor as versões anteriores das duas funções |

**Porque não numa só:** entre a migração e a publicação do código, a aplicação atual deixaria de conseguir gerar e aprovar textos.

**Intervalo entre as duas:** o servidor já verifica, mas a base ainda não. A chamada direta a `decidir_entregavel` continua possível, como hoje. O intervalo deve ser curto.

Ordem: contrato aprovado → base de testes verificada → migração 1 em testes → RLS → servidor → vias de acesso → interface → migração 2 em testes → regressão. A produção segue a mesma ordem, com plano e autorização próprios. Se a migração 2 estiver ativa, reverte-se antes de repor uma publicação anterior.

### 12.6 Contratos anteriores afetados

Nenhum destes textos foi alterado. A coluna da direita só vale se o proprietário aprovar.

| Contrato em vigor | O que mudaria |
|---|---|
| Secção 1: "Guardar é a aprovação" | **Substituído** pela D-1C-7 |
| D-1C-5 (a) e secção 10, limite 1: as regras assinalam, não bloqueiam | **Completado** pela D-1C-8. A verificação continua sem IA |
| 1C5.2: a oferta é guardada e geram-se os textos | Rever e aprovar entram entre os dois passos |
| 11.11, D-1C-9: recomendação b | A recomendação passa a c |
| 11.7: 1CV.4, 1CV.7 e 1CV.12 | Passam a depender da D-1C-9 (c), com migração |
| MVP-1A, princípio 6, 7 e T13: um botão para gerar | Antes de gerar, a oferta tem de estar aprovada |
| MVP-1A, 2.2: `contexto_geracao` com preço, quantidade e promessa | Passa a ser cumprido e guarda também a aprovação usada. Hoje não é cumprido (11.1, n.º 10) |
| MVP-1A, 3.2: condições para criar e aprovar versões | Mais uma condição: oferta aprovada e atual |
| Integridade, 7.4: `decidir_entregavel` | Mais uma verificação ao aprovar; as permissões ficam iguais |
| Integridade, 6.2: matriz de permissões | Funções novas só para `service_role`. `decidir_entregavel` continua a única exceção |
| MVP-1A, 7 (n.º 8) e T10: textos por modelos sem alterações | Só muda com decisão própria (12.8, D-1C-11) |

A regra do PRD-MVP 5.4 não muda: CPA máximo < 1.000 Kz e risco de políticas do suplemento continuam a ser avisos.

### 12.7 Ressalvas técnicas e riscos residuais

| # | Ressalva | Tratamento proposto | O que fica por resolver |
|---|---|---|---|
| R1 | Um texto antigo pode ser aprovado depois de a oferta mudar | I9 e migração 2 | Textos já aprovados são imutáveis: ficam no histórico e a interface tem de avisar |
| R2 | `decidir_entregavel` aceita chamadas diretas com a sessão do utilizador | Verificação dentro da função, só ao aprovar; rejeitar continua possível | O intervalo entre as migrações (12.5) |
| R3 | Comparar e gravar em momentos diferentes deixa passar uma alteração simultânea | Comparação na mesma transação, com bloqueio por ordem fixa: produto, oferta, texto. `decidir_entregavel` hoje só bloqueia o texto | A data não pode ser comparada em milissegundos: a aplicação perde precisão ao convertê-la |
| R4 | "Entrega rápida", "Acesso imediato depois do pagamento" e "Respondemos rápido" estão escritos nos modelos (`copy.ts`) sem confirmação | Tratá-los como afirmações B ou retirá-los | Decisão D-1C-11. São criados no navegador: o servidor não impede a cópia |
| R5 | A importação grava ofertas e produtos diretamente na base | Uma importação nunca traz aprovações; I7 deteta as alterações | Validar também os textos importados, que entram como rascunho |
| R6 | O painel mostra botões para copiar textos da IA reprovados ou por aprovar | Copiar só textos aprovados e atuais | Precisa de autorização: altera a MVP-1B |
| R7 | Apagar uma oferta apagaria o histórico dela | Nenhum até haver decisão (12.8) | Perda da prova do que foi confirmado |
| R8 | O reconhecimento automático falha nos dois sentidos (11.1) | Mostrar todos os campos na revisão | Um utilizador que confirma sem ler continua a ser possível |
| R9 | Um bloqueio errado trava uma frase legítima (7 de 18 factos confirmados tiveram aviso indevido na R04) | Reescrever a frase; não há botão para ignorar | Pode cansar o utilizador: medir na 1C4 |
| R10 | A base não repete as regras em TypeScript | A base verifica a estrutura, os estados e as fontes | A classificação depende do servidor |

### 12.8 Impactos, custos e decisões

**MVP-1B:** geração, correção e nova tentativa exigem a oferta aprovada, com recusa antes da reserva ($0). "Corrigir" verifica antes de gravar a decisão. Um texto sem instantâneo não pode ser aprovado depois da migração 2; é preciso gerar outro. O Revisor só passa a receber as confirmações com a D-1C-12.

**VendaFlow Brain e roadmap:** as fases, os 9 departamentos, os 21 agentes e a evolução comercial do PRD-V2 ficam iguais.
- O PRD-V2 já pede uma "oferta aprovada" ao Copywriter de Conteúdo, ao Copywriter de Conversa e ao Designer de Página (4.2). A D-1C-7 define o que isso significa.
- Os agentes seguintes podem ler a mesma oferta aprovada, com as fontes, em vez de cada um voltar a interpretar o texto.
- Confirmar uma afirmação não cria um tipo novo de validação (6.3) e nunca conta como validação comercial.

**Custo e complexidade:**

| Parte | Custo de IA | Complexidade |
|---|---|---|
| Rever e aprovar | $0 | Média: rota e interface novas |
| Migração 1 | $0 | Média: segue o modelo de `decisoes_entregaveis` |
| Migração 2 | $0 | **Alta:** muda duas funções em uso em produção |
| Revisor com confirmações (D-1C-12) | Um pouco mais por geração; por medir | Média |

Os limites continuam $0,50 / $5 / $30. Para o utilizador, o custo é mais um passo antes de gerar.

**Dependências:** decisão do proprietário; acesso à base de testes com as 10 migrações e o RLS verificados; cópia de segurança da produção confirmada antes de qualquer migração (NÃO VERIFICADA).

**Decisões pedidas ao proprietário (POR APROVAR):**

| # | Proposta |
|---|---|
| D-1C-7 | b: guardar é rascunho; rever e aprovar são atos próprios |
| D-1C-8 | b: três níveis, com a definição da 12.3 |
| D-1C-9 | **c:** histórico próprio, com duas migrações |

**Continuam pendentes:**

| Decisão | O que a D-1C-9 (c) mudaria |
|---|---|
| D-1C-10 (ofertas escritas à mão) | Sem ela, falta definir se I4 se aplica a todas as ofertas |
| D-1C-11 (textos por modelos) | A opção b passa a ser possível, porque já há registo da aprovação |
| D-1C-12 (Revisor) | As confirmações passam a existir na base |
| D-1C-13 (oferta alterada depois do texto) | I9 cobre os textos por aprovar; falta decidir os já aprovados |
| D-1C-14 (critério 1C1.3) | Nada |
| Retenção do histórico | Apagar com a oferta, ou impedir apagar ofertas aprovadas e arquivá-las |
| Revisão incompleta | Guardar o progresso, ou perdê-lo ao fechar a página |

**Fica para depois:** ficheiros de prova, prova reutilizável por produto, registo do agente que escreveu cada afirmação e verificação independente das fontes.

## 13. Deliberação formal — D-1C-7, D-1C-8 e D-1C-9

> Data da deliberação: **27/12/2026**. Estado: **APROVADAS PELO PROPRIETÁRIO**, por aprovação expressa, depois das auditorias D03 a D07. A aprovação inclui as quatro salvaguardas da 13.5.
> **O que esta aprovação não autoriza:** código, migrações, SQL, alterações à MVP-1B, 1C2, 1C3, commit, push ou publicação. Cada uma exige um Micro-PRD e uma autorização próprios.
> **Leitura do documento:** as secções 1 a 12 ficam intactas, como histórico. Onde disserem outra coisa sobre D-1C-7, D-1C-8 e D-1C-9 ("por aprovar", "guardar é a aprovação", recomendação b), vale esta secção. O detalhe técnico da secção 12 (invariantes, campos e critérios) é a referência de trabalho; confirma-se no Micro-PRD de cada migração.
> **Enquanto não houver implementação, a aplicação funciona como antes:** as regras abaixo ainda não protegem ninguém.

### 13.1 D-1C-7: guardar não é aprovar — APROVADA

1. Guardar cria um rascunho.
2. Rever afirmações é um ato próprio.
3. Aprovar a oferta exige uma decisão explícita.
4. Aprovar a oferta não autoriza publicação.
5. Importar uma oferta não a aprova.
6. Alterações materiais exigem reavaliação.

**Decisão substituída:** a regra "Guardar é a aprovação" (secção 1, aprovada a 27/12/2026) deixa de valer como contrato. O texto original fica na secção 1, como histórico.

### 13.2 D-1C-8: três níveis de validação — APROVADA

| Nível | Aplica-se a | Guardar rascunho | Aprovar a oferta |
|---|---|---|---|
| **1. Aviso** (nível A da 12.3) | Informação que exige atenção | Permitido | Permitido |
| **2. Confirmação obrigatória** (nível B) | Compromissos comerciais, que exigem declaração explícita do proprietário | Permitido | Impedido enquanto faltar a declaração |
| **3. Bloqueio** (nível C) | Os seis casos abaixo | Permitido | Impedido enquanto não estiver resolvido |

Casos de bloqueio:
1. Falta de evidência obrigatória.
2. Contradição com dados confirmados.
3. Testemunho sem fonte.
4. Estatística sem suporte.
5. Autoridade ou certificação sem fonte.
6. Alegação objetiva de liderança comercial sem suporte ("a mais vendida de Luanda").

Regras:
- O utilizador pode sempre corrigir ou retirar a afirmação.
- A confirmação humana não equivale a verificação independente.
- A ausência de avisos não comprova que o conteúdo é verdadeiro.
- Confirmar afirmações não exige novas chamadas pagas à IA.

### 13.3 D-1C-9: histórico independente de atos — APROVADA (alternativa C mínima)

Estrutura futura, com o nome provisório **`atos_oferta`**. Tem de suportar: revisões, confirmações humanas, aprovações, identificação do utilizador, associação à oferta, fontes declaradas, histórico de decisões, instantâneo dos dados comerciais, identificação da versão, datas geradas pelo servidor, idempotência e rastreabilidade.

- A confirmação comercial **não depende** de gerar textos com IA.
- `contexto_geracao` continua a guardar o contexto de cada geração. **Não pode ser a única persistência da aprovação.**

### 13.4 Duas migrações — ESTRATÉGIA APROVADA

| Migração | Conteúdo | Condição |
|---|---|---|
| **1. Aditiva** | Acrescenta a estrutura de revisão e aprovação, sem alterar o que existe | Micro-PRD, testes e autorização próprios |
| **2. Ativação** | Ativa os bloqueios ao gerar e ao aprovar textos | O mesmo, e só depois da integração completa do servidor e da interface |

Aprovar a estratégia **não autoriza criar nem executar** nenhuma das duas.

### 13.5 Salvaguardas aprovadas

**Salvaguarda 1 — Textos desatualizados**
- Os textos dependem da versão comercial aprovada da oferta.
- Uma alteração material retira ao texto a condição de material atual.
- Os textos históricos continuam disponíveis para auditoria.
- Um texto desatualizado não pode receber nova aprovação.
- A proteção tem de existir no servidor **e** na base de dados. As alterações a `decidir_entregavel` serão avaliadas em etapa própria.

**Salvaguarda 2 — Histórico comercial**
- O histórico é rastreável e imutável, e preserva as aprovações relevantes.
- Evidências comerciais importantes não são eliminadas automaticamente.
- Para ofertas com aprovações, prefere-se o arquivamento lógico.
- **Por especificar antes da implementação:** retenção, prazos e eliminação. Nenhuma política fica definida aqui.

**Salvaguarda 3 — Textos por modelos**
- A validação abrange ofertas manuais, ofertas propostas pela IA, textos por modelos, textos gerados por IA, mensagens de WhatsApp e materiais reutilizados.
- Compromissos automáticos não confirmados são removidos ou sujeitos a confirmação.
- Copiar tem de respeitar o estado de aprovação e a atualidade do material.

**Salvaguarda 4 — Testes isolados**
- Testes: `vendaflow-testes` (`xgslodqvuzpithhmpnwg`). Produção: `dfoxwpntwqrhnlppjzjp`.
- Cada alteração é preparada localmente e validada em testes: RLS e permissões, integridade financeira, regressões e rollback.
- Qualquer ação em produção exige autorização separada.

### 13.6 Contratos anteriores afetados

Os documentos abaixo **não foram alterados**. Têm de ser harmonizados antes de o código correspondente mudar.

| Contrato | Efeito da deliberação |
|---|---|
| Secção 1: "Guardar é a aprovação" | Substituída pela D-1C-7 |
| D-1C-5 (a) e secção 10, limite 1: as regras assinalam, não bloqueiam | Completadas pela D-1C-8; a verificação continua sem IA |
| Secção 11.11: recomendação b da D-1C-9 | Substituída pela opção c |
| 1C5.2: guardar a oferta e gerar os textos | Rever e aprovar entram entre os dois passos |
| MVP-1A: princípio 6, 3.2, 7 e T13 | Gerar e aprovar textos passam a exigir a oferta aprovada e atual |
| MVP-1A: 7 (n.º 8) e T10, textos por modelos sem alterações | Em conflito com a salvaguarda 3; falta definir a forma (D-1C-11) |
| Integridade: 6.2 e 7.4 | Funções novas na matriz; verificação adicional ao aprovar textos |

O PRD-V2 não muda: fases, 9 departamentos, 21 agentes, inteligência e pesquisa de produtos, espião comercial, ofertas, anúncios, monitorização, colaboração entre agentes e VendaFlow Brain. As regras desta secção reforçam a segurança transversal do sistema.

### 13.7 Reconciliação das evidências D05

**Classificação: VERIFICAÇÕES MANUAIS COMUNICADAS PELO PROPRIETÁRIO E ANALISADAS EXTERNAMENTE NO CHATGPT.** Não foram verificadas diretamente pelo Claude Code.

| Verificado no Supabase de testes | Resultado comunicado |
|---|---|
| Migrações | 10 |
| Tabelas públicas com RLS | 8 |
| Políticas | 20 |
| Funções privadas | 24 |
| Funções nos esquemas `public` e `privado` | 38 |

Foram também analisadas as permissões das tabelas, as definições das políticas RLS, as funções privilegiadas, as permissões dos esquemas e o código de `decidir_entregavel`.

- A linha "NÃO RECEBIDAS" da 12.1 descreve a situação na D06 e fica como histórico. Esta secção completa-a.
- Contagens iguais **não demonstram equivalência integral** entre testes e produção. Antes da migração 1, é preciso comparar as definições.

### 13.8 Pontos por harmonizar

As salvaguardas fixam o objetivo, não a solução. Nenhum destes pontos fica decidido aqui.

| # | Ponto | Porquê |
|---|---|---|
| H1 | Repor o conteúdo aprovado devolve a aprovação? | A invariante I7 (12.4) diz que sim; "alterações materiais exigem reavaliação" pode ler-se como não. Decidir antes da migração 1 |
| H2 | Termos de risco da Meta | São bloqueio na 11.3 e na 12.3, mas não estão nos seis casos aprovados (13.2). Até decisão, não contam como bloqueio aprovado |
| H3 | Apagar ofertas e produtos | Hoje a aplicação apaga-os e a base apaga em cascata as ofertas, os textos e as decisões. Contraria a salvaguarda 2. O arquivamento exige alterar `ofertas`, `produtos` ou a cascata, o que não estava na migração 1 descrita na 12.5 |
| H4 | Copiar textos por modelos | São criados no navegador: a interface pode condicionar o botão, mas ninguém impede a cópia manual |
| H5 | Textos já aprovados e textos sem instantâneo | Definir o que a interface mostra e se a cópia fica bloqueada (D-1C-13) |

### 13.9 Limitações técnicas

1. A classificação automática falha nos dois sentidos (11.1). Por isso, a revisão mostra todos os campos.
2. O sistema regista a fonte declarada; não confirma se é verdadeira.
3. A base verifica a estrutura e os estados, mas não repete as regras escritas em TypeScript.
4. Entre as duas migrações, a base ainda aceita a chamada direta a `decidir_entregavel`, como hoje.
5. A publicação é feita fora da aplicação, que não a pode impedir.

### 13.10 Estado depois da deliberação

| Item | Estado |
|---|---|
| D-1C-7, D-1C-8 e D-1C-9 | **APROVADAS**, por implementar |
| Salvaguardas 1 a 4 | **APROVADAS**, por implementar |
| D-1C-10 (ofertas escritas à mão) | PENDENTE. A salvaguarda 3 já as abrange; falta a forma |
| D-1C-11 (textos por modelos) | PENDENTE. A opção "como hoje" deixa de ser compatível com a salvaguarda 3 |
| D-1C-12 (Revisor) | PENDENTE |
| D-1C-13 (oferta alterada depois do texto) | PENDENTE. A salvaguarda 1 impede novas aprovações; falta tratar os já aprovados |
| D-1C-14 (critério 1C1.3) | PENDENTE |
| Retenção do histórico e revisão incompleta | PENDENTES |
| Pontos H1 a H5 | PENDENTES |
| MVP-1C1 | **AINDA NÃO APROVADA** |
| MVP-1C2 e MVP-1C3 | **NÃO AUTORIZADAS** |
| Migrações 1 e 2 | **NÃO AUTORIZADAS** |
| Cópia de segurança da produção | NÃO VERIFICADA |

## 14. Proposta de harmonização H1, H2 e H3

> Estado: **PROPOSTA — AGUARDA APROVAÇÃO FORMAL DO PROPRIETÁRIO** (MVP-1C-D10, 27/12/2026). As recomendações são técnicas e não valem como aprovação.
> As secções 1 a 13 ficam intactas. Até haver deliberação, H1, H2 e H3 continuam pendentes e nenhuma migração está autorizada. Esta secção não contém SQL.

### 14.1 H1: repor o conteúdo aprovado devolve a aprovação?

**Conflito:** a invariante I7 (12.4) devolve a aprovação quando o conteúdo volta a ser igual. A D-1C-7 (13.1, n.º 6) exige reavaliação depois de uma alteração material.

| Opção | Consequência |
|---|---|
| a) Comparar só o conteúdo (I7) | Mais simples. Mudar e repor devolve a aprovação sem nenhum ato |
| **b) Cada alteração material gasta a aprovação** (recomendada) | Mudar e repor exige um ato novo. O histórico mostra sempre quem aprovou o quê, e quando |
| c) Qualquer gravação gasta a aprovação | Mais rígida: até corrigir o número de WhatsApp obrigaria a aprovar de novo |

**Proposta (b):**
1. Uma alteração material retira a aprovação da oferta.
2. Repor o texto anterior **não** a restaura. É preciso um novo ato de aprovação.
3. Os atos anteriores ficam no histórico, sem alterações.
4. Guardar sem mudar nada, ou mudar só campos não materiais, mantém a aprovação.
5. Na nova revisão, as afirmações que não mudaram aparecem já confirmadas, com a fonte e a data de origem. Só as alteradas voltam a pendente (11.4, regra 4).

| | Campos |
|---|---|
| **Materiais na oferta** | Produto associado, nome, ângulo, headline, promessa, bónus, garantia, preço, quantidade, pagamento na entrega, objeções, mensagem de WhatsApp |
| **Materiais no produto** | Nome, tipo, público, promessa, provas, restrições e **preço de venda** (é a referência de um desconto) |
| **Não materiais** | Número de WhatsApp, nicho, ligação da fonte, estado, avaliação e datas |
| **Não materiais, mas verificados** | Custos, comissão e taxa de entrega: a margem é recalculada ao aprovar e ao gerar |

O produto associado e o preço de venda não estavam na lista da 12.4: são acrescentos desta proposta. Uma alteração material no produto retira a aprovação a **todas** as suas ofertas.

**Consequência técnica:** comparar o conteúdo atual com o aprovado **não deteta** "mudou e voltou", porque o navegador grava diretamente em `ofertas` e `produtos`. A opção b exige um **contador de versão comercial** nas duas tabelas, aumentado pela própria base e protegido contra escrita do navegador. A aprovação guarda os dois contadores e o instantâneo.

**Ponto a confirmar (H1.1):** um texto já gerado volta a servir depois de se aprovar de novo o mesmo conteúdo? Recomendação: **sim**, se o instantâneo do texto for igual ao da aprovação em vigor. Evita pagar outra geração (~$0,08) por um texto igual.

| # | Critério | Evidência |
|---|---|---|
| H1-1 | Mudar um campo material e repô-lo deixa a oferta sem aprovação | SQL |
| H1-2 | Guardar sem alterações, ou mudar só o número de WhatsApp, mantém a aprovação | SQL |
| H1-3 | O navegador não consegue escrever nem repor o contador | SQL |
| H1-4 | Uma alteração por formulário, importação ou chamada direta tem o mesmo efeito | `vitest` + SQL |

### 14.2 H2: termos de risco da Meta

**Conflito:** a 11.3 e a 12.3 tratam o termo de risco como bloqueio; os seis casos aprovados na 13.2 não o incluem. Além disso, a deteção atual (`politicas-meta.ts`) procura expressões e não percebe o contexto.

**Teste feito nesta etapa** (14 frases escolhidas para encontrar falhas; não medem a taxa de erro real):

| Grupo | Exemplos | Detetadas |
|---|---|---|
| Uso legítimo | "Não indicado para pessoas com diabetes", "O tempo de cura da cola é de 24 horas", "Lave antes e depois de usar" | **5 de 5 (aviso indevido)** |
| Alegação arriscada, com palavras da lista | "Cura a diabetes em 30 dias", "Perca 10 kg em 2 semanas" | 5 de 5 |
| Alegação arriscada, com outras palavras | "Substitui a insulina", "Controla o açúcar no sangue", "Acaba com as dores nas articulações" | **0 de 4** |

Bloquear por palavra travaria avisos de segurança corretos e deixaria passar alegações perigosas.

| Opção | Consequência |
|---|---|
| a) Só aviso, como no formulário atual | Não trava alegações proibidas |
| b) Bloquear qualquer termo da lista | Trava o uso legítimo, incluindo avisos de saúde |
| **c) Classificar pelo contexto, com o utilizador a declarar o sentido** (recomendada) | Mais um passo nos termos ambíguos. Continua sem IA e sem custo |

**Proposta (c):**

| Nível | Quando | Exemplo | Saída |
|---|---|---|---|
| **1. Aviso** | O termo não faz uma alegação sobre saúde, corpo, dinheiro ou resultado | "O tempo de cura da cola" | Não trava |
| **2. Confirmação** | Termo ambíguo, ou qualquer efeito no corpo atribuído a um suplemento | "Não indicado para pessoas com diabetes" | O utilizador escolhe o sentido: aviso de segurança, uso normal ou alegação de efeito |
| **3. Bloqueio** | Alegação proibida pela sua natureza | "Cura a diabetes", "Perca 10 kg em 2 semanas", "Resultados garantidos", "Ganhe dinheiro rápido" | Corrigir ou retirar; uma fonte não resolve |
| **3. Bloqueio** | Alegação de efeito sem o suporte obrigatório | "Sem efeitos secundários" | Fonte e data, corrigir ou retirar |

Regras:
1. Um termo ambíguo começa em **confirmação**, nunca em aviso. Só desce depois de o utilizador declarar o sentido, que fica registado.
2. Se o utilizador escolher "alegação de efeito", passa a bloqueio até haver suporte. Tratar, curar ou prevenir doenças é sempre proibido.
3. As combinações inequívocas (quilos com prazo, resultado garantido, dinheiro fácil) bloqueiam logo.
4. A revisão mostra todos os campos, porque há alegações que as regras não apanham.
5. A interface diz: "Estas regras reduzem o risco. **Não garantem a aprovação da Meta.**"

**Efeito na deliberação:** acrescenta um **sétimo caso de bloqueio** à 13.2, "alegação proibida pela sua natureza". Só com aprovação expressa.

**Conflito com o Revisor (MVP-1B):** a sua primeira camada reprova qualquer termo da lista. Uma oferta aprovada com "Não indicado para pessoas com diabetes" podia gerar textos sempre reprovados, a ~$0,08 cada. O Revisor precisa da mesma classificação (D-1C-12), antes ou ao mesmo tempo que a migração 2.

**Por confirmar:** as categorias vêm do código atual. Não foram comparadas nesta etapa com as políticas em vigor da Meta (NÃO VERIFICADO); é preciso fazê-lo, com data, antes de implementar.

| # | Critério | Evidência |
|---|---|---|
| H2-1 | As 14 frases do teste ficam numa tabela de casos com o nível esperado; 0 usos legítimos bloqueados sem saída | `vitest` |
| H2-2 | Um termo ambíguo sem sentido declarado impede a aprovação | `vitest` + SQL |
| H2-3 | Uma alegação proibida não é aceite, mesmo com fonte | `vitest` |
| H2-4 | O sentido declarado fica no ato, com utilizador e data | SQL |
| H2-5 | A classificação faz 0 chamadas à IA | `vitest` |
| H2-6 | A mesma frase tem o mesmo nível na oferta e na primeira camada do Revisor | `vitest` |

### 14.3 H3: apagar ou arquivar ofertas e produtos

**Situação atual (CONFIRMADO nas migrações e no código):**

| Ao apagar | A base apaga também | Fica |
|---|---|---|
| Produto | Ofertas, textos e decisões | Execuções e custos |
| Oferta | Textos e decisões | Execuções e custos |
| Conta de utilizador | Produtos, ofertas, textos, decisões, preferências e marcas | Efeito nas execuções com eventos: NÃO VERIFICADO |

- O navegador apaga diretamente (`apagarProduto`, `apagarOferta`), com permissão de DELETE.
- As decisões estão protegidas contra alteração, mas **não contra a cascata**.
- `execucoes.entregavel_id` não tem chave estrangeira: as execuções guardam o id de um texto que já não existe.

| Opção | Consequência |
|---|---|
| a) Manter a cascata | Contraria a salvaguarda 2 |
| b) Atos sem ligação à oferta, que sobrevivem à eliminação | Guarda a prova, mas sem a oferta e os textos a que se refere |
| **c) Arquivar, e a base recusar apagar o que tem atos comerciais** (recomendada) | Mais alterações: as duas tabelas, a interface e a importação |

**Proposta (c):**
1. **Arquivar** é comercial e reversível: tira o registo do uso, sem apagar nada.
2. **Apagar** só é possível sem atos comerciais, por exemplo num registo criado por engano. Com atos, a base recusa, e a interface oferece "Arquivar".
3. **Eliminar definitivamente** é outra operação, excecional, com pedido expresso e autorização própria. Fica fora da migração 1.

| Registo arquivado | Comportamento proposto |
|---|---|
| Listas e painel | Escondido; visível no filtro "Arquivados" |
| Editar, gerar, aprovar, copiar, abrir WhatsApp | Não permitido |
| Histórico, textos e decisões | Só leitura |
| Geração em curso | Arquivar é recusado até terminar ou ser interrompida |
| Produto arquivado | As ofertas ficam indisponíveis, sem se alterar cada uma |
| Restaurar | Volta como rascunho e exige nova aprovação: preços e condições podem ter mudado |
| Importar um ficheiro antigo | Não restaura nem altera um registo arquivado; a interface informa |

**Risco escondido na importação:** se a aplicação deixar de ler os arquivados, a importação trata-os como novos e grava por cima deles. Tem de continuar a lê-los para os poder ignorar.

**RLS:** as políticas de `produtos` e `ofertas` não precisam de mudar. Esconder os arquivados é uma regra da aplicação, não de segurança. A tabela de atos acrescenta uma política de leitura do dono; as verificações que contam 20 políticas passam a esperar outro número.

**Dados pessoais:** provas e fontes podem conter nomes ou contactos de clientes. Um histórico imutável dificulta apagá-los. Recomendação: registar uma referência à prova, e não os dados da pessoa. As obrigações legais aplicáveis em Angola estão NÃO VERIFICADAS e devem ser confirmadas com um jurista antes de fixar a retenção.

**Pontos a confirmar:**
- **H3.1:** uma revisão sem aprovação também impede apagar? Recomendação: **sim**, porque é mais simples e guarda as fontes declaradas.
- **H3.2:** e os textos e decisões que existem sem atos (dados anteriores à migração)? Recomendação: impedir apagar se houver uma decisão registada, mas só na migração 2, porque muda o comportamento atual.

| # | Critério | Evidência |
|---|---|---|
| H3-1 | Apagar uma oferta com atos, ou o seu produto, é recusado pela base e nada se perde | SQL |
| H3-2 | Apagar uma oferta sem atos funciona como hoje | SQL + browser |
| H3-3 | Um registo arquivado não aceita edição, geração nem aprovação, mesmo por chamada direta | SQL |
| H3-4 | Importar um ficheiro com um registo arquivado não o altera | `vitest` |
| H3-5 | Restaurar deixa a oferta sem aprovação | SQL |
| H3-6 | Apagar uma conta de testes tem um resultado definido e testado | SQL, só em testes |

### 14.4 Impactos

| Área | Impacto |
|---|---|
| D-1C-7 | H1 (b) concretiza a regra da reavaliação. A segunda frase da I7 deixaria de valer |
| D-1C-8 | H2 (c) acrescenta o sétimo caso de bloqueio e o sentido declarado |
| D-1C-9 | O ato guarda também os contadores de versão e o sentido declarado |
| Salvaguarda 1 | Reforçada: o texto depende da aprovação em vigor, e não de uma coincidência de conteúdo |
| Salvaguarda 2 | H3 (c) dá-lhe proteção na base. A retenção continua por decidir |
| Salvaguarda 3 | As regras de H2 aplicam-se também aos textos por modelos |
| Salvaguarda 4 | Mais casos para testar: contadores, arquivo, importação e eliminação de conta |
| MVP-1B | `criar_versao_entregavel` recusa ofertas sem aprovação em vigor ou arquivadas. A primeira camada do Revisor muda (H2) |
| `decidir_entregavel` | Ao aprovar, verifica a aprovação em vigor, o instantâneo e se a oferta ou o produto estão arquivados. Rejeitar continua possível. As permissões não mudam |
| VendaFlow Brain | Arquivados não alimentam novas gerações, mas continuam disponíveis como histórico e aprendizagem. Fases, departamentos e agentes iguais |
| Histórico de aprovação | Nenhum ato é apagado ou reescrito; uma aprovação gasta continua visível, com a data |

### 14.5 Efeito nas migrações

| Elemento | Migração |
|---|---|
| Tabela de atos, funções e RLS (12.5) | 1 |
| Contador de versão comercial em `ofertas` e `produtos` (H1) | 1 |
| Marca de arquivado em `ofertas` e `produtos` (H3) | 1 |
| Ligação dos atos à oferta, que impede apagar (H3) | 1; só tem efeito quando houver atos |
| Verificações ao gerar e ao aprovar, incluindo arquivados | 2 |
| Impedir editar arquivados e apagar o que tem decisões antigas | 2 |

**A migração 1 deixa de ser só uma tabela nova:** passa a acrescentar colunas e uma regra automática a `ofertas` e `produtos`. Continua sem mudar o que o utilizador vê, mas o risco sobe, porque são as tabelas centrais da aplicação.

Dependências:
1. Antes de gravar o primeiro ato, a interface tem de ter "Arquivar" e uma mensagem clara; senão, "Apagar" passa a dar um erro técnico.
2. A ligação que impede apagar pode também impedir a eliminação de uma conta. É uma HIPÓTESE a testar.
3. Repor uma versão anterior do código faria reaparecer os arquivados como ativos. A reversão tem de prever este caso.
4. A exportação em JSON (v2) não tem a marca de arquivado. Falta decidir se os exclui ou se o formato muda.

### 14.6 Riscos residuais

| # | Risco | Tratamento |
|---|---|---|
| 1 | Aprovar de novo sem ler, por cansaço | Mostrar só o que mudou em destaque. Não elimina o risco |
| 2 | Mudar o produto retira a aprovação a todas as ofertas | Avisar antes de guardar, com o número de ofertas afetadas |
| 3 | O utilizador declara um sentido errado para contornar um bloqueio | Fica registado com nome e data; o sistema não o impede |
| 4 | Alegações com palavras fora da lista (0 de 4 no teste) | Revisão de todos os campos; alargar a lista não resolve a causa |
| 5 | As políticas da Meta mudam | Guardar a versão das regras em cada ato e revê-las com data |
| 6 | O histórico cresce sem limite | Impacto baixo com um só utilizador; decidir com a retenção |

### 14.7 Decisões pedidas ao proprietário (POR APROVAR)

| # | Recomendação |
|---|---|
| H1 | b: cada alteração material gasta a aprovação; repor não a restaura |
| H1.1 | Um texto igual volta a servir depois da nova aprovação |
| H2 | c: classificação pelo contexto, com o sétimo caso de bloqueio |
| H3 | c: arquivar; a base recusa apagar o que tem atos comerciais |
| H3.1 | Uma revisão sem aprovação também impede apagar |
| H3.2 | Decisões antigas também impedem apagar, a partir da migração 2 |

Continuam pendentes H4, H5, D-1C-10 a D-1C-14, a retenção do histórico e a revisão incompleta. A MVP-1C1 continua não aprovada; a MVP-1C2, a MVP-1C3 e as duas migrações continuam não autorizadas.

## 15. Deliberação formal — H1, H1.1, H2, H3, H3.1 e H3.2

> **DATA:** 27/12/2026. **ESTADO: APROVADAS PELO PROPRIETÁRIO**, por aprovação expressa, com os limites técnicos indicados abaixo.
> **A aprovação é arquitetural.** Não autoriza código, SQL, migrações, RLS, commit, push, publicação, 1C2 nem 1C3. Cada um exige Micro-PRD e autorização próprios.
> **Leitura do documento:** as secções 1 a 14 ficam intactas, como histórico. Onde a contradigam, prevalece esta secção. O restante detalhe da secção 14 é referência de trabalho, a confirmar no Micro-PRD de cada migração.
> **Enquanto não houver implementação, a aplicação funciona como antes.**

### 15.1 H1: alteração material invalida a aprovação — APROVADA

1. Toda a alteração material invalida a aprovação comercial existente.
2. A sequência A → B → A **não** restaura a aprovação. É preciso um novo ato.
3. Gravar sem alterar nada, ou alterar só campos não materiais, não invalida.
4. O histórico anterior permanece.

**Limite técnico:** a validação não pode depender só de comparar o conteúdo atual. Exige um **contador de revisão material**, persistido e controlado pela base de dados, que avança apenas com alterações materiais.

**Âmbito material:** preço comercial relevante, promessa, garantia, quantidade, condições de entrega, produto associado, preço de venda do produto e outras condições que alterem a promessa comercial. A distinção entre campos materiais e não materiais segue a 12.4 e a 14.1.

### 15.2 H1.1: reutilizar um texto idêntico — APROVADA

Um texto idêntico pode voltar a ser usado depois de uma nova aprovação comercial válida, se **todas** estas condições se cumprirem:
1. A oferta atual foi novamente aprovada, com um novo ato registado.
2. A versão material atual está identificada.
3. Não há bloqueios comerciais.
4. O texto é compatível com os dados atuais.
5. A validade do parecer do Revisor está confirmada, conforme o contrato.

A aprovação histórica não é restaurada: o ato antigo continua histórico. **Reutilizar o conteúdo não é reutilizar automaticamente a aprovação.**

### 15.3 H2: classificação pelo contexto — APROVADA

| Nível | Aplica-se a |
|---|---|
| **1. Aviso** | Termos sensíveis que exigem atenção, sem alegação necessariamente proibida |
| **2. Confirmação humana** | Afirmações ambíguas: exigem esclarecer o significado e uma declaração explícita |
| **3. Bloqueio** | Afirmações incompatíveis com restrições aplicáveis, contraditórias ou sem a evidência obrigatória |

**Sétimo caso de bloqueio** (junta-se aos seis da 13.2): alegação incompatível com as regras aplicáveis à plataforma de anúncios, **quando a incompatibilidade estiver fundamentada e identificada**. Substitui a redação "proibida pela sua natureza" da 14.2.

A classificação distingue: negação legítima, advertência de segurança, alegação terapêutica, promessa de resultado, testemunho, comparação comercial, afirmação estatística e expressão ambígua.

**Limites técnicos:**
- Uma palavra isolada não é prova suficiente de infração.
- A confirmação humana não transforma uma afirmação proibida em permitida.
- A ferramenta não garante a aprovação de anúncios pela Meta, e a interface não o pode sugerir.
- As políticas oficiais da Meta têm de ser verificadas antes da implementação (NÃO VERIFICADO).

### 15.4 H3: arquivamento lógico — APROVADA

Aplica-se a produtos e ofertas com histórico comercial protegido. O arquivamento:
1. preserva as relações históricas, as decisões anteriores e a rastreabilidade;
2. impede novas utilizações comerciais e novas gerações;
3. não restaura aprovações antigas.

A eliminação comum é bloqueada quando existir histórico comercial protegido.

**Salvaguarda operacional:** o bloqueio só pode ser ativado quando a interface já tiver uma alternativa funcional de arquivamento. A migração aditiva não ativa bloqueios antes dessa condição.

**A avaliar antes de implementar:** chaves estrangeiras, eliminação em cascata, consultas, RLS, exclusão de contas, retenção e eliminação definitiva autorizada. **A política de retenção não está aprovada.**

### 15.5 H3.1: uma revisão registada é histórico protegido — APROVADA

| Situação | Histórico protegido? |
|---|---|
| Rascunho não revisto | Não |
| Revisão iniciada mas não persistida | Não: não existe registo na base |
| Revisão formalmente registada, sem aprovação | **Sim** |
| Aprovação comercial concluída | **Sim** |

A falta de aprovação não autoriza a eliminação comum. O produto e a oferta relacionados preservam a rastreabilidade. A gravação e a retenção de revisões incompletas continuam pendentes.

### 15.6 H3.2: decisões históricas anteriores — APROVADA

As decisões já existentes também ficam protegidas contra a eliminação comum. **A ativação depende da validação da migração 2.**

**Limites técnicos:**
- Preservar os registos existentes, sem reescrever aprovações antigas.
- Não gerar atos retroativos fictícios: uma oferta antiga sem ato fica sem ato.
- Verificar relações e integridade; testar a eliminação e a exclusão de contas.
- A proteção **não autoriza retenção ilimitada de dados pessoais**. A eliminação definitiva terá procedimento próprio e controlado, segundo os requisitos legais aplicáveis.

### 15.7 Contratos afetados

Os textos originais não foram alterados. Os outros documentos têm de ser harmonizados antes de o código correspondente mudar.

| Contrato | Efeito |
|---|---|
| D-1C-7 | H1 define a reavaliação: por alteração, e não por conteúdo |
| D-1C-8 | Sete casos de bloqueio, em vez de seis; classificação pelo contexto |
| D-1C-9 | O ato guarda também a versão material e o significado declarado |
| Regra I7 (12.4) | "Repor o conteúdo aprovado volta a dá-la" **deixa de valer** |
| Regras I5 e I6 (12.4) | Comparar o instantâneo já não basta: conta também a versão material |
| Salvaguarda 1 | O texto depende da aprovação em vigor; H1.1 define quando pode voltar a servir |
| Salvaguarda 2 | Concretizada por H3, H3.1 e H3.2; a retenção continua aberta |
| Salvaguarda 3 | A classificação de H2 aplica-se também aos textos por modelos |
| Salvaguarda 4 | Mais testes: contador, arquivo, eliminação e exclusão de contas |
| MVP-1A, 3.2 e 3.3 | Mais condições para gerar e aprovar; a eliminação em cascata das versões deixa de ser aceite quando houver histórico protegido |
| MVP-1A, 2.1 e 7: camada 1 do Revisor | Reprova por termo; tem de passar a usar a classificação de H2 (D-1C-12) |
| MVP-1B, contexto de geração | Guarda também a versão material e a aprovação usadas |
| Integridade, 7.4: `decidir_entregavel` | Ao aprovar, verifica a aprovação em vigor, a versão material e o arquivamento. As permissões não mudam |
| Integridade, 7.4: `decisoes_entregaveis` | A exceção da cascata terá de ser revista na migração 2 |
| VendaFlow Brain | Arquivados não alimentam novas gerações; continuam como histórico |

### 15.8 Separação entre migrações

A estratégia de duas migrações mantém-se. **Nenhuma está autorizada.** A ordem final depende de uma auditoria técnica futura.

| Migração 1: aditiva | Migração 2: ativação |
|---|---|
| Estrutura de atos comerciais | Validação comercial obrigatória |
| Contadores de revisão material | Bloqueios de aprovação |
| Campos de arquivamento | Verificação da versão material |
| Funções auxiliares necessárias | Proteção dos textos desatualizados |
| Políticas de segurança específicas | Proteção das decisões antigas e compatibilidade com o arquivamento |

A migração 1 não pode interromper funcionalidades atuais nem ativar bloqueios incompatíveis com a interface existente.

### 15.9 Pontos técnicos a resolver antes da migração 1

Resultam de cruzar a deliberação com o código. Nenhum fica decidido aqui.

| # | Ponto | Porquê |
|---|---|---|
| T1 | **Intervalo sem proteção** | Se os atos começarem a ser gravados antes de o bloqueio estar ativo, apagar a oferta apaga-os em cascata, contra H3.1. A 14.5 punha a ligação que impede apagar na migração 1; a 15.4 só a permite depois da interface. Alternativas: criar a ligação na migração 1 e não gravar atos até haver arquivamento, ou gravá-los só depois da migração 2 |
| T2 | **"Condições de entrega" não é um campo** | A oferta só tem o pagamento na entrega; prazo e zona aparecem apenas em texto livre. Alterar esses textos já conta como alteração material, mas uma condição que não esteja escrita não é detetada |
| T3 | **O sétimo caso depende das políticas da Meta** | Exige incompatibilidade fundamentada e identificada: regra, fonte e data. Até essa verificação, o caso não pode ser aplicado. Falta decidir o tratamento provisório dessas frases |
| T4 | **Textos aprovados e nova aprovação da oferta** | Um texto aprovado é imutável e não aceita outra decisão. Falta definir como se regista que voltou a servir (15.2) sem reutilizar automaticamente a aprovação antiga |
| T5 | **Validade do parecer do Revisor** | Falta definir quando caduca, por exemplo se as regras mudarem |

### 15.10 Riscos remanescentes

1. As regras ainda não protegem nada: apagar uma oferta ou um produto continua a apagar textos e decisões.
2. O contador e o arquivamento mexem em `ofertas` e `produtos`, as tabelas centrais da aplicação.
3. A classificação automática não apanha todas as alegações (0 de 4 com palavras fora da lista, 14.2). A revisão de todos os campos continua a ser necessária.
4. O utilizador pode declarar um significado errado; fica registado, mas não é impedido.
5. Provas e fontes podem conter dados pessoais, difíceis de apagar num histórico imutável.
6. O bloqueio de eliminação pode impedir a exclusão de contas: HIPÓTESE a testar.

### 15.11 Estado depois da deliberação

| Item | Estado |
|---|---|
| H1, H1.1, H2, H3, H3.1 e H3.2 | **APROVADAS**, por implementar |
| D-1C-7 a D-1C-9 e salvaguardas 1 a 4 | **APROVADAS**, por implementar |
| D-1C-10 a D-1C-14 | PENDENTES |
| H4 e H5 | PENDENTES |
| Pontos T1 a T5 | PENDENTES |
| Política de retenção, eliminação definitiva e revisões incompletas | PENDENTES |
| Políticas da Meta | NÃO VERIFICADO |
| Compatibilidade com a exclusão de contas | NÃO VERIFICADO |
| Cópia de segurança da produção | NÃO VERIFICADO |
| Testes funcionais de segurança | PENDENTES |
| MVP-1C1 | **NÃO APROVADA** |
| MVP-1C2 e MVP-1C3 | **NÃO AUTORIZADAS** |
| Migrações 1 e 2 | **NÃO AUTORIZADAS** |

O PRD-V2 não muda: fases, 9 departamentos, 21 agentes, VendaFlow Brain, investigação comercial, pesquisa de produtos, análise de concorrentes, ofertas, anúncios, monitorização e fluxo estratégico. As decisões reforçam a segurança transversal do sistema.

## 16. Auditoria de T1 — Integridade do histórico entre migrações

> Estado: **PROPOSTA — AGUARDA APROVAÇÃO FORMAL DO PROPRIETÁRIO** (MVP-1C-D14, 27/12/2026). **T1 não está resolvido.** T2 a T5 não são tratados aqui.
> As secções 1 a 15 ficam intactas. Esta secção não contém SQL e não autoriza nenhuma migração.
> **CONFIRMADO** = lido no código, nas migrações ou no catálogo de produção (consulta só de leitura a metadados, sem dados, 27/12/2026). **HIPÓTESE** = regra geral do PostgreSQL ou dedução, por testar neste projeto. A base de testes está NÃO VERIFICADA nesta etapa.

**Pergunta:** como preservar os atos comerciais da migração 1 enquanto a proteção contra eliminação não estiver ativa?

### 16.1 Relações e cascatas existentes (CONFIRMADO em produção)

| Tabela | Aponta para | Ao apagar o destino |
|---|---|---|
| `ofertas` | `produtos` | CASCADE |
| `entregaveis` | `produtos` e `ofertas` | CASCADE nas duas |
| `decisoes_entregaveis` | `entregaveis` | CASCADE |
| `entregaveis.execucao_id` | `execucoes` | SET NULL |
| `entregaveis.revisor_execucao_id` | `execucoes` | NO ACTION |
| `execucoes_eventos` | `execucoes` | NO ACTION |
| As 8 tabelas (`user_id`) | `auth.users` | CASCADE |

- **Relação indireta:** produto → ofertas → textos → decisões. Um só DELETE percorre os quatro níveis.
- **Sem chave estrangeira:** `execucoes.entregavel_id` (D-1B-9), `decisoes_entregaveis.preferencia_id` e `grupo_id`.
- **Imutabilidade parcial:** o trigger das decisões só atua em UPDATE; não trava a cascata.
- **Permissões:** `authenticated` tem DELETE em `produtos`, `ofertas`, `preferencias` e `marcas`. Não tem em `entregaveis` nem em `decisoes_entregaveis`, e mesmo assim a cascata apaga-os.

**Consequência:** retirar a permissão de DELETE e ativar o RLS numa tabela nova **não a protege** de uma ligação CASCADE.

### 16.2 Fluxos de eliminação atuais (CONFIRMADO no código)

| Fluxo | Onde | Tipo |
|---|---|---|
| Apagar produto | `apagarProduto`, `src/lib/use-produtos.ts:190` | Direto do navegador; o resto vai por cascata |
| Apagar oferta | `apagarOferta`, `src/lib/use-produtos.ts:243` | Direto do navegador; o resto vai por cascata |
| Limpar a cópia antiga do navegador | `apagarProdutosLocais` | Só `localStorage` |
| Excluir conta | Não existe na aplicação | Só pela consola do Supabase ou por SQL |
| Limpeza automática de dados | Não foi encontrada nenhuma | — |

**Erros:** `mensagemDeErro` (`src/lib/supabase/mapeamento.ts:166`) não conhece o código `23503`, de eliminação recusada. O utilizador veria "Erro inesperado:" seguido do texto técnico em inglês. A lista não perde o registo, porque só é atualizada depois de a base confirmar.

### 16.3 Avaliação da futura `atos_oferta`

**Efeito da regra de eliminação na ligação à oferta:**

| Regra | Apagar uma oferta com atos | Avaliação |
|---|---|---|
| CASCADE | Apaga os atos sem aviso | Contra H3.1 |
| SET NULL | Altera o ato e perde a ligação. Se houver trigger de imutabilidade, a eliminação falha com um erro confuso (HIPÓTESE, pelo mesmo motivo que levou à D-1B-9) | Contra a imutabilidade |
| RESTRICT | Recusa de imediato | Protege, mas pode impedir a exclusão da conta, porque não espera pelas outras cascatas (HIPÓTESE) |
| **NO ACTION** | Recusa no fim da operação | Protege. Deve permitir excluir a conta, se os atos forem apagados na mesma operação (HIPÓTESE a testar) |
| Sem ligação | Apaga a oferta; o ato fica | O ato sobrevive, mas pode ligar-se à oferta errada (16.4, B) |

**Restantes pontos:**
- **Produto:** o ato precisa também de ligação própria ao produto. A oferta pode mudar de produto, e então o produto original deixaria de estar protegido.
- **Utilizador:** a ligação a `auth.users` segue a regra das outras 8 tabelas (CASCADE), até haver política de retenção.
- **Instantâneo:** o ato guarda os dados comerciais completos da oferta e do produto. A ligação protege a existência; o instantâneo prova o conteúdo. São precisos os dois.
- **Imutabilidade:** ninguém tem INSERT, UPDATE nem DELETE diretos, e um trigger recusa UPDATE. **Não** deve haver trigger que recuse DELETE: impediria a exclusão da conta.
- **RLS:** o dono só lê os seus atos. As ações das chaves estrangeiras não passam pelo RLS, por isso a proteção tem de estar na ligação.
- **Dono da oferta:** a função que grava tem de confirmar que a oferta e o produto são do utilizador. Senão, um ato alheio podia impedir outra pessoa de apagar a sua oferta.

### 16.4 Comparação das alternativas

| | A. Ligações que impedem apagar, desde a migração 1 | B. Instantâneos sem ligação | C. Proteção faseada (CASCADE primeiro, bloqueio depois) |
|---|---|---|---|
| Integridade | Alta: garantida pela base | Média: o ato sobrevive sem a oferta e os textos | **Nula no intervalo** |
| Aplicação atual | Igual enquanto não houver atos; com atos, erro técnico | Igual | Igual |
| Risco de eliminação | Nenhum para o que tem atos | Oferta, textos e decisões perdem-se | Os atos perdem-se sem aviso |
| Arquivamento (H3) | Compatível: obriga a arquivar | Não protege a oferta, como H3 exige | Só depois da migração 2 |
| RLS | Uma política de leitura | Igual a A | Igual a A |
| Exclusão de contas | A testar | Os atos ficam órfãos se não houver ligação ao utilizador | Simples |
| Reverter | Simples sem atos; recusada com atos | Simples | Duas mudanças de estrutura |
| Depende da migração 2 | Não | Sim, para proteger a oferta | **Totalmente** |

**Problema grave da B:** o id da oferta é criado no navegador e vai no ficheiro exportado. Apagar uma oferta e importar esse ficheiro recria-a **com o mesmo id** (CONFIRMADO em `mesclarRegistos` e no `upsert`). Os atos antigos ficariam ligados à oferta recriada e podiam parecer uma aprovação válida, contra H1.

**A sozinha não chega:** assim que existir o primeiro ato, "Apagar" passa a dar um erro técnico, contra a salvaguarda operacional da 15.4.

### 16.5 O intervalo entre as migrações

| Pergunta | Resposta |
|---|---|
| Uma oferta recebe um ato antes da migração 2? | Com CASCADE, o ato fica desprotegido. Com NO ACTION, fica protegido desde a gravação |
| O utilizador tenta apagar essa oferta? | CASCADE: apaga tudo. NO ACTION: a base recusa e nada se perde |
| E se apagar o produto? | CASCADE: apaga tudo. NO ACTION: a operação inteira é recusada, incluindo as ofertas sem atos |
| Como evitar apagar o histórico? | A ligação que impede apagar nasce com a tabela, antes do primeiro ato |
| Como evitar um erro incompreensível? | Publicar antes a interface com "Arquivar" e a mensagem traduzida. Só depois permitir gravar atos |
| A migração 1 pode ser aditiva sem mudar comportamentos? | **Sim, se nenhum ato puder ser gravado.** Com zero atos, a ligação não recusa nada. O contador e o arquivamento mexem nas tabelas atuais, mas não no que o utilizador vê |
| É precisa uma etapa de compatibilidade? | **Sim**, entre a migração 1 e o primeiro ato |

### 16.6 Solução recomendada: A + instantâneo, com a gravação fechada

A base protege desde o início, e a **gravação de atos** só abre quando a interface estiver pronta.

| Passo | Conteúdo | Efeito para o utilizador |
|---|---|---|
| **1. Migração 1** | Tabela com NO ACTION para oferta e produto, instantâneo, contadores e campos de arquivamento. As funções que gravam atos ficam **sem permissão de execução** para qualquer papel da aplicação | Nenhum |
| **2. Compatibilidade** | Interface: "Arquivar", filtro de arquivados, mensagem para o `23503`, importação que respeita arquivados | Pode arquivar |
| **3. Abertura** | Dar a permissão de execução às funções. Só depois de o passo 2 estar publicado e verificado | Pode registar revisões. A partir daqui, o que tem atos não se apaga |
| **4. Migração 2** | Verificações ao gerar e aprovar; proteção das decisões antigas (H3.2) | Só gera e aprova com oferta aprovada |

**Porque a permissão, e não só o código:** se a função estivesse disponível, uma sessão ou o servidor podiam gravar atos antes de a interface estar pronta. A permissão fecha essa via na base e tem reversão simples.

**Mensagem proposta para a eliminação recusada:** "Esta oferta tem histórico comercial e não pode ser apagada. Pode arquivá-la."

**Compatibilidade com o aprovado:**

| Decisão | Resultado |
|---|---|
| H3 e salvaguarda 15.4 | Cumprida: a ligação existe na migração 1, mas só recusa alguma coisa depois do passo 3 |
| H3.1 | Cumprida: a revisão fica protegida desde que é gravada |
| H3.2 | Mantida na migração 2. Exceção positiva: se a oferta já tiver um ato, os seus textos e decisões também deixam de poder ser apagados |
| Duas migrações | Mantidas, **com um passo intermédio** de permissões, com autorização própria |
| Menor privilégio | Respeitado: nenhum papel escreve diretamente na tabela |

### 16.7 Impacto na MVP-1B

- **Passos 1 e 2:** nenhuma mudança em `criar_versao_entregavel`, `decidir_entregavel`, no Revisor nem nos custos.
- **Passo 3:** os textos e as decisões de ofertas com atos ficam protegidos. Os outros continuam a apagar-se em cascata até à migração 2.
- **Testes:** o caso "apagar o produto apaga as versões" (EBW, W9) continua válido sem atos. É preciso um caso novo com atos.
- **Limpeza dos testes de browser:** hoje apaga os produtos de teste. Com atos, essa limpeza passa a ser recusada e tem de ser adaptada.

### 16.8 Critérios verificáveis (só na base de testes, em Micro-PRD próprio)

| # | Critério |
|---|---|
| T1-1 | Depois da migração 1, com zero atos, apagar oferta e produto funciona como antes |
| T1-2 | Antes da abertura, nenhum papel da aplicação consegue gravar um ato |
| T1-3 | Com um ato, apagar a oferta é recusado (`23503`); oferta, textos, decisões e atos ficam intactos |
| T1-4 | O mesmo ao apagar o produto, incluindo o produto original de uma oferta que mudou de produto |
| T1-5 | Gravar um ato e apagar a oferta ao mesmo tempo nunca deixa um ato sem oferta |
| T1-6 | Outro utilizador não lê atos alheios nem os cria em ofertas alheias |
| T1-7 | Excluir uma conta de teste com atos termina sem erro e sem registos órfãos |
| T1-8 | A interface mostra a mensagem em português e a opção de arquivar |
| T1-9 | A reversão da migração 1 funciona sem atos e recusa-se com atos |

Se a T1-7 falhar, a ligação ao utilizador tem de ser redesenhada **antes** de qualquer ato em produção.

### 16.9 Riscos residuais

| # | Risco | Tratamento |
|---|---|---|
| 1 | A passagem à frente do passo 3 | Verificar T1-2 e T1-8 como condição da abertura |
| 2 | Uma página antiga ainda aberta, ou uma versão anterior reposta, mostra o erro técnico | Os dados ficam protegidos; só a mensagem é má |
| 3 | Quem administra a base pode apagar atos; `service_role` tem TRUNCATE nas tabelas mais antigas (CONFIRMADO) | Nenhuma permissão à `service_role` na tabela nova; rever as antigas noutra tarefa |
| 4 | Excluir a conta apaga todo o histórico | Já acontece hoje com as decisões. Depende da política de retenção |
| 5 | Dados pessoais no instantâneo não se podem corrigir nem apagar isoladamente | Guardar referências às provas; procedimento de eliminação definitiva pendente |
| 6 | Criar as ligações bloqueia por momentos as gravações em `ofertas` e `produtos` | Aplicar sem uso ativo e com tempo limite |
| 7 | Decisões antigas continuam apagáveis até à migração 2 | Aceite em H3.2; não apagar ofertas com textos aprovados até lá |

### 16.10 Decisões pedidas ao proprietário (POR APROVAR)

| # | Recomendação |
|---|---|
| T1 | Ligações NO ACTION e instantâneo desde a migração 1, com a gravação de atos fechada até haver arquivamento |
| T1.1 | Um passo de abertura separado, entre as duas migrações, com autorização própria |
| T1.2 | Excluir a conta apaga também os atos, como nas outras tabelas, até haver política de retenção |

T2 a T5 continuam PENDENTES. A MVP-1C1 continua não aprovada; a MVP-1C2, a MVP-1C3 e as duas migrações continuam não autorizadas.

## 17. Deliberação formal — T1 e T1.1 aprovadas; T1.2 pendente

> **DATA:** 27/12/2026.
> **T1: APROVADA PELO PROPRIETÁRIO. T1.1: APROVADA PELO PROPRIETÁRIO. T1.2: PENDENTE DE VALIDAÇÃO TÉCNICA E LEGAL.**
> **A aprovação é arquitetural e contratual.** Não autoriza código, SQL, migrações, RLS, commit, push nem publicação. Cada etapa exige Micro-PRD e autorização próprios.
> **Leitura do documento:** as secções 1 a 16 ficam intactas, como histórico. Onde a contradigam, prevalece esta secção. O restante detalhe da secção 16 é referência de trabalho.
> **Nada foi testado:** a tabela `atos_oferta` não existe.

### 17.1 T1: integridade desde a migração 1 — APROVADA

**Regra:** a futura estrutura de atos comerciais preserva a integridade referencial desde a migração 1. A tabela `atos_oferta` **não pode** usar uma relação que elimine automaticamente os atos quando um produto ou uma oferta for eliminado.

| Requisito | Conteúdo |
|---|---|
| Proteção | Existe desde a criação da tabela, antes do primeiro ato |
| Ligações | Verificáveis, à oferta e ao produto |
| Utilizador | Cada ato identifica quem o praticou |
| Instantâneo | Guarda os dados comerciais no momento do ato |
| Histórico | Os atos não são alterados nem reescritos |
| RLS | O dono só lê os seus atos |
| Escrita | Só por funções controladas; nenhum papel escreve diretamente |
| Gravação | **Desativada** no início |

**Limites técnicos:**
- Sem atos, o comportamento atual da aplicação mantém-se, salvo efeitos estruturais ainda por validar.
- ON DELETE NO ACTION **não resolve por si só** todas as dependências.
- A configuração exata das chaves estrangeiras é validada antes de qualquer implementação.

### 17.2 T1.1: abertura independente da gravação — APROVADA

**Regra:** abrir a gravação de atos é uma operação independente. Não acontece automaticamente com a criação da tabela. Pode ocorrer numa etapa própria, entre a migração 1 e a migração 2, com Micro-PRD próprio.

**Condições obrigatórias. Se faltar uma, a gravação continua desativada:**

| # | Condição |
|---|---|
| AB-1 | Arquivamento disponível na interface |
| AB-2 | Fluxos de eliminação compatíveis |
| AB-3 | Mensagens de erro compreensíveis |
| AB-4 | Importação compatível com registos arquivados |
| AB-5 | RLS validada |
| AB-6 | Titularidade validada: ninguém cria atos em ofertas ou produtos alheios |
| AB-7 | Integridade referencial testada |
| AB-8 | Testes de regressão aprovados |
| AB-9 | Ausência de eliminações silenciosas |
| AB-10 | Autorização expressa do proprietário |

### 17.3 T1.2: atos e exclusão de contas — PENDENTE

**O proprietário não aprovou a eliminação automática dos atos quando uma conta for excluída.** A recomendação da 16.10 fica sem efeito como decisão.

A deliberação depende de:
1. testes de exclusão de contas;
2. inventário das relações SQL e verificação das cascatas;
3. verificação das restrições NO ACTION;
4. política de retenção e requisitos legais aplicáveis;
5. estratégia de eliminação definitiva;
6. preservação da integridade histórica.

Até lá:
- não se assume que eliminar a conta apaga todos os atos;
- não se assume retenção perpétua;
- não se implementam regras definitivas de exclusão de contas.

**Efeito na migração 1 (por resolver, não decidido aqui):** a tabela identifica o utilizador, e uma ligação à conta obriga a escolher o que acontece quando ela é excluída. Cada opção tem consequências:

| Opção para a ligação à conta | Consequência |
|---|---|
| Eliminar os atos com a conta | É o que o proprietário não aprovou |
| Impedir a exclusão da conta | Uma conta com atos deixa de poder ser excluída |
| Guardar o identificador sem ligação | Os atos sobrevivem à conta, com dados que podem ser pessoais |

Com a gravação desativada não há atos, por isso nenhuma opção produz efeitos sobre eles. Falta decidir se a migração 1 pode levar uma regra **provisória** ou se espera por T1.2. Em qualquer caso, T1.2 deve estar decidida **antes da Etapa C**.

### 17.4 Sequência técnica aprovada

| Etapa | Conteúdo | Condição |
|---|---|---|
| **A. Migração 1, aditiva** | Estruturas protegidas, com a gravação de atos desativada | Autorização futura |
| **B. Compatibilidade da aplicação** | Implementar e validar arquivamento, mensagens de erro e importação | Etapa A concluída; autorização própria |
| **C. Abertura da gravação** | Operação independente | AB-1 a AB-10 cumpridas |
| **D. Migração 2, ativação** | Verificações comerciais e proteções adicionais, incluindo as decisões antigas (H3.2) | Etapa C validada; autorização própria |

Completa a estratégia de duas migrações (13.4 e 15.8). É um contrato de implementação futura e **não autoriza executar nenhuma etapa**.

### 17.5 Dependências

| Área | Efeito previsto |
|---|---|
| Produtos | Com atos, a eliminação comum é recusada, mesmo que só uma das ofertas os tenha |
| Ofertas | Com atos, só se arquivam. A mudança de produto não pode deixar o produto original desprotegido |
| Entregáveis | Continuam a apagar-se em cascata com ofertas sem atos |
| Decisões anteriores | Proteção completa só na Etapa D |
| Histórico comercial | Começa no primeiro ato gravado, depois da Etapa C; sem atos retroativos |
| RLS | Leitura só pelo dono. As ações das chaves estrangeiras não passam pelo RLS |
| Importação | Não altera nem restaura arquivados. Uma oferta recriada com o mesmo id não pode herdar atos antigos |
| Arquivamento | Tem de existir antes da Etapa C |
| Exclusão de contas | Bloqueada por T1.2 |
| MVP-1B | Sem mudanças ao gerar e aprovar até à Etapa D. Os testes que apagam produtos têm de ser adaptados quando houver atos |
| VendaFlow Brain | Os atos passam a ser histórico consultável; arquivados não alimentam novas gerações |

**As verificações funcionais da tabela futura ainda não foram realizadas** (critérios T1-1 a T1-9 da 16.8).

### 17.6 Riscos residuais

1. Até às etapas A a D, apagar um produto ou uma oferta continua a apagar textos e decisões.
2. A exclusão de contas pode falhar ou apagar histórico, conforme a ligação escolhida.
3. Criar as ligações pode bloquear por momentos as gravações em `ofertas` e `produtos`.
4. Repor uma versão antiga da aplicação depois da Etapa C mostra erros técnicos ao apagar, mas não perde dados.
5. Quem administra a base pode sempre apagar atos.
6. A base de testes não está acessível nesta sessão; sem ela, nenhuma hipótese pode ser confirmada.

### 17.7 Estado depois da deliberação

| Item | Estado |
|---|---|
| T1 e T1.1 | **APROVADAS**, por implementar |
| T1.2 | **PENDENTE** de validação técnica e legal |
| T2 a T5 | PENDENTES |
| D-1C-7 a D-1C-9 | **APROVADAS**, por implementar |
| H1, H1.1, H2, H3, H3.1 e H3.2 | **APROVADAS**, por implementar |
| D-1C-10 a D-1C-14, H4 e H5 | PENDENTES |
| Retenção, eliminação definitiva e revisões incompletas | PENDENTES |
| MVP-1C1 | **AINDA NÃO APROVADA** |
| MVP-1C2 e MVP-1C3 | **NÃO AUTORIZADAS** |
| Migrações 1 e 2 | **NÃO AUTORIZADAS** |

O PRD-V2 não muda: fases, 9 departamentos, 21 agentes, VendaFlow Brain, estratégia comercial, fluxos de inteligência, ofertas, anúncios e monitorização. As decisões reforçam a integridade do sistema.

---

## 18. Auditoria T2 — Condições de entrega e integridade comercial

**Estado: PROPOSTA — AGUARDA APROVAÇÃO FORMAL DO PROPRIETÁRIO.** Auditoria documental (MVP-1C-D18). Nada foi implementado: sem código, SQL, migrações ou chamadas pagas. T2 continua por decidir.

**Pergunta:** como representar e validar as condições de entrega, se hoje não existe um campo próprio?

### 18.1 Evidências: dados existentes

| Dado | Situação | Onde |
|---|---|---|
| Pagamento na entrega | **CONFIRMADO NO CÓDIGO**: booleano obrigatório, por omissão **verdadeiro** | `types/index.ts:101`; `validacao-oferta.ts:101`; migração `20261213090000`, linha 19 |
| Custo de entrega | **CONFIRMADO NO CÓDIGO**, mas é o **custo do vendedor**, usado na margem. Não diz quanto paga o cliente | `types/index.ts:43`; `analise.ts:43`; `oferta.ts:25`; migração `20261212120000`, linha 17 |
| Taxa de entrega efetiva | **CONFIRMADO NO CÓDIGO**: percentagem de pedidos pagos. Não é uma condição de entrega | `types/index.ts`; `analise.ts:3` |
| Texto livre | **CONFIRMADO NO CÓDIGO**: promessa, bónus, garantia, objeções e mensagem de WhatsApp (oferta); provas e restrições (produto). Podem falar de entrega, sem marcação | `types/index.ts` |
| Tipo de produto | **CONFIRMADO NO CÓDIGO**: físico, suplemento e infoproduto. **Não existe "serviço"** | `types/index.ts:1` |
| Mercado, idioma e moeda | **CONFIRMADO NO CÓDIGO** só nos textos (`entregaveis`). Produtos e ofertas não os têm | migração `20261220120000`, linhas 37 a 39; `ia/copy/contexto.ts` |
| Prazo, zona de cobertura, preço da entrega para o cliente, modalidade, pagamento antecipado, restrições logísticas | **NÃO IMPLEMENTADO** como dado | — |

Dois pontos sobre o pagamento na entrega:
- **Omitido, conta como "sim".** Um ficheiro importado sem o campo fica com pagamento na entrega. Ensaiado localmente com `validarDadosOferta`.
- **A validação da oferta não conhece o tipo do produto.** O formulário põe "não" nos infoprodutos (`formulario-oferta.tsx:124`), mas uma importação pode gravar um infoproduto com pagamento na entrega.

### 18.2 Evidências: afirmações comerciais

**Textos fixos** (iguais para todas as ofertas, sem origem nos dados):

| Texto | Onde | Quando aparece |
|---|---|---|
| "Entrega rápida." | `copy.ts:40` | Em **todas** as ofertas de produto físico ou suplemento |
| "Entrega rápida e pagamento só na entrega." | `copy.ts:40` | Com pagamento na entrega. A segunda metade tem origem no campo; "rápida" não |
| "Acesso imediato depois do pagamento." | `copy.ts:39` | Em todos os infoprodutos |
| "Pague só na entrega" | `ia/copy/simulado.ts:47` | Sempre, no modo simulado, mesmo que a oferta não o tenha |

O sistema escreve, por isso, um compromisso que o vendedor nunca declarou.

**Textos dinâmicos** (escritos pela IA):

| Agente | O que recebe sobre entrega | Regra | Pode inventar? |
|---|---|---|---|
| Copywriter (Oferta e Conversa) | `pagamentoNaEntrega` e o texto livre, incluindo as objeções | Só o pagamento na entrega tem regra própria (`ia/copy/instrucoes.ts:60`). "Não inventes números, estudos, testemunhos nem resultados" cobre um prazo com número, mas não "entrega rápida" nem "todo o país" | **Sim** |
| Revisor, camada 1 | Nada | Termos da Meta, palavras proibidas e preços | Não deteta |
| Revisor, camada 2 | `pagamentoNaEntrega`, promessa, bónus e garantia. **Não recebe as objeções** | Reprova o que não esteja apoiado nas condições dos dados | Pode reprovar um prazo verdadeiro que só esteja numa objeção |
| Proposta da 1C1 | Nada: o pagamento na entrega não é enviado | Proíbe prometer prazo ou pagamento na entrega sem dados | Pouco; as regras assinalam uma parte |

**Ensaio local das regras grátis** (14 frases, produto sem qualquer dado de entrega):

| Frase | Revisor, camada 1 | Regras da 1C1 |
|---|---|---|
| "Entrega rápida em Luanda" | Passa | Assinala |
| "Entrega grátis" | Passa | Assinala |
| "Entrega gratuita em todo o país" | Passa | Assinala |
| "Entrega imediata" | Passa | Assinala |
| "Receba em 24 horas" | Passa | Assinala |
| "Entregamos em 48 horas garantidas" | Passa | Assinala |
| "Chega em dois dias" | Passa | Assinala |
| "Pague só quando receber" | Passa | Assinala |
| "Entrega por 2.000 Kz" | **Reprova**, por o valor não ser o preço da oferta | Assinala |
| "Entregamos em todas as províncias" | Passa | **Passa** |
| "Envio para todo o país" | Passa | **Passa** |
| "Disponível só em Luanda" | Passa | **Passa** |
| "Transporte por nossa conta" | Passa | **Passa** |
| "Sem custos de envio" | Passa | **Passa** |

- A camada 1 deixa passar **13 em 14**. A que reprova é pelo motivo errado: um custo de entrega verdadeiro também seria reprovado.
- As regras da 1C1 assinalam **9 em 14**. Falham na cobertura e no custo dito por outras palavras.
- A amostra foi escrita para este ensaio: mostra lacunas, não mede uma taxa de erro. A camada 2 não foi ensaiada, porque é paga.

**Confirmação humana e aprovação:** hoje, a única declaração do vendedor é a caixa do pagamento na entrega, que vem marcada. Prazo, custo e cobertura não têm confirmação. Um texto com uma destas frases pode ser aprovado se a camada 2 não a apontar.

### 18.3 Problema

1. O que o anúncio promete sobre entrega não tem um dado que o sustente ou desminta.
2. O texto livre conta como alteração material (H1), mas uma condição que não esteja escrita não é detetada quando muda.
3. O próprio sistema acrescenta "Entrega rápida".
4. O custo de entrega existente pode ser confundido com o preço cobrado ao cliente.

### 18.4 Casos a suportar

| Caso | Entrega física? | O que a proposta exige |
|---|---|---|
| Produto físico, entrega local | Sim | Prazo, custo e zona, todos opcionais |
| Produto físico, várias zonas | Sim | Condições **diferentes por zona**: a capital e as províncias podem ter prazo e custo próprios |
| Levantamento num local | Não há transporte | Modalidade própria; custo não aplicável |
| Produto digital | Não | Acesso digital. "Imediato" só se for declarado |
| Serviço | Não | Prestação no local, à distância ou nas instalações. **O tipo "serviço" não existe em `produtos`**: criá-lo é outra decisão |
| Pagamento antecipado | Indiferente | Separado da modalidade de entrega |
| Pagamento na entrega | Sim | Só diz **quando** se paga. Não significa rápida, grátis nem disponível em todo o lado |
| Operação internacional | Depende | Moeda e zonas vêm do contexto. O MVP só aceita Angola; outros mercados ficam para a P6 |

### 18.5 Alternativas

| Critério | A. Só texto livre | B. Um campo estruturado único | C. Contrato com campos opcionais e texto complementar |
|---|---|---|---|
| O que é | Fica como está | Um valor de uma lista, por exemplo "local" ou "nacional" | Modalidade, prazo, custo e zonas, mais um texto curto |
| Integridade | Fraca: nada para comparar | Média: não cobre prazo nem custo por zona | Forte: cada afirmação tem um dado de referência |
| Compatibilidade com a MVP-1B | Total | Boa | Boa: mais dados nas instruções; sem mudar as versões nem as decisões |
| Validação comercial | Só por expressões | Parcial | Comparação com o dado, mais expressões |
| Copywriter | Continua a poder inventar | Sabe a modalidade; inventa o resto | Recebe o que pode afirmar e o que falta |
| Revisor | Sem referência | Referência parcial | Deteta contradição e falta de apoio |
| Internacionalização | Nenhuma | Fraca | Boa: moeda e zonas não ficam escritas no código |
| Custo de implementação | Nenhum | Baixo | **Médio**: formulário, validação, importação, instruções e regras |
| Migração 1 | Nenhum impacto | Uma coluna | Uma ou duas colunas opcionais |
| Risco de regressão | Nenhum novo; o problema fica | Baixo | Médio, controlado pelas regras da 18.10 |

### 18.6 Recomendação (NÃO APROVADA)

**Alternativa C, reduzida ao mínimo útil**, com cinco princípios:

1. **Tudo é opcional.** Uma oferta sem condições continua válida e pode ser guardada.
2. **O que falta fica "não informado".** Nunca é preenchido pelo sistema.
3. **Fica na oferta, não no produto.** O mesmo produto pode ter ofertas com condições diferentes, e é a oferta que se aprova. O formulário pode sugerir as da última oferta, como já faz com o WhatsApp, mas o vendedor tem de as rever.
4. **`pagamentoNaEntrega` continua a ser a única fonte sobre esse pagamento.** O contrato não o repete.
5. **A confirmação não é um campo editável.** Um estado "confirmado" gravado pelo navegador não prova nada. A confirmação é o ato de revisão da oferta (D-1C-8), ligado à versão material.

**Forma de guardar sugerida:** uma coluna opcional em `ofertas`, com o contrato em JSON e número de versão, como já acontece com `objecoes`; e uma coluna separada para as notas internas. Colunas soltas não representam bem várias zonas. Uma tabela própria teria melhor integridade referencial, mas exige RLS nova, gravação em duas tabelas e um contador de versão que as abranja.

**Contra a recomendação:** o contrato em JSON tem uma validação mais fraca na base do que colunas próprias, e mais campos no formulário podem levar o vendedor a não preencher. Por isso o formulário deve começar fechado, com uma só pergunta.

### 18.7 Campos candidatos

Nomes provisórios. Nenhum foi criado.

| Campo | Nível | Valores | Recomendação |
|---|---|---|---|
| Tipo de disponibilização | Oferta | Entrega física, levantamento, acesso digital, prestação de serviço, não informado | Incluir |
| Modalidade logística | Oferta | Meios próprios, transportadora, outro | **Adiar**: não sustenta nenhuma das frases auditadas |
| Zona de cobertura | Linha | Texto curto, uma linha por zona, ou "todo o país" como escolha explícita | Incluir |
| Prazo mínimo e máximo | Linha | Inteiros, mínimo ≤ máximo | Incluir |
| Unidade do prazo | Linha | Horas, dias, dias úteis | Incluir. "Imediato" é um valor próprio, não zero horas |
| Prazo garantido | Linha | Estimado ou garantido | Incluir: "até 48 horas" e "48 horas garantidas" são promessas diferentes |
| Custo para o cliente | Linha | Ver tabela seguinte | Incluir |
| Moeda | Linha | Herdada do contexto da oferta | **Não pedir no MVP**: gravar a do contexto e recusar outra |
| Pagamento na entrega nesta zona | Linha | Sim, não, não informado; só se a oferta o tiver | A decidir (T2.5) |
| Condições especiais | Oferta | Texto curto, **visível ao cliente** e material | Incluir |
| Notas internas | Oferta, fora do contrato | Texto, nunca enviado à IA nem ao cliente | Incluir, em coluna separada |
| Fonte da informação | Revisão | Vendedor, transportadora, fornecedor; data | Registar **no ato de revisão**, não na oferta |
| Estado de confirmação | Calculado | Por confirmar, confirmado nesta versão | **Não guardar**: deriva do ato em vigor |

**Quatro estados que não se podem confundir:**

| Estado | Significado | Exemplo | O texto pode dizer |
|---|---|---|---|
| **NÃO INFORMADO** | O vendedor não declarou. É a ausência do dado | Oferta antiga | Nada sobre o assunto |
| **GRATUITO** | Declarou que o cliente não paga entrega | Entrega oferecida | "Entrega grátis", na zona declarada |
| **ZERO** | É um número. No custo **do vendedor**, zero é válido e não quer dizer grátis para o cliente. No custo **para o cliente**, zero não é aceite: o formulário pergunta se é gratuito | `custoEntrega = 0` | Nada, por si só |
| **NÃO APLICÁVEL** | A pergunta não faz sentido | Curso digital, levantamento | Nada sobre entrega ou transporte |

Há mais dois estados declarados: **valor** (maior que zero) e **a combinar**. "A combinar" é uma resposta do vendedor e permite escrever "confirmamos na conversa"; "não informado" não permite.

### 18.8 Materialidade

Compatível com H1, H1.1 e D-1C-7. As "condições de entrega" já estão no âmbito material aprovado (15.1); aqui só se propõe o detalhe.

| Alteração | Material? | Porquê |
|---|---|---|
| Prazo mínimo, máximo ou unidade | **Sim**, mesmo que melhore | A base não julga se é melhor: deteta que mudou |
| "24 horas" para "1 dia" | **Sim** | Os textos podem citar a forma antiga |
| Custo para o cliente, incluindo gratuito ↔ valor | **Sim** | Muda quanto o cliente paga |
| Cobertura: acrescentar, retirar ou alterar zona | **Sim** | Muda quem pode comprar |
| Tipo de disponibilização | **Sim** | Muda o que se vende |
| Estimado ↔ garantido | **Sim** | Cria ou retira um compromisso |
| Pagamento na entrega | **Sim** | Já é material |
| Condições especiais | **Sim** | São visíveis ao cliente |
| "Não informado" → qualquer valor, e o contrário | **Sim** | Muda o que o texto pode afirmar |
| Notas internas | Não | Não chegam ao cliente |
| Fonte, sem mudar o valor | Não, mas a afirmação deve ser revista | Muda a prova, não a promessa |
| Custo do vendedor | Não, mas a margem é recalculada | Regra da 14.1 |
| Ordem das linhas ou espaços | Não | O contrato é normalizado antes de gravar |

- **A → B → A:** repor o prazo anterior não restaura a aprovação (H1).
- **Texto idêntico:** pode voltar a servir com as cinco condições da H1.1; a quarta ("compatível com os dados atuais") passa a poder ser verificada também na entrega.
- **Limite:** se o vendedor mudar a prática e não atualizar a oferta, nenhum sistema o deteta.

### 18.9 Comportamento seguro

| Situação | Guardar | Rever | Aprovar | Gerar texto |
|---|---|---|---|---|
| Nada informado e a oferta não fala de entrega | Sim | Sim | **Sim, com aviso** nos produtos físicos | Sim, sem afirmações de entrega |
| Nada informado, mas a oferta afirma algo sobre entrega | Sim | Sim | Só depois de preencher ou retirar | Só depois de aprovada |
| Informado e coerente | Sim | Sim | Sim, com confirmação humana | Sim, só o que foi declarado |
| Texto contradiz os dados | Sim | Sim | **Não**: contradição já é bloqueio (D-1C-8) | Não |
| Digital, serviço ou levantamento | Sim | Sim | Sim, **sem aviso** sobre transporte | Sim |
| Infoproduto com pagamento na entrega | Sim, com aviso | Sim | Não, até corrigir | Não |

"Gerar" pressupõe uma oferta aprovada, como na D-1C-7. A revisão mostra as condições como afirmações de nível B: o vendedor confirma cada uma.

**Afirmações proibidas sem o dado respetivo:**

| Afirmação | Dado exigido |
|---|---|
| "Entrega rápida" | Prazo declarado. É vaga: mesmo com prazo, preferir o prazo concreto |
| "Entrega imediata", "acesso imediato" | Prazo "imediato" |
| "Em 24 horas" | Prazo máximo igual ou inferior |
| "Prazo garantido" | Prazo marcado como garantido |
| "Entrega grátis", "sem custos de envio" | Custo gratuito, na zona referida |
| "Todo o país" | Cobertura nacional escolhida de forma explícita |
| "Pague quando receber" | `pagamentoNaEntrega` verdadeiro |

**Avisos propostos:** "Não indicou o prazo de entrega. Os textos não vão falar de prazos." O aviso diz a consequência e não obriga a preencher.

### 18.10 Impacto nos agentes e na MVP-1B

| Componente | Alteração futura | Atenção |
|---|---|---|
| Copywriter | Recebe as condições e a lista do que não foi informado, com a regra de não o mencionar | Mais texto por chamada: medir o custo antes de publicar |
| Revisor, camada 1 | Nova verificação de entrega, a partir dos dados | A camada 1 vem da MVP-1A (2.1 e 7): exige alteração autorizada ao contrato |
| Revisor, preços | O custo de entrega declarado passa a ser aceite, **só quando a frase fala de entrega** | Sem esse limite, 2.000 Kz podia passar como preço do produto |
| Revisor, camada 2 | Recebe as condições | A validade do parecer é a T5: não se decide aqui |
| Regras da 1C1 | Acrescentar cobertura e custo dito por outras palavras | Continuam a ser listas: não provam que uma frase é verdadeira |
| Modelos (`copy.ts`) | Retirar "rápida" e "imediato" quando não há dado | A MVP-1A (cláusula 8 e T10) mantém estes textos **sem alterações**, e a D-1C-11 está pendente. Exige as duas autorizações |
| Modo simulado | "Pague só na entrega" segue o campo da oferta | Só afeta testes e demonstração |
| Versões e decisões | Nenhuma mudança nas regras de estado | As condições usadas ficam no instantâneo do ato |

### 18.11 Impacto na migração 1

| Área | Precisa de mudar? | Estratégia aditiva |
|---|---|---|
| `ofertas` | Sim | Colunas opcionais, vazias, sem valor por omissão. As ofertas atuais ficam "não informado" |
| `produtos` | **Não** | `custo_entrega` mantém o significado. O tipo "serviço" é outra decisão |
| Contador de versão material | Sim | Tem de incluir a coluna **desde a criação**, e ignorar as notas internas |
| Atos e instantâneos | Sim | O instantâneo guarda as condições e a versão do contrato. Criar o formato sem elas obrigaria a mudá-lo depois |
| RLS | Sem políticas novas | As de `ofertas` são por linha e aplicam-se às colunas novas |
| Validação na base | Sim, mínima | Tipo e tamanho na base; regras completas na aplicação. A verificação aceita vazio |
| Leitura na aplicação | Sim | `linhaParaOferta` rejeita hoje a oferta inteira quando um campo é inválido. Um contrato inválido tem de aparecer como "não informado" com aviso, sem **esconder a oferta** |
| Exportação | Sim | Incluir o contrato e subir a versão do formato |
| Importação | Sim | Ver abaixo |

**Riscos da importação:**
- **Ficheiro antigo na aplicação nova:** a falta do campo não pode ser gravada como vazio, porque apagava condições existentes. Tem de se distinguir "o ficheiro não traz" de "o ficheiro diz que está vazio".
- **Ficheiro novo numa aplicação antiga:** `lerProdutos` não verifica a versão e a validação ignora campos desconhecidos. As condições perdem-se **sem aviso**.
- **Importar nunca confirma.** As condições importadas ficam por confirmar.

**Enquadramento sugerido na sequência da secção 17**, sem criar etapas novas:
1. **Etapa A (migração 1):** colunas vazias, contador e instantâneo já preparados.
2. **Etapa B (aplicação):** formulário, validação, importação, exportação, instruções e regras.
3. **Etapa C (abertura):** os atos começam a guardar as condições.
4. **Etapa D (migração 2):** sem trabalho próprio de T2.

Se T2 não for decidida antes da Etapa A, a migração 1 pode avançar sem ela, mas será precisa outra migração aditiva para a coluna, o contador e o formato do instantâneo.

### 18.12 Critérios de aceite para uma futura implementação

| # | Critério | Prova |
|---|---|---|
| T2-1 | As ofertas atuais continuam a abrir, com tudo "não informado" | `vitest` + SQL |
| T2-2 | Os quatro estados gravam-se, exportam-se e importam-se sem se confundirem | `vitest` |
| T2-3 | Importar um ficheiro antigo não apaga condições existentes | `vitest` + SQL |
| T2-4 | Um contrato inválido não esconde a oferta | `vitest` |
| T2-5 | Cada alteração material da 18.8 aumenta o contador; as notas internas não | SQL na base de testes |
| T2-6 | Sem dados, as 14 frases da 18.2 são assinaladas | `vitest` |
| T2-7 | Com os dados respetivos, as frases verdadeiras não são assinaladas | `vitest` |
| T2-8 | Um valor igual ao custo de entrega só passa em frases sobre entrega | `vitest` |
| T2-9 | Produtos digitais não recebem avisos de transporte | `vitest` + browser |
| T2-10 | Nenhum texto gerado pelo sistema afirma entrega sem dado | `vitest` |

### 18.13 Riscos residuais

1. O vendedor pode declarar um prazo que não cumpre. O sistema regista quem confirmou, não verifica a entrega.
2. As regras por expressões falham em formas novas. A revisão humana continua necessária.
3. As zonas em texto livre permitem "Luanda" e "Luanda cidade" como zonas diferentes.
4. Se o cliente pagar a entrega, a margem atual fica calculada por baixo, porque desconta o custo todo. Não é corrigido aqui.
5. Até haver decisão, "Entrega rápida" continua a aparecer nos textos por modelos **em produção**.
6. As políticas da Meta e as regras angolanas de informação ao consumidor sobre entrega não foram verificadas: **NÃO VERIFICADO**.
7. A base de testes não está acessível nesta sessão: o comportamento em base real não foi ensaiado.

### 18.14 Decisões pendentes do proprietário

| # | Decisão | Recomendação |
|---|---|---|
| T2.1 | Alternativa A, B ou C | C, reduzida ao mínimo |
| T2.2 | Guardar na oferta ou no produto | Na oferta |
| T2.3 | Contrato em JSON, colunas ou tabela própria | JSON com versão |
| T2.4 | Condições por zona já na primeira versão | Sim |
| T2.5 | Pagamento na entrega limitado por zona | Só se acontecer na prática: depende da operação do proprietário |
| T2.6 | Pagamento na entrega omitido conta como "sim" | Deixar de assumir "sim" na importação |
| T2.7 | Aprovar um produto físico sem condições informadas | Permitir, com aviso |
| T2.8 | Retirar "Entrega rápida" e "Acesso imediato" dos modelos | Sim, junto com a D-1C-11 e com alteração autorizada à MVP-1A |
| T2.9 | Incluir as colunas na migração 1 | Sim, se T2 for aprovada antes |

Fora de T2, a encaminhar: tipo "serviço" em `produtos` e entrega paga pelo cliente na margem.

### 18.15 Estado depois da auditoria

| Item | Estado |
|---|---|
| T1 e T1.1 | **APROVADAS**, por implementar |
| T1.2 | PENDENTE |
| T2 | **PROPOSTA EM AUDITORIA**: aguarda aprovação formal |
| T3 a T5 | PENDENTES |
| D-1C-7 a D-1C-9 | **APROVADAS**, por implementar |
| H1, H1.1, H2, H3, H3.1 e H3.2 | **APROVADAS**, por implementar |
| D-1C-10 a D-1C-14 | PENDENTES |
| MVP-1C1 | **AINDA NÃO APROVADA** |
| MVP-1C2 e MVP-1C3 | **NÃO AUTORIZADAS** |
| Migrações 1 e 2 | **NÃO AUTORIZADAS** |

O roteiro, os departamentos, os agentes e o VendaFlow Brain não mudam.

---

## 19. Proposta de deliberação T2.1 a T2.9

**Estado: PROPOSTA — AGUARDA APROVAÇÃO FORMAL DO PROPRIETÁRIO.** Consolidação documental (MVP-1C-D20), a partir da secção 18. Nada foi implementado: sem código, SQL, migrações ou chamadas pagas. **As nove decisões continuam PENDENTES.**

> **Leitura do documento:** as secções 1 a 18 ficam intactas. Onde esta secção ajusta uma recomendação da 18, o ajuste está assinalado em 19.2. Nenhuma das duas está aprovada.

### 19.1 Resumo

| # | Decisão | Solução recomendada | Depende de | Estado |
|---|---|---|---|---|
| T2.1 | Forma de representar | Contrato estruturado, com campos opcionais | — | PENDENTE |
| T2.2 | Onde fica | Na oferta | T2.1 | PENDENTE |
| T2.3 | Como se guarda | JSON com versão, validado na base **e** no servidor | T2.1 e T2.2 | PENDENTE |
| T2.4 | Zonas | Uma linha por zona, sem cobertura nacional presumida | T2.1 | PENDENTE |
| T2.5 | COD (pagamento na entrega) por zona | Configurável por zona, com três estados | T2.4 | PENDENTE |
| T2.6 | COD ausente | Conta como "não informado", nunca como "sim" | Pode avançar sem as outras | PENDENTE |
| T2.7 | Aprovar sem condições | Permitir, se não houver promessas; aviso nos produtos físicos | T2.1 | PENDENTE |
| T2.8 | Promessas automáticas | Remover dos textos fixos e impedir nos gerados | Alteração autorizada à MVP-1A | PENDENTE |
| T2.9 | Migração 1 | Incluir as colunas, vazias | T2.1 a T2.6 aprovadas | PENDENTE |

### 19.2 O que muda em relação à secção 18

| Ponto | Secção 18 | Agora | Porquê |
|---|---|---|---|
| Validação na base | "Mínima" (18.11) | **Estrutural**: versão, campos permitidos, listas e limites | Produtos e ofertas são gravados **diretamente do navegador** (`use-produtos.ts:259`). Nessa gravação não há servidor pelo meio: a base é a única barreira |
| Fonte do COD | `pagamentoNaEntrega` como fonte única (18.6) | O contrato, **quando existir**; o campo atual, enquanto não existir | Um sim/não não representa zonas diferentes nem "não informado" |
| COD por omissão | Só na importação (18.1) | Também no **formulário** (`formulario-oferta.tsx:53`, abre marcado) e no valor por omissão da base (migração `20261213090000`) | O vendedor pode declarar COD sem dar por isso |

### 19.3 T2.1: contrato estruturado com campos opcionais

| | |
|---|---|
| **Problema** | O anúncio promete entrega sem um dado que o sustente |
| **Alternativas** | a) texto livre · b) um campo único · c) contrato com campos opcionais e texto complementar |
| **Recomendação** | **c**, só com o contrato mínimo abaixo |
| **Evidência** | 13 de 14 frases sobre entrega passam na camada 1 do Revisor (18.2, amostra exploratória) |
| **MVP-1B** | Mais dados nas instruções. As versões e as decisões não mudam |
| **Migração 1** | Uma coluna opcional para o contrato |
| **Risco residual** | O vendedor pode não preencher, ou declarar o que não cumpre |
| **Estado** | **PENDENTE** |

**Contrato mínimo:**

| Nível | Campo | Obrigatório? |
|---|---|---|
| Contrato | Versão do contrato | Sim, posta pelo sistema |
| Contrato | Tipo de disponibilização: entrega física, levantamento, acesso digital, prestação de serviço ou não informado | Não |
| Contrato | Condições especiais: texto curto, visível ao cliente | Não |
| Linha | Zona: um nome, "todo o país" ou não informada | Não |
| Linha | Prazo: não informado, não aplicável, a combinar, imediato ou intervalo com unidade; estimado ou garantido | Não |
| Linha | Custo para o cliente: não informado, não aplicável, a combinar, gratuito ou valor maior que zero | Não |
| Linha | COD: sim, não ou não informado | Não |

Fora do contrato: modalidade logística (adiada), notas internas (coluna própria), fonte (no ato de revisão), confirmação (calculada a partir do ato) e moeda (a do contexto).

### 19.4 T2.2: condições na oferta

| | |
|---|---|
| **Problema** | Falta decidir a quem pertencem as condições |
| **Alternativas** | a) produto · b) oferta · c) perfil do vendedor, comum a tudo |
| **Recomendação** | **b**. O formulário pode sugerir as da última oferta, **por confirmar** |
| **Evidência** | O COD, a garantia e o preço já estão na oferta, e é a oferta que se aprova (D-1C-7) |
| **MVP-1B** | O texto já nasce ligado à oferta: não há ligação nova |
| **Migração 1** | `produtos` não muda |
| **Risco residual** | Mudar de transportadora obriga a corrigir oferta a oferta. Com c, uma só alteração retiraria a aprovação a todas |
| **Estado** | **PENDENTE** |

### 19.5 T2.3: JSON com versão, validado na base e no servidor

| | |
|---|---|
| **Problema** | Várias zonas por oferta não cabem bem em colunas soltas |
| **Alternativas** | a) colunas · b) JSON com versão · c) tabela própria |
| **Recomendação** | **b** |
| **Evidência** | `objecoes` já é uma lista em JSON, com tipo e tamanho verificados pela base |
| **MVP-1B** | O instantâneo guarda o contrato inteiro, com a versão |
| **Migração 1** | Coluna, verificação estrutural e contador |
| **Risco residual** | Um campo novo no contrato exige outra migração para a base o aceitar. É o preço de não aceitar campos desconhecidos |
| **Estado** | **PENDENTE** |

**Onde se valida:**

| Camada | O que garante | Limite |
|---|---|---|
| Navegador | Mensagens claras ao preencher | Pode ser contornado |
| **Base** | Versão conhecida, só campos e valores previstos, mínimo ≤ máximo, custo maior que zero, número de linhas e tamanho dos textos | Não avalia o sentido do texto |
| **Servidor** | Volta a validar ao rever, aprovar e gerar, e compara os textos com os dados | Só atua nesses momentos |

Ao ler, um contrato inválido aparece como "não informado", com aviso, e **a oferta continua visível**.

**Contra a recomendação:** uma tabela própria teria verificações mais simples linha a linha. Exige, porém, RLS nova, gravação em duas tabelas e um contador que as abranja.

### 19.6 T2.4: condições por zona

| | |
|---|---|
| **Problema** | O prazo e o custo podem mudar com a zona, e hoje nada impede "todo o país" |
| **Alternativas** | a) uma condição por oferta · b) uma linha por zona · c) lista oficial de províncias e municípios |
| **Recomendação** | **b**, com texto curto e "todo o país" como escolha explícita |
| **Evidência** | "Entregamos em todas as províncias" e "Envio para todo o país" passam nos dois conjuntos de regras (18.2) |
| **MVP-1B** | O Copywriter tem de indicar a zona quando a condição não vale para todas |
| **Migração 1** | Incluído na coluna |
| **Risco residual** | "Luanda" e "Luanda cidade" contam como zonas diferentes |
| **Estado** | **PENDENTE** |

**Regras propostas:**
1. Sem zona declarada, a cobertura é **não informada**. Não é nacional nem local.
2. A mesma zona não pode aparecer duas vezes, depois de normalizar maiúsculas, acentos e espaços.
3. "Todo o país" pode coexistir com zonas próprias: a zona específica prevalece.
4. Uma promessa sem zona ("entrega grátis") só é aceite se for verdadeira em **todas** as linhas. Caso contrário, o texto tem de dizer a zona.

A alternativa c dá comparações mais fiáveis, mas prende o contrato a Angola. Pode ser acrescentada como sugestão no formulário.

### 19.7 T2.5: COD por zona

| | |
|---|---|
| **Problema** | O campo atual é um sim/não para a oferta inteira |
| **Alternativas** | a) manter um só valor · b) um valor por zona · c) um valor geral com exceções em texto |
| **Recomendação** | **b**, com três estados. Quem opera igual em todo o lado preenche uma só linha |
| **Evidência** | Campo único em `types/index.ts:101` e na migração `20261213090000` |
| **MVP-1B** | O Copywriter e o Revisor recebem o COD por zona. "Pague só na entrega" sem zona só é aceite se for "sim" em todas |
| **Migração 1** | Regra de coerência com a coluna atual |
| **Risco residual** | A segmentação do anúncio pode chegar a zonas sem COD: a aplicação não a controla |
| **Estado** | **PENDENTE** |

**A cobertura real da operação está NÃO CONFIRMADA.** Esta proposta não afirma em que zonas há COD: só permite declará-lo. O proprietário tem de o indicar antes de preencher ofertas reais.

**Convivência com `pagamento_na_entrega`:**

| Situação | Quem manda | Valor da coluna atual |
|---|---|---|
| Oferta sem contrato | A coluna atual | Fica como está |
| Contrato com COD "sim" em todas as linhas | O contrato | Verdadeiro |
| Contrato com alguma linha "não" ou "não informado" | O contrato | **Falso**, por prudência: uma versão antiga da aplicação promete a menos, nunca a mais |

A base calcula a coluna quando existe contrato, para não haver duas verdades. Limite: numa página antiga ainda aberta, mudar o COD de uma oferta com contrato não teria efeito.

### 19.8 T2.6: COD ausente não significa "sim"

| | |
|---|---|
| **Problema** | A falta do campo é lida como "sim" (`validacao-oferta.ts:101`). Num ficheiro mais recente, substitui um "não" já gravado |
| **Alternativas** | a) manter · b) tratar como "não" · c) tratar como "não informado" |
| **Recomendação** | **c**, na importação, no formulário e no valor por omissão da base |
| **Evidência** | Ensaio local da 18.1; `formulario-oferta.tsx:53`; `mesclarRegistos` e `sincronizar` |
| **MVP-1B** | "Não informado" tem o mesmo efeito prudente que "não": o texto não promete COD |
| **Migração 1** | Retirar o "verdadeiro" por omissão. As linhas existentes não mudam |
| **Risco residual** | Nas ofertas atuais não se distingue um "sim" escolhido de um "sim" por omissão |
| **Estado** | **PENDENTE** |

| Estado | Significado | O texto pode prometer COD? |
|---|---|---|
| **Verdadeiro** | O vendedor declarou que aceita | Sim, na zona declarada |
| **Falso** | Declarou que não aceita | Não |
| **Não informado** | Não declarou | Não, e a revisão pergunta |

**Compatibilidade:**

| Origem | Tratamento |
|---|---|
| Ofertas já gravadas | O valor mantém-se, assinalado como "por confirmar". A confirmação é feita na revisão |
| Ficheiro antigo com o campo | O valor é respeitado, por confirmar |
| Ficheiro sem o campo, oferta nova | Não informado |
| Ficheiro sem o campo, oferta existente | **Mantém o valor da base** e diz-o no resumo da importação |
| Abrir e gravar uma oferta antiga sem mexer na entrega | Não cria contrato nem muda o contador (H1) |

Os ficheiros exportados pela aplicação trazem sempre o campo. O caso surge em ficheiros editados ou criados fora dela. **Não aceitar o campo vazio na coluna atual:** a versão publicada da aplicação leria esse vazio como "sim".

### 19.9 T2.7: aprovar sem condições informadas

| | |
|---|---|
| **Problema** | Exigir tudo bloqueia ofertas legítimas; não exigir nada deixa passar promessas |
| **Alternativas** | a) exigir sempre · b) permitir se não houver promessas · c) permitir sem condições |
| **Recomendação** | **b** |
| **Evidência** | Digital, serviço e levantamento não têm transporte (18.4). As regras da 1C1 falham 5 das 14 frases |
| **MVP-1B** | Gera textos sem falar de entrega |
| **Migração 1** | Nenhum impacto próprio: a verificação é feita ao aprovar |
| **Risco residual** | Uma promessa escrita de forma nova pode não ser detetada. Por isso a revisão mostra **todos** os campos (1C3.7) |
| **Estado** | **PENDENTE** |

| Caso | Guardar | Aprovar | Aviso |
|---|---|---|---|
| Físico, sem dados nem promessas | Sim | Sim | "Não indicou prazo, custo nem zona de entrega. Os textos não vão falar disso." |
| Físico, COD não informado | Sim | Sim | "Não indicou se aceita pagamento na entrega. Os textos não o vão prometer." |
| Com promessa sem dado | Sim | **Não**, até preencher ou retirar | Mostra a frase e o dado em falta |
| Com promessa que contradiz o dado | Sim | **Não**, até corrigir | Mostra os dois valores |
| Digital, serviço ou levantamento | Sim | Sim | **Nenhum** sobre transporte |

Os avisos são de nível A (D-1C-8): informam e não pedem resposta. O tipo "serviço" não existe hoje em `produtos`; o contrato fica preparado, mas criá-lo é outra decisão.

### 19.10 T2.8: remover promessas automáticas

| | |
|---|---|
| **Problema** | O próprio sistema promete o que ninguém confirmou |
| **Alternativas** | a) manter · b) manter com aviso "rascunho por confirmar" · c) remover quando não há dado |
| **Recomendação** | **c**. Um aviso não retira a promessa do texto que se copia |
| **Evidência** | `copy.ts:39` e `:40`; `ia/copy/simulado.ts:47` |
| **MVP-1B** | Regra explícita no Copywriter e verificação no Revisor |
| **Migração 1** | Nenhum |
| **Risco residual** | Os textos já copiados ou aprovados não mudam |
| **Estado** | **PENDENTE** |

| Promessa | Existe hoje como texto fixo? | Tratamento proposto |
|---|---|---|
| Entrega rápida | **Sim**, em todos os físicos e suplementos | Remover. Com prazo declarado, escrever o prazo |
| Acesso imediato | **Sim**, em todos os infoprodutos | Só com prazo "imediato" declarado |
| Entrega gratuita | Não. A IA pode escrevê-la | Só com custo gratuito, na zona declarada |
| Cobertura nacional | Não. A IA pode escrevê-la | Só com "todo o país" escolhido |
| Prazo garantido | Não. A IA pode escrevê-lo | Só com prazo marcado como garantido |

**Dependência da D-1C-11.** São perguntas diferentes: a D-1C-11 decide **quando** os textos imediatos aparecem; a T2.8 decide **o que** podem dizer. A T2.8 pode ser aprovada antes, mas as duas mexem nos mesmos textos e convém executá-las juntas. A 13.10 já nota que "como hoje" deixou de ser compatível com a salvaguarda 3.

**Contrato a alterar:** a MVP-1A (secção 7, n.º 8, e T10) mantém estes textos e os seus testes sem alterações. `copy.test.ts:50` exige "Acesso imediato". Sem autorização para alterar esse contrato, a T2.8 não pode ser executada. "Respondemos rápido" não é entrega: fica com a D-1C-11.

### 19.11 T2.9: inclusão na migração 1

| | |
|---|---|
| **Problema** | O contador e o instantâneo nascem na migração 1. Sem T2, teriam de ser alterados depois |
| **Alternativas** | a) incluir na migração 1 · b) migração aditiva própria, depois · c) migração própria, antes |
| **Recomendação** | **a**, se T2.1 a T2.6 forem aprovadas antes do desenho. Caso contrário, **b** |
| **Evidência** | Âmbito material (15.1), sequência A a D (secção 17) |
| **MVP-1B** | Nenhum enquanto as colunas estiverem vazias |
| **Migração 1** | Mais objetos para testar: ver 19.14 |
| **Risco residual** | Uma migração maior é mais difícil de rever e de desfazer |
| **Estado** | **PENDENTE** |

### 19.12 Invariantes propostos

| # | Invariante | Cumprido hoje? |
|---|---|---|
| E1 | Nenhuma promessa logística é confirmada por omissão | **Não**: o COD vem marcado e "Entrega rápida" é fixa |
| E2 | COD não significa entrega rápida | **Não**: `copy.ts:40` junta as duas na mesma frase |
| E3 | COD não significa entrega gratuita | Sim nos textos fixos; a IA não tem regra |
| E4 | O custo do vendedor e o custo do cliente são informações distintas | Em parte: só existe o do vendedor |
| E5 | Não informado não equivale a custo zero | Não se aplica ainda: não há campo |
| E6 | Uma alteração material invalida a aprovação comercial | Ainda não: H1 está aprovada, por implementar |
| E7 | Importar nunca aprova ofertas | Sim: hoje não existe aprovação de ofertas. A manter |
| E8 | O Revisor usa os mesmos dados comerciais do Copywriter | **Não**: ver abaixo |

**Sobre E8.** O Copywriter recebe da oferta as objeções, a headline, o nome e o ângulo, e do produto o público e o nicho. O Revisor não recebe nenhum destes. Para cumprir E8, os dois devem ler **o mesmo instantâneo da oferta aprovada**. Mudar o que o Revisor recebe depende também da D-1C-12 e altera a MVP-1A.

### 19.13 Dependências

| Dependência | Relação com T2 | Bloqueia? |
|---|---|---|
| D-1C-11 | Partilha os textos com a T2.8 | Não a decisão; convém executar em conjunto |
| D-1C-12 | E8 e as verificações novas do Revisor | Sim, na parte do Revisor |
| H1 e H1.1 | O contrato entra no contador; a quarta condição da H1.1 passa a verificar a entrega | Não |
| T1 e T1.1 | O instantâneo guarda o contrato. As condições AB-1 a AB-10 não mudam | Não |
| T1.2 | As condições dentro do ato seguem a regra que vier a ser decidida para contas excluídas | Não a T2; T1.2 continua a condicionar a Etapa C |
| MVP-1A | Camada 1 do Revisor, textos por modelos e T10 | **Sim**, para T2.8 e Revisor: exige alteração autorizada |
| MVP-1B | Instruções e reserva de custo; versões e decisões iguais | Não |
| Importação e exportação | Nova versão do formato. Uma aplicação antiga ignora o contrato sem avisar | Não, com T2.6 |
| Versões comerciais | Só contam as alterações materiais da 18.8 | Não |
| Revisor determinístico | Ganha a verificação de entrega. O custo de entrega só é aceite em frases sobre entrega | Depende da MVP-1A |
| Revisor com IA | Recebe as condições. Pode reprovar o que as regras não apanham | A validade do parecer é a T5 |
| Impacto financeiro | A margem desconta todo o custo de entrega, mesmo que o cliente o pague | Não. Precisa de análise própria |

**Enquanto a margem não for revista,** o custo pago pelo cliente não entra no cálculo. A margem mostrada fica igual ou inferior à real, desde que o custo do vendedor esteja certo.

Nenhuma destas dependências é resolvida aqui.

### 19.14 Impacto na migração 1

| Objeto | Proposta | Compatível com T1 e T1.1? |
|---|---|---|
| Contrato em `ofertas` | Coluna opcional, vazia | Sim |
| Notas internas em `ofertas` | Coluna opcional, vazia, fora do contador | Sim |
| Verificação estrutural | Aceita vazio; recusa versões e campos desconhecidos | Sim |
| Contador material | Inclui o contrato desde a criação; acrescentar as colunas não o altera | Sim: já previsto |
| Coerência do COD | Só atua quando existe contrato | Sim: inativa no início |
| COD por omissão na base | Retirar o "verdadeiro"; não muda linhas existentes | Sim. A aplicação atual envia sempre o campo |
| Instantâneo dos atos | Formato já com o contrato | Sim: a gravação de atos continua fechada |
| RLS | Sem políticas novas | Sim |

**Sequência:** A cria tudo vazio; B põe a aplicação a ler e a gravar o contrato; C abre a gravação de atos; D não tem trabalho próprio de T2.

**Reversão:** se a aplicação voltar à versão anterior depois da Etapa B, as ofertas continuam a funcionar, o contrato fica guardado sem ser mostrado e o COD fica no valor prudente. Não é preciso apagar colunas.

### 19.15 Riscos residuais

1. O vendedor pode declarar condições que não cumpre. O sistema regista quem confirmou, não verifica a entrega.
2. As regras por expressões falham em formas novas.
3. Até haver implementação, "Entrega rápida", "Acesso imediato" e o COD por omissão continuam **em produção**.
4. A aplicação não controla a segmentação do anúncio face às zonas.
5. A migração 1 cresce.
6. **NÃO VERIFICADO:** cobertura real da operação, quantas ofertas têm COD por omissão, comportamento na base de testes, políticas da Meta e regras angolanas de informação ao consumidor.

### 19.16 O que o proprietário tem de decidir

| # | Pergunta | Recomendação |
|---|---|---|
| T2.1 | Contrato estruturado, com o mínimo da 19.3? | Sim |
| T2.2 | Na oferta? | Sim |
| T2.3 | JSON com versão, com validação estrutural na base? | Sim |
| T2.4 | Uma linha por zona, já na primeira versão? | Sim |
| T2.5 | COD por zona? | Sim. **Indicar em que zonas a operação o aceita** |
| T2.6 | Ausente = não informado, também no formulário? | Sim |
| T2.7 | Aprovar sem condições, se não houver promessas? | Sim, com avisos |
| T2.8 | Remover as promessas automáticas e autorizar a alteração à MVP-1A? | Sim |
| T2.9 | Incluir na migração 1? | Sim, se T2.1 a T2.6 forem aprovadas |

**Ordem útil:** T2.1 a T2.4 em conjunto; depois T2.5; T2.6 e T2.8 podem ser decididas em separado; T2.9 no fim. Se T2.1 for recusada, T2.2 a T2.5 e T2.9 deixam de se aplicar; T2.6 e T2.8 continuam válidas.

### 19.17 Estado depois desta proposta

| Item | Estado |
|---|---|
| T1 e T1.1 | **APROVADAS**, por implementar |
| T1.2 | PENDENTE |
| T2.1 a T2.9 | **PENDENTES**: consolidadas como propostas |
| T3 a T5 | PENDENTES |
| D-1C-7 a D-1C-9 | **APROVADAS**, por implementar |
| H1, H1.1, H2, H3, H3.1 e H3.2 | **APROVADAS**, por implementar |
| D-1C-10 a D-1C-14 | PENDENTES |
| MVP-1C1 | **AINDA NÃO APROVADA** |
| MVP-1C2 e MVP-1C3 | **NÃO AUTORIZADAS** |
| Migrações 1 e 2 | **NÃO AUTORIZADAS** |

O roteiro, os departamentos, os agentes e o VendaFlow Brain não mudam.

---

## 20. Deliberação formal — T2.1 a T2.9

> **DATA:** 28/12/2026.
> **ESTADO: APROVADAS PELO PROPRIETÁRIO.** T2.8 tem limite de autorização; T2.9 tem implementação condicionada.
> **A aprovação é arquitetural.** Não autoriza código, SQL, migrações, RLS, alteração de outros contratos, ativação de regras, commit, push nem publicação. Cada etapa exige Micro-PRD e autorização próprios.
> **COBERTURA REAL DO COD (pagamento na entrega): NÃO CONFIRMADA.** Aprovar a T2.5 não confirma nenhuma zona.
> **Leitura do documento:** as secções 1 a 19 ficam intactas, como histórico. Onde a contradigam, prevalece esta secção. O restante detalhe das secções 18 e 19 é **referência de trabalho, não aprovada**.
> **Nada foi implementado nem testado.**

### 20.1 T2.1: contrato comercial estruturado — APROVADA

As condições de entrega passam a ter um contrato estruturado, com **campos opcionais**. O contrato distingue:

| Situação | Significado |
|---|---|
| Informação confirmada | Uma pessoa confirmou-a |
| Informação não declarada | O vendedor não respondeu |
| Informação não aplicável | A pergunta não faz sentido nesta oferta |
| Condição pendente de revisão | Está declarada, mas ainda ninguém a confirmou |

**Guardar uma oferta não confirma as suas condições.**

### 20.2 T2.2: condições associadas à oferta — APROVADA

1. As condições pertencem à **oferta**.
2. Não passam automaticamente para as outras ofertas do mesmo produto.
3. Não são duplicadas automaticamente em `produtos`.
4. Duas ofertas do mesmo produto podem ter condições logísticas diferentes.

### 20.3 T2.3: JSON com versão, validado no servidor e na base — APROVADA

| Requisito | Conteúdo |
|---|---|
| Versão | Explícita em cada contrato |
| Estrutura | Previsível, com campos opcionais |
| Tipos e valores | Controlados e validados |
| Estruturas inválidas | Rejeitadas |
| Importação | Compatível |
| Dados antigos | Compatíveis: continuam a abrir |
| Instantâneos | Preservados com a versão que tinham |

**Consequência já verificada (19.2):** as ofertas são gravadas diretamente do navegador para a base. Nessa gravação, a validação da base é a única barreira.

Rejeitar uma estrutura inválida **ao gravar** não pode esconder uma oferta **ao ler**. Bibliotecas, esquema e validadores ficam por escolher.

### 20.4 T2.4: condições por zona — APROVADA

Suportadas desde a primeira versão. Cada zona pode declarar: identificação, modalidade de entrega, prazo mínimo, prazo máximo, unidade temporal, prazo estimado ou garantido, custo cobrado ao cliente, moeda e condições especiais.

- Todos são opcionais quando não se apliquem.
- **Não se presume cobertura nacional.**
- **Não se inventam zonas de operação.**

### 20.5 T2.5: COD por zona — APROVADA

O COD é configurável por zona. **A cobertura real ainda não foi confirmada pelo proprietário.** Por isso:

1. Não se assume COD em todas as zonas.
2. Não se assume COD em toda a Luanda.
3. Não se assume COD em todas as províncias de Angola.
4. Não se assume COD internacional.
5. Falta de informação não é cobertura confirmada.
6. Não se cria uma lista fictícia de zonas autorizadas.

As zonas reais serão configuradas mais tarde, com informação comercial confirmada. **A decisão de arquitetura não confirma cobertura logística.**

### 20.6 T2.6: COD ausente deixa de significar SIM — APROVADA

| Estado | Significado |
|---|---|
| **SIM** | O vendedor declarou que aceita |
| **NÃO** | O vendedor declarou que não aceita |
| **NÃO INFORMADO** | Não há resposta. **Não é uma confirmação** |

- Aplica-se à importação **e** ao formulário, que terá de permitir os três estados.
- **Requisito futuro:** compatibilidade com registos e ficheiros antigos.
- Não há atualização automática de dados existentes. Importadores e formulários ficam como estão.

### 20.7 T2.7: oferta sem condições de entrega — APROVADA

Uma oferta pode ser guardada, revista e aprovada sem condições de entrega, se:

1. não tiver promessas logísticas por confirmar;
2. não apresentar dados inventados;
3. não confundir falta de informação com entrega gratuita;
4. não presumir prazo nem cobertura;
5. mostrar um aviso quando for relevante para produtos físicos;
6. não exigir entrega física a produtos digitais ou serviços.

Uma afirmação logística usada num texto precisa de suporte comercial adequado.

### 20.8 T2.8: fim das promessas automáticas — APROVADA COM LIMITE DE AUTORIZAÇÃO

A arquitetura deve eliminar promessas comerciais automáticas sem fundamento confirmado. Exemplos: "Entrega rápida", "Acesso imediato depois do pagamento", "Entrega gratuita", "Cobertura nacional" e "Prazo garantido". Só podem ser usadas com dados ou condições verificáveis que as sustentem.

**Limite:** autoriza **exclusivamente** a formalização documental. **Não autoriza** modificar o contrato MVP-1A, o código do Copywriter, os modelos de texto ou o Revisor, executar testes de implementação nem publicar.

**Dependências:**
- **D-1C-11: PENDENTE.**
- A harmonização da MVP-1A (secção 7, n.º 8, e T10) exige autorização própria.

Até lá, "Entrega rápida" e "Acesso imediato" **continuam nos textos em produção**.

### 20.9 T2.9: estrutura na futura migração 1 — APROVADA COM IMPLEMENTAÇÃO CONDICIONADA

A estrutura comercial de entrega entra no **desenho** da futura migração 1 aditiva. Pressupõe compatibilidade com T1, T1.1, H1, H1.1, D-1C-7, D-1C-8, D-1C-9, a estrutura de atos comerciais e os instantâneos de aprovação.

**Não autoriza criar nem executar a migração.** A estratégia final depende da auditoria das dependências.

### 20.10 Invariantes

| # | Invariante |
|---|---|
| **I-T2-01** | Nenhuma promessa logística é confirmada por omissão |
| **I-T2-02** | COD não significa entrega rápida |
| **I-T2-03** | COD não significa entrega gratuita |
| **I-T2-04** | O custo do vendedor é diferente do custo cobrado ao cliente |
| **I-T2-05** | Não informado, gratuito, zero e não aplicável são estados distintos |
| **I-T2-06** | Alterações comerciais materiais invalidam a aprovação anterior |
| **I-T2-07** | Importar ou guardar não aprova automaticamente uma oferta |
| **I-T2-08** | Copywriter e Revisor usam o mesmo contexto comercial confirmado |
| **I-T2-09** | As condições de uma zona não se extrapolam para zonas não confirmadas |
| **I-T2-10** | A confirmação humana não prova o cumprimento efetivo da entrega |

Substituem a lista E1 a E8 da 19.12. **São regras para o futuro:** a aplicação atual ainda não cumpre I-T2-01, I-T2-02 nem I-T2-08 (evidência em 19.12).

### 20.11 Materialidade

Invalidam a aprovação comercial as alterações de:

| Alteração | Exemplo |
|---|---|
| Prazo | 24 horas para 48 horas |
| Unidade temporal | Horas para dias |
| Custo ao cliente | Gratuito para 1.000 Kz |
| Cobertura | Acrescentar ou retirar uma zona |
| Modalidade logística | Entrega para levantamento |
| Estado do COD | Não informado para SIM |
| Garantia logística | Estimado para garantido |
| Condições especiais comercialmente relevantes | Uma restrição visível ao cliente |

Os exemplos são ilustrativos: não descrevem a operação real.

**H1 mantém-se:** a sequência A → B → A **não** restaura a aprovação. Contadores, triggers e funções não mudam nesta etapa. As alterações não materiais seguem a 15.1.

### 20.12 Dependências e impactos futuros

| Área | Impacto futuro | O que falta |
|---|---|---|
| Contrato MVP-1A | Textos por modelos, T10 e camada 1 do Revisor | Autorização própria |
| Contrato MVP-1B | Mais contexto nas instruções; reserva de custo por medir | Avaliação própria |
| Copywriter de Conteúdo | Só afirma o que está suportado, com a zona | Alteração à MVP-1A |
| Copywriter de Conversa | O mesmo nas objeções e na mensagem de WhatsApp | Alteração à MVP-1A |
| Revisor determinístico | Comparar as afirmações com os dados; aceitar o custo de entrega só em frases sobre entrega | D-1C-12 e MVP-1A |
| Revisor com IA | Receber o mesmo contexto do Copywriter (I-T2-08) | D-1C-12; T5 para a validade do parecer |
| Modelos comerciais | Retirar as promessas sem fundamento | D-1C-11 e MVP-1A |
| Importação e exportação | Três estados do COD, contrato e nova versão do formato | Desenho |
| Versionamento | O contrato entra na revisão material | Migração 1 |
| Histórico de aprovação | O instantâneo guarda o contrato e a versão | T1, T1.1; T1.2 para contas excluídas |
| VendaFlow Brain | Uma preferência guardada ("diz sempre entrega grátis") não pode servir de confirmação | Regra a definir no desenho |
| Análise financeira | O custo cobrado ao cliente **pode exigir rever a fórmula da margem**, que hoje desconta toda a entrega | Análise própria. A fórmula não muda |
| Migração 1 | Ver 20.13 | Autorização |

### 20.13 Impacto nas migrações

| Migração | Efeito desta deliberação |
|---|---|
| **1 (aditiva)** | O desenho inclui o contrato em `ofertas`, a validação na base, a sua entrada na revisão material e no instantâneo. Sem preencher dados existentes |
| **2** | Sem trabalho próprio de T2 identificado |

A sequência A a D da secção 17 mantém-se: gravação de atos fechada no início e abertura independente (T1.1).

**Por harmonizar no desenho**, porque a deliberação não os fecha:

| # | Ponto |
|---|---|
| 1 | **Modalidade:** a 19.3 punha o tipo de disponibilização na oferta e adiava a modalidade. A T2.4 aprova a modalidade **por zona**. Falta definir como convivem |
| 2 | **Moeda por zona:** a 18.7 propunha não a pedir. A T2.4 inclui-a. O MVP só trata kwanzas: falta a regra para moedas diferentes na mesma oferta |
| 3 | **"Confirmada" e "pendente de revisão":** falta definir se são guardadas ou calculadas a partir dos atos. A 18.6 recomenda calcular, para o navegador não poder declarar uma confirmação |
| 4 | **Coluna `pagamento_na_entrega`:** falta definir como convive com o COD por zona e com ofertas antigas. A 19.7 é uma proposta |
| 5 | **Custo zero:** falta definir se é aceite como custo ao cliente ou se obriga a escolher "gratuito" |

### 20.14 Riscos residuais

1. Até haver implementação, a aplicação continua a escrever promessas sem confirmação e a marcar o COD por omissão.
2. Nas ofertas existentes não se distingue um SIM escolhido de um SIM por omissão.
3. O vendedor pode confirmar condições que não cumpre (I-T2-10).
4. As regras por expressões não apanham todas as promessas; a revisão humana continua necessária.
5. A migração 1 fica maior e mais difícil de rever.
6. **NÃO VERIFICADO:** cobertura real do COD, comportamento na base de testes, políticas da Meta e regras angolanas de informação ao consumidor.

### 20.15 Estado depois da deliberação

| Item | Estado |
|---|---|
| T1 e T1.1 | **APROVADAS**, por implementar |
| T1.2 | PENDENTE |
| T2.1 a T2.7 | **APROVADAS**, por implementar |
| T2.8 | **APROVADA COM LIMITE DE AUTORIZAÇÃO**: só documentação |
| T2.9 | **APROVADA COM IMPLEMENTAÇÃO CONDICIONADA** |
| T3 a T5 | PENDENTES |
| D-1C-7 a D-1C-9 | **APROVADAS**, por implementar |
| H1, H1.1, H2, H3, H3.1 e H3.2 | **APROVADAS**, por implementar |
| D-1C-10 a D-1C-14 | PENDENTES |
| H4 e H5 | PENDENTES |
| MVP-1C1 | **AINDA NÃO APROVADA** |
| MVP-1C2 e MVP-1C3 | **NÃO AUTORIZADAS** |
| Migrações 1 e 2 | **NÃO AUTORIZADAS** |
| Política de retenção | PENDENTE |
| Exclusão de contas | PENDENTE |
| Cobertura real do COD | **NÃO CONFIRMADA** |

O PRD-V2 não muda: fases oficiais, nove departamentos, 21 agentes, VendaFlow Brain, fluxo estratégico, pesquisa de produtos, estratégia comercial, criação de ofertas, geração de anúncios e monitorização. As decisões reforçam a integridade comercial.

---

## 21. Auditoria da confirmação comercial — origem e validade

> **DATA:** 28/12/2026.
> **ESTADO: PROPOSTA — AGUARDA APROVAÇÃO FORMAL DO PROPRIETÁRIO.**
> **Pergunta:** a confirmação deve ser guardada como campo da oferta ou derivada dos atos comerciais aprovados?
> **Resposta proposta:** derivada. A oferta guarda só o que o vendedor **declarou**; a confirmação é lida dos **atos** válidos para a versão atual (alternativa C).
> **Âmbito:** só o ponto 3 da 20.13. Os outros quatro pontos, T1.2 e T3 a T5 não são resolvidos aqui.
> **Nada foi implementado nem testado.** A análise vem da leitura do código e das migrações do repositório. O comportamento de bloqueios é o esperado do PostgreSQL e tem de ser provado na base de testes.

### 21.1 Inventário: o que existe hoje

**CONFIRMADO NO CÓDIGO.** `mig.` = `supabase/migrations/`.

| Elemento | Onde | Quem o controla | Significado real |
|---|---|---|---|
| Confirmação de condições em `ofertas` | `mig. 20261213090000`, linhas 4–31 | — | **Não existe** nenhum campo |
| `pagamento_na_entrega` | Mesma migração, linha 19: `not null default true` | Navegador | Declaração, ou simples omissão |
| Escrita em `ofertas` e `produtos` | `mig. 20261213150000`, linhas 35–42; RLS em `mig. 20261213090000`, linhas 45–58 | Navegador: `use-produtos.ts:210`, `:232` e `:259` | O dono altera **qualquer coluna** das suas linhas |
| `produtos.estado = 'aprovado'` | `mig. 20261212120000`, linhas 27–28; `ficha-produto.tsx:169` | Navegador | Etapa de trabalho do produto. **Não é aprovação comercial** |
| `entregaveis.estado = 'aprovado'` | `mig. 20261220120000`, linhas 307–424 | Base, por `decidir_entregavel` | O utilizador aprovou **um texto**, não a oferta |
| `parecer_revisor` e `validado_tecnica` | `mig. 20261219130000`, linhas 29–42 e 97–107 | Servidor | O Revisor aprovou o texto |
| `validado_preferencia` | `mig. 20261213120000`; Integridade, 7.2 | Em textos, a base; em `preferencias` e `marcas`, o navegador | Preferência do utilizador |
| `validado_comercial` | `mig. 20261219130000`, linhas 71–76 | Ninguém até ao MVP-2 | Resultado real no mercado. **Não é a aprovação comercial desta secção** |
| Versão | `entregaveis.versao` | Base | Versão do **texto**. `ofertas` e `produtos` não têm versão |
| `contexto_geracao` | `geracao.ts:357–365` | Servidor | Modelo, custos, marca e avisos. **Não guarda** as condições nem a versão da oferta |
| `decisoes_entregaveis` | `mig. 20261220120000`, linhas 247–298 | Base | Histórico que não se altera, com data da base e chave do clique |

**Funções privilegiadas (`SECURITY DEFINER`):** cinco financeiras (`mig. 20261218120000`), cinco de escrita de textos (`mig. 20261221120000`) e `decidir_entregavel`. Só esta última pode ser executada pela sessão do utilizador. **Nenhuma trata da oferta.**

**SÓ PROPOSTO OU APROVADO NO CONTRATO, sem código:** `atos_oferta` (13.3), contador de revisão material (15.1), arquivamento (15.4), contrato de entrega (20.1 a 20.4) e abertura da gravação (17.2).

### 21.2 O risco central

**Um utilizador pode declarar uma condição como aprovada, se a confirmação for um campo da oferta? Sim.**

1. A permissão de escrita em `ofertas` é dada à tabela inteira. Uma coluna nova, como `entrega_confirmada`, **nasce editável pelo navegador**.
2. O RLS verifica **de quem é a linha**, não o que lá se escreve.
3. A importação grava pelo mesmo caminho (`use-produtos.ts:257–282`): um ficheiro com `confirmada: true` criaria uma confirmação sem que ninguém a visse.
4. O mesmo se aplica **ao contador de revisão material e à marca de arquivado**: se a base não os proteger, o navegador também os pode alterar.

**O risco já existe hoje.** Quando `pagamento_na_entrega` é `true`, a aplicação diz ao Revisor: "O pagamento na entrega **está confirmado** nesta oferta" (`instrucoes.ts:127–128`). Mas a coluna vem a `true` por omissão. **Uma omissão é apresentada à IA como confirmação**, contra I-T2-01. Corrigir o texto depende da MVP-1A e da D-1C-12; aqui só fica registado.

**Três conceitos que não se confundem:**

| | A. Informação declarada | B. Confirmação humana | C. Aprovação comercial |
|---|---|---|---|
| O que é | O vendedor escreveu um dado | O vendedor confirmou essa declaração na revisão | O servidor validou a operação e registou a aprovação da versão atual |
| Onde fica | Na oferta | Num ato de revisão | Num ato de aprovação |
| Quem escreve | O navegador | Só o servidor, por função da base | Só o servidor, por função da base |
| Prova | Que o dado foi introduzido | Quem confirmou, quando e o quê | Que a versão foi aprovada segundo as regras |
| **Não prova** | Que é verdade | Que é verdade | Que a entrega se vai cumprir |

**Nenhum é verificação independente.** Como o dono da oferta é também quem a confirma, o sistema garante **registo e responsabilidade**, não a verdade.

### 21.3 Alternativas

- **A:** um booleano de confirmação na oferta.
- **B:** a confirmação existe só nos atos, sem regra que a compare com os dados atuais. O último ato decide.
- **C:** a oferta guarda as declarações; a confirmação é calculada a partir dos atos **e** da versão material atual.

| Critério | A. Booleano na oferta | B. Só atos | C. Declarações + atos |
|---|---|---|---|
| Segurança | **Fraca:** editável pelo navegador, salvo proteção extra | Boa | Boa |
| Rastreabilidade | Nenhuma: não diz quem, quando nem o quê | Completa | Completa |
| Compatibilidade com RLS | O RLS não protege colunas | Boa: o dono só lê | Boa: o dono só lê |
| Integridade transacional | Dois valores a manter iguais | Um registo, mas sem ligação ao presente | Verificada sob bloqueio (21.6) |
| Desatualização após edição | Fica `true` se ninguém o limpar | **Continua a parecer válida** | Deixa de valer assim que a versão avança |
| H1 (A → B → A) | Falha: pode voltar a `true` | Falha sem comparar versões | Cumpre |
| T1 | Fora do histórico protegido | Cumpre | Cumpre |
| D-1C-9 (13.3) | **Contraria** | Cumpre em parte | Cumpre |
| Impacto na MVP-1B | Baixo, com proteção falsa | Médio | Médio: verificar ao gerar e ao aprovar |
| Impacto na migração 1 | Uma coluna mais a sua proteção | Tabela de atos | Tabela de atos, contador e regra de cálculo. **Já previstos** (15.8) |
| Contra | Fácil e enganadora | Incompleta | Mais trabalho; a regra de cálculo tem de ser única |

**Variante de A avaliada:** booleano protegido por trigger. Resolve a escrita pelo navegador, mas continua sem histórico e cria uma segunda fonte, que pode divergir dos atos.

### 21.4 Recomendação (NÃO APROVADA)

**Alternativa C**, com seis regras:

1. **A oferta nunca guarda "confirmada" nem "aprovada".** O contrato de entrega recusa essas chaves, também na importação.
2. **Uma só regra de cálculo, na base.** A interface mostra o resultado e o servidor volta a verificar. Não se repete a regra em TypeScript.
3. **O cálculo respeita o RLS** de quem consulta: ninguém vê o estado de ofertas alheias.
4. **Em caso de dúvida, não está aprovada.** Se os atos não puderem ser lidos, o estado é "não verificado".
5. **As funções que gravam atos ficam só para o servidor** (12.6). O utilizador vem da sessão verificada (I3). `decidir_entregavel` continua a única exceção para a sessão.
6. **Sem cópia do estado na oferta.** Se um dia for precisa por desempenho, exige decisão própria e nunca serve para autorizar.

**Nome:** usar "aprovação comercial da oferta" e nunca `validado_comercial`, que já significa resultado real no mercado.

### 21.5 Modelo de estados proposto

**Por condição declarada.** Calculado, não gravado:

| Estado | Quando |
|---|---|
| **Não informada** | Não há declaração. Nunca passa a confirmada por omissão |
| **Não aplicável** | Declarada como tal; também precisa de revisão |
| **Pendente de revisão** | Há declaração, mas nenhum ato a confirma na versão atual |
| **Confirmada** | Um ato de revisão confirma **esse valor** na versão atual |
| **Desatualizada** | Foi confirmada numa versão anterior. Vale como pendente |

**Por oferta.** Calculado, não gravado:

| Estado | Quando |
|---|---|
| **Sem revisão** | Não há atos |
| **Em revisão** | Há revisão da versão atual, com pendentes ou bloqueios |
| **Revista** | A revisão da versão atual está completa; falta aprovar |
| **Aprovada** | A última aprovação é da versão atual e a oferta não está arquivada |
| **Desatualizada** | Já teve revisão ou aprovação, mas a versão avançou |
| **Não verificado** | A gravação de atos está fechada ou os atos não puderam ser lidos |

O arquivamento é uma marca à parte e impede "aprovada" de ter efeito. Uma oferta pode ser aprovada com condições **não informadas**, nos termos da T2.7: a aprovação não as transforma em confirmadas.

### 21.6 Versão material: o que cada ato liga

| Elemento | Proposta |
|---|---|
| Ato | Identificador e número de ordem, criados pela base |
| Oferta e produto | Os que estavam ligados no momento do ato |
| Utilizador | Da sessão verificada pelo servidor; a base confirma que é o dono |
| Versão material | **Duas:** a da oferta e a do produto. Mudar o produto afeta todas as suas ofertas (14.1) |
| Condições comerciais | Instantâneo construído pela base, com a versão do contrato de entrega |
| Data | Relógio da base |
| Estado da revisão | O de cada afirmação, incluindo as condições de entrega (12.4) |
| Aprovação | Indica a revisão que aceita, da mesma versão |

**Aprovada** exige, ao mesmo tempo: última aprovação com as duas versões iguais às atuais, instantâneo igual aos dados atuais e oferta não arquivada. O instantâneo é uma segunda defesa; **não substitui a versão**.

**O contador só é mexido pela base.** O valor enviado pelo navegador é ignorado, na criação, na edição e na importação. Só avança e nunca recua.

| Situação | Resultado |
|---|---|
| Alteração material | A versão avança; confirmações e aprovação ficam desatualizadas |
| Gravação sem alteração | A versão não avança; nada se perde. A comparação ignora diferenças só de formato |
| A → B → A | A versão avança duas vezes. A aprovação **não** volta |
| Reutilização de texto | Segue H1.1: nova aprovação da oferta e as cinco condições da 15.2. O registo depende de T4; a validade do parecer, de T5 |
| Arquivar e restaurar | Os atos ficam. Se restaurar devolve o efeito da aprovação, sem alteração material, **fica por decidir**. Recomendo exigir nova aprovação |
| Importação | É uma gravação normal: pode avançar a versão, nunca cria atos nem os traz do ficheiro |
| Oferta recriada com o mesmo id | Não herda atos (17.5). Com atos, a ligação que impede apagar evita o caso |

**Confirmações anteriores:** a 14.1 (n.º 5) sugere mostrar já confirmado o que não mudou. Para respeitar H1, deve ser apenas uma **sugestão pré-preenchida**: só conta depois de um novo ato.

### 21.7 Concorrência

**Cenário:** o vendedor vê a versão 5 e carrega em aprovar. Ao mesmo tempo, noutro dispositivo, a oferta passa à versão 6.

| Ordem | Resultado exigido |
|---|---|
| A edição grava primeiro | A aprovação espera, relê a versão 6, vê que o pedido era para a 5 e **recusa**: "A oferta mudou. Reveja-a." |
| A aprovação grava primeiro | Fica o ato da versão 5; a edição grava a seguir a versão 6. O estado passa a **desatualizada** |
| O produto muda durante a aprovação | Igual, com a versão do produto |
| Dois cliques em aprovar | A mesma chave devolve o mesmo ato |
| A oferta é apagada ou arquivada durante a aprovação | Ou é recusada, ou fica um ato íntegro. Nunca um ato sem oferta |

**Onde bloquear e verificar:**

| Operação | Bloqueio | Verificação |
|---|---|---|
| Editar oferta ou produto | O da própria gravação | A base compara e avança a versão na mesma transação |
| Rever ou aprovar a oferta | Produto e depois oferta | Dono, arquivo e versões vistas pelo utilizador, **depois** de obter o bloqueio |
| Criar versão de texto (Etapa D) | Produto e depois oferta | A versão **lida para gerar** ainda é a atual e está aprovada |
| Aprovar texto (Etapa D) | Produto, oferta e texto | O texto nasceu da versão aprovada e atual |

**Três pontos encontrados no código:**
1. **Leitura e gravação separadas.** A geração lê a oferta e o produto em duas consultas (`leitura.ts:69` e `:75`) e só depois cria a versão, noutra transação (`geracao.ts:329` e `:366`). A versão lida tem de seguir no pedido e ser verificada ao criar.
2. **Ordem dos bloqueios.** `decidir_entregavel` bloqueia primeiro o texto (linhas 363–365). Na Etapa D, tem de identificar a oferta sem bloquear, seguir a ordem produto → oferta → texto e reler o texto depois.
3. **Risco de bloqueio mútuo (HIPÓTESE, por testar).** Mudar o produto de uma oferta bloqueia a oferta e depois a chave do produto; aprovar faz o inverso. O tipo de bloqueio do produto tem de impedir edições sem chocar com essa verificação de chave. Se houver conflito, a operação falha, nada fica gravado e o utilizador repete.

### 21.8 Invariantes propostos

| # | Invariante |
|---|---|
| **CF-01** | Nenhum campo da oferta declara confirmação ou aprovação |
| **CF-02** | O navegador não grava atos nem altera a versão material |
| **CF-03** | Guardar, importar ou gerar textos não confirma nem aprova |
| **CF-04** | O que não está informado nunca aparece como confirmado, incluindo o COD |
| **CF-05** | Um ato só vale para a versão exata da oferta e do produto em que foi feito |
| **CF-06** | A versão material nunca recua; repor o conteúdo não recupera atos antigos |
| **CF-07** | A comparação de versões e a gravação do ato ocorrem na mesma transação, com os registos bloqueados |
| **CF-08** | O pedido indica as versões que o utilizador viu; se não forem as atuais, é recusado |
| **CF-09** | Repetir o mesmo clique devolve o mesmo ato, com o estado **atual** recalculado, que pode já ser "desatualizada" |
| **CF-10** | Há uma só regra de cálculo do estado; em caso de dúvida, não está aprovada |
| **CF-11** | Copywriter e Revisor recebem o mesmo instantâneo, com o que está confirmado separado do que não está |
| **CF-12** | Confirmar ou aprovar não prova o cumprimento da entrega |

Completam I-T2-01 a I-T2-10 e I1 a I10; não os substituem.

### 21.9 O intervalo entre migrações

A sequência A → B → C → D (17.4) não muda.

| Etapa | Estado mostrado | Risco | Proteção |
|---|---|---|---|
| **A. Estruturas** | Nenhum: a aplicação publicada desconhece os campos | Colunas novas editáveis pelo navegador | Proteção do contador e do arquivo **na própria migração 1**; atos sem permissão de gravação |
| **B. Compatibilidade** | Só "declarada", "não informada" ou "não verificado" | A interface mostrar "confirmada" cedo demais | Proibir "confirmada" e "aprovada" enquanto a gravação estiver fechada |
| **C. Abertura** | Estados completos | Pensar que a aprovação já bloqueia | Aviso: "A aprovação fica registada, mas ainda não impede gerar textos" |
| **D. Bloqueios** | Estados completos, com efeito | Gerações em curso durante a mudança | Ativar sem gerações em curso (12.5) |

- As ofertas existentes ficam **sem revisão**. Não se criam atos retroativos (15.6).
- Ter versão material não significa ter aprovação: o valor inicial do contador não tem significado comercial.
- A gravação permanece fechada até autorização própria e AB-1 a AB-10 cumpridas.

### 21.10 Impacto nas migrações

| Migração | Impacto |
|---|---|
| **1** | Sem coluna de confirmação. O ato guarda **duas** versões materiais e as condições no instantâneo. **Acrescento:** proteger o contador e o arquivo contra a escrita do navegador, desde o primeiro dia. A regra de cálculo pode nascer aqui, sem uso |
| **2** | Verificações com a versão lida ao gerar; nova ordem de bloqueios em `decidir_entregavel` |

O acrescento é necessário: a permissão atual sobre `ofertas` e `produtos` abrange qualquer coluna nova.

### 21.11 Dependências

| Item | Impacto |
|---|---|
| D-1C-7 | Concretizada: guardar não aprova |
| D-1C-8 | A confirmação por afirmação passa a abranger as condições de entrega |
| D-1C-9 | A alternativa C é a que a cumpre; A contraria-a |
| H1 e H1.1 | Exigem comparar versões, não só conteúdo |
| T1 e T1.1 | Os atos ficam protegidos e a gravação fechada até à Etapa C |
| T1.2 | **PENDENTE.** O ato identifica o utilizador; falta decidir o que acontece ao excluir a conta |
| T2.1 a T2.9 | Resolve o ponto 3 da 20.13, se aprovada. T2.1 distingue "confirmada" e "pendente": aqui são calculadas |
| `atos_oferta` | Passa a única origem da confirmação |
| `contexto_geracao` | Tem de guardar as duas versões, o ato de aprovação e o instantâneo usado. Hoje não guarda |
| `decidir_entregavel` | Muda só na Etapa D; as permissões ficam iguais |
| MVP-1A | Condições para gerar e aprovar (3.2 e 3.3). Exige autorização própria |
| MVP-1B | Instruções com confirmado e não confirmado separados; corrigir "está confirmado". Depende de D-1C-12. Custo por medir |
| VendaFlow Brain | Uma preferência nunca serve de confirmação. Os atos são histórico consultável |

### 21.12 Critérios para uma futura implementação (só na base de testes)

| # | Critério |
|---|---|
| CF-T1 | Gravar pelo navegador uma confirmação, uma versão ou um arquivo falsos não produz efeito |
| CF-T2 | Importar um ficheiro com "confirmada" ou "aprovada" não cria estado nem atos |
| CF-T3 | A → B → A termina em "desatualizada" |
| CF-T4 | Edição e aprovação em duas ligações, nas duas ordens, nunca deixam aprovada uma versão que não foi vista |
| CF-T5 | O mesmo ao editar o produto e ao mudar o produto da oferta, sem dados parciais em caso de bloqueio mútuo |
| CF-T6 | Repetir o clique depois de uma edição devolve o ato antigo e o estado "desatualizada" |
| CF-T7 | Outro utilizador não lê, não cria nem deduz atos alheios |
| CF-T8 | Entre as etapas A e C, nenhuma oferta aparece confirmada ou aprovada |

### 21.13 Riscos residuais

1. **O vendedor pode confirmar algo falso.** Fica o registo, não a prova.
2. **Um pedido automático com a sessão do vendedor equivale a um clique.** O sistema prova que a sessão pediu, não que uma pessoa leu.
3. **O administrador da base** pode alterar dados fora das funções. Está fora do que a aplicação controla.
4. **Cansaço de confirmar:** cada alteração material obriga a rever. As sugestões pré-preenchidas ajudam, mas podem levar a confirmar sem ler.
5. **Um campo material esquecido** no contador deixaria uma aprovação válida por engano. A comparação do instantâneo reduz o risco, se a sua lista for verificada à parte.
6. **Até à Etapa D**, a aplicação continua a apresentar o COD por omissão como confirmado ao Revisor, salvo correção autorizada antes.
7. **NÃO VERIFICADO:** bloqueios e bloqueio mútuo em execução real, desempenho do cálculo, base de testes e cobertura real do COD.

### 21.14 Decisão pendente do proprietário

| # | Decisão | Recomendação |
|---|---|---|
| **CF-A** | Origem da confirmação: A, B ou C | **C**, com as regras da 21.4, os estados da 21.5 e os invariantes da 21.8 |

**Se aprovada**, ficam para o desenho da migração 1: o efeito de restaurar uma oferta arquivada e o tipo de bloqueio do produto.

### 21.15 Estado depois da auditoria

| Item | Estado |
|---|---|
| CF-A (origem da confirmação) | **PROPOSTA. AGUARDA APROVAÇÃO** |
| Pontos 1, 2, 4 e 5 da 20.13 | PENDENTES |
| T1, T1.1, T2.1 a T2.9 | APROVADAS, como na 20.15 |
| T1.2 e T3 a T5 | PENDENTES |
| D-1C-7 a D-1C-9; H1, H1.1, H2, H3, H3.1 e H3.2 | APROVADAS, por implementar |
| D-1C-10 a D-1C-14, H4 e H5 | PENDENTES |
| Política de retenção e exclusão de contas | PENDENTES |
| MVP-1C1 | AINDA NÃO APROVADA |
| MVP-1C2, MVP-1C3 e migrações 1 e 2 | NÃO AUTORIZADAS |
| Cobertura real do COD | NÃO CONFIRMADA |

O PRD-V2 e o roadmap não mudam.

---

## 22. Deliberação formal CF-A — Origem e validade da confirmação comercial

> **DECISÃO: CF-A. ALTERNATIVA: C. ESTADO: APROVADA PELO PROPRIETÁRIO. DATA: 28/12/2026.**
> **A aprovação é arquitetural.** Não autoriza código, SQL, migrações, RLS, funções, alteração de outros contratos, abertura da gravação de atos, commit, push nem publicação. Cada etapa exige Micro-PRD e autorização próprios.
> **Leitura do documento:** as secções 1 a 21 ficam intactas, como histórico. Onde a contradigam, prevalece esta secção. O restante detalhe da secção 21 (regras da 21.4, estados da 21.5, versões da 21.6, bloqueios da 21.7 e invariantes CF-01 a CF-12) é **referência de trabalho, não aprovada**.
> **Nada foi implementado nem testado.** O servidor e a base ainda não aplicam a CF-A.

### 22.1 Alternativa aprovada

1. A oferta guarda **exclusivamente dados comerciais declarativos**.
2. A confirmação e a aprovação **não são** booleanos editáveis na oferta.
3. A validade é **calculada** a partir de atos persistidos, versões materiais e regras de autorização no servidor. Os atos são validados e controlados pelo servidor e pela base.
4. O navegador **não guarda** uma fonte independente de verdade para a aprovação.

**Efeito na 20.13:** fica resolvido o ponto 3. "Confirmada" e "pendente de revisão" são calculadas, não guardadas na oferta. Os pontos 1, 2, 4 e 5 continuam pendentes.

### 22.2 Invariantes aprovados

| # | Invariante |
|---|---|
| **CF-A-01** | Guardar uma oferta não a aprova |
| **CF-A-02** | Importar dados não confirma nem aprova uma oferta |
| **CF-A-03** | Uma confirmação humana não equivale a verificação independente da condição |
| **CF-A-04** | Só operações autorizadas pelo servidor podem criar atos |
| **CF-A-05** | Cada ato identifica o utilizador autenticado, a oferta, a versão material e o contexto comercial aplicável |
| **CF-A-06** | Alterações materiais retiram a validade às aprovações antigas |
| **CF-A-07** | A sequência A → B → A não restaura a aprovação anterior |
| **CF-A-08** | A ausência de dados ou de atos não pode ser interpretada como aprovação válida |
| **CF-A-09** | Uma aprovação de texto não equivale automaticamente à aprovação comercial da oferta |
| **CF-A-10** | A validade é verificada no servidor antes de autorizar atos protegidos |

Completam I-T2-01 a I-T2-10 e I1 a I10; não os substituem. Uma aprovação antiga perde a **validade**, não o registo: o ato permanece no histórico (15.1). A CF-A-10 não dispensa a proteção na base, exigida pela Salvaguarda 1 (13.5).

### 22.3 Dependências técnicas da implementação futura

| # | Dependência | Ligação | Estado |
|---|---|---|---|
| 1 | Contador material persistido | 15.1 | Não existe |
| 2 | Proteção contra a escrita direta pelo navegador | 21.2 | Não existe: a permissão atual abrange qualquer coluna nova de `ofertas` e `produtos` |
| 3 | `atos_oferta` | 17.1 | Não existe |
| 4 | Validação de titularidade | AB-6 | Por implementar |
| 5 | Captura da versão material em cada ato | CF-A-05 | Por desenhar |
| 6 | Integridade transacional | 21.7 | Por desenhar e testar |
| 7 | Bloqueios de concorrência | 21.7 | Por desenhar e testar |
| 8 | Verificação da versão na decisão do entregável | `decidir_entregavel`, Etapa D | Não existe; o texto também não guarda a versão da oferta de que nasceu |
| 9 | Compatibilidade com H1 | 15.1 | Por provar |
| 10 | Compatibilidade com H1.1 | 15.2 | Por provar; depende também de T4 e T5 |
| 11 | Arquivamento seguro | 15.4, AB-1 | Não existe |
| 12 | Testes na base de testes | 21.12 | Por executar |

**Por definir no desenho, sem aprovação aqui:** se cada ato guarda uma versão ou duas (oferta e produto), o tipo e a ordem dos bloqueios, o efeito de restaurar uma oferta arquivada e o lugar da regra de cálculo.

### 22.4 Sequência de implementação

A CF-A **não altera** a sequência aprovada (17.4):

| Etapa | Conteúdo | Papel da CF-A |
|---|---|---|
| **A** | Migração 1, aditiva | Estruturas, com a gravação de atos fechada |
| **B** | Compatibilidade da aplicação e arquivamento | Nenhuma oferta pode aparecer confirmada ou aprovada |
| **C** | Abertura separada da gravação de atos | Primeiros atos; a validade passa a poder ser calculada |
| **D** | Migração 2 e bloqueios | A validade passa a condicionar os atos protegidos |

A gravação de atos permanece **FECHADA** até autorização própria e cumprimento de AB-1 a AB-10 (17.2). Esta deliberação não antecipa a abertura nem dá por cumprida nenhuma dessas condições.

### 22.5 Limites de autorização

- **Autorizado:** só o registo desta decisão neste documento.
- **Não autorizado:** implementar a CF-A, criar a migração 1 ou 2, criar `atos_oferta` ou o contador, alterar RLS ou funções, mudar a lógica de aprovação, abrir a gravação de atos e iniciar a MVP-1C2 ou a MVP-1C3.
- Os contratos MVP-1A, MVP-1B e de integridade **não mudam**. As alterações de que a implementação precise (21.11) exigem autorização própria.

### 22.6 Riscos remanescentes

1. **T1.2 continua pendente**, tal como a política de exclusão de contas. O ato identifica o utilizador (CF-A-05) e falta decidir o que lhe acontece quando a conta é excluída.
2. **A gravação dos atos continua desativada:** a tabela não existe. Nenhuma oferta tem hoje aprovação comercial.
3. **Os textos atuais ainda podem ser aprovados** sem comparação da versão material.
4. **O aviso D33 é só uma proteção visual.** Baseia-se na data de gravação da oferta: não bloqueia, não deteta alterações ao produto e pode avisar sem alteração comercial. Falta validá-lo no navegador.
5. **O servidor ainda não implementa a CF-A.**
6. **A base de testes ainda precisa de validação** antes de receber futuras migrações.
7. **O vendedor pode confirmar algo falso** (CF-A-03). O sistema regista quem confirmou, não prova que é verdade.

**Atualização da 21.2 e da 21.13 (n.º 6):** nesta branch, as instruções do Revisor já não dizem que o pagamento na entrega "está confirmado"; dizem que está marcado e que isso não é uma confirmação comercial. A produção mantém o texto antigo.

### 22.7 Próximo bloqueio relevante

**O desenho da migração 1 (Etapa A).** Antes de a escrever, falta decidir:
1. os pontos 1, 2, 4 e 5 da 20.13, para o contrato de entrega;
2. a ligação dos atos à conta: regra provisória ou esperar por T1.2 (17.3);
3. os pontos por definir da 22.3.

É também preciso confirmar o acesso e o estado da base de testes. T1.2 tem de estar decidida antes da Etapa C.

### 22.8 Estado depois da deliberação

| Item | Estado |
|---|---|
| CF-A, alternativa C | **APROVADA**, por implementar |
| T1 e T1.1 | **APROVADAS**, por implementar |
| T1.2 | PENDENTE |
| T2.1 a T2.9 | **APROVADAS**, com os limites já documentados (20.15) |
| Pontos 1, 2, 4 e 5 da 20.13 | PENDENTES |
| T3 a T5 | PENDENTES |
| D-1C-7 a D-1C-9; H1, H1.1, H2, H3, H3.1 e H3.2 | **APROVADAS**, por implementar |
| D-1C-10 a D-1C-14 | PENDENTES |
| H4 e H5 | PENDENTES |
| Política de retenção e exclusão de contas | PENDENTES |
| MVP-1C1 | **AINDA NÃO APROVADA** |
| MVP-1C2 e MVP-1C3 | **NÃO AUTORIZADAS** |
| Migrações 1 e 2 | **NÃO AUTORIZADAS** |
| Cobertura real do COD | **NÃO CONFIRMADA** |

O PRD-V2 e o roadmap não mudam.

---

## 23. Propostas DF-1 a DF-5 — Novo funil comercial

> **ESTADO: PROPOSTAS. DF-1 A DF-5 PENDENTES DE APROVAÇÃO PELO PROPRIETÁRIO. DATA DO REGISTO: 01/01/2027.**
> Constar deste documento **não aprova** nenhuma DF. Cada uma exige aprovação expressa, e cada implementação exige Micro-PRD e autorização próprios.
> **Leitura do documento:** as secções 1 a 22 ficam intactas e continuam em vigor. Esta secção não as altera nem prevalece sobre elas.
> **Nada foi implementado nem testado.** Origem: auditoria D48, só de leitura, sobre o commit `db0da89`.

### 23.1 Orientação do proprietário

| | Funil |
|---|---|
| Modelo anterior | Meta Ads → WhatsApp → Venda |
| **Novo modelo preferencial** | **Meta Ads → Página de Vendas → Formulário/Checkout → Conversão** |
| WhatsApp | Canal **opcional** de apoio |
| COD (pagamento na entrega) | Modalidade **configurável** |

**O que é orientação e o que não é:**

| Tipo | Conteúdo | Estado |
|---|---|---|
| Orientação comercial | O funil preferencial, o papel do WhatsApp e o do COD | Dada pelo proprietário |
| Requisitos técnicos | DF-1 a DF-5 | **PENDENTES DE APROVAÇÃO** |
| Fase e calendário | Sequências da 23.3 e da 23.8 | **Sugestões**: o roadmap não muda |

### 23.2 Ponto de partida (CONFIRMADO no código)

| Elemento | Situação | Evidência |
|---|---|---|
| Página de vendas, formulário, pedidos, checkout e pixel | **Não existem** | `PRD-V2.md:84` |
| Páginas públicas da aplicação | Só `/login` | `src/proxy.ts:5` |
| Acesso anónimo às ofertas | Fechado | migração `20261213090000`, linha 64 |
| Conteúdo reutilizável numa página | Headline, promessa, bónus, garantia, preço e objeções | `src/types/index.ts:86-109` |
| Página de vendas no roadmap | P4, depois do MVP | `PRD-V2.md:410` |
| Checkout e pagamentos no roadmap | P7, depois da decisão D7 | `PRD-V2.md:413` |
| Âmbito do MVP | Fechado a 12/12/2026 | `PRD-V2.md:452` |

### 23.3 DF-1: página de vendas própria e formulário de pedidos

**ESTADO: PENDENTE DE APROVAÇÃO.**

**Proposta:** a VendaFlow passa a ter uma página de vendas própria, com formulário de pedidos.

**Sequência sugerida:**

| Passo | Conteúdo | Condição para avançar |
|---|---|---|
| 1 | Piloto com página externa, sem código na VendaFlow | Definir antes que resultado justifica construir. DF-5 aplica-se também aqui, se houver recolha de dados |
| 2 | Página nativa mínima | DF-1 aprovada e oferta com aprovação válida (CF-A) |
| 3 | Formulário protegido | DF-5 definida e proteção contra abuso |
| 4 | Integração com a gestão de pedidos | Registo de pedidos da MVP-2 |

**A respeitar no desenho:**
- Os visitantes não leem a tabela `ofertas`. O servidor entrega só os campos públicos.
- A página só mostra promessas suportadas pelos dados (20.8).
- A publicação exige aprovação do proprietário (`PRD-V2.md`, 7.3).
- Formulário e checkout são diferentes: o formulário regista um pedido; o checkout com pagamento online depende da D7.

**Conflito a decidir:** trazer a página para antes do fim do MVP altera um âmbito fechado. Página externa ou própria é também a decisão D6 do PRD-V2, ainda em aberto.

### 23.4 DF-2: WhatsApp opcional

**ESTADO: PENDENTE DE APROVAÇÃO.**

**Proposta:** o número de WhatsApp deixa de ser obrigatório em cada oferta.

| Dependência | Situação atual | Evidência |
|---|---|---|
| Formulário | Pede sempre o número | `formulario-oferta.tsx:218-233` |
| Validação da aplicação | Recusa a oferta sem número | `validacao-oferta.ts:91-94` |
| Leitura da base, no navegador e no servidor | Usa a mesma validação: uma oferta sem número é considerada **inválida** | `mapeamento.ts:135-154`, `use-produtos.ts:69-71`, `ia/copy/leitura.ts:72` |
| Base | `not null` e formato de móvel angolano | migração `20261213090000`, linha 26 |
| Importação | Rejeita a oferta sem número | `armazenamento.ts:81-84` |
| Ficha da oferta | Mostra sempre número e link | `ficha-oferta.tsx:142-157` |
| Copywriter | Escreve para "conversas de venda por WhatsApp"; a mensagem é obrigatória na resposta | `ia/copy/instrucoes.ts:47,54`, `ia/copy/esquemas.ts:59` |
| Revisor | Avalia "mensagens de venda por WhatsApp" | `ia/copy/instrucoes.ts:122` |
| Base, conteúdo dos textos | Exige a mensagem de WhatsApp | migração `20261221120000`, linha 107 |
| Modelos de anúncios | Pedem "Enviar mensagem" | `copy.ts:72,92` |
| Proposta de oferta (1C1) | "Venda por WhatsApp" | `ia/oferta/instrucoes.ts:25` |

**Ordem de compatibilidade: aplicação primeiro, base depois.**
1. Publicar a aplicação que aceita, lê e mostra ofertas sem número.
2. Só depois retirar a obrigação na base.

Pela ordem inversa, uma oferta sem número desapareceria da lista na versão antiga da aplicação. O mesmo aconteceria se, depois do passo 2, a aplicação voltasse à versão anterior.

**Por decidir:** se a oferta tem de ter pelo menos um destino (página ou WhatsApp) e se a mensagem de WhatsApp continua obrigatória nos textos com IA. Alterar os textos toca no contrato MVP-1A e exige autorização própria. As funcionalidades `wa.me` mantêm-se (`PRD-V2.md`, P5 da secção 10).

### 23.5 DF-3: modalidades de pagamento declaradas na oferta

**ESTADO: PENDENTE DE APROVAÇÃO.**

**Proposta:** a oferta declara que modalidades aceita.

| Modalidade | Significado | Conversão real |
|---|---|---|
| **COD** | O cliente paga ao receber | Pedido entregue e pago |
| **Pagamento antecipado** | O cliente paga antes da entrega ou do acesso | Pagamento confirmado |
| **Captação de lead sem pagamento** | O cliente deixa o contacto | Nenhuma: um lead não é uma venda |

- **"Sem COD" não significa pagamento antecipado.** O campo atual é um sim/não e só diz se há COD (`src/types/index.ts:101`).
- Uma modalidade não declarada fica "não informada". Nunca conta como "sim" (20.6).
- O COD por zona (20.5) mantém-se. Falta definir como convive com esta declaração, a par do ponto 4 da 20.13.

**Materialidade:** as modalidades são **candidatas** a campos materiais, porque mudam o que o cliente aceita. O COD já é material (15.1 e 20.11).

**Não definido aqui:** nomes, tipos, valores, lugar na base e prestador de pagamentos.

### 23.6 DF-4: revisão do CPA máximo

**ESTADO: PENDENTE DE APROVAÇÃO.**

**Proposta:** o CPA máximo passa a considerar custos, entrega e modalidade de pagamento.

**Fórmula atual** (`src/lib/analise.ts:42-56`, `src/lib/oferta.ts:14-27`):

| Tipo | Margem | CPA máximo |
|---|---|---|
| Físico e suplemento | preço − custo do produto × quantidade − **uma** entrega | margem × taxa de entrega efetiva |
| Infoproduto | preço × comissão | margem |

**O que se sabe e o que falta:**

| Tema | Situação |
|---|---|
| Taxa de entrega | Existe por **produto**. Sem valor, assume 70% em físicos e suplementos (`analise.ts:4,54`; `validacao.ts:95`). Não se aplica a infoprodutos |
| Modalidade de pagamento | **Não entra no cálculo:** com ou sem COD, o resultado é igual |
| Entregas falhadas | O custo **não é descontado**; só se perde a margem |
| Taxas de pagamento | Não existem |
| Reembolsos | Não existem |
| Entrega cobrada ao cliente | Não existe (20.12, análise financeira) |

**Exemplo fictício, só para ilustrar:** preço de 25.000 Kz, produto a 8.000 Kz e entrega a 2.000 Kz dão 15.000 Kz de margem. Com 70% de entregas, a aplicação calcula 10.500 Kz, haja ou não COD. Se as entregas falhadas também custassem 2.000 Kz, o limite seria 9.900 Kz.

**Três medidas que não se podem confundir:**

| Medida | O que conta | Limite de custo |
|---|---|---|
| Lead | Um contacto | CPA máximo por pedido × percentagem de leads que fazem pedido |
| Pedido | Uma intenção de compra | O CPA máximo atual |
| Venda paga | Dinheiro recebido | A margem, antes dos custos que hoje não são contados |

A ficha diz "cada **venda** dá prejuízo" (`ficha-oferta.tsx:90`), mas o valor atual é por **pedido** (`PRD-MVP.md`, 5.2).

**Limites:**
- Nenhuma fórmula muda. O PRD-V2 (P4 da secção 10) manda preservá-las: alterá-las exige decisão expressa.
- **Nenhum valor predefinido novo é aprovado** sem evidência comercial: taxa de entrega, custo de entrega falhada, taxas ou reembolsos. Os 70% atuais também não estão confirmados com dados reais.

### 23.7 DF-5: minimização de dados pessoais

**ESTADO: PENDENTE DE APROVAÇÃO.**

**Proposta:** recolher só os dados pessoais necessários para tratar o pedido.

**Nenhum formulário público é aberto antes de estar definido:**

| # | Definição exigida | Estado |
|---|---|---|
| 1 | Campos necessários | POR DEFINIR |
| 2 | Finalidade de cada campo | POR DEFINIR |
| 3 | Consentimentos, quando exigidos | POR DEFINIR |
| 4 | Segurança: acesso, transmissão e proteção contra abuso | POR DEFINIR |
| 5 | Prazo de retenção | POR DEFINIR |
| 6 | Eliminação, incluindo cópias e exportações | POR DEFINIR |
| 7 | Acesso administrativo: quem vê e com que registo | POR DEFINIR |
| 8 | Verificação jurídica aplicável | **POR FAZER**, por pessoa competente |

- Este documento **não indica prazos nem obrigações legais**.
- Os dados de clientes não devem entrar nos atos da CF-A, nos instantâneos nem nas instruções enviadas à IA. O histórico é protegido contra a eliminação comum (15.5).
- Enviar dados de clientes à Meta, por pixel ou API, precisa de decisão própria.

### 23.8 Impacto na migração 1

**A migração 1 continua NÃO AUTORIZADA.**

| Dependência | Efeito | O que falta |
|---|---|---|
| Campos materiais | A lista comparada pelo contador da oferta pode crescer | DF-3 |
| Formas de pagamento | Se forem aprovadas a tempo, podem entrar no desenho | DF-3 e ponto 4 da 20.13 |
| WhatsApp opcional | O número **não é material** (14.1). Pode ter migração própria, depois da aplicação | DF-2 |
| Contador da oferta | Um campo material acrescentado mais tarde obriga a mudar a comparação e a repetir os ensaios | DF-3 decidida antes do desenho |
| Contador do produto | Sem impacto identificado | — |
| CF-A | **Mantém-se sem alterações.** A página usaria a mesma aprovação | — |
| Atos e revisões | O instantâneo guardaria as modalidades declaradas. O par de revisões não muda | DF-3; 22.3 |

**Fora da migração 1**, salvo nova decisão específica: páginas, pedidos, checkout e pagamentos.

**Sequência sugerida, não aprovada:** decisões DF → migração 1 e aprovação de ofertas → DF-2 e DF-4 → MVP-2 → página e formulário → P7. O piloto externo pode correr em paralelo.

### 23.9 Riscos

1. **Âmbito:** abrir a página antes de fechar a MVP-1C pode atrasar as duas.
2. **CPA:** até a DF-4 ser decidida, o valor não reflete a modalidade de pagamento e pode estar otimista no COD.
3. **Formulário público:** pedidos falsos, abuso e exposição de dados pessoais.
4. **Protótipos (D38 a D46):** validaram a lista de campos atual, não as modalidades de pagamento.
5. **NÃO VERIFICADO:** taxa de entrega real, zonas de COD, meios de pagamento disponíveis e lei aplicável.

### 23.10 Decisões pedidas ao proprietário (POR APROVAR)

| # | Pergunta | Estado |
|---|---|---|
| DF-1 | Aprova a página própria com formulário, pela sequência da 23.3? Em que fase? | PENDENTE |
| DF-2 | O WhatsApp passa a opcional? É obrigatório ter pelo menos um destino? | PENDENTE |
| DF-3 | A oferta declara as modalidades de pagamento? São materiais? | PENDENTE |
| DF-4 | O CPA máximo deve ser revisto? Com que dados reais? | PENDENTE |
| DF-5 | Aceita que nenhum formulário público abra antes das oito definições da 23.7? | PENDENTE |

### 23.11 Estado depois deste registo

| Item | Estado |
|---|---|
| Orientação comercial do novo funil | **REGISTADA** |
| DF-1 a DF-5 | **PENDENTES DE APROVAÇÃO** |
| CF-A, alternativa C | **APROVADA**, por implementar |
| Migrações 1 e 2 | **NÃO AUTORIZADAS** |
| MVP-1C1 | **AINDA NÃO APROVADA** |
| MVP-1C2 e MVP-1C3 | **NÃO AUTORIZADAS** |
| Restantes pendências | Como na 22.8 |

O PRD-V2, o roadmap, os contratos MVP-1A e MVP-1B e o `CLAUDE.md` não mudam.

---

## 24. Deliberação formal DF-1 a DF-5 — Novo funil comercial

> **DECISÕES: DF-1 A DF-5. ESTADO: APROVADAS PELO PROPRIETÁRIO DO PROJETO. DATA: 01/01/2027.**
> **Natureza:** aprovação de requisitos e de direção arquitetural. **Não autoriza implementação:** nem código, SQL, migrações, RLS, alteração de contratos, páginas, formulários, pagamentos, commit, push ou publicação. Cada etapa exige Micro-PRD e autorização próprios.
> **Leitura do documento:** as secções 1 a 23 ficam intactas, como histórico. Os estados "PENDENTE" das DF na secção 23 e as sequências sugeridas na 23.3 e na 23.8 são **substituídos por esta secção**. O restante detalhe da secção 23 é referência de trabalho.
> **Nada foi implementado nem testado.**

### 24.1 DF-1: página de vendas própria com formulário mínimo — APROVADA

**Sequência aprovada:**

| Passo | Conteúdo | Condição |
|---|---|---|
| A | Piloto com página externa | Segurança e proteção de dados, segundo a DF-5 |
| B | Página nativa mínima | Em paralelo ao **início** da MVP-2 |
| C | Formulário protegido para recolha de pedidos | DF-5 cumprida |
| D | Integração progressiva com a gestão de pedidos | Registo de pedidos da MVP-2 |

- **Não é preciso concluir a MVP-2** para iniciar a P4 mínima.
- O checkout com pagamento online continua dependente da decisão **D7**.

### 24.2 DF-2: WhatsApp opcional — APROVADA

1. O WhatsApp deixa de ser um destino obrigatório e passa a **canal opcional de apoio**.
2. Cada oferta deve ter **pelo menos um destino de conversão válido**.
3. O destino é escolhido ou configurado **por oferta**.

**Destinos candidatos:** página de vendas, formulário de pedido e WhatsApp, quando configurado.

**Ordem de compatibilidade obrigatória:** a aplicação aceita a ausência de WhatsApp **antes** de se remover o `NOT NULL` da base. As dependências estão na 23.4.

**Limites:** a restrição da base e os contratos da IA não mudam nesta etapa.

**Por definir no desenho:** o que torna um destino "válido". Hoje, o WhatsApp é o único destino que a aplicação suporta.

### 24.3 DF-3: modalidades de pagamento na oferta — APROVADA

A oferta deve declarar as modalidades **efetivamente disponibilizadas**:
- pagamento na entrega (COD);
- pagamento antecipado;
- captação de lead sem pagamento.

**Regras aprovadas:**
1. "Sem COD" **não significa** "pagamento antecipado".
2. Uma oferta pode admitir mais de uma modalidade, quando tecnicamente suportada.
3. **Modalidade de pagamento** (como se paga) é diferente de **objetivo de conversão** (o que se pede ao visitante).
4. As modalidades que alterem condições comerciais são **informação material**.

**Consequências para a implementação futura:**

| Consequência | Ligação |
|---|---|
| Entram no contador de revisão material da oferta | 15.1, 21.6 |
| Uma alteração relevante invalida a aprovação anterior | CF-A-06 |
| A → B → A não restaura a aprovação | CF-A-07 |
| São validadas no servidor | CF-A-10 |

**O COD por zona (20.5) fica preservado.** Falta definir como se articula com esta declaração (20.13, ponto 4).

**Ponto técnico:** hoje as ofertas são gravadas do navegador diretamente na base (20.3). A validação no servidor não dispensa a da base.

**Não definido:** esquema SQL definitivo, enumerações técnicas finais, prestador de pagamento, taxas financeiras e regras de liquidação.

**Por definir no desenho:** "captação de lead sem pagamento" descreve mais um objetivo do que uma forma de pagar. Falta decidir como se representa sem misturar os dois conceitos da regra 3.

### 24.4 DF-4: revisão do CPA máximo — APROVADA

O cálculo deve passar a considerar as diferenças entre modalidades e os custos reais. O modelo futuro avalia, quando aplicável:

| Grupo | Elementos |
|---|---|
| Custos | Produto, quantidade, entrega, entregas falhadas, taxas de pagamento, comissões e reembolsos |
| Taxas de passagem | Entrega efetiva, lead para pedido e pedido para venda paga |

**Quatro métricas que não são equivalentes:**

| Métrica | Significado |
|---|---|
| **LEAD** | Contacto deixado |
| **PEDIDO** | Intenção de compra registada |
| **VENDA PAGA** | Pagamento recebido |
| **VENDA ENTREGUE** | Produto recebido ou acesso concedido ao cliente |

No pagamento antecipado, uma venda pode estar paga e ainda não entregue.

**Limites:**
- **Nenhuma percentagem nova** é fixada sem dados ou decisão específica.
- **As fórmulas existentes não mudam** nesta etapa.
- A fórmula atual **não deve ser apresentada como adequada a todas as modalidades**. O que lhe falta está na 23.6.

### 24.5 DF-5: minimização de dados pessoais — APROVADA

**Nenhum formulário público de recolha de dados pessoais pode ser disponibilizado antes da definição e validação destes oito requisitos:**

| # | Requisito | Estado |
|---|---|---|
| 1 | Dados estritamente necessários | POR DEFINIR |
| 2 | Finalidade do tratamento | POR DEFINIR |
| 3 | Base legal e consentimento, quando aplicável | POR DEFINIR |
| 4 | Medidas de segurança | POR DEFINIR |
| 5 | Prazo de retenção | POR DEFINIR |
| 6 | Procedimentos de eliminação | POR DEFINIR |
| 7 | Controlo de acesso administrativo | POR DEFINIR |
| 8 | Verificação jurídica aplicável em Angola | **POR FAZER** |

**Aplica-se** à página nativa, ao formulário próprio, ao **piloto externo** e às integrações de terceiros.

A aprovação da DF-5 aprova a **condição**, não o seu cumprimento: nenhum dos oito requisitos está cumprido. Este documento não indica prazos legais.

### 24.6 Impacto na CF-A

**A CF-A permanece APROVADA e por implementar.**

| Princípio | Estado |
|---|---|
| Os dados declarativos ficam na oferta | Mantém-se |
| As aprovações derivam de atos persistidos e validados pelo servidor | Mantém-se |
| Contadores independentes da oferta e do produto | Mantém-se |
| Par de revisões | Preservado |
| Idempotência e titularidade | Preservadas |
| A → B → A não restaura uma aprovação antiga | Mantém-se |

Os contadores, o par de revisões, a idempotência e a titularidade só foram ensaiados em protótipos locais (D38 a D46), com identidade simulada.

**A DF-3 acrescenta requisitos materiais futuros à oferta.** Os protótipos não mudam e não cobrem as modalidades de pagamento.

### 24.7 Impacto na migração 1

**A migração 1 permanece NÃO AUTORIZADA.** O desenho final deve considerar:

| Elemento | Ligação |
|---|---|
| Modalidades de pagamento | DF-3 |
| Revisão material da oferta | 15.1 |
| Compatibilidade com o COD atual e por zona | 20.5, 20.6, 20.13 |
| Regras de T1 e T1.1 | 17 |
| Par de revisões | 22.3 |
| Atos e aprovações | 17.1, 22 |
| Proteção dos identificadores | Protótipos D38 a D46 |
| Regras de autorização | 22.3 |

- O WhatsApp opcional pode usar **migração própria**.
- Página, formulário, pedidos e checkout **não são incluídos automaticamente** na migração 1.

### 24.8 Orientação de roadmap aprovada

| Ordem | Etapa | Conteúdo | Condição |
|---|---|---|---|
| 1 | **MVP-1C** | Concluir a integridade comercial e a aprovação de ofertas | Autorizações próprias |
| — | **Piloto externo** | Testar o funil com página externa | **Só depois dos requisitos da DF-5** |
| 2 | **Início da MVP-2** | Gestão de pedidos e resultados, com a página nativa mínima em paralelo | Autorização própria |
| 2 | **P4** | Antecipação **parcial**, autorizada só em planeamento | Formulário sujeito à DF-5 |
| 3 | **P7** | Pagamento online | Decisão D7 |

Nenhuma destas etapas foi iniciada.

### 24.9 Conflitos com outros documentos (identificados, não corrigidos)

| Documento | O que diz | Conflito |
|---|---|---|
| `PRD-V2.md`, 13.3 e 14 | P4 depois do MVP; âmbito do MVP fechado a 12/12/2026 | DF-1 antecipa parte da P4 |
| `PRD-V2.md`, 10 (P4) | Preservar as fórmulas de `analise.ts` e `oferta.ts` | DF-4 prevê revê-las |
| `PRD-V2.md`, 12 (D6) | Página própria ou externa em aberto | DF-1 escolhe página própria, com piloto externo. Falta registá-lo no PRD |
| `PRD-MVP.md`, 5.2 | Uma só fórmula do CPA para físicos e suplementos | DF-4 |
| `CLAUDE.md` | Venda por Meta Ads → WhatsApp; número de WhatsApp em cada oferta | Novo funil e DF-2 |
| `MVP-1A-CONTRATO.md` | A mensagem de WhatsApp é obrigatória nos textos | A rever só se a DF-2 o exigir |

Esta secção regista a decisão mais recente. Até esses documentos serem atualizados, com autorização própria, devem ser lidos com esta ressalva. O código segue o comportamento atual.

### 24.10 Riscos remanescentes

1. **Confundir aprovado com feito:** nenhuma DF está implementada.
2. **Piloto externo:** fica parado até a DF-5 estar cumprida, incluindo a verificação jurídica.
3. **CPA:** o valor atual continua a ignorar a modalidade de pagamento.
4. **Trabalho paralelo:** a página e a gestão de pedidos ao mesmo tempo aumentam a carga e o risco de atraso.
5. **NÃO VERIFICADO:** taxas de entrega reais, zonas de COD, meios de pagamento disponíveis e lei aplicável.

### 24.11 Estado depois da deliberação

| Item | Estado |
|---|---|
| CF-A | **APROVADA, NÃO IMPLEMENTADA** |
| DF-1 a DF-5 | **APROVADAS, NÃO IMPLEMENTADAS** |
| T1 e T1.1 | **APROVADAS COM LIMITES** |
| T1.2 | PENDENTE |
| T2.1 a T2.9 | **APROVADAS COM LIMITES** |
| T3 a T5 | PENDENTES |
| Pontos 1, 2, 4 e 5 da 20.13 | PENDENTES |
| D-1C-10 a D-1C-14 | PENDENTES |
| H4 e H5 | PENDENTES |
| D7 | PENDENTE |
| Política de retenção e exclusão de contas | PENDENTE |
| MVP-1C1 | **AINDA NÃO APROVADA** |
| MVP-1C2 e MVP-1C3 | **NÃO AUTORIZADAS** |
| Migrações 1 e 2 | **NÃO AUTORIZADAS** |
| Cobertura real do COD | **NÃO CONFIRMADA** |

Os ficheiros do PRD, os contratos e o `CLAUDE.md` não mudam.
