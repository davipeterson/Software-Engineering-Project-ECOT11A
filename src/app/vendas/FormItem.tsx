"use client";

import { useActionState } from "react";
import { adicionarItemAction, type EstadoAcao } from "./actions";
import { estiloBotao, estiloCampo, estiloErro, estiloRotulo } from "@/app/_componentes/estilos";

export type ProdutoOpcao = { id: number; codigo: string; nome: string; quantidadeAtual: number; preco: number };

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function FormItem({ pedidoId, produtos }: { pedidoId?: number; produtos: ProdutoOpcao[] }) {
  const [estado, acao, pendente] = useActionState<EstadoAcao, FormData>(adicionarItemAction, { versao: 0 });

  return (
    <form key={estado.versao} action={acao} className="grid gap-4 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
      {pedidoId && <input type="hidden" name="pedidoId" value={pedidoId} />}
      <label className={estiloRotulo}>
        Produto
        <select name="produtoId" required defaultValue="" className={estiloCampo}>
          <option value="" disabled>
            Selecione
          </option>
          {produtos.map((p) => {
            const disponivel = p.quantidadeAtual > 0;
            return (
              <option key={p.id} value={p.id} disabled={!disponivel}>
                {p.codigo} {p.nome}, {moeda.format(p.preco)}
                {disponivel ? ` (saldo ${p.quantidadeAtual})` : " (indisponível)"}
              </option>
            );
          })}
        </select>
      </label>
      <label className={estiloRotulo}>
        Quantidade
        <input name="quantidade" type="number" min={1} step={1} required className={estiloCampo} />
      </label>
      <button type="submit" disabled={pendente} className={estiloBotao}>
        {pendente ? "Adicionando..." : "Adicionar item"}
      </button>
      {estado.erro && (
        <p role="alert" className={`${estiloErro} sm:col-span-3`}>
          {estado.erro}
        </p>
      )}
    </form>
  );
}
