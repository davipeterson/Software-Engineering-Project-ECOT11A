"use client";

import { useActionState } from "react";
import { excluirClienteAction, salvarClienteAction } from "./actions";
import { ESTADO_INICIAL, type EstadoForm } from "@/app/_componentes/EstadoForm";
import { Mensagens } from "@/app/_componentes/Mensagens";
import { estiloBotao, estiloBotaoSecundario, estiloCampo, estiloRotulo } from "@/app/_componentes/estilos";

export function FormCliente({ cliente }: { cliente?: { id: number; nome: string; email: string | null } }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(salvarClienteAction, ESTADO_INICIAL);

  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2">
      {cliente && <input type="hidden" name="id" value={cliente.id} />}
      <label className={estiloRotulo}>
        Nome
        <input name="nome" required minLength={2} maxLength={120} defaultValue={cliente?.nome} className={estiloCampo} />
      </label>
      <label className={estiloRotulo}>
        E-mail (opcional)
        <input name="email" type="email" maxLength={160} defaultValue={cliente?.email ?? ""} className={estiloCampo} />
      </label>
      {!cliente && (
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="consentimento" required className="mt-1" />
          O cliente autorizou o uso dos seus dados pessoais para o registro de pedidos (LGPD).
        </label>
      )}
      <div className="flex flex-col gap-2 sm:col-span-2">
        <Mensagens estado={estado} />
        <button type="submit" disabled={pendente} className={`${estiloBotao} self-start`}>
          {pendente ? "Salvando..." : cliente ? "Salvar alterações" : "Cadastrar cliente"}
        </button>
      </div>
    </form>
  );
}

export function FormExcluirCliente({ id }: { id: number }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(excluirClienteAction, ESTADO_INICIAL);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="confirmar" required />
        Confirmo a exclusão do cliente.
      </label>
      <Mensagens estado={estado} />
      <button type="submit" disabled={pendente} className={`${estiloBotaoSecundario} self-start`}>
        {pendente ? "Excluindo..." : "Excluir cliente"}
      </button>
    </form>
  );
}
