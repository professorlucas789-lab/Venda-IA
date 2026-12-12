# VendaFlow — instruções do projeto

Ferramenta **pessoal** (um só utilizador: o dono do projeto, afiliado e gestor de tráfego em Angola) para decidir que produtos vale a pena testar em tráfego pago e com que limite de custo por venda.

- **Especificação oficial:** [`docs/PRD-MVP.md`](docs/PRD-MVP.md), **aprovada**. Em caso de dúvida, o PRD prevalece sobre este ficheiro e sobre o código.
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
| **5B** | **Textos com IA (a partir das ofertas do 5A)** | **→ Próximo (por planear)** |
| 6 | Campanha e registo de resultados (CPA real, ROAS, lucro) | Pendente |
| 7 | Melhorias: IA na análise, exportações, alertas | Pendente |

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
- Variáveis na Vercel: só `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- Verificação: `E2E_BASE_URL=https://vendaflow-ten.vercel.app npm run test:e2e` (8/8 a 12/12/2026; 10/10 com as ofertas do Bloco 5A, com utilizadores de teste).

## Fora do âmbito (até aprovação explícita)

Não adicionar: scraping ou pesquisa automática de produtos, Meta Ads API, envio automático de WhatsApp (Z-API ou Cloud API), pagamentos, várias contas, nem IA real antes do Bloco 5B.

WhatsApp no MVP: apenas links `wa.me` com mensagem pré-preenchida.

## Regras de negócio (resumo; detalhe no PRD, secção 5)

- Margem física/suplemento = `preco_venda − custo_produto − custo_entrega`
- Margem infoproduto = `preco_venda × comissao_percent / 100`
- CPA máximo físico/suplemento = `margem × taxa_entrega_efetiva / 100` (padrão **70%**)
- CPA máximo infoproduto = `margem`
- Score 0–100 com 7 critérios ponderados. ≥70 testar · 50–69 rever · <50 descartar. Bloqueios automáticos para margem ≤ 0, CPA máximo < 1.000 Kz e suplementos com risco de políticas = 1.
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
- Formatar valores em Kz com `Intl.NumberFormat("pt-AO", { currency: "AOA" })`.
- Validar sempre as entradas do utilizador e mostrar erros claros. Nada de falhas silenciosas.
- Não guardar segredos no código. Variáveis em `.env` (fora do git) e documentadas em `.env.example`.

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
- `src/proxy.ts`: exige sessão em todas as páginas exceto `/login` e `/api/health`
- `supabase/migrations/`: SQL das tabelas `produtos` e `ofertas`, com RLS (`(select auth.uid()) = user_id`)
- `src/lib/oferta.ts`, `validacao-oferta.ts`, `copy.ts`, `politicas-meta.ts`, `whatsapp.ts`: lógica das ofertas (Bloco 5A), toda com testes
- `src/components/`: painel, lista, ficha e formulário de produto; `ofertas/` com a secção, o formulário e a ficha da oferta
- `e2e/`: testes de browser (`vendaflow.spec.ts`, `ofertas.spec.ts`, ajudas em `ajuda.ts`)

## Backlog de sugestões

| Sugestão | Bloco previsto | Estado |
|---|---|---|
| API oficial do WhatsApp (Cloud API) em vez da Z-API | 6 ou posterior | Registada |
| Pagamentos adaptados a Angola (Multicaixa Express, etc.) | Só se o VendaFlow passar a SaaS | Registada |
| Campo de moeda e câmbio para infoprodutos em BRL/USD | Depois do Bloco 4 | Registada |
| Rever os pesos do score com dados reais (10–20 produtos) | Depois de usar o Bloco 3 | Registada |
| Pausar projetos Supabase sem uso para reduzir custos | Decisão do utilizador | Registada |
| Textos com IA (5B): escolher fornecedor, custo por geração e onde guardar a chave (só no servidor) | 5B | Registada |
| Aljucy Stock como projeto próprio, com dados persistentes | Outro repositório | A aguardar decisão do utilizador |
