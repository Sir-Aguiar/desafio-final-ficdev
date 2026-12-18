// DADOS SIMULADOS: só com NEXT_PUBLIC_REPLAY_SIMULADO=1. Usa o catálogo real (cópia) e passos fictícios.
// Nenhum texto de conversa: só códigos e números.
import catalogoJson from "./catalogo-exemplo.json";
import { MACROETAPAS } from "./tipos";
import type { Catalogo, DetalheComTrilha, DetalheResposta, ItemLista, ItemPasso, Mapa, PassoSaida } from "./tipos";

export const catalogoSimulado = catalogoJson as Catalogo;

function passo(seq: number, no: string, extra: Partial<PassoSaida> = {}): PassoSaida {
  const n = catalogoSimulado.nos.find((x) => x.no === no);
  return {
    tipo: "PASSO", sequencia: seq, ocorridoEm: new Date(Date.UTC(2026, 11, 10, 14, 0, seq * 3)).toISOString(),
    no, noRemovido: !n, macroetapa: n?.macroetapa ?? "ROTEAMENTO", origem: n?.origem ?? "BACKEND",
    passoAntes: null, passoDepois: null, decisao: null, ferramenta: null, motor: "REGRA",
    resultado: "CONCLUIDA", duracaoMs: 20 + seq * 5, tentativa: null, codigoErro: null,
    fontes: [], referencias: [], versaoFluxo: "1", tokens: null, ...extra,
  };
}

const passosExemplo: ItemPasso[] = [
  passo(1, "CS.MENSAGEM"), passo(2, "CS.PASSO.CIENCIA", { decisao: "CIENCIA_ACEITA" }),
  passo(3, "CS.ORQUESTRAR"), passo(4, "WF06.REGRAS"),
  passo(5, "WF06.FERRAMENTA", { motor: "OPENAI", tokens: { modelo: "gpt-4.1-mini", entrada: 210, saida: 24, custoUsd: 0.000122 } }),
  passo(6, "CS.DUVIDA", { resultado: "FALHOU", codigoErro: "FALHA_CONSULTA", tentativa: { atual: 1, maximo: 2 } }),
  { tipo: "NAO_REGISTRADO", sequencia: 7 },
  passo(8, "CS.DUVIDA", { resultado: "NOVA_TENTATIVA", tentativa: { atual: 2, maximo: 2 }, fontes: [{ documentoId: "x", titulo: "Documento 12", versao: "3" }] }),
  passo(9, "CS.RESPOSTA"),
];

export const listaSimulada: ItemLista[] = [
  { estado: "COM_TRILHA", atendimentoRef: "a1b2c3d4-0000-4000-8000-000000000001", refCurta: "a1b2c3d4", canal: "WHATSAPP", fluxo: "DUVIDA", desfecho: "ORIENTADO", iniciadoEm: "2026-12-10T14:00:00Z", passos: 9, falhas: 1, protocolo: null },
  { estado: "COM_TRILHA", atendimentoRef: "e5f6a7b8-0000-4000-8000-000000000002", refCurta: "e5f6a7b8", canal: "WEB", fluxo: "SOLICITACAO", desfecho: "REGISTRADO", iniciadoEm: "2026-12-09T12:00:00Z", passos: 9, falhas: 0, protocolo: "MT-ABC123" },
  { estado: "SIGILO", atendimentoRef: "99aa11bb-0000-4000-8000-000000000003", refCurta: "99aa11bb", canal: "WEB", iniciadoEm: "2026-12-08T12:00:00Z" },
  { estado: "SEM_TRILHA", atendimentoRef: "00cc22dd-0000-4000-8000-000000000004", refCurta: "00cc22dd", canal: "WHATSAPP", iniciadoEm: "2026-01-08T12:00:00Z", protocolo: null },
];

export function detalheSimulado(ref: string): DetalheResposta | null {
  const item = listaSimulada.find((i) => i.atendimentoRef === ref);
  if (!item) return null;
  if (item.estado === "SIGILO") return { estado: "SIGILO", atendimentoRef: ref, aviso: "Sem trilha por sigilo." };
  if (item.estado === "SEM_TRILHA") return { estado: "SEM_TRILHA", atendimentoRef: ref, aviso: "Sem trilha: atendimento anterior ao replay." };
  const d: DetalheComTrilha = {
    estado: "COM_TRILHA", atendimentoRef: ref, canal: item.canal, fluxo: item.fluxo, desfecho: item.desfecho ?? "EM_ANDAMENTO",
    iniciadoEm: item.iniciadoEm, ultimoEm: item.iniciadoEm, versaoFluxo: "1", protocolo: item.protocolo, processoId: null,
    passos: passosExemplo, proximo: null,
    resumo: {
      macroetapas: MACROETAPAS.map((m) => {
        const ps = passosExemplo.filter((x): x is PassoSaida => x.tipo === "PASSO" && x.macroetapa === m);
        return { macroetapa: m, status: ps.length ? "CONCLUIDA" : "NAO_PERCORRIDA", passos: ps.length, duracaoMs: ps.reduce((a, x) => a + x.duracaoMs, 0), falhas: ps.filter((x) => x.resultado === "FALHOU").length, novasTentativas: ps.filter((x) => x.resultado === "NOVA_TENTATIVA").length };
      }), auditoria: null,
      totais: { passos: 8, duracaoMs: 300, falhas: 1, novasTentativas: 1, tokensEntrada: 210, tokensSaida: 24, custoUsd: 0.000122 },
    },
  };
  return d;
}

export const mapaSimulado: Mapa = {
  atendimentos: 42,
  nos: catalogoSimulado.nos.filter((n) => n.instrumentado).map((n, i) => ({ no: n.no, passagens: Math.max(3, 42 - i) })),
  ligacoes: catalogoSimulado.ligacoes.map((l, i) => ({ ...l, passagens: Math.max(2, 40 - i) })),
  tokens: 52000, custo: 0.31,
};
