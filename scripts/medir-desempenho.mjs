// Mede o tempo de resposta das telas principais na aplicação publicada.
// Somente leitura: faz login (consulta o usuário) e requisições GET.
//
// Uso: node scripts/medir-desempenho.mjs
// Variáveis opcionais: BASE_URL, ERP_EMAIL, ERP_SENHA, REPETICOES.

const BASE_URL = (process.env.BASE_URL ?? "https://erp-ecot11a.vercel.app").replace(/\/$/, "");
// Usuário de teste do seed. A Diretoria abre todas as rotas medidas.
const EMAIL = process.env.ERP_EMAIL ?? "diretoria@erp.com";
const SENHA = process.env.ERP_SENHA ?? "senha123";
const REPETICOES = Number(process.env.REPETICOES ?? 20);
const ROTAS = ["/estoque", "/vendas", "/vendas/clientes"];

function camposOcultos(html) {
  const campos = [];
  for (const [input] of html.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const nome = input.match(/name="([^"]*)"/)?.[1];
    if (!nome) continue;
    const valor = input.match(/value="([^"]*)"/)?.[1] ?? "";
    campos.push([nome, decodificarEntidades(valor)]);
  }
  return campos;
}

function decodificarEntidades(texto) {
  return texto
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

// Envia o formulário de login como um navegador sem JavaScript.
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
  if (!cookie) throw new Error(`Login falhou (status ${resposta.status}). Confira o usuário e a senha.`);
  return cookie;
}

// Tempo até o primeiro byte e até o fim do corpo (a página é transmitida em partes).
async function medir(rota, cookie) {
  const inicio = performance.now();
  const resposta = await fetch(`${BASE_URL}${rota}`, { headers: { cookie }, redirect: "manual" });
  const primeiroByte = performance.now() - inicio;
  const corpo = await resposta.text();
  const total = performance.now() - inicio;
  if (resposta.status !== 200 || !corpo.includes("Sair")) {
    throw new Error(`${rota} respondeu ${resposta.status} sem a área logada; a sessão pode ter expirado.`);
  }
  return { primeiroByte, total };
}

function percentil(valores, p) {
  const ordenados = [...valores].sort((a, b) => a - b);
  const posicao = Math.ceil((p / 100) * ordenados.length) - 1;
  return ordenados[Math.min(Math.max(posicao, 0), ordenados.length - 1)];
}

const mediana = (valores) => {
  const o = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(o.length / 2);
  return o.length % 2 ? o[meio] : (o[meio - 1] + o[meio]) / 2;
};

const ms = (v) => `${Math.round(v)} ms`;

const inicioLogin = performance.now();
const cookie = await entrar();
console.log(`Alvo: ${BASE_URL}`);
console.log(`Usuário: ${EMAIL}. Login em ${ms(performance.now() - inicioLogin)}.`);
console.log(`Data: ${new Date().toISOString()}\n`);

const linhas = [];
for (const rota of ROTAS) {
  // A primeira requisição pode incluir partida a frio (função da Vercel e banco suspenso no Neon).
  const primeira = await medir(rota, cookie);
  const amostras = [];
  for (let i = 0; i < REPETICOES; i++) amostras.push(await medir(rota, cookie));
  const totais = amostras.map((a) => a.total);
  const bytes = amostras.map((a) => a.primeiroByte);
  linhas.push({
    rota,
    primeira: ms(primeira.total),
    "mediana": ms(mediana(totais)),
    "p95": ms(percentil(totais, 95)),
    "máximo": ms(Math.max(...totais)),
    "1º byte (mediana)": ms(mediana(bytes)),
    "1º byte (p95)": ms(percentil(bytes, 95)),
  });
}

console.log(`Tempo total até o fim da página, ${REPETICOES} requisições por rota, em sequência:`);
console.table(linhas);
