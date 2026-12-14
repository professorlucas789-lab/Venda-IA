import { defineConfig, devices } from "@playwright/test";

/**
 * Testes de browser do VendaFlow.
 *
 * - Sem E2E_BASE_URL: arranca a app local (npm run build && npm run start) na porta 3200.
 * - Com E2E_BASE_URL: testa um endereço já publicado (ex.: a Vercel).
 * - Os testes com sessão só correm com E2E_EMAIL e E2E_PASSWORD (use um utilizador de TESTE, não o seu).
 * - PW_CHROMIUM_PATH: caminho opcional para um Chromium já instalado.
 * - O teste RLS real (e2e/rls-isolamento.spec.ts) fica de fora: só corre com playwright.rls.config.ts.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3200";
const chromium = process.env.PW_CHROMIUM_PATH;

export default defineConfig({
  testDir: "e2e",
  testIgnore: "rls-isolamento.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: "list",
  use: {
    baseURL,
    trace: "off",
    ...devices["iPhone SE"],
    browserName: "chromium",
    viewport: { width: 375, height: 812 },
    ...(chromium ? { launchOptions: { executablePath: chromium } } : {})
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run build && npm run start -- -p 3200",
        url: "http://localhost:3200/api/health",
        timeout: 300_000,
        reuseExistingServer: true
      }
});
