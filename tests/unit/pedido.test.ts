import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Sessao } from "@/server/auth/jwt";

const tx = {
  produto: { findUnique: vi.fn() },
  pedidoVenda: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  itemPedido: { findUnique: vi.fn(), upsert: vi.fn(), findMany: vi.fn() },
};
const transaction = vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx));
vi.mock("@/server/db", () => ({ prisma: { $transaction: transaction } }));

const { adicionarItem, calcularTotal, pedidoEditavel, podeVender, validarProdutoParaPedido, verificarAcesso } =
  await import("@/server/services/PedidoService");

const vendedor: Sessao = { id: 2, nome: "Vendas", perfil: "VENDAS" };
const produto = { id: 5, nome: "Mouse USB", ativo: true, quantidadeAtual: 6, preco: "39.90" };

describe("RN003: produto indisponível", () => {
  it("rejeita produto com saldo zero", () => {
    expect(() => validarProdutoParaPedido({ ...produto, quantidadeAtual: 0 })).toThrow("indisponível");
  });

  it("rejeita produto inativo ou inexistente", () => {
    expect(() => validarProdutoParaPedido({ ...produto, ativo: false })).toThrow("Produto não encontrado.");
    expect(() => validarProdutoParaPedido(null)).toThrow("Produto não encontrado.");
  });

  it("aceita produto com saldo", () => {
    expect(() => validarProdutoParaPedido(produto)).not.toThrow();
  });
});

describe("regras do pedido", () => {
  it("só VENDAS e DIRETORIA registram pedidos", () => {
    expect(podeVender("VENDAS")).toBe(true);
    expect(podeVender("DIRETORIA")).toBe(true);
    expect(podeVender("ESTOQUE")).toBe(false);
  });

  it("só rascunho pode ser alterado", () => {
    expect(pedidoEditavel("RASCUNHO")).toBe(true);
    expect(pedidoEditavel("CONFIRMADO")).toBe(false);
    expect(pedidoEditavel("CANCELADO")).toBe(false);
  });

  it("calcula o total em centavos, sem erro de arredondamento", () => {
    expect(calcularTotal([{ quantidade: 3, precoUnitario: "0.10" }, { quantidade: 1, precoUnitario: "0.20" }])).toBe("0.50");
    expect(calcularTotal([])).toBe("0.00");
  });

  it("vendedor não acessa pedido de outro vendedor; diretoria acessa", () => {
    const pedido = { id: 1, usuarioId: 99, status: "RASCUNHO" as const };
    expect(() => verificarAcesso(vendedor, pedido)).toThrow("Pedido não encontrado.");
    expect(verificarAcesso({ id: 1, nome: "D", perfil: "DIRETORIA" }, pedido)).toBe(pedido);
  });
});

describe("adicionarItem (rascunho automático)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tx.itemPedido.findMany.mockResolvedValue([]);
  });

  it("rejeita quantidade zero, vazia ou negativa", async () => {
    for (const quantidade of ["", "0", "-1"]) {
      const r = await adicionarItem(vendedor, { produtoId: 5, quantidade });
      expect(r.ok).toBe(false);
    }
    expect(transaction).not.toHaveBeenCalled();
  });

  it("ESTOQUE não registra pedido", async () => {
    const r = await adicionarItem({ id: 1, nome: "E", perfil: "ESTOQUE" }, { produtoId: 5, quantidade: 1 });
    expect(r.ok).toBe(false);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("cria o rascunho no primeiro item", async () => {
    tx.produto.findUnique.mockResolvedValue(produto);
    tx.pedidoVenda.create.mockResolvedValue({ id: 10, usuarioId: 2, status: "RASCUNHO" });
    tx.itemPedido.findUnique.mockResolvedValue(null);
    tx.itemPedido.findMany.mockResolvedValue([{ quantidade: 2, precoUnitario: "39.90" }]);

    const r = await adicionarItem(vendedor, { produtoId: 5, quantidade: "2" });

    expect(r).toEqual({ ok: true, pedidoId: 10 });
    expect(tx.pedidoVenda.create).toHaveBeenCalledWith({ data: { usuarioId: 2, status: "RASCUNHO" } });
    expect(tx.pedidoVenda.update).toHaveBeenCalledWith({ where: { id: 10 }, data: { valorTotal: "79.80" } });
  });

  it("soma a quantidade quando o produto já está no pedido", async () => {
    tx.produto.findUnique.mockResolvedValue(produto);
    tx.pedidoVenda.findUnique.mockResolvedValue({ id: 10, usuarioId: 2, status: "RASCUNHO" });
    tx.itemPedido.findUnique.mockResolvedValue({ quantidade: 3 });

    await adicionarItem(vendedor, { pedidoId: "10", produtoId: 5, quantidade: 2 });

    expect(tx.itemPedido.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { quantidade: 5, precoUnitario: "39.90" } }),
    );
  });

  it("não adiciona produto com saldo zero (RN003)", async () => {
    tx.produto.findUnique.mockResolvedValue({ ...produto, quantidadeAtual: 0 });
    const r = await adicionarItem(vendedor, { produtoId: 5, quantidade: 1 });
    expect(r).toEqual({ ok: false, erro: "Mouse USB está indisponível (sem saldo)." });
    expect(tx.pedidoVenda.create).not.toHaveBeenCalled();
  });

  it("não altera pedido já confirmado", async () => {
    tx.produto.findUnique.mockResolvedValue(produto);
    tx.pedidoVenda.findUnique.mockResolvedValue({ id: 10, usuarioId: 2, status: "CONFIRMADO" });
    const r = await adicionarItem(vendedor, { pedidoId: 10, produtoId: 5, quantidade: 1 });
    expect(r).toEqual({ ok: false, erro: "Este pedido não pode mais ser alterado." });
    expect(tx.itemPedido.upsert).not.toHaveBeenCalled();
  });
});
