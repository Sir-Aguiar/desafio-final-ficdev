// DADOS SIMULADOS: usados só com NEXT_PUBLIC_REPLAY_SIMULADO=1, até o contrato real do backend.
// Nenhum texto de conversa: só códigos e números.
import type { Catalogo, Detalhe, ItemLista, Mapa, Passo } from "./tipos.ts";

export const catalogoSimulado: Catalogo = {
  versao: "simulado-1",
  nos: [
    { no: "ENTRADA_RECEBER", rotulo: "Receber mensagem", macroetapa: "ENTRADA", workflow: "WF-01", canais: ["WEB", "WHATSAPP"] },
    { no: "ENTRADA_CIENCIA", rotulo: "Ciência LGPD", macroetapa: "ENTRADA", workflow: "WF-01", canais: ["WEB", "WHATSAPP"] },
    { no: "ENTRADA_WHATSAPP", rotulo: "Webhook WhatsApp", macroetapa: "ENTRADA", workflow: "WF-02", canais: ["WHATSAPP"] },
    { no: "ROTA_MENU", rotulo: "Menu", macroetapa: "ROTEAMENTO", workflow: "WF-01", canais: ["WEB", "WHATSAPP"] },
    { no: "ROTA_CLASSIFICAR", rotulo: "Classificar intenção", macroetapa: "ROTEAMENTO", workflow: "WF-01", canais: ["WEB", "WHATSAPP"] },
    { no: "COLETA_DADOS", rotulo: "Coletar dados", macroetapa: "COLETA", workflow: "WF-03", canais: ["WEB", "WHATSAPP"] },
    { no: "COLETA_ANEXO", rotulo: "Receber anexo", macroetapa: "COLETA", workflow: "WF-03", canais: ["WEB", "WHATSAPP"] },
    { no: "CONSULTA_ACERVO", rotulo: "Consultar acervo", macroetapa: "CONSULTA", workflow: "WF-04", canais: ["WEB", "WHATSAPP"] },
    { no: "CONSULTA_FERRAMENTA", rotulo: "Ferramenta", macroetapa: "CONSULTA", workflow: "WF-04", canais: ["WEB", "WHATSAPP"] },
    { no: "RESPOSTA_GERAR", rotulo: "Gerar resposta", macroetapa: "RESPOSTA", workflow: "WF-05", canais: ["WEB", "WHATSAPP"] },
    { no: "RESPOSTA_ENVIAR", rotulo: "Enviar resposta", macroetapa: "RESPOSTA", workflow: "WF-05", canais: ["WEB", "WHATSAPP"] },
    { no: "REGISTRO_PROTOCOLO", rotulo: "Gerar protocolo", macroetapa: "REGISTRO", workflow: "WF-06", canais: ["WEB", "WHATSAPP"] },
    { no: "REVISAO_HUMANA", rotulo: "Revisão do servidor", macroetapa: "REVISAO", workflow: "WF-06", canais: ["WEB", "WHATSAPP"] },
  ],
  ligacoes: [
    ["ENTRADA_WHATSAPP", "ENTRADA_RECEBER"], ["ENTRADA_RECEBER", "ENTRADA_CIENCIA"],
    ["ENTRADA_CIENCIA", "ROTA_MENU"], ["ROTA_MENU", "ROTA_CLASSIFICAR"],
    ["ROTA_CLASSIFICAR", "COLETA_DADOS"], ["ROTA_CLASSIFICAR", "CONSULTA_ACERVO"],
    ["COLETA_DADOS", "COLETA_ANEXO"], ["COLETA_DADOS", "CONSULTA_ACERVO"],
    ["COLETA_ANEXO", "CONSULTA_ACERVO"], ["CONSULTA_ACERVO", "CONSULTA_FERRAMENTA"],
    ["CONSULTA_ACERVO", "RESPOSTA_GERAR"], ["CONSULTA_FERRAMENTA", "RESPOSTA_GERAR"],
    ["RESPOSTA_GERAR", "RESPOSTA_ENVIAR"], ["RESPOSTA_ENVIAR", "REGISTRO_PROTOCOLO"],
    ["REGISTRO_PROTOCOLO", "REVISAO_HUMANA"],
  ].map(([de, para]) => ({ de, para })),
};

function passo(seq: number, no: string, extra: Partial<Passo> = {}): Passo {
  const n = catalogoSimulado.nos.find((x) => x.no === no);
  return {
    sequencia: seq, naoRegistrado: false,
    ocorridoEm: new Date(Date.UTC(2026, 11, 10, 14, 0, seq * 3)).toISOString(),
    duracaoMs: 120 + seq * 40, no, noRemovido: !n, macroetapa: n?.macroetapa ?? "ENTRADA",
    decisao: null, ferramenta: null, motor: "REGRA", resultado: "OK", tentativa: null,
    codigoErro: null, fontes: [], modelo: null, tokensEntrada: null, tokensSaida: null, custo: null,
    ...extra,
  };
}

const passosExemplo: Passo[] = [
  passo(1, "ENTRADA_WHATSAPP"), passo(2, "ENTRADA_RECEBER"), passo(3, "ENTRADA_CIENCIA", { decisao: "CIENCIA_ACEITA" }),
  passo(4, "ROTA_MENU", { decisao: "OPCAO_DUVIDA" }),
  passo(5, "ROTA_CLASSIFICAR", { motor: "OPENAI", modelo: "gpt-sim", tokensEntrada: 420, tokensSaida: 35, custo: 0.0012 }),
  passo(6, "CONSULTA_ACERVO", { ferramenta: "busca_acervo", resultado: "FALHA", codigoErro: "FALHA_CONSULTA_ACERVO", tentativa: { atual: 1, maximo: 2 } }),
  passo(7, "CONSULTA_ACERVO", { ferramenta: "busca_acervo", resultado: "NOVA_TENTATIVA", tentativa: { atual: 2, maximo: 2 }, fontes: [{ titulo: "Documento 12", versao: "3" }] }),
  passo(8, "RESPOSTA_GERAR", { motor: "OPENAI", modelo: "gpt-sim", tokensEntrada: 900, tokensSaida: 210, custo: 0.0041 }),
  { ...passo(9, "RESPOSTA_ENVIAR"), naoRegistrado: false },
  passo(10, "REGISTRO_PROTOCOLO", { resultado: "OK" }),
];

export const listaSimulada: ItemLista[] = [
  { atendimentoRef: "a1b2c3d4", estado: "COM_TRILHA", canal: "WHATSAPP", inicio: "2026-12-10T14:00:00Z", fluxo: "DUVIDA", desfecho: "CONCLUIDO", passos: passosExemplo.length, falha: true, protocolo: null },
  { atendimentoRef: "e5f6a7b8", estado: "COM_TRILHA", canal: "WEB", inicio: "2026-12-09T12:00:00Z", fluxo: "SOLICITACAO", desfecho: "ENCAMINHADO", passos: passosExemplo.length, falha: false, protocolo: "SOL-2026-0042" },
  { atendimentoRef: "99aa11bb", estado: "SIGILO", canal: "WEB", inicio: "2026-12-08T12:00:00Z", fluxo: null, desfecho: null, passos: null, falha: null, protocolo: null },
  { atendimentoRef: "00cc22dd", estado: "SEM_TRILHA", canal: "WHATSAPP", inicio: "2026-01-08T12:00:00Z", fluxo: null, desfecho: null, passos: null, falha: null, protocolo: null },
];

export function detalheSimulado(ref: string): Detalhe | null {
  const item = listaSimulada.find((i) => i.atendimentoRef === ref);
  if (!item) return null;
  const base = { atendimentoRef: ref, estado: item.estado, canal: item.canal, inicio: item.inicio, fluxo: item.fluxo, desfecho: item.desfecho };
  if (item.estado !== "COM_TRILHA") {
    return { ...base, protocolo: null, emAndamento: false, versaoFluxo: null, resumo: null, passos: [] };
  }
  const passos = item.canal === "WEB" ? passosExemplo.slice(1) : passosExemplo;
  return {
    ...base, protocolo: item.protocolo ? { id: "1", rotulo: item.protocolo } : null,
    emAndamento: false, versaoFluxo: catalogoSimulado.versao, passos,
    resumo: { macroetapas: [], tokens: 1565, custo: 0.0053 },
  };
}

export const mapaSimulado: Mapa = {
  atendimentos: 42,
  nos: catalogoSimulado.nos.map((n, i) => ({ no: n.no, passagens: Math.max(3, 42 - i * 3) })),
  ligacoes: catalogoSimulado.ligacoes.map((l, i) => ({ ...l, passagens: Math.max(2, 40 - i * 3) })),
  tokens: 52000, custo: 0.31,
};
