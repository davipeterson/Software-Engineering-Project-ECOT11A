"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { EstadoForm } from "@/app/_componentes/EstadoForm";
import { COOKIE_SESSAO, opcoesCookie } from "@/server/auth/jwt";
import { obterSessao } from "@/server/auth/sessao";
import { atualizarNome, trocarSenha } from "@/server/services/AuthService";

export async function atualizarNomeAction(estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  const resultado = await atualizarNome(sessao, { nome: formData.get("nome") });
  if (!resultado.ok) return { erro: resultado.erro, versao: estado.versao };
  (await cookies()).set(COOKIE_SESSAO, resultado.token, opcoesCookie());
  return { sucesso: "Nome atualizado.", versao: estado.versao + 1 };
}

export async function trocarSenhaAction(estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  const resultado = await trocarSenha(sessao, {
    senhaAtual: formData.get("senhaAtual"),
    novaSenha: formData.get("novaSenha"),
    confirmacao: formData.get("confirmacao"),
  });
  if (!resultado.ok) return { erro: resultado.erro, versao: estado.versao };
  return { sucesso: "Senha alterada.", versao: estado.versao + 1 };
}
