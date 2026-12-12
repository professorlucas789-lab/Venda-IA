# VendaFlow

Ferramenta pessoal para decidir **que produtos vale a pena testar em tráfego pago** (Meta Ads → WhatsApp) e **quanto se pode pagar por venda** sem perder dinheiro. Cobre produtos físicos, suplementos e infoprodutos, com valores em Kz.

Fluxo: registar produto → margem por venda → CPA máximo → score de oportunidade → decisão (testar / rever / descartar).

- Especificação aprovada: [`docs/PRD-V2.md`](docs/PRD-V2.md) (VendaFlow AI). Regras de negócio: secção 5 do [`docs/PRD-MVP.md`](docs/PRD-MVP.md)
- Regras do projeto, roadmap e backlog: [`CLAUDE.md`](CLAUDE.md)

## Estado atual

MVP v1 (Blocos 3 e 4) concluído:

- **Painel** (`/`): produtos por estado, top 5 por score, registados recentemente
- **Produtos** (`/produtos`): lista com pesquisa, filtros por tipo e estado, ordenação, exportação e importação JSON
- **Registar e editar** (`/produtos/novo`, `/produtos/[id]/editar`): campos conforme o tipo, validação e pré-visualização em tempo real
- **Ficha** (`/produtos/[id]`): margem, CPA máximo, score, decisão sugerida, alertas, composição do score e mudança de estado

- **Ofertas** (`/produtos/[id]/ofertas/…`, Bloco 5A): várias ofertas por produto (ângulo dor ou desejo, kits), margem e CPA máximo de cada oferta, textos gerados por modelos (headlines, anúncio curto e longo, mensagem de WhatsApp, guião de objeções) com botão Copiar, link `wa.me` e aviso de termos com risco na Meta

**Bloco 4 (concluído):** os dados estão no Supabase, com login de um só utilizador (registo público desativado). Os produtos que estavam no navegador são enviados para a nuvem pelo aviso que aparece no painel e na lista; a cópia local só é apagada depois de confirmar.

**Próximo:** VendaFlow AI (PRD-V2), fase MVP-0 — fundação de servidor, segredos, limites de custo e memória partilhada (Brain v1).

**Publicado em:** https://vendaflow-ten.vercel.app (cada push para o `main` publica uma nova versão).

## Stack

- Next.js 16 (App Router)
- React 19
- TypeScript (estrito)
- Tailwind CSS 4
- ESLint

As versões estão fixadas no `package.json`.

## Requisitos

- Node.js 22 (o servidor na Vercel também usa a 22)
- npm

## Como correr

```bash
npm ci
cp .env.example .env.local   # preencher NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

Sem estas duas variáveis a app responde com erro 500 (de propósito: não abre sem proteção). Os passos de configuração do Supabase estão no `CLAUDE.md`.

Depois abrir:

```text
http://localhost:3000
```

## Scripts

```bash
npm run dev        # ambiente local
npm run build      # build de produção
npm run start      # servidor de produção após build
npm run lint       # validação ESLint
npm run typecheck  # validação TypeScript
npm test           # testes automáticos (Vitest)
npm run check      # lint + typecheck + testes
```

## Testes de browser (Playwright)

```bash
npx playwright install chromium   # só na primeira vez
npm run test:e2e
```

- Sem variáveis, faz o build, arranca a app na porta 3200 e corre os testes sem sessão.
- `E2E_BASE_URL=https://…vercel.app` testa a versão publicada.
- Os testes com sessão só correm com `E2E_EMAIL` e `E2E_PASSWORD` (e `E2E_EMAIL_B` para o isolamento entre utilizadores). Use **utilizadores de teste**, nunca a sua conta: os testes criam e apagam produtos.

## Estrutura

```text
docs/
  PRD-MVP.md               # especificação aprovada do MVP
src/
  app/
    page.tsx               # painel
    login/page.tsx         # entrada (email e palavra-passe)
    produtos/              # lista, novo, [id], [id]/editar, [id]/ofertas/(nova|[ofertaId]|[ofertaId]/editar)
    dashboard/page.tsx     # endereço antigo: redireciona para /
    api/health/route.ts
    layout.tsx · globals.css
  components/
    painel.tsx
    produtos/              # formulário, lista, ficha, edição, migração local
    ofertas/               # secção na ficha, formulário, ficha da oferta (textos, Copiar, wa.me)
    sessao/                # formulário de login e navegação com "Sair"
    ui/                    # selos, campo de formulário, botão Copiar, avisos de armazenamento
  lib/
    analise.ts             # margem, CPA máximo, score (com testes)
    validacao.ts           # validação (com testes)
    armazenamento.ts       # exportação/importação (com testes)
    use-produtos.ts        # leitura e escrita no Supabase
    supabase/              # config, cliente, mapeamento tabela ↔ Produto (com testes)
    formatacao.ts          # Kz, percentagens, rótulos
    oferta.ts              # margem e CPA máximo da oferta (com testes)
    validacao-oferta.ts    # validação de ofertas (com testes)
    copy.ts                # textos por modelos, sem IA (com testes)
    politicas-meta.ts      # termos com risco de reprovação na Meta (com testes)
    whatsapp.ts            # números angolanos e links wa.me (com testes)
  types/index.ts
  proxy.ts                 # exige sessão (exceto /login e /api/health)
supabase/migrations/       # SQL das tabelas produtos e ofertas, com RLS
e2e/                       # testes de browser (Playwright)
CLAUDE.md                  # regras, roadmap e backlog do projeto
AGENTS.md                  # resumo das regras para outros agentes
```
