import type { Prisma } from "@/generated/prisma/client";

export type RegistroAuditoria = {
  entidade: string;
  entidadeId: number;
  acao: string;
  valorAnterior?: unknown;
  valorNovo?: unknown;
  usuarioId: number;
};

function serializar(valor: unknown): string | null {
  if (valor === undefined || valor === null) return null;
  return typeof valor === "string" ? valor : JSON.stringify(valor);
}

function paraDados(registro: RegistroAuditoria) {
  return {
    entidade: registro.entidade,
    entidadeId: registro.entidadeId,
    acao: registro.acao,
    valorAnterior: serializar(registro.valorAnterior),
    valorNovo: serializar(registro.valorNovo),
    usuarioId: registro.usuarioId,
  };
}

// Sempre recebe o client da transação: o log só existe se a alteração for gravada.
export async function registrarAuditoria(tx: Prisma.TransactionClient, registro: RegistroAuditoria) {
  await tx.logAuditoria.create({ data: paraDados(registro) });
}

// Vários registros em uma única consulta (usado na confirmação de pedido).
export async function registrarAuditorias(tx: Prisma.TransactionClient, registros: RegistroAuditoria[]) {
  if (registros.length > 0) await tx.logAuditoria.createMany({ data: registros.map(paraDados) });
}
