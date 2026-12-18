import { formatarDuracao, formatarHora } from "./fluxo";
import { rotuloMacroetapa, type ItemPasso } from "./tipos";

const marcaResultado: Record<string, string> = {
  FALHOU: "Falha", NOVA_TENTATIVA: "Nova tentativa", CONTINGENCIA: "Contingência",
  BLOQUEADA: "Bloqueio", ENCAMINHADA: "Encaminhada", CONCLUIDA: "Concluída",
};

/** Lista de passos clicável; é também a alternativa textual do diagrama. */
export function LinhaDoTempo({
  passos, indice, aoEscolher,
}: { passos: ItemPasso[]; indice: number; aoEscolher: (i: number) => void }) {
  return (
    <ol aria-label="Linha do tempo dos passos" className="flex flex-col gap-1">
      {passos.map((p, i) => {
        const atual = i === indice;
        const problema = p.tipo === "PASSO" && ["FALHOU", "BLOQUEADA", "CONTINGENCIA", "NOVA_TENTATIVA"].includes(p.resultado);
        return (
          <li key={`${p.sequencia}-${i}`}>
            <button type="button" aria-current={atual ? "step" : undefined}
              onClick={() => aoEscolher(i)}
              className={`w-full rounded-control border px-3 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                atual ? "border-primary bg-[#e3ecfa] font-medium" : "border-black/20 bg-paper hover:bg-black/5"}`}>
              {p.tipo !== "PASSO" ? (
                <span>#{p.sequencia} Passo não registrado</span>
              ) : (
                <>
                  <span className="font-medium">#{p.sequencia} {p.no}</span>
                  {p.noRemovido && <span> (nó removido)</span>}
                  <span className="text-muted"> · {rotuloMacroetapa[p.macroetapa]} · {formatarHora(p.ocorridoEm)}</span>
                  <span> · {p.motor}{p.decisao ? ` · decisão ${p.decisao}` : ""}</span>
                  <span className={problema ? "font-bold" : ""}>
                    {" "}· {problema ? "⚠ " : ""}{marcaResultado[p.resultado] ?? p.resultado}
                    {p.tentativa ? ` (tentativa ${p.tentativa.atual} de ${p.tentativa.maximo})` : ""}
                  </span>
                  {p.tokens && (
                    <span className="text-muted"> · {p.tokens.entrada}+{p.tokens.saida} tokens</span>
                  )}
                  <span className="text-muted"> · {formatarDuracao(p.duracaoMs)}</span>
                </>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
