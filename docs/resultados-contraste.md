# Verificação de contraste (RNF001.4)

Data: 30/11/2026.
Critério: razão de contraste mínima de 4,5:1 entre texto e fundo (WCAG 2.x, texto normal), nos modos claro e escuro.

## Como foi calculado

Script: `scripts/verificar-contraste.mjs` (executar com `node scripts/verificar-contraste.mjs`; ele sai com erro se algum par ficar abaixo de 4,5:1).

1. Levantei todas as classes de cor de texto e de fundo usadas em `src/app` e montei os pares que aparecem juntos na tela. Quando o elemento não define fundo, vale o fundo da página.
2. As cores do Tailwind 4 são definidas em oklch. O script lê os valores do `theme.css` instalado, converte para sRGB e arredonda para 8 bits por canal, como o navegador exibe. Os valores obtidos batem com a paleta hexadecimal publicada do Tailwind (por exemplo, zinc-900 = #18181b e blue-800 = #193cb8).
3. As cores do fundo e do texto padrão da página vêm de `src/app/globals.css`.
4. Para cada par: luminância relativa de cada cor e razão (L1 + 0,05) / (L2 + 0,05).

## Resultado

**Todos os 24 pares atingem 4,5:1.** O menor valor é 7,64:1 (mensagem de erro no modo claro).

| Modo | Onde aparece | Texto | Fundo | Razão | Atinge 4,5:1 |
|---|---|---|---|---|---|
| claro | Texto padrão da página e tabelas | #171717 | #ffffff | 17,93:1 | sim |
| claro | Rótulos, campos e botão secundário | zinc-900 #18181b | white #ffffff | 17,72:1 | sim |
| claro | Nome do usuário no cabeçalho | zinc-800 #27272a | white #ffffff | 14,89:1 | sim |
| claro | Texto secundário e mensagens de carregamento | zinc-700 #3f3f46 | white #ffffff | 10,44:1 | sim |
| claro | Links | blue-800 #193cb8 | white #ffffff | 8,82:1 | sim |
| claro | Botão principal | white #ffffff | zinc-900 #18181b | 17,72:1 | sim |
| claro | Mensagem de erro | red-800 #9f0712 | red-50 #fef2f2 | 7,64:1 | sim |
| claro | Mensagem de sucesso | green-900 #0d542b | green-50 #f0fdf4 | 8,65:1 | sim |
| claro | **Alerta de estoque mínimo** (caixa e linha da tabela) | amber-950 #461901 | amber-100 #fef3c6 | 13,47:1 | sim |
| claro | Selo "Abaixo do mínimo" / "Sem saldo" | amber-50 #fffbeb | amber-950 #461901 | 14,47:1 | sim |
| claro | Caixa de acesso negado | red-900 #82181a | red-50 #fef2f2 | 9,16:1 | sim |
| claro | Tela de login: textos do cartão | zinc-900 #18181b | white #ffffff | 17,72:1 | sim |
| claro | Tela de login: texto secundário | zinc-700 #3f3f46 | white #ffffff | 10,44:1 | sim |
| escuro | Texto padrão da página e tabelas | #ededed | #0a0a0a | 16,91:1 | sim |
| escuro | Rótulos, nome do usuário e botão secundário | zinc-100 #f4f4f5 | #0a0a0a | 18,01:1 | sim |
| escuro | Texto secundário e mensagens de carregamento | zinc-300 #d4d4d8 | #0a0a0a | 13,40:1 | sim |
| escuro | Links | blue-300 #8ec5ff | #0a0a0a | 10,92:1 | sim |
| escuro | Campos de formulário | zinc-100 #f4f4f5 | zinc-900 #18181b | 16,12:1 | sim |
| escuro | Botão principal | zinc-900 #18181b | zinc-100 #f4f4f5 | 16,12:1 | sim |
| escuro | Mensagem de erro | red-100 #ffe2e2 | red-950 #460809 | 13,26:1 | sim |
| escuro | Mensagem de sucesso | green-100 #dcfce7 | green-950 #032e15 | 13,60:1 | sim |
| escuro | **Alerta de estoque mínimo** (caixa e linha da tabela) | amber-50 #fffbeb | amber-950 #461901 | 14,47:1 | sim |
| escuro | Selo "Abaixo do mínimo" / "Sem saldo" | amber-950 #461901 | amber-100 #fef3c6 | 13,47:1 | sim |
| escuro | Caixa de acesso negado (cores fixas nos dois modos) | red-900 #82181a | red-50 #fef2f2 | 9,16:1 | sim |

## Observações

- A tela de login e a caixa de acesso negado usam cores fixas, sem variante escura; os pares delas valem nos dois modos.
- Botões desabilitados (durante o envio do formulário) ficam com 60% de opacidade. A WCAG não exige contraste mínimo de componentes inativos, por isso eles não entram na tabela.
- O alerta de estoque mínimo não depende só da cor: tem título, lista de produtos e o selo "Abaixo do mínimo" ou "Sem saldo" escrito.
- RNF001.4 também pede no máximo 1 clique até o detalhe. Conferido na produção em 30/11/2026: a caixa de alerta de `/estoque` tem links diretos para `/estoque/3` (P003) e `/estoque/5` (P005), os dois produtos no mínimo ou abaixo.
- Cores de borda não entram no critério de 4,5:1, que vale para texto.
