import Link from "next/link";
import { Cabecalho } from "@/app/_componentes/Cabecalho";
import { estiloLink } from "@/app/_componentes/estilos";
import { FormCliente } from "../FormCliente";

// O proxy já restringe /vendas a VENDAS e DIRETORIA.
export default function NovoClientePage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Cabecalho titulo="Novo cliente" />
      <p className="mt-4">
        <Link href="/vendas/clientes" className={estiloLink}>
          Voltar para os clientes
        </Link>
      </p>
      <section className="mt-6">
        <FormCliente />
      </section>
    </main>
  );
}
