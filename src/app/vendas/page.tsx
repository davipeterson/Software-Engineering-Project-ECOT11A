import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cabecalho } from "@/app/_componentes/Cabecalho";
import {
  estiloBotao,
  estiloCelula,
  estiloLink,
  estiloTabela,
  estiloTextoSecundario,
} from "@/app/_componentes/estilos";
import { NOME_STATUS_PEDIDO, dataHora, moeda } from "@/app/_componentes/formatos";
import { obterSessao } from "@/server/auth/sessao";
import { listarPedidos, obterRascunhoAtual } from "@/server/services/PedidoService";

async function ListaPedidos() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  const [pedidos, rascunho] = await Promise.all([listarPedidos(sessao), obterRascunhoAtual(sessao)]);

  return (
    <>
      <p className="mt-6 flex flex-wrap items-center gap-4">
        <Link href="/vendas/novo" className={`inline-block ${estiloBotao}`}>
          {rascunho ? "Continuar pedido em rascunho" : "Novo pedido"}
        </Link>
        <Link href="/vendas/clientes" className={estiloLink}>
          Clientes
        </Link>
      </p>
      <section aria-labelledby="titulo-pedidos" className="mt-8">
        <h2 id="titulo-pedidos" className="mb-3 text-lg font-semibold">
          {sessao.perfil === "DIRETORIA" ? "Pedidos" : "Meus pedidos"}
        </h2>
        {pedidos.length === 0 ? (
          <p className={estiloTextoSecundario}>Nenhum pedido registrado.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={estiloTabela}>
              <thead>
                <tr>
                  <th className={estiloCelula}>Pedido</th>
                  <th className={estiloCelula}>Criado em</th>
                  <th className={estiloCelula}>Cliente</th>
                  {sessao.perfil === "DIRETORIA" && <th className={estiloCelula}>Vendedor</th>}
                  <th className={`${estiloCelula} text-right`}>Itens</th>
                  <th className={`${estiloCelula} text-right`}>Total</th>
                  <th className={estiloCelula}>Situação</th>
                </tr>
              </thead>
              <tbody>
                {pedidos.map((p) => (
                  <tr key={p.id}>
                    <td className={estiloCelula}>
                      <Link href={`/vendas/${p.id}`} className={estiloLink}>
                        Nº {p.id}
                      </Link>
                    </td>
                    <td className={estiloCelula}>{dataHora.format(p.criadoEm)}</td>
                    <td className={estiloCelula}>{p.cliente ?? "Não informado"}</td>
                    {sessao.perfil === "DIRETORIA" && <td className={estiloCelula}>{p.vendedor}</td>}
                    <td className={`${estiloCelula} text-right`}>{p.quantidadeItens}</td>
                    <td className={`${estiloCelula} text-right`}>{moeda.format(p.valorTotal)}</td>
                    <td className={estiloCelula}>{NOME_STATUS_PEDIDO[p.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

export default function VendasPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Cabecalho titulo="Vendas" />
      <Suspense fallback={<p className={`mt-6 ${estiloTextoSecundario}`}>Carregando pedidos...</p>}>
        <ListaPedidos />
      </Suspense>
    </main>
  );
}
