# Plano de testes da Entrega 1 (T07)

Data: 30/11/2026. Atualizado em 14/12/2026.
Escopo: cenários RS001 (movimentação de estoque) e RS002 (pedido de venda com baixa automática), incluindo os fluxos de erro do documento de software: estoque insuficiente, produto indisponível, quantidade inválida e sessão expirada.

**Situação em 14/12/2026:** 24 casos. 23 verificados e passando; 1 com o cenário ajustado, que não se aplica (CT11). Nenhum passo pendente.

## Testes automatizados

Comando: `npm test` (Vitest, testes de unidade em `tests/unit`, sem banco; o Prisma é substituído por um simulado).

**Resultado em 14/12/2026: 7 arquivos, 92 testes, todos passando** (em 30/11/2026 eram 6 arquivos e 69 testes).

| Arquivo | Testes | O que cobre |
|---|---|---|
| `estoque.test.ts` | 18 | RN002, validação de quantidade, saldo nunca negativo, alerta de mínimo, transação da movimentação e log |
| `pedido.test.ts` | 13 | RN003, rascunho automático, total, acesso ao pedido |
| `confirmacao.test.ts` | 10 | RN001, transação da confirmação, bloqueio de linhas, desfazer em caso de falha |
| `cadastros.test.ts` | 18 | Cadastro de produtos e clientes, troca de senha |
| `permissoes.test.ts` | 7 | Tabela de permissões usada pelo proxy |
| `jwt.test.ts` | 3 | Token de sessão e expiração em 30 minutos |
| `paginacao.test.ts` | 23 | Paginação de `/estoque`, alerta de mínimo limitado e busca de produtos de Vendas |

### Testes de integração com o banco real

Comando: `npm run test:integracao` (Vitest com `vitest.integracao.config.mts`, arquivos em `tests/integracao`, conexão `DIRECT_URL` do `.env`). Ficam fora do `npm test` e da integração contínua, que não têm banco. Cada arquivo cria só produtos com código `TESTE-` e pedidos feitos apenas com eles, e apaga tudo no fim (`scripts/limpeza-prefixo.ts`).

**Resultado em 14/12/2026, contra o banco de produção: 2 arquivos, 10 testes, todos passando.** Depois de cada execução, o banco voltou às mesmas contagens de antes.

| Arquivo | Testes | O que cobre |
|---|---|---|
| `tests/integracao/estoque.test.ts` | 5 | Alerta de mínimo com a comparação entre colunas no banco (abaixo e igual entram, acima não, contagem bate) e paginação com ordem estável entre páginas |
| `tests/integracao/pedido.test.ts` | 5 | CT19 (falha real no meio da confirmação), RN001 com dois pedidos disputando a última unidade (3 rodadas) e CT14 |

### Testes no navegador (e2e)

Comandos: `npm run e2e` (7 testes, cerca de 1,5 min) e `npm run e2e:sessao` (CT09 e CT23, 31 minutos sem atividade). Playwright com um Chromium real, contra o site publicado e o banco de produção. Os produtos de teste são cadastrados pela própria interface, com código `TESTE-E2E-<timestamp>`, e excluídos no fim pela exclusão lógica. Detalhes, durações e o que ficou no banco: `resultados-e2e.md`.

**Resultado em 14/12/2026: 8 testes, todos passando.**

| Arquivo | Testes | O que cobre |
|---|---|---|
| `e2e/estoque.spec.ts` | 4 | CT01, CT02, CT03 (saída sem justificativa) e RN002 (CT08) |
| `e2e/vendas.spec.ts` | 3 | CT12, CT16 e CT17 (no mesmo teste) e CT14 |
| `e2e/sessao-30min.spec.ts` | 1 | CT09 e CT23 |

## Como ler a coluna "Resultado atual"

O resultado atual é o de cada tipo de verificação abaixo:

- **Automatizado:** teste do Vitest, pelo nome (`arquivo > grupo > teste`). Todos passaram na execução acima.
- **Produção (leitura):** conferido em https://erp-ecot11a.vercel.app em 30/11/2026, com login dos usuários de teste e apenas requisições de leitura. Exceção: um POST que o proxy recusa antes de chegar à aplicação.
- **Service no banco:** conferido em 30/11/2026 chamando os services diretamente, com o banco configurado no `.env` local, durante o desenvolvimento das tarefas T03 a T06. Os dados de teste foram desfeitos depois, e o saldo do P007 foi restaurado com uma entrada de ajuste.
- **Navegador (e2e):** o passo a passo pelas telas, executado em 14/12/2026 com Playwright em um Chromium real, contra o site publicado, com os usuários de teste. Substitui os antigos passos manuais.

## RS001: registro de movimentação de estoque

| ID | Caso | Como é verificado | Resultado atual |
|---|---|---|---|
| CT01 | Fluxo principal: ESTOQUE registra uma entrada e o saldo aumenta | Automatizado: `estoque.test.ts > saldo > entrada soma e saída subtrai` e `registrarMovimentacao > grava o log de auditoria com valor anterior e novo` (entrada de 5 → 9). Navegador (e2e): entrar como estoque@erp.com, abrir o produto de teste em `/estoque/[id]` (a movimentação fica no detalhe do produto), tipo Entrada, quantidade 5, "Registrar movimentação" e conferir o novo saldo no detalhe e na tabela de `/estoque`. | Automatizado: passou. Service no banco: P001 de 120 para 121. Navegador em 14/12/2026: passou; saldo de 0 para 5 no detalhe e na tabela. |
| CT02 | Saída manual com justificativa reduz o saldo e registra data, hora e usuário | Automatizado: `registrarMovimentacao > atualiza o saldo e grava a movimentação na transação`. Navegador (e2e): no detalhe do produto de teste, tipo Saída manual, quantidade 1, justificativa "Avaria"; conferir o saldo e o histórico na mesma página. | Automatizado: passou. Service no banco: P001 de 121 para 120, com usuário e justificativa no histórico. Navegador em 14/12/2026: passou; saldo 4 e histórico com data, hora, "Saída manual", 1, "Avaria" e "Usuário Estoque". |
| CT03 | A2: saída manual sem justificativa é recusada | Automatizado: `validação de quantidade > exige justificativa na saída manual`. Navegador (e2e): `CT02 (A2)`, enviando sem justificativa com e sem a checagem do navegador. | Automatizado: passou. Navegador em 14/12/2026: passou; o navegador não envia, o servidor recusa com "Informe a justificativa da saída." e o saldo não muda. |
| CT04 | A1: produto no mínimo ou abaixo aparece em destaque na tela inicial | Automatizado: `saldo > alerta quando o saldo é menor ou igual ao mínimo` e `saldo > filtra os produtos que precisam de destaque`. Produção: `/estoque` como estoque@erp.com. | Automatizado: passou. Produção: a caixa de alerta aparece com P003 (8, mínimo 10) e P005 (0, selo "Sem saldo"). |
| CT05 | RNF001.4: alerta a no máximo 1 clique do detalhe e com contraste de 4,5:1 | Produção: links da caixa de alerta. Contraste: `node scripts/verificar-contraste.mjs` (ver `resultados-contraste.md`). | Produção: links diretos para `/estoque/3` e `/estoque/5`, e o detalhe abre com o histórico. Contraste do alerta: 13,47:1 no modo claro e 14,47:1 no escuro. |
| CT06 | E1: quantidade inválida (vazia, zero, negativa, fracionada ou texto) não é registrada | Automatizado: `validação de quantidade > rejeita quantidade %j` (5 casos: "", "0", "-3", "2.5", "abc"). | Automatizado: passou. |
| CT07 | Saída maior que o saldo é recusada e o saldo nunca fica negativo | Automatizado: `saldo > nunca fica negativo` e `registrarMovimentacao > recusa saída maior que o saldo sem alterar nada`. | Automatizado: passou. Service no banco: saída de 999.999 recusada com "Saldo insuficiente: disponível 120, solicitado 999999." |
| CT08 | E3 e RN002: usuário de outro setor tenta movimentar | Automatizado: `RN002 > VENDAS é barrado no service antes de tocar no banco`, `RN002 > só ESTOQUE e DIRETORIA podem movimentar` e `permissoes > VENDAS consulta o estoque, mas não envia dados para ele (RN002)`. Produção: VENDAS abre `/estoque` e tenta enviar dados. | Automatizado: passou. Produção: VENDAS vê os saldos sem o formulário ("Seu perfil pode apenas consultar os saldos."), e o POST em `/estoque` recebe 403. FINANCEIRO em `/estoque` vai para `/acesso-negado`. Navegador em 14/12/2026 (`RN002`): VENDAS abre o detalhe do produto e não vê o formulário de movimentação. |
| CT09 | E4: sessão expirada exige novo login | Automatizado: `jwt > expiração da sessão (RNF002.2) > aceita o token antes de 30 min e rejeita depois` e `token de sessão > rejeita token ausente ou adulterado`. Produção: requisição com cookie inválido e sem cookie. Navegador (e2e): como vendas@erp.com, criar um rascunho, ficar 31 min sem nenhuma requisição e recarregar. | Automatizado: passou. Produção: cookie inválido e ausência de cookie redirecionam para `/login`. Navegador em 14/12/2026: passou; nenhuma requisição na espera, e recarregar levou a `/login`. |
| CT10 | RNF001.2: toda movimentação gera log com usuário, data, hora e valores anterior e novo | Automatizado: `registrarMovimentacao > grava o log de auditoria com valor anterior e novo`; na saída recusada, o log não é gravado. | Automatizado: passou. Service no banco: dois registros em LogAuditoria com valor anterior e novo. |
| CT11 | E2: queda de conexão no preenchimento guarda rascunho da movimentação | Exceção E2 retirada do RS001. A movimentação tem poucos campos e é gravada em uma única ação ao enviar o formulário, então perder o preenchimento custa pouco, ao contrário do pedido de venda (CT14). | **Cenário ajustado, não se aplica.** |

## RS002: pedido de venda com baixa automática

| ID | Caso | Como é verificado | Resultado atual |
|---|---|---|---|
| CT12 | Fluxo principal: VENDAS cria o pedido, confirma e o estoque diminui sozinho | Automatizado: `confirmarPedido > baixa o estoque, grava movimentações e logs e confirma o pedido`. Navegador (e2e): entrar como vendas@erp.com, "Novo pedido", buscar o produto de teste pelo código, quantidade 2, "Confirmar pedido"; conferir o pedido como "Confirmado" em `/vendas` e, como estoque@erp.com, o saldo e o histórico do produto. | Automatizado: passou. Service no banco: pedido nº 1 confirmado e P007 de 6 para 4 (depois restaurado para 6). Navegador em 14/12/2026: passou; o saldo baixou 2 e o histórico tem "Saída por venda" com o número do pedido e "Usuário Vendas". |
| CT13 | Rascunho criado automaticamente ao adicionar o primeiro item | Automatizado: `adicionarItem (rascunho automático) > cria o rascunho no primeiro item` e `soma a quantidade quando o produto já está no pedido`. | Automatizado: passou. Service no banco: pedido criado como RASCUNHO no 1º item. |
| CT14 | E2 e RNF002.3: rascunho volta no próximo login, com os itens | Integração: `pedido.test.ts > CT14: rascunho volta no próximo login, com os itens` (rascunho com 2 itens; `obterRascunhoAtual` com uma sessão montada de novo a partir do banco). Navegador (e2e): adicionar 2 itens, sair, entrar de novo e abrir "Continuar pedido em rascunho". | Integração em 14/12/2026: passou. O rascunho certo voltou, como RASCUNHO e editável, com os 2 itens, as quantidades e o total. Navegador em 14/12/2026: passou; o mesmo pedido abriu em rascunho com as quantidades 1 e 2. |
| CT15 | A1 e RN003: produto com estoque zerado aparece indisponível e não pode ser adicionado | Automatizado: `RN003 > rejeita produto com saldo zero` e `adicionarItem > não adiciona produto com saldo zero (RN003)`. Produção: lista de produtos em `/vendas/novo`. | Automatizado: passou. Produção: o Toner (P005) aparece como "(indisponível)" e desabilitado. Service no banco: inclusão recusada com "Toner para impressora laser está indisponível (sem saldo)." |
| CT16 | E1 e RN001: estoque insuficiente não confirma e o pedido continua RASCUNHO | Automatizado: `confirmarPedido > não confirma se um item não tem saldo: nada é gravado e o erro vem no item` e `RN001: verificarSaldos > aponta o erro em cada item sem saldo suficiente`. Navegador (e2e): pedido com o produto de teste × 9999 e "Confirmar pedido". | Automatizado: passou. Service no banco: confirmação recusada, pedido em RASCUNHO e saldos de P001 e P002 inalterados. Navegador em 14/12/2026: passou; não confirmou, a situação continuou "Rascunho" e o saldo do produto não mudou. |
| CT17 | RNF002.4: mensagem clara junto ao item com problema | Automatizado: o erro volta indexado pelo item (`errosItens`) no teste do CT16. Navegador (e2e): no cenário do CT16, conferir a mensagem na linha do item e que ela some ao alterar o pedido (adicionando outro produto). | Automatizado: passou. Navegador em 14/12/2026: passou; "Saldo insuficiente: disponível 18, no pedido 9999." apareceu dentro da linha do item e sumiu ao adicionar outro produto. |
| CT18 | E3: quantidade vazia, zero ou negativa no item não é adicionada | Automatizado: `adicionarItem > rejeita quantidade zero, vazia ou negativa`. Produção: o campo de quantidade em `/vendas/novo` tem mínimo 1. | Automatizado: passou. Produção: campo com `min="1"`. |
| CT19 | Falha no meio da confirmação desfaz tudo | Automatizado: `confirmarPedido > propaga falha do banco para a transação desfazer tudo` (falha simulada ao gravar as movimentações). Integração: `pedido.test.ts > CT19: falha no meio da confirmação desfaz tudo`, com a transação real e a gravação das movimentações falhando depois do UPDATE dos saldos. | Automatizado: passou. Integração em 14/12/2026: passou. No banco, os saldos ficaram iguais, o pedido continuou RASCUNHO e nenhuma movimentação nem log foi criado. Sem a falha, o mesmo pedido confirmou em seguida. |
| CT20 | Confirmação bloqueia as linhas do pedido e dos produtos | Automatizado: `confirmarPedido > bloqueia as linhas do pedido e dos produtos com FOR UPDATE`. | Automatizado: passou. |
| CT21 | Pedido já confirmado não é confirmado nem alterado de novo | Automatizado: `confirmarPedido > recusa pedido já confirmado e pedido de outro vendedor` e `adicionarItem > não altera pedido já confirmado`. | Automatizado: passou. Service no banco: nova confirmação do pedido nº 1 recusada. |
| CT22 | RNF002.2: só Vendas (e a Diretoria) confirmam pedidos; outros setores são barrados | Automatizado: `confirmarPedido > ESTOQUE não confirma pedido`, `adicionarItem > ESTOQUE não registra pedido` e `permissoes > ESTOQUE movimenta o estoque e não abre Vendas`. Produção: ESTOQUE abre `/vendas`. | Automatizado: passou. Produção: ESTOQUE em `/vendas` vai para `/acesso-negado`. |
| CT23 | Sessão expirada durante o pedido exige novo login | Igual ao CT09. Como o rascunho é gravado a cada item, nada do que já foi adicionado se perde. Navegador (e2e): no mesmo teste do CT09, entrar de novo e abrir "Continuar pedido em rascunho". | Automatizado: passou. Produção: redirecionamento para `/login` conferido. Navegador em 14/12/2026: passou; depois da sessão expirada, o rascunho abriu com o item e a quantidade 1. |
| CT24 | Login leva cada perfil à página do seu setor | Automatizado: `permissoes > cada perfil tem a página inicial do seu setor`. Produção: login de estoque, vendas e financeiro. | Automatizado: passou. Produção: estoque → `/estoque`, vendas → `/vendas`, financeiro → `/financeiro`. |

## Pendências

Nenhuma.

Resolvidos em 14/12/2026: os testes de integração com banco real do CT19 e do CT14, as medições de desempenho com 10.000 produtos e pedidos de 50 itens (ver `resultados-desempenho.md`, seção "Medição com volume") e os passos no navegador do CT01, CT02, CT09, CT12, CT14, CT16, CT17 e CT23, agora executados com Playwright (ver `resultados-e2e.md`).
