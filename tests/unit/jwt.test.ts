import { afterEach, describe, expect, it, vi } from "vitest";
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

describe("expiração da sessão (RNF002.2)", () => {
  afterEach(() => vi.useRealTimers());

  it("aceita o token antes de 30 min e rejeita depois", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T12:00:00Z"));
    const token = await criarToken({ id: 1, nome: "Ana", perfil: "VENDAS" });

    vi.setSystemTime(new Date("2026-11-30T12:29:00Z"));
    expect(await verificarToken(token)).not.toBeNull();

    vi.setSystemTime(new Date("2026-11-30T12:30:01Z"));
    expect(await verificarToken(token)).toBeNull();
  });
});
