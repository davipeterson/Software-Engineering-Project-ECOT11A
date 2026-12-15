# Resultados dos testes de ponta a ponta (e2e)

Data: 14/12/2026, entre 21h e 21h50 (horário de Brasília).
Alvo: aplicação publicada em https://erp-ecot11a.vercel.app, no deploy do commit `5a7d73c` (status da Vercel concluído). O código da aplicação nesse commit é o mesmo de `ac8278a`: os commits seguintes só mudaram testes e documentação.
Banco: o de produção, usado pelo site publicado.

## Como rodar

```bash
npm install
npx playwright install chromium
npm run e2e          # todos os casos, menos o de 31 minutos (cerca de 1,5 min)
npm run e2e:sessao   # só CT09 e CT23 (cerca de 32 min)
```

Variáveis opcionais: `E2E_BASE_URL` (padrão https://erp-ecot11a.vercel.app) e `E2E_SENHA` (padrão `senha123`, a dos usuários do seed).

- Playwright com um Chromium real (sem interface gráfica), um teste por vez (`workers: 1`). Configuração em `playwright.config.ts`, testes em `e2e/`.
- Traces, capturas de tela e o relatório HTML ficam em `e2e-resultados/`, ignorada pelo git. Os testes ficam fora do `npm test`, do `tsc`, do eslint, do build e da CI.
- Tudo é feito pela interface, como um usuário faria. Cada arquivo cadastra seus próprios produtos pelo perfil Estoque, em "Novo produto", com código `TESTE-E2E-<timestamp>-<tema>`, dá entrada de saldo pela tela do produto e, no fim, exclui o produto pela tela de edição (exclusão lógica).
- Os pedidos são feitos com `vendas@erp.com` e só com esses produtos. Cada teste termina com o pedido confirmado, porque a interface não tem cancelamento e um rascunho aberto faria o próximo "Novo pedido" do usuário de Vendas cair nele. Antes de começar um pedido, o teste confere que o botão diz "Novo pedido", para nunca continuar um rascunho de outra pessoa.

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
| CT17: mensagem junto do item | Passou | (mesmo teste do CT16) | "Saldo insuficiente: disponível 18, no pedido 9999." aparece dentro da linha do item, que fica marcada como inválida. Ao adicionar outro produto ao pedido, a mensagem some da linha. Depois o item impossível é removido e o pedido é confirmado, para encerrar o rascunho. |
| CT14: rascunho volta no próximo login | Passou | 15,2 s | Rascunho com 2 itens, "Sair", entrar de novo, "Continuar pedido em rascunho": abre o mesmo pedido, em rascunho, com as quantidades 1 e 2. |

### Sessão (`e2e/sessao-30min.spec.ts`)

| Caso | Resultado | Duração | Observação |
|---|---|---|---|
| CT09: sessão expirada exige novo login | Passou | 31,4 min (com o CT23) | Rascunho com 1 item, depois 31 minutos sem nenhuma requisição (o teste registra e confere que a lista ficou vazia). Ao recarregar, a página vai para `/login`. |
| CT23: rascunho sobrevive à sessão expirada | Passou | (mesmo teste do CT09) | Depois de entrar de novo, "Continuar pedido em rascunho" abre o mesmo pedido com o item e a quantidade 1. Depois o pedido é confirmado, para encerrar o rascunho. |

## Execuções anteriores e ajustes nos testes

Antes da execução final houve três falhas, todas do código de teste, sem defeito da aplicação. Nenhuma verificação foi retirada ou afrouxada:

1. **CT14, primeira execução.** Depois do redirecionamento feito pela server action, de `/vendas/novo` para `/vendas/N`, o campo de busca aparecia duas vezes no DOM. Com `cacheComponents`, o Next 16 mantém a página anterior no DOM com `display:none` (conferido navegando de `/vendas` para `/vendas/clientes`: o `<main>` anterior continua no DOM, escondido). O usuário só vê uma página. Os localizadores por rótulo e por CSS passaram a procurar só no `<main>` visível. A falha deixou um rascunho aberto no usuário de Vendas, com um produto de teste já excluído; ele foi apagado direto no banco, junto com o item, depois de conferir que todos os itens eram `TESTE-E2E-`. Isso se repetiu uma vez ao rodar só o CT14 para ver a mensagem de erro.
2. **CT12, segunda execução.** Um erro na correção acima deixou o filtro do histórico procurando o título fora da seção. O saldo já tinha baixado 2 corretamente. O filtro foi corrigido.
3. **CT02 (A2), primeira execução de `npm run e2e`.** A contagem das linhas do histórico antes do envio era lida antes de a tabela aparecer (a página chega em partes) e deu 0. Depois do envio recusado havia as 2 linhas esperadas (a entrada e a saída anteriores) e o saldo continuava 4. O teste passou a esperar a tabela antes de contar. Por causa do modo em série, o teste RN002 não rodou nessa execução.

A ordem também foi ajustada: o teste de sessão foi iniciado depois de `vendas.spec.ts`, e não antes. Os dois usam `vendas@erp.com`, e `/vendas/novo` leva ao rascunho aberto do usuário. Se o teste de 31 minutos estivesse esperando com o seu rascunho, o CT12 teria caído nele e o confirmado. `estoque.spec.ts`, que não cria pedidos, rodou durante a espera.

## Limitações

- **Um navegador.** Só o Chromium, sem Firefox, Safari ou celular.
- **Uma sessão por vez.** Os testes rodam em série, com um usuário por contexto. Não medem uso simultâneo nem disputa pela mesma unidade pela tela (isso está nos testes de integração).
- **Dados de teste na produção.** Os testes gravam no banco de produção pelo site publicado. Ficam produtos `TESTE-E2E-` desativados, com suas movimentações e pedidos confirmados (lista abaixo), visíveis na lista de pedidos de `vendas@erp.com` e no histórico desses produtos.
- **Usuário compartilhado.** Se alguém estiver usando `vendas@erp.com` com um rascunho aberto, os testes de Vendas param logo no início, de propósito.
- **Rede.** Os tempos incluem a internet entre a máquina de teste e a Vercel. Não é uma medição de desempenho.

## O que ficou no banco

Contagem conferida depois da execução final:

- **16 produtos `TESTE-E2E-`, todos desativados.** Contando as execuções com falha: 12 de Vendas (V1 e V2 em 6 execuções de `vendas.spec.ts`, saldos entre 17 e 20), 3 de Estoque (saldo 4 cada) e 1 da sessão (saldo 4).
- **13 pedidos confirmados**, todos só com esses produtos: nº 40, 41, 44 a 54. Nenhum rascunho aberto.
- **35 movimentações** desses produtos: 16 entradas, 3 saídas manuais e 16 saídas por venda.
- **80 registros de log de auditoria** desses produtos e pedidos.
- **Sem alteração:** P001 a P008 com os mesmos saldos, os 5 usuários, os 3 clientes e o pedido nº 1.
- **Apagados no banco:** só os 2 rascunhos deixados pelas falhas do CT14 (nº 42 e 43), cada um com 1 item de produto `TESTE-E2E-`.
