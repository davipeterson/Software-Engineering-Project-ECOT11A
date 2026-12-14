// Confirmação de pedido e rascunho contra o banco real: CT19, RN001 com concorrência e CT14.
// Cria produtos TESTE-PED- e pedidos só com esses produtos, e apaga tudo no fim.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/server/db";
import type { Sessao } from "@/server/auth/jwt";
import { adicionarItem, confirmarPedido, obterPedido, obterRascunhoAtual } from "@/server/services/PedidoService";
import { limparPorPrefixo } from "../../scripts/limpeza-prefixo";

const PREFIXO = "TESTE-PED-";
const RODADAS_CONCORRENCIA = 3;

// Usuário de Vendas do seed, só lido para montar a sessão.
let vendas: Sessao;
const ids: Record<string, number> = {};

async function criarProduto(sufixo: string, quantidadeAtual: number) {
  const p = await prisma.produto.create({
    data: {
      codigo: `${PREFIXO}${sufixo}`,
      nome: `TESTE pedido ${sufixo}`,
      categoria: "Teste de integração",
      quantidadeAtual,
      quantidadeMinima: 0,
      preco: "10.00",
    },
  });
  ids[sufixo] = p.id;
}

async function novoPedido(itens: [string, number][]) {
  let pedidoId: number | undefined;
  for (const [sufixo, quantidade] of itens) {
    const r = await adicionarItem(vendas, { pedidoId, produtoId: ids[sufixo], quantidade });
    if (!r.ok) throw new Error(r.erro);
    pedidoId = r.pedidoId;
  }
  return pedidoId!;
}

const saldo = async (sufixo: string) =>
  (await prisma.produto.findUniqueOrThrow({ where: { id: ids[sufixo] } })).quantidadeAtual;
const statusPedido = async (id: number) => (await prisma.pedidoVenda.findUniqueOrThrow({ where: { id } })).status;
const movimentacoes = (sufixos: string[]) =>
  prisma.movimentacaoEstoque.count({ where: { produtoId: { in: sufixos.map((s) => ids[s]) } } });
const logs = (sufixos: string[], pedidoId: number) =>
  prisma.logAuditoria.count({
    where: {
      OR: [
        { entidade: "Produto", entidadeId: { in: sufixos.map((s) => ids[s]) } },
        { entidade: "PedidoVenda", entidadeId: pedidoId },
      ],
    },
  });

beforeAll(async () => {
  await limparPorPrefixo(prisma, PREFIXO);
  const u = await prisma.usuario.findUniqueOrThrow({ where: { email: "vendas@erp.com" } });
  vendas = { id: u.id, nome: u.nome, perfil: u.setor };

  await criarProduto("A", 10);
  await criarProduto("B", 10);
  await criarProduto("RASCUNHO", 10);
  for (let r = 1; r <= RODADAS_CONCORRENCIA; r++) await criarProduto(`ULTIMA-${r}`, 1);
});

afterAll(async () => {
  vi.restoreAllMocks();
  const relatorio = await limparPorPrefixo(prisma, PREFIXO);
  console.log("[integração pedido] limpeza:", JSON.stringify(relatorio));
  await prisma.$disconnect();
});

describe("CT19: falha no meio da confirmação desfaz tudo", () => {
  it("com a gravação das movimentações falhando, saldos, pedido, movimentações e logs ficam como estavam", async () => {
    const pedidoId = await novoPedido([
      ["A", 2],
      ["B", 3],
    ]);
    const antes = {
      a: await saldo("A"),
      b: await saldo("B"),
      mov: await movimentacoes(["A", "B"]),
      logs: await logs(["A", "B"], pedidoId),
    };

    // Transação real, com uma única troca: a gravação das movimentações falha.
    // Ela acontece depois do UPDATE dos saldos, então o desfazer é do Postgres.
    const transacaoOriginal = prisma.$transaction.bind(prisma) as (...args: unknown[]) => Promise<unknown>;
    let falhas = 0;
    const espiao = vi.spyOn(prisma, "$transaction").mockImplementation(((
      fn: (tx: unknown) => Promise<unknown>,
      opcoes: unknown,
    ) =>
      transacaoOriginal(async (tx: object) => {
        const txComFalha = new Proxy(tx, {
          get(alvo, chave) {
            if (chave === "movimentacaoEstoque") {
              return {
                createMany: async () => {
                  falhas++;
                  throw new Error("Falha simulada ao gravar as movimentações");
                },
              };
            }
            const valor = Reflect.get(alvo, chave);
            return typeof valor === "function" ? valor.bind(alvo) : valor;
          },
        });
        return fn(txComFalha);
      }, opcoes)) as never);
    const erroConsole = vi.spyOn(console, "error").mockImplementation(() => {});

    const r = await confirmarPedido(vendas, pedidoId);

    espiao.mockRestore();
    erroConsole.mockRestore();
    expect(falhas).toBe(1);
    expect(r).toEqual({ ok: false, erro: "Não foi possível confirmar o pedido. Ele continua como rascunho." });
    expect(await saldo("A")).toBe(antes.a);
    expect(await saldo("B")).toBe(antes.b);
    expect(await statusPedido(pedidoId)).toBe("RASCUNHO");
    expect(await movimentacoes(["A", "B"])).toBe(antes.mov);
    expect(await logs(["A", "B"], pedidoId)).toBe(antes.logs);

    // Sem a falha, o mesmo pedido confirma: o rascunho continuou válido.
    expect(await confirmarPedido(vendas, pedidoId)).toEqual({ ok: true });
    expect(await saldo("A")).toBe(antes.a - 2);
    expect(await saldo("B")).toBe(antes.b - 3);
    expect(await movimentacoes(["A", "B"])).toBe(antes.mov + 2);
  });
});

describe("RN001 com concorrência: dois pedidos disputam a última unidade", () => {
  it.each(Array.from({ length: RODADAS_CONCORRENCIA }, (_, i) => i + 1))(
    "rodada %i: exatamente um confirma e o saldo não fica negativo",
    async (rodada) => {
      const sufixo = `ULTIMA-${rodada}`;
      const p1 = await novoPedido([[sufixo, 1]]);
      const p2 = await novoPedido([[sufixo, 1]]);

      const resultados = await Promise.all([confirmarPedido(vendas, p1), confirmarPedido(vendas, p2)]);

      const confirmados = resultados.filter((r) => r.ok);
      const recusados = resultados.filter((r) => !r.ok);
      expect(confirmados).toHaveLength(1);
      expect(recusados).toHaveLength(1);
      expect(Object.values((recusados[0] as { errosItens?: Record<number, string> }).errosItens ?? {})).toEqual([
        "Produto indisponível (sem saldo).",
      ]);
      expect(await saldo(sufixo)).toBe(0);
      expect(await movimentacoes([sufixo])).toBe(1);
      expect([await statusPedido(p1), await statusPedido(p2)].sort()).toEqual(["CONFIRMADO", "RASCUNHO"]);
    },
  );
});

describe("CT14: rascunho volta no próximo login, com os itens", () => {
  it("obterRascunhoAtual devolve o rascunho gravado e os itens continuam nele", async () => {
    const pedidoId = await novoPedido([
      ["RASCUNHO", 2],
      ["A", 1],
    ]);

    // Novo login: sessão montada de novo a partir do banco, sem nada guardado do pedido.
    const u = await prisma.usuario.findUniqueOrThrow({ where: { id: vendas.id } });
    const novaSessao: Sessao = { id: u.id, nome: u.nome, perfil: u.setor };

    const recuperado = await obterRascunhoAtual(novaSessao);
    expect(recuperado).toBe(pedidoId);

    const pedido = await obterPedido(novaSessao, recuperado!);
    expect(pedido?.status).toBe("RASCUNHO");
    expect(pedido?.editavel).toBe(true);
    expect(pedido?.itens.map((i) => [i.codigo, i.quantidade])).toEqual([
      [`${PREFIXO}RASCUNHO`, 2],
      [`${PREFIXO}A`, 1],
    ]);
    expect(pedido?.valorTotal).toBe(30);
  });
});
