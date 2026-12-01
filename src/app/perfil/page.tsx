import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Cabecalho } from "@/app/_componentes/Cabecalho";
import { estiloTextoSecundario } from "@/app/_componentes/estilos";
import { obterSessao } from "@/server/auth/sessao";
import { obterPerfil } from "@/server/services/AuthService";
import { FormNome, FormSenha } from "./FormsPerfil";

export const metadata: Metadata = { title: "Meu perfil | ERP" };

async function Conteudo() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  const perfil = await obterPerfil(sessao);
  if (!perfil) redirect("/login");

  return (
    <>
      <p className={`mt-6 ${estiloTextoSecundario}`}>
        E-mail: {perfil.email}. Setor: {perfil.setor}.
      </p>
      <section aria-labelledby="titulo-nome" className="mt-8">
        <h2 id="titulo-nome" className="mb-3 text-lg font-semibold">
          Dados pessoais
        </h2>
        <FormNome nome={perfil.nome} />
      </section>
      <section aria-labelledby="titulo-senha" className="mt-10">
        <h2 id="titulo-senha" className="mb-3 text-lg font-semibold">
          Trocar senha
        </h2>
        <FormSenha />
      </section>
    </>
  );
}

export default function PerfilPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Cabecalho titulo="Meu perfil" />
      <Suspense fallback={<p className={`mt-6 ${estiloTextoSecundario}`}>Carregando...</p>}>
        <Conteudo />
      </Suspense>
    </main>
  );
}
