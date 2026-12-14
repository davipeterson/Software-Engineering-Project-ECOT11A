import { beforeEach, describe, expect, it, vi } from "vitest";

// Referência de coluna simulada: o teste só confere que ela é usada no filtro.
const REF_MINIMO = { nome: "quantidadeMinima", modelName: "Produto" };
const produto = {
  count: vi.fn(),
  findMany: vi.fn(),
  fields: { quantidadeMinima: REF_MINIMO },
};

vi.mock("@/server/db", () => ({ prisma: { produto } }));

const {
  LIMITE_BUSCA,
  PRODUTOS_POR_PAGINA,
  TAMANHO_MAXIMO_BUSCA,
  buscarProdutos,
  calcularPaginacao,
  listarProdutosEmAlerta,
  listarProdutosPaginados,
  normalizarBusca,
  normalizarPagina,
} = await import("@/server/services/EstoqueService");

function linha(id: number, extra: Partial<{ quantidadeAtual: number; quantidadeMinima: number }> = {}) {
  return {
    id,
    codigo: `P${id}`,
    nome: `Produto ${id}`,
    categoria: "Geral",
    quantidadeAtual: 10,
    quantidadeMinima: 1,
    preco: "9.90",
    ativo: true,
    ...extra,
  };
}

const ORDEM = [{ nome: "asc" }, { id: "asc" }];

beforeEach(() => {
  vi.clearAllMocks();
});

describe("normalizarPagina (?pagina=N)", () => {
  it.each([
    [undefined, 1],
    ["", 1],
    ["0", 1],
    ["-2", 1],
    ["2.5", 1],
    ["abc", 1],
    ["1e3", 1],
    ["99999999999999999999", 1],
    ["3", 3],
    [" 4 ", 4],
    [["5", "7"], 5],
  ])("%j vira a página %i", (valor, esperado) => {
    expect(normalizarPagina(valor)).toBe(esperado);
  });
});

describe("calcularPaginacao", () => {
  it("usa 50 produtos por página", () => {
    expect(PRODUTOS_POR_PAGINA).toBe(50);
    expect(calcularPaginacao(1, 10_000)).toEqual({ pagina: 1, totalPaginas: 200, skip: 0, take: 50 });
    expect(calcularPaginacao(3, 10_000)).toEqual({ pagina: 3, totalPaginas: 200, skip: 100, take: 50 });
  });

  it("arredonda para cima a última página incompleta", () => {
    expect(calcularPaginacao(2, 51)).toEqual({ pagina: 2, totalPaginas: 2, skip: 50, take: 50 });
  });

  it("página além da última mostra a última", () => {
    expect(calcularPaginacao(999, 120)).toEqual({ pagina: 3, totalPaginas: 3, skip: 100, take: 50 });
  });

  it("sem produtos existe uma página vazia", () => {
    expect(calcularPaginacao(5, 0)).toEqual({ pagina: 1, totalPaginas: 1, skip: 0, take: 50 });
  });
});

describe("listarProdutosPaginados", () => {
  it("busca só a página pedida, com ordem estável por nome e id", async () => {
    produto.count.mockResolvedValue(10_000);
    produto.findMany.mockResolvedValue([linha(101)]);

    const r = await listarProdutosPaginados("3");

    expect(produto.count).toHaveBeenCalledWith({ where: { ativo: true } });
    expect(produto.findMany).toHaveBeenCalledWith({ where: { ativo: true }, orderBy: ORDEM, skip: 100, take: 50 });
    expect(r).toMatchObject({ pagina: 3, totalPaginas: 200, total: 10_000 });
    expect(r.produtos[0]).toEqual({
      id: 101,
      codigo: "P101",
      nome: "Produto 101",
      categoria: "Geral",
      quantidadeAtual: 10,
      quantidadeMinima: 1,
      preco: 9.9,
    });
  });

  it("página inválida ou além do total cai em uma página que existe", async () => {
    produto.count.mockResolvedValue(70);
    produto.findMany.mockResolvedValue([]);

    expect((await listarProdutosPaginados("abc")).pagina).toBe(1);
    expect(produto.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ skip: 0 }));

    expect((await listarProdutosPaginados("9")).pagina).toBe(2);
    expect(produto.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ skip: 50 }));
  });
});

describe("listarProdutosEmAlerta", () => {
  it("compara saldo e mínimo no banco, para todos os produtos, e limita a lista", async () => {
    produto.count.mockResolvedValue(35);
    produto.findMany.mockResolvedValue([linha(3, { quantidadeAtual: 0 })]);

    const r = await listarProdutosEmAlerta();

    const where = { ativo: true, quantidadeAtual: { lte: REF_MINIMO } };
    expect(produto.count).toHaveBeenCalledWith({ where });
    expect(produto.findMany).toHaveBeenCalledWith({ where, orderBy: ORDEM, take: 20 });
    expect(r.total).toBe(35);
    expect(r.produtos.map((p) => p.codigo)).toEqual(["P3"]);
  });
});

describe("normalizarBusca", () => {
  it("apara espaços, ignora o que não é texto e limita o tamanho", () => {
    expect(normalizarBusca("  mouse ")).toBe("mouse");
    expect(normalizarBusca(undefined)).toBe("");
    expect(normalizarBusca(["caneta", "x"])).toBe("caneta");
    expect(normalizarBusca("a".repeat(200))).toHaveLength(TAMANHO_MAXIMO_BUSCA);
  });
});

describe("buscarProdutos", () => {
  it("procura por código ou nome sem diferenciar maiúsculas e pede um a mais que o limite", async () => {
    produto.findMany.mockResolvedValue([linha(7)]);

    const r = await buscarProdutos(" mouse ");

    expect(produto.findMany).toHaveBeenCalledWith({
      where: {
        ativo: true,
        OR: [
          { codigo: { contains: "mouse", mode: "insensitive" } },
          { nome: { contains: "mouse", mode: "insensitive" } },
        ],
      },
      orderBy: ORDEM,
      take: LIMITE_BUSCA + 1,
    });
    expect(r).toEqual({ produtos: [expect.objectContaining({ id: 7 })], haMais: false });
  });

  it("devolve no máximo 20 produtos e avisa quando há mais", async () => {
    produto.findMany.mockResolvedValue(Array.from({ length: 21 }, (_, i) => linha(i + 1)));

    const r = await buscarProdutos("produto");

    expect(LIMITE_BUSCA).toBe(20);
    expect(r.produtos).toHaveLength(20);
    expect(r.haMais).toBe(true);
  });

  it("sem termo lista os primeiros produtos ativos, sem filtro de texto", async () => {
    produto.findMany.mockResolvedValue([]);

    await buscarProdutos("   ");

    expect(produto.findMany).toHaveBeenCalledWith({ where: { ativo: true }, orderBy: ORDEM, take: 21 });
  });

  it("mantém produtos sem saldo no resultado, para a tela marcá-los indisponíveis (RN003)", async () => {
    produto.findMany.mockResolvedValue([linha(5, { quantidadeAtual: 0 })]);

    const r = await buscarProdutos("toner");

    expect(produto.findMany.mock.calls[0][0].where).not.toHaveProperty("quantidadeAtual");
    expect(r.produtos[0].quantidadeAtual).toBe(0);
  });
});
