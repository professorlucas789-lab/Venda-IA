# Instruções do Projeto VendaFlow

As regras completas estão em [`CLAUDE.md`](CLAUDE.md) e a especificação aprovada em [`docs/PRD-MVP.md`](docs/PRD-MVP.md). Este ficheiro é um resumo para outros agentes (Codex, etc.). Em caso de conflito, prevalecem o PRD e o `CLAUDE.md`.

## Resumo

- Ferramenta pessoal (um só utilizador) para decidir que produtos testar em tráfego pago: registo manual → margem → CPA máximo → score → decisão.
- Responder em português, de forma direta. Trabalhar por blocos, pela ordem do roadmap do `CLAUDE.md`.
- Sugestões a meio de um bloco vão para o backlog. Não são implementadas sem aprovação.
- Fora do âmbito sem aprovação explícita: scraping, Meta Ads API, envio automático de WhatsApp, pagamentos, várias contas, IA antes do Bloco 5, Supabase antes do Bloco 4.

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
