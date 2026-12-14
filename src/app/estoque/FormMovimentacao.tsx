"use client";

import { useActionState, useState } from "react";
import { movimentar, type EstadoMovimentacao } from "./actions";
import { estiloBotao, estiloCampo, estiloErro, estiloRotulo, estiloSucesso } from "@/app/_componentes/estilos";

// Aberto no detalhe do produto: o produto já está escolhido, sem lista para carregar.
export function FormMovimentacao({ produtoId }: { produtoId: number }) {
  const [estado, acao, pendente] = useActionState<EstadoMovimentacao, FormData>(movimentar, { versao: 0 });
  const [tipo, setTipo] = useState("ENTRADA");

  return (
    <form key={estado.versao} action={acao} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="produtoId" value={produtoId} />
      <label className={estiloRotulo}>
        Tipo
        <select name="tipo" className={estiloCampo} value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="ENTRADA">Entrada</option>
          <option value="SAIDA_MANUAL">Saída manual</option>
        </select>
      </label>
      <label className={estiloRotulo}>
        Quantidade
        <input name="quantidade" type="number" min={1} step={1} required className={estiloCampo} />
      </label>
      <label className={estiloRotulo}>
        Justificativa {tipo === "SAIDA_MANUAL" ? "(obrigatória)" : "(opcional)"}
        <input name="justificativa" maxLength={500} required={tipo === "SAIDA_MANUAL"} className={estiloCampo} />
      </label>
      <div className="flex flex-col gap-2 sm:col-span-2">
        {estado.erro && (
          <p role="alert" className={estiloErro}>
            {estado.erro}
          </p>
        )}
        {estado.sucesso && (
          <p role="status" className={estiloSucesso}>
            {estado.sucesso}
          </p>
        )}
        <button type="submit" disabled={pendente} className={`${estiloBotao} self-start`}>
          {pendente ? "Registrando..." : "Registrar movimentação"}
        </button>
      </div>
    </form>
  );
}
