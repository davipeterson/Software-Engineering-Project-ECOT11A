import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Sessao } from "@/server/auth/jwt";

const tx = {
  produto: { create: vi.fn(), findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  cliente: { create: vi.fn(), findFirst: vi.fn(), delete: vi.fn() },
  logAuditoria: { create: vi.fn() },
};
const transaction = vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx));
vi.mock("@/server/db", () => ({ prisma: { $transaction: transaction } }));

const { criarProduto, desativarProduto, produtoSchema } = await import("@/server/services/EstoqueService");
const { criarCliente, excluirCliente, novoClienteSchema } = await import("@/server/services/ClienteService");
const { trocaSenhaSchema } = await import("@/server/services/AuthService");

const estoque: Sessao = { id: 1, nome: "Estoque", perfil: "ESTOQUE" };
const vendas: Sessao = { id: 2, nome: "Vendas", perfil: "VENDAS" };
const produtoValido = { codigo: " p100 ", nome: "Cola branca", categoria: "Papelaria", quantidadeMinima: "5", preco: "4,90" };

beforeEach(() => {
  vi.clearAllMocks();
  transaction.mockImplementation(async (fn) => fn(tx));
});

describe("cadastro de produtos", () => {
  it("normaliza código e aceita preço com vírgula", () => {
    const r = produtoSchema.parse(produtoValido);
    expect(r).toEqual({ codigo: "P100", nome: "Cola branca", categoria: "Papelaria", quantidadeMinima: 5, preco: 4.9 });
  });

  it.each([
    [{ preco: "0" }, "O preço deve ser maior que zero."],
    [{ preco: "1,999" }, "Use no máximo duas casas decimais no preço."],
    [{ quantidadeMinima: "-1" }, "O estoque mínimo não pode ser negativo."],
    [{ nome: " " }, "Informe o nome."],
  ])("rejeita %j", (troca, mensagem) => {
    const r = produtoSchema.safeParse({ ...produtoValido, ...troca });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe(mensagem);
  });

  it("VENDAS não cadastra produto", async () => {
    expect((await criarProduto(vendas, produtoValido)).ok).toBe(false);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("cria com saldo zero e registra auditoria", async () => {
    tx.produto.create.mockResolvedValue({ id: 9 });
    expect(await criarProduto(estoque, produtoValido)).toEqual({ ok: true, id: 9 });
    expect(tx.produto.create).toHaveBeenCalledWith({
      data: { codigo: "P100", nome: "Cola branca", categoria: "Papelaria", quantidadeMinima: 5, preco: "4.90", quantidadeAtual: 0 },
    });
    expect(tx.logAuditoria.create).toHaveBeenCalledWith({ data: expect.objectContaining({ acao: "CRIAR", entidadeId: 9 }) });
  });

  it("avisa quando o código já existe", async () => {
    tx.produto.create.mockRejectedValue(Object.assign(new Error("único"), { code: "P2002" }));
    expect(await criarProduto(estoque, produtoValido)).toEqual({ ok: false, erro: "Já existe um produto com este código." });
  });

  it("exclusão é lógica (desativa o produto)", async () => {
    tx.produto.updateMany.mockResolvedValue({ count: 1 });
    expect(await desativarProduto(estoque, 9)).toEqual({ ok: true });
    expect(tx.produto.updateMany).toHaveBeenCalledWith({ where: { id: 9, ativo: true }, data: { ativo: false } });
  });
});

describe("cadastro de clientes", () => {
  it("exige consentimento (RE001)", () => {
    expect(novoClienteSchema.safeParse({ nome: "Loja X", consentimento: false }).success).toBe(false);
    expect(novoClienteSchema.safeParse({ nome: "Loja X", email: "", consentimento: true }).success).toBe(true);
  });

  it("valida o e-mail quando informado", () => {
    expect(novoClienteSchema.safeParse({ nome: "Loja X", email: "invalido", consentimento: true }).success).toBe(false);
  });

  it("grava a data do consentimento", async () => {
    tx.cliente.create.mockResolvedValue({ id: 4 });
    await criarCliente(vendas, { nome: "Loja X", email: "a@b.com", consentimento: true });
    expect(tx.cliente.create).toHaveBeenCalledWith({
      data: { nome: "Loja X", email: "a@b.com", consentimentoEm: expect.any(Date) },
    });
  });

  it("ESTOQUE não cadastra cliente", async () => {
    expect((await criarCliente(estoque, { nome: "Loja X", consentimento: true })).ok).toBe(false);
  });

  it("não exclui cliente com pedidos", async () => {
    tx.cliente.findFirst.mockResolvedValue({ id: 4, nome: "Loja X", _count: { pedidos: 2 } });
    const r = await excluirCliente(vendas, 4);
    expect(r.ok).toBe(false);
    expect(tx.cliente.delete).not.toHaveBeenCalled();
  });
});

describe("troca de senha", () => {
  const base = { senhaAtual: "senha123", novaSenha: "outrasenha", confirmacao: "outrasenha" };

  it("aceita senha nova válida", () => {
    expect(trocaSenhaSchema.safeParse(base).success).toBe(true);
  });

  it.each([
    [{ novaSenha: "curta", confirmacao: "curta" }, "A nova senha deve ter pelo menos 8 caracteres."],
    [{ confirmacao: "diferente" }, "A confirmação não confere com a nova senha."],
    [{ novaSenha: "senha123", confirmacao: "senha123" }, "A nova senha deve ser diferente da atual."],
  ])("rejeita %j", (troca, mensagem) => {
    const r = trocaSenhaSchema.safeParse({ ...base, ...troca });
    expect(r.error?.issues[0]?.message).toBe(mensagem);
  });
});
