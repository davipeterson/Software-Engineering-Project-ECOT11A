import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Cabecalho } from "@/app/_componentes/Cabecalho";
import { estiloLink, estiloTextoSecundario } from "@/app/_componentes/estilos";
import { NOME_STATUS_PEDIDO, dataHora } from "@/app/_componentes/formatos";
import { obterSessao } from "@/server/auth/sessao";
import { listarClientesAtivos } from "@/server/services/ClienteService";
import { listarProdutos } from "@/server/services/EstoqueService";
import { obterPedido } from "@/server/services/PedidoService";
import { PedidoEditor } from "./PedidoEditor";

async function DetalhePedido({ params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  const { id } = await params;
  const pedido = await obterPedido(sessao, Number(id));
  if (!pedido) notFound();
  const [produtos, clientes] = pedido.editavel
    ? await Promise.all([listarProdutos(), listarClientesAtivos()])
    : [[], []];

  return (
    <>
      <h2 className="mt-6 text-xl font-semibold">Pedido nº {pedido.id}</h2>
      <p className={`mt-1 ${estiloTextoSecundario}`}>
        Situação: {NOME_STATUS_PEDIDO[pedido.status]}. Criado em {dataHora.format(pedido.criadoEm)} por{" "}
        {pedido.vendedor}.
      </p>
      <PedidoEditor pedido={pedido} produtos={produtos} clientes={clientes} />
    </>
  );
}

export default function PedidoPage({ params }: PageProps<"/vendas/[id]">) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Cabecalho titulo="Vendas" />
      <p className="mt-4">
        <Link href="/vendas" className={estiloLink}>
          Voltar para os pedidos
        </Link>
      </p>
      <Suspense fallback={<p className={`mt-6 ${estiloTextoSecundario}`}>Carregando pedido...</p>}>
        <DetalhePedido params={params} />
      </Suspense>
    </main>
  );
}
