// RS001 no navegador: CT01, CT02 e RN002 (Vendas sem formulário de movimentação).
import { expect, test, type Page } from "@playwright/test";
import {
  ESTOQUE,
  VENDAS,
  cadastrarProduto,
  codigoTeste,
  desativarProduto,
  historico,
  movimentar,
  paginaDe,
  saldoNoDetalhe,
  tela,
} from "./apoio";

test.describe.configure({ mode: "serial" });

const codigo = codigoTeste("EST");
const nome = `TESTE E2E estoque ${codigo.slice(10, 23)}`;
let produtoId: number;
let estoque: Page;

const hoje = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date());

test.beforeAll(async ({ browser }) => {
  estoque = await paginaDe(browser, ESTOQUE);
  produtoId = await cadastrarProduto(estoque, codigo, nome);
});

test.afterAll(async () => {
  if (produtoId) await desativarProduto(estoque, produtoId);
  await estoque.context().close();
});

test("CT01: Estoque registra uma entrada de 5 no detalhe do produto e o saldo aumenta", async () => {
  await expect(saldoNoDetalhe(estoque)).toHaveText("0");

  await movimentar(estoque, produtoId, "Entrada", 5);

  await expect(estoque.getByRole("status")).toHaveText("Movimentação registrada. Novo saldo: 5.");
  await expect(saldoNoDetalhe(estoque)).toHaveText("5");

  await estoque.goto("/estoque");
  const linha = tela(estoque).locator("tbody tr", { hasText: codigo });
  await expect(linha.locator("td").nth(3)).toHaveText("5");
});

test("CT02: saída manual de 1 com justificativa reduz o saldo e o histórico mostra usuário, justificativa, data e hora", async () => {
  await movimentar(estoque, produtoId, "Saída manual", 1, "Avaria");

  await expect(estoque.getByRole("status")).toHaveText("Movimentação registrada. Novo saldo: 4.");
  await expect(saldoNoDetalhe(estoque)).toHaveText("4");

  const ultima = historico(estoque).first().locator("td");
  await expect(ultima.nth(0)).toHaveText(new RegExp(`^${hoje.replace(/\//g, "\\/")},? \\d{2}:\\d{2}$`));
  await expect(ultima.nth(1)).toHaveText("Saída manual");
  await expect(ultima.nth(2)).toHaveText("1");
  await expect(ultima.nth(3)).toHaveText("Avaria");
  await expect(ultima.nth(4)).toHaveText("Usuário Estoque");
});

test("CT02 (A2): saída manual sem justificativa é recusada no navegador e no servidor", async () => {
  await estoque.goto(`/estoque/${produtoId}`);
  // O histórico chega depois do cabeçalho (página transmitida em partes): esperar antes de contar.
  await expect(historico(estoque).first()).toBeVisible();
  const linhasAntes = await historico(estoque).count();

  // No navegador: o campo fica obrigatório e o formulário não é enviado.
  await movimentar(estoque, produtoId, "Saída manual", 1);
  const justificativa = tela(estoque).getByLabel(/^Justificativa/);
  expect(await justificativa.evaluate((campo: HTMLInputElement) => campo.validity.valueMissing)).toBe(true);

  // No servidor: mesmo sem a checagem do navegador, o envio é recusado.
  await justificativa.evaluate((campo: HTMLInputElement) => campo.removeAttribute("required"));
  await estoque.getByRole("button", { name: "Registrar movimentação" }).click();
  await expect(estoque.getByRole("alert").filter({ hasText: "Informe a justificativa da saída." })).toBeVisible();

  await estoque.reload();
  await expect(saldoNoDetalhe(estoque)).toHaveText("4");
  await expect(historico(estoque)).toHaveCount(linhasAntes);
});

test("RN002: Vendas abre o detalhe do produto sem o formulário de movimentação", async ({ browser }) => {
  const vendas = await paginaDe(browser, VENDAS);
  await vendas.goto(`/estoque/${produtoId}`);

  await expect(vendas.getByRole("heading", { name: new RegExp(codigo) })).toBeVisible();
  await expect(saldoNoDetalhe(vendas)).toHaveText("4");
  await expect(vendas.getByRole("heading", { name: "Entrada e saída" })).toHaveCount(0);
  await expect(vendas.getByRole("button", { name: "Registrar movimentação" })).toHaveCount(0);
  await expect(tela(vendas).locator('input[name="produtoId"]')).toHaveCount(0);

  await vendas.goto("/estoque");
  await expect(tela(vendas).getByText("Seu perfil pode apenas consultar os saldos.")).toBeVisible();
  await vendas.context().close();
});
