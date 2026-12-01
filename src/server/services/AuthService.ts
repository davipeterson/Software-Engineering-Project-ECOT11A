import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/server/db";
import { criarToken, type Sessao } from "@/server/auth/jwt";
import { primeiroErro } from "./erros";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  senha: z.string().min(1, "Informe a senha."),
});

export type ResultadoLogin =
  | { ok: true; token: string; sessao: Sessao }
  | { ok: false; erro: string };

const ERRO_CREDENCIAIS = "E-mail ou senha incorretos.";

export async function login(entrada: unknown): Promise<ResultadoLogin> {
  const dados = loginSchema.safeParse(entrada);
  if (!dados.success) {
    return { ok: false, erro: dados.error.issues[0]?.message ?? ERRO_CREDENCIAIS };
  }

  const usuario = await prisma.usuario.findUnique({ where: { email: dados.data.email } });
  if (!usuario || !usuario.ativo) return { ok: false, erro: ERRO_CREDENCIAIS };

  const senhaConfere = await bcrypt.compare(dados.data.senha, usuario.senhaHash);
  if (!senhaConfere) return { ok: false, erro: ERRO_CREDENCIAIS };

  const sessao: Sessao = { id: usuario.id, nome: usuario.nome, perfil: usuario.setor };
  return { ok: true, token: await criarToken(sessao), sessao };
}

export const nomeSchema = z.object({
  nome: z.string({ error: "Informe o nome." }).trim().min(2, "Informe o nome.").max(120, "Use no máximo 120 caracteres."),
});

export const TAMANHO_MINIMO_SENHA = 8;

export const trocaSenhaSchema = z
  .object({
    senhaAtual: z.string({ error: "Informe a senha atual." }).min(1, "Informe a senha atual."),
    novaSenha: z
      .string({ error: "Informe a nova senha." })
      .min(TAMANHO_MINIMO_SENHA, `A nova senha deve ter pelo menos ${TAMANHO_MINIMO_SENHA} caracteres.`)
      .max(72, "A nova senha deve ter no máximo 72 caracteres."),
    confirmacao: z.string({ error: "Confirme a nova senha." }),
  })
  .refine((d) => d.novaSenha === d.confirmacao, { path: ["confirmacao"], message: "A confirmação não confere com a nova senha." })
  .refine((d) => d.novaSenha !== d.senhaAtual, { path: ["novaSenha"], message: "A nova senha deve ser diferente da atual." });

export async function obterPerfil(usuario: Sessao) {
  return prisma.usuario.findUnique({
    where: { id: usuario.id },
    select: { nome: true, email: true, setor: true },
  });
}

// Devolve um token novo, porque o nome também fica no JWT.
export async function atualizarNome(
  usuario: Sessao,
  entrada: unknown,
): Promise<{ ok: true; token: string; sessao: Sessao } | { ok: false; erro: string }> {
  const dados = nomeSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: primeiroErro(dados.error) };
  const { count } = await prisma.usuario.updateMany({
    where: { id: usuario.id, ativo: true },
    data: { nome: dados.data.nome },
  });
  if (count === 0) return { ok: false, erro: "Usuário não encontrado." };
  const sessao: Sessao = { ...usuario, nome: dados.data.nome };
  return { ok: true, token: await criarToken(sessao), sessao };
}

export async function trocarSenha(usuario: Sessao, entrada: unknown): Promise<{ ok: true } | { ok: false; erro: string }> {
  const dados = trocaSenhaSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: primeiroErro(dados.error) };

  const atual = await prisma.usuario.findUnique({ where: { id: usuario.id } });
  if (!atual || !atual.ativo) return { ok: false, erro: "Usuário não encontrado." };
  if (!(await bcrypt.compare(dados.data.senhaAtual, atual.senhaHash))) {
    return { ok: false, erro: "A senha atual está incorreta." };
  }
  await prisma.usuario.update({
    where: { id: usuario.id },
    data: { senhaHash: await bcrypt.hash(dados.data.novaSenha, 10) },
  });
  return { ok: true };
}
