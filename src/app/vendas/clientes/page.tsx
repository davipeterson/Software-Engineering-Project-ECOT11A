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
import { obterSessao } from "@/server/auth/sessao";
import { listarClientes } from "@/server/services/ClienteService";

async function ListaClientes() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  const clientes = await listarClientes();

  return (
    <section className="mt-6">
      <p className="mb-6">
        <Link href="/vendas/clientes/novo" className={`inline-block ${estiloBotao}`}>
          Novo cliente
        </Link>
      </p>
      {clientes.length === 0 ? (
        <p className={estiloTextoSecundario}>Nenhum cliente cadastrado.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className={estiloTabela}>
            <thead>
              <tr>
                <th className={estiloCelula}>Nome</th>
                <th className={estiloCelula}>E-mail</th>
                <th className={`${estiloCelula} text-right`}>Pedidos</th>
              </tr>
            </thead>
            <tbody>
              {clientes.map((c) => (
                <tr key={c.id}>
                  <td className={estiloCelula}>
                    <Link href={`/vendas/clientes/${c.id}`} className={estiloLink}>
                      {c.nome}
                    </Link>
                  </td>
                  <td className={estiloCelula}>{c.email ?? "Não informado"}</td>
                  <td className={`${estiloCelula} text-right`}>{c.pedidos}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function ClientesPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Cabecalho titulo="Clientes" />
      <p className="mt-4">
        <Link href="/vendas" className={estiloLink}>
          Voltar para os pedidos
        </Link>
      </p>
      <Suspense fallback={<p className={`mt-6 ${estiloTextoSecundario}`}>Carregando clientes...</p>}>
        <ListaClientes />
      </Suspense>
    </main>
  );
}
