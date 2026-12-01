import { estiloErro, estiloSucesso } from "./estilos";
import type { EstadoForm } from "./EstadoForm";

export function Mensagens({ estado }: { estado: EstadoForm }) {
  return (
    <>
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
    </>
  );
}
