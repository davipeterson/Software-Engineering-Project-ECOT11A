import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, Setor } from "../src/generated/prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL }),
});

const usuarios: { nome: string; email: string; setor: Setor }[] = [
  { nome: "Usuário Estoque", email: "estoque@erp.com", setor: Setor.ESTOQUE },
  { nome: "Usuário Vendas", email: "vendas@erp.com", setor: Setor.VENDAS },
  { nome: "Usuário Financeiro", email: "financeiro@erp.com", setor: Setor.FINANCEIRO },
  { nome: "Usuário RH", email: "rh@erp.com", setor: Setor.RH },
  { nome: "Usuário Diretoria", email: "diretoria@erp.com", setor: Setor.DIRETORIA },
];

// Saldo inicial só vale na criação: rodar o seed de novo não desfaz movimentações.
const produtos = [
  { codigo: "P001", nome: "Caneta esferográfica azul", categoria: "Papelaria", quantidadeAtual: 120, quantidadeMinima: 30, preco: "2.50" },
  { codigo: "P002", nome: "Caderno universitário 96 folhas", categoria: "Papelaria", quantidadeAtual: 40, quantidadeMinima: 20, preco: "18.90" },
  { codigo: "P003", nome: "Papel A4 (resma 500 folhas)", categoria: "Papelaria", quantidadeAtual: 8, quantidadeMinima: 10, preco: "32.00" },
  { codigo: "P004", nome: "Grampeador de mesa", categoria: "Escritório", quantidadeAtual: 12, quantidadeMinima: 5, preco: "27.50" },
  { codigo: "P005", nome: "Toner para impressora laser", categoria: "Informática", quantidadeAtual: 0, quantidadeMinima: 3, preco: "189.90" },
  { codigo: "P006", nome: "Pendrive 32 GB", categoria: "Informática", quantidadeAtual: 25, quantidadeMinima: 10, preco: "45.00" },
  { codigo: "P007", nome: "Mouse USB", categoria: "Informática", quantidadeAtual: 6, quantidadeMinima: 5, preco: "39.90" },
  { codigo: "P008", nome: "Teclado USB", categoria: "Informática", quantidadeAtual: 15, quantidadeMinima: 5, preco: "79.90" },
];

const clientes = [
  { nome: "Comercial Silva Ltda", email: "compras@silva.exemplo" },
  { nome: "Papelaria Central", email: "contato@central.exemplo" },
  { nome: "Escola Aurora", email: "secretaria@aurora.exemplo" },
];

async function main() {
  const senhaHash = await bcrypt.hash("senha123", 10);
  for (const u of usuarios) {
    await prisma.usuario.upsert({
      where: { email: u.email },
      update: { nome: u.nome, setor: u.setor, senhaHash, ativo: true },
      create: { ...u, senhaHash },
    });
  }

  for (const { quantidadeAtual, ...p } of produtos) {
    await prisma.produto.upsert({
      where: { codigo: p.codigo },
      update: p,
      create: { ...p, quantidadeAtual },
    });
  }

  for (const c of clientes) {
    const existe = await prisma.cliente.findFirst({ where: { nome: c.nome } });
    if (!existe) await prisma.cliente.create({ data: { ...c, consentimentoEm: new Date() } });
  }

  console.log(
    `Seed concluído: ${usuarios.length} usuários, ${produtos.length} produtos e ${clientes.length} clientes.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
