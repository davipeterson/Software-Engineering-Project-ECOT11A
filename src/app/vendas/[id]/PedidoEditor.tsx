"use client";

import { useActionState, type ReactNode } from "react";
import {
  confirmarAction,
  definirClienteAction,
  removerItemAction,
  type EstadoAcao,
  type EstadoConfirmacao,
} from "../actions";
import { FormItem, type ProdutoOpcao } from "../FormItem";
import {
  estiloBotao,
  estiloBotaoSecundario,
  estiloCampo,
  estiloCelula,
  estiloErro,
  estiloRotulo,
  estiloSucesso,
  estiloTabela,
  estiloTextoSecundario,
} from "@/app/_componentes/estilos";
import type { PedidoDetalhe } from "@/server/services/PedidoService";

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

type Props = {
  pedido: PedidoDetalhe;
  produtos: ProdutoOpcao[];
  clientes: { id: number; nome: string }[];
  // Busca de produtos montada pela página no servidor.
  buscaProdutos?: ReactNode;
};

function assinaturaDosItens(pedido: PedidoDetalhe) {
  return pedido.itens.map((i) => `${i.id}:${i.quantidade}`).join(",");
}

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

export function PedidoEditor({ pedido, produtos, clientes, buscaProdutos }: Props) {
  const [confirmacao, confirmar, confirmando] = useActionState<EstadoConfirmacao, FormData>(confirmarAction, {});
  const assinatura = assinaturaDosItens(pedido);
  const errosItens = confirmacao.assinatura === assinatura ? (confirmacao.errosItens ?? {}) : {};
  const erroConfirmacao = confirmacao.assinatura === assinatura ? confirmacao.erro : undefined;

  return (
    <div className="mt-6 flex flex-col gap-8">
      {confirmacao.sucesso && (
        <p role="status" className={estiloSucesso}>
          {confirmacao.sucesso}
        </p>
      )}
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
          {buscaProdutos}
          <FormItem pedidoId={pedido.id} produtos={produtos} />
        </section>
      )}

      {pedido.editavel && pedido.itens.length > 0 && (
        <form action={confirmar} className="flex flex-col gap-2 border-t border-zinc-300 pt-6 dark:border-zinc-700">
          <input type="hidden" name="pedidoId" value={pedido.id} />
          <input type="hidden" name="assinatura" value={assinatura} />
          {erroConfirmacao && (
            <p role="alert" className={estiloErro}>
              {erroConfirmacao}
            </p>
          )}
          <button type="submit" disabled={confirmando} className={`${estiloBotao} self-start`}>
            {confirmando ? "Confirmando..." : "Confirmar pedido"}
          </button>
          <p className={estiloTextoSecundario}>Ao confirmar, o estoque de cada item é baixado automaticamente.</p>
        </form>
      )}
    </div>
  );
}
