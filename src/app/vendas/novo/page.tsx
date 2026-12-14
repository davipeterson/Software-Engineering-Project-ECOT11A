import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cabecalho } from "@/app/_componentes/Cabecalho";
import { estiloLink, estiloTextoSecundario } from "@/app/_componentes/estilos";
import { obterSessao } from "@/server/auth/sessao";
import { LIMITE_BUSCA, buscarProdutos, normalizarBusca } from "@/server/services/EstoqueService";
import { obterRascunhoAtual } from "@/server/services/PedidoService";
import { BuscaProdutos } from "../BuscaProdutos";
import { FormItem } from "../FormItem";

async function NovoPedido({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  // Um rascunho aberto é retomado em vez de criar outro pedido.
  const rascunho = await obterRascunhoAtual(sessao);
  if (rascunho) redirect(`/vendas/${rascunho}`);
  const busca = normalizarBusca((await searchParams).busca);
  // Só os produtos da busca (no máximo 20), não o catálogo inteiro.
  const { produtos, haMais } = await buscarProdutos(busca);

  return (
    <section className="mt-6">
      <p className={`mb-4 ${estiloTextoSecundario}`}>
        Adicione o primeiro item. O pedido é salvo como rascunho automaticamente a cada item.
      </p>
      <BuscaProdutos
        acao="/vendas/novo"
        busca={busca}
        encontrados={produtos.length}
        haMais={haMais}
        limite={LIMITE_BUSCA}
      />
      <FormItem produtos={produtos} />
    </section>
  );
}

export default function NovoPedidoPage({ searchParams }: PageProps<"/vendas/novo">) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Cabecalho titulo="Novo pedido" />
      <p className="mt-4">
        <Link href="/vendas" className={estiloLink}>
          Voltar para os pedidos
        </Link>
      </p>
      <Suspense fallback={<p className={`mt-6 ${estiloTextoSecundario}`}>Carregando...</p>}>
        <NovoPedido searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
