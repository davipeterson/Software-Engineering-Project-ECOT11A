import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Cabecalho } from "@/app/_componentes/Cabecalho";
import { estiloCelula, estiloTabela, estiloTextoSecundario } from "@/app/_componentes/estilos";
import { obterSessao } from "@/server/auth/sessao";
import { listarProdutos, podeMovimentarEstoque } from "@/server/services/EstoqueService";
import { FormMovimentacao } from "./FormMovimentacao";

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

async function ConteudoEstoque() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  const produtos = await listarProdutos();

  return (
    <>
      <section aria-labelledby="titulo-produtos" className="mt-8">
        <h2 id="titulo-produtos" className="mb-3 text-lg font-semibold">
          Produtos
        </h2>
        {produtos.length === 0 ? (
          <p className={estiloTextoSecundario}>Nenhum produto cadastrado.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={estiloTabela}>
              <thead>
                <tr>
                  <th className={estiloCelula}>Código</th>
                  <th className={estiloCelula}>Produto</th>
                  <th className={estiloCelula}>Categoria</th>
                  <th className={`${estiloCelula} text-right`}>Saldo</th>
                  <th className={`${estiloCelula} text-right`}>Mínimo</th>
                  <th className={`${estiloCelula} text-right`}>Preço</th>
                </tr>
              </thead>
              <tbody>
                {produtos.map((p) => (
                  <tr key={p.id}>
                    <td className={estiloCelula}>{p.codigo}</td>
                    <td className={estiloCelula}>{p.nome}</td>
                    <td className={estiloCelula}>{p.categoria}</td>
                    <td className={`${estiloCelula} text-right`}>{p.quantidadeAtual}</td>
                    <td className={`${estiloCelula} text-right`}>{p.quantidadeMinima}</td>
                    <td className={`${estiloCelula} text-right`}>{moeda.format(p.preco)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="titulo-movimentacao" className="mt-10">
        <h2 id="titulo-movimentacao" className="mb-3 text-lg font-semibold">
          Entrada e saída
        </h2>
        {podeMovimentarEstoque(sessao.perfil) ? (
          <FormMovimentacao
            produtos={produtos.map(({ id, codigo, nome, quantidadeAtual }) => ({ id, codigo, nome, quantidadeAtual }))}
          />
        ) : (
          <p className={estiloTextoSecundario}>Seu perfil pode apenas consultar os saldos.</p>
        )}
      </section>
    </>
  );
}

export default function EstoquePage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Cabecalho titulo="Estoque" />
      <Suspense fallback={<p className={`mt-8 ${estiloTextoSecundario}`}>Carregando produtos...</p>}>
        <ConteudoEstoque />
      </Suspense>
    </main>
  );
}
