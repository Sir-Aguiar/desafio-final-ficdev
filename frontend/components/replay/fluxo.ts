import {
  MACROETAPAS, type Catalogo, type Ligacao, type Macroetapa, type Passo, type ResumoMacroetapa,
} from "./tipos.ts";

export const LARG_NO = 140;
export const ALT_NO = 46;
const ESP_X = 190;
const ESP_Y = 70;
const MARGEM = 20;

export type PosicaoNo = { no: string; x: number; y: number };

/** Colunas por macroetapa, linhas na ordem do catálogo. Deterministico. */
export function posicionarNos(catalogo: Catalogo, canal?: string): {
  posicoes: Map<string, PosicaoNo>; largura: number; altura: number;
} {
  const posicoes = new Map<string, PosicaoNo>();
  const linhas = new Map<Macroetapa, number>();
  let maxLinha = 0;
  for (const n of catalogo.nos) {
    if (canal && !n.canais.includes(canal as "WEB")) continue;
    const col = MACROETAPAS.indexOf(n.macroetapa);
    const lin = linhas.get(n.macroetapa) ?? 0;
    linhas.set(n.macroetapa, lin + 1);
    maxLinha = Math.max(maxLinha, lin);
    posicoes.set(n.no, { no: n.no, x: MARGEM + col * ESP_X, y: MARGEM + lin * ESP_Y });
  }
  return {
    posicoes,
    largura: MARGEM * 2 + (MACROETAPAS.length - 1) * ESP_X + LARG_NO,
    altura: MARGEM * 2 + maxLinha * ESP_Y + ALT_NO,
  };
}

export const chaveLigacao = (l: Ligacao) => `${l.de}>${l.para}`;

/** Passos reais (sem lacunas), na ordem de sequência. */
export function passosRegistrados(passos: Passo[]): Passo[] {
  return passos.filter((p) => !p.naoRegistrado);
}

export type EstadoDiagrama = {
  ativos: Set<string>;
  percorridos: Set<string>;
  ligacoesAtivas: Set<string>;
  ligacoesPercorridas: Set<string>;
};

/** Estado visual no passo `indice` (índice sobre a lista completa de passos). */
export function estadoNoPasso(passos: Passo[], indice: number): EstadoDiagrama {
  const e: EstadoDiagrama = {
    ativos: new Set(), percorridos: new Set(),
    ligacoesAtivas: new Set(), ligacoesPercorridas: new Set(),
  };
  let anterior: string | null = null;
  for (let i = 0; i <= indice && i < passos.length; i++) {
    const p = passos[i];
    if (p.naoRegistrado) { anterior = null; continue; }
    e.percorridos.add(p.no);
    if (anterior && anterior !== p.no) {
      const k = `${anterior}>${p.no}`;
      e.ligacoesPercorridas.add(k);
      if (i === indice) e.ligacoesAtivas.add(k);
    }
    if (i === indice) e.ativos.add(p.no);
    anterior = p.no;
  }
  return e;
}

/** Caminho completo: ordem numerada e nº de vezes por nó e ligação. */
export function caminhoCompleto(passos: Passo[]): {
  nos: Map<string, { vezes: number; ordem: number[] }>;
  ligacoes: Map<string, number>;
} {
  const nos = new Map<string, { vezes: number; ordem: number[] }>();
  const ligacoes = new Map<string, number>();
  let anterior: string | null = null;
  let n = 0;
  for (const p of passos) {
    if (p.naoRegistrado) { anterior = null; continue; }
    n++;
    const x = nos.get(p.no) ?? { vezes: 0, ordem: [] };
    x.vezes++;
    x.ordem.push(n);
    nos.set(p.no, x);
    if (anterior && anterior !== p.no) {
      const k = `${anterior}>${p.no}`;
      ligacoes.set(k, (ligacoes.get(k) ?? 0) + 1);
    }
    anterior = p.no;
  }
  return { nos, ligacoes };
}

/** Recalcula o resumo por macroetapa a partir dos passos (confere com a linha do tempo). */
export function resumirMacroetapas(passos: Passo[]): ResumoMacroetapa[] {
  return MACROETAPAS.map((m) => {
    const ps = passosRegistrados(passos).filter((p) => p.macroetapa === m);
    const falhas = ps.filter((p) => p.resultado === "FALHA").length;
    const ultimo = ps[ps.length - 1];
    return {
      macroetapa: m,
      status: ps.length === 0 ? "NAO_EXECUTADA"
        : ultimo.resultado === "EM_ANDAMENTO" ? "EM_ANDAMENTO"
        : ultimo.resultado === "FALHA" || ultimo.resultado === "BLOQUEADO" ? "FALHOU"
        : "CONCLUIDA",
      passos: ps.length,
      tempoMs: ps.reduce((s, p) => s + (p.duracaoMs ?? 0), 0),
      falhas,
      novasTentativas: ps.filter((p) => p.resultado === "NOVA_TENTATIVA").length,
    };
  });
}

// ---- Player (reducer puro) ----

export const VELOCIDADES = [0.5, 1, 2, 4] as const;
export const INTERVALO_BASE_MS = 1500;

export type EstadoPlayer = {
  indice: number; tocando: boolean; velocidade: number; loop: boolean; total: number;
};
export type AcaoPlayer =
  | { tipo: "tocar" } | { tipo: "pausar" } | { tipo: "alternar" }
  | { tipo: "proximo" } | { tipo: "anterior" } | { tipo: "reiniciar" }
  | { tipo: "tick" } | { tipo: "ir"; indice: number }
  | { tipo: "velocidade"; valor: number } | { tipo: "loop"; ligado: boolean }
  | { tipo: "total"; total: number };

export function playerInicial(total: number): EstadoPlayer {
  // Sempre inicia pausado (cobre "reduzir movimento").
  return { indice: 0, tocando: false, velocidade: 1, loop: false, total };
}

const limitar = (i: number, total: number) => Math.max(0, Math.min(i, Math.max(total - 1, 0)));

export function reduzirPlayer(s: EstadoPlayer, a: AcaoPlayer): EstadoPlayer {
  const ultimo = Math.max(s.total - 1, 0);
  switch (a.tipo) {
    case "tocar":
      // No fim sem loop, tocar recomeça.
      return s.total === 0 ? s : { ...s, tocando: true, indice: s.indice >= ultimo && !s.loop ? 0 : s.indice };
    case "pausar": return { ...s, tocando: false };
    case "alternar": return reduzirPlayer(s, { tipo: s.tocando ? "pausar" : "tocar" });
    case "proximo": return { ...s, indice: limitar(s.indice + 1, s.total) };
    case "anterior": return { ...s, indice: limitar(s.indice - 1, s.total) };
    case "reiniciar": return { ...s, indice: 0 };
    case "ir": return { ...s, indice: limitar(a.indice, s.total) };
    case "velocidade": return { ...s, velocidade: a.valor };
    case "loop": return { ...s, loop: a.ligado };
    case "total": return { ...s, total: a.total, indice: limitar(s.indice, a.total) };
    case "tick":
      if (!s.tocando) return s;
      if (s.indice < ultimo) return { ...s, indice: s.indice + 1 };
      return s.loop ? { ...s, indice: 0 } : { ...s, tocando: false };
  }
}

export const intervaloMs = (velocidade: number) => Math.round(INTERVALO_BASE_MS / velocidade);

// ---- Formatação ----

export function formatarHora(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Cuiaba", day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).format(new Date(iso));
}

export function formatarDuracao(ms: number | null): string {
  if (ms === null) return "n/d";
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1).replace(".", ",")} s`;
}

export function formatarCusto(v: number | null): string {
  return v === null ? "n/d" : `US$ ${v.toFixed(4).replace(".", ",")}`;
}

export const MIN_ATENDIMENTOS_MAPA = 5;
export const pocosDados = (atendimentos: number) => atendimentos < MIN_ATENDIMENTOS_MAPA;

/** Espessura da aresta proporcional às passagens (1 a 8 px). */
export function espessura(passagens: number, maximo: number): number {
  if (maximo <= 0 || passagens <= 0) return 1;
  return 1 + Math.round((passagens / maximo) * 7);
}
