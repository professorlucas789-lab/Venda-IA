# PRD — VendaFlow MVP

Versão 1.0 · Dezembro 2026 · Estado: **proposta, a aguardar aprovação**

## 1. Objetivo

Ferramenta pessoal para decidir **que produtos vale a pena testar em tráfego pago, e com que limite de custo**, antes de gastar dinheiro em anúncios. Depois de aprovado, o produto passa a oferta, plano de campanha e registo de resultados.

**Pergunta que o MVP tem de responder:** "Este produto merece um teste? Se sim, quanto posso pagar por venda sem perder dinheiro?"

## 2. Utilizador e contexto

| Item | Definição |
|---|---|
| Utilizador | Um só: o dono do projeto (afiliado e gestor de tráfego) |
| Produtos | Físicos, suplementos e infoprodutos |
| Entrada de produtos | Registo manual (sem scraping) |
| Mercado | Angola. Valores em Kz. Vendas por WhatsApp, muitas com pagamento na entrega |
| Canais | Meta Ads (Facebook/Instagram) → WhatsApp |

Consequências de ser só para uma pessoa: não há registo de clientes, planos pagos, várias contas nem painel de administração. O login serve apenas para proteger os dados.

## 3. Fluxo principal

```
1. Registar produto → 2. Calcular economia por venda → 3. Score de oportunidade
→ 4. Decisão (testar / rever / descartar) → 5. Oferta e copy
→ 6. Plano de campanha → 7. Registar resultados → 8. Escalar ou parar
```

O MVP v1 cobre os passos 1 a 4. Os passos 5 a 8 entram em blocos seguintes (ver secção 8).

## 4. Modelos de dados

### 4.1 Produto

| Campo | Tipo | Obrigatório | Notas |
|---|---|---|---|
| id | uuid | sim | |
| nome | texto | sim | |
| tipo | `fisico` \| `suplemento` \| `infoproduto` | sim | Define que campos de custo se aplicam |
| nicho | texto | sim | Ex.: emagrecimento, beleza, casa |
| link_fonte | url | não | Fornecedor, página do produtor, etc. |
| preco_venda | número (Kz) | sim | Preço ao cliente final |
| custo_produto | número (Kz) | físico/suplemento | Custo de compra por unidade |
| custo_entrega | número (Kz) | físico/suplemento | Entrega ao cliente |
| comissao_percent | número (0–100) | infoproduto | Percentagem recebida por venda |
| taxa_entrega_efetiva | número (0–100) | físico/suplemento | % de pedidos efetivamente pagos. Padrão: 70% |
| promessa_principal | texto | sim | O que o produto resolve, numa frase |
| publico_alvo | texto | sim | |
| provas | texto | não | Depoimentos, resultados, autoridade |
| restricoes | texto | não | Alegações proibidas, limites de stock, etc. |
| estado | `ideia` \| `em_analise` \| `aprovado` \| `em_teste` \| `escalar` \| `descartado` | sim | Padrão: `ideia` |
| criado_em / atualizado_em | data | sim | Automático |

### 4.2 Avaliação (score)

Cada critério é avaliado de 1 a 5 pelo utilizador, com uma ajuda curta no ecrã a explicar o que significa 1 e 5.

| Critério | Peso | Direção |
|---|---|---|
| Margem por venda | 25% | Calculado automaticamente (ver 5.2) |
| Procura | 20% | 5 = muita gente já procura |
| Dor / urgência | 15% | 5 = problema forte e imediato |
| Potencial de criativo | 15% | 5 = fácil de mostrar em vídeo (antes/depois, demonstração) |
| Concorrência | 10% | Invertido: 5 = pouca concorrência |
| Risco de políticas Meta | 10% | Invertido: 5 = risco baixo |
| Risco logístico | 5% | Invertido: 5 = risco baixo. **Não se aplica a infoprodutos** (o peso passa para a procura) |

### 4.3 Oferta (bloco seguinte)

`produto_id`, ângulo (dor ou desejo), headline, promessa, bónus, garantia, preço da oferta, objeções e respostas, mensagem inicial de WhatsApp.

### 4.4 Campanha e resultados (bloco seguinte)

`produto_id`, `oferta_id`, orçamento diário, dias de teste, público, criativos usados, CPA alvo. Resultados diários: gasto, cliques, conversas WhatsApp, pedidos, vendas pagas. Calculados: CPA real, ROAS, lucro.

## 5. Regras de negócio

### 5.1 Margem por venda

- **Físico / suplemento:** `margem = preco_venda − custo_produto − custo_entrega`
- **Infoproduto:** `margem = preco_venda × comissao_percent / 100`

### 5.2 CPA máximo (ponto de equilíbrio)

Quanto se pode pagar em anúncios por pedido sem perder dinheiro:

- **Físico / suplemento:** `cpa_max = margem × taxa_entrega_efetiva / 100`
  (nem todos os pedidos são pagos. Com 70% de entrega efetiva, só 7 em cada 10 pedidos geram margem)
- **Infoproduto:** `cpa_max = margem`

**Pontuação da margem (1–5)**, pela percentagem da margem sobre o preço de venda: <20% → 1 · 20–34% → 2 · 35–49% → 3 · 50–64% → 4 · ≥65% → 5.

### 5.3 Score final (0–100)

`media = Σ(nota_criterio × peso)` (com os pesos a somar 100%, a média fica entre 1 e 5)

`score = (media − 1) / 4 × 100` → todas as notas a 1 dão 0, todas a 5 dão 100.

| Score | Decisão sugerida |
|---|---|
| ≥ 70 | **Testar** |
| 50–69 | **Rever** (melhorar oferta, preço ou fornecedor) |
| < 50 | **Descartar** |

### 5.4 Bloqueios automáticos (sobrepõem-se ao score)

- Margem ≤ 0 → **Descartar**, com a mensagem "Prejuízo em cada venda".
- CPA máximo abaixo de 1.000 Kz → aviso: "Margem demasiado curta para anúncios pagos".
- Suplemento com risco de políticas Meta = 1 → aviso: "Alta probabilidade de anúncio reprovado. Rever alegações (cura, perda de peso garantida, etc.)".

A decisão final é sempre do utilizador. O sistema só sugere.

## 6. Ecrãs do MVP v1

| Ecrã | Conteúdo |
|---|---|
| `/` Painel | Contadores por estado, top 5 produtos por score, últimos registados |
| `/produtos` | Lista com filtros (tipo, estado), ordenação por score, pesquisa por nome |
| `/produtos/novo` | Formulário que muda os campos conforme o tipo, com validação |
| `/produtos/[id]` | Ficha: dados, margem, CPA máximo, score por critério, decisão sugerida, mudança de estado |
| `/produtos/[id]/editar` | Edição |

## 7. Fora do âmbito do MVP v1

Scraping, pesquisa automática de produtos, integração com a Meta Ads API, envio automático de mensagens WhatsApp (Z-API ou Cloud API), pagamentos, várias contas e geração de copy com IA (fica para o bloco de oferta).

Para o WhatsApp, o MVP usa apenas links `wa.me` com mensagem pré-preenchida, sem precisar de nenhuma API.

## 8. Roadmap

| Bloco | Entrega | Depende de |
|---|---|---|
| 1 | Este PRD aprovado | — |
| 2 | `CLAUDE.md` com regras e plano. README e AGENTS.md atualizados | 1 |
| 3 | Produto + economia por venda + score, com dados guardados no navegador | 2 |
| 4 | Supabase: base de dados, login de um utilizador, dados migrados do navegador | 3 validado |
| 5 | Oferta e copy: modelos primeiro, geração com IA depois | 4 |
| 6 | Campanha e registo de resultados (CPA real, ROAS, lucro) | 5 |
| 7 | Melhorias: IA para análise, exportação, alertas | 6 |

**Porque o Bloco 3 guarda no navegador:** permite validar os ecrãs e a fórmula do score em dias, sem custos de base de dados. A desvantagem é que os dados ficam num só navegador e apagam-se se a cache for limpa. Por isso, o Bloco 3 inclui exportação e importação em JSON, e o Bloco 4 (Supabase) vem logo a seguir.

## 9. Critérios de aceitação do MVP v1 (Bloco 3)

1. Registar um produto de cada tipo (físico, suplemento, infoproduto), com os campos certos para cada um.
2. Os campos obrigatórios em falta mostram erro e impedem a gravação.
3. Margem e CPA máximo batem certo com as fórmulas da secção 5, testadas com pelo menos 3 casos de teste automáticos por tipo.
4. O score bate certo com a secção 5.3, incluindo a redistribuição de pesos nos infoprodutos.
5. Os bloqueios da secção 5.4 aparecem quando as condições se verificam.
6. Os dados sobrevivem a um refresh da página.
7. A exportação e a importação em JSON recuperam todos os produtos.
8. Utilizável no telemóvel (ecrã de 375 px de largura) sem scroll horizontal.
9. `npm run check` e `npm run build` passam sem erros.

## 10. Questões em aberto

1. **Moeda dos infoprodutos:** se forem vendidos em BRL ou USD (Hotmart, etc.), é preciso um campo de moeda e uma taxa de câmbio manual. Proposta: só Kz no v1, com conversão manual pelo utilizador.
2. **Taxa de entrega efetiva padrão:** 70% é uma estimativa típica para pagamento na entrega. Deve ser ajustada com os teus dados reais.
3. **Pesos do score:** são uma proposta inicial. Devem ser revistos depois de 10 a 20 produtos avaliados.
