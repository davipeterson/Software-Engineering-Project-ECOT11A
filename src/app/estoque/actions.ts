"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obterSessao } from "@/server/auth/sessao";
import { registrarMovimentacao } from "@/server/services/EstoqueService";

export type EstadoMovimentacao = { erro?: string; sucesso?: string; versao: number };

export async function movimentar(estado: EstadoMovimentacao, formData: FormData): Promise<EstadoMovimentacao> {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");

  const resultado = await registrarMovimentacao(sessao, {
    produtoId: formData.get("produtoId"),
    tipo: formData.get("tipo"),
    quantidade: formData.get("quantidade"),
    justificativa: formData.get("justificativa") ?? undefined,
  });
  if (!resultado.ok) return { erro: resultado.erro, versao: estado.versao };

  revalidatePath("/estoque");
  return { sucesso: `Movimentação registrada. Novo saldo: ${resultado.saldo}.`, versao: estado.versao + 1 };
}
