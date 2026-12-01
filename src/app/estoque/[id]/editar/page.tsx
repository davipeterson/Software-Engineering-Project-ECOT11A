import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Cabecalho } from "@/app/_componentes/Cabecalho";
import { estiloLink, estiloTextoSecundario } from "@/app/_componentes/estilos";
import { obterSessao } from "@/server/auth/sessao";
import { obterProduto, podeGerenciarProdutos } from "@/server/services/EstoqueService";
import { FormDesativarProduto, FormProduto } from "../../FormProduto";

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  if (!podeGerenciarProdutos(sessao.perfil)) redirect("/acesso-negado");
  const { id } = await params;
  const produto = await obterProduto(Number(id));
  if (!produto) notFound();
  const { codigo, nome, categoria, quantidadeMinima, preco } = produto;

  return (
    <>
      <p className="mt-4">
        <Link href={`/estoque/${produto.id}`} className={estiloLink}>
          Voltar para o produto
        </Link>
      </p>
      <section className="mt-6">
        <FormProduto produto={{ id: produto.id, codigo, nome, categoria, quantidadeMinima, preco }} />
      </section>
      <section aria-labelledby="titulo-excluir" className="mt-10 border-t border-zinc-300 pt-6 dark:border-zinc-700">
        <h2 id="titulo-excluir" className="mb-3 text-lg font-semibold">
          Excluir produto
        </h2>
        <FormDesativarProduto id={produto.id} />
      </section>
    </>
  );
}

export default function EditarProdutoPage({ params }: PageProps<"/estoque/[id]/editar">) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Cabecalho titulo="Editar produto" />
      <Suspense fallback={<p className={`mt-6 ${estiloTextoSecundario}`}>Carregando...</p>}>
        <Conteudo params={params} />
      </Suspense>
    </main>
  );
}
