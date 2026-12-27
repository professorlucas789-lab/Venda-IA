# VendaFlow AI — instruções do projeto

Agência digital **multiagente** de **um só utilizador** (o dono do projeto, afiliado e gestor de tráfego em Angola). Transforma um pedido em ofertas, textos, campanhas e monitorização, sempre com aprovação humana. A base atual (produto → margem → CPA máximo → score → ofertas) mantém-se.

- **Especificação oficial:** [`docs/PRD-V2.md`](docs/PRD-V2.md), **aprovada a 12/12/2026**. Em caso de dúvida, o PRD prevalece sobre este ficheiro e sobre o código.
- **Regras de negócio** (margem, CPA máximo, score, bloqueios): secção 5 do [`docs/PRD-MVP.md`](docs/PRD-MVP.md), **em vigor e sem alterações**. O PRD-MVP fica como histórico para o resto.
- MVP da V2: **Modo B** (promover um produto) para **Meta Ads**, fases MVP-0 a MVP-4 (PRD-V2, secção 13.2).
- Produtos: físicos, suplementos e infoprodutos, sempre com **registo manual**.
- Valores em **Kz (AOA)**. Venda via Meta Ads → WhatsApp, muitas vezes com pagamento na entrega.

## Comunicação

- Responder **sempre em português**, de forma direta, técnica e sem elogios vazios.
- Testar as ideias do utilizador e apontar riscos antes de as validar.
- Em cada entrega, indicar: **onde estamos, o que falta, o próximo passo e o resultado esperado**.

## Gestão do plano (obrigatório)

O projeto avança por blocos, pela ordem do roadmap. **Sugestões feitas a meio de um bloco não são executadas de imediato.** O procedimento é:

1. Registar a sugestão em "Backlog de sugestões" (abaixo).
2. Analisar o impacto no plano.
3. Indicar em que bloco deve entrar.
4. Só implementar quando esse bloco chegar ou quando o utilizador o aprovar explicitamente.

Antes de começar um bloco, definir **critérios de aceitação mensuráveis**. Um bloco só está concluído quando todos são verificados.

Quando o utilizador disser **"estou de volta"**, dar o ponto de situação: bloco atual, roadmap e backlog.

## Roadmap

| Bloco | Entrega | Estado |
|---|---|---|
| 0 / 0.1 | Verificação técnica, vulnerabilidades corrigidas, versões fixadas | ✅ Concluído |
| — | Módulo Aljucy Stock separado (outro negócio; ramo `backup/aljucy-stock`) | ✅ Concluído |
| 1 | PRD do MVP | ✅ Aprovado |
| 2 | `CLAUDE.md`, README e AGENTS.md alinhados com o PRD | ✅ Concluído |
| 3 | Produto + margem + CPA máximo + score, dados guardados no navegador, exportação/importação JSON | ✅ Concluído |
| 4 | Supabase: base de dados, login de um utilizador, migração dos dados do navegador | ✅ Concluído (projeto `vendaflow`, eu-west-1) |
| 4.1 | Publicação na Vercel (https://vendaflow-ten.vercel.app, região dub1, Node 22) + testes Playwright no repositório | ✅ Concluído |
| 5A | Ofertas e textos por modelos (sem IA), link `wa.me`, aviso de políticas Meta | ✅ Concluído |
| 00A–00C | Auditoria, PRD-V2 (VendaFlow AI) aprovado, documentação alinhada | ✅ Concluído |
| MVP-0 | Fundação: camada de servidor, segredos, limites de custo, registo de execuções, Brain v1 | ✅ Concluído (12/12/2026) |
| **MVP-1** | **Textos com IA (antigo 5B): Copywriter de Oferta, Copywriter de Conversa, Revisor, Analista Financeiro** | **→ Em curso:** contratos MVP-1A e de integridade aprovados (18/12/2026); etapa A do contrato de integridade concluída em testes (18/12/2026); etapa B publicada no Preview do `mvp-1` (B.1 `8a6fdc1`; correção B.2a: gasto global com recurso ao âmbito do utilizador); **etapa C concluída em testes (19/12/2026, EC1–EC9 PASS; relatório no contrato, 10.C)**: C.1 paridade SQL ↔ TS: 29/29 PASS no `vendaflow-testes`, 18/12/2026; C.2 Preview com sessão: PASS; C.3 chave Anthropic falsa no Preview: `falhou`, custo 0, `consumiu = nao`, PASS, 19/12/2026; C.4 teste real no Preview com chave de testes: 2 execuções `concluida` de $0.000300 (30+9 tokens), duplo clique = 1 execução, painel hoje = mês = $0.000600 igual ao SQL, EC1/EC2/EC9 PASS, 19/12/2026; C.5 provas por HTTP no PC do PO (`scripts/c5-provas-http.ps1`, `C5_preparar.sql`, `C5_verificacao.sql`): 9/9 PASS por HTTP e 9/9 no SQL, 0 órfãos, funções temporárias apagadas; V1: chave secreta → 200, sessão → 403 `42501`; V2: `statement_timeout` = `lock_timeout` = 8s no caminho `service_role`, `auth.uid()` nulo; C5: bloqueio retido → `55P03` aos 5,36 s; EC3/EC4/EC7/EC8 PASS, 19/12/2026; C.6 relatório e contrato atualizados); **ensaio da etapa D concluído em testes (19/12/2026, DT0–DT7 PASS)**: `execucoes` só de leitura para `authenticated` no `vendaflow-testes` (migração `20261219120000_execucoes_so_leitura.sql`; INSERT/UPDATE/DELETE → `42501`; teste de ligação continua a gravar pelas funções); chave Anthropic de testes apagada na consola e na Vercel (o Preview fica sem chave Anthropic). A D em produção mantém os pré-requisitos (10.D). **Ensaio E-a concluído em testes (19/12/2026, ET0–ET9 PASS)**: migração `20261219130000_validacoes_protegidas.sql` no `vendaflow-testes` (campos de validação protegidos por trigger INVOKER em `entregaveis`, `preferencias` e `marcas`; `entregaveis` só de leitura para `authenticated`; `atualizado_em` com o relógio da base nas 6 tabelas; `mudarEstado` usa a linha devolvida); verificação 28/28, Security Advisor só com a exceção 11.16, Preview grava e edita produtos. E-b (`decidir_entregavel`) entra com a migração do esquema MVP-1B. **Etapa A em produção concluída (19/12/2026, AP0–AP11 PASS; relatório no contrato, "Resultado da etapa A em produção")**: G1 aplicada (PASS=7); "Automatically expose new tables" desligado; "Leaked password protection" ligado; migração A aplicada pelo SQL Editor (110 PASS, 0 FAIL); execução antiga intacta; Security Advisor 0/0/0; teste de ligação real em produção $0,0003; histórico de migrações reparado com a CLI (produção: 5 versões; testes: 7); `main` não tocado (código em produção sem alterações). **Etapa B em produção concluída (20/12/2026, BP0–BP9 PASS; relatório no contrato)**: `main` = `bb72846` (código da B testado na C; o E-a fica no `mvp-1`); `service_role` sem CRUD nas 6 tabelas também em produção (migração `20261219140000`, D-AP-1 resolvida); `SUPABASE_SECRET_KEY` de produção só em Production; teste real pelo caminho novo: `concluida`, `tokens_reportados`, eventos `reservada>iniciada>concluida`, painel = SQL (hoje $0,0006, mês $0,0009). **Etapa D em produção concluída (20/12/2026, DP0–DP8 PASS)**: `execucoes` só de leitura para `authenticated` (migração `20261219120000`; verificação `PASS=11 FAIL=0`; histórico com 7 versões, só a E em Local); teste real depois da migração: `concluida`, painel = SQL (hoje $0,0009, mês $0,0012). **Etapa E-a em produção concluída (20/12/2026, EP0–EP9 PASS)**: migração `20261219130000` aplicada (verificação `PASS=12 FAIL=0`; histórico com 8 versões iguais em Local e Remote; Security Advisor 0/0/0); `main` = `mvp-1` = `2e76085` publicado (`dpl_65nZ3dxQ1qsPVFDXj4UtUpmjVeZU`); teste real: `concluida`, painel = SQL (hoje $0,0012, mês $0,0015); mudança de estado de um produto grava a data da base (`EP8 = PASS`); aviso do gasto global em `warn`, 0 erros. **E-b em ensaio (critérios EBT0–EBT10 aprovados a 20/12/2026)**: migração `20261220120000_entregaveis_versoes_decisoes.sql` (esquema MVP-1B de `entregaveis`, trigger de transições, `decisoes_entregaveis`, `decidir_entregavel`); EBT1 PASS na réplica local (74/0); **ensaio no `vendaflow-testes` concluído (20/12/2026, EBT2–EBT10 PASS)**: antes 15/59, migração sem erro, depois 74/0, histórico com 9 versões iguais em Local e Remote, Security Advisor só com a exceção 11.16; **Etapa E-b em produção concluída (20/12/2026, EBP0–EBP7 PASS; relatório no contrato)**: diagnóstico `EBP2 = PASS`; verificação 8/10 → 18/0; histórico com 9 versões iguais em Local e Remote; Security Advisor 0/0/0; teste real: `concluida`, painel = SQL (hoje $0,0015, mês $0,0018); logs só com o `warn` esperado; `main` não tocado (D-EBP-1 a). Contrato de integridade concluído (A, B, C, D, E-a, E-b). **MVP-1B: plano aprovado a 20/12/2026** ([`docs/MVP-1B-PLANO.md`](docs/MVP-1B-PLANO.md), 1B0–1B8, D-1B-1 a D-1B-8 na opção recomendada). **1B1 concluída (20/12/2026): réplica e `vendaflow-testes` com EBW 68/0, histórico com 10 versões, Security Advisor só com a exceção 11.16; D-1B-9 a aprovada. 1B2 concluída (20/12/2026): lógica pura em `src/lib/ia/copy/`, 1B2.1–1B2.6 PASS, 421 testes, reserva da geração $0,41; `fallbacks` só no endpoint beta. 1B3 concluída (20/12/2026): rotas do servidor, 1B3.1–1B3.8 PASS com base e IA simuladas, 492 testes. 1B4 concluída no código (20/12/2026): secção "Textos com IA" na ficha da oferta, 1B4.1–1B4.5 PASS por lógica, renderização e harness a 375 px; Playwright com sessão na 1B6; 536 testes. 1B5 concluída (20/12/2026): 1B5.1–1B5.3 PASS (319 → 536 testes, 0 testes antigos alterados; T8 de isolamento 25/0 na réplica e no `vendaflow-testes`). 1B0.1 e 1B0.2 PASS (20/12/2026): chave `vendaflow-preview-1b6` só no workspace `vendaflow-testes`, com limite de US$ 5/mês, e só no Preview da Vercel; 1B0.3 PASS (27/12/2026): workspace `vendaflow` com $30/mês e chave `vendaflow-production` só em Production; chave antiga desativada. 1B6 concluída (20/12/2026): Previews `mvp-1` (IA real, chave de testes) e `mvp-1-simulado` (`IA_MODO=simulado` só nesse ramo); 1B6.1 PASS (fluxo completo, $0); 1B6.2 PASS (2 gerações reais: v1 $0,08 reprovada pelo Revisor, correção v2 $0,09; total $0,17 ≤ $0,20); 1B6.3 PASS (painel = SQL, 0 abertas, eventos certos); 1B6.4 PASS (média $0,083 por geração < meta $0,10); 1B6.5 PASS (logs do Preview sem erros). 1B7 concluída (27/12/2026): 1B7.1 PASS (diagnóstico 9/0); 1B7.2 PASS (migração 1B1 em produção, verificação antes 3/6, depois 9/0); 1B7.3 PASS (histórico com 10 versões iguais, Security Advisor 0/0/0); 1B7.4 PASS (`main` em `e0528fd` por fast-forward, publicação READY); 1B7.5 PASS (1 geração real em produção, $0,09, painel = SQL, 0 abertas); 1B7.6 PASS (logs de produção sem erros). 1B7.7 concluída no Preview (27/12/2026): grafia de Angola nos dois agentes e `pagamentoNaEntrega` no Revisor; 541 testes; 2 gerações reais aprovadas pelo Revisor, $0,16; publicada em produção (`main` em `fe45bff`, READY). 1B8 concluída (27/12/2026): relatório final, custos e pontos por verificar no plano, secção 16; média de $0,083 em 5 gerações reais. MVP-1B CONCLUÍDA. Falta no MVP-1 a proposta de oferta com IA (MVP-1C, D-1B-1 a): plano aprovado a 27/12/2026 ([`docs/MVP-1C-PLANO.md`](docs/MVP-1C-PLANO.md), 1C1–1C5, D-1C-1 a D-1C-6 na opção recomendada). 1C1 concluída (27/12/2026): lógica pura em `src/lib/ia/oferta/`, 587 testes. Próxima: 1C2 (rota do servidor)** |
| MVP-2 | Resultados reais (antigo Bloco 6): campanhas, pedidos, receita recebida, CPA e ROAS reais | Pendente |
| MVP-3 | Orquestração mínima: Arquiteto no Modo B | Pendente |
| MVP-4 | Meta Ads só em leitura: métricas e alertas (CPA, fadiga) | Pendente |
| P1–P10 | Depois do MVP (PRD-V2, secção 13.3) | Pendente |

Decisões da V2 (PRD-V2, secção 14): modelo **Claude Opus 5.5** (`claude-opus-5-5`); orquestração em **código próprio** (rotas no servidor + fila numa tabela do Supabase); **um só utilizador**; limites de custo de IA **$0,50 por execução · $5 por dia · $30 por mês**.

### Critérios de aceitação do Bloco 4

1. Projeto `vendaflow` (eu-west-1) criado, com RLS ativo e sem alertas críticos nos advisors.
2. Sem sessão, qualquer página leva a `/login`.
3. Login funciona; o registo público está desativado.
4. Registar, editar e apagar gravam na base e aparecem iguais noutro navegador.
5. RLS testado contra pedidos anónimos e contra um segundo utilizador.
6. Migração dos dados do navegador sem duplicados (repetir não cria nada novo).
7. Exportação e importação JSON funcionam.
8. Falha de rede mostra mensagem clara e o formulário mantém o que foi escrito.
9. Só a chave publicável vai para o cliente.
10. Testes, check, build e teste no browser a 375 px passam.

### Critérios de aceitação do Bloco 5A

1. Tabela `ofertas` com RLS (dono, outro utilizador, anónimo) e sem alertas de segurança.
2. Criar, editar e apagar ofertas; várias por produto. Apagar um produto avisa e apaga as ofertas dele.
3. Validação de todos os campos com mensagens claras.
4. Margem e CPA máximo da oferta (preço e quantidade próprios); margem ≤ 0 bloqueia. Funções puras com testes.
5. Textos por modelos (≥ 3 headlines, anúncio curto e longo, mensagem de WhatsApp, guião de objeções), determinísticos e testados.
6. Botão Copiar em cada texto; link `wa.me` com mensagem; número angolano validado (+244 9XX XXX XXX).
7. Aviso de termos de risco na Meta, mais rigoroso em suplementos, com testes.
8. Exportação/importação JSON com ofertas (formato v2); ficheiros v1 continuam aceites.
9. 375 px sem scroll horizontal; check, build e testes de browser passam no PC e em produção.

Regra da oferta: custo = custo do produto × quantidade + **uma** entrega; infoproduto usa sempre quantidade 1. O número de WhatsApp fica em cada oferta e é pré-preenchido com o da oferta mais recente.

### Critérios de aceitação da fase MVP-0 (aprovados a 12/12/2026)

1. **Camada de servidor:** rotas `src/app/api/**` que exigem sessão válida (`getClaims`); sem sessão devolvem 401 e não chamam serviços pagos.
2. **Segredos:** `ANTHROPIC_API_KEY` só no servidor (sem prefixo `NEXT_PUBLIC_`), na Vercel e em `.env.local`; documentada em `.env.example` sem valor. Verificado: a chave não aparece em nenhum ficheiro de `.next/static` nem no repositório.
3. **Tabelas novas, só aditivas, com RLS** (dono, outro utilizador, anónimo testados na base) e 0 alertas de segurança:
   - `execucoes`: agente, estado (`pendente`, `em_curso`, `concluida`, `falhou`, `bloqueada_por_limite`), modelo, tokens de entrada e saída, custo estimado em USD, erro, datas. Serve também de fila;
   - `entregaveis`: tipo, oferta ou produto de origem, versão, conteúdo (jsonb), estado (`rascunho`, `em_revisao`, `aguarda_aprovacao`, `aprovado`, `corrigir`, `rejeitado`), comentário, tipo de validação (preferência, técnica, comercial);
   - `preferencias` e `marcas` (Brain v1): texto, origem, validação, datas.
4. **Limites de custo:** função pura que decide se uma execução pode correr ($0,50 / $5 / $30, por execução, dia e mês, a partir de `execucoes`), com testes de fronteira. Acima do limite, a execução fica `bloqueada_por_limite` e a interface mostra uma mensagem clara.
5. **Custo estimado:** função pura de preço por modelo (Opus 5.5: $4 / $20 por milhão de tokens de entrada / saída), com testes.
6. **Ligação à IA:** um teste de ligação, pedido pelo utilizador, faz uma chamada mínima ao Opus 5.5, grava a execução com tokens e custo (< $0,01) e mostra o resultado.
7. **Erros com mensagem clara em português:** chave inválida (401), sem crédito, demasiados pedidos (429), serviço sobrecarregado (529), sem rede, tempo esgotado. Nunca falha em silêncio; a execução fica `falhou` com o motivo.
8. **Preservação (PRD-V2, P1–P8):** os 130 testes unitários e os 10 de browser atuais continuam a passar; nenhuma fórmula nem coluna existente é alterada.
9. **Qualidade:** check, build e testes novos (unitários e de browser a 375 px) passam no PC e em produção.

**Verificação (12/12/2026):** 192 testes unitários; 12/12 testes de browser no PC e em produção; RLS das 4 tabelas testado na base e 0 alertas de segurança; chave ausente de `.next/static` e do repositório; erro 401 com chave falsa registado como `falhou` com mensagem em português; teste de ligação real em produção: `claude-opus-5-5`, 30 + 9 tokens, **$0,0003**, estado `concluida`. Utilizadores de teste apagados.

**Dependências do utilizador para o MVP-0 (cumpridas):**
- conta em console.anthropic.com com crédito;
- ~~limite mensal de $30 na conta~~ **corrigido a 18/12/2026:** o limite da organização na consola é US$ 200.000 (máximo do nível) e a organização é partilhada com outras apps. O travão real é o **saldo pré-pago com recarga automática desativada**. O limite de $30 do VendaFlow existe só na app ($0,50 / $5 / $30) e, até à etapa A do contrato de integridade, pode ser contornado por quem tenha sessão;
- chave da API criada e colocada **diretamente** na Vercel como `ANTHROPIC_API_KEY`, nunca no chat.

### Configuração do Supabase (Bloco 4)

Feito em 12/12/2026 no projeto `vendaflow` (ref `dfoxwpntwqrhnlppjzjp`):

1. Migração `supabase/migrations/20261212120000_criar_produtos.sql` aplicada.
2. Registo público desativado (Authentication → Sign In / Providers).
3. Utilizador do dono criado e confirmado (a palavra-passe nunca passa pelo chat nem pelo git).
4. URL e chave publicável em `.env.local` (fora do git; modelo em `.env.example`).

Verificação: 0 alertas de segurança; RLS testado na base (dono, segundo utilizador, anónimo) e no browser (21 verificações a 375 px).

### Publicação (Bloco 4.1)

- Vercel: equipa `alberto-sapato`, projeto `vendaflow`, ligado ao GitHub. **Cada push para o `main` publica em produção.**
- Endereço: https://vendaflow-ten.vercel.app (funções em `dub1`, junto ao Supabase em eu-west-1).
- Variáveis na Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e, a partir do MVP-0, `ANTHROPIC_API_KEY` (só servidor, marcada como Sensitive, colocada pelo utilizador); desde 20/12/2026, `SUPABASE_SECRET_KEY` (Sensitive): em Production a chave `vercel_production` do projeto de produção, em Preview a chave de testes.
- Verificação: `E2E_BASE_URL=https://vendaflow-ten.vercel.app npm run test:e2e` (8/8 a 12/12/2026; 10/10 com as ofertas do Bloco 5A; 12/12 com o MVP-0, com utilizadores de teste).
- A `ANTHROPIC_API_KEY` tem duas entradas: em **Production** a chave `vendaflow-production` (workspace `vendaflow`, $30/mês); em **Preview** uma chave de testes (workspace `vendaflow-testes`, $5/mês). Não copiar a chave de produção para Preview: testes reais de IA em Preview exigem uma chave de testes própria, com limite próprio (contrato MVP-1A, secção 9.3).
- **Depois de mudar variáveis, publicar de novo a partir do Git** (push ou nova publicação do ramo). Um "Redeploy" de uma publicação antiga herda as variáveis dessa publicação (verificado na C.3, 18/12/2026).
- **Histórico de migrações:** depois de aplicar uma migração pelo SQL Editor, registá-la no PC do PO com a CLI do Supabase 3.7.0 (`node C:\vf\tools\node_modules\supabase\dist\supabase.js migration repair --status applied <versão> --remote=<url>`; ligação pelo Session pooler `aws-1-eu-west-1.pooler.supabase.com:5432`, utilizador `postgres.<ref>`, palavra-passe pedida com `Read-Host -AsSecureString` e nunca guardada). O `repair` só altera `supabase_migrations.schema_migrations` e não executa SQL. Correr a CLI dentro de `C:\vf\Venda-IA` (`Set-Location` primeiro): noutra pasta não encontra `supabase/migrations` e falha sem alterar nada.
- Bases Supabase por ambiente: **Production** → produção (`dfoxwpntwqrhnlppjzjp`); **Preview e Development** → testes (`vendaflow-testes`, `xgslodqvuzpithhmpnwg`). O `vendaflow-testes` está no plano gratuito e é pausado após cerca de uma semana sem uso: antes de testar no Preview, reativá-lo com "Resume project" (os dados mantêm-se). Os 11 Previews anteriores à separação (13/12/2026, 21:00 UTC) apontam para a produção e não devem ser usados para testes.

## Fora do âmbito (até aprovação explícita)

Âmbito do MVP da V2 (resolução dos conflitos C2–C11, PRD-V2 secção 14). Não adicionar sem aprovação explícita:
- scraping ou pesquisa automática de produtos (fase P6);
- multi-país, idioma ou moeda: o MVP continua em Angola e Kz (P6);
- **escrita** na Meta Ads API: no MVP só leitura (MVP-4); campanhas em pausa só em P1;
- pagamentos e checkout (P7);
- envio automático de WhatsApp (Z-API ou Cloud API);
- várias contas ou clientes;
- agentes além dos do MVP (Arquiteto, Copywriter de Oferta, Copywriter de Conversa, Revisor, Analista Financeiro, Monitor de Campanhas).

Regras inegociáveis (PRD-V2, 7.3): nenhum agente ativa campanhas, publica ou gasta dinheiro sem autorização explícita do utilizador; toda a execução respeita os limites de custo e fica registada.

WhatsApp: apenas links `wa.me` com mensagem pré-preenchida.

## Regras de negócio (resumo; detalhe no PRD-MVP, secção 5 — em vigor na V2)

- Margem física/suplemento = `preco_venda − custo_produto − custo_entrega`
- Margem infoproduto = `preco_venda × comissao_percent / 100`
- CPA máximo físico/suplemento = `margem × taxa_entrega_efetiva / 100` (padrão **70%**)
- CPA máximo infoproduto = `margem`
- Score 0–100 com 7 critérios ponderados. ≥70 testar · 50–69 rever · <50 descartar. Só a margem ≤ 0 **bloqueia** ("Prejuízo em cada venda"). CPA máximo < 1.000 Kz e suplemento com risco de políticas = 1 são **avisos**: a decisão é do utilizador (PRD-MVP 5.4).
- Infoprodutos em moeda estrangeira: o utilizador converte para Kz à mão (v1).

Toda a lógica de cálculo fica em funções **puras** em `src/lib/`, com testes automáticos. Os componentes não fazem contas.

## Stack e padrões técnicos

- Next.js 16 (App Router) · React 19 · TypeScript estrito · Tailwind CSS 4 · ESLint.
- Versões **fixadas** no `package.json`. Não usar `latest`.
- Node.js 22 (`engines`). Os tipos `@types/node` seguem a versão 22.
- **Atenção:** esta versão do Next.js tem mudanças incompatíveis com versões anteriores. Antes de usar uma API do Next, confirmar em `node_modules/next/dist/docs/`.
- Componentes de servidor por padrão. Usar `"use client"` só quando houver interatividade real.
- Lógica partilhada em `src/lib/`, tipos em `src/types/`, UI reutilizável em `src/components/`.
- Interface em português, pensada para telemóvel (375 px de largura sem scroll horizontal).
- **Simplicidade (PRD-V2, princípio 7):** cada decisão do utilizador = resumo claro (o quê, custo, risco) + um botão para aprovar. Valores por omissão sensatos, sem jargão, um passo principal por ecrã, erros que dizem o que fazer. Os critérios de cada fase incluem a verificação deste princípio.
- Formatar valores em Kz com `Intl.NumberFormat("pt-AO", { currency: "AOA" })`.
- Validar sempre as entradas do utilizador e mostrar erros claros. Nada de falhas silenciosas.
- Não guardar segredos no código. Variáveis em `.env` (fora do git) e documentadas em `.env.example`.
- Segredos (chave de IA, tokens da Meta) **só no servidor**: nunca com prefixo `NEXT_PUBLIC_`, nunca no navegador, nunca no Brain em texto simples.
- Chamadas à IA só em rotas do servidor protegidas por sessão, sempre com verificação prévia dos limites de custo e registo em `execucoes`.
- Afirmações sobre o mercado geradas por IA levam fonte e data; sem fonte, são marcadas como "não verificado".

## Comandos

```bash
npm ci              # instalar dependências (respeita o package-lock)
npm run dev         # desenvolvimento em http://localhost:3000
npm test            # testes automáticos (Vitest)
npm run check       # lint + typecheck + testes
npm run build       # build de produção
npm run test:e2e    # testes de browser (Playwright); ver README para as variáveis E2E_*
```

## Definição de pronto (qualquer bloco)

1. Critérios de aceitação do bloco verificados um a um.
2. `npm run check` (inclui os testes) e `npm run build` sem erros.
3. Sem referências mortas nem código comentado esquecido.
4. README e este ficheiro atualizados se a estrutura ou o roadmap mudarem.
5. Commit com mensagem clara em português e push para o GitHub.

Nota: o `npm run build` reescreve o `next-env.d.ts`. Não fazer commit dessa alteração sozinha.

## Onde está cada coisa

- `src/lib/analise.ts`: margem, CPA máximo, score e decisão (funções puras, com testes)
- `src/lib/validacao.ts`: validação do formulário e de ficheiros importados
- `src/lib/armazenamento.ts`: formato de exportação/importação e fusão por id
- `src/lib/use-produtos.ts`: leitura e escrita nas tabelas `produtos` e `ofertas` do Supabase; migração dos dados antigos do `localStorage` (chave `vendaflow:produtos:v1`), que só são apagados depois de o utilizador confirmar
- `src/lib/supabase/`: configuração, cliente do navegador e conversão entre a tabela (snake_case) e os tipos `Produto` e `Oferta`
- `src/proxy.ts`: exige sessão em todas as páginas exceto `/login` e `/api/health`; nas rotas `/api/*` sem sessão responde 401 em JSON
- `src/lib/ia/`: IA (MVP-0). Funções puras com testes: `custos.ts` (preço por modelo, reserva, custo real com recursos), `limites.ts` ($0,50 / $5 / $30, fuso de Luanda), `erros.ts` (erros da Anthropic → mensagem e ação em português). `financeiro.ts` (chamadas às funções financeiras da base por RPC, com cliente injetado), `idempotencia.ts` (chave por clique). Só servidor (`server-only`): `cliente.ts` (chave e SDK), `execucoes.ts` (só leituras), `estado.ts`, `teste-ligacao.ts` (reservar → iniciar → IA → concluir/falhar; nunca escreve diretamente em `execucoes`)
- `src/lib/supabase/servidor.ts`: cliente do Supabase no servidor, com a sessão dos cookies
- `src/lib/supabase/admin.ts`: cliente com a chave secreta (`SUPABASE_SECRET_KEY`, só servidor; Production com a chave de produção, Preview com a de testes); único sítio que a lê; usado só para as funções financeiras e para tentar ler o gasto global (o `service_role` não tem SELECT nas tabelas em nenhum dos projetos, 6.5; se a leitura for recusada, o painel mostra só as execuções do utilizador)
- `src/lib/ia/copy/` (MVP-1B, 1B2): funções puras do Copywriter e do Revisor: `contexto.ts` (`CONTEXTO_PADRAO`, único sítio com o país, a língua e a moeda; `regrasLingua`: grafia de Angola e tratamento por "você", usadas pelo Copywriter e pelo Revisor), `esquemas.ts`, `validacao.ts` (alinhada com o SQL da 1B1), `revisor-regras.ts` (camada 1), `instrucoes.ts`, `reserva.ts` (reserva ≤ $0,50 ao preço conservador), `pedidos.ts` (endpoint beta, por causa de `fallbacks`); na 1B3: `geracao.ts` (orquestração: verificar → reservar → IA → gravar → Revisor → parecer; nunca escreve diretamente em tabelas), `escrita.ts` (RPC às funções `privado.*` da 1B1), `leitura.ts` (leituras com a sessão), `decisao.ts`, `chaves.ts` (chaves derivadas por clique), `simulado.ts` (`IA_MODO=simulado`, recusado em produção), `servidor.ts` (dependências reais e tempos limite), `base-simulada.ts` (só para testes); na 1B4: `interface.ts` (lógica pura da interface: botões por estado, rótulo com o custo, limites, erros)
- `src/lib/ia/oferta/` (MVP-1C, 1C1): funções puras da proposta de oferta: `esquema.ts`, `validacao.ts`, `regras.ts` (avisos grátis: risco, valores, números e compromissos sem origem nos dados do produto), `instrucoes.ts`, `reserva.ts`
- `src/app/api/ia/`: `teste-ligacao` (POST), `estado` (GET) e `copy` (POST, gerar textos), sempre com sessão
- `src/app/api/entregaveis/`: lista de versões (GET `?ofertaId=`), `[id]/decisao` (POST: aprovar, corrigir, rejeitar) e `[id]/interromper` (POST), sempre com sessão
- `src/app/assistente/` e `src/components/ia/`: página "Assistente de IA" (passos: chave, teste de ligação, limites); `src/components/ia/painel-textos-ia.tsx` e `textos-ia.tsx`: secção "Textos com IA" na ficha da oferta (MVP-1B, 1B4)
- `supabase/migrations/`: SQL das tabelas `produtos`, `ofertas` e, no MVP-0, `execucoes`, `entregaveis`, `preferencias` e `marcas`, todas com RLS (`(select auth.uid()) = user_id`); no MVP-1 (etapa A do contrato de integridade, em testes e em produção), esquema `privado` com as funções financeiras (`reservar`, `iniciar`, `concluir`, `falhar`, `reconciliar`, só `service_role`) e, na 1B1, as de escrita dos entregáveis, tabela `execucoes_eventos` e trigger de imutabilidade
- `supabase/verificacao/`: scripts de verificação e de reversão de cada etapa, para correr no SQL Editor do projeto de testes; `casos-fronteira.json` é o ficheiro único de casos F1–F11, partilhado entre os testes de `limites.ts` e o SQL (paridade 5.4); `C_paridade_verificacao.sql` é gerado a partir dele por `scripts/gerar-paridade-sql.mjs` (não editar à mão; `paridade-sql.test.ts` falha se divergirem); `C3_*`, `C4_*` e `C5_*` são as consultas da etapa C (só leitura, exceto `C5_preparar.sql`, que cria duas funções temporárias, e `C5_verificacao.sql`, que as apaga); `D_*` e `D5_*` são a verificação (DT1–DT3, testes de escrita sempre desfeitos), a reversão e a consulta do teste de ligação do ensaio D; `E_*` são a verificação (ET1–ET7, 28 testes, escritas sempre desfeitas) e a reversão do ensaio E-a; `AP0_diagnostico_producao.sql`, `AP3_G1_verificacao.sql` e `AP_consultas_producao.sql` são as consultas só de leitura da etapa A em produção (diagnóstico, G1, AP1, AP6, AP7, AP9); `BP2_*` são a verificação e a reversão da migração `20261219140000` e `BP7_teste_ligacao_producao.sql` a consulta do teste real da etapa B em produção; `DP_execucoes_so_leitura_producao.sql` é a verificação só de leitura da D em produção (11 verificações; antes da migração 8/3, depois 11/0) e `DP6_teste_ligacao_producao.sql` a consulta do teste real depois da D (depois da E-a, o script DP dá `PASS=9 FAIL=2` por desenho; a D passa a ser verificada pelo script EP); `EP2_diagnostico_producao.sql` (diagnóstico), `EP_validacoes_protegidas_producao.sql` (12 verificações; antes 5/7, depois 12/0), `EP6_teste_ligacao_producao.sql` (teste real) e `EP8_atualizado_em_producao.sql` (data da base) são as consultas só de leitura da E-a em produção; `EB_*` são a verificação (EBT2–EBT10, 74 testes, escritas sempre desfeitas) e a reversão da E-b (migração `20261220120000`); `EBP2_diagnostico_producao.sql` (diagnóstico), `EBP_entregaveis_decisoes_producao.sql` (18 verificações de catálogo; antes 8/10, depois 18/0) e `EBP6_teste_ligacao_producao.sql` (teste real) são as consultas só de leitura da E-b em produção; `EBW_*` são a verificação (68 testes, escritas sempre desfeitas) e a reversão da migração `20261221120000` (funções de escrita do servidor do MVP-1B, etapa 1B1); `1B5_T8_isolamento_verificacao.sql` é o T8 do MVP-1B (dono, outro utilizador e anónimo; 25 testes, escritas sempre desfeitas; só réplica e testes)
- `scripts/c5-provas-http.ps1`: provas por HTTP da etapa C (V1, V2, EC4, C1–C5), para colar no Windows PowerShell do PO; só aceita o projeto de testes; pede a chave secreta com `Read-Host -AsSecureString`
- `src/lib/oferta.ts`, `validacao-oferta.ts`, `copy.ts`, `politicas-meta.ts`, `whatsapp.ts`: lógica das ofertas (Bloco 5A), toda com testes
- `src/components/`: painel, lista, ficha e formulário de produto; `ofertas/` com a secção, o formulário e a ficha da oferta
- `e2e/`: testes de browser (`vendaflow.spec.ts`, `ofertas.spec.ts`, `assistente.spec.ts`, `textos-ia.spec.ts` só com `E2E_IA_SIMULADA=1`, ajudas em `ajuda.ts`)

## Backlog de sugestões

| Sugestão | Bloco previsto | Estado |
|---|---|---|
| API oficial do WhatsApp (Cloud API) em vez da Z-API | Depois do MVP da V2 | Registada |
| Pagamentos adaptados a Angola (Multicaixa Express, etc.) | P7 (decisão D7 do PRD-V2) | Registada |
| Campo de moeda e câmbio para infoprodutos em BRL/USD | P6 (multi-moeda, PRD-V2) | Registada |
| Rever os pesos do score com dados reais (10–20 produtos) | Depois de usar o Bloco 3 | Registada |
| Pausar projetos Supabase sem uso para reduzir custos | Decisão do utilizador | Registada |
| Textos com IA (5B): escolher fornecedor, custo por geração e onde guardar a chave (só no servidor) | MVP-1 | Feito (MVP-1B, 27/12/2026): Opus 5.5, chave só no servidor, limites $0,50 / $5 / $30 |
| Integrar o motor de vídeo `charlie947/motion-graphics-skills` | P5, depois de auditoria de licença, segurança e compatibilidade | Registada (não verificado) |
| Ferramenta simples e amiga do utilizador: "com uma aprovação, a solução" | Todas as fases, a partir do MVP-0 | Aplicada como princípio 7 do PRD-V2 e regra do `CLAUDE.md` |
| Comparar score atual e VOI com resultados reais | Depois de 10–20 produtos com resultados (MVP-2) | Registada |
| Aljucy Stock como projeto próprio, com dados persistentes | Outro repositório | A aguardar decisão do utilizador |
| Colaboração entre agentes como melhoria do VendaFlow Brain | Depois do MVP-1 (sem alterar o PRD) | Registada (H.11-R) |
| Relatório escrito da H.11 em `docs/H11-RELATORIO.md` | Manutenção (o prazo, antes da etapa C, já passou) | Registada; decisão do PO: escrever ou retirar |
| Atualizar o remoto do clone para `professorlucas789-lab/Venda-IA` (o GitHub reencaminha o nome antigo) | Manutenção | Registada |
| Workspace "vendaflow" na consola da Anthropic com limite próprio ($30/mês) e chave própria | Antes do teste real do MVP-1B (D-1A-12) | Feito (1B0.3, 27/12/2026) |
| Identificar a chave da Anthropic que consome Haiku 4.5 e Sonnet 4.6 (~$4–5/dia; não é o VendaFlow) | Custos, fora do VendaFlow | Registada; HIPÓTESE (27/12/2026): chave `claude-mem` (US$ 175,35 na consola), modelos por confirmar. Partilha o saldo pré-pago (US$ 93,63) com o VendaFlow |
| Desligar "Automatically expose new tables" na Data API de produção | Pré-requisito da etapa A em produção (11.14) | Feito (AP1, 19/12/2026) |
| Ligar "Leaked password protection" no Auth de produção (aviso aceite como exceção em testes, plano Free) | Pré-requisito da etapa A em produção (11.16) | Feito em produção (AP2, 19/12/2026); em testes mantém-se a exceção |
| Registar a migração `20261218120000_integridade_financeira` no histórico de migrações (aplicada em testes pelo SQL Editor) | Com o alinhamento do histórico (11.5) | Feito (AP5, 19/12/2026, nos dois projetos) |
| Função `gastos_globais` (B.2b): gasto estimado e reservado globais calculados em SQL, só `service_role`, para o painel mostrar o global com privilégios mínimos | Manutenção (não entrou na C nem na E) | Registada; não bloqueia, o painel mostra o gasto do utilizador (o PO escolheu a B.2a em 18/12/2026) |
| IA no bloco "Oferta": o Copywriter de Oferta propõe promessa, público, provas e restrições; o utilizador só avalia e valida (aprovar / corrigir / rejeitar). Sem inventar provas; afirmações sem fonte marcadas "não verificado" | MVP-1C (D-1B-1 a) | Registada (19/12/2026); em curso: plano aprovado, 1C1 concluída (27/12/2026) |
| Provas por HTTP da etapa C (V1, V2, C1–C5): o PO recusou dar a chave secreta a esta sessão; fazer no PC do PO (opção B) ou marcar NÃO VERIFICADO | Etapa C | Feito no PC do PO (C.5, 19/12/2026): PASS |
| Verificar se a chave secreta `default` do Supabase de produção é usada por alguma coisa (a app usa só a `vercel_production`); se não, revogá-la | Manutenção, depois da D em produção | Registada (20/12/2026) |
| Passar a mensagem "gasto global indisponível" de `console.error` para aviso (ou retirá-la): com o `service_role` sem SELECT é o comportamento normal e polui os logs de erro | Com a E em produção | Feito (EP0, `console.warn`; em produção desde EP7, 20/12/2026) |
| Grelhas da ficha (textos por modelos, 5A) sem `grid-cols-1`: uma palavra muito longa sem espaços pode causar scroll horizontal a 375 px (encontrado na 1B4 na secção nova e corrigido lá; na 5A é HIPÓTESE, não medido) | Manutenção, com autorização (fora do âmbito da 1B4) | Registada (20/12/2026) |
| Histórico dos textos com IA: depois de "Gerar textos novos", a página só mostra as versões da geração atual (as anteriores continuam na base). Mostrar também as gerações anteriores | MVP-1C ou manutenção, com aprovação do PO | Registada (20/12/2026, 1B6.1) |
| Grafia de Angola nos textos com IA: o Copywriter escreve com o Acordo de 1990 ("direção", "objetivo") e o Revisor reprova; pôr a regra nas instruções do Copywriter (e manter tratamento "você" sem misturar com "tu") | Antes da 1B8, com aprovação do PO | Feito e publicado (1B7.7, 27/12/2026) |
| Revisor sem o campo `pagamentoNaEntrega`: `instrucoesRevisor` não o envia e o Revisor reprova textos corretos em ofertas com pagamento na entrega (9 de 9 motivos na 1B7.5) | Antes da 1B8, junto com a grafia de Angola, com aprovação do PO | Feito e publicado (1B7.7, 27/12/2026) |
| Textos por modelos (5A, `copy.ts`): "Se é famílias…" sem concordância quando o público está no plural; "Entrega rápida" é prometida sem estar nos dados da oferta | Manutenção, com autorização | Registada (27/12/2026, CONFIRMADO no código) |
| Assistente "Preparar a IA": o passo "Ligação testada" mostra um teste antigo falhado (chave recusada) apesar de a chave atual funcionar; voltar a testar ou considerar a última execução real bem-sucedida | Manutenção, com autorização | Registada (20/12/2026, 1B6.3) |
| Confirmar a região das funções na Vercel: os logs de produção mostram `cpt1` (DP7 e EP8), a publicação e o `CLAUDE.md` dizem `dub1`; no Preview os logs mostram `dub1` (latência até eu-west-1) | Manutenção | Registada (20/12/2026; `cpt1` nos logs CONFIRMADO, causa por verificar) |
| Correr `e2e/textos-ia.spec.ts` (Playwright com sessão) e testar "Nova tentativa" depois de uma falha | Antes de publicar a MVP-1C | Registada (1B8, 27/12/2026): NÃO VERIFICADO |
| Registar a data em que expira a chave de testes do Preview | Manutenção | A aguardar a data do PO (27/12/2026) |
| Verificação automática, sem IA, da grafia de 1990 nos textos gerados | Só se a IA voltar a falhar a grafia | Registada (1B8, 27/12/2026) |
| Preço e kits propostos pela IA (previstos no PRD-V2 para o Copywriter de Oferta) | Depois da MVP-2, com vendas reais (D-1C-4) | Registada (27/12/2026, D-1C-4 a) |
