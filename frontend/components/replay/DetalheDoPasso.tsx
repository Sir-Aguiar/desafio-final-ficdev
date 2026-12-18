import { formatarCusto, formatarDuracao, formatarHora } from "./fluxo";
import { rotuloMacroetapa, type ItemPasso } from "./tipos";

export function DetalheDoPasso({ passo }: { passo: ItemPasso | undefined }) {
  if (!passo) return null;
  if (passo.tipo !== "PASSO") {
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
    ["Fontes", passo.fontes.length ? passo.fontes.map((f) => `${f.titulo ?? "documento"} v${f.versao}`).join("; ") : "n/d"],
    ["Origem", passo.origem],
    ["Referências", passo.referencias.length ? passo.referencias.map((r) => `${r.tipo}${r.estado ? ` (${r.estado})` : ""}`).join("; ") : "n/d"],
  ];
  if (passo.tokens) {
    linhas.push(
      ["Modelo", passo.tokens.modelo],
      ["Tokens (entrada/saída)", `${passo.tokens.entrada} / ${passo.tokens.saida}`],
      ["Custo", formatarCusto(passo.tokens.custoUsd)],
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
