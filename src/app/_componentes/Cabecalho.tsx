import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { obterSessao } from "@/server/auth/sessao";
import { podeAcessar } from "@/server/auth/permissoes";
import { estiloBotaoSecundario, estiloLink } from "./estilos";

const MODULOS = [
  { href: "/estoque", nome: "Estoque" },
  { href: "/vendas", nome: "Vendas" },
  { href: "/financeiro", nome: "Financeiro" },
  { href: "/rh", nome: "RH" },
  { href: "/painel", nome: "Painel" },
];

async function UsuarioLogado() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  const modulos = MODULOS.filter((m) => podeAcessar(sessao.perfil, m.href, "GET"));

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <nav aria-label="Módulos">
        <ul className="flex flex-wrap gap-4 text-sm">
          {modulos.map((m) => (
            <li key={m.href}>
              <Link href={m.href} className={estiloLink}>
                {m.nome}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="text-sm text-zinc-800 dark:text-zinc-100">
        <Link href="/perfil" className={estiloLink}>
          {sessao.nome}
        </Link>{" "}
        <span className="text-zinc-700 dark:text-zinc-300">({sessao.perfil})</span>
      </p>
      <form action="/sair" method="post">
        <button type="submit" className={estiloBotaoSecundario}>
          Sair
        </button>
      </form>
    </div>
  );
}

export function Cabecalho({ titulo }: { titulo: string }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-2xl font-semibold">{titulo}</h1>
      <Suspense fallback={<p className="text-sm text-zinc-700 dark:text-zinc-300">Carregando...</p>}>
        <UsuarioLogado />
      </Suspense>
    </header>
  );
}

export function PaginaSetor({ titulo }: { titulo: string }) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <Cabecalho titulo={titulo} />
    </main>
  );
}
