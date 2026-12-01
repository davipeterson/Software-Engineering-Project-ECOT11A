import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Cabecalho } from "@/app/_componentes/Cabecalho";
import Link from "next/link";
import {
  estiloAlerta,
  estiloBotao,
  estiloCelula,
  estiloLink,
  estiloLinkAlerta,
  estiloLinhaAlerta,
  estiloSelo,
  estiloTabela,
  estiloTextoSecundario,
} from "@/app/_componentes/estilos";
import { moeda } from "@/app/_componentes/formatos";
import { obterSessao } from "@/server/auth/sessao";
import {
  estaAbaixoDoMinimo,
  listarProdutos,
  podeGerenciarProdutos,
  podeMovimentarEstoque,
  produtosAbaixoDoMinimo,
} from "@/server/services/EstoqueService";
import { FormMovimentacao } from "./FormMovimentacao";

async function ConteudoEstoque() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  const produtos = await listarProdutos();
  const emAlerta = produtosAbaixoDoMinimo(produtos);

  return (
    <>
      {emAlerta.length > 0 && (
        <section role="alert" aria-labelledby="titulo-alerta" className={`mt-6 ${estiloAlerta}`}>
          <h2 id="titulo-alerta" className="font-semibold">
            {emAlerta.length === 1
              ? "1 produto está no estoque mínimo ou abaixo dele"
              : `${emAlerta.length} produtos estão no estoque mínimo ou abaixo dele`}
          </h2>
          <ul className="mt-2 list-disc pl-5">
            {emAlerta.map((p) => (
              <li key={p.id}>
                <Link href={`/estoque/${p.id}`} className={estiloLinkAlerta}>
                  {p.codigo} {p.nome}
                </Link>
                : saldo {p.quantidadeAtual}, mínimo {p.quantidadeMinima}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="titulo-produtos" className="mt-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="titulo-produtos" className="text-lg font-semibold">
            Produtos
          </h2>
          {podeGerenciarProdutos(sessao.perfil) && (
            <Link href="/estoque/novo" className={estiloBotao}>
              Novo produto
            </Link>
          )}
        </div>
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
                {produtos.map((p) => {
                  const alerta = estaAbaixoDoMinimo(p);
                  return (
                    <tr key={p.id} className={alerta ? estiloLinhaAlerta : undefined}>
                      <td className={estiloCelula}>{p.codigo}</td>
                      <td className={estiloCelula}>
                        <Link href={`/estoque/${p.id}`} className={alerta ? estiloLinkAlerta : estiloLink}>
                          {p.nome}
                        </Link>
                        {alerta && (
                          <span className={estiloSelo}>{p.quantidadeAtual === 0 ? "Sem saldo" : "Abaixo do mínimo"}</span>
                        )}
                      </td>
                      <td className={estiloCelula}>{p.categoria}</td>
                      <td className={`${estiloCelula} text-right`}>{p.quantidadeAtual}</td>
                      <td className={`${estiloCelula} text-right`}>{p.quantidadeMinima}</td>
                      <td className={`${estiloCelula} text-right`}>{moeda.format(p.preco)}</td>
                    </tr>
                  );
                })}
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
