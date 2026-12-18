import type {
  ConteudoProcesso,
  PendenciaProcesso,
  Processo,
  VersaoRespostaProcesso,
} from '../../generated/prisma/client.js';
import {
  dicionarioSchema,
  type Dicionario,
  type PreVeredito,
} from './dto/dicionario.js';

type Item = ConteudoProcesso & {
  processo: Processo & {
    servicoCategoria: { categoriaCodigo: string; servico: { codigo: string } };
    pendencias: PendenciaProcesso[];
  };
};
type Resposta = Pick<
  VersaoRespostaProcesso,
  | 'numero'
  | 'conteudo'
  | 'decisao'
  | 'revisorRef'
  | 'decididaEm'
  | 'justificativa'
>;

function dado(valor: string | null, coluna: string) {
  return valor?.trim() ? { valor, origem: 'ConteudoProcesso.' + coluna } : null;
}

export function montarDicionario(
  item: Item,
  resposta: Resposta,
  agora: Date,
  fontes: Dicionario['fontes'] = [],
  preVeredito: PreVeredito | null = null,
) {
  const { processo, resultadoTriagem } = item;
  const pendencias = processo.pendencias.map((p) => ({
    tipo: p.tipo,
    requisito_ou_campo: p.campo ?? p.requisitoId,
    situacao: p.resolvidaEm ? 'resolvida' : 'aberta',
  }));
  const abertas = pendencias.filter((p) => p.situacao === 'aberta').length;
  const motivo = resposta.justificativa?.trim() || null;
  return dicionarioSchema.safeParse({
    versao_esquema: 1,
    gerado_em: agora.toISOString(),
    protocolo: processo.protocolo,
    categoria: processo.servicoCategoria.categoriaCodigo.toLowerCase(),
    servico_codigo: processo.servicoCategoria.servico.codigo,
    dados_extraidos: {
      ...Object.fromEntries(
        processo.pendencias
          .filter((p) => p.complemento)
          .map((p) => [
            'complemento_' + p.revisaoAbertura,
            { valor: p.complemento, origem: 'PendenciaProcesso.' + p.id },
          ]),
      ),
      tipo: dado(item.tipo, 'tipo'),
      municipio: dado(item.municipio, 'municipio'),
      relato: dado(item.relato, 'relato'),
      medicamento: dado(item.medicamento, 'medicamento'),
    },
    verificacoes: [
      {
        codigo: 'PENDENCIAS_ABERTAS',
        resultado: abertas ? 'pendente' : 'ok',
        detalhe: abertas
          ? 'Pendências abertas: ' + abertas
          : 'Sem pendências abertas no processo.',
      },
    ],
    fontes,
    pendencias,
    resultado_proposto: resultadoTriagem
      ? { triagem: resultadoTriagem, motivo }
      : null,
    minuta_resposta: resposta.conteudo.trim() || null,
    ...(preVeredito && { pre_veredito: preVeredito }),
    versao: resposta.numero,
    situacao: processo.situacao,
    revisao: resposta.decisao
      ? {
          decisao: resposta.decisao,
          responsavel: resposta.revisorRef,
          data: resposta.decididaEm?.toISOString(),
          versao_aprovada:
            resposta.decisao === 'APROVADA' ? resposta.numero : null,
          justificativa: motivo,
        }
      : null,
  });
}

// O JSON nunca substitui os vínculos e a decisão humana gravados no banco.
export function lerDicionario(
  item: Item,
  v: VersaoRespostaProcesso,
): Dicionario | null {
  const d = dicionarioSchema.safeParse(v.dicionario).data;
  if (
    !d ||
    d.protocolo !== item.processo.protocolo ||
    d.versao !== v.numero ||
    d.categoria !==
      item.processo.servicoCategoria.categoriaCodigo.toLowerCase() ||
    d.servico_codigo !== item.processo.servicoCategoria.servico.codigo ||
    d.minuta_resposta !== (v.conteudo.trim() || null) ||
    (d.revisao?.decisao ?? null) !== v.decisao ||
    (d.revisao?.responsavel ?? null) !== v.revisorRef ||
    d.revisao?.data !== v.decididaEm?.toISOString() ||
    (d.revisao?.justificativa ?? null) !== (v.justificativa?.trim() || null)
  )
    return null;
  return d;
}
