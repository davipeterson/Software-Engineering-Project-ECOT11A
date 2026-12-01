"use client";

import { useActionState } from "react";
import { definirClienteAction, removerItemAction, type EstadoAcao } from "../actions";
import { FormItem, type ProdutoOpcao } from "../FormItem";
import {
  estiloBotaoSecundario,
  estiloCampo,
  estiloCelula,
  estiloErro,
  estiloRotulo,
  estiloTabela,
  estiloTextoSecundario,
} from "@/app/_componentes/estilos";
import type { PedidoDetalhe } from "@/server/services/PedidoService";

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

type Props = {
  pedido: PedidoDetalhe;
  produtos: ProdutoOpcao[];
  clientes: { id: number; nome: string }[];
  errosItens?: Record<number, string>;
};

function FormCliente({ pedido, clientes }: Pick<Props, "pedido" | "clientes">) {
  const [estado, acao, pendente] = useActionState<EstadoAcao, FormData>(definirClienteAction, { versao: 0 });
  return (
    <form action={acao} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="pedidoId" value={pedido.id} />
      <label className={estiloRotulo}>
        Cliente
        <select name="clienteId" defaultValue={pedido.clienteId ?? ""} className={estiloCampo}>
          <option value="">Não informado</option>
          {clientes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={pendente} className={`${estiloBotaoSecundario} py-2`}>
        {pendente ? "Salvando..." : "Salvar cliente"}
      </button>
      {estado.erro && (
        <p role="alert" className={`w-full ${estiloErro}`}>
          {estado.erro}
        </p>
      )}
    </form>
  );
}

function BotaoRemover({ pedidoId, itemId, nome }: { pedidoId: number; itemId: number; nome: string }) {
  const [estado, acao, pendente] = useActionState<EstadoAcao, FormData>(removerItemAction, { versao: 0 });
  return (
    <form action={acao}>
      <input type="hidden" name="pedidoId" value={pedidoId} />
      <input type="hidden" name="itemId" value={itemId} />
      <button type="submit" disabled={pendente} className={estiloBotaoSecundario} aria-label={`Remover ${nome}`}>
        {pendente ? "Removendo..." : "Remover"}
      </button>
      {estado.erro && (
        <p role="alert" className={`mt-1 ${estiloErro}`}>
          {estado.erro}
        </p>
      )}
    </form>
  );
}

export function PedidoEditor({ pedido, produtos, clientes, errosItens = {} }: Props) {
  return (
    <div className="mt-6 flex flex-col gap-8">
      {pedido.editavel ? (
        <FormCliente pedido={pedido} clientes={clientes} />
      ) : (
        <p>
          <span className={estiloTextoSecundario}>Cliente: </span>
          {pedido.cliente ?? "Não informado"}
        </p>
      )}

      <section aria-labelledby="titulo-itens">
        <h2 id="titulo-itens" className="mb-3 text-lg font-semibold">
          Itens
        </h2>
        {pedido.itens.length === 0 ? (
          <p className={estiloTextoSecundario}>Nenhum item no pedido.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={estiloTabela}>
              <thead>
                <tr>
                  <th className={estiloCelula}>Produto</th>
                  <th className={`${estiloCelula} text-right`}>Quantidade</th>
                  <th className={`${estiloCelula} text-right`}>Preço unitário</th>
                  <th className={`${estiloCelula} text-right`}>Subtotal</th>
                  {pedido.editavel && <th className={estiloCelula}>Ações</th>}
                </tr>
              </thead>
              <tbody>
                {pedido.itens.map((item) => {
                  const erro = errosItens[item.id];
                  return (
                    <tr key={item.id} aria-invalid={erro ? true : undefined}>
                      <td className={estiloCelula}>
                        {item.codigo} {item.nome}
                        {pedido.editavel && (
                          <span className={`block ${estiloTextoSecundario}`}>Saldo atual: {item.saldoAtual}</span>
                        )}
                        {erro && (
                          <span role="alert" className={`mt-1 block ${estiloErro}`}>
                            {erro}
                          </span>
                        )}
                      </td>
                      <td className={`${estiloCelula} text-right`}>{item.quantidade}</td>
                      <td className={`${estiloCelula} text-right`}>{moeda.format(item.precoUnitario)}</td>
                      <td className={`${estiloCelula} text-right`}>
                        {moeda.format(item.precoUnitario * item.quantidade)}
                      </td>
                      {pedido.editavel && (
                        <td className={estiloCelula}>
                          <BotaoRemover pedidoId={pedido.id} itemId={item.id} nome={item.nome} />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-4 text-lg font-semibold">Total: {moeda.format(pedido.valorTotal)}</p>
      </section>

      {pedido.editavel && (
        <section aria-labelledby="titulo-adicionar">
          <h2 id="titulo-adicionar" className="mb-3 text-lg font-semibold">
            Adicionar item
          </h2>
          <FormItem pedidoId={pedido.id} produtos={produtos} />
        </section>
      )}
    </div>
  );
}
