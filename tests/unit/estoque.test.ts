import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Sessao } from "@/server/auth/jwt";

const tx = {
  $queryRaw: vi.fn(),
  produto: { update: vi.fn() },
  movimentacaoEstoque: { create: vi.fn() },
  logAuditoria: { create: vi.fn() },
};
const transaction = vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx));

vi.mock("@/server/db", () => ({ prisma: { $transaction: transaction } }));

const {
  calcularNovoSaldo,
  estaAbaixoDoMinimo,
  movimentacaoSchema,
  produtosAbaixoDoMinimo,
  podeMovimentarEstoque,
  registrarMovimentacao,
} = await import("@/server/services/EstoqueService");

const usuarioEstoque: Sessao = { id: 1, nome: "Estoque", perfil: "ESTOQUE" };

describe("RN002: permissão para movimentar estoque", () => {
  it("só ESTOQUE e DIRETORIA podem movimentar", () => {
    expect(podeMovimentarEstoque("ESTOQUE")).toBe(true);
    expect(podeMovimentarEstoque("DIRETORIA")).toBe(true);
    expect(podeMovimentarEstoque("VENDAS")).toBe(false);
    expect(podeMovimentarEstoque("FINANCEIRO")).toBe(false);
    expect(podeMovimentarEstoque("RH")).toBe(false);
  });

  it("VENDAS é barrado no service antes de tocar no banco", async () => {
    const r = await registrarMovimentacao(
      { id: 2, nome: "Vendas", perfil: "VENDAS" },
      { produtoId: 1, tipo: "ENTRADA", quantidade: 5 },
    );
    expect(r).toEqual({ ok: false, erro: "Seu perfil não pode movimentar o estoque." });
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe("validação de quantidade", () => {
  const base = { produtoId: "1", tipo: "ENTRADA" };

  it.each(["", "0", "-3", "2.5", "abc"])("rejeita quantidade %j", (quantidade) => {
    expect(movimentacaoSchema.safeParse({ ...base, quantidade }).success).toBe(false);
  });

  it("aceita inteiro positivo vindo do formulário", () => {
    const r = movimentacaoSchema.safeParse({ ...base, quantidade: "10" });
    expect(r.success && r.data.quantidade).toBe(10);
  });

  it("exige justificativa na saída manual", () => {
    const sem = movimentacaoSchema.safeParse({ ...base, tipo: "SAIDA_MANUAL", quantidade: "1", justificativa: "  " });
    expect(sem.success).toBe(false);
    const com = movimentacaoSchema.safeParse({ ...base, tipo: "SAIDA_MANUAL", quantidade: "1", justificativa: "Avaria" });
    expect(com.success).toBe(true);
  });

  it("não aceita SAIDA_VENDA como movimentação manual", () => {
    expect(movimentacaoSchema.safeParse({ ...base, tipo: "SAIDA_VENDA", quantidade: "1" }).success).toBe(false);
  });
});

describe("saldo", () => {
  it("entrada soma e saída subtrai", () => {
    expect(calcularNovoSaldo(10, "ENTRADA", 5)).toBe(15);
    expect(calcularNovoSaldo(10, "SAIDA_MANUAL", 10)).toBe(0);
  });

  it("nunca fica negativo", () => {
    expect(() => calcularNovoSaldo(3, "SAIDA_MANUAL", 4)).toThrow("Saldo insuficiente");
    expect(() => calcularNovoSaldo(0, "SAIDA_VENDA", 1)).toThrow("Saldo insuficiente");
  });

  it("alerta quando o saldo é menor ou igual ao mínimo", () => {
    expect(estaAbaixoDoMinimo({ quantidadeAtual: 5, quantidadeMinima: 5 })).toBe(true);
    expect(estaAbaixoDoMinimo({ quantidadeAtual: 6, quantidadeMinima: 5 })).toBe(false);
  });

  it("filtra os produtos que precisam de destaque", () => {
    const lista = [
      { codigo: "A", quantidadeAtual: 0, quantidadeMinima: 3 },
      { codigo: "B", quantidadeAtual: 10, quantidadeMinima: 3 },
      { codigo: "C", quantidadeAtual: 3, quantidadeMinima: 3 },
    ];
    expect(produtosAbaixoDoMinimo(lista).map((p) => p.codigo)).toEqual(["A", "C"]);
  });
});

describe("registrarMovimentacao", () => {
  beforeEach(() => vi.clearAllMocks());

  it("atualiza o saldo e grava a movimentação na transação", async () => {
    tx.$queryRaw.mockResolvedValue([{ quantidadeAtual: 5, ativo: true }]);
    const r = await registrarMovimentacao(usuarioEstoque, {
      produtoId: 3,
      tipo: "SAIDA_MANUAL",
      quantidade: 2,
      justificativa: "Avaria",
    });
    expect(r).toEqual({ ok: true, saldo: 3 });
    expect(tx.produto.update).toHaveBeenCalledWith({ where: { id: 3 }, data: { quantidadeAtual: 3 } });
    expect(tx.movimentacaoEstoque.create).toHaveBeenCalledWith({
      data: { tipo: "SAIDA_MANUAL", quantidade: 2, justificativa: "Avaria", produtoId: 3, usuarioId: 1 },
    });
  });

  it("grava o log de auditoria com valor anterior e novo", async () => {
    tx.$queryRaw.mockResolvedValue([{ quantidadeAtual: 5, ativo: true }]);
    await registrarMovimentacao(usuarioEstoque, { produtoId: 3, tipo: "ENTRADA", quantidade: 4 });
    expect(tx.logAuditoria.create).toHaveBeenCalledWith({
      data: {
        entidade: "Produto",
        entidadeId: 3,
        acao: "ENTRADA",
        valorAnterior: JSON.stringify({ quantidadeAtual: 5 }),
        valorNovo: JSON.stringify({ quantidadeAtual: 9, quantidade: 4 }),
        usuarioId: 1,
      },
    });
  });

  it("recusa saída maior que o saldo sem alterar nada", async () => {
    tx.$queryRaw.mockResolvedValue([{ quantidadeAtual: 1, ativo: true }]);
    const r = await registrarMovimentacao(usuarioEstoque, {
      produtoId: 3,
      tipo: "SAIDA_MANUAL",
      quantidade: 2,
      justificativa: "Avaria",
    });
    expect(r.ok).toBe(false);
    expect(tx.produto.update).not.toHaveBeenCalled();
    expect(tx.movimentacaoEstoque.create).not.toHaveBeenCalled();
    expect(tx.logAuditoria.create).not.toHaveBeenCalled();
  });

  it("recusa produto inexistente", async () => {
    tx.$queryRaw.mockResolvedValue([]);
    const r = await registrarMovimentacao(usuarioEstoque, { produtoId: 99, tipo: "ENTRADA", quantidade: 1 });
    expect(r).toEqual({ ok: false, erro: "Produto não encontrado." });
  });
});
