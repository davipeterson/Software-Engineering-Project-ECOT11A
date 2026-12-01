"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obterSessao } from "@/server/auth/sessao";
import {
  adicionarItem,
  confirmarPedido,
  definirCliente,
  removerItem,
  type ErrosItens,
} from "@/server/services/PedidoService";

export type EstadoAcao = { erro?: string; versao: number };

async function sessaoObrigatoria() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  return sessao;
}

export async function adicionarItemAction(estado: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const sessao = await sessaoObrigatoria();
  const pedidoId = formData.get("pedidoId");
  const resultado = await adicionarItem(sessao, {
    pedidoId,
    produtoId: formData.get("produtoId"),
    quantidade: formData.get("quantidade"),
  });
  if (!resultado.ok) return { erro: resultado.erro, versao: estado.versao };

  // Primeiro item: o rascunho acabou de ser criado.
  if (!pedidoId) redirect(`/vendas/${resultado.pedidoId}`);
  revalidatePath(`/vendas/${resultado.pedidoId}`);
  return { versao: estado.versao + 1 };
}

export async function removerItemAction(estado: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const sessao = await sessaoObrigatoria();
  const pedidoId = formData.get("pedidoId");
  const resultado = await removerItem(sessao, { pedidoId, itemId: formData.get("itemId") });
  if (!resultado.ok) return { erro: resultado.erro, versao: estado.versao };
  revalidatePath(`/vendas/${pedidoId}`);
  return { versao: estado.versao + 1 };
}

export async function definirClienteAction(estado: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const sessao = await sessaoObrigatoria();
  const pedidoId = formData.get("pedidoId");
  const resultado = await definirCliente(sessao, { pedidoId, clienteId: formData.get("clienteId") });
  if (!resultado.ok) return { erro: resultado.erro, versao: estado.versao };
  revalidatePath(`/vendas/${pedidoId}`);
  return { versao: estado.versao + 1 };
}

export type EstadoConfirmacao = {
  erro?: string;
  errosItens?: ErrosItens;
  // Itens no momento da tentativa: os erros só valem enquanto o pedido não mudar.
  assinatura?: string;
  sucesso?: string;
};

export async function confirmarAction(_estado: EstadoConfirmacao, formData: FormData): Promise<EstadoConfirmacao> {
  const sessao = await sessaoObrigatoria();
  const pedidoId = formData.get("pedidoId");
  const resultado = await confirmarPedido(sessao, pedidoId);
  revalidatePath(`/vendas/${pedidoId}`);
  if (!resultado.ok) {
    return {
      erro: resultado.erro,
      errosItens: resultado.errosItens,
      assinatura: String(formData.get("assinatura") ?? ""),
    };
  }
  return { sucesso: "Pedido confirmado. O estoque foi atualizado automaticamente." };
}
