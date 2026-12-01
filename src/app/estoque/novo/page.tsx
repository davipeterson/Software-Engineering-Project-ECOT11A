import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cabecalho } from "@/app/_componentes/Cabecalho";
import { estiloLink, estiloTextoSecundario } from "@/app/_componentes/estilos";
import { obterSessao } from "@/server/auth/sessao";
import { podeGerenciarProdutos } from "@/server/services/EstoqueService";
import { FormProduto } from "../FormProduto";

async function Conteudo() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  if (!podeGerenciarProdutos(sessao.perfil)) redirect("/acesso-negado");
  return (
    <section className="mt-6">
      <p className={`mb-4 ${estiloTextoSecundario}`}>
        O produto começa com saldo zero. Registre a primeira entrada na tela de estoque.
      </p>
      <FormProduto />
    </section>
  );
}

export default function NovoProdutoPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Cabecalho titulo="Novo produto" />
      <p className="mt-4">
        <Link href="/estoque" className={estiloLink}>
          Voltar para a lista de produtos
        </Link>
      </p>
      <Suspense fallback={<p className={`mt-6 ${estiloTextoSecundario}`}>Carregando...</p>}>
        <Conteudo />
      </Suspense>
    </main>
  );
}
