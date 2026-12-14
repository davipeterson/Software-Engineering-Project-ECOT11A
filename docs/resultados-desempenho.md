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
| RNF001.1: consulta de saldos em `/estoque` | até 2 s em 95% das requisições, com até 10.000 produtos | 30/11/2026: P95 de 465 ms e 322 ms, com 8 produtos. 14/12/2026: P95 entre 517 ms e 540 ms com 10.008 produtos, na primeira página, numa do meio e na última | **Atende**, com 10.000 produtos (ver "Medição com volume"). |
| RNF002.1: baixa no estoque ao confirmar pedido | até 3 s, pedidos de até 50 itens | 14/12/2026: pedidos de 50 itens com mediana de 136 ms, P95 de 144 ms e máximo de 144 ms em `confirmarPedido` | **Atende** (ver "Medição com volume"). |
| Outras telas (`/vendas`, `/vendas/clientes`) | sem limite próprio; usado o de 2 s como referência | P95 entre 313 ms e 468 ms | Dentro da referência. |

## Observações

- **Partida a frio.** A primeira requisição de cada rota levou de 295 ms a 1.128 ms. Na execução 1, o login levou 3,9 s, provavelmente porque incluiu a partida da função, o banco do Neon saindo da suspensão e o cálculo do bcrypt. Na execução 2, levou 0,7 s. O briefing já prevê essa demora após 5 minutos sem uso.
- **Pico isolado.** Na execução 1, uma das 20 requisições de `/estoque` levou 2.065 ms. Ela ficou fora do P95 (465 ms) e não se repetiu na execução 2.
- **Não é teste de carga.** As requisições são sequenciais, de um único cliente. O RNF001.1 pede um teste de carga com 10.000 produtos.

## Pendências para fechar os RNFs de desempenho

As duas pendências abaixo, registradas em 30/11/2026, foram resolvidas em 14/12/2026: a paginação de `/estoque` e a busca limitada de Vendas entraram na issue #13, e as medições estão em "Medição com volume (14/12/2026)". A medição foi feita no banco de produção, com dados de prefixo `PERF-` apagados no fim, em vez de um branch do Neon.

1. **RNF001.1 com 10.000 produtos.** Criar um branch de banco no Neon, cadastrar 10.000 produtos nele, apontar um deploy de pré-visualização para esse branch e rodar o script com `BASE_URL` desse deploy, sem tocar no banco de produção.
   Há um risco conhecido: hoje `/estoque` lista todos os produtos na tabela e também no seletor do formulário de movimentação, sem paginação. Com 10.000 produtos a página fica grande e pode passar de 2 s. O mais provável é que seja preciso paginar ou buscar antes desse teste.
2. **RNF002.1 com 50 itens.** No mesmo branch, criar pedidos de 50 itens e medir o tempo de `confirmarPedido`. O número de consultas da confirmação não cresce com a quantidade de itens: são duas leituras com bloqueio, uma leitura dos itens, um único `UPDATE` com todos os saldos, dois `createMany` e uma atualização do pedido. Por isso a expectativa é ficar bem abaixo de 3 s, mas isso ainda precisa ser medido.

## Medição com volume (14/12/2026)

Data: 14/12/2026, por volta de 20h20 (horário de Brasília).
Alvo: aplicação publicada em https://erp-ecot11a.vercel.app, no deploy do commit `ac8278a` (paginação de `/estoque` e busca limitada em Vendas). Antes de medir, o script conferiu no site que a paginação e a busca já estavam publicadas, e o status da Vercel para esse commit estava como concluído.

### Como foi medido

Script: `scripts/medir-volume.mjs`, em etapas (`npx tsx scripts/medir-volume.mjs <etapa>`): `deploy`, `preparar`, `web`, `confirmacao` e `limpar`.

- **Massa de dados.** 10.000 produtos com código `PERF-00001` a `PERF-10000`, inseridos no banco de produção em 10 lotes de 1.000 (`createMany`, 1,9 s no total). Saldos variados: 1 em cada 20 sem saldo, outro 1 em cada 20 abaixo do mínimo e o resto com saldo entre 500 e 1.499. Com os 8 produtos do seed, ficaram 10.008 produtos ativos (201 páginas) e 1.002 em alerta.
- **RNF001.1 (telas).** Mesmo método da medição de 30/11/2026: login uma vez com `diretoria@erp.com`, primeira requisição de cada rota à parte, depois 20 requisições em sequência; mediana, P95 (posto mais próximo, o 19º de 20), máximo e tempo até o primeiro byte. O tempo principal é até o fim da página. Rotas: `/estoque` (página 1), `/estoque?pagina=101` (meio), `/estoque?pagina=201` (última, com 8 produtos), `/vendas/novo` e `/vendas/novo?busca=PERF-05`. Cada resposta foi conferida pelo conteúdo ("Página N de 201" e o aviso de 20 resultados da busca). Duas execuções seguidas.
- **Alerta.** A caixa de alerta é carregada em todas as páginas de `/estoque`, então o seu tempo já está nas rotas acima. A consulta `listarProdutosEmAlerta` também foi medida sozinha, a partir da máquina local.
- **RNF002.1 (confirmação).** 13 pedidos de 50 itens, cada um com 50 produtos `PERF-` diferentes (650 produtos, nenhum repetido), todos com saldo de sobra, criados como rascunho do usuário `vendas@erp.com`. Para cada pedido, medido o tempo de `confirmarPedido` chamado pelo service, apontando para o banco de produção. O primeiro pedido fica à parte (abertura de conexão); os outros 12 entram na mediana e no P95. **Esse tempo é medido a partir da máquina local e inclui a latência de rede até o Neon**; na Vercel, a função fica mais perto do banco.
- **Limpeza.** No fim, foram apagados todos os registros ligados ao prefixo `PERF-`, na ordem de dependência: logs de auditoria desses produtos e pedidos, movimentações, itens, pedidos e produtos (`scripts/limpeza-prefixo.ts`, que imprime as contagens e confere o prefixo antes de apagar). Nada do seed foi alterado.

### RNF001.1: telas com 10.008 produtos

Execução 1 (login em 650 ms):

| Rota | Primeira | Mediana | P95 | Máximo | 1º byte (mediana) | 1º byte (P95) | Página |
|---|---|---|---|---|---|---|---|
| /estoque (página 1) | 1.060 ms | 419 ms | 522 ms | 562 ms | 33 ms | 74 ms | 115 KB |
| /estoque?pagina=101 | 500 ms | 445 ms | 533 ms | 597 ms | 32 ms | 49 ms | 116 KB |
| /estoque?pagina=201 | 521 ms | 423 ms | 517 ms | 518 ms | 35 ms | 58 ms | 44 KB |
| /vendas/novo | 407 ms | 409 ms | 526 ms | 626 ms | 33 ms | 51 ms | 28 KB |
| /vendas/novo?busca=PERF-05 | 417 ms | 438 ms | 514 ms | 515 ms | 33 ms | 48 ms | 28 KB |

Execução 2 (login em 616 ms):

| Rota | Primeira | Mediana | P95 | Máximo | 1º byte (mediana) | 1º byte (P95) | Página |
|---|---|---|---|---|---|---|---|
| /estoque (página 1) | 1.173 ms | 458 ms | 540 ms | 557 ms | 39 ms | 64 ms | 115 KB |
| /estoque?pagina=101 | 447 ms | 507 ms | 540 ms | 609 ms | 34 ms | 48 ms | 116 KB |
| /estoque?pagina=201 | 511 ms | 445 ms | 536 ms | 550 ms | 34 ms | 45 ms | 44 KB |
| /vendas/novo | 403 ms | 407 ms | 518 ms | 526 ms | 34 ms | 52 ms | 28 KB |
| /vendas/novo?busca=PERF-05 | 416 ms | 411 ms | 513 ms | 520 ms | 35 ms | 44 ms | 28 KB |

Consulta do alerta sozinha (`listarProdutosEmAlerta`, 1.002 produtos em alerta, lista limitada a 20), da máquina local até o Neon:

| Execução | Primeira | Mediana | P95 | Máximo |
|---|---|---|---|---|
| 1 | 96 ms | 12 ms | 14 ms | 14 ms |
| 2 | 239 ms | 13 ms | 16 ms | 16 ms |

`/vendas/novo` continua com 21 opções no seletor (a opção "Selecione" e os 20 produtos da busca), mesmo com 10.008 produtos no banco.

### RNF002.1: confirmação de pedidos de 50 itens

| Pedidos medidos | Primeiro (à parte) | Mediana | P95 | Máximo |
|---|---|---|---|---|
| 12 | 164 ms | 136 ms | 144 ms | 144 ms |

Tempos de cada pedido, em ordem: 164, 144, 136, 136, 139, 137, 133, 144, 136, 135, 130, 133 e 130 ms. Os 13 pedidos foram confirmados e geraram as 650 movimentações de saída esperadas.

### Conclusão

| Requisito | Limite | Medido em 14/12/2026 | Situação |
|---|---|---|---|
| RNF001.1 | até 2 s em 95% das requisições, com 10.000 produtos | P95 de 517 ms a 540 ms em `/estoque` (início, meio e fim), nas duas execuções | Atende |
| RNF002.1 | até 3 s, pedidos de até 50 itens | P95 de 144 ms e máximo de 144 ms (164 ms no primeiro pedido, medido à parte) | Atende |

### Limitações

- **Não é teste de carga.** As requisições são sequenciais, de um único cliente, como na medição de 30/11/2026. Não mede vários usuários ao mesmo tempo.
- **Rede local.** Os tempos das telas incluem a internet entre a máquina de desenvolvimento e a Vercel. O tempo da confirmação inclui a latência entre a máquina local e o Neon, e não o caminho da Vercel até o Neon.
- **A confirmação foi medida no service**, não pelo botão da tela: não inclui o envio do formulário nem a nova renderização da página do pedido.
- **Partida a frio.** A primeira requisição de `/estoque` levou 1,1 s e 1,2 s, ainda abaixo de 2 s, e ficou fora da mediana e do P95, como antes.
- **Massa sintética.** Nomes e códigos sequenciais (`PERF produto 00001`). A busca de Vendas usa `contains` sem índice próprio; com 10.008 produtos ela respondeu dentro do tempo acima, mas não foi medida com bases maiores.

### Limpeza e o que ficou no banco

A etapa `limpar` apagou 10.000 produtos, 13 pedidos, 650 itens, 650 movimentações e 663 logs de auditoria, todos ligados ao prefixo `PERF-` (os logs eram das baixas e confirmações desses pedidos de teste, sem relação com o histórico real). A contagem de produtos ativos voltou a 8, o valor original, e o banco ficou com as mesmas contagens de antes da medição: 8 produtos (P001 a P008, com os saldos de antes), 1 pedido, 1 item, 6 movimentações, 5 logs, 5 usuários e 3 clientes. Nenhum registro precisou ser só desativado. A única marca que fica são os contadores de id (sequências) do Postgres, que avançaram: o próximo pedido real não será o nº 2.
