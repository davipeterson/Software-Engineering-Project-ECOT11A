// CT09 e CT23: sessão expira após 30 minutos sem atividade, e o rascunho sobrevive.
// Leva 31 minutos: fica fora do `npm run e2e` e roda com `npm run e2e:sessao`.
import { expect, test } from "@playwright/test";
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
  movimentar,
  paginaDe,
  quantidadeDoItem,
  tela,
} from "./apoio";

const ESPERA_MS = 31 * 60_000;

test("CT09 e CT23: após 31 min sem requisições, recarregar leva ao login e o rascunho continua com o item @sessao-30min", async ({
  browser,
}) => {
  test.setTimeout(40 * 60_000);

  const codigo = codigoTeste("SES");
  const estoque = await paginaDe(browser, ESTOQUE);
  const produtoId = await cadastrarProduto(estoque, codigo, `TESTE E2E sessao ${codigo.slice(10)}`);
  await movimentar(estoque, produtoId, "Entrada", 5);
  await expect(estoque.getByRole("status")).toHaveText("Movimentação registrada. Novo saldo: 5.");

  try {
    const vendas = await paginaDe(browser, VENDAS);
    await abrirNovoPedido(vendas);
    const pedidoId = await adicionarItem(vendas, codigo, 1);
    await vendas.waitForLoadState("networkidle");

    // Nenhuma requisição durante a espera, nem em segundo plano.
    const requisicoes: string[] = [];
    vendas.on("request", (r) => requisicoes.push(r.url()));
    await vendas.waitForTimeout(ESPERA_MS);
    expect(requisicoes, "houve requisição durante a espera").toEqual([]);

    // CT09: a sessão expirou e recarregar leva ao login.
    await vendas.reload();
    await expect(vendas).toHaveURL(/\/login$/);

    // CT23: depois de entrar de novo, o item do rascunho continua lá.
    await entrar(vendas, VENDAS);
    await vendas.goto("/vendas");
    await vendas.getByRole("link", { name: "Continuar pedido em rascunho" }).click();
    await expect(vendas).toHaveURL(new RegExp(`/vendas/${pedidoId}$`));
    await expect(tela(vendas).getByText("Situação: Rascunho.")).toBeVisible();
    await expect(quantidadeDoItem(vendas, codigo)).toHaveText("1");

    // Encerrar o rascunho, para não deixar um pedido aberto no usuário de Vendas.
    await confirmarPedido(vendas);
    await expect(vendas.getByRole("status")).toHaveText("Pedido confirmado. O estoque foi atualizado automaticamente.");
    await vendas.context().close();
  } finally {
    // O estoque ficou parado 31 min: entrar de novo antes de excluir.
    await entrar(estoque, ESTOQUE);
    await desativarProduto(estoque, produtoId);
    await estoque.context().close();
  }
});
