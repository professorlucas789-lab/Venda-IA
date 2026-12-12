import { expect, test, type Browser, type Page } from "@playwright/test";

const EMAIL = process.env.E2E_EMAIL;
const PASSWORD = process.env.E2E_PASSWORD;
const EMAIL_B = process.env.E2E_EMAIL_B;
const PASSWORD_B = process.env.E2E_PASSWORD_B ?? PASSWORD;
const RUN = Date.now().toString(36);

async function semScrollHorizontal(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
}

async function entrar(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#palavra-passe", password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function novaSessao(browser: Browser, email: string, password: string) {
  const contexto = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await contexto.newPage();
  await entrar(page, email, password);
  return { contexto, page };
}

async function apagarProduto(page: Page, url: string) {
  page.once("dialog", (d) => d.accept());
  await page.goto(url);
  await page.getByRole("button", { name: "Apagar" }).click();
  await page.waitForURL(/\/produtos$/);
}

function produtoLocal(id: string, nome: string) {
  return {
    id, nome, tipo: "fisico", nicho: "casa", precoVenda: 15000, custoProduto: 5000, custoEntrega: 2000,
    taxaEntregaEfetiva: 70, promessaPrincipal: "P", publicoAlvo: "Q", estado: "ideia",
    avaliacao: { procura: 3, dor: 3, criativo: 3, concorrencia: 3, riscoPoliticas: 3, riscoLogistico: 3 },
    criadoEm: "2026-12-01T10:00:00.000Z", atualizadoEm: "2026-12-01T10:00:00.000Z"
  };
}

test.describe("sem sessão", () => {
  test("qualquer página leva ao login", async ({ page }) => {
    await page.goto("/produtos");
    await expect(page).toHaveURL(/\/login\?seguinte=%2Fprodutos/);
    await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sair" })).toHaveCount(0);
    expect(await semScrollHorizontal(page)).toBe(true);
  });

  test("valida campos vazios e palavra-passe errada", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByText("Preencha o email e a palavra-passe.")).toBeVisible();
    await page.fill("#email", "ninguem@vendaflow.invalid");
    await page.fill("#palavra-passe", "errada-123");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("incorretos");
    await expect(page.locator("#email")).toHaveValue("ninguem@vendaflow.invalid");
  });

  test("health responde", async ({ page }) => {
    // Pelo browser (e não pelo request do Playwright), para respeitar o proxy de rede quando existe.
    const resposta = await page.goto("/api/health");
    expect(resposta?.status()).toBe(200);
  });
});

test.describe("com sessão", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!EMAIL || !PASSWORD, "Defina E2E_EMAIL e E2E_PASSWORD (utilizador de teste) para correr estes testes.");

  test("registar, editar, mudar estado, ver noutro navegador e apagar", async ({ page, browser }) => {
    const erros: string[] = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await entrar(page, EMAIL!, PASSWORD!);

    await page.goto("/produtos/novo");
    await page.selectOption("#tipo", "fisico");
    await page.fill("#nome", `E2E ${RUN}`);
    await page.fill("#nicho", "beleza");
    await page.fill("#precoVenda", "15.000");
    await page.fill("#custoProduto", "5.000");
    await page.fill("#custoEntrega", "2 000");
    await page.fill("#promessaPrincipal", "Promessa");
    await page.fill("#publicoAlvo", "Público");
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/produtos\/(?!novo)[^/]+$/);
    const url = page.url();
    await expect(page.getByText("Margem por venda", { exact: true })).toBeVisible();
    await expect(page.locator("main")).toContainText(/8\s?000/);
    await expect(page.locator("main")).toContainText(/5\s?600/);
    expect(await semScrollHorizontal(page)).toBe(true);

    await page.goto(`${url}/editar`);
    await page.fill("#nome", `E2E ${RUN} editado`);
    await page.click('button[type="submit"]');
    await expect(page.getByRole("heading", { name: `E2E ${RUN} editado` })).toBeVisible();
    await page.selectOption("#estado", "em_teste");
    await expect(page.locator("#estado")).toBeEnabled();

    const outro = await novaSessao(browser, EMAIL!, PASSWORD!);
    await outro.page.goto(url);
    await expect(outro.page.getByRole("heading", { name: `E2E ${RUN} editado` })).toBeVisible();
    await expect(outro.page.locator("#estado")).toHaveValue("em_teste");

    await apagarProduto(page, url);
    await outro.page.goto(url);
    await expect(outro.page.getByText("Produto não encontrado.")).toBeVisible();
    await outro.contexto.close();
    expect(erros).toEqual([]);
  });

  test("sem rede: mensagem clara e o formulário mantém os dados", async ({ page }) => {
    await entrar(page, EMAIL!, PASSWORD!);
    await page.goto("/produtos/novo");
    await page.fill("#nome", `Sem rede ${RUN}`);
    await page.fill("#nicho", "casa");
    await page.fill("#precoVenda", "10000");
    await page.fill("#custoProduto", "2000");
    await page.fill("#custoEntrega", "1000");
    await page.fill("#promessaPrincipal", "x");
    await page.fill("#publicoAlvo", "y");
    await page.route("**/rest/v1/**", (rota) => rota.abort("internetdisconnected"));
    await page.click('button[type="submit"]');
    await expect(page.getByText(/Sem ligação ao servidor/)).toBeVisible();
    await expect(page.locator("#nome")).toHaveValue(`Sem rede ${RUN}`);
    await expect(page).toHaveURL(/\/produtos\/novo$/);
  });

  test("migração do navegador sem duplicados, exportação e importação", async ({ page }) => {
    await page.goto("/login");
    await page.evaluate(
      (produtos) => localStorage.setItem("vendaflow:produtos:v1", JSON.stringify({ versao: 1, exportadoEm: "2026-12-01T10:00:00.000Z", produtos })),
      [produtoLocal(`e2e-${RUN}-1`, `Local ${RUN} 1`), produtoLocal(`e2e-${RUN}-2`, `Local ${RUN} 2`)]
    );
    await entrar(page, EMAIL!, PASSWORD!);

    await page.getByRole("button", { name: "Enviar para a nuvem" }).click();
    await expect(page.getByText("Produtos enviados para a nuvem.")).toBeVisible();
    await expect(page.locator("main")).toContainText("2 novo(s)");
    await page.reload();
    await page.getByRole("button", { name: "Enviar para a nuvem" }).click();
    await expect(page.locator("main")).toContainText("0 novo(s)");
    await expect(page.locator("main")).toContainText("2 já estavam na nuvem");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Apagar cópia deste navegador" }).click();
    expect(await page.evaluate(() => localStorage.getItem("vendaflow:produtos:v1"))).toBeNull();

    await page.goto("/produtos");
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportar JSON" }).click()]);
    const ficheiro = await download.path();
    await page.setInputFiles("[data-testid=importar-ficheiro]", ficheiro);
    await expect(page.getByText(/Importação concluída/)).toContainText("0 novo(s)");

    for (const sufixo of ["1", "2"]) await apagarProduto(page, `/produtos/e2e-${RUN}-${sufixo}`);
  });

  test("segundo utilizador não vê os produtos do primeiro", async ({ page, browser }) => {
    test.skip(!EMAIL_B, "Defina E2E_EMAIL_B para testar o isolamento entre utilizadores.");
    await entrar(page, EMAIL!, PASSWORD!);
    await page.goto("/produtos/novo");
    await page.fill("#nome", `Isolamento ${RUN}`);
    await page.fill("#nicho", "casa");
    await page.fill("#precoVenda", "10000");
    await page.fill("#custoProduto", "2000");
    await page.fill("#custoEntrega", "1000");
    await page.fill("#promessaPrincipal", "x");
    await page.fill("#publicoAlvo", "y");
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/produtos\/(?!novo)[^/]+$/);
    const url = page.url();

    const b = await novaSessao(browser, EMAIL_B!, PASSWORD_B!);
    await b.page.goto(url);
    await expect(b.page.getByText("Produto não encontrado.")).toBeVisible();
    await b.page.goto("/produtos");
    await expect(b.page.getByText(`Isolamento ${RUN}`)).toHaveCount(0);
    await b.contexto.close();

    await apagarProduto(page, url);
  });

  test("sair termina a sessão", async ({ page }) => {
    await entrar(page, EMAIL!, PASSWORD!);
    await page.getByRole("button", { name: "Sair" }).click();
    await page.waitForURL(/\/login/);
    await page.goto("/produtos");
    await expect(page).toHaveURL(/\/login/);
  });
});
