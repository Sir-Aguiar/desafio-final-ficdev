import type { Esfera, MotivoIncompleto } from './pre-veredito.types.js';
import type { PreVeredito } from './dto/dicionario.js';

export const MAX_TENTATIVAS = 3;
export const INSUFICIENTE = 'Informações insuficientes para concluir.';

export const rotulosDosMotivos: Record<MotivoIncompleto, string> = {
  a: 'Documento necessário ausente do acervo.',
  b: 'Só há fonte nacional; falta a fonte estadual.',
  c: 'O cidadão respondeu "não sei" em dado que decide.',
  d: 'Fontes em conflito.',
  e: 'Falha na busca ou na IA.',
  f: 'Denúncia: relato tratado só pelo motor local, sem verificação do fato.',
  g: 'Encaminhamento ausente: aguardando documento de encaminhamento anexado.',
  h: 'Documento de apoio não anexado.',
};

const semAcento = (s: string | null | undefined) =>
  (s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
export const naoSabe = (s: string | null | undefined) => {
  const t = semAcento(s);
  return !t || t === '-' || /^(?:nao sei|n sei|ns)\b/.test(t);
};

/** Estadual, nacional ou não informada, a partir de tags e autor do documento. */
export function esferaDoDocumento(
  tags: readonly string[],
  autor: string | null,
): Esfera {
  const t = tags.map((x) => x.toLowerCase());
  if (t.includes('estadual')) return 'ESTADUAL';
  if (t.some((x) => ['nacional', 'federal'].includes(x))) return 'NACIONAL';
  const a = (autor ?? '').toLowerCase();
  if (/\b(ses|ses-mt|cib|cib\/mt|mato grosso|cet-mt|cet)\b/.test(a))
    return 'ESTADUAL';
  if (/minist[eé]rio da sa[uú]de|conitec|anvisa|sus\b/.test(a))
    return 'NACIONAL';
  return 'NAO_INFORMADA';
}

export type EntradaPre = {
  denuncia: boolean;
  /** Manifestação não tem dado que decide: o motivo c não se aplica. */
  solicitacao: boolean;
  /** Medicamento, especialidade, exame... Vazio ou "não sei" vira o motivo c. */
  detalhe: string | null;
  /** Resposta da pergunta de indicação (Sim, Não, Não sei, Inicial...). */
  indicacao: string | null;
  /** Há documento de apoio anexado? `null` em manifestação. */
  encaminhamento?: boolean | null;
  /** SES04: sem anexo retém o pré-veredito. Nos demais, só o motivo h. */
  exigeEncaminhamento?: boolean;
  /** `null` quando a busca no acervo falhou. */
  fontes: PreVeredito['fontes'] | null;
  conflito?: boolean;
};

export function motivosDoPreVeredito(e: EntradaPre): MotivoIncompleto[] {
  if (e.denuncia) return ['f'];
  // SES04 sem anexo: retido, sem busca nem IA (Parte 11, RF-CR-12).
  if (e.solicitacao && e.encaminhamento === false && e.exigeEncaminhamento)
    return ['g'];
  const motivos: MotivoIncompleto[] = [];
  if (e.fontes === null) return ['e'];
  if (!e.fontes.length) motivos.push('a');
  else if (!e.fontes.some((f) => f.esfera === 'ESTADUAL')) motivos.push('b');
  // Na SES04 não há resposta de indicação: vale o anexo.
  const semIndicacao = e.encaminhamento === true && !!e.exigeEncaminhamento;
  if (
    e.solicitacao &&
    (naoSabe(e.detalhe) || (!semIndicacao && naoSabe(e.indicacao)))
  )
    motivos.push('c');
  if (e.conflito) motivos.push('d');
  // Demais cenários: sem documento de apoio o pré-veredito sai, só marcado como incompleto.
  if (e.solicitacao && e.encaminhamento === false) motivos.push('h');
  return motivos;
}

/** A IA só entra quando o acervo permite concluir (nada além da fonte nacional). */
export const podeUsarIa = (motivos: MotivoIncompleto[]) =>
  motivos.every((m) => m === 'b' || m === 'h');

const afirmativo = (s: string | null) =>
  /^(?:sim|inicial|renova)/.test(semAcento(s));

/** Motor local: conservador. Sem base suficiente, `NAO_VIAVEL` por prudência. */
export function motorLocal(e: EntradaPre, agora: Date): PreVeredito {
  const motivos = motivosDoPreVeredito(e);
  const fontes = e.fontes ?? [];
  const base = {
    informacoes_incompletas: motivos.length > 0,
    motivos_incompletos: motivos,
    fontes,
    origem: 'LOCAL' as const,
    gerado_em: agora.toISOString(),
  };
  if (motivos.includes('e'))
    return { ...base, sugestao: null, analise: INSUFICIENTE };
  if (motivos.includes('g'))
    return {
      ...base,
      sugestao: null,
      analise: `Pré-veredito retido: aguardando documento de encaminhamento. ${rotulosDosMotivos.g}`,
    };
  if (e.denuncia)
    return {
      ...base,
      sugestao: 'NAO_VIAVEL',
      analise: `${INSUFICIENTE} A procedência da denúncia é alegação sem apuração: o relato não foi enviado à IA e o fato não é verificável pelo sistema.`,
    };
  // O motivo h só sinaliza: não decide o veredito sugerido.
  const decisivos = motivos.filter((m) => m !== 'h');
  if (decisivos.length)
    return {
      ...base,
      sugestao: 'NAO_VIAVEL',
      analise: `${INSUFICIENTE} ${motivos.map((m) => rotulosDosMotivos[m]).join(' ')}`,
    };
  return (e.encaminhamento === true && !!e.exigeEncaminhamento) ||
    afirmativo(e.indicacao)
    ? {
        ...base,
        sugestao: 'VIAVEL',
        analise: `Há fonte estadual no acervo e os dados da triagem estão completos (${fontes.map((f) => f.titulo).join('; ')}). Sugestão do motor local; o gestor decide.`,
      }
    : {
        ...base,
        sugestao: 'NAO_VIAVEL',
        analise: `${INSUFICIENTE} A resposta sobre a indicação não confirma o requisito.`,
      };
}
