import { formatarDuracao } from "./fluxo";
import { rotuloMacroetapa, type ItemPasso, type ResumoMacroetapa } from "./tipos";

const status: Record<ResumoMacroetapa["status"], string> = {
  CONCLUIDA: "✓ Concluída", COM_FALHA: "⚠ Com falha", EM_ANDAMENTO: "… Em andamento", NAO_PERCORRIDA: "○ Não percorrida",
};

export function PassosGerais({
  resumo, passos, aoEscolher,
}: { resumo: ResumoMacroetapa[]; passos: ItemPasso[]; aoEscolher: (i: number) => void }) {
  return (
    <ol aria-label="Passos gerais por macroetapa" className="flex flex-col gap-2">
      {resumo.filter((m) => m.macroetapa !== "REVISAO_HUMANA" || m.status !== "NAO_PERCORRIDA").map((m) => (
        <li key={m.macroetapa}>
          <details className="rounded-control border border-black/20 bg-paper px-3 py-2">
            <summary className="cursor-pointer text-sm focus-visible:outline-2 focus-visible:outline-primary">
              <span className="font-medium">{rotuloMacroetapa[m.macroetapa]}</span>
              {" · "}{status[m.status]} · {m.passos} passos · {formatarDuracao(m.duracaoMs)}
              {" · "}{m.falhas} falhas · {m.novasTentativas} novas tentativas
            </summary>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {passos.map((p, i) => p.tipo === "PASSO" && p.macroetapa === m.macroetapa && (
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
