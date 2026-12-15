# ERP de Gestão Integrada

[![CI](https://github.com/davipeterson/Software-Engineering-Project-ECOT11A/actions/workflows/ci.yml/badge.svg)](https://github.com/davipeterson/Software-Engineering-Project-ECOT11A/actions/workflows/ci.yml)

Autor: Davi de Souza Peterson (2024006756)
Disciplina: ECOT11A, Laboratório de Engenharia de Software I (UNIFEI)

Aplicação publicada: **https://erp-ecot11a.vercel.app**

## Sobre o projeto

Sistema ERP interno para uma empresa de médio porte. Ele substitui as planilhas separadas de cada setor por um sistema único, com login por setor. O diferencial é a **baixa automática de estoque**: quando um pedido de venda é confirmado, o saldo de cada produto é descontado em uma única transação.

O que já funciona:

- **Login por setor** com sessão em cookie seguro, que expira após 30 minutos sem atividade. Cada perfil entra na página do seu setor e só acessa os módulos permitidos.
- **Estoque**: lista de produtos com saldo em tempo real, entrada e saída manual (saída exige justificativa), alerta em destaque para produtos no estoque mínimo, detalhe do produto com histórico e cadastro, edição e exclusão de produtos.
- **Vendas**: pedido salvo como rascunho automaticamente a cada item, recuperado no próximo acesso, e confirmação com baixa automática de estoque. Se algum item não tiver saldo, nada é gravado e o erro aparece junto ao item. Inclui cadastro de clientes com consentimento.
- **Auditoria**: toda alteração de estoque e de cadastro gera um registro com usuário, data e hora, valor anterior e valor novo.
- **Meu perfil**: edição do nome e troca de senha.

Financeiro, RH, Painel da Diretoria e LGPD não foram implementados nesta versão; essas páginas só exibem o título.

## Usuários de teste

Todos usam a senha `senha123`.

| E-mail | Setor | Página inicial |
|---|---|---|
| estoque@erp.com | Estoque | /estoque |
| vendas@erp.com | Vendas | /vendas |
| financeiro@erp.com | Financeiro | /financeiro |
| rh@erp.com | RH | /rh |
| diretoria@erp.com | Diretoria (acessa tudo) | /painel |

Permissões principais:

| Módulo | Estoque | Vendas | Financeiro | RH | Diretoria |
|---|---|---|---|---|---|
| Ver saldos de estoque | sim | sim, só leitura | não | não | sim |
| Movimentar estoque e cadastrar produtos | sim | não | não | não | sim |
| Pedidos e clientes | não | sim | não | não | sim |
| Financeiro | não | não | sim | não | sim |
| RH | não | não | não | sim | sim |
| Painel da Diretoria | não | não | não | não | sim |
| Meu perfil | sim | sim | sim | sim | sim |

## Tecnologias

Next.js 16 (App Router) com React e TypeScript, Prisma 7 com PostgreSQL (Neon), Tailwind CSS, Zod para validação, JWT com `jose` e senhas com `bcryptjs`, testes com Vitest e deploy na Vercel.

## Como rodar localmente

### Pré-requisitos

- Node.js 22 ou superior (a integração contínua usa o Node 24)
- Um banco PostgreSQL. Pode ser um projeto gratuito no [Neon](https://neon.tech) ou um PostgreSQL local.

### Passo a passo

1. Clone o repositório e instale as dependências:

   ```bash
   git clone https://github.com/davipeterson/Software-Engineering-Project-ECOT11A.git
   cd Software-Engineering-Project-ECOT11A
   npm install
   ```

2. Copie o arquivo de exemplo de variáveis de ambiente e preencha os valores:

   ```bash
   cp .env.example .env
   ```

   | Variável | Para que serve |
   |---|---|
   | `DATABASE_URL` | Conexão usada pela aplicação. No Neon, use a URL **com** pooler. |
   | `DIRECT_URL` | Conexão direta, usada pelas migrações e pelo seed. No Neon, use a URL **sem** pooler. Em um PostgreSQL local, pode ser igual à `DATABASE_URL`. |
   | `JWT_SECRET` | Segredo para assinar a sessão. Use uma frase longa e aleatória, por exemplo a saída de `openssl rand -base64 48`. |

3. Crie as tabelas e carregue os dados de teste (usuários, produtos e clientes):

   ```bash
   npx prisma migrate deploy
   npx prisma db seed
   ```

   O seed pode ser executado mais de uma vez sem duplicar dados.

4. Inicie o servidor de desenvolvimento:

   ```bash
   npm run dev
   ```

   Abra http://localhost:3000 e entre com um dos usuários de teste.

### Comandos úteis

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm test` | Testes de unidade (não precisam de banco) |
| `npm run test:integracao` | Testes de integração contra o banco do `.env` (usa a `DIRECT_URL`). Criam dados com código `TESTE-` e apagam no fim |
| `npm run e2e` | Testes de ponta a ponta no Chromium (Playwright) contra o site publicado (`E2E_BASE_URL`, padrão https://erp-ecot11a.vercel.app), com os usuários de teste. Criam produtos `TESTE-E2E-` pela interface e os excluem no fim. Antes, instale o navegador com `npx playwright install chromium`. O teste de sessão de 31 minutos roda à parte, com `npm run e2e:sessao` |
| `npx tsc --noEmit` | Verificação de tipos |
| `npm run build` | Build de produção |
| `npm start` | Executa o build de produção |
| `npx prisma studio` | Interface para consultar o banco |

## Estrutura

```
prisma/                 schema, migrações e seed
src/app/                telas e rotas (App Router)
src/proxy.ts            proteção das rotas por perfil (valida só o JWT)
src/server/auth/        sessão, JWT e tabela de permissões
src/server/services/    regras de negócio (Estoque, Pedido, Cliente, Auth, Auditoria)
tests/unit/             testes de unidade
```

As regras de negócio ficam nos services, nunca nas páginas. A permissão é checada no proxy e de novo em cada service.

## Regras de negócio implementadas

- **RN001**: o pedido só é confirmado se todos os itens tiverem saldo no momento da confirmação. A confirmação bloqueia as linhas do pedido e dos produtos (`SELECT ... FOR UPDATE`), valida, desconta o saldo, registra as movimentações e o log de auditoria e confirma, tudo em uma transação. Qualquer falha desfaz tudo e o pedido continua como rascunho.
- **RN002**: só os setores Estoque e Diretoria movimentam o estoque manualmente. Vendas apenas consulta os saldos.
- **RN003**: produto com saldo zero aparece como indisponível e não entra em novo pedido. Quantidade vazia, zero, negativa ou fracionada é rejeitada.
- O saldo de estoque nunca fica negativo.

## Deploy

Cada push na branch `main` gera um deploy automático na Vercel. As variáveis `DATABASE_URL`, `DIRECT_URL` e `JWT_SECRET` ficam configuradas no painel da Vercel. As migrações e o seed são executados a partir da máquina local, não no build.

O banco no plano gratuito do Neon é suspenso após alguns minutos sem uso, então o primeiro acesso depois disso pode demorar alguns segundos.
