import { z } from "zod";
import { prisma } from "@/server/db";
import type { Perfil, Sessao } from "@/server/auth/jwt";
import { registrarAuditoria } from "./AuditoriaService";
import { ErroNegocio, mensagemDeErro, primeiroErro, violouUnicidade, type Resultado } from "./erros";

export type TipoMovimentacaoManual = "ENTRADA" | "SAIDA_MANUAL";
export type TipoMovimentacao = TipoMovimentacaoManual | "SAIDA_VENDA";

export const QUANTIDADE_MAXIMA = 1_000_000;

// Quantidade vazia, zero, negativa ou fracionada é rejeitada (RN003).
export const quantidadeSchema = z.coerce
  .number({ error: "Informe uma quantidade válida." })
  .int("A quantidade deve ser um número inteiro.")
  .positive("A quantidade deve ser maior que zero.")
  .max(QUANTIDADE_MAXIMA, "Quantidade acima do permitido.");

export const movimentacaoSchema = z
  .object({
    produtoId: z.coerce.number({ error: "Selecione um produto." }).int().positive("Selecione um produto."),
    tipo: z.enum(["ENTRADA", "SAIDA_MANUAL"], { error: "Selecione o tipo da movimentação." }),
    quantidade: z.preprocess((v) => (v === "" || v == null ? undefined : v), quantidadeSchema),
    justificativa: z
      .string()
      .trim()
      .max(500, "A justificativa deve ter no máximo 500 caracteres.")
      .optional()
      .transform((v) => (v ? v : undefined)),
  })
  .superRefine((dados, ctx) => {
    if (dados.tipo === "SAIDA_MANUAL" && !dados.justificativa) {
      ctx.addIssue({ code: "custom", path: ["justificativa"], message: "Informe a justificativa da saída." });
    }
  });

export type EntradaMovimentacao = z.infer<typeof movimentacaoSchema>;

// RN002: só ESTOQUE e DIRETORIA movimentam estoque manualmente.
export function podeMovimentarEstoque(perfil: Perfil): boolean {
  return perfil === "ESTOQUE" || perfil === "DIRETORIA";
}

// O saldo nunca fica negativo.
export function calcularNovoSaldo(saldoAtual: number, tipo: TipoMovimentacao, quantidade: number): number {
  const novo = tipo === "ENTRADA" ? saldoAtual + quantidade : saldoAtual - quantidade;
  if (novo < 0) {
    throw new ErroNegocio(`Saldo insuficiente: disponível ${saldoAtual}, solicitado ${quantidade}.`);
  }
  return novo;
}

export function estaAbaixoDoMinimo(produto: { quantidadeAtual: number; quantidadeMinima: number }): boolean {
  return produto.quantidadeAtual <= produto.quantidadeMinima;
}

export type ProdutoEstoque = {
  id: number;
  codigo: string;
  nome: string;
  categoria: string;
  quantidadeAtual: number;
  quantidadeMinima: number;
  preco: number;
};

type LinhaProduto = Omit<ProdutoEstoque, "preco"> & { preco: { toString(): string } | number };

function paraProdutoEstoque(p: LinhaProduto): ProdutoEstoque {
  return {
    id: p.id,
    codigo: p.codigo,
    nome: p.nome,
    categoria: p.categoria,
    quantidadeAtual: p.quantidadeAtual,
    quantidadeMinima: p.quantidadeMinima,
    preco: Number(p.preco),
  };
}

export async function listarProdutos(): Promise<ProdutoEstoque[]> {
  const produtos = await prisma.produto.findMany({ where: { ativo: true }, orderBy: { nome: "asc" } });
  return produtos.map(paraProdutoEstoque);
}

// Nome e depois id: a ordem não muda entre páginas mesmo com nomes repetidos.
const ORDEM_ESTAVEL = [{ nome: "asc" as const }, { id: "asc" as const }];

export const PRODUTOS_POR_PAGINA = 50;
export const LIMITE_ALERTA = 20;
export const LIMITE_BUSCA = 20;
export const TAMANHO_MAXIMO_BUSCA = 60;

// Valor de ?pagina=N: qualquer coisa que não seja inteiro positivo vira a página 1.
export function normalizarPagina(valor: unknown): number {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  const n = typeof bruto === "string" && /^\d+$/.test(bruto.trim()) ? Number(bruto) : NaN;
  return Number.isSafeInteger(n) && n >= 1 ? n : 1;
}

// Página além da última mostra a última; sem produtos, existe uma página vazia.
export function calcularPaginacao(paginaPedida: number, total: number, porPagina = PRODUTOS_POR_PAGINA) {
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.min(Math.max(1, paginaPedida), totalPaginas);
  return { pagina, totalPaginas, skip: (pagina - 1) * porPagina, take: porPagina };
}

export type PaginaProdutos = { produtos: ProdutoEstoque[]; pagina: number; totalPaginas: number; total: number };

export async function listarProdutosPaginados(paginaPedida: unknown): Promise<PaginaProdutos> {
  const where = { ativo: true };
  const total = await prisma.produto.count({ where });
  const { pagina, totalPaginas, skip, take } = calcularPaginacao(normalizarPagina(paginaPedida), total);
  const linhas = await prisma.produto.findMany({ where, orderBy: ORDEM_ESTAVEL, skip, take });
  return { produtos: linhas.map(paraProdutoEstoque), pagina, totalPaginas, total };
}

// Alerta de mínimo para todos os produtos ativos, não só os da página: a comparação
// entre as duas colunas é feita no banco e a lista volta limitada.
export async function listarProdutosEmAlerta(
  limite = LIMITE_ALERTA,
): Promise<{ produtos: ProdutoEstoque[]; total: number }> {
  const where = { ativo: true, quantidadeAtual: { lte: prisma.produto.fields.quantidadeMinima } };
  const [total, linhas] = await Promise.all([
    prisma.produto.count({ where }),
    prisma.produto.findMany({ where, orderBy: ORDEM_ESTAVEL, take: limite }),
  ]);
  return { produtos: linhas.map(paraProdutoEstoque), total };
}

export function normalizarBusca(valor: unknown): string {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  return typeof bruto === "string" ? bruto.trim().slice(0, TAMANHO_MAXIMO_BUSCA) : "";
}

// Busca por código ou nome, parametrizada pelo Prisma e limitada. Sem termo, devolve
// os primeiros produtos em ordem de nome. Produtos sem saldo também voltam, para a
// tela mostrá-los como indisponíveis (RN003).
export async function buscarProdutos(
  termo: unknown,
  limite = LIMITE_BUSCA,
): Promise<{ produtos: ProdutoEstoque[]; haMais: boolean }> {
  const t = normalizarBusca(termo);
  const linhas = await prisma.produto.findMany({
    where: {
      ativo: true,
      ...(t && {
        OR: [
          { codigo: { contains: t, mode: "insensitive" as const } },
          { nome: { contains: t, mode: "insensitive" as const } },
        ],
      }),
    },
    orderBy: ORDEM_ESTAVEL,
    // Um a mais só para saber se a lista foi cortada.
    take: limite + 1,
  });
  return { produtos: linhas.slice(0, limite).map(paraProdutoEstoque), haMais: linhas.length > limite };
}

export function produtosAbaixoDoMinimo<T extends { quantidadeAtual: number; quantidadeMinima: number }>(
  produtos: T[],
): T[] {
  return produtos.filter(estaAbaixoDoMinimo);
}

export type MovimentacaoDetalhe = {
  id: number;
  tipo: TipoMovimentacao;
  quantidade: number;
  justificativa: string | null;
  dataHora: Date;
  usuario: string;
};

export async function obterProduto(
  id: number,
): Promise<(ProdutoEstoque & { movimentacoes: MovimentacaoDetalhe[] }) | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const p = await prisma.produto.findFirst({
    where: { id, ativo: true },
    include: {
      movimentacoes: {
        orderBy: { dataHora: "desc" },
        take: 50,
        include: { usuario: { select: { nome: true } } },
      },
    },
  });
  if (!p) return null;
  return {
    id: p.id,
    codigo: p.codigo,
    nome: p.nome,
    categoria: p.categoria,
    quantidadeAtual: p.quantidadeAtual,
    quantidadeMinima: p.quantidadeMinima,
    preco: Number(p.preco),
    movimentacoes: p.movimentacoes.map((m) => ({
      id: m.id,
      tipo: m.tipo,
      quantidade: m.quantidade,
      justificativa: m.justificativa,
      dataHora: m.dataHora,
      usuario: m.usuario.nome,
    })),
  };
}

export async function registrarMovimentacao(
  usuario: Sessao,
  entrada: unknown,
): Promise<Resultado<{ saldo: number }>> {
  if (!podeMovimentarEstoque(usuario.perfil)) {
    return { ok: false, erro: "Seu perfil não pode movimentar o estoque." };
  }
  const dados = movimentacaoSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const { produtoId, tipo, quantidade, justificativa } = dados.data;

  try {
    const saldo = await prisma.$transaction(async (tx) => {
      // Bloqueia a linha do produto até o fim da transação.
      const linhas = await tx.$queryRaw<{ quantidadeAtual: number; ativo: boolean }[]>`
        SELECT "quantidadeAtual", "ativo" FROM "Produto" WHERE "id" = ${produtoId} FOR UPDATE`;
      const produto = linhas[0];
      if (!produto || !produto.ativo) throw new ErroNegocio("Produto não encontrado.");

      const novoSaldo = calcularNovoSaldo(produto.quantidadeAtual, tipo, quantidade);
      await tx.produto.update({ where: { id: produtoId }, data: { quantidadeAtual: novoSaldo } });
      await tx.movimentacaoEstoque.create({
        data: { tipo, quantidade, justificativa, produtoId, usuarioId: usuario.id },
      });
      await registrarAuditoria(tx, {
        entidade: "Produto",
        entidadeId: produtoId,
        acao: tipo,
        valorAnterior: { quantidadeAtual: produto.quantidadeAtual },
        valorNovo: { quantidadeAtual: novoSaldo, quantidade, justificativa },
        usuarioId: usuario.id,
      });
      return novoSaldo;
    });
    return { ok: true, saldo };
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) console.error(erro);
    return { ok: false, erro: mensagemDeErro(erro, "Não foi possível registrar a movimentação.") };
  }
}

// Cadastro de produtos: mesmos perfis que movimentam o estoque.
export const podeGerenciarProdutos = podeMovimentarEstoque;

const texto = (rotulo: string, min: number, max: number) =>
  z
    .string({ error: `Informe ${rotulo}.` })
    .trim()
    .min(min, `Informe ${rotulo}.`)
    .max(max, `Use no máximo ${max} caracteres em ${rotulo}.`);

export const produtoSchema = z.object({
  codigo: texto("o código", 1, 30).transform((v) => v.toUpperCase()),
  nome: texto("o nome", 2, 120),
  categoria: texto("a categoria", 2, 60),
  quantidadeMinima: z.preprocess(
    (v) => (v === "" || v == null ? undefined : v),
    z.coerce
      .number({ error: "Informe o estoque mínimo." })
      .int("O estoque mínimo deve ser um número inteiro.")
      .min(0, "O estoque mínimo não pode ser negativo.")
      .max(QUANTIDADE_MAXIMA, "Estoque mínimo acima do permitido."),
  ),
  preco: z.preprocess(
    (v) => (typeof v === "string" ? (v.trim() === "" ? undefined : v.replace(",", ".")) : v),
    z.coerce
      .number({ error: "Informe um preço válido." })
      .positive("O preço deve ser maior que zero.")
      .max(1_000_000_000, "Preço acima do permitido.")
      .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Use no máximo duas casas decimais no preço."),
  ),
});

export type DadosProduto = z.infer<typeof produtoSchema>;

function dadosParaBanco(d: DadosProduto) {
  return { ...d, preco: d.preco.toFixed(2) };
}

const SEM_PERMISSAO_PRODUTO = { ok: false as const, erro: "Seu perfil não pode alterar o cadastro de produtos." };
const CODIGO_DUPLICADO = "Já existe um produto com este código.";

// Saldo inicial é sempre zero: o estoque só muda por movimentação, que fica registrada.
export async function criarProduto(usuario: Sessao, entrada: unknown): Promise<Resultado<{ id: number }>> {
  if (!podeGerenciarProdutos(usuario.perfil)) return SEM_PERMISSAO_PRODUTO;
  const dados = produtoSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: primeiroErro(dados.error) };

  try {
    const id = await prisma.$transaction(async (tx) => {
      const produto = await tx.produto.create({ data: { ...dadosParaBanco(dados.data), quantidadeAtual: 0 } });
      await registrarAuditoria(tx, {
        entidade: "Produto",
        entidadeId: produto.id,
        acao: "CRIAR",
        valorNovo: dadosParaBanco(dados.data),
        usuarioId: usuario.id,
      });
      return produto.id;
    });
    return { ok: true, id };
  } catch (erro) {
    if (violouUnicidade(erro)) return { ok: false, erro: CODIGO_DUPLICADO };
    console.error(erro);
    return { ok: false, erro: "Não foi possível cadastrar o produto." };
  }
}

export async function atualizarProduto(usuario: Sessao, id: number, entrada: unknown): Promise<Resultado> {
  if (!podeGerenciarProdutos(usuario.perfil)) return SEM_PERMISSAO_PRODUTO;
  const dados = produtoSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: primeiroErro(dados.error) };

  try {
    await prisma.$transaction(async (tx) => {
      const anterior = await tx.produto.findFirst({ where: { id, ativo: true } });
      if (!anterior) throw new ErroNegocio("Produto não encontrado.");
      const novo = dadosParaBanco(dados.data);
      await tx.produto.update({ where: { id }, data: novo });
      await registrarAuditoria(tx, {
        entidade: "Produto",
        entidadeId: id,
        acao: "EDITAR",
        valorAnterior: {
          codigo: anterior.codigo,
          nome: anterior.nome,
          categoria: anterior.categoria,
          quantidadeMinima: anterior.quantidadeMinima,
          preco: anterior.preco.toFixed(2),
        },
        valorNovo: novo,
        usuarioId: usuario.id,
      });
    });
    return { ok: true };
  } catch (erro) {
    if (violouUnicidade(erro)) return { ok: false, erro: CODIGO_DUPLICADO };
    if (!(erro instanceof ErroNegocio)) console.error(erro);
    return { ok: false, erro: mensagemDeErro(erro, "Não foi possível salvar o produto.") };
  }
}

// Exclusão lógica: movimentações e pedidos antigos continuam apontando para o produto.
export async function desativarProduto(usuario: Sessao, id: number): Promise<Resultado> {
  if (!podeGerenciarProdutos(usuario.perfil)) return SEM_PERMISSAO_PRODUTO;
  try {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.produto.updateMany({ where: { id, ativo: true }, data: { ativo: false } });
      if (count === 0) throw new ErroNegocio("Produto não encontrado.");
      await registrarAuditoria(tx, {
        entidade: "Produto",
        entidadeId: id,
        acao: "DESATIVAR",
        valorAnterior: { ativo: true },
        valorNovo: { ativo: false },
        usuarioId: usuario.id,
      });
    });
    return { ok: true };
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) console.error(erro);
    return { ok: false, erro: mensagemDeErro(erro, "Não foi possível excluir o produto.") };
  }
}
