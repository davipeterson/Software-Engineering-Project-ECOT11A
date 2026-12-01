# Resultados de desempenho (T07)

Data da medição: 30/11/2026, por volta de 22h20 (horário de Brasília).
Alvo: aplicação publicada em https://erp-ecot11a.vercel.app (Vercel Hobby e banco Neon no plano gratuito).

## Como foi medido

Script: `scripts/medir-desempenho.mjs` (executar com `node scripts/medir-desempenho.mjs`).

- O script envia o formulário de login como um navegador sem JavaScript, com o usuário de teste `diretoria@erp.com`, que abre todas as rotas medidas. Depois faz apenas requisições GET. Nenhum dado do banco é alterado.
- Para cada rota, a **primeira requisição** é registrada à parte, porque pode incluir partida a frio (função da Vercel parada e banco do Neon suspenso). Em seguida vêm **20 requisições em sequência**, usadas no cálculo da mediana e do percentil 95.
- O tempo principal é o **total até o fim da página**. As telas são transmitidas em partes: o cabeçalho chega primeiro e a lista vem depois da consulta ao banco, então só o tempo total inclui a consulta. O tempo até o primeiro byte aparece como referência.
- O percentil 95 usa o método do posto mais próximo: com 20 amostras, é o 19º menor valor.
- Os tempos incluem a latência da internet entre a máquina de desenvolvimento e a Vercel. Foram feitas duas execuções seguidas.

## Resultados

### Execução 1 (login em 3.892 ms, com partida a frio)

| Rota | Primeira | Mediana | P95 | Máximo | 1º byte (mediana) | 1º byte (P95) |
|---|---|---|---|---|---|---|
| /estoque | 738 ms | 305 ms | 465 ms | 2.065 ms | 40 ms | 195 ms |
| /vendas | 753 ms | 417 ms | 468 ms | 487 ms | 43 ms | 101 ms |
| /vendas/clientes | 595 ms | 297 ms | 313 ms | 454 ms | 38 ms | 51 ms |

### Execução 2 (login em 712 ms, ambiente já aquecido)

| Rota | Primeira | Mediana | P95 | Máximo | 1º byte (mediana) | 1º byte (P95) |
|---|---|---|---|---|---|---|
| /estoque | 297 ms | 302 ms | 322 ms | 338 ms | 45 ms | 70 ms |
| /vendas | 1.128 ms | 413 ms | 423 ms | 455 ms | 40 ms | 53 ms |
| /vendas/clientes | 295 ms | 295 ms | 405 ms | 444 ms | 38 ms | 59 ms |

## Comparação com os requisitos

| Requisito | Limite | Medido | Situação |
|---|---|---|---|
| RNF001.1: consulta de saldos em `/estoque` | até 2 s em 95% das requisições, com até 10.000 produtos | P95 de 465 ms e 322 ms, com os 8 produtos atuais | **Atende com a base atual.** O cenário de 10.000 produtos ainda não foi medido (ver pendências). |
| RNF002.1: baixa no estoque ao confirmar pedido | até 3 s, pedidos de até 50 itens | Não medido na produção, porque confirmar um pedido grava no banco | **Pendente.** Referência: em 30/11/2026, a confirmação de um pedido de 1 item levou cerca de 120 ms no service, contra o banco do `.env` local. |
| Outras telas (`/vendas`, `/vendas/clientes`) | sem limite próprio; usado o de 2 s como referência | P95 entre 313 ms e 468 ms | Dentro da referência. |

## Observações

- **Partida a frio.** A primeira requisição de cada rota levou de 295 ms a 1.128 ms. Na execução 1, o login levou 3,9 s, provavelmente porque incluiu a partida da função, o banco do Neon saindo da suspensão e o cálculo do bcrypt. Na execução 2, levou 0,7 s. O briefing já prevê essa demora após 5 minutos sem uso.
- **Pico isolado.** Na execução 1, uma das 20 requisições de `/estoque` levou 2.065 ms. Ela ficou fora do P95 (465 ms) e não se repetiu na execução 2.
- **Não é teste de carga.** As requisições são sequenciais, de um único cliente. O RNF001.1 pede um teste de carga com 10.000 produtos.

## Pendências para fechar os RNFs de desempenho

1. **RNF001.1 com 10.000 produtos.** Criar um branch de banco no Neon, cadastrar 10.000 produtos nele, apontar um deploy de pré-visualização para esse branch e rodar o script com `BASE_URL` desse deploy, sem tocar no banco de produção.
   Há um risco conhecido: hoje `/estoque` lista todos os produtos na tabela e também no seletor do formulário de movimentação, sem paginação. Com 10.000 produtos a página fica grande e pode passar de 2 s. O mais provável é que seja preciso paginar ou buscar antes desse teste.
2. **RNF002.1 com 50 itens.** No mesmo branch, criar pedidos de 50 itens e medir o tempo de `confirmarPedido`. O número de consultas da confirmação não cresce com a quantidade de itens: são duas leituras com bloqueio, uma leitura dos itens, um único `UPDATE` com todos os saldos, dois `createMany` e uma atualização do pedido. Por isso a expectativa é ficar bem abaixo de 3 s, mas isso ainda precisa ser medido.
