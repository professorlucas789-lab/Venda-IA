import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { apagarProduto, EMAIL, entrar, PASSWORD, registarProduto, RUN, semScrollHorizontal } from "./ajuda";

test.describe("ofertas", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!EMAIL || !PASSWORD, "Defina E2E_EMAIL e E2E_PASSWORD (utilizador de teste) para correr estes testes.");

  test("kit de 2: validação, economia, textos, Copiar, wa.me, edição, exportação e apagar em cascata", async ({ page, context }) => {
    const erros: string[] = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await entrar(page, EMAIL!, PASSWORD!);
    const urlProduto = await registarProduto(page, { nome: `Oferta E2E ${RUN}` });

    await expect(page.getByRole("heading", { name: "Ofertas (0)" })).toBeVisible();
    await page.getByRole("link", { name: "+ Nova oferta" }).click();
    await page.waitForURL(/\/ofertas\/nova$/);
    // Pré-preenchidos a partir do produto.
    await expect(page.locator("#precoOferta")).toHaveValue("15000");
    await expect(page.locator("#promessa")).toHaveValue("Casa arrumada em minutos");

    // Validação: campos obrigatórios e número angolano.
    await page.fill("#promessa", "");
    await page.fill("#whatsapp", "12345");
    await page.click('button[type="submit"]');
    await expect(page.getByText("Dê um nome curto à oferta")).toBeVisible();
    await expect(page.getByText("Escreva a headline.")).toBeVisible();
    await expect(page.getByText(/Número inválido\. Use um móvel angolano/)).toBeVisible();
    await expect(page).toHaveURL(/\/ofertas\/nova$/);

    // Margem <= 0 bloqueia a gravação.
    await page.fill("#nome", "Kit 2 · dor");
    await page.fill("#headline", "Arrume a casa sem stress");
    await page.fill("#promessa", "Casa arrumada em minutos");
    await page.fill("#whatsapp", "923 456 789");
    await page.fill("#precoOferta", "5000");
    await page.fill("#quantidade", "2");
    await expect(page.getByText(/Prejuízo em cada venda/)).toBeVisible();
    await page.click('button[type="submit"]');
    await expect(page.getByText(/Esta oferta dá prejuízo/)).toBeVisible();
    await expect(page).toHaveURL(/\/ofertas\/nova$/);

    // Kit 2 por 25.000: custo 2×5.000 + 2.000 = 12.000 → margem 13.000 → CPA 9.100 (70%).
    await page.fill("#precoOferta", "25.000");
    await expect(page.getByTestId("previa-margem")).toContainText(/13\s?000/);
    await expect(page.getByTestId("previa-cpa")).toContainText(/9\s?100/);
    await page.getByRole("button", { name: "+ Adicionar objeção" }).click();
    await page.fill("#objecoes\\.0\\.objecao", "É caro");
    await page.fill("#objecoes\\.0\\.resposta", "Sai a 12.500 Kz por unidade e paga só na entrega.");
    expect(await semScrollHorizontal(page)).toBe(true);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/ofertas\/(?!nova)[^/]+$/);
    const urlOferta = new URL(page.url()).pathname;

    await expect(page.getByRole("heading", { name: "Kit 2 · dor" })).toBeVisible();
    await expect(page.getByTestId("oferta-margem")).toContainText(/13\s?000/);
    await expect(page.getByTestId("oferta-cpa")).toContainText(/9\s?100/);
    expect(await page.getByTestId("headlines").locator("li").count()).toBeGreaterThanOrEqual(3);
    await expect(page.getByTestId("anuncio-curto")).toContainText("2 unidades");
    await expect(page.getByTestId("anuncio-longo")).toContainText("pagamento só na entrega");
    await expect(page.getByTestId("guiao-objecoes")).toContainText("É caro");
    const mensagem = (await page.getByTestId("mensagem-whatsapp").textContent()) ?? "";
    expect(mensagem).toContain(`Oferta E2E ${RUN}`);
    const href = await page.getByTestId("link-whatsapp").getAttribute("href");
    expect(href).toBe(`https://wa.me/244923456789?text=${encodeURIComponent(mensagem.trim())}`);
    await expect(page.getByTestId("aviso-meta")).toHaveCount(0);
    expect(await semScrollHorizontal(page)).toBe(true);

    // Copiar: o texto vai mesmo para a área de transferência.
    await page.getByTestId("anuncio-curto").locator("..").getByRole("button", { name: "Copiar" }).click();
    await expect(page.getByRole("button", { name: "Copiado ✓" })).toBeVisible();
    const copiado = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiado).toContain("2 unidades");

    // Editar.
    await page.getByRole("link", { name: "Editar oferta" }).click();
    await page.waitForURL(/\/editar$/);
    await expect(page.locator("#whatsapp")).toHaveValue("+244 923 456 789");
    await page.fill("#nome", "Kit 2 · dor (v2)");
    await page.click('button[type="submit"]');
    await expect(page.getByRole("heading", { name: "Kit 2 · dor (v2)" })).toBeVisible();

    // Segunda oferta: o WhatsApp vem pré-preenchido com o da oferta mais recente.
    await page.goto(`${urlProduto}/ofertas/nova`);
    await expect(page.locator("#whatsapp")).toHaveValue("+244 923 456 789");
    await page.goto(urlProduto);
    await expect(page.getByRole("heading", { name: "Ofertas (1)" })).toBeVisible();
    await expect(page.locator("main")).toContainText(/CPA máx\. 9\s?100/);

    // Exportação inclui a oferta; reimportar não cria duplicados.
    await page.goto("/produtos");
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportar JSON" }).click()]);
    const ficheiro = await download.path();
    const conteudo = JSON.parse(await readFile(ficheiro, "utf8"));
    expect(conteudo.versao).toBe(2);
    expect(conteudo.ofertas.some((o: { nome: string }) => o.nome === "Kit 2 · dor (v2)")).toBe(true);
    await page.setInputFiles("[data-testid=importar-ficheiro]", ficheiro);
    await expect(page.getByText(/Importação concluída/)).toContainText("0 novo(s)");

    // Apagar o produto avisa e apaga as ofertas.
    let aviso = "";
    page.once("dialog", (d) => {
      aviso = d.message();
      void d.accept();
    });
    await page.goto(urlProduto);
    await page.getByRole("button", { name: "Apagar", exact: true }).click();
    await page.waitForURL(/\/produtos$/);
    expect(aviso).toContain("1 oferta(s)");
    await page.goto(urlOferta);
    await expect(page.getByText("Produto não encontrado.")).toBeVisible();
    expect(erros).toEqual([]);
  });

  test("suplemento com termos de risco mostra o aviso Meta", async ({ page }) => {
    await entrar(page, EMAIL!, PASSWORD!);
    const urlProduto = await registarProduto(page, { nome: `Suplemento E2E ${RUN}`, tipo: "suplemento", promessa: "Mais energia" });
    await page.goto(`${urlProduto}/ofertas/nova`);
    await page.fill("#nome", "Desejo");
    await page.selectOption("#angulo", "desejo");
    await page.fill("#headline", "A cura natural para o cansaço");
    await page.fill("#promessa", "Funciona como um remédio, sem efeitos colaterais");
    await page.fill("#whatsapp", "+244 912 345 678");
    const aviso = page.getByTestId("aviso-meta");
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText("cura");
    await expect(aviso).toContainText("remédio");
    await expect(aviso).toContainText("sem efeitos colaterais");
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/ofertas\/(?!nova)[^/]+$/);
    await expect(page.getByTestId("aviso-meta")).toContainText("cura");
    await apagarProduto(page, urlProduto);
  });
});
