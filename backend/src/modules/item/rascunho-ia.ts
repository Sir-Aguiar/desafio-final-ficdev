import type { PreVeredito } from './dto/dicionario.js';

export type EntradaRascunho = {
  solicitacao: boolean;
  denuncia: boolean;
};

/**
 * Rascunho inicial da minuta (origem IA). Modelo fixo, sem relato, nome nem
 * dado do cidadão: nada sai da OpenAI aqui. Denúncia e manifestação recebem só
 * o texto neutro. Para solicitação, a sugestão do pré-veredito escolhe o modelo,
 * sem afirmar aptidão (isso é decisão humana).
 */
export function rascunhoIa(
  pre: Pick<PreVeredito, 'sugestao'>,
  { solicitacao, denuncia }: EntradaRascunho,
): string | null {
  if (denuncia || !solicitacao)
    return '<p>Recebemos a sua manifestação e ela foi encaminhada para análise da equipe responsável.</p><p>Quando a análise terminar, você poderá consultar o andamento pelo número do protocolo.</p>';
  if (pre.sugestao === 'VIAVEL')
    return '<p>Recebemos a sua solicitação e ela foi analisada pela equipe técnica com base na documentação do serviço.</p><p>As informações enviadas atendem ao que o serviço exige nesta etapa. Os próximos passos serão informados pelo canal oficial.</p>';
  if (pre.sugestao === 'NAO_VIAVEL')
    return '<p>Recebemos a sua solicitação e ela foi analisada pela equipe técnica com base na documentação do serviço.</p><p>Com as informações disponíveis, não foi possível concluir o atendimento nesta etapa. Você pode complementar o pedido pelo número do protocolo.</p>';
  return null;
}
