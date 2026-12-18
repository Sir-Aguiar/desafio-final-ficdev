import { ALT_NO, LARG_NO, posicionarNos } from "./fluxo";
import type { Catalogo } from "./tipos";

export type EstadoNo = "ativo" | "percorrido" | "nao";
export type InfoNo = { estado: EstadoNo; extra?: string };
export type InfoLigacao = { estado: EstadoNo; espessura?: number; extra?: string };

const marca: Record<EstadoNo, string> = { ativo: "▶", percorrido: "✓", nao: "○" };
const nomeEstado: Record<EstadoNo, string> = {
  ativo: "em execução", percorrido: "percorrido", nao: "não percorrido",
};

/**
 * Esqueleto completo do fluxo em SVG. Estado não depende só de cor:
 * marca (▶ ✓ ○), contorno (cheio/tracejado) e texto para leitor de tela.
 * A animação de energia só roda com `prefers-reduced-motion: no-preference`.
 */
export function Diagrama({
  catalogo, canal, no, ligacao, titulo,
}: {
  catalogo: Catalogo;
  canal: string;
  no: (id: string) => InfoNo;
  ligacao: (chave: string) => InfoLigacao;
  titulo: string;
}) {
  const { posicoes, largura, altura } = posicionarNos(catalogo, canal);
  return (
    <div className="overflow-x-auto rounded-control border border-black/20 bg-paper">
      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          .energia { animation: energia 0.8s linear infinite; }
        }
        @keyframes energia { to { stroke-dashoffset: -24; } }
      `}</style>
      <svg role="img" aria-label={titulo} viewBox={`0 0 ${largura} ${altura}`}
        width={largura} height={altura} className="max-w-none">
        <title>{titulo}</title>
        {catalogo.ligacoes.map((l) => {
          const a = posicoes.get(l.de);
          const b = posicoes.get(l.para);
          if (!a || !b) return null;
          const chave = `${l.de}>${l.para}`;
          const info = ligacao(chave);
          const mesmaColuna = a.x === b.x;
          const x1 = mesmaColuna ? a.x + LARG_NO / 2 : a.x + LARG_NO;
          const y1 = mesmaColuna ? a.y + ALT_NO : a.y + ALT_NO / 2;
          const x2 = mesmaColuna ? b.x + LARG_NO / 2 : b.x;
          const y2 = mesmaColuna ? b.y : b.y + ALT_NO / 2;
          const d = mesmaColuna
            ? `M${x1},${y1} L${x2},${y2}`
            : `M${x1},${y1} C${x1 + 30},${y1} ${x2 - 30},${y2} ${x2},${y2}`;
          const aceso = info.estado === "ativo";
          const usado = info.estado !== "nao";
          return (
            <g key={chave}>
              <path d={d} fill="none"
                stroke={usado ? "#0048b6" : "#9a9a9a"}
                strokeWidth={info.espessura ?? (usado ? 2 : 1)}
                strokeDasharray={usado ? undefined : "4 4"} />
              {aceso && (
                <path d={d} fill="none" stroke="#ffb300" strokeWidth={4}
                  strokeDasharray="8 16" strokeLinecap="round" className="energia" />
              )}
              {info.extra && (
                <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 4} fontSize={11} fontWeight={700}
                  textAnchor="middle" fill="#1a1a1a" stroke="#fff" strokeWidth={3} paintOrder="stroke">
                  {info.extra}
                </text>
              )}
            </g>
          );
        })}
        {catalogo.nos.map((n) => {
          const p = posicoes.get(n.no);
          if (!p) return null;
          const info: InfoNo = n.instrumentado ? no(n.no) : { estado: "nao", extra: "sem registro" };
          const ativo = info.estado === "ativo";
          const perc = info.estado === "percorrido";
          return (
            <g key={n.no} transform={`translate(${p.x},${p.y})`}>
              <title>{`${n.rotulo}: ${nomeEstado[info.estado]}${info.extra ? `, ${info.extra}` : ""}`}</title>
              <rect width={LARG_NO} height={ALT_NO} rx={6}
                fill={ativo ? "#0048b6" : perc ? "#e3ecfa" : "#ffffff"}
                stroke={ativo || perc ? "#00327f" : "#646464"}
                strokeWidth={ativo ? 3 : 1.5}
                strokeDasharray={info.estado === "nao" ? "5 3" : undefined} />
              <text x={8} y={19} fontSize={12} fontWeight={700}
                fill={ativo ? "#ffffff" : info.estado === "nao" ? "#4d4d4d" : "#1a1a1a"}>
                {marca[info.estado]} {n.rotulo.length > 17 ? `${n.rotulo.slice(0, 16)}…` : n.rotulo}
              </text>
              <text x={8} y={36} fontSize={10}
                fill={ativo ? "#ffffff" : "#4d4d4d"}>
                {n.origem}{info.extra ? ` · ${info.extra}` : ""}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
