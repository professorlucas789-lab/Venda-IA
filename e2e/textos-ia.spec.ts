import { expect, test, type Page } from "@playwright/test";
import { apagarProduto, EMAIL, entrar, PASSWORD, registarProduto, RUN, semScrollHorizontal } from "./ajuda";

// Textos com IA na ficha da oferta (plano 1B4, corre na 1B6). Só com a IA SIMULADA
// (IA_MODO=simulado no ambiente testado e E2E_IA_SIMULADA=1 aqui): nunca gasta dinheiro.
// A IA simulada repete a promessa da oferta no anúncio curto; uma promessa com "cura"
// faz as regras do Revisor reprovar (estado "Precisa de correção").

const SIMULADA = process.env.E2E_IA_SIMULADA === "1";

async function criarOferta(page: Page, urlProduto: string, promessa: string) {
  await page.goto(urlProduto);
  await page.getByRole("link", { name: "+ Nova oferta" }).click();
  await page.waitForURL(/\/ofertas\/nova$/);
  await page.fill("#nome", "Oferta IA");
  await page.fill("#headline", "Arrume a casa sem stress");
  await page.fill("#promessa", promessa);
  await page.fill("#whatsapp", "923 456 789");
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/ofertas\/(?!nova)[^/]+$/);
}

test.describe("textos com IA (simulada)", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!EMAIL || !PASSWORD || !SIMULADA, "Defina E2E_EMAIL, E2E_PASSWORD e E2E_IA_SIMULADA=1 (ambiente com IA_MODO=simulado).");
  test.setTimeout(120_000);

  test("T13 + T5: resumo, gerar, rejeitar sem motivo recusado, final sem botões", async ({ page }) => {
    const erros: string[] = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await entrar(page, EMAIL!, PASSWORD!);
    const urlProduto = await registarProduto(page, { nome: `IA E2E ${RUN}` });
    await criarOferta(page, urlProduto, "Casa arrumada em minutos");

    // T10: os textos por modelos (5A) continuam lá.
    await expect(page.getByTestId("anuncio-curto")).toBeVisible();

    // T13: um botão com o custo estimado e o máximo autorizado.
    await expect(page.getByTestId("ia-simulada")).toBeVisible();
    await expect(page.getByTestId("ia-gerar")).toHaveText(/^Gerar textos \(≈ \$\d/);
    await expect(page.getByTestId("ia-maximo")).toContainText("Máximo autorizado");
    expect(await semScrollHorizontal(page)).toBe(true);

    await page.getByTestId("ia-gerar").click();
    await expect(page.getByTestId("ia-aprovar")).toBeVisible({ timeout: 90_000 });
    await expect(page.getByTestId("ia-anuncio-curto")).toContainText("Casa arrumada em minutos");
    expect(await semScrollHorizontal(page)).toBe(true);

    // T5: rejeitar sem motivo é recusado.
    await page.getByTestId("ia-rejeitar").click();
    const confirmar = page.getByTestId("ia-form-rejeitar").getByRole("button", { name: "Rejeitar versão" });
    await expect(confirmar).toBeDisabled();
    await page.getByTestId("ia-form-rejeitar").locator("textarea").fill("O tom não combina com a marca");
    await confirmar.click();
    await expect(page.getByTestId("ia-estado")).toHaveText("Rejeitado");
    await expect(page.getByTestId("ia-acoes").getByRole("button")).toHaveCount(0);
    await expect(page.getByTestId("ia-gerar")).toHaveText(/^Gerar textos novos/);

    await apagarProduto(page, urlProduto);
    expect(erros).toEqual([]);
  });

  test("Revisor reprova: sem Aprovar, com Gerar correção e os motivos", async ({ page }) => {
    await entrar(page, EMAIL!, PASSWORD!);
    const urlProduto = await registarProduto(page, { nome: `IA E2E reprova ${RUN}` });
    await criarOferta(page, urlProduto, "Cura a dor nas costas em minutos");

    await page.getByTestId("ia-gerar").click();
    await expect(page.getByTestId("ia-estado")).toHaveText("Precisa de correção", { timeout: 90_000 });
    await expect(page.getByTestId("ia-aprovar")).toHaveCount(0);
    await expect(page.getByTestId("ia-gerar-correcao")).toBeVisible();
    await expect(page.getByTestId("ia-parecer")).toContainText("O Revisor encontrou problemas");
    expect(await semScrollHorizontal(page)).toBe(true);

    await apagarProduto(page, urlProduto);
  });
});
