// RS002 no navegador: CT12, CT16, CT17 e CT14.
// Cada teste termina com o pedido confirmado: a interface não tem cancelamento, e um rascunho
// aberto faria o próximo "Novo pedido" do usuário de Vendas cair nele.
import { expect, test, type Page } from "@playwright/test";
import {
  ESTOQUE,
  VENDAS,
  abrirNovoPedido,
  adicionarItem,
  cadastrarProduto,
  codigoTeste,
  confirmarPedido,
  desativarProduto,
  entrar,
  historico,
  linhaDoItem,
  movimentar,
  paginaDe,
  quantidadeDoItem,
  sair,
  saldoNoDetalhe,
  tela,
} from "./apoio";

test.describe.configure({ mode: "serial" });

const codigo1 = codigoTeste("V1");
const codigo2 = codigoTeste("V2");
const produtos: Record<string, number> = {};
let estoque: Page;
let vendas: Page;

async function saldo(codigo: string) {
  await estoque.goto(`/estoque/${produtos[codigo]}`);
  return Number(await saldoNoDetalhe(estoque).textContent());
}

test.beforeAll(async ({ browser }) => {
  estoque = await paginaDe(browser, ESTOQUE);
  for (const codigo of [codigo1, codigo2]) {
    produtos[codigo] = await cadastrarProduto(estoque, codigo, `TESTE E2E vendas ${codigo.slice(10)}`);
    await movimentar(estoque, produtos[codigo], "Entrada", 20);
    await expect(estoque.getByRole("status")).toHaveText("Movimentação registrada. Novo saldo: 20.");
  }
  vendas = await paginaDe(browser, VENDAS);
});

test.afterAll(async () => {
  for (const id of Object.values(produtos)) await desativarProduto(estoque, id);
  await estoque.context().close();
  await vendas.context().close();
});

test("CT12: Vendas cria o pedido, confirma e o estoque baixa sozinho", async () => {
  const saldoAntes = await saldo(codigo1);

  await abrirNovoPedido(vendas);
  const pedidoId = await adicionarItem(vendas, codigo1, 2);
  await confirmarPedido(vendas);
  await expect(vendas.getByRole("status")).toHaveText("Pedido confirmado. O estoque foi atualizado automaticamente.");

  await vendas.goto("/vendas");
  const linha = tela(vendas).locator("tbody tr", { hasText: `Nº ${pedidoId}` });
  await expect(linha.locator("td").last()).toHaveText("Confirmado");

  expect(await saldo(codigo1)).toBe(saldoAntes - 2);
  const ultima = historico(estoque).first().locator("td");
  await expect(ultima.nth(1)).toHaveText("Saída por venda");
  await expect(ultima.nth(2)).toHaveText("2");
  await expect(ultima.nth(3)).toHaveText(`Pedido nº ${pedidoId}`);
  await expect(ultima.nth(4)).toHaveText("Usuário Vendas");
});

test("CT16 e CT17: quantidade acima do saldo não confirma, o erro aparece na linha do item e some ao alterar o pedido", async () => {
  const saldo1 = await saldo(codigo1);

  await abrirNovoPedido(vendas);
  const pedidoId = await adicionarItem(vendas, codigo1, 9999);
  await confirmarPedido(vendas);

  // CT16: não confirma e continua rascunho.
  await expect(
    vendas.getByRole("alert").filter({ hasText: "O pedido não foi confirmado. Corrija os itens indicados" }),
  ).toBeVisible();
  await expect(tela(vendas).getByText("Situação: Rascunho.")).toBeVisible();

  // CT17: a mensagem fica dentro da linha do item com problema.
  const linha1 = linhaDoItem(vendas, codigo1);
  await expect(linha1.getByRole("alert")).toHaveText(`Saldo insuficiente: disponível ${saldo1}, no pedido 9999.`);
  await expect(linha1).toHaveAttribute("aria-invalid", "true");
  await expect(linha1).toContainText(`Saldo atual: ${saldo1}`);

  // CT16: o saldo não mudou.
  expect(await saldo(codigo1)).toBe(saldo1);

  // CT17: ao alterar o pedido (outro item), o erro some da linha.
  await vendas.goto(`/vendas/${pedidoId}`);
  await adicionarItem(vendas, codigo2, 1);
  await expect(linha1.getByRole("alert")).toHaveCount(0);
  await expect(linha1).not.toHaveAttribute("aria-invalid", "true");

  // Encerrar o rascunho: tirar o item impossível e confirmar o resto.
  await vendas.getByRole("button", { name: /^Remover / }).first().click();
  await expect(linhaDoItem(vendas, codigo1)).toHaveCount(0);
  await confirmarPedido(vendas);
  await expect(vendas.getByRole("status")).toHaveText("Pedido confirmado. O estoque foi atualizado automaticamente.");
  expect(await saldo(codigo1)).toBe(saldo1);
});

test("CT14: o rascunho volta no próximo login, com os itens", async () => {
  await abrirNovoPedido(vendas);
  const pedidoId = await adicionarItem(vendas, codigo1, 1);
  await adicionarItem(vendas, codigo2, 2);

  await sair(vendas);
  await entrar(vendas, VENDAS);
  await vendas.goto("/vendas");
  await vendas.getByRole("link", { name: "Continuar pedido em rascunho" }).click();

  await expect(vendas).toHaveURL(new RegExp(`/vendas/${pedidoId}$`));
  await expect(tela(vendas).getByText("Situação: Rascunho.")).toBeVisible();
  await expect(quantidadeDoItem(vendas, codigo1)).toHaveText("1");
  await expect(quantidadeDoItem(vendas, codigo2)).toHaveText("2");

  // Encerrar o rascunho.
  await confirmarPedido(vendas);
  await expect(vendas.getByRole("status")).toHaveText("Pedido confirmado. O estoque foi atualizado automaticamente.");
});
