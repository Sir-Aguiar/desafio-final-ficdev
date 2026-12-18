import { formatarCusto, formatarDuracao, formatarHora } from "./fluxo";
import { rotuloMacroetapa, type Passo } from "./tipos";

export function DetalheDoPasso({ passo }: { passo: Passo | undefined }) {
  if (!passo) return null;
  if (passo.naoRegistrado) {
    return <p className="text-sm">Passo {passo.sequencia} não registrado.</p>;
  }
  const linhas: [string, string][] = [
    ["Nó", `${passo.no}${passo.noRemovido ? " (nó removido)" : ""}`],
    ["Macroetapa", rotuloMacroetapa[passo.macroetapa]],
    ["Horário", formatarHora(passo.ocorridoEm)],
    ["Decisão", passo.decisao ?? "n/d"],
    ["Ferramenta", passo.ferramenta ?? "n/d"],
    ["Motor", passo.motor],
    ["Resultado", passo.resultado],
    ["Duração", formatarDuracao(passo.duracaoMs)],
    ["Tentativa", passo.tentativa ? `${passo.tentativa.atual} de ${passo.tentativa.maximo}` : "n/d"],
    ["Código de erro", passo.codigoErro ?? "n/d"],
    ["Fontes", passo.fontes.length ? passo.fontes.map((f) => `${f.titulo} v${f.versao}`).join("; ") : "n/d"],
  ];
  if (passo.modelo || passo.tokensEntrada !== null) {
    linhas.push(
      ["Modelo", passo.modelo ?? "n/d"],
      ["Tokens (entrada/saída)", `${passo.tokensEntrada ?? 0} / ${passo.tokensSaida ?? 0}`],
      ["Custo", formatarCusto(passo.custo)],
    );
  }
  return (
    <dl aria-label="Detalhe do passo" className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {linhas.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="font-medium">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
