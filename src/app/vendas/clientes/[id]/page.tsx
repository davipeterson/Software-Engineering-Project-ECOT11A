import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Cabecalho } from "@/app/_componentes/Cabecalho";
import { estiloLink, estiloTextoSecundario } from "@/app/_componentes/estilos";
import { dataHora } from "@/app/_componentes/formatos";
import { obterSessao } from "@/server/auth/sessao";
import { obterCliente } from "@/server/services/ClienteService";
import { FormCliente, FormExcluirCliente } from "../FormCliente";

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  const { id } = await params;
  const cliente = await obterCliente(Number(id));
  if (!cliente) notFound();

  return (
    <>
      <p className={`mt-6 ${estiloTextoSecundario}`}>
        {cliente.consentimentoEm
          ? `Consentimento registrado em ${dataHora.format(cliente.consentimentoEm)}.`
          : "Sem consentimento registrado."}{" "}
        Pedidos: {cliente.pedidos}.
      </p>
      <section className="mt-6">
        <FormCliente cliente={{ id: cliente.id, nome: cliente.nome, email: cliente.email }} />
      </section>
      {cliente.pedidos === 0 && (
        <section aria-labelledby="titulo-excluir" className="mt-10 border-t border-zinc-300 pt-6 dark:border-zinc-700">
          <h2 id="titulo-excluir" className="mb-3 text-lg font-semibold">
            Excluir cliente
          </h2>
          <FormExcluirCliente id={cliente.id} />
        </section>
      )}
    </>
  );
}

export default function ClientePage({ params }: PageProps<"/vendas/clientes/[id]">) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Cabecalho titulo="Cliente" />
      <p className="mt-4">
        <Link href="/vendas/clientes" className={estiloLink}>
          Voltar para os clientes
        </Link>
      </p>
      <Suspense fallback={<p className={`mt-6 ${estiloTextoSecundario}`}>Carregando cliente...</p>}>
        <Conteudo params={params} />
      </Suspense>
    </main>
  );
}
