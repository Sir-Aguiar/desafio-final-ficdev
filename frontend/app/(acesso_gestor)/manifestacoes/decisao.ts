import type { Decisao, Veredito } from './acesso';

export function corpoDaDecisao(
  item: { versao: number; fluxo: 'solicitacao' | 'manifestacao' },
  dados: {
    decisao: Decisao;
    texto: string;
    justificativa?: string;
    resultadoTriagem?: Veredito;
  },
) {
  return {
    versao: item.versao,
    decisao: dados.decisao,
    texto: dados.texto,
    justificativa: dados.justificativa,
    ...(item.fluxo === 'solicitacao'
      ? { resultadoTriagem: dados.resultadoTriagem }
      : {}),
  };
}
