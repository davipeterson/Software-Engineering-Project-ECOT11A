// Passos comuns dos testes de ponta a ponta, sempre pela interface, como um usuário faria.
import { expect, type Browser, type Locator, type Page } from "@playwright/test";

export const SENHA = process.env.E2E_SENHA ?? "senha123";
export const ESTOQUE = "estoque@erp.com";
export const VENDAS = "vendas@erp.com";

// Com cacheComponents, o Next mantém a página anterior no DOM com display:none (para o
// botão Voltar). Os localizadores por rótulo e por CSS ficam presos à página visível.
export function tela(page: Page): Locator {
  return page.locator("main").filter({ visible: true });
}

// Código dos produtos de teste: TESTE-E2E-<timestamp>-<tema> (no máximo 30 caracteres).
export function codigoTeste(tema: string): string {
  return `TESTE-E2E-${Date.now()}-${tema}`.toUpperCase();
}

export async function entrar(page: Page, email: string) {
  await page.goto("/login");
  await tela(page).getByLabel("E-mail").fill(email);
  await tela(page).getByLabel("Senha").fill(SENHA);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

export async function sair(page: Page) {
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/login/);
}

// Página já logada em um contexto próprio (cookies separados por usuário).
export async function paginaDe(browser: Browser, email: string): Promise<Page> {
  const contexto = await browser.newContext();
  const page = await contexto.newPage();
  await entrar(page, email);
  return page;
}

// ---------- Estoque ----------

export async function cadastrarProduto(page: Page, codigo: string, nome: string): Promise<number> {
  await page.goto("/estoque/novo");
  await tela(page).getByLabel("Código").fill(codigo);
  await tela(page).getByLabel("Nome", { exact: true }).fill(nome);
  await tela(page).getByLabel("Categoria").fill("Teste E2E");
  await tela(page).getByLabel("Estoque mínimo").fill("2");
  await tela(page).getByLabel("Preço (R$)").fill("10,00");
  await page.getByRole("button", { name: "Cadastrar produto" }).click();
  await expect(page).toHaveURL(/\/estoque\/\d+$/);
  return Number(new URL(page.url()).pathname.split("/").pop());
}

export function saldoNoDetalhe(page: Page): Locator {
  return tela(page).locator("dt", { hasText: /^Saldo$/ }).locator("xpath=following-sibling::dd[1]");
}

export async function movimentar(
  page: Page,
  produtoId: number,
  tipo: "Entrada" | "Saída manual",
  quantidade: number,
  justificativa?: string,
) {
  if (!new URL(page.url()).pathname.endsWith(`/estoque/${produtoId}`)) await page.goto(`/estoque/${produtoId}`);
  await tela(page).getByLabel("Tipo").selectOption({ label: tipo });
  await tela(page).getByLabel("Quantidade").fill(String(quantidade));
  if (justificativa !== undefined) await tela(page).getByLabel(/^Justificativa/).fill(justificativa);
  await page.getByRole("button", { name: "Registrar movimentação" }).click();
}

export function historico(page: Page): Locator {
  return tela(page).locator("section", { has: page.getByRole("heading", { name: "Histórico de movimentações" }) }).locator("tbody tr");
}

// Exclusão lógica pela tela de edição.
export async function desativarProduto(page: Page, produtoId: number) {
  await page.goto(`/estoque/${produtoId}/editar`);
  await tela(page).getByLabel(/Confirmo a exclusão/).check();
  await page.getByRole("button", { name: "Excluir produto" }).click();
  await expect(page).toHaveURL(/\/estoque$/);
}

// ---------- Vendas ----------

// Só começa se o usuário não tiver rascunho aberto: senão "Novo pedido" levaria a um pedido de outra pessoa.
export async function abrirNovoPedido(page: Page) {
  await page.goto("/vendas");
  const botao = page.getByRole("link", { name: /^(Novo pedido|Continuar pedido em rascunho)$/ });
  await expect(botao, "o usuário de Vendas já tinha um rascunho aberto").toHaveText("Novo pedido");
  await botao.click();
  await expect(page).toHaveURL(/\/vendas\/novo/);
}

export function linhaDoItem(page: Page, codigo: string): Locator {
  return tela(page).locator("tbody tr", { hasText: codigo });
}

// Busca o produto pelo código, escolhe no seletor e adiciona. Devolve o número do pedido.
export async function adicionarItem(page: Page, codigo: string, quantidade: number): Promise<number> {
  await tela(page).getByLabel("Buscar produto por código ou nome").fill(codigo);
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page).toHaveURL(new RegExp(`busca=${codigo}`));
  const seletor = tela(page).locator('select[name="produtoId"]');
  const valor = await seletor.locator("option", { hasText: codigo }).getAttribute("value");
  await seletor.selectOption(valor!);
  await tela(page).getByLabel("Quantidade").fill(String(quantidade));
  await page.getByRole("button", { name: "Adicionar item" }).click();
  await expect(page).toHaveURL(/\/vendas\/\d+/);
  await expect(linhaDoItem(page, codigo)).toBeVisible();
  return Number(new URL(page.url()).pathname.split("/").pop());
}

export function quantidadeDoItem(page: Page, codigo: string): Locator {
  return linhaDoItem(page, codigo).locator("td").nth(1);
}

export async function confirmarPedido(page: Page) {
  await page.getByRole("button", { name: "Confirmar pedido" }).click();
}
