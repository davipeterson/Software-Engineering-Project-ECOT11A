"use client";

import { useActionState, useState } from "react";
import { movimentar, type EstadoMovimentacao } from "./actions";
import { estiloBotao, estiloCampo, estiloErro, estiloRotulo, estiloSucesso } from "@/app/_componentes/estilos";

type Opcao = { id: number; codigo: string; nome: string; quantidadeAtual: number };

export function FormMovimentacao({ produtos }: { produtos: Opcao[] }) {
  const [estado, acao, pendente] = useActionState<EstadoMovimentacao, FormData>(movimentar, { versao: 0 });
  const [tipo, setTipo] = useState("ENTRADA");

  return (
    <form key={estado.versao} action={acao} className="grid gap-4 sm:grid-cols-2">
      <label className={estiloRotulo}>
        Produto
        <select name="produtoId" required className={estiloCampo} defaultValue="">
          <option value="" disabled>
            Selecione
          </option>
          {produtos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.codigo} {p.nome} (saldo {p.quantidadeAtual})
            </option>
          ))}
        </select>
      </label>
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
