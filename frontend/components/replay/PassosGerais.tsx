import { formatarDuracao } from "./fluxo";
import { rotuloMacroetapa, type Passo, type ResumoMacroetapa } from "./tipos";

const status: Record<ResumoMacroetapa["status"], string> = {
  CONCLUIDA: "✓ Concluída", FALHOU: "⚠ Falhou", EM_ANDAMENTO: "… Em andamento", NAO_EXECUTADA: "○ Não executada",
};

export function PassosGerais({
  resumo, passos, aoEscolher,
}: { resumo: ResumoMacroetapa[]; passos: Passo[]; aoEscolher: (i: number) => void }) {
  return (
    <ol aria-label="Passos gerais por macroetapa" className="flex flex-col gap-2">
      {resumo.filter((m) => m.macroetapa !== "REVISAO" || m.passos > 0).map((m) => (
        <li key={m.macroetapa}>
          <details className="rounded-control border border-black/20 bg-paper px-3 py-2">
            <summary className="cursor-pointer text-sm focus-visible:outline-2 focus-visible:outline-primary">
              <span className="font-medium">{rotuloMacroetapa[m.macroetapa]}</span>
              {" · "}{status[m.status]} · {m.passos} passos · {formatarDuracao(m.tempoMs)}
              {" · "}{m.falhas} falhas · {m.novasTentativas} novas tentativas
            </summary>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {passos.map((p, i) => p.macroetapa === m.macroetapa && !p.naoRegistrado && (
                <li key={`${p.sequencia}-${i}`}>
                  <button type="button" onClick={() => aoEscolher(i)}
                    className="underline focus-visible:outline-2 focus-visible:outline-primary">
                    #{p.sequencia} {p.no}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ol>
  );
}
