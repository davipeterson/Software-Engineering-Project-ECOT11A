import { prisma } from "@/server/db";

export type ClienteOpcao = { id: number; nome: string };

// Clientes anonimizados (LGPD) não aparecem para novos pedidos.
export async function listarClientesAtivos(): Promise<ClienteOpcao[]> {
  return prisma.cliente.findMany({
    where: { anonimizadoEm: null },
    select: { id: true, nome: true },
    orderBy: { nome: "asc" },
  });
}
