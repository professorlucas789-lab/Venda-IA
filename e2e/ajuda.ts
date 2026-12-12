import type { Browser, Page } from "@playwright/test";

export const EMAIL = process.env.E2E_EMAIL;
export const PASSWORD = process.env.E2E_PASSWORD;
export const EMAIL_B = process.env.E2E_EMAIL_B;
export const PASSWORD_B = process.env.E2E_PASSWORD_B ?? PASSWORD;
export const RUN = Date.now().toString(36);

export async function semScrollHorizontal(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
}

export async function entrar(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#palavra-passe", password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

export async function novaSessao(browser: Browser, email: string, password: string) {
  const contexto = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await contexto.newPage();
  await entrar(page, email, password);
  return { contexto, page };
}

export async function apagarProduto(page: Page, url: string) {
  page.once("dialog", (d) => d.accept());
  await page.goto(url);
  await page.getByRole("button", { name: "Apagar", exact: true }).click();
  await page.waitForURL(/\/produtos$/);
}

/** Regista um produto pelo formulário e devolve o URL da ficha. */
export async function registarProduto(
  page: Page,
  dados: { nome: string; tipo?: string; preco?: string; custo?: string; entrega?: string; promessa?: string }
) {
  await page.goto("/produtos/novo");
  await page.selectOption("#tipo", dados.tipo ?? "fisico");
  await page.fill("#nome", dados.nome);
  await page.fill("#nicho", "casa");
  await page.fill("#precoVenda", dados.preco ?? "15000");
  await page.fill("#custoProduto", dados.custo ?? "5000");
  await page.fill("#custoEntrega", dados.entrega ?? "2000");
  await page.fill("#promessaPrincipal", dados.promessa ?? "Casa arrumada em minutos");
  await page.fill("#publicoAlvo", "Mães ocupadas");
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/produtos\/(?!novo)[^/]+$/);
  return new URL(page.url()).pathname;
}
