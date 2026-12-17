import type {
  ConteudoProcesso,
  Situacao,
} from '../../generated/prisma/client.js';

export const rotuloPublico: Record<Situacao, string> = {
  RECEBIDO: 'Recebida',
  EM_TRIAGEM: 'Em análise',
  EM_ANALISE: 'Em análise',
  AGUARDANDO_COMPLEMENTO: 'Precisa de informações',
  ERRO_PROCESSAMENTO: 'Em análise',
  EM_REVISAO: 'Em análise',
  EM_CORRECAO: 'Em análise',
  APROVADO: 'Em análise',
  RESPONDIDO: 'Respondida',
  ENCERRADO: 'Encerrada',
};

// Barreiras adicionais à revisão humana, inclusive para fichas legadas.
export function textoPublicavel(
  item: Pick<ConteudoProcesso, 'contatoNome' | 'municipio' | 'relato'> & {
    processo?: { pendencias: { complemento: string | null }[] };
  },
  texto: string,
  justificativa?: string | null,
) {
  const normalizar = (s: string) =>
    s.toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ').trim();
  const t = normalizar(texto);
  if (
    !t ||
    /@|\d(?:[ .()/-]*\d){6}|triagem de viabilidade:|motivo:|município:/.test(t)
  )
    return false;
  if (
    /\b(?:in)?apt[oa]s?\b|(?:vaga|atendimento|prazo) garantid[oa]|garantimos|seu diagnóstico|(?:tome|administre|suspenda) (?:o |a )?\d|prescrevo|deve tomar|você deve suspender|você (?:tem direito|foi aprovado)|em até \d+ (?:dias|horas)/.test(
      t,
    )
  )
    return false;
  if (item.contatoNome?.trim() && t.includes(normalizar(item.contatoNome)))
    return false;
  return ![
    item.municipio,
    item.relato,
    justificativa,
    ...(item.processo?.pendencias.map((p) => p.complemento) ?? []),
  ].some((s) => s && normalizar(s).length >= 4 && t.includes(normalizar(s)));
}
