export const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export const NOME_MOVIMENTACAO: Record<string, string> = {
  ENTRADA: "Entrada",
  SAIDA_MANUAL: "Saída manual",
  SAIDA_VENDA: "Saída por venda",
};

export const NOME_STATUS_PEDIDO: Record<string, string> = {
  EM_ELABORACAO: "Em elaboração",
  RASCUNHO: "Rascunho",
  EM_VALIDACAO: "Em validação",
  CONFIRMADO: "Confirmado",
  CANCELADO: "Cancelado",
};
