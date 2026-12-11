# Instruções do Projeto VendaFlow

Atue em português direto e profissional. Priorize entregas pequenas, verificáveis e úteis para validação de negócio.

## Escopo atual

Fundação web do MVP. Não adicionar integrações reais sem pedido explícito:

- IA real
- Supabase ou outro banco
- pagamentos
- scraping
- Meta Ads API
- WhatsApp/Z-API
- autenticação real

## Produto

VendaFlow ajuda afiliados e gestores de tráfego a:

- pesquisar produtos com potencial comercial;
- avaliar margem, demanda e risco;
- transformar produto em oferta;
- gerar ângulos de copy e criativos;
- preparar campanha para Meta Ads e WhatsApp.

## Padrões técnicos

- Next.js App Router.
- TypeScript estrito.
- Componentes de servidor por padrão.
- Componentes client-side apenas quando houver interatividade real.
- Lógica compartilhada em `src/lib`.
- Tipos em `src/types`.
- UI reutilizável em `src/components`.

## Antes de concluir mudanças

Executar, quando as dependências estiverem instaladas:

```bash
npm run check
```

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
