"use client";

import { useActionState } from "react";
import { atualizarNomeAction, trocarSenhaAction } from "./actions";
import { ESTADO_INICIAL, type EstadoForm } from "@/app/_componentes/EstadoForm";
import { Mensagens } from "@/app/_componentes/Mensagens";
import { estiloBotao, estiloCampo, estiloRotulo } from "@/app/_componentes/estilos";

export function FormNome({ nome }: { nome: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(atualizarNomeAction, ESTADO_INICIAL);
  return (
    <form action={acao} className="flex max-w-md flex-col gap-4">
      <label className={estiloRotulo}>
        Nome
        <input name="nome" required minLength={2} maxLength={120} defaultValue={nome} className={estiloCampo} />
      </label>
      <Mensagens estado={estado} />
      <button type="submit" disabled={pendente} className={`${estiloBotao} self-start`}>
        {pendente ? "Salvando..." : "Salvar nome"}
      </button>
    </form>
  );
}

export function FormSenha() {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(trocarSenhaAction, ESTADO_INICIAL);
  return (
    <form key={estado.versao} action={acao} className="flex max-w-md flex-col gap-4">
      <label className={estiloRotulo}>
        Senha atual
        <input name="senhaAtual" type="password" required autoComplete="current-password" className={estiloCampo} />
      </label>
      <label className={estiloRotulo}>
        Nova senha (mínimo de 8 caracteres)
        <input
          name="novaSenha"
          type="password"
          required
          minLength={8}
          maxLength={72}
          autoComplete="new-password"
          className={estiloCampo}
        />
      </label>
      <label className={estiloRotulo}>
        Confirme a nova senha
        <input
          name="confirmacao"
          type="password"
          required
          minLength={8}
          maxLength={72}
          autoComplete="new-password"
          className={estiloCampo}
        />
      </label>
      <Mensagens estado={estado} />
      <button type="submit" disabled={pendente} className={`${estiloBotao} self-start`}>
        {pendente ? "Alterando..." : "Trocar senha"}
      </button>
    </form>
  );
}
