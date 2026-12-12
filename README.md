# VendaFlow

Ferramenta pessoal para decidir **que produtos vale a pena testar em tráfego pago** (Meta Ads → WhatsApp) e **quanto se pode pagar por venda** sem perder dinheiro. Cobre produtos físicos, suplementos e infoprodutos, com valores em Kz.

Fluxo: registar produto → margem por venda → CPA máximo → score de oportunidade → decisão (testar / rever / descartar).

- Especificação aprovada: [`docs/PRD-MVP.md`](docs/PRD-MVP.md)
- Regras do projeto, roadmap e backlog: [`CLAUDE.md`](CLAUDE.md)

## Estado atual

MVP v1 (Bloco 3) concluído:

- **Painel** (`/`): produtos por estado, top 5 por score, registados recentemente
- **Produtos** (`/produtos`): lista com pesquisa, filtros por tipo e estado, ordenação, exportação e importação JSON
- **Registar e editar** (`/produtos/novo`, `/produtos/[id]/editar`): campos conforme o tipo, validação e pré-visualização em tempo real
- **Ficha** (`/produtos/[id]`): margem, CPA máximo, score, decisão sugerida, alertas, composição do score e mudança de estado

Os dados ficam guardados **no navegador** (`localStorage`). Limpar os dados do site apaga-os, por isso convém exportar o JSON de vez em quando. O Supabase entra no Bloco 4.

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
npm test           # testes automáticos (Vitest)
npm run check      # lint + typecheck + testes
```

## Estrutura

```text
docs/
  PRD-MVP.md               # especificação aprovada do MVP
src/
  app/
    page.tsx               # painel
    produtos/              # lista, novo, [id], [id]/editar
    dashboard/page.tsx     # endereço antigo: redireciona para /
    api/health/route.ts
    layout.tsx · globals.css
  components/
    painel.tsx
    produtos/              # formulário, lista, ficha, edição
    ui/                    # selos e avisos de armazenamento
  lib/
    analise.ts             # margem, CPA máximo, score (com testes)
    validacao.ts           # validação (com testes)
    armazenamento.ts       # exportação/importação (com testes)
    use-produtos.ts        # localStorage
    formatacao.ts          # Kz, percentagens, rótulos
  types/index.ts
CLAUDE.md                  # regras, roadmap e backlog do projeto
AGENTS.md                  # resumo das regras para outros agentes
```
