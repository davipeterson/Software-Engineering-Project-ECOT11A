import { estiloBotaoSecundario, estiloCampo, estiloRotulo, estiloTextoSecundario } from "@/app/_componentes/estilos";

type Props = {
  // Rota da própria página: a busca vai na URL (?busca=) e a página consulta o banco.
  acao: string;
  busca: string;
  encontrados: number;
  haMais: boolean;
  limite: number;
};

export function BuscaProdutos({ acao, busca, encontrados, haMais, limite }: Props) {
  return (
    <div className="mb-4 flex flex-col gap-2">
      <form role="search" method="get" action={acao} className="flex flex-wrap items-end gap-3">
        <label className={estiloRotulo}>
          Buscar produto por código ou nome
          <input name="busca" type="search" defaultValue={busca} maxLength={60} className={estiloCampo} />
        </label>
        <button type="submit" className={estiloBotaoSecundario}>
          Buscar
        </button>
      </form>
      <p role="status" className={estiloTextoSecundario}>
        {encontrados === 0
          ? busca
            ? `Nenhum produto encontrado para "${busca}".`
            : "Nenhum produto cadastrado."
          : haMais
            ? `Mostrando os ${limite} primeiros produtos${busca ? ` para "${busca}"` : ""}. Refine a busca para ver outros.`
            : `${encontrados === 1 ? "1 produto" : `${encontrados} produtos`}${busca ? ` para "${busca}"` : ""} na lista abaixo.`}
      </p>
    </div>
  );
}
