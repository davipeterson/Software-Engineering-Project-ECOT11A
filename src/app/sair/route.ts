import { NextResponse } from "next/server";
import { COOKIE_SESSAO } from "@/server/auth/jwt";

// Saída por rota própria: assim o POST não vai para a página do setor,
// e o proxy pode barrar envios de dados nas rotas sem permissão de escrita.
export async function POST(request: Request) {
  const resposta = NextResponse.redirect(new URL("/login", request.url), 303);
  resposta.cookies.delete(COOKIE_SESSAO);
  return resposta;
}
