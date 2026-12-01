import { z } from "zod";
import { prisma } from "@/server/db";
import type { Perfil, Sessao } from "@/server/auth/jwt";
import { registrarAuditoria } from "./AuditoriaService";
import { ErroNegocio, mensagemDeErro, type Resultado } from "./erros";

export type TipoMovimentacaoManual = "ENTRADA" | "SAIDA_MANUAL";
export type TipoMovimentacao = TipoMovimentacaoManual | "SAIDA_VENDA";

export const QUANTIDADE_MAXIMA = 1_000_000;

// Quantidade vazia, zero, negativa ou fracionada é rejeitada (RN003).
export const quantidadeSchema = z.coerce
  .number({ error: "Informe uma quantidade válida." })
  .int("A quantidade deve ser um número inteiro.")
  .positive("A quantidade deve ser maior que zero.")
  .max(QUANTIDADE_MAXIMA, "Quantidade acima do permitido.");

export const movimentacaoSchema = z
  .object({
    produtoId: z.coerce.number({ error: "Selecione um produto." }).int().positive("Selecione um produto."),
    tipo: z.enum(["ENTRADA", "SAIDA_MANUAL"], { error: "Selecione o tipo da movimentação." }),
    quantidade: z.preprocess((v) => (v === "" || v == null ? undefined : v), quantidadeSchema),
    justificativa: z
      .string()
      .trim()
      .max(500, "A justificativa deve ter no máximo 500 caracteres.")
      .optional()
      .transform((v) => (v ? v : undefined)),
  })
  .superRefine((dados, ctx) => {
    if (dados.tipo === "SAIDA_MANUAL" && !dados.justificativa) {
      ctx.addIssue({ code: "custom", path: ["justificativa"], message: "Informe a justificativa da saída." });
    }
  });

export type EntradaMovimentacao = z.infer<typeof movimentacaoSchema>;

// RN002: só ESTOQUE e DIRETORIA movimentam estoque manualmente.
export function podeMovimentarEstoque(perfil: Perfil): boolean {
  return perfil === "ESTOQUE" || perfil === "DIRETORIA";
}

// O saldo nunca fica negativo.
export function calcularNovoSaldo(saldoAtual: number, tipo: TipoMovimentacao, quantidade: number): number {
  const novo = tipo === "ENTRADA" ? saldoAtual + quantidade : saldoAtual - quantidade;
  if (novo < 0) {
    throw new ErroNegocio(`Saldo insuficiente: disponível ${saldoAtual}, solicitado ${quantidade}.`);
  }
  return novo;
}

export function estaAbaixoDoMinimo(produto: { quantidadeAtual: number; quantidadeMinima: number }): boolean {
  return produto.quantidadeAtual <= produto.quantidadeMinima;
}

export type ProdutoEstoque = {
  id: number;
  codigo: string;
  nome: string;
  categoria: string;
  quantidadeAtual: number;
  quantidadeMinima: number;
  preco: number;
};

export async function listarProdutos(): Promise<ProdutoEstoque[]> {
  const produtos = await prisma.produto.findMany({ where: { ativo: true }, orderBy: { nome: "asc" } });
  return produtos.map((p) => ({
    id: p.id,
    codigo: p.codigo,
    nome: p.nome,
    categoria: p.categoria,
    quantidadeAtual: p.quantidadeAtual,
    quantidadeMinima: p.quantidadeMinima,
    preco: Number(p.preco),
  }));
}

export function produtosAbaixoDoMinimo<T extends { quantidadeAtual: number; quantidadeMinima: number }>(
  produtos: T[],
): T[] {
  return produtos.filter(estaAbaixoDoMinimo);
}

export type MovimentacaoDetalhe = {
  id: number;
  tipo: TipoMovimentacao;
  quantidade: number;
  justificativa: string | null;
  dataHora: Date;
  usuario: string;
};

export async function obterProduto(
  id: number,
): Promise<(ProdutoEstoque & { movimentacoes: MovimentacaoDetalhe[] }) | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const p = await prisma.produto.findFirst({
    where: { id, ativo: true },
    include: {
      movimentacoes: {
        orderBy: { dataHora: "desc" },
        take: 50,
        include: { usuario: { select: { nome: true } } },
      },
    },
  });
  if (!p) return null;
  return {
    id: p.id,
    codigo: p.codigo,
    nome: p.nome,
    categoria: p.categoria,
    quantidadeAtual: p.quantidadeAtual,
    quantidadeMinima: p.quantidadeMinima,
    preco: Number(p.preco),
    movimentacoes: p.movimentacoes.map((m) => ({
      id: m.id,
      tipo: m.tipo,
      quantidade: m.quantidade,
      justificativa: m.justificativa,
      dataHora: m.dataHora,
      usuario: m.usuario.nome,
    })),
  };
}

export async function registrarMovimentacao(
  usuario: Sessao,
  entrada: unknown,
): Promise<Resultado<{ saldo: number }>> {
  if (!podeMovimentarEstoque(usuario.perfil)) {
    return { ok: false, erro: "Seu perfil não pode movimentar o estoque." };
  }
  const dados = movimentacaoSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const { produtoId, tipo, quantidade, justificativa } = dados.data;

  try {
    const saldo = await prisma.$transaction(async (tx) => {
      // Bloqueia a linha do produto até o fim da transação.
      const linhas = await tx.$queryRaw<{ quantidadeAtual: number; ativo: boolean }[]>`
        SELECT "quantidadeAtual", "ativo" FROM "Produto" WHERE "id" = ${produtoId} FOR UPDATE`;
      const produto = linhas[0];
      if (!produto || !produto.ativo) throw new ErroNegocio("Produto não encontrado.");

      const novoSaldo = calcularNovoSaldo(produto.quantidadeAtual, tipo, quantidade);
      await tx.produto.update({ where: { id: produtoId }, data: { quantidadeAtual: novoSaldo } });
      await tx.movimentacaoEstoque.create({
        data: { tipo, quantidade, justificativa, produtoId, usuarioId: usuario.id },
      });
      await registrarAuditoria(tx, {
        entidade: "Produto",
        entidadeId: produtoId,
        acao: tipo,
        valorAnterior: { quantidadeAtual: produto.quantidadeAtual },
        valorNovo: { quantidadeAtual: novoSaldo, quantidade, justificativa },
        usuarioId: usuario.id,
      });
      return novoSaldo;
    });
    return { ok: true, saldo };
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) console.error(erro);
    return { ok: false, erro: mensagemDeErro(erro, "Não foi possível registrar a movimentação.") };
  }
}
