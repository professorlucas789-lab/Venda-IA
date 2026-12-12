import { expect, test } from "@playwright/test";
import { EMAIL, entrar, PASSWORD, semScrollHorizontal } from "./ajuda";

test.describe("API da IA sem sessão", () => {
  test("responde 401 em JSON e não chama a IA", async ({ request }) => {
    const teste = await request.post("/api/ia/teste-ligacao", { maxRedirects: 0 });
    expect(teste.status()).toBe(401);
    expect(await teste.json()).toMatchObject({ ok: false, erro: { codigo: "sem_sessao" } });

    const estado = await request.get("/api/ia/estado", { maxRedirects: 0 });
    expect(estado.status()).toBe(401);
  });
});

test.describe("página do assistente de IA", () => {
  test.skip(!EMAIL || !PASSWORD, "Defina E2E_EMAIL e E2E_PASSWORD (utilizador de teste) para correr estes testes.");

  test("mostra os 3 passos e os limites a 375 px; sem chave, guia e botão desativado", async ({ page }) => {
    const erros: string[] = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await entrar(page, EMAIL!, PASSWORD!);

    await page.getByRole("link", { name: "IA", exact: true }).click();
    await page.waitForURL(/\/assistente$/);
    await expect(page.getByRole("heading", { name: "Preparar a IA" })).toBeVisible();

    const passos = page.getByTestId("assistente-passos");
    await expect(passos.getByText("1. Chave da IA configurada")).toBeVisible();
    await expect(passos.getByText("2. Ligação testada")).toBeVisible();
    await expect(passos.getByText("3. Limites de gasto ativos")).toBeVisible();
    await expect(passos.getByText(/de \$5,00/)).toBeVisible();
    await expect(passos.getByText(/de \$30,00/)).toBeVisible();
    await expect(passos.getByText(/no máximo \$0,50/)).toBeVisible();

    const botao = page.getByRole("button", { name: "Testar ligação" });
    if (await page.getByTestId("guia-chave").isVisible()) {
      // Sem chave no servidor: o guia aparece e o botão não deixa gastar nada.
      await expect(page.getByTestId("guia-chave")).toContainText("console.anthropic.com");
      await expect(page.getByTestId("guia-chave")).toContainText("ANTHROPIC_API_KEY");
      await expect(botao).toBeDisabled();
    } else {
      await expect(botao).toBeEnabled();
    }

    expect(await semScrollHorizontal(page)).toBe(true);
    expect(erros).toEqual([]);
  });
});
