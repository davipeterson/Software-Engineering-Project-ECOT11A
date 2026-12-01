import { z } from "zod";
import { prisma } from "@/server/db";
import type { Sessao } from "@/server/auth/jwt";
import { registrarAuditoria } from "./AuditoriaService";
import { ErroNegocio, mensagemDeErro, primeiroErro, type Resultado } from "./erros";
import { podeVender } from "./PedidoService";

export type ClienteOpcao = { id: number; nome: string };

// Clientes anonimizados (LGPD) não aparecem para novos pedidos.
export async function listarClientesAtivos(): Promise<ClienteOpcao[]> {
  return prisma.cliente.findMany({
    where: { anonimizadoEm: null },
    select: { id: true, nome: true },
    orderBy: { nome: "asc" },
  });
}

// Clientes são cadastrados por VENDAS; a DIRETORIA acessa tudo.
export const podeGerenciarClientes = podeVender;

const dadosClienteSchema = z.object({
  nome: z
    .string({ error: "Informe o nome." })
    .trim()
    .min(2, "Informe o nome.")
    .max(120, "Use no máximo 120 caracteres no nome."),
  email: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(160).optional(),
  ),
});

// RE001: o cadastro exige o consentimento do titular.
export const novoClienteSchema = dadosClienteSchema.extend({
  consentimento: z.literal(true, { error: "Marque o consentimento do cliente para o uso dos dados." }),
});

export type ClienteDetalhe = {
  id: number;
  nome: string;
  email: string | null;
  consentimentoEm: Date | null;
  pedidos: number;
};

export async function listarClientes(): Promise<ClienteDetalhe[]> {
  const clientes = await prisma.cliente.findMany({
    where: { anonimizadoEm: null },
    orderBy: { nome: "asc" },
    include: { _count: { select: { pedidos: true } } },
  });
  return clientes.map((c) => ({
    id: c.id,
    nome: c.nome,
    email: c.email,
    consentimentoEm: c.consentimentoEm,
    pedidos: c._count.pedidos,
  }));
}

export async function obterCliente(id: number): Promise<ClienteDetalhe | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const c = await prisma.cliente.findFirst({
    where: { id, anonimizadoEm: null },
    include: { _count: { select: { pedidos: true } } },
  });
  if (!c) return null;
  return { id: c.id, nome: c.nome, email: c.email, consentimentoEm: c.consentimentoEm, pedidos: c._count.pedidos };
}

const SEM_PERMISSAO = { ok: false as const, erro: "Seu perfil não pode alterar o cadastro de clientes." };

export async function criarCliente(usuario: Sessao, entrada: unknown): Promise<Resultado<{ id: number }>> {
  if (!podeGerenciarClientes(usuario.perfil)) return SEM_PERMISSAO;
  const dados = novoClienteSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: primeiroErro(dados.error) };
  const { nome, email } = dados.data;

  try {
    const id = await prisma.$transaction(async (tx) => {
      const cliente = await tx.cliente.create({ data: { nome, email, consentimentoEm: new Date() } });
      await registrarAuditoria(tx, {
        entidade: "Cliente",
        entidadeId: cliente.id,
        acao: "CRIAR",
        valorNovo: { nome, email: email ?? null },
        usuarioId: usuario.id,
      });
      return cliente.id;
    });
    return { ok: true, id };
  } catch (erro) {
    console.error(erro);
    return { ok: false, erro: "Não foi possível cadastrar o cliente." };
  }
}

export async function atualizarCliente(usuario: Sessao, id: number, entrada: unknown): Promise<Resultado> {
  if (!podeGerenciarClientes(usuario.perfil)) return SEM_PERMISSAO;
  const dados = dadosClienteSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: primeiroErro(dados.error) };
  const { nome, email } = dados.data;

  try {
    await prisma.$transaction(async (tx) => {
      const anterior = await tx.cliente.findFirst({ where: { id, anonimizadoEm: null } });
      if (!anterior) throw new ErroNegocio("Cliente não encontrado.");
      await tx.cliente.update({ where: { id }, data: { nome, email: email ?? null } });
      await registrarAuditoria(tx, {
        entidade: "Cliente",
        entidadeId: id,
        acao: "EDITAR",
        valorAnterior: { nome: anterior.nome, email: anterior.email },
        valorNovo: { nome, email: email ?? null },
        usuarioId: usuario.id,
      });
    });
    return { ok: true };
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) console.error(erro);
    return { ok: false, erro: mensagemDeErro(erro, "Não foi possível salvar o cliente.") };
  }
}

// Só exclui cliente sem pedidos. Com pedidos, a remoção dos dados pessoais é a anonimização da LGPD.
export async function excluirCliente(usuario: Sessao, id: number): Promise<Resultado> {
  if (!podeGerenciarClientes(usuario.perfil)) return SEM_PERMISSAO;
  try {
    await prisma.$transaction(async (tx) => {
      const cliente = await tx.cliente.findFirst({
        where: { id, anonimizadoEm: null },
        include: { _count: { select: { pedidos: true } } },
      });
      if (!cliente) throw new ErroNegocio("Cliente não encontrado.");
      if (cliente._count.pedidos > 0) {
        throw new ErroNegocio("Este cliente tem pedidos e não pode ser excluído; os pedidos precisam ser preservados.");
      }
      await tx.cliente.delete({ where: { id } });
      await registrarAuditoria(tx, {
        entidade: "Cliente",
        entidadeId: id,
        acao: "EXCLUIR",
        valorAnterior: { nome: cliente.nome },
        usuarioId: usuario.id,
      });
    });
    return { ok: true };
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) console.error(erro);
    return { ok: false, erro: mensagemDeErro(erro, "Não foi possível excluir o cliente.") };
  }
}
