"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { EstadoForm } from "@/app/_componentes/EstadoForm";
import { obterSessao } from "@/server/auth/sessao";
import { atualizarCliente, criarCliente, excluirCliente } from "@/server/services/ClienteService";

export async function salvarClienteAction(estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  const id = Number(formData.get("id") || 0);
  const dados = { nome: formData.get("nome"), email: formData.get("email") };
  const resultado = id
    ? await atualizarCliente(sessao, id, dados)
    : await criarCliente(sessao, { ...dados, consentimento: formData.get("consentimento") === "on" });
  if (!resultado.ok) return { erro: resultado.erro, versao: estado.versao };
  revalidatePath("/vendas/clientes");
  if (!id) redirect("/vendas/clientes");
  return { sucesso: "Cliente atualizado.", versao: estado.versao + 1 };
}

export async function excluirClienteAction(estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  if (formData.get("confirmar") !== "on") {
    return { erro: "Marque a confirmação para excluir o cliente.", versao: estado.versao };
  }
  const resultado = await excluirCliente(sessao, Number(formData.get("id")));
  if (!resultado.ok) return { erro: resultado.erro, versao: estado.versao };
  revalidatePath("/vendas/clientes");
  redirect("/vendas/clientes");
}
