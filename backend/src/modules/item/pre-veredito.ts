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
  /** `null` quando a busca no acervo falhou. */
  fontes: PreVeredito['fontes'] | null;
  conflito?: boolean;
};

export function motivosDoPreVeredito(e: EntradaPre): MotivoIncompleto[] {
  if (e.denuncia) return ['f'];
  const motivos: MotivoIncompleto[] = [];
  if (e.fontes === null) return ['e'];
  if (!e.fontes.length) motivos.push('a');
  else if (!e.fontes.some((f) => f.esfera === 'ESTADUAL')) motivos.push('b');
  if (e.solicitacao && (naoSabe(e.detalhe) || naoSabe(e.indicacao)))
    motivos.push('c');
  if (e.conflito) motivos.push('d');
  return motivos;
}

/** A IA só entra quando o acervo permite concluir (nada além da fonte nacional). */
export const podeUsarIa = (motivos: MotivoIncompleto[]) =>
  motivos.every((m) => m === 'b');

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
  if (e.denuncia)
    return {
      ...base,
      sugestao: 'NAO_VIAVEL',
      analise: `${INSUFICIENTE} A procedência da denúncia é alegação sem apuração: o relato não foi enviado à IA e o fato não é verificável pelo sistema.`,
    };
  if (motivos.length)
    return {
      ...base,
      sugestao: 'NAO_VIAVEL',
      analise: `${INSUFICIENTE} ${motivos.map((m) => rotulosDosMotivos[m]).join(' ')}`,
    };
  return afirmativo(e.indicacao)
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
