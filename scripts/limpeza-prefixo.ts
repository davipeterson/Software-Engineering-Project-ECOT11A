// Limpeza dos dados criados pelos testes de integração (TESTE-) e pela medição de volume (PERF-).
// Só alcança produtos cujo código começa com o prefixo e o que depende deles:
// logs de auditoria desses produtos e desses pedidos, movimentações, itens e pedidos
// em que TODOS os itens são produtos do prefixo. Antes de apagar, imprime as contagens.
import type { PrismaClient } from "@/generated/prisma/client";

const PREFIXOS_PERMITIDOS = ["TESTE-", "PERF-"];
// Códigos do seed, que nunca podem ser tocados.
const CODIGO_SEED = /^P\d{3}$/;

export type RelatorioLimpeza = {
  prefixo: string;
  produtos: number;
  pedidos: number;
  itens: number;
  movimentacoes: number;
  logs: number;
  apagado: boolean;
  // Preenchido quando algo não pôde ser apagado e os produtos foram só desativados.
  desativados: string[];
  pedidosMistos: number[];
};

export async function limparPorPrefixo(
  prisma: PrismaClient,
  prefixo: string,
  log: (mensagem: string) => void = console.log,
): Promise<RelatorioLimpeza> {
  if (!PREFIXOS_PERMITIDOS.some((p) => prefixo.startsWith(p))) {
    throw new Error(`Prefixo não permitido: "${prefixo}". Use TESTE- ou PERF-.`);
  }

  const whereProduto = { codigo: { startsWith: prefixo } };
  const produtos = await prisma.produto.findMany({
    where: whereProduto,
    orderBy: { codigo: "asc" },
    select: { id: true, codigo: true },
  });
  const fora = produtos.filter((p) => !p.codigo.startsWith(prefixo) || CODIGO_SEED.test(p.codigo));
  if (fora.length > 0) throw new Error(`O filtro pegou códigos fora do prefixo: ${fora.map((p) => p.codigo).join(", ")}`);

  const ids = produtos.map((p) => p.id);
  const relatorio: RelatorioLimpeza = {
    prefixo,
    produtos: ids.length,
    pedidos: 0,
    itens: 0,
    movimentacoes: 0,
    logs: 0,
    apagado: false,
    desativados: [],
    pedidosMistos: [],
  };
  if (ids.length === 0) {
    log(`[limpeza ${prefixo}] nenhum produto com o prefixo; nada a apagar.`);
    return relatorio;
  }

  // Pedido só é apagado se tiver item do prefixo e nenhum item de outro produto.
  const pedidos = await prisma.pedidoVenda.findMany({
    where: { itens: { some: { produtoId: { in: ids } }, every: { produtoId: { in: ids } } } },
    select: { id: true },
  });
  const pedidoIds = pedidos.map((p) => p.id);
  const mistos = await prisma.pedidoVenda.findMany({
    where: { itens: { some: { produtoId: { in: ids } } }, id: { notIn: pedidoIds } },
    select: { id: true },
  });
  relatorio.pedidosMistos = mistos.map((p) => p.id);

  const whereLogs = {
    OR: [
      { entidade: "Produto", entidadeId: { in: ids } },
      ...(pedidoIds.length > 0 ? [{ entidade: "PedidoVenda", entidadeId: { in: pedidoIds } }] : []),
    ],
  };
  const whereMov = { produtoId: { in: ids } };
  const whereItens = { pedidoId: { in: pedidoIds } };

  relatorio.pedidos = pedidoIds.length;
  [relatorio.itens, relatorio.movimentacoes, relatorio.logs] = await Promise.all([
    prisma.itemPedido.count({ where: whereItens }),
    prisma.movimentacaoEstoque.count({ where: whereMov }),
    prisma.logAuditoria.count({ where: whereLogs }),
  ]);

  // Conferência: os itens dos pedidos escolhidos são todos de produtos do prefixo.
  const itensFora = await prisma.itemPedido.count({ where: { pedidoId: { in: pedidoIds }, produtoId: { notIn: ids } } });
  if (itensFora > 0) throw new Error(`${itensFora} itens dos pedidos selecionados não são do prefixo ${prefixo}.`);

  const amostra = produtos.length > 4 ? [produtos[0], produtos.at(-1)!] : produtos;
  log(
    `[limpeza ${prefixo}] a apagar: ${relatorio.produtos} produtos (${amostra.map((p) => p.codigo).join(" ... ")}), ` +
      `${relatorio.pedidos} pedidos, ${relatorio.itens} itens, ${relatorio.movimentacoes} movimentações, ` +
      `${relatorio.logs} logs. Todos os códigos começam com "${prefixo}" e nenhum é do seed.`,
  );

  if (relatorio.pedidosMistos.length > 0) {
    // Pedido com produto real e produto de teste: não apaga nada dele, só desativa os produtos do prefixo.
    log(`[limpeza ${prefixo}] pedidos com itens fora do prefixo: ${relatorio.pedidosMistos.join(", ")}. Produtos só desativados.`);
    await prisma.produto.updateMany({ where: { id: { in: ids }, ...whereProduto }, data: { ativo: false } });
    relatorio.desativados = produtos.map((p) => p.codigo);
    return relatorio;
  }

  try {
    await prisma.$transaction([
      prisma.logAuditoria.deleteMany({ where: whereLogs }),
      prisma.movimentacaoEstoque.deleteMany({ where: whereMov }),
      prisma.itemPedido.deleteMany({ where: whereItens }),
      prisma.pedidoVenda.deleteMany({ where: { id: { in: pedidoIds } } }),
      prisma.produto.deleteMany({ where: { id: { in: ids }, ...whereProduto } }),
    ]);
    relatorio.apagado = true;
    log(`[limpeza ${prefixo}] apagado.`);
  } catch (erro) {
    // Chave estrangeira inesperada: exclusão lógica dos produtos, e o resto fica como estava.
    log(`[limpeza ${prefixo}] não foi possível apagar (${(erro as Error).message}). Produtos desativados.`);
    await prisma.produto.updateMany({ where: { id: { in: ids }, ...whereProduto }, data: { ativo: false } });
    relatorio.desativados = produtos.map((p) => p.codigo);
  }
  return relatorio;
}
