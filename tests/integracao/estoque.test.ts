// Alerta de estoque mínimo e paginação contra o banco real.
// Cria produtos TESTE-EST- e apaga tudo o que criou no fim.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import {
  PRODUTOS_POR_PAGINA,
  listarProdutosEmAlerta,
  listarProdutosPaginados,
  type ProdutoEstoque,
} from "@/server/services/EstoqueService";
import { limparPorPrefixo } from "../../scripts/limpeza-prefixo";

const PREFIXO = "TESTE-EST-";
// Nomes iguais de propósito: a ordem entre páginas depende do desempate por id.
const QTD_ORDEM = PRODUTOS_POR_PAGINA + 5;

let alertaAntes = 0;
let ativosAntes = 0;

const produto = (sufixo: string, nome: string, quantidadeAtual: number, quantidadeMinima: number) => ({
  codigo: `${PREFIXO}${sufixo}`,
  nome,
  categoria: "Teste de integração",
  quantidadeAtual,
  quantidadeMinima,
  preco: "1.00",
});

beforeAll(async () => {
  // Restos de uma execução interrompida.
  await limparPorPrefixo(prisma, PREFIXO);
  alertaAntes = (await listarProdutosEmAlerta()).total;
  ativosAntes = await prisma.produto.count({ where: { ativo: true } });

  await prisma.produto.createMany({
    data: [
      produto("ABAIXO", "TESTE alerta abaixo do mínimo", 2, 5),
      produto("IGUAL", "TESTE alerta igual ao mínimo", 5, 5),
      produto("ACIMA", "TESTE alerta acima do mínimo", 6, 5),
      ...Array.from({ length: QTD_ORDEM }, (_, i) =>
        produto(`ORDEM-${String(i).padStart(3, "0")}`, "TESTE ordem estável", 100, 0),
      ),
    ],
  });
});

afterAll(async () => {
  const relatorio = await limparPorPrefixo(prisma, PREFIXO);
  console.log("[integração estoque] limpeza:", JSON.stringify(relatorio));
  await prisma.$disconnect();
});

describe("listarProdutosEmAlerta no banco real (prisma.produto.fields)", () => {
  it("inclui saldo abaixo e igual ao mínimo, exclui o acima, e a contagem bate", async () => {
    const alerta = await listarProdutosEmAlerta();
    const codigos = alerta.produtos.map((p) => p.codigo);

    expect(alerta.total).toBe(alertaAntes + 2);
    expect(codigos).toContain(`${PREFIXO}ABAIXO`);
    expect(codigos).toContain(`${PREFIXO}IGUAL`);
    expect(codigos).not.toContain(`${PREFIXO}ACIMA`);
    expect(codigos.some((c) => c.startsWith(`${PREFIXO}ORDEM`))).toBe(false);
    for (const p of alerta.produtos) expect(p.quantidadeAtual).toBeLessThanOrEqual(p.quantidadeMinima);
  });

  it("respeita o limite da lista", async () => {
    const alerta = await listarProdutosEmAlerta(1);
    expect(alerta.produtos).toHaveLength(1);
    expect(alerta.total).toBe(alertaAntes + 2);
  });
});

describe("listarProdutosPaginados no banco real", () => {
  async function todasAsPaginas() {
    const primeira = await listarProdutosPaginados("1");
    const paginas = [primeira];
    for (let n = 2; n <= primeira.totalPaginas; n++) paginas.push(await listarProdutosPaginados(String(n)));
    return paginas;
  }

  it("conta todos os ativos e divide em páginas de 50", async () => {
    const paginas = await todasAsPaginas();
    const total = ativosAntes + 3 + QTD_ORDEM;

    expect(paginas[0].total).toBe(total);
    expect(paginas[0].totalPaginas).toBe(Math.ceil(total / PRODUTOS_POR_PAGINA));
    paginas.forEach((p, i) => {
      expect(p.pagina).toBe(i + 1);
      const esperado = i < paginas.length - 1 ? PRODUTOS_POR_PAGINA : total - PRODUTOS_POR_PAGINA * i;
      expect(p.produtos).toHaveLength(esperado);
    });
  });

  it("a ordem é estável: sem repetição nem falta entre páginas, e igual em duas leituras", async () => {
    const leitura1 = (await todasAsPaginas()).flatMap((p) => p.produtos);
    const leitura2 = (await todasAsPaginas()).flatMap((p) => p.produtos);
    const ids = leitura1.map((p) => p.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(leitura2.map((p) => p.id)).toEqual(ids);

    // Ordem por nome e, com nome igual, por id (o banco usa a collation C.UTF-8, por código).
    const emOrdem = (a: ProdutoEstoque, b: ProdutoEstoque) => a.nome < b.nome || (a.nome === b.nome && a.id < b.id);
    for (let i = 1; i < leitura1.length; i++) expect(emOrdem(leitura1[i - 1], leitura1[i])).toBe(true);

    // Os 55 produtos de nome igual atravessam a divisa entre páginas e seguem em id crescente.
    const mesmos = leitura1.filter((p) => p.codigo.startsWith(`${PREFIXO}ORDEM`));
    expect(mesmos).toHaveLength(QTD_ORDEM);
    expect(mesmos.map((p) => p.id)).toEqual([...mesmos.map((p) => p.id)].sort((a, b) => a - b));
  });

  it("página além da última mostra a última", async () => {
    const primeira = await listarProdutosPaginados("1");
    const alem = await listarProdutosPaginados(String(primeira.totalPaginas + 10));
    expect(alem.pagina).toBe(primeira.totalPaginas);
  });
});
