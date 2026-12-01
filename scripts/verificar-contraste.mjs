// Calcula a razão de contraste (WCAG 2.x) dos pares de texto e fundo usados nas telas.
// As cores vêm do tema do Tailwind instalado (oklch), convertidas para sRGB de 8 bits.
//
// Uso: node scripts/verificar-contraste.mjs
// Sai com código 1 se algum par ficar abaixo de 4,5:1.

import { readFileSync } from "node:fs";

const MINIMO = 4.5;

const tema = readFileSync(new URL("../node_modules/tailwindcss/theme.css", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");

function corDoTema(nome) {
  if (nome === "white") return "#ffffff";
  if (nome === "black") return "#000000";
  const m = tema.match(new RegExp(`--color-${nome}:\\s*oklch\\(([\\d.]+)%\\s+([\\d.]+)\\s+([\\d.]+)\\)`));
  if (!m) throw new Error(`Cor não encontrada no tema: ${nome}`);
  return oklchParaHex(Number(m[1]) / 100, Number(m[2]), Number(m[3]));
}

// Cores do corpo da página em globals.css: a 1ª ocorrência é o modo claro, a 2ª o escuro.
const valores = (variavel) => [...css.matchAll(new RegExp(`--${variavel}:\\s*(#[0-9a-f]{6})`, "gi"))].map((m) => m[1]);
const [fundoClaro, fundoEscuro] = valores("background");
const [textoClaro, textoEscuro] = valores("foreground");

function oklchParaHex(L, C, h) {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  // Cores fora do gamut sRGB são recortadas, como o navegador faz em telas sRGB.
  return (
    "#" +
    linear
      .map((c) => Math.min(1, Math.max(0, c)))
      .map((c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))
      .map((c) => Math.round(c * 255).toString(16).padStart(2, "0"))
      .join("")
  );
}

function luminancia(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function razao(texto, fundo) {
  const [a, b] = [luminancia(texto), luminancia(fundo)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

const corpo = { claro: { texto: textoClaro, fundo: fundoClaro }, escuro: { texto: textoEscuro, fundo: fundoEscuro } };

// [modo, onde aparece, texto, fundo]. "corpo" usa as cores de globals.css.
const PARES = [
  ["claro", "Texto padrão da página e tabelas", "corpo", "corpo"],
  ["claro", "Rótulos, campos e botão secundário", "zinc-900", "white"],
  ["claro", "Nome do usuário no cabeçalho", "zinc-800", "white"],
  ["claro", "Texto secundário e mensagens de carregamento", "zinc-700", "white"],
  ["claro", "Links", "blue-800", "white"],
  ["claro", "Botão principal", "white", "zinc-900"],
  ["claro", "Mensagem de erro", "red-800", "red-50"],
  ["claro", "Mensagem de sucesso", "green-900", "green-50"],
  ["claro", "Alerta de estoque mínimo (caixa e linha da tabela)", "amber-950", "amber-100"],
  ["claro", "Selo Abaixo do mínimo / Sem saldo", "amber-50", "amber-950"],
  ["claro", "Caixa de acesso negado", "red-900", "red-50"],
  ["claro", "Tela de login: textos do cartão", "zinc-900", "white"],
  ["claro", "Tela de login: texto secundário", "zinc-700", "white"],
  ["escuro", "Texto padrão da página e tabelas", "corpo", "corpo"],
  ["escuro", "Rótulos, nome do usuário e botão secundário", "zinc-100", "corpo"],
  ["escuro", "Texto secundário e mensagens de carregamento", "zinc-300", "corpo"],
  ["escuro", "Links", "blue-300", "corpo"],
  ["escuro", "Campos de formulário", "zinc-100", "zinc-900"],
  ["escuro", "Botão principal", "zinc-900", "zinc-100"],
  ["escuro", "Mensagem de erro", "red-100", "red-950"],
  ["escuro", "Mensagem de sucesso", "green-100", "green-950"],
  ["escuro", "Alerta de estoque mínimo (caixa e linha da tabela)", "amber-50", "amber-950"],
  ["escuro", "Selo Abaixo do mínimo / Sem saldo", "amber-950", "amber-100"],
  ["escuro", "Caixa de acesso negado (cores fixas)", "red-900", "red-50"],
];

const resultado = PARES.map(([modo, onde, t, f]) => {
  const texto = t === "corpo" ? corpo[modo].texto : corDoTema(t);
  const fundo = f === "corpo" ? corpo[modo].fundo : corDoTema(f);
  const r = razao(texto, fundo);
  return {
    modo,
    onde,
    texto: `${t === "corpo" ? "padrão" : t} ${texto}`,
    fundo: `${f === "corpo" ? "padrão" : f} ${fundo}`,
    razao: `${r.toFixed(2).replace(".", ",")}:1`,
    atende: r >= MINIMO ? "sim" : "NÃO",
  };
});

console.table(resultado);
const falhas = resultado.filter((r) => r.atende !== "sim");
console.log(
  falhas.length === 0
    ? `Todos os ${resultado.length} pares atingem ${MINIMO.toString().replace(".", ",")}:1.`
    : `${falhas.length} par(es) abaixo de ${MINIMO.toString().replace(".", ",")}:1.`,
);
process.exit(falhas.length === 0 ? 0 : 1);
