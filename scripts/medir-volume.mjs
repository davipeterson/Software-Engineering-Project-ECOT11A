// Medição com volume (issue #14): RNF001.1 com 10.000 produtos e RNF002.1 com pedidos de 50 itens.
// Grava no banco do .env (DIRECT_URL) só produtos com código PERF- e pedidos feitos só com eles.
//
// Uso: npx tsx scripts/medir-volume.mjs <etapa>
//   contar        mostra o que existe no banco (somente leitura)
//   deploy        confere que o site publicado já tem a paginação e a busca limitada
//   preparar      insere 10.000 produtos PERF- em lotes
//   web           mede /estoque e /vendas/novo no site publicado (somente leitura) e a consulta do alerta
//   confirmacao   cria pedidos de 50 itens PERF- e mede confirmarPedido pelo service
//   limpar        apaga tudo o que tem o prefixo PERF- e confere a contagem de produtos ativos
// Variáveis opcionais: BASE_URL, ERP_EMAIL, ERP_SENHA, REPETICOES, PEDIDOS.
import { config } from "dotenv";

config({ quiet: true });
if (!process.env.DIRECT_URL) throw new Error("Defina DIRECT_URL no .env.");
// Os services leem DATABASE_URL; aqui a conexão é a direta.
process.env.DATABASE_URL = process.env.DIRECT_URL;

const { prisma } = await import("@/server/db");
const { confirmarPedido } = await import("@/server/services/PedidoService");
const { listarProdutosEmAlerta, PRODUTOS_POR_PAGINA, LIMITE_BUSCA } = await import(
  "@/server/services/EstoqueService"
);
const { limparPorPrefixo } = await import("./limpeza-prefixo.ts");

const PREFIXO = "PERF-";
const TOTAL_PRODUTOS = 10_000;
const LOTE = 1_000;
const ITENS_POR_PEDIDO = 50;
const PEDIDOS = Number(process.env.PEDIDOS ?? 12);
const BASE_URL = (process.env.BASE_URL ?? "https://erp-ecot11a.vercel.app").replace(/\/$/, "");
const EMAIL = process.env.ERP_EMAIL ?? "diretoria@erp.com";
const SENHA = process.env.ERP_SENHA ?? "senha123";
const REPETICOES = Number(process.env.REPETICOES ?? 20);

// ---------- estatística (mesmo método de scripts/medir-desempenho.mjs) ----------

function percentil(valores, p) {
  const ordenados = [...valores].sort((a, b) => a - b);
  const posicao = Math.ceil((p / 100) * ordenados.length) - 1;
  return ordenados[Math.min(Math.max(posicao, 0), ordenados.length - 1)];
}

function mediana(valores) {
  const o = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(o.length / 2);
  return o.length % 2 ? o[meio] : (o[meio - 1] + o[meio]) / 2;
}

const ms = (v) => `${Math.round(v)} ms`;

function resumo(primeira, amostras) {
  return {
    primeira: ms(primeira),
    mediana: ms(mediana(amostras)),
    p95: ms(percentil(amostras, 95)),
    "máximo": ms(Math.max(...amostras)),
  };
}

// ---------- HTTP (mesmo login de scripts/medir-desempenho.mjs) ----------

function decodificarEntidades(texto) {
  return texto
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function camposOcultos(html) {
  const campos = [];
  for (const [input] of html.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const nome = input.match(/name="([^"]*)"/)?.[1];
    if (!nome) continue;
    campos.push([nome, decodificarEntidades(input.match(/value="([^"]*)"/)?.[1] ?? "")]);
  }
  return campos;
}

async function entrar() {
  const pagina = await fetch(`${BASE_URL}/login`);
  if (!pagina.ok) throw new Error(`GET /login respondeu ${pagina.status}`);
  const form = new FormData();
  for (const [nome, valor] of camposOcultos(await pagina.text())) form.append(nome, valor);
  form.append("email", EMAIL);
  form.append("senha", SENHA);
  const resposta = await fetch(`${BASE_URL}/login`, { method: "POST", body: form, redirect: "manual" });
  const cookie = resposta.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .find((c) => c.startsWith("sessao="));
  if (!cookie) throw new Error(`Login falhou (status ${resposta.status}).`);
  return cookie;
}

// Tempo até o primeiro byte e até o fim do corpo; `esperado` confere que a página certa chegou.
async function medir(rota, cookie, esperado) {
  const inicio = performance.now();
  const resposta = await fetch(`${BASE_URL}${rota}`, { headers: { cookie }, redirect: "manual" });
  const primeiroByte = performance.now() - inicio;
  // O React separa trechos de texto interpolado com <!-- -->; tirados para conferir o conteúdo.
  const corpo = (await resposta.text()).replaceAll("<!-- -->", "");
  const total = performance.now() - inicio;
  if (resposta.status !== 200 || !corpo.includes("Sair")) {
    throw new Error(`${rota} respondeu ${resposta.status} sem a área logada.`);
  }
  if (esperado && !corpo.includes(esperado)) throw new Error(`${rota} não contém "${esperado}".`);
  return { primeiroByte, total, corpo };
}

// ---------- etapas ----------

async function contar() {
  const [produtos, ativos, perf, teste, pedidos, itens, mov, logs, usuarios, clientes] = await Promise.all([
    prisma.produto.count(),
    prisma.produto.count({ where: { ativo: true } }),
    prisma.produto.count({ where: { codigo: { startsWith: PREFIXO } } }),
    prisma.produto.count({ where: { codigo: { startsWith: "TESTE-" } } }),
    prisma.pedidoVenda.count(),
    prisma.itemPedido.count(),
    prisma.movimentacaoEstoque.count(),
    prisma.logAuditoria.count(),
    prisma.usuario.count(),
    prisma.cliente.count(),
  ]);
  const resultado = { produtos, ativos, "PERF-": perf, "TESTE-": teste, pedidos, itens, movimentacoes: mov, logs, usuarios, clientes };
  console.table([resultado]);
  return resultado;
}

async function deploy() {
  const cookie = await entrar();
  await medir("/estoque", cookie, "Página 1 de");
  await medir("/vendas/novo", cookie, 'name="busca"');
  console.log(`${BASE_URL} já tem a paginação de /estoque e a busca limitada de /vendas/novo.`);
}

// Saldos variados: 1 em cada 20 sem saldo, outro 1 em cada 20 abaixo do mínimo (10% em alerta).
function produtoPerf(i) {
  const n = String(i).padStart(5, "0");
  const base = { codigo: `${PREFIXO}${n}`, nome: `PERF produto ${n}`, categoria: "Desempenho" };
  const preco = (1 + (i % 200) + 0.99).toFixed(2);
  if (i % 20 === 0) return { ...base, quantidadeAtual: 0, quantidadeMinima: 5, preco };
  if (i % 10 === 0) return { ...base, quantidadeAtual: 3, quantidadeMinima: 10, preco };
  return { ...base, quantidadeAtual: 500 + ((i * 37) % 1000), quantidadeMinima: 10 + (i % 40), preco };
}

async function preparar() {
  const existentes = await prisma.produto.count({ where: { codigo: { startsWith: PREFIXO } } });
  if (existentes > 0) throw new Error(`Já existem ${existentes} produtos ${PREFIXO}. Rode a etapa limpar antes.`);
  const ativosAntes = await prisma.produto.count({ where: { ativo: true } });
  console.log(`Produtos ativos antes: ${ativosAntes}.`);

  const inicio = performance.now();
  for (let de = 1; de <= TOTAL_PRODUTOS; de += LOTE) {
    const data = Array.from({ length: Math.min(LOTE, TOTAL_PRODUTOS - de + 1) }, (_, k) => produtoPerf(de + k));
    const { count } = await prisma.produto.createMany({ data });
    console.log(`Lote ${data[0].codigo} a ${data.at(-1).codigo}: ${count} inseridos.`);
  }
  const ativosDepois = await prisma.produto.count({ where: { ativo: true } });
  console.log(`Inserção em ${ms(performance.now() - inicio)}. Produtos ativos agora: ${ativosDepois}.`);
}

async function web() {
  const total = await prisma.produto.count({ where: { ativo: true } });
  const ultima = Math.max(1, Math.ceil(total / PRODUTOS_POR_PAGINA));
  const meio = Math.ceil(ultima / 2);
  const alerta = await listarProdutosEmAlerta();
  const rotas = [
    { rota: "/estoque", esperado: `Página 1 de ${ultima}` },
    { rota: `/estoque?pagina=${meio}`, esperado: `Página ${meio} de ${ultima}` },
    { rota: `/estoque?pagina=${ultima}`, esperado: `Página ${ultima} de ${ultima}` },
    { rota: "/vendas/novo", esperado: `Mostrando os ${LIMITE_BUSCA} primeiros` },
    { rota: "/vendas/novo?busca=PERF-05", esperado: `Mostrando os ${LIMITE_BUSCA} primeiros` },
  ];

  const inicioLogin = performance.now();
  const cookie = await entrar();
  console.log(`Alvo: ${BASE_URL}. Usuário: ${EMAIL}. Login em ${ms(performance.now() - inicioLogin)}.`);
  console.log(`Data: ${new Date().toISOString()}. Produtos ativos: ${total} (${ultima} páginas). Em alerta: ${alerta.total}.\n`);

  const linhas = [];
  for (const { rota, esperado } of rotas) {
    // A primeira requisição pode incluir partida a frio e fica à parte.
    const primeira = await medir(rota, cookie, esperado);
    const amostras = [];
    for (let i = 0; i < REPETICOES; i++) amostras.push(await medir(rota, cookie, esperado));
    const opcoes = (primeira.corpo.match(/<option /g) ?? []).length;
    linhas.push({
      rota,
      ...resumo(
        primeira.total,
        amostras.map((a) => a.total),
      ),
      "1º byte (mediana)": ms(mediana(amostras.map((a) => a.primeiroByte))),
      "1º byte (p95)": ms(percentil(amostras.map((a) => a.primeiroByte), 95)),
      "página (KB)": Math.round(primeira.corpo.length / 1024),
      "<option>": opcoes,
    });
  }
  console.log(`Tempo total até o fim da página, ${REPETICOES} requisições por rota, em sequência:`);
  console.table(linhas);

  // A caixa de alerta está em todas as páginas de /estoque; aqui, só a consulta, a partir da máquina local.
  const t0 = performance.now();
  await listarProdutosEmAlerta();
  const primeiraAlerta = performance.now() - t0;
  const amostrasAlerta = [];
  for (let i = 0; i < REPETICOES; i++) {
    const t = performance.now();
    await listarProdutosEmAlerta();
    amostrasAlerta.push(performance.now() - t);
  }
  console.log("Consulta do alerta (listarProdutosEmAlerta), da máquina local até o Neon:");
  console.table([{ consulta: "alerta", ...resumo(primeiraAlerta, amostrasAlerta) }]);
}

async function confirmacao() {
  const u = await prisma.usuario.findUniqueOrThrow({ where: { email: "vendas@erp.com" } });
  const vendas = { id: u.id, nome: u.nome, perfil: u.setor };
  // +1 pedido: o primeiro fica à parte (conexão e aquecimento).
  const quantidade = PEDIDOS + 1;
  const produtos = await prisma.produto.findMany({
    where: { codigo: { startsWith: PREFIXO }, ativo: true, quantidadeAtual: { gte: 100 } },
    orderBy: { id: "asc" },
    take: quantidade * ITENS_POR_PEDIDO,
    select: { id: true, preco: true, quantidadeAtual: true },
  });
  if (produtos.length < quantidade * ITENS_POR_PEDIDO) throw new Error("Produtos PERF- insuficientes. Rode preparar.");

  const tempos = [];
  const pedidoIds = [];
  for (let k = 0; k < quantidade; k++) {
    // Produtos diferentes em cada pedido, todos com saldo de sobra.
    const lote = produtos.slice(k * ITENS_POR_PEDIDO, (k + 1) * ITENS_POR_PEDIDO);
    const itens = lote.map((p, j) => ({ produtoId: p.id, quantidade: 1 + (j % 5), precoUnitario: p.preco }));
    const pedido = await prisma.pedidoVenda.create({
      data: { usuarioId: vendas.id, status: "RASCUNHO", itens: { create: itens } },
    });
    pedidoIds.push(pedido.id);

    const inicio = performance.now();
    const r = await confirmarPedido(vendas, pedido.id);
    tempos.push(performance.now() - inicio);
    if (!r.ok) throw new Error(`Pedido ${pedido.id} não confirmou: ${r.erro} ${JSON.stringify(r.errosItens ?? {})}`);
  }

  const [confirmados, movs] = await Promise.all([
    prisma.pedidoVenda.count({ where: { id: { in: pedidoIds }, status: "CONFIRMADO" } }),
    prisma.movimentacaoEstoque.count({ where: { justificativa: { in: pedidoIds.map((id) => `Pedido nº ${id}`) } } }),
  ]);
  console.log(`Data: ${new Date().toISOString()}. Pedidos ${pedidoIds[0]} a ${pedidoIds.at(-1)}, ${ITENS_POR_PEDIDO} itens cada.`);
  console.log(`Confirmados: ${confirmados} de ${quantidade}. Movimentações de saída: ${movs} (esperado ${quantidade * ITENS_POR_PEDIDO}).`);
  console.log("confirmarPedido pelo service, da máquina local até o Neon (inclui a latência de rede):");
  console.table([{ pedidos: PEDIDOS, ...resumo(tempos[0], tempos.slice(1)) }]);
  console.log("Tempos de cada pedido:", tempos.map((t) => Math.round(t)).join(", "));
}

async function limpar() {
  const semPerf = { ativo: true, NOT: { codigo: { startsWith: PREFIXO } } };
  const ativosSemPerfAntes = await prisma.produto.count({ where: semPerf });
  const relatorio = await limparPorPrefixo(prisma, PREFIXO);
  console.log(JSON.stringify(relatorio));
  const ativosDepois = await prisma.produto.count({ where: { ativo: true } });
  console.log(
    `Produtos ativos sem ${PREFIXO} antes da limpeza: ${ativosSemPerfAntes}. Produtos ativos depois: ${ativosDepois}. ` +
      (ativosDepois === ativosSemPerfAntes ? "Voltou ao valor original." : "ATENÇÃO: a contagem não bate."),
  );
  await contar();
}

const etapas = { contar, deploy, preparar, web, confirmacao, limpar };
const etapa = process.argv[2];
if (!etapas[etapa]) {
  console.error(`Etapa desconhecida. Use uma de: ${Object.keys(etapas).join(", ")}.`);
  process.exitCode = 1;
} else {
  try {
    await etapas[etapa]();
  } finally {
    await prisma.$disconnect();
  }
}
