# PRD V2 — VendaFlow AI (agência digital multiagente)

Versão 2.0 · Dezembro 2026 · Estado: **APROVADO** (12/12/2026)

> Aprovado a 12/12/2026, este documento é a **especificação oficial** do projeto. Substitui o [`PRD-MVP.md`](PRD-MVP.md) no âmbito e no roadmap. As regras de negócio da secção 5 do PRD-MVP (margem, CPA máximo, score, bloqueios) **continuam em vigor sem alterações**.
> Nada do que aqui se descreve como "previsto" está implementado. O que já existe está identificado na secção 3.

---

## 1. Baseline do projeto (auditoria 00A)

| Item | Valor |
|---|---|
| Repositório | `professorlucas789-lab/venda-ia` |
| Versão | 0.1.0 (`package.json`) |
| Ramo | `main` |
| Commit de referência | `47df35c` (merge do Bloco 5A) |
| Último bloco concluído | 5A — ofertas e textos por modelos |
| Testes unitários | 130 aprovados (último resultado documentado, 12/12/2026) |
| Testes de browser | 10 aprovados, no PC e em produção (12/12/2026) |
| Tabelas | `produtos`, `ofertas` (RLS ativo, 4 políticas cada) |
| Publicação | https://vendaflow-ten.vercel.app (Vercel, região dub1) |
| Stack | Next.js 16 · React 19 · TypeScript · Tailwind 4 · Supabase · Vitest · Playwright · Node 22 |

Estado Git no momento da escrita: `main` em `47df35c`, sem alterações pendentes.

---

## 2. Visão do produto

### 2.1 De ferramenta pessoal a agência

O VendaFlow nasceu como ferramenta pessoal para responder a uma pergunta: *"Este produto merece um teste? Quanto posso pagar por venda sem perder dinheiro?"*

O **VendaFlow AI** passa a ser uma **agência digital multiagente**. A partir de uma instrução inicial, produz e coordena:

**oportunidades → ofertas → criativos → páginas de vendas → campanhas → monitorização → otimização**

O utilizador continua sempre a ser quem decide. Os agentes preparam, propõem e executam o que for aprovado. Não gastam dinheiro nem publicam sozinhos.

### 2.2 Princípios

1. **Humano no controlo:** nada é publicado ou ativado, e nenhum dinheiro é gasto, sem autorização explícita.
2. **Evidência antes de opinião:** todas as afirmações sobre o mercado indicam a fonte e a data. A procura não é tratada como prova de vendas (ver secção 5.4).
3. **Economia primeiro:** nenhuma oportunidade avança sem margem positiva e CPA máximo calculado (regras atuais, secção 5 do PRD-MVP).
4. **Evolução, não reconstrução:** o que existe e funciona é preservado (secção 10).
5. **Só os agentes necessários:** o Arquiteto ativa o mínimo de agentes para cada pedido, para controlar o custo.
6. **Custos visíveis:** cada execução de agente regista o custo estimado. Há limites de gasto configuráveis.
7. **Simples para o utilizador** (pedido do utilizador, 12/12/2026): a ferramenta resolve as dificuldades em vez de as criar.
   - Cada decisão aparece como um **resumo claro** (o que vai acontecer, quanto custa, que risco tem), com **um botão para aprovar** e outro para pedir correção.
   - Valores por omissão sensatos; o utilizador só preenche o que a ferramenta não consegue deduzir.
   - Linguagem simples, sem jargão técnico; um passo principal por ecrã, pensado para telemóvel.
   - Cada erro diz **o que aconteceu e o que fazer**, com o botão para resolver sempre que for possível.
   - Configurações externas (contas, chaves, permissões da Meta) são feitas **uma vez**, com um guia passo a passo e uma lista que mostra o que já está pronto.
   - Limite honesto: há passos que só o utilizador pode dar fora da ferramenta (criar contas, pagar, aprovações da Meta). A ferramenta guia esses passos, mas não os pode saltar. E a aprovação nunca é um clique "às cegas": o resumo mostra sempre o custo e o risco antes de aprovar.

### 2.3 Modos de operação

| Modo | Pergunta do utilizador | Entrada mínima | Resultado esperado |
|---|---|---|---|
| **A. Descobrir** | "Que produto ou serviço devo vender?" | País, idioma, moeda, tipo de negócio, nicho (opcional), orçamento | Lista de oportunidades com VOI, confiança e evidências → o utilizador escolhe uma |
| **B. Promover** | "Como vendo este produto?" | Produto existente (ou novo registo) | Oferta, textos, criativos, página, campanha em pausa para aprovação |
| **C. Otimizar** | "Como melhoro estas campanhas?" | Campanha existente e dados de resultados | Diagnóstico, recomendações e variações para aprovação |

O fluxo atual (registar produto → score → oferta) corresponde a uma versão **manual do Modo B** e continua disponível.

---

## 3. Funcionalidades existentes (implementadas e testadas)

| Funcionalidade | Onde | Estado |
|---|---|---|
| Produto: registar, editar, apagar, mudar estado (físico, suplemento, infoproduto) | `src/components/produtos/`, `src/lib/validacao.ts` | ✅ |
| Margem, CPA máximo, score 0–100, decisão, bloqueios | `src/lib/analise.ts` | ✅ |
| Painel e lista com pesquisa, filtros e ordenação | `src/components/painel.tsx`, `lista-produtos.tsx` | ✅ |
| Login de um utilizador, sessão obrigatória, RLS | `src/proxy.ts`, `supabase/migrations/` | ✅ |
| Migração dos dados do navegador para a nuvem | `src/components/produtos/migracao-local.tsx` | ✅ |
| Exportação e importação JSON (v2, aceita v1) | `src/lib/armazenamento.ts` | ✅ |
| Ofertas por produto (dor/desejo, kits), com a sua economia | `src/lib/oferta.ts`, `src/components/ofertas/` | ✅ |
| Textos por modelos, sem IA (headlines, anúncios, WhatsApp, objeções) | `src/lib/copy.ts` | ✅ |
| Aviso de termos de risco na Meta (regras fixas, offline) | `src/lib/politicas-meta.ts` | ✅ |
| Links `wa.me` com mensagem, números angolanos | `src/lib/whatsapp.ts` | ✅ |

Não existe hoje: camada de servidor própria (além de `/api/health`), IA, agentes, memória partilhada, integrações publicitárias, páginas de vendas, checkout ou tracking.

---

## 4. Organização da agência

### 4.1 Departamentos (9) e agentes (21)

| Departamento | Agentes |
|---|---|
| Estratégia | Arquiteto |
| Inteligência | Espião · Minerador · Oráculo |
| Copywriting | Copywriter de Oferta · Copywriter de Conteúdo · Copywriter de Conversa |
| Criação | Branding · Designer de Artes · Designer de Página · Editor |
| Distribuição | Social Media · Gestor de Tráfego |
| Tecnologia | Dev · Mestre de Skills · Especialista em Tracking |
| Qualidade | Revisor · Auditor Técnico |
| Finanças | Analista Financeiro |
| Performance | Monitor de Campanhas · Otimizador |

**Legenda da coluna "Aprovação":**
- **Obrigatória:** o entregável só segue depois da aprovação humana.
- **Condicional:** obrigatória a primeira vez, ou quando há custo, publicação ou risco de políticas; nos restantes casos é automática, com registo.
- **Não:** é um entregável interno, revisto por outro agente.

### 4.2 Ficha resumida de cada agente

| # | Agente | Responsabilidade | Dados de entrada | Entregável | Dependências | Aprovação |
|---|---|---|---|---|---|---|
| 1 | **Arquiteto** | Interpretar o pedido, escolher o modo (A/B/C), selecionar os agentes necessários, planear a ordem e o orçamento de execução | Pedido do utilizador, Brain (preferências, histórico), limites de custo | Plano de execução (agentes, ordem, custo estimado, pontos de aprovação) | Brain | **Obrigatória** (o plano é aprovado antes de executar) |
| 2 | **Espião** | Observar concorrentes e anúncios de referência | Nicho, país, idioma, produto | Relatório de concorrentes: ofertas, preços, ângulos, anúncios ativos, com fontes e datas | Fontes externas (secção 9.2) | Não |
| 3 | **Minerador** | Recolher sinais de procura | País, idioma, nicho, palavras-chave | Dados de volume, crescimento e intenção de compra, com fonte, data e grau de fiabilidade | Fontes externas | Não |
| 4 | **Oráculo** | Juntar os sinais e calcular o VOI e a confiança | Saídas do Espião e do Minerador, regras económicas | Lista ordenada de oportunidades com VOI, confiança, riscos e justificação | Espião, Minerador, Analista Financeiro | **Obrigatória** (o utilizador escolhe a oportunidade) |
| 5 | **Copywriter de Oferta** | Construir a oferta (promessa, ângulo, bónus, garantia, preço, kits) e os textos dos anúncios | Produto, economia, Brain (marca, preferências), relatório do Espião | Ofertas e textos (headlines, anúncio curto e longo) em várias variações | Analista Financeiro, Branding | **Obrigatória** |
| 6 | **Copywriter de Conteúdo** | Textos de conteúdo orgânico, roteiros de vídeo, legendas | Oferta aprovada, marca, canal | Roteiros, legendas e calendário de publicações | Copywriter de Oferta | Condicional |
| 7 | **Copywriter de Conversa** | Guiões de WhatsApp: mensagem inicial, respostas a objeções, fecho, confirmação da entrega | Oferta aprovada, objeções, Brain | Guião de conversa e respostas rápidas (mantém `wa.me` como canal) | Copywriter de Oferta | Condicional |
| 8 | **Branding** | Identidade da marca: nome, tom de voz, paleta, tipografia, logótipo (proposta) | Nicho, público, país, preferências | Manual de marca resumido, guardado no Brain | Brain | **Obrigatória** |
| 9 | **Designer de Artes** | Imagens estáticas para anúncios e redes | Textos aprovados, marca, formatos por canal | Artes em vários formatos (1:1, 4:5, 9:16) | Branding, Copywriter de Oferta, fornecedor de imagens | **Obrigatória** |
| 10 | **Designer de Página** | Estrutura e conteúdo da página de vendas | Oferta e textos aprovados, marca, artes | Página de vendas (rascunho publicável) | Copywriter de Oferta, Branding, Designer de Artes, Dev | **Obrigatória** |
| 11 | **Editor** | Vídeos: anúncios, animações, demonstrações (motor de *motion graphics*, secção 8) | Roteiro, artes, marca, ativos do produto | Vídeos curtos por formato | Copywriter de Conteúdo, Designer de Artes, motor de vídeo | **Obrigatória** |
| 12 | **Social Media** | Planear e preparar publicações orgânicas | Conteúdos aprovados, calendário | Publicações agendadas (rascunho) | Copywriter de Conteúdo, Designer de Artes, Editor | **Obrigatória** antes de publicar |
| 13 | **Gestor de Tráfego** | Estrutura das campanhas: objetivo, público, orçamento, criativos | Oferta, criativos aprovados, CPA máximo, orçamento | Campanha criada **em pausa** (ou ficha de campanha para criação manual) | Analista Financeiro, Revisor, Especialista em Tracking, Meta Ads API | **Obrigatória** (ativação só pelo utilizador) |
| 14 | **Dev** | Implementar páginas, integrações e automatismos pedidos pelos outros agentes | Especificação do agente que pede | Código ou configuração revista, em ramo próprio | Auditor Técnico | **Obrigatória** (nada vai para produção sem aprovação) |
| 15 | **Mestre de Skills** | Gerir as Skills (capacidades reutilizáveis) dos agentes: criar, versionar, testar, retirar | Pedidos de capacidade, resultados das execuções | Skill versionada, com testes e registo no Brain | Auditor Técnico, Brain | **Obrigatória** para cada versão nova |
| 16 | **Especialista em Tracking** | Pixel, API de Conversões, UTMs, eventos de compra e pedidos confirmados | Página, checkout, canais | Plano de eventos e configuração verificada | Dev, Designer de Página | **Obrigatória** |
| 17 | **Revisor** | Rever todo o texto e criativo: políticas de anúncios, clareza, idioma, promessas proibidas | Qualquer entregável de conteúdo | Parecer (aprovado / corrigir) com motivos; reutiliza `politicas-meta.ts` | — | Não (filtro antes da aprovação humana) |
| 18 | **Auditor Técnico** | Rever código, segurança, licenças, custos e integrações | Entregáveis do Dev e do Mestre de Skills, dependências externas | Relatório PASS/FAIL com riscos | — | Não (o resultado é mostrado ao utilizador) |
| 19 | **Analista Financeiro** | Margem, CPA máximo, CAC, ROAS de equilíbrio, orçamento de teste | Custos, preços, taxa de entrega, resultados reais | Ficha económica; bloqueia o que dá prejuízo | Cálculos atuais (`analise.ts`, `oferta.ts`) | Não (os bloqueios são automáticos) |
| 20 | **Monitor de Campanhas** | Recolher e consolidar as métricas das campanhas e as vendas reais | Dados da Meta, pedidos confirmados e entregues, receita recebida | Painel de desempenho e alertas (CPA acima do máximo, fadiga, etc.) | Gestor de Tráfego, Tracking, registo de pedidos | Não |
| 21 | **Otimizador** | Propor mudanças com base nos resultados: pausar, escalar, trocar criativos | Saídas do Monitor, Brain (aprendizagens) | Recomendações com impacto estimado | Monitor, Analista Financeiro, Copywriter, Designer | **Obrigatória** (nenhuma alteração de orçamento ou estado sem aprovação) |

---

## 5. Inteligência comercial

### 5.1 Dimensões da pesquisa

As oportunidades são pesquisadas por: **país, idioma, moeda, nicho** e **tipo de negócio**. Os tipos são: produto físico, produto digital, serviço, SaaS/Micro-SaaS e marketing de afiliados.

Consequência para os dados: hoje o produto assume Angola, valores em Kz e números +244. A V2 tem de acrescentar país, idioma e moeda aos registos, **sem partir** os registos atuais. A proposta é usar valores por omissão: AO, pt, AOA.

### 5.2 Sinais avaliados (Espião, Minerador, Oráculo)

| Sinal | Quem recolhe | Notas |
|---|---|---|
| Volume de pesquisas | Minerador | Depende do fornecedor de dados. Em mercados pequenos (ex.: Angola) os dados podem não existir ou ser pouco fiáveis |
| Crescimento da procura | Minerador | Tendência a 3, 6 e 12 meses |
| Concorrentes | Espião | Número, força e preços |
| Anúncios de referência | Espião | Anúncios ativos, há quanto tempo e em que ângulos |
| Intenção de compra | Minerador | Tipo de pesquisa (informativa ou transacional) |
| Margem potencial | Analista Financeiro | Regras atuais de margem e CPA máximo |
| Viabilidade operacional | Oráculo | Fornecedor, logística, pagamento no país, regulação |
| Potencial publicitário | Oráculo + Revisor | Facilidade criativa e risco de políticas |

### 5.3 Índice de Oportunidade VendaFlow (VOI)

- **VOI (0–100):** pontuação ponderada dos sinais da secção 5.2. Os pesos são uma **decisão pendente** (secção 12) e têm de ser calibrados com resultados reais.
- **Confiança (0–100), independente do VOI:** mede a qualidade da evidência, não a oportunidade. Tem em conta:
  - quantas fontes existem;
  - se os dados são recentes;
  - se são diretos ou estimados;
  - se há dados próprios de campanhas anteriores.
- **Exemplo:** VOI 80 com confiança 30 = "parece boa, mas há poucos dados". O ecrã mostra sempre os dois valores.
- **Bloqueios mantêm-se:** margem ≤ 0, CPA máximo < 1.000 Kz (ou o equivalente na moeda), risco de políticas máximo.

### 5.4 Procura não é venda

Volume de pesquisas, anúncios de concorrentes e tendências são **indicadores indiretos de procura**. Não são vendas.

O VOI nunca é apresentado como previsão de vendas. A única validação comercial é o resultado real: pedidos confirmados, entregues e pagos (secção 9.3). Esse resultado volta ao Brain como aprendizagem.

### 5.5 Score atual e VOI

- O score atual (`src/lib/analise.ts`, PRD-MVP 5.3) **mantém-se sem alterações**. As fórmulas atuais não mudam.
- O VOI é um **índice novo, paralelo**, usado no Modo A.
- Proposta de avaliação: depois de 10 a 20 produtos com resultados reais, comparar o score e o VOI com o resultado real. Só depois se decide se convergem, coexistem ou se um substitui o outro. Esta decisão fica registada como pendente.

---

## 6. VendaFlow Brain (memória partilhada)

### 6.1 Objetivo

Memória central que todos os agentes leem e para onde escrevem, para que:
- o trabalho aprovado não se perca;
- as preferências do utilizador sejam respeitadas;
- os erros corrigidos não se repitam.

### 6.2 O que guarda

| Categoria | Exemplos |
|---|---|
| Identidade das marcas | Nome, tom de voz, paleta, público, palavras proibidas |
| Preferências aprovadas | "Não usar emojis nos anúncios longos", "preferir ângulo de dor" |
| Pesquisas e evidências | Relatórios do Espião e do Minerador, com fonte, data e confiança |
| Ofertas e estratégias | Ofertas (a tabela `ofertas` atual é reaproveitada) e planos do Arquiteto |
| Criativos aprovados | Textos, artes e vídeos aprovados, com versão |
| Campanhas e resultados | Estrutura, métricas, pedidos e receita real |
| Correções e aprendizagens | O que o utilizador corrigiu e porquê; o que funcionou ou falhou |
| Skills e versões | Skills aprovadas, versão, testes, quem aprovou e quando |
| Execuções | Que agente correu, com que entradas, custo estimado e resultado |

### 6.3 Três tipos de validação (sempre distinguidos)

| Tipo | Significado | Quem a dá | Exemplo |
|---|---|---|---|
| **Preferência do utilizador** | "Gosto / não gosto" — não prova que funciona | O utilizador | Aprovar um tom de voz |
| **Validação técnica** | Cumpre regras: políticas, formato, segurança, cálculos | Revisor, Auditor Técnico, testes | Texto sem termos proibidos |
| **Validação comercial** | Funcionou no mercado | Resultados reais (Monitor) | CPA real abaixo do máximo com 30+ pedidos entregues |

Cada registo do Brain indica que validações tem. Os agentes dão mais peso à validação comercial do que às outras duas.

### 6.4 Isolamento e segurança

- Todos os registos têm `user_id` e RLS com o mesmo padrão das tabelas atuais (`(select auth.uid()) = user_id`).
- Os agentes executam **com a identidade do utilizador** (ou num contexto de servidor que impõe o `user_id`). Nunca leem dados de outro utilizador.
- Segredos (chaves de IA, tokens da Meta) **só no servidor**, nunca no navegador nem no Brain em texto simples.
- Decisão pendente: se a V2 continua a ser de um só utilizador ou passa a servir vários clientes (secção 12).

---

## 7. Fluxo operacional

### 7.1 Fluxo completo

```
Pedido inicial
 → 1. Planeamento (Arquiteto) ............................. aprovação do plano
 → 2. Pesquisa de mercado (Espião, Minerador)
 → 3. Seleção da oportunidade (Oráculo) ................... aprovação
 → 4. Validação financeira (Analista Financeiro) .......... bloqueio automático se prejuízo
 → 5. Estratégia e oferta (Copywriter de Oferta) .......... aprovação
 → 6. Copywriting (Oferta, Conteúdo, Conversa)
 → 7. Branding ............................................ aprovação
 → 8. Imagens e vídeos (Designer de Artes, Editor) ........ aprovação
 → 9. Página de vendas (Designer de Página, Dev) .......... aprovação
 → 10. Checkout e tracking (Dev, Especialista em Tracking)
 → 11. Revisão e auditoria (Revisor, Auditor Técnico)
 → 12. Campanha criada EM PAUSA (Gestor de Tráfego)
 → 13. Aprovação humana ................................... obrigatória
 → 14. Publicação autorizada (ativação feita pelo utilizador)
 → 15. Monitorização (Monitor de Campanhas)
 → 16. Otimização contínua (Otimizador) ................... cada alteração aprovada
```

O Arquiteto **seleciona só os passos necessários**. Exemplos:
- Modo B com produto já registado: começa no passo 4.
- Modo C: passos 15 → 16 → (5–8 se forem precisos criativos novos) → 13.

### 7.2 Ciclo de vida de um entregável

```
rascunho → em revisão (Revisor/Auditor) → aguarda aprovação
   ├─ aprovado ...................... segue no fluxo; guardado no Brain
   ├─ corrigir (com comentário) ..... reprocessar → nova versão → em revisão
   └─ rejeitado (com motivo) ........ aprendizagem no Brain; o Arquiteto replaneia ou termina
```

- Cada reprocessamento cria uma **nova versão**. As anteriores mantêm-se para histórico.
- Limite de reprocessamentos automáticos por entregável (por exemplo, 3) para evitar custos em ciclo. Decisão pendente.
- O utilizador pode interromper qualquer execução.

### 7.3 Regras de autorização (inegociáveis)

1. Nenhuma campanha é **ativada** por um agente. As campanhas são criadas em pausa, e a ativação é uma ação explícita do utilizador no ecrã.
2. Nenhuma alteração de orçamento, nem publicação orgânica ou de página em domínio público, acontece sem aprovação.
3. Cada execução respeita um **limite de custo** (IA, geração de media). Acima do limite, para e pede autorização.
4. Todas as ações com efeito externo ficam registadas: quem, quando, o quê e com que aprovação.

---

## 8. Produção audiovisual

- O Agente **Editor** vai usar um motor de *motion graphics* para anúncios, animações, demonstrações de produto e vídeos curtos.
- Candidato previsto: `https://github.com/charlie947/motion-graphics-skills.git`.
- **Estado: NÃO VERIFICADO.** Nesta etapa o repositório não foi clonado, instalado nem lido.
- A integração depende de uma auditoria prévia, feita pelo Auditor Técnico:
  1. **Licença:** permite uso comercial e modificação?
  2. **Segurança:** dependências, scripts de instalação, acesso à rede, manutenção ativa.
  3. **Compatibilidade:** linguagem e runtime; se corre na Vercel (limites de tempo e memória das funções) ou exige um servidor ou fila de renderização própria.
  4. **Custos:** renderização, armazenamento e transferência de vídeo.
- Hipótese técnica: renderizar vídeo dificilmente cabe nas funções serverless da Vercel. É provável que seja preciso um worker separado. A verificar na auditoria.

---

## 9. Distribuição e monitorização

### 9.1 Canais (ordem prevista)

| Ordem | Canal | Uso |
|---|---|---|
| 1 | **Meta Ads** (Facebook/Instagram) | Primeira integração publicitária |
| 2 | Distribuição orgânica | Instagram e Facebook primeiro; depois outros |
| 3 | TikTok Ads | Depois de a Meta estar estável |
| 4 | Google Ads | Depois do TikTok, ou antes se o Modo A o justificar |

### 9.2 Dependências externas da distribuição

- **Meta Marketing API:**
  - app Meta;
  - verificação do negócio;
  - revisão das permissões (`ads_management`, `ads_read`);
  - tokens de longa duração.

  É um processo externo que pode demorar semanas, e a aprovação não é garantida.
- **Biblioteca de Anúncios da Meta (para o Espião):** hipótese a verificar. O acesso por API pode estar limitado a certos tipos de anúncios e regiões. Pode ser preciso recolha manual assistida.
- TikTok e Google têm processos equivalentes.

### 9.3 Métricas monitorizadas

| Métrica | Fonte |
|---|---|
| Investimento, CPM, CTR, CPC | Plataforma (Meta) |
| Conversões reportadas, CPA reportado, ROAS reportado | Plataforma + tracking |
| Pedidos confirmados | Registo de pedidos (WhatsApp / manual) |
| Pedidos entregues e pagos | Registo de pedidos |
| **Receita efetivamente recebida** | Registo de pedidos |
| **CPA real, CAC, ROAS real** | Calculados: investimento ÷ pedidos pagos; receita recebida ÷ investimento |
| Margem e rentabilidade | Analista Financeiro (regras atuais) |
| Fadiga criativa | Frequência a subir e CTR a cair ao longo do tempo |

O ecrã separa sempre os valores **reportados pela plataforma** dos valores **reais** (pagos e entregues). Com pagamento na entrega, a diferença entre os dois pode ser grande, e só o real conta para a validação comercial.

---

## 10. Preservação do projeto existente (requisitos obrigatórios)

| # | Requisito | Verificação |
|---|---|---|
| P1 | Preservar os produtos e ofertas existentes (dados e ecrãs) | Migrações só aditivas; testes atuais a passar |
| P2 | Preservar a autenticação e o RLS | Tabelas novas com o mesmo padrão; advisors sem alertas |
| P3 | Preservar a importação e exportação JSON | Ficheiros v1 e v2 continuam aceites |
| P4 | Preservar os cálculos financeiros atuais | `analise.ts` e `oferta.ts` sem alteração de fórmulas; testes atuais iguais |
| P5 | Preservar as funcionalidades de WhatsApp (`wa.me`) | Testes de browser atuais a passar |
| P6 | Preservar os testes existentes | 130 unitários + 10 de browser continuam a passar em cada bloco |
| P7 | Evitar reconstrução desnecessária | Agentes reutilizam `src/lib` (secção 3) |
| P8 | Evitar alterações incompatíveis | Colunas novas com valores por omissão; sem renomear nem apagar colunas existentes |

---

## 11. Conflitos entre o PRD-MVP e a V2

Identificados, **não resolvidos**. Cada um precisa de uma decisão do utilizador antes de o V2 ser aprovado.

| # | PRD-MVP (aprovado) | V2 (proposto) | Natureza do conflito |
|---|---|---|---|
| C1 | Um só utilizador; sem várias contas | "Agência", com isolamento por utilizador | **Resolvido (12/12/2026): só o dono.** Sem clientes nem faturação |
| C2 | Mercado: Angola, valores em Kz, +244 | Pesquisa por país, idioma e moeda | Modelo de dados e regras (CPA mínimo de 1.000 Kz) passam a depender da moeda |
| C3 | Fora do âmbito: scraping e pesquisa automática de produtos | Espião e Minerador fazem pesquisa automática | Inversão direta de uma regra do PRD; implica riscos legais e de termos de uso |
| C4 | Fora do âmbito: integração com a Meta Ads API | Gestor de Tráfego e Monitor usam a Meta Ads API | Inversão direta |
| C5 | Fora do âmbito: pagamentos | Checkout no fluxo | Inversão direta; em Angola, as opções de pagamento online são limitadas |
| C6 | WhatsApp só por links `wa.me`; fora do âmbito: envio automático | Copywriter de Conversa | Compatível se continuar só `wa.me`; conflito se se quiser envio automático |
| C7 | Registo manual de produtos | Modo A propõe produtos automaticamente | O manual mantém-se; o automático é novo |
| C8 | IA só no bloco de oferta | 21 agentes de IA | Escala muito maior de custo e complexidade |
| C9 | Arquitetura: navegador → Supabase (sem servidor próprio) | Agentes, segredos e APIs pagas exigem servidor | Nova camada obrigatória (rotas de servidor, filas, limites) |
| C10 | Score 0–100 (7 critérios) | VOI 0–100 + confiança | Coexistência proposta (secção 5.5) |
| C11 | Roadmap: 5 → 6 → 7 | Roadmap por fases (secção 13) | O 5B e o 6 reaparecem como fases da V2 |

---

## 12. Decisões técnicas pendentes

| # | Decisão | Opções | Impacto |
|---|---|---|---|
| D1 | Fornecedor e modelo de IA | **Decidido: Claude Opus 5.5** | Qualidade e custo por execução |
| D2 | Orquestração dos agentes | **Decidido: código próprio** (rotas no servidor + fila no Supabase) | Controlo, custo, dependência de fornecedor |
| D3 | Um utilizador ou vários clientes (C1) | **Decidido: só um (o dono)** | Modelo de dados, autenticação, faturação |
| D4 | Fontes de dados de mercado (Minerador, Espião) | APIs pagas, ferramentas oficiais das plataformas, recolha manual assistida | Custo, fiabilidade, legalidade |
| D5 | Pesos do VOI e cálculo da confiança | A calibrar | Qualidade das recomendações |
| D6 | Páginas de vendas | Geradas na própria app (Next.js) / construtor externo | Domínios, alojamento, manutenção |
| D7 | Checkout e pagamentos | Pagamento na entrega (atual) / gateway local / gateway internacional | Viabilidade por país |
| D8 | Geração de imagens e vídeo | Fornecedor de imagens; motor de *motion graphics* (secção 8); onde renderizar | Custo e infraestrutura |
| D9 | Memória semântica no Brain | Só dados estruturados / pesquisa vetorial (pgvector) | Complexidade e custo |
| D10 | Limites de custo | **Decidido: $0,50 / $5 / $30** (execução / dia / mês) | Proteção financeira |
| D11 | Máximo de reprocessamentos automáticos | Ex.: 3 por entregável | Custo em ciclo |
| D12 | Score e VOI (C10) | Coexistir / convergir depois de dados reais | Consistência das decisões |
| D13 | Registo de pedidos | Manual / importação / integração com WhatsApp | Qualidade das métricas reais |

---

## 13. Delimitação do âmbito

### 13.1 Existente (secção 3)
Produtos, economia, score, ofertas, textos por modelos, aviso Meta, `wa.me`, login, RLS, exportação e importação.

### 13.2 MVP da V2 (proposta)

Objetivo do MVP: **o Modo B completo para Meta Ads, com dados reais de resultados**. É o modo que usa o que já existe e o que gera dinheiro mais depressa. Os Modos A e C completos ficam para depois.

| Fase | Entrega | Agentes envolvidos |
|---|---|---|
| **MVP-0 · Fundação** | Camada de servidor (rotas protegidas por sessão), gestão de segredos, limites de custo, registo de execuções, Brain v1 (marca, preferências, entregáveis com versões e aprovações) | — (infraestrutura) |
| **MVP-1 · Copy com IA (antigo 5B)** | Geração de ofertas e textos com IA, revisão de políticas, ciclo aprovar / corrigir / rejeitar / reprocessar | Copywriter de Oferta, Copywriter de Conversa, Revisor, Analista Financeiro |
| **MVP-2 · Resultados reais (antigo Bloco 6)** | Campanhas e registo de pedidos (confirmados, entregues, pagos), receita recebida, CPA real, ROAS real, lucro | Analista Financeiro, Monitor de Campanhas (com dados manuais) |
| **MVP-3 · Orquestração mínima** | Arquiteto escolhe agentes para o Modo B; plano aprovado antes de executar | Arquiteto |
| **MVP-4 · Meta Ads (leitura)** | Ligação à conta de anúncios **só para leitura** de métricas; alertas de CPA e fadiga | Monitor de Campanhas, Especialista em Tracking (parcial) |

Critério de saída do MVP (proposta): um produto real percorre o Modo B. O fluxo é: oferta e textos com IA aprovados → campanha criada manualmente pelo utilizador → métricas lidas da Meta → pedidos reais registados → CPA real comparado com o CPA máximo.

### 13.3 Depois do MVP

| Fase | Entrega |
|---|---|
| P1 | Meta Ads **escrita**: campanha criada em pausa pelo Gestor de Tráfego; ativação só pelo utilizador |
| P2 | Modo C: Otimizador com recomendações aprovadas |
| P3 | Criação: Branding, Designer de Artes |
| P4 | Página de vendas (Designer de Página, Dev) e tracking (pixel / API de Conversões) |
| P5 | Editor e motor de vídeo (depois da auditoria da secção 8) |
| P6 | Modo A: Espião, Minerador, Oráculo, VOI e confiança; pesquisa internacional (país, idioma, moeda) |
| P7 | Checkout e pagamentos (depois da decisão D7) |
| P8 | Distribuição orgânica (Social Media, Copywriter de Conteúdo) |
| P9 | TikTok Ads, depois Google Ads |
| P10 | Mestre de Skills e Auditor Técnico como agentes autónomos (até lá, esse papel é feito no processo de desenvolvimento) |

A ordem das fases P1–P10 é uma proposta. Pode mudar com os resultados do MVP.

### 13.4 Dependências externas

- Fornecedor de IA: conta, faturação, limites.
- Meta: app, verificação do negócio, revisão de permissões.
- TikTok e Google: processos equivalentes.
- Fornecedores de dados de mercado (D4).
- Geração de imagens e vídeo e infraestrutura de renderização (D8).
- Repositório `motion-graphics-skills` (secção 8, não verificado).
- Pagamentos (D7) e domínios para as páginas de vendas.
- Serviços já em uso: Supabase, Vercel, GitHub.

### 13.5 Riscos e bloqueios

| Risco | Probabilidade | Impacto | Mitigação |
|---|---|---|---|
| Aprovação da Meta Marketing API demora ou é recusada | Média | Alto | MVP só com leitura e criação manual; pedido iniciado cedo |
| Custos de IA e media fora de controlo | Média | Alto | Limites D10; registo de custo por execução; o Arquiteto ativa só o necessário |
| Dados de mercado inexistentes ou fracos em mercados pequenos | Alta | Médio | Indicador de confiança; recolha manual assistida; nunca tratar a procura como venda |
| Reprovação de anúncios (suplementos, saúde) | Alta | Médio | Revisor + regras atuais; aprovação humana |
| Alucinação de factos de mercado pela IA | Média | Alto | Toda a afirmação com fonte e data; sem fonte = "não verificado" |
| Escopo excessivo para um só desenvolvedor | Alta | Alto | MVP limitado ao Modo B; fases com critérios de aceitação |
| Limites da Vercel para tarefas longas (vídeo, pesquisa) | Média | Médio | Worker ou fila separada (decisão D2/D8) |
| Licença ou segurança do motor de vídeo | Desconhecida | Médio | Auditoria antes de qualquer integração |
| Proteção de dados pessoais (clientes, pedidos) | Média | Alto | RLS, mínimo de dados, verificar a legislação aplicável em cada país |
| Regressão no que já funciona | Baixa | Alto | Requisitos P1–P8; testes atuais obrigatórios em cada fase |

---

## 14. Registo de decisões do utilizador

| Data | Decisão | Efeito |
|---|---|---|
| 12/12/2026 | **MVP aceite** tal como proposto na secção 13.2 (Modo B para Meta Ads: MVP-0 a MVP-4) | O âmbito do MVP fica fechado; as fases P1–P10 continuam depois do MVP |
| 12/12/2026 | **D1 — Modelo de IA: Claude Opus 5.5** (`claude-opus-5-5`) | Custo estimado de ~$0,04 a $0,07 por geração de textos (a medir no MVP-1) |
| 12/12/2026 | **D3 — Um só utilizador** (o dono) | Resolve o conflito **C1**: não há clientes, planos nem faturação; o isolamento por `user_id` e o RLS mantêm-se como hoje |

| 12/12/2026 | **D2 — Orquestração: código próprio** (rotas no servidor da app + fila numa tabela do Supabase) | Sem serviço gerido de agentes no MVP; custo só dos tokens |
| 12/12/2026 | **D10 — Limites de custo de IA: $0,50 por execução · $5 por dia · $30 por mês** | Verificados pela app; acima do limite, a execução para e pede autorização. Também se configura um limite mensal na conta da Anthropic |
| 12/12/2026 | **Conflitos C2–C11 aceites** com a resolução da secção 11 (ver coluna "Resolução") | Ver abaixo |

**Resolução dos conflitos (aceite a 12/12/2026):**

| # | Resolução |
|---|---|
| C2 | Multi-país, idioma e moeda ficam para depois do MVP (P6). O MVP continua em Angola e Kz |
| C3 | Pesquisa automática e scraping ficam para depois do MVP (P6) |
| C4 | Meta Ads API **só em leitura** no MVP (MVP-4); a escrita (campanhas em pausa) fica para P1 |
| C5 | Pagamentos e checkout ficam para depois do MVP (P7) |
| C6 | WhatsApp continua só com links `wa.me` |
| C7 | O registo manual de produtos mantém-se |
| C8 | IA limitada aos 5 agentes do MVP (Arquiteto, Copywriter de Oferta, Copywriter de Conversa, Revisor, Analista Financeiro) e ao Monitor de Campanhas com dados manuais e de leitura |
| C9 | A camada de servidor é aceite (MVP-0) |
| C10 | O score e o VOI coexistem; a decisão de convergir fica para depois de haver dados reais |
| C11 | O roadmap 5B / 6 / 7 é substituído pelas fases MVP-0 a MVP-4 e P1–P10 |

Todas as condições da secção 15 estão cumpridas. **PRD-V2 aprovado expressamente pelo utilizador a 12/12/2026.**

## 15. Critérios de aprovação deste PRD

Este documento só passa a **aprovado** quando o utilizador:
1. Decidir os conflitos C1–C11, ou aceitar explicitamente que ficam para mais tarde.
2. Aprovar a delimitação do MVP (13.2), ou propor outra.
3. Decidir pelo menos D1, D2, D3 e D10, necessárias para o MVP-0 e o MVP-1.

Cumprido a 12/12/2026 (ver secção 14).
