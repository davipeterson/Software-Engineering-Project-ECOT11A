import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Cabecalho } from "@/app/_componentes/Cabecalho";
import {
  estiloAlerta,
  estiloCelula,
  estiloLink,
  estiloTabela,
  estiloTextoSecundario,
} from "@/app/_componentes/estilos";
import { NOME_MOVIMENTACAO, dataHora, moeda } from "@/app/_componentes/formatos";
import { obterSessao } from "@/server/auth/sessao";
import {
  estaAbaixoDoMinimo,
  obterProduto,
  podeGerenciarProdutos,
  podeMovimentarEstoque,
} from "@/server/services/EstoqueService";
import { FormMovimentacao } from "../FormMovimentacao";

async function DetalheProduto({ params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  const { id } = await params;
  const produto = await obterProduto(Number(id));
  if (!produto) notFound();

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">
          {produto.codigo} {produto.nome}
        </h2>
        {podeGerenciarProdutos(sessao.perfil) && (
          <Link href={`/estoque/${produto.id}/editar`} className={estiloLink}>
            Editar produto
          </Link>
        )}
      </div>
      {estaAbaixoDoMinimo(produto) && (
        <p role="alert" className={`mt-4 ${estiloAlerta}`}>
          Saldo no estoque mínimo ou abaixo dele. Providencie reposição.
        </p>
      )}
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
        <div>
          <dt className={estiloTextoSecundario}>Categoria</dt>
          <dd className="font-medium">{produto.categoria}</dd>
        </div>
        <div>
          <dt className={estiloTextoSecundario}>Saldo</dt>
          <dd className="font-medium">{produto.quantidadeAtual}</dd>
        </div>
        <div>
          <dt className={estiloTextoSecundario}>Mínimo</dt>
          <dd className="font-medium">{produto.quantidadeMinima}</dd>
        </div>
        <div>
          <dt className={estiloTextoSecundario}>Preço</dt>
          <dd className="font-medium">{moeda.format(produto.preco)}</dd>
        </div>
      </dl>

      {podeMovimentarEstoque(sessao.perfil) && (
        <section aria-labelledby="titulo-movimentacao" className="mt-8">
          <h3 id="titulo-movimentacao" className="mb-3 text-lg font-semibold">
            Entrada e saída
          </h3>
          <FormMovimentacao produtoId={produto.id} />
        </section>
      )}

      <section aria-labelledby="titulo-historico" className="mt-8">
        <h3 id="titulo-historico" className="mb-3 text-lg font-semibold">
          Histórico de movimentações
        </h3>
        {produto.movimentacoes.length === 0 ? (
          <p className={estiloTextoSecundario}>Nenhuma movimentação registrada.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={estiloTabela}>
              <thead>
                <tr>
                  <th className={estiloCelula}>Data e hora</th>
                  <th className={estiloCelula}>Tipo</th>
                  <th className={`${estiloCelula} text-right`}>Quantidade</th>
                  <th className={estiloCelula}>Justificativa</th>
                  <th className={estiloCelula}>Usuário</th>
                </tr>
              </thead>
              <tbody>
                {produto.movimentacoes.map((m) => (
                  <tr key={m.id}>
                    <td className={estiloCelula}>{dataHora.format(m.dataHora)}</td>
                    <td className={estiloCelula}>{NOME_MOVIMENTACAO[m.tipo]}</td>
                    <td className={`${estiloCelula} text-right`}>{m.quantidade}</td>
                    <td className={estiloCelula}>{m.justificativa ?? ""}</td>
                    <td className={estiloCelula}>{m.usuario}</td>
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

export default function ProdutoPage({ params }: PageProps<"/estoque/[id]">) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Cabecalho titulo="Estoque" />
      <p className="mt-4">
        <Link href="/estoque" className={estiloLink}>
          Voltar para a lista de produtos
        </Link>
      </p>
      <Suspense fallback={<p className={`mt-6 ${estiloTextoSecundario}`}>Carregando produto...</p>}>
        <DetalheProduto params={params} />
      </Suspense>
    </main>
  );
}
