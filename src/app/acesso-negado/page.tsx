import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { obterSessao } from "@/server/auth/sessao";
import { PAGINA_INICIAL } from "@/server/auth/permissoes";
import { Cabecalho } from "@/app/_componentes/Cabecalho";

export const metadata: Metadata = { title: "Acesso negado | ERP" };

async function LinkPaginaInicial() {
  const sessao = await obterSessao();
  if (!sessao) return null;
  return (
    <Link href={PAGINA_INICIAL[sessao.perfil]} className="font-medium text-blue-800 underline dark:text-blue-300">
      Voltar para a página inicial do seu setor
    </Link>
  );
}

export default function AcessoNegadoPage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <Cabecalho titulo="Acesso negado" />
      <div role="alert" className="mt-6 rounded border border-red-300 bg-red-50 px-4 py-3 text-red-900">
        Seu perfil não tem permissão para acessar esta página.
      </div>
      <p className="mt-4">
        <Suspense fallback={null}>
          <LinkPaginaInicial />
        </Suspense>
      </p>
    </main>
  );
}
