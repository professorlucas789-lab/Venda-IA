# VendaFlow

Ferramenta pessoal para decidir **que produtos vale a pena testar em tráfego pago** (Meta Ads → WhatsApp) e **quanto se pode pagar por venda** sem perder dinheiro. Cobre produtos físicos, suplementos e infoprodutos, com valores em Kz.

Fluxo: registar produto → margem por venda → CPA máximo → score de oportunidade → decisão (testar / rever / descartar).

- Especificação aprovada: [`docs/PRD-MVP.md`](docs/PRD-MVP.md)
- Regras do projeto, roadmap e backlog: [`CLAUDE.md`](CLAUDE.md)

## Estado atual

Fundação técnica concluída (Blocos 0 a 2). Os ecrãs existentes (`/` e `/dashboard`) ainda usam dados estáticos.

**Próximo:** Bloco 3, com o registo de produtos, o cálculo de margem, CPA máximo e score, e os dados guardados no navegador.

Ainda não há integrações com IA, Supabase, pagamentos, scraping ou WhatsApp. Cada uma tem o seu bloco no roadmap.

## Stack

- Next.js 16 (App Router)
- React 19
- TypeScript (estrito)
- Tailwind CSS 4
- ESLint

As versões estão fixadas no `package.json`.

## Requisitos

- Node.js 22 ou superior
- npm

## Como correr

```bash
npm ci
npm run dev
```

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
npm run check      # lint + typecheck
```

## Estrutura

```text
docs/
  PRD-MVP.md           # especificação aprovada do MVP
src/
  app/
    api/health/route.ts
    dashboard/page.tsx
    globals.css
    layout.tsx
    page.tsx
  components/
    ui/button-link.tsx
  lib/
    constants.ts
    utils.ts
  types/
    index.ts
CLAUDE.md              # regras, roadmap e backlog do projeto
AGENTS.md              # resumo das regras para outros agentes
```
