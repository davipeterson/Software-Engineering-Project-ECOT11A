# Resultados dos testes de ponta a ponta (e2e)

Data: 14/12/2026, entre 21h e 21h50 (horário de Brasília).
Alvo: aplicação publicada em https://erp-ecot11a.vercel.app, no deploy do commit `5a7d73c`, com o banco de produção.

## Como rodar

```bash
npm install
npx playwright install chromium
npm run e2e          # todos os casos, menos o de 31 minutos (cerca de 1,5 min)
npm run e2e:sessao   # só CT09 e CT23 (cerca de 32 min)
```

Variáveis opcionais: `E2E_BASE_URL` (padrão https://erp-ecot11a.vercel.app) e `E2E_SENHA` (padrão `senha123`, a dos usuários do seed).

- Playwright com Chromium, um teste por vez. Configuração em `playwright.config.ts` e testes em `e2e/`. Os resultados ficam em `e2e-resultados/`, fora do git.
- Os testes ficam fora do `npm test`, do `tsc`, do eslint, do build e da CI.
- Tudo é feito pela interface. Cada arquivo cadastra seus próprios produtos com código `TESTE-E2E-<timestamp>-<tema>` e os exclui no fim (exclusão lógica).
- Os pedidos são feitos com `vendas@erp.com`, só com esses produtos, e cada teste termina com o pedido confirmado, porque a interface não tem cancelamento de rascunho.

## Resultados

Execução final de `npm run e2e`: 7 testes, 7 passaram, em 1,2 min. `npm run e2e:sessao`: 1 teste, passou, em 31,4 min.

### RS001: estoque (`e2e/estoque.spec.ts`)

| Caso | Resultado | Duração | Observação |
|---|---|---|---|
| CT01: entrada de 5 no detalhe do produto | Passou | 3,6 s | Mensagem "Movimentação registrada. Novo saldo: 5.", saldo 5 no detalhe e na linha do produto em `/estoque`. |
| CT02: saída manual de 1 com justificativa "Avaria" | Passou | 2,8 s | Saldo 4. A primeira linha do histórico mostra a data de hoje com hora, "Saída manual", 1, "Avaria" e "Usuário Estoque". |
| CT02 (A2): saída manual sem justificativa | Passou | 2,6 s | No navegador, o campo obrigatório impede o envio. Com a checagem do navegador removida, o servidor recusa com "Informe a justificativa da saída.". Saldo e histórico não mudam. |
| RN002: Vendas no detalhe do produto | Passou | 3,0 s | Vendas vê o saldo, mas não vê a seção "Entrada e saída" nem o botão de movimentação. Em `/estoque`, aparece "Seu perfil pode apenas consultar os saldos." |

### RS002: pedido de venda (`e2e/vendas.spec.ts`)

| Caso | Resultado | Duração | Observação |
|---|---|---|---|
| CT12: criar e confirmar pedido | Passou | 9,6 s | Busca pelo código do produto de teste, quantidade 2, "Confirmar pedido". O pedido aparece como "Confirmado" em `/vendas`. Como Estoque, o saldo baixou 2 e o histórico tem "Saída por venda", 2, "Pedido nº N", "Usuário Vendas". |
| CT16: quantidade acima do saldo | Passou | 15,5 s (com o CT17) | Pedido com 9999 unidades: não confirma, aparece "O pedido não foi confirmado...", a situação continua "Rascunho" e o saldo do produto não muda. |
| CT17: mensagem junto do item | Passou | (mesmo teste do CT16) | "Saldo insuficiente: disponível 18, no pedido 9999." aparece dentro da linha do item, que fica marcada como inválida. Ao adicionar outro produto ao pedido, a mensagem some da linha. |
| CT14: rascunho volta no próximo login | Passou | 15,2 s | Rascunho com 2 itens, "Sair", entrar de novo, "Continuar pedido em rascunho": abre o mesmo pedido, em rascunho, com as quantidades 1 e 2. |

### Sessão (`e2e/sessao-30min.spec.ts`)

| Caso | Resultado | Duração | Observação |
|---|---|---|---|
| CT09: sessão expirada exige novo login | Passou | 31,4 min (com o CT23) | Rascunho com 1 item, depois 31 minutos sem nenhuma requisição (o teste registra e confere que a lista ficou vazia). Ao recarregar, a página vai para `/login`. |
| CT23: rascunho sobrevive à sessão expirada | Passou | (mesmo teste do CT09) | Depois de entrar de novo, "Continuar pedido em rascunho" abre o mesmo pedido com o item e a quantidade 1. |

## Execuções anteriores

Antes da execução final, três falhas vieram do código dos testes, não da aplicação: localizadores que achavam a página anterior que o Next mantém escondida no DOM, um filtro do histórico e uma contagem feita antes de a tabela carregar. Corrigi os testes e rodei tudo de novo.

## Limitações

- **Um navegador.** Só o Chromium, sem Firefox, Safari ou celular.
- **Uma sessão por vez.** Os testes rodam em série, com um usuário por contexto. Não medem uso simultâneo nem disputa pela mesma unidade pela tela (isso está nos testes de integração).
- **Dados de teste na produção.** Os testes gravam no banco de produção pelo site publicado. Ficam produtos `TESTE-E2E-` desativados, com suas movimentações e pedidos confirmados (lista abaixo), visíveis na lista de pedidos de `vendas@erp.com` e no histórico desses produtos.
- **Usuário compartilhado.** Se `vendas@erp.com` tiver um rascunho aberto, os testes de Vendas param no início. Pelo mesmo motivo, o teste de sessão não pode rodar ao mesmo tempo que `vendas.spec.ts`.
- **Rede.** Os tempos incluem a internet entre a máquina de teste e a Vercel. Não é uma medição de desempenho.

## O que ficou no banco

- **16 produtos `TESTE-E2E-`, todos desativados.** Contando as execuções com falha: 12 de Vendas (V1 e V2 em 6 execuções de `vendas.spec.ts`, saldos entre 17 e 20), 3 de Estoque (saldo 4 cada) e 1 da sessão (saldo 4).
- **13 pedidos confirmados**, todos só com esses produtos: nº 40, 41, 44 a 54. Nenhum rascunho aberto.
- **35 movimentações** desses produtos: 16 entradas, 3 saídas manuais e 16 saídas por venda.
- **80 registros de log de auditoria** desses produtos e pedidos.
- **Apagados:** os 2 rascunhos deixados pelas falhas (nº 42 e 43), cada um com 1 item de produto `TESTE-E2E-`.
- **Sem alteração:** P001 a P008 com os mesmos saldos, os 5 usuários, os 3 clientes e o pedido nº 1.
