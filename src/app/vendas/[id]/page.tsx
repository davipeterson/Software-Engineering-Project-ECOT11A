import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Cabecalho } from "@/app/_componentes/Cabecalho";
import { estiloLink, estiloTextoSecundario } from "@/app/_componentes/estilos";
import { NOME_STATUS_PEDIDO, dataHora } from "@/app/_componentes/formatos";
import { obterSessao } from "@/server/auth/sessao";
import { listarClientesAtivos } from "@/server/services/ClienteService";
import { LIMITE_BUSCA, buscarProdutos, normalizarBusca } from "@/server/services/EstoqueService";
import { obterPedido } from "@/server/services/PedidoService";
import { BuscaProdutos } from "../BuscaProdutos";
import { PedidoEditor } from "./PedidoEditor";

async function DetalhePedido({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  const { id } = await params;
  const pedido = await obterPedido(sessao, Number(id));
  if (!pedido) notFound();
  const busca = normalizarBusca((await searchParams).busca);
  // Só os produtos da busca (no máximo 20), não o catálogo inteiro.
  const [{ produtos, haMais }, clientes] = pedido.editavel
    ? await Promise.all([buscarProdutos(busca), listarClientesAtivos()])
    : [{ produtos: [], haMais: false }, []];

  return (
    <>
      <h2 className="mt-6 text-xl font-semibold">Pedido nº {pedido.id}</h2>
      <p className={`mt-1 ${estiloTextoSecundario}`}>
        Situação: {NOME_STATUS_PEDIDO[pedido.status]}. Criado em {dataHora.format(pedido.criadoEm)} por{" "}
        {pedido.vendedor}.
      </p>
      <PedidoEditor
        pedido={pedido}
        produtos={produtos}
        clientes={clientes}
        buscaProdutos={
          <BuscaProdutos
            acao={`/vendas/${pedido.id}`}
            busca={busca}
            encontrados={produtos.length}
            haMais={haMais}
            limite={LIMITE_BUSCA}
          />
        }
      />
    </>
  );
}

export default function PedidoPage({ params, searchParams }: PageProps<"/vendas/[id]">) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Cabecalho titulo="Vendas" />
      <p className="mt-4">
        <Link href="/vendas" className={estiloLink}>
          Voltar para os pedidos
        </Link>
      </p>
      <Suspense fallback={<p className={`mt-6 ${estiloTextoSecundario}`}>Carregando pedido...</p>}>
        <DetalhePedido params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
