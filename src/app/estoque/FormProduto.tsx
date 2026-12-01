"use client";

import { useActionState } from "react";
import { desativarProdutoAction, salvarProdutoAction } from "./actions";
import { ESTADO_INICIAL, type EstadoForm } from "@/app/_componentes/EstadoForm";
import { Mensagens } from "@/app/_componentes/Mensagens";
import { estiloBotao, estiloBotaoSecundario, estiloCampo, estiloRotulo } from "@/app/_componentes/estilos";

export type ValoresProduto = {
  id: number;
  codigo: string;
  nome: string;
  categoria: string;
  quantidadeMinima: number;
  preco: number;
};

export function FormProduto({ produto }: { produto?: ValoresProduto }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(salvarProdutoAction, ESTADO_INICIAL);

  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2">
      {produto && <input type="hidden" name="id" value={produto.id} />}
      <label className={estiloRotulo}>
        Código
        <input name="codigo" required maxLength={30} defaultValue={produto?.codigo} className={estiloCampo} />
      </label>
      <label className={estiloRotulo}>
        Nome
        <input name="nome" required minLength={2} maxLength={120} defaultValue={produto?.nome} className={estiloCampo} />
      </label>
      <label className={estiloRotulo}>
        Categoria
        <input
          name="categoria"
          required
          minLength={2}
          maxLength={60}
          defaultValue={produto?.categoria}
          className={estiloCampo}
        />
      </label>
      <label className={estiloRotulo}>
        Estoque mínimo
        <input
          name="quantidadeMinima"
          type="number"
          min={0}
          step={1}
          required
          defaultValue={produto?.quantidadeMinima ?? 0}
          className={estiloCampo}
        />
      </label>
      <label className={estiloRotulo}>
        Preço (R$)
        <input
          name="preco"
          inputMode="decimal"
          required
          pattern="[0-9]+([.,][0-9]{1,2})?"
          title="Use números com até duas casas decimais, por exemplo 12,50"
          defaultValue={produto ? produto.preco.toFixed(2).replace(".", ",") : ""}
          className={estiloCampo}
        />
      </label>
      <div className="flex flex-col gap-2 sm:col-span-2">
        <Mensagens estado={estado} />
        <button type="submit" disabled={pendente} className={`${estiloBotao} self-start`}>
          {pendente ? "Salvando..." : produto ? "Salvar alterações" : "Cadastrar produto"}
        </button>
      </div>
    </form>
  );
}

export function FormDesativarProduto({ id }: { id: number }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(desativarProdutoAction, ESTADO_INICIAL);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="confirmar" required />
        Confirmo a exclusão. O produto sai da lista, mas o histórico é mantido.
      </label>
      <Mensagens estado={estado} />
      <button type="submit" disabled={pendente} className={`${estiloBotaoSecundario} self-start`}>
        {pendente ? "Excluindo..." : "Excluir produto"}
      </button>
    </form>
  );
}
