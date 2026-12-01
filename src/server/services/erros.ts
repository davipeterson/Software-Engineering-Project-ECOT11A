// Erro de regra de negócio: a mensagem pode ser mostrada ao usuário.
export class ErroNegocio extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroNegocio";
  }
}

export type Resultado<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

export function mensagemDeErro(erro: unknown, padrao = "Não foi possível concluir a operação."): string {
  return erro instanceof ErroNegocio ? erro.message : padrao;
}

// Violação de unicidade do Postgres vinda do Prisma (código P2002).
export function violouUnicidade(erro: unknown): boolean {
  return typeof erro === "object" && erro !== null && "code" in erro && erro.code === "P2002";
}

export function primeiroErro(erro: { issues: { message: string }[] }): string {
  return erro.issues[0]?.message ?? "Dados inválidos.";
}
