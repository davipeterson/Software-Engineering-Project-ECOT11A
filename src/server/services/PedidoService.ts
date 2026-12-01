import { z } from "zod";
import { prisma } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import type { Perfil, Sessao } from "@/server/auth/jwt";
import { QUANTIDADE_MAXIMA, quantidadeSchema } from "./EstoqueService";
import { ErroNegocio, mensagemDeErro, type Resultado } from "./erros";

export type StatusPedido = "EM_ELABORACAO" | "RASCUNHO" | "EM_VALIDACAO" | "CONFIRMADO" | "CANCELADO";

const opcional = (v: unknown) => (v === "" || v == null ? undefined : v);
const idSchema = z.coerce.number().int().positive();

export const itemSchema = z.object({
  pedidoId: z.preprocess(opcional, idSchema.optional()),
  produtoId: z.coerce.number({ error: "Selecione um produto." }).int().positive("Selecione um produto."),
  quantidade: z.preprocess(opcional, quantidadeSchema),
});

// Pedidos são de VENDAS; a DIRETORIA acessa tudo.
export function podeVender(perfil: Perfil): boolean {
  return perfil === "VENDAS" || perfil === "DIRETORIA";
}

export function pedidoEditavel(status: StatusPedido): boolean {
  return status === "RASCUNHO" || status === "EM_ELABORACAO";
}

// RN003: produto inativo ou com saldo zero não entra em novo pedido.
export function validarProdutoParaPedido(
  produto: { ativo: boolean; quantidadeAtual: number; nome: string } | null,
): void {
  if (!produto || !produto.ativo) throw new ErroNegocio("Produto não encontrado.");
  if (produto.quantidadeAtual <= 0) throw new ErroNegocio(`${produto.nome} está indisponível (sem saldo).`);
}

// Soma em centavos para não acumular erro de ponto flutuante.
export function calcularTotal(itens: { quantidade: number; precoUnitario: number | string | { toString(): string } }[]): string {
  const centavos = itens.reduce(
    (soma, item) => soma + Math.round(Number(item.precoUnitario.toString()) * 100) * item.quantidade,
    0,
  );
  return (centavos / 100).toFixed(2);
}

type PedidoBase = { id: number; usuarioId: number; status: StatusPedido };

export function verificarAcesso<T extends PedidoBase>(usuario: Sessao, pedido: T | null): T {
  if (!pedido || (usuario.perfil !== "DIRETORIA" && pedido.usuarioId !== usuario.id)) {
    throw new ErroNegocio("Pedido não encontrado.");
  }
  return pedido;
}

function verificarEditavel(pedido: PedidoBase) {
  if (!pedidoEditavel(pedido.status)) throw new ErroNegocio("Este pedido não pode mais ser alterado.");
}

async function atualizarTotal(tx: Prisma.TransactionClient, pedidoId: number) {
  const itens = await tx.itemPedido.findMany({ where: { pedidoId }, select: { quantidade: true, precoUnitario: true } });
  await tx.pedidoVenda.update({ where: { id: pedidoId }, data: { valorTotal: calcularTotal(itens) } });
}

function falha(erro: unknown, padrao: string): { ok: false; erro: string } {
  if (!(erro instanceof ErroNegocio)) console.error(erro);
  return { ok: false, erro: mensagemDeErro(erro, padrao) };
}

const SEM_PERMISSAO = { ok: false as const, erro: "Seu perfil não pode registrar pedidos." };

// Rascunho aberto mais recente do usuário, recuperado no próximo login (RNF002.3).
export async function obterRascunhoAtual(usuario: Sessao): Promise<number | null> {
  const pedido = await prisma.pedidoVenda.findFirst({
    where: { usuarioId: usuario.id, status: { in: ["RASCUNHO", "EM_ELABORACAO"] } },
    orderBy: { atualizadoEm: "desc" },
    select: { id: true },
  });
  return pedido?.id ?? null;
}

// Cada item adicionado já grava o pedido como rascunho.
export async function adicionarItem(usuario: Sessao, entrada: unknown): Promise<Resultado<{ pedidoId: number }>> {
  if (!podeVender(usuario.perfil)) return SEM_PERMISSAO;
  const dados = itemSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const { produtoId, quantidade } = dados.data;

  try {
    const pedidoId = await prisma.$transaction(async (tx) => {
      const produto = await tx.produto.findUnique({ where: { id: produtoId } });
      validarProdutoParaPedido(produto);

      let pedido: PedidoBase | null;
      if (dados.data.pedidoId) {
        pedido = verificarAcesso(usuario, await tx.pedidoVenda.findUnique({ where: { id: dados.data.pedidoId } }));
        verificarEditavel(pedido);
      } else {
        pedido = await tx.pedidoVenda.create({ data: { usuarioId: usuario.id, status: "RASCUNHO" } });
      }

      const chave = { pedidoId_produtoId: { pedidoId: pedido.id, produtoId } };
      const existente = await tx.itemPedido.findUnique({ where: chave });
      const total = (existente?.quantidade ?? 0) + quantidade;
      if (total > QUANTIDADE_MAXIMA) throw new ErroNegocio("Quantidade acima do permitido.");

      await tx.itemPedido.upsert({
        where: chave,
        update: { quantidade: total, precoUnitario: produto!.preco },
        create: { pedidoId: pedido.id, produtoId, quantidade, precoUnitario: produto!.preco },
      });
      await atualizarTotal(tx, pedido.id);
      return pedido.id;
    });
    return { ok: true, pedidoId };
  } catch (erro) {
    return falha(erro, "Não foi possível adicionar o item.");
  }
}

export async function removerItem(usuario: Sessao, entrada: { pedidoId: unknown; itemId: unknown }): Promise<Resultado> {
  if (!podeVender(usuario.perfil)) return SEM_PERMISSAO;
  const pedidoId = idSchema.safeParse(entrada.pedidoId);
  const itemId = idSchema.safeParse(entrada.itemId);
  if (!pedidoId.success || !itemId.success) return { ok: false, erro: "Item não encontrado." };

  try {
    await prisma.$transaction(async (tx) => {
      const pedido = verificarAcesso(usuario, await tx.pedidoVenda.findUnique({ where: { id: pedidoId.data } }));
      verificarEditavel(pedido);
      const { count } = await tx.itemPedido.deleteMany({ where: { id: itemId.data, pedidoId: pedido.id } });
      if (count === 0) throw new ErroNegocio("Item não encontrado.");
      await atualizarTotal(tx, pedido.id);
    });
    return { ok: true };
  } catch (erro) {
    return falha(erro, "Não foi possível remover o item.");
  }
}

export async function definirCliente(
  usuario: Sessao,
  entrada: { pedidoId: unknown; clienteId: unknown },
): Promise<Resultado> {
  if (!podeVender(usuario.perfil)) return SEM_PERMISSAO;
  const pedidoId = idSchema.safeParse(entrada.pedidoId);
  const clienteId = z.preprocess(opcional, idSchema.optional()).safeParse(entrada.clienteId);
  if (!pedidoId.success || !clienteId.success) return { ok: false, erro: "Dados inválidos." };

  try {
    await prisma.$transaction(async (tx) => {
      const pedido = verificarAcesso(usuario, await tx.pedidoVenda.findUnique({ where: { id: pedidoId.data } }));
      verificarEditavel(pedido);
      if (clienteId.data) {
        const cliente = await tx.cliente.findUnique({ where: { id: clienteId.data } });
        if (!cliente || cliente.anonimizadoEm) throw new ErroNegocio("Cliente não encontrado.");
      }
      await tx.pedidoVenda.update({ where: { id: pedido.id }, data: { clienteId: clienteId.data ?? null } });
    });
    return { ok: true };
  } catch (erro) {
    return falha(erro, "Não foi possível salvar o cliente.");
  }
}

export type PedidoResumo = {
  id: number;
  status: StatusPedido;
  valorTotal: number;
  criadoEm: Date;
  cliente: string | null;
  vendedor: string;
  quantidadeItens: number;
};

export async function listarPedidos(usuario: Sessao): Promise<PedidoResumo[]> {
  if (!podeVender(usuario.perfil)) return [];
  const pedidos = await prisma.pedidoVenda.findMany({
    where: usuario.perfil === "DIRETORIA" ? {} : { usuarioId: usuario.id },
    orderBy: { criadoEm: "desc" },
    take: 100,
    include: {
      cliente: { select: { nome: true } },
      usuario: { select: { nome: true } },
      _count: { select: { itens: true } },
    },
  });
  return pedidos.map((p) => ({
    id: p.id,
    status: p.status,
    valorTotal: Number(p.valorTotal),
    criadoEm: p.criadoEm,
    cliente: p.cliente?.nome ?? null,
    vendedor: p.usuario.nome,
    quantidadeItens: p._count.itens,
  }));
}

export type ItemDetalhe = {
  id: number;
  produtoId: number;
  codigo: string;
  nome: string;
  quantidade: number;
  precoUnitario: number;
  saldoAtual: number;
};

export type PedidoDetalhe = Omit<PedidoResumo, "quantidadeItens"> & {
  clienteId: number | null;
  editavel: boolean;
  itens: ItemDetalhe[];
};

export async function obterPedido(usuario: Sessao, id: number): Promise<PedidoDetalhe | null> {
  if (!podeVender(usuario.perfil) || !Number.isInteger(id) || id <= 0) return null;
  const p = await prisma.pedidoVenda.findUnique({
    where: { id },
    include: {
      cliente: { select: { nome: true } },
      usuario: { select: { nome: true } },
      itens: { orderBy: { id: "asc" }, include: { produto: true } },
    },
  });
  if (!p || (usuario.perfil !== "DIRETORIA" && p.usuarioId !== usuario.id)) return null;
  return {
    id: p.id,
    status: p.status,
    valorTotal: Number(p.valorTotal),
    criadoEm: p.criadoEm,
    cliente: p.cliente?.nome ?? null,
    clienteId: p.clienteId,
    vendedor: p.usuario.nome,
    editavel: pedidoEditavel(p.status),
    itens: p.itens.map((i) => ({
      id: i.id,
      produtoId: i.produtoId,
      codigo: i.produto.codigo,
      nome: i.produto.nome,
      quantidade: i.quantidade,
      precoUnitario: Number(i.precoUnitario),
      saldoAtual: i.produto.quantidadeAtual,
    })),
  };
}
