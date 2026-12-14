"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obterSessao } from "@/server/auth/sessao";
import type { EstadoForm } from "@/app/_componentes/EstadoForm";
import {
  atualizarProduto,
  criarProduto,
  desativarProduto,
  registrarMovimentacao,
} from "@/server/services/EstoqueService";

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
  revalidatePath(`/estoque/${Number(formData.get("produtoId"))}`);
  return { sucesso: `Movimentação registrada. Novo saldo: ${resultado.saldo}.`, versao: estado.versao + 1 };
}

export async function salvarProdutoAction(estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  const id = Number(formData.get("id") || 0);
  const dados = {
    codigo: formData.get("codigo"),
    nome: formData.get("nome"),
    categoria: formData.get("categoria"),
    quantidadeMinima: formData.get("quantidadeMinima"),
    preco: formData.get("preco"),
  };
  const resultado = id ? await atualizarProduto(sessao, id, dados) : await criarProduto(sessao, dados);
  if (!resultado.ok) return { erro: resultado.erro, versao: estado.versao };
  revalidatePath("/estoque");
  redirect(`/estoque/${"id" in resultado ? resultado.id : id}`);
}

export async function desativarProdutoAction(estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  if (formData.get("confirmar") !== "on") {
    return { erro: "Marque a confirmação para excluir o produto.", versao: estado.versao };
  }
  const resultado = await desativarProduto(sessao, Number(formData.get("id")));
  if (!resultado.ok) return { erro: resultado.erro, versao: estado.versao };
  revalidatePath("/estoque");
  redirect("/estoque");
}
