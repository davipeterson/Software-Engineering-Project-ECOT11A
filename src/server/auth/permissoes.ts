import type { Perfil } from "./jwt";

// Usado pelo proxy: só regras puras, nunca Prisma.
// Fonte: tabela de permissões do briefing (RF003 e RN002).

export const PAGINA_INICIAL: Record<Perfil, string> = {
  ESTOQUE: "/estoque",
  VENDAS: "/vendas",
  FINANCEIRO: "/financeiro",
  RH: "/rh",
  DIRETORIA: "/painel",
};

type Regra = {
  prefixo: string;
  // Perfis que podem abrir as páginas (GET).
  leitura: readonly Perfil[];
  // Perfis que podem enviar dados (POST, server actions etc.).
  escrita: readonly Perfil[];
};

// A DIRETORIA acessa tudo e não precisa aparecer aqui.
const REGRAS: readonly Regra[] = [
  // VENDAS vê os saldos, mas não movimenta estoque (RN002).
  { prefixo: "/estoque", leitura: ["ESTOQUE", "VENDAS"], escrita: ["ESTOQUE"] },
  { prefixo: "/vendas", leitura: ["VENDAS"], escrita: ["VENDAS"] },
  { prefixo: "/financeiro", leitura: ["FINANCEIRO"], escrita: ["FINANCEIRO"] },
  { prefixo: "/rh", leitura: ["RH"], escrita: ["RH"] },
  { prefixo: "/painel", leitura: [], escrita: [] },
  // A tabela não cita LGPD; fica só com a Diretoria até a T11.
  { prefixo: "/lgpd", leitura: [], escrita: [] },
];

function casaPrefixo(pathname: string, prefixo: string) {
  return pathname === prefixo || pathname.startsWith(`${prefixo}/`);
}

export function ehLeitura(metodo: string) {
  return metodo === "GET" || metodo === "HEAD";
}

// Rotas sem regra (/, /perfil, /acesso-negado) valem para qualquer usuário logado.
export function podeAcessar(perfil: Perfil, pathname: string, metodo: string): boolean {
  if (perfil === "DIRETORIA") return true;
  const regra = REGRAS.find((r) => casaPrefixo(pathname, r.prefixo));
  if (!regra) return true;
  const permitidos = ehLeitura(metodo) ? regra.leitura : regra.escrita;
  return permitidos.includes(perfil);
}
