import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Sessao } from "@/server/auth/jwt";

const tx = {
  $queryRaw: vi.fn(),
  $executeRaw: vi.fn(),
  itemPedido: { findMany: vi.fn() },
  pedidoVenda: { update: vi.fn() },
  movimentacaoEstoque: { createMany: vi.fn() },
  logAuditoria: { createMany: vi.fn() },
};
const transaction = vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx));
vi.mock("@/server/db", () => ({ prisma: { $transaction: transaction } }));

const { confirmarPedido, verificarSaldos } = await import("@/server/services/PedidoService");

const vendedor: Sessao = { id: 2, nome: "Vendas", perfil: "VENDAS" };
const rascunho = { id: 10, usuarioId: 2, status: "RASCUNHO" };
const itens = [
  { id: 1, produtoId: 3, quantidade: 2, precoUnitario: "10.00" },
  { id: 2, produtoId: 7, quantidade: 5, precoUnitario: "4.50" },
];

function prepararBanco(produtos: { id: number; quantidadeAtual: number; ativo: boolean }[], pedido = rascunho) {
  tx.$queryRaw.mockResolvedValueOnce([pedido]).mockResolvedValueOnce(produtos);
  tx.itemPedido.findMany.mockResolvedValue(itens);
}

describe("RN001: verificarSaldos", () => {
  it("aprova quando todos os itens têm saldo, inclusive saldo exato", () => {
    expect(
      verificarSaldos(itens, [
        { id: 3, quantidadeAtual: 2, ativo: true },
        { id: 7, quantidadeAtual: 50, ativo: true },
      ]),
    ).toEqual({});
  });

  it("aponta o erro em cada item sem saldo suficiente", () => {
    const erros = verificarSaldos(itens, [
      { id: 3, quantidadeAtual: 1, ativo: true },
      { id: 7, quantidadeAtual: 0, ativo: true },
    ]);
    expect(erros).toEqual({
      1: "Saldo insuficiente: disponível 1, no pedido 2.",
      2: "Produto indisponível (sem saldo).",
    });
  });

  it("trata produto inativo ou ausente como indisponível", () => {
    expect(verificarSaldos(itens, [{ id: 3, quantidadeAtual: 9, ativo: false }])).toEqual({
      1: "Produto indisponível.",
      2: "Produto indisponível.",
    });
  });
});

describe("confirmarPedido", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    transaction.mockImplementation(async (fn) => fn(tx));
  });

  it("baixa o estoque, grava movimentações e logs e confirma o pedido", async () => {
    prepararBanco([
      { id: 3, quantidadeAtual: 10, ativo: true },
      { id: 7, quantidadeAtual: 5, ativo: true },
    ]);

    expect(await confirmarPedido(vendedor, "10")).toEqual({ ok: true });

    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    const valores = tx.$executeRaw.mock.calls[0].slice(1).flatMap((v: { values?: unknown[] }) => v.values ?? []);
    expect(valores).toEqual([3, 8, 7, 0]);

    expect(tx.movimentacaoEstoque.createMany).toHaveBeenCalledWith({
      data: [
        { tipo: "SAIDA_VENDA", quantidade: 2, justificativa: "Pedido nº 10", produtoId: 3, usuarioId: 2 },
        { tipo: "SAIDA_VENDA", quantidade: 5, justificativa: "Pedido nº 10", produtoId: 7, usuarioId: 2 },
      ],
    });
    expect(tx.pedidoVenda.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: { status: "CONFIRMADO", valorTotal: "42.50" },
    });
    const logs = tx.logAuditoria.createMany.mock.calls[0][0].data;
    expect(logs.map((l: { entidade: string; acao: string }) => `${l.entidade}:${l.acao}`)).toEqual([
      "Produto:SAIDA_VENDA",
      "Produto:SAIDA_VENDA",
      "PedidoVenda:CONFIRMAR",
    ]);
  });

  it("bloqueia as linhas do pedido e dos produtos com FOR UPDATE", async () => {
    prepararBanco([
      { id: 3, quantidadeAtual: 10, ativo: true },
      { id: 7, quantidadeAtual: 5, ativo: true },
    ]);
    await confirmarPedido(vendedor, 10);
    const sqls = tx.$queryRaw.mock.calls.map((c) => (c[0] as string[]).join("?"));
    expect(sqls[0]).toMatch(/FROM "PedidoVenda"[\s\S]*FOR UPDATE/);
    expect(sqls[1]).toMatch(/FROM "Produto"[\s\S]*ORDER BY "id" FOR UPDATE/);
  });

  it("não confirma se um item não tem saldo: nada é gravado e o erro vem no item", async () => {
    prepararBanco([
      { id: 3, quantidadeAtual: 10, ativo: true },
      { id: 7, quantidadeAtual: 4, ativo: true },
    ]);

    const r = await confirmarPedido(vendedor, 10);

    expect(r).toMatchObject({ ok: false, errosItens: { 2: "Saldo insuficiente: disponível 4, no pedido 5." } });
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(tx.movimentacaoEstoque.createMany).not.toHaveBeenCalled();
    expect(tx.pedidoVenda.update).not.toHaveBeenCalled();
  });

  it("propaga falha do banco para a transação desfazer tudo", async () => {
    prepararBanco([
      { id: 3, quantidadeAtual: 10, ativo: true },
      { id: 7, quantidadeAtual: 5, ativo: true },
    ]);
    tx.movimentacaoEstoque.createMany.mockRejectedValue(new Error("conexão perdida"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const r = await confirmarPedido(vendedor, 10);

    expect(r).toEqual({ ok: false, erro: "Não foi possível confirmar o pedido. Ele continua como rascunho." });
    await expect(transaction.mock.results[0].value).rejects.toThrow("conexão perdida");
    expect(tx.pedidoVenda.update).not.toHaveBeenCalled();
  });

  it("recusa pedido já confirmado e pedido de outro vendedor", async () => {
    prepararBanco([], { ...rascunho, status: "CONFIRMADO" });
    expect(await confirmarPedido(vendedor, 10)).toMatchObject({ ok: false, erro: "Este pedido não pode mais ser alterado." });

    prepararBanco([], { ...rascunho, usuarioId: 99 });
    expect(await confirmarPedido(vendedor, 10)).toMatchObject({ ok: false, erro: "Pedido não encontrado." });
  });

  it("recusa pedido sem itens", async () => {
    tx.$queryRaw.mockResolvedValueOnce([rascunho]);
    tx.itemPedido.findMany.mockResolvedValue([]);
    expect(await confirmarPedido(vendedor, 10)).toMatchObject({ ok: false, erro: "Adicione ao menos um item antes de confirmar." });
  });

  it("ESTOQUE não confirma pedido", async () => {
    const r = await confirmarPedido({ id: 1, nome: "E", perfil: "ESTOQUE" }, 10);
    expect(r.ok).toBe(false);
    expect(transaction).not.toHaveBeenCalled();
  });
});
