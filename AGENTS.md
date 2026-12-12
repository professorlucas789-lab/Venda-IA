# Instruções do Projeto VendaFlow

As regras completas estão em [`CLAUDE.md`](CLAUDE.md) e a especificação aprovada em [`docs/PRD-V2.md`](docs/PRD-V2.md) (as regras de negócio continuam na secção 5 do [`docs/PRD-MVP.md`](docs/PRD-MVP.md)). Este ficheiro é um resumo para outros agentes (Codex, etc.). Em caso de conflito, prevalecem o PRD e o `CLAUDE.md`.

## Resumo

- VendaFlow AI: agência digital multiagente de um só utilizador (o dono). Base atual: registo manual → margem → CPA máximo → score → decisão → ofertas. MVP da V2: Modo B (promover um produto) para Meta Ads.
- Responder em português, de forma direta. Trabalhar por blocos, pela ordem do roadmap do `CLAUDE.md`.
- Sugestões a meio de um bloco vão para o backlog. Não são implementadas sem aprovação.
- Fora do âmbito do MVP sem aprovação explícita: scraping e pesquisa automática, escrita na Meta Ads API (só leitura no MVP-4), envio automático de WhatsApp, pagamentos e checkout, várias contas, multi-país. Nenhum agente ativa campanhas nem gasta dinheiro sem autorização.

## Padrões técnicos

- Next.js App Router, TypeScript estrito, Tailwind. Versões fixadas (sem `latest`).
- Componentes de servidor por padrão; `"use client"` só com interatividade real.
- Cálculos em funções puras em `src/lib/`, com testes. Tipos em `src/types/`. UI em `src/components/`.

## Antes de concluir mudanças

```bash
npm run check
npm run build
```

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
