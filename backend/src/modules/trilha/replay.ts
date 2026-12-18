import { CATALOGOS } from './catalogo-nos.js';
import type { LinhaLista, LinhaPasso, SomaMacroetapa } from './repositories/trilha.repository.js';
import {
  MACROETAPAS,
  type Canal,
  type Desfecho,
  type Fluxo,
  type ItemLista,
  type Macroetapa,
  type Motor,
  type Origem,
  type PassoAusente,
  type PassoSaida,
  type Resultado,
  type ResumoMacroetapa,
  type StatusMacroetapa,
} from './trilha.tipos.js';

/** Item da lista. SIGILO e SEM_TRILHA nunca levam fluxo, desfecho, passos ou falhas. */
export function paraItem(l: LinhaLista): ItemLista {
  const base = {
    atendimentoRef: l.ref,
    refCurta: l.ref.slice(0, 8),
    iniciadoEm: l.inicio.toISOString(),
  };
  if (l.estado === 'SIGILO')
    return { estado: 'SIGILO', ...base, canal: l.canal };
  if (l.estado === 'SEM_TRILHA')
    return { estado: 'SEM_TRILHA', ...base, canal: l.canal, protocolo: l.protocolo };
  return {
    estado: 'COM_TRILHA',
    ...base,
    canal: l.canal as Canal,
    fluxo: l.fluxo as Fluxo | null,
    desfecho: l.desfecho as Desfecho | null,
    passos: l.passos ?? 0,
    falhas: l.falhas ?? 0,
    protocolo: l.protocolo,
  };
}

export function fontesDe(valor: unknown) {
  return Array.isArray(valor)
    ? (valor as { documentoId: string; versao: string }[]).filter(
        (f) => typeof f?.documentoId === 'string',
      )
    : [];
}

function referenciasDe(valor: unknown) {
  return Array.isArray(valor)
    ? (valor as { tipo: string; estado?: string }[]).map((r) => ({
        tipo: r.tipo,
        estado: r.estado ?? null,
      }))
    : [];
}

function paraPasso(l: LinhaPasso, titulos: Map<string, string>): PassoSaida {
  const catalogo = CATALOGOS[l.versaoFluxo];
  return {
    tipo: 'PASSO',
    sequencia: l.sequencia,
    ocorridoEm: l.ocorridoEm.toISOString(),
    no: l.no,
    noRemovido: !catalogo?.nos.some((n) => n.no === l.no),
    macroetapa: l.macroetapa as Macroetapa,
    origem: l.origem as Origem,
    passoAntes: l.passoAntes,
    passoDepois: l.passoDepois,
    decisao: l.decisao,
    ferramenta: l.ferramenta,
    motor: l.motor as Motor,
    resultado: l.resultado as Resultado,
    duracaoMs: l.duracaoMs,
    tentativa:
      l.tentativa && l.tentativaMaximo
        ? { atual: l.tentativa, maximo: l.tentativaMaximo }
        : null,
    codigoErro: l.codigoErro,
    fontes: fontesDe(l.fontes).map((f) => ({
      documentoId: f.documentoId,
      titulo: titulos.get(f.documentoId) ?? null,
      versao: f.versao,
    })),
    referencias: referenciasDe(l.referencias),
    versaoFluxo: l.versaoFluxo,
    tokens:
      l.modelo !== null && l.tokensEntrada !== null && l.tokensSaida !== null
        ? {
            modelo: l.modelo,
            entrada: l.tokensEntrada,
            saida: l.tokensSaida,
            custoUsd: l.custoUsd ?? 0,
          }
        : null,
  };
}

/** Passos em ordem de `sequencia`; lacuna vira "passo não registrado", nada é inventado. */
export function comLacunas(
  linhas: LinhaPasso[],
  de: number,
  titulos: Map<string, string>,
): (PassoSaida | PassoAusente)[] {
  const saida: (PassoSaida | PassoAusente)[] = [];
  let esperado = de;
  for (const l of linhas) {
    for (; esperado < l.sequencia; esperado++)
      saida.push({ tipo: 'NAO_REGISTRADO', sequencia: esperado });
    saida.push(paraPasso(l, titulos));
    esperado = l.sequencia + 1;
  }
  return saida;
}

/** As 7 macroetapas, sempre na ordem de RF-RP-08. */
export function resumir(
  somas: SomaMacroetapa[],
  ultima: Macroetapa | null,
  emAndamento: boolean,
  auditoria: { revisaoHumana: number } | null = null,
): ResumoMacroetapa[] {
  return MACROETAPAS.map((macroetapa) => {
    const s = somas.find((x) => x.macroetapa === macroetapa);
    const revisada = macroetapa === 'REVISAO_HUMANA' && !!auditoria?.revisaoHumana;
    const status: StatusMacroetapa = !s
      ? revisada
        ? 'CONCLUIDA'
        : 'NAO_PERCORRIDA'
      : s.falhas > 0
        ? 'COM_FALHA'
        : emAndamento && ultima === macroetapa
          ? 'EM_ANDAMENTO'
          : 'CONCLUIDA';
    return {
      macroetapa,
      status,
      passos: s?.passos ?? 0,
      duracaoMs: s?.duracaoMs ?? 0,
      falhas: s?.falhas ?? 0,
      novasTentativas: s?.novasTentativas ?? 0,
    };
  });
}
