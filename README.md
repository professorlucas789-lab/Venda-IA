# VendaFlow

Base web para o MVP VendaFlow: uma plataforma para pesquisar produtos, avaliar potencial de lucro, estruturar ofertas e preparar campanhas com foco em Meta Ads e WhatsApp.

## Estado atual

Esta pasta foi preparada como fundação técnica. Ainda não inclui integrações reais com IA, Supabase, pagamentos, scraping, Z-API ou envio de mensagens.

## Stack

- Next.js App Router
- React
- TypeScript
- Tailwind CSS
- ESLint

## Requisitos

- Node.js 22 ou superior
- npm

## Como rodar

```bash
npm install
npm run dev
```

Depois abra:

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
```

## Escopo recomendado para a próxima etapa

1. Definir o fluxo principal do MVP.
2. Criar modelos de dados para produto, oferta, criativo e campanha.
3. Implementar dashboard com dados mockados.
4. Validar a UX antes de ligar integrações externas.
5. Só depois conectar Supabase, IA, WhatsApp/Z-API ou automações.
