import { describe, expect, it } from "vitest";
import { criarToken, verificarToken } from "@/server/auth/jwt";

describe("token de sessão", () => {
  it("gera e valida um token com id, nome e perfil", async () => {
    const token = await criarToken({ id: 7, nome: "Ana", perfil: "VENDAS" });
    expect(await verificarToken(token)).toEqual({ id: 7, nome: "Ana", perfil: "VENDAS" });
  });

  it("rejeita token ausente ou adulterado", async () => {
    const token = await criarToken({ id: 1, nome: "Ana", perfil: "ESTOQUE" });
    expect(await verificarToken(undefined)).toBeNull();
    expect(await verificarToken(`${token}x`)).toBeNull();
  });
});
