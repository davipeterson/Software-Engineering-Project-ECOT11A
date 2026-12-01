import { describe, expect, it } from "vitest";
import { PAGINA_INICIAL, podeAcessar } from "@/server/auth/permissoes";

describe("tabela de permissões do proxy (RF003, RN002)", () => {
  it("cada perfil tem a página inicial do seu setor", () => {
    expect(PAGINA_INICIAL).toEqual({
      ESTOQUE: "/estoque",
      VENDAS: "/vendas",
      FINANCEIRO: "/financeiro",
      RH: "/rh",
      DIRETORIA: "/painel",
    });
  });

  it("VENDAS consulta o estoque, mas não envia dados para ele (RN002)", () => {
    expect(podeAcessar("VENDAS", "/estoque", "GET")).toBe(true);
    expect(podeAcessar("VENDAS", "/estoque", "POST")).toBe(false);
    expect(podeAcessar("VENDAS", "/estoque/3", "POST")).toBe(false);
  });

  it("ESTOQUE movimenta o estoque e não abre Vendas", () => {
    expect(podeAcessar("ESTOQUE", "/estoque", "POST")).toBe(true);
    expect(podeAcessar("ESTOQUE", "/vendas", "GET")).toBe(false);
    expect(podeAcessar("ESTOQUE", "/vendas/novo", "GET")).toBe(false);
  });

  it("FINANCEIRO e RH ficam restritos ao próprio setor", () => {
    expect(podeAcessar("FINANCEIRO", "/estoque", "GET")).toBe(false);
    expect(podeAcessar("FINANCEIRO", "/financeiro", "POST")).toBe(true);
    expect(podeAcessar("RH", "/painel", "GET")).toBe(false);
    expect(podeAcessar("RH", "/rh", "GET")).toBe(true);
  });

  it("DIRETORIA acessa tudo", () => {
    for (const rota of ["/estoque", "/vendas", "/financeiro", "/rh", "/painel", "/lgpd"]) {
      expect(podeAcessar("DIRETORIA", rota, "POST")).toBe(true);
    }
  });

  it("rotas comuns valem para qualquer perfil logado", () => {
    expect(podeAcessar("RH", "/perfil", "POST")).toBe(true);
    expect(podeAcessar("VENDAS", "/acesso-negado", "GET")).toBe(true);
  });

  it("não confunde prefixo parecido com o módulo", () => {
    expect(podeAcessar("RH", "/estoque-extra", "GET")).toBe(true);
  });
});
