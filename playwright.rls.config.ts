import { defineConfig } from "@playwright/test";

/**
 * Configuração ISOLADA para o teste de isolamento RLS real (e2e/rls-isolamento.spec.ts).
 *
 * Independente de playwright.config.ts (não o importa nem herda nada dele):
 * - sem webServer: nunca arranca a app local (que usaria o .env.local ligado à produção);
 * - sem globalSetup / globalTeardown;
 * - só carrega e2e/rls-isolamento.spec.ts;
 * - sem baseURL e sem browser: o teste fala diretamente com o Supabase de testes (Auth + PostgREST);
 * - sem novas tentativas: uma falha nunca repete escritas.
 *
 * O teste continua desativado sem RLS_TESTE_REAL=1 e recusa qualquer destino
 * que não seja o projeto de testes (ver as proteções no próprio ficheiro).
 *
 * Execução prevista (só com autorização expressa):
 *   npx playwright test --config=playwright.rls.config.ts
 */
export default defineConfig({
  testDir: "e2e",
  testMatch: "rls-isolamento.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 60_000,
  globalTimeout: 300_000,
  reporter: "list",
  outputDir: "test-results/rls",
  use: {
    trace: "off",
    screenshot: "off",
    video: "off"
  },
  projects: [{ name: "rls-api" }]
});
