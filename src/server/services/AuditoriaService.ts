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

// Sempre recebe o client da transação: o log só existe se a alteração for gravada.
export async function registrarAuditoria(tx: Prisma.TransactionClient, registro: RegistroAuditoria) {
  await tx.logAuditoria.create({
    data: {
      entidade: registro.entidade,
      entidadeId: registro.entidadeId,
      acao: registro.acao,
      valorAnterior: serializar(registro.valorAnterior),
      valorNovo: serializar(registro.valorNovo),
      usuarioId: registro.usuarioId,
    },
  });
}
