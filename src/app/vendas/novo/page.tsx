import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cabecalho } from "@/app/_componentes/Cabecalho";
import { estiloLink, estiloTextoSecundario } from "@/app/_componentes/estilos";
import { obterSessao } from "@/server/auth/sessao";
import { listarProdutos } from "@/server/services/EstoqueService";
import { obterRascunhoAtual } from "@/server/services/PedidoService";
import { FormItem } from "../FormItem";

async function NovoPedido() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  // Um rascunho aberto é retomado em vez de criar outro pedido.
  const rascunho = await obterRascunhoAtual(sessao);
  if (rascunho) redirect(`/vendas/${rascunho}`);
  const produtos = await listarProdutos();

  return (
    <section className="mt-6">
      <p className={`mb-4 ${estiloTextoSecundario}`}>
        Adicione o primeiro item. O pedido é salvo como rascunho automaticamente a cada item.
      </p>
      <FormItem produtos={produtos} />
    </section>
  );
}

export default function NovoPedidoPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Cabecalho titulo="Novo pedido" />
      <p className="mt-4">
        <Link href="/vendas" className={estiloLink}>
          Voltar para os pedidos
        </Link>
      </p>
      <Suspense fallback={<p className={`mt-6 ${estiloTextoSecundario}`}>Carregando...</p>}>
        <NovoPedido />
      </Suspense>
    </main>
  );
}
