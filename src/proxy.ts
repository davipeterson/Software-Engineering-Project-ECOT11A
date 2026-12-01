import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO, criarToken, opcoesCookie, verificarToken } from "@/server/auth/jwt";
import { PAGINA_INICIAL, ehLeitura, podeAcessar } from "@/server/auth/permissoes";

// Só valida o JWT e o perfil que está nele. Nunca importar Prisma aqui.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // A rota de saída apaga o cookie; o proxy não pode renová-lo aqui.
  if (pathname === "/sair") return NextResponse.next();

  const sessao = await verificarToken(request.cookies.get(COOKIE_SESSAO)?.value);

  if (pathname === "/login") {
    if (sessao) return NextResponse.redirect(new URL(PAGINA_INICIAL[sessao.perfil], request.url));
    return NextResponse.next();
  }

  if (!sessao) {
    const resposta = NextResponse.redirect(new URL("/login", request.url));
    resposta.cookies.delete(COOKIE_SESSAO);
    return resposta;
  }

  let resposta: NextResponse;
  if (pathname === "/") {
    resposta = NextResponse.redirect(new URL(PAGINA_INICIAL[sessao.perfil], request.url));
  } else if (podeAcessar(sessao.perfil, pathname, request.method)) {
    resposta = NextResponse.next();
  } else if (ehLeitura(request.method)) {
    resposta = NextResponse.redirect(new URL("/acesso-negado", request.url));
  } else {
    // Envio de dados sem permissão (ex.: VENDAS tentando movimentar estoque, RN002).
    resposta = new NextResponse("Acesso negado.", { status: 403 });
  }

  // Renova o token a cada requisição: a sessão expira após 30 min sem atividade.
  resposta.cookies.set(COOKIE_SESSAO, await criarToken(sessao), opcoesCookie());
  return resposta;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
