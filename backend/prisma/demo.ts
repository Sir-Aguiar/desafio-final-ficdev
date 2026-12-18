import { createHash } from 'node:crypto';
import type {
  Acao,
  Canal,
  CodigoCategoria,
  DecisaoResposta,
  Modalidade,
  MovimentacaoProcesso,
  PendenciaProcesso,
  Processo,
  Situacao,
  VersaoRespostaProcesso,
} from '../src/generated/prisma/client.js';
import { proximaMovimentacao } from '../src/modules/processo/movimentacao.js';
import type { MovimentarProcesso } from '../src/modules/processo/repositories/processo.repository.js';

export const categorias = [
  { codigo: 'ORIENTACOES', nome: 'Orientações' },
  { codigo: 'SOLICITACOES', nome: 'Solicitações' },
  { codigo: 'MANIFESTACOES', nome: 'Manifestações' },
] satisfies { codigo: CodigoCategoria; nome: string }[];

type ServicoDemo = {
  codigo: string;
  nome: string;
  descricao: string;
  vinculos: Partial<Record<CodigoCategoria, Acao[]>>;
};

export const servicos: readonly ServicoDemo[] = [
  {
    codigo: 'SES01',
    nome: 'Medicamentos de alto custo',
    descricao:
      'Orientação e abertura de solicitações de medicamentos pelo CEAF.',
    vinculos: { ORIENTACOES: ['ORIENTAR'], SOLICITACOES: ['ABRIR'] },
  },
  {
    codigo: 'SES02',
    nome: 'Documentação farmacêutica',
    descricao:
      'Orientação sobre os documentos de uma solicitação de medicamento.',
    vinculos: { ORIENTACOES: ['ORIENTAR'] },
  },
  {
    codigo: 'SES03',
    nome: 'Conferência documental',
    descricao: 'Conferência de documentos para solicitação de medicamento.',
    vinculos: { SOLICITACOES: ['CONFERIR'] },
  },
  {
    codigo: 'SES04',
    nome: 'Regulação de consultas',
    descricao: 'Orientação sobre encaminhamento para consultas especializadas.',
    vinculos: { ORIENTACOES: ['ORIENTAR'], SOLICITACOES: ['ABRIR'] },
  },
  {
    codigo: 'SES05',
    nome: 'Regulação de exames',
    descricao: 'Orientação sobre acesso a exames pela rede regulada.',
    vinculos: { ORIENTACOES: ['ORIENTAR'], SOLICITACOES: ['ABRIR'] },
  },
  {
    codigo: 'SES06',
    nome: 'Tratamento Fora do Domicílio',
    descricao:
      'Orientação administrativa sobre o Tratamento Fora do Domicílio.',
    vinculos: { ORIENTACOES: ['ORIENTAR'], SOLICITACOES: ['ABRIR'] },
  },
  {
    codigo: 'SES07',
    nome: 'Documentação para TFD',
    descricao:
      'Orientação sobre a documentação para Tratamento Fora do Domicílio.',
    vinculos: { ORIENTACOES: ['ORIENTAR'] },
  },
  {
    codigo: 'SES08',
    nome: 'Transplantes',
    descricao: 'Orientação administrativa sobre acesso à rede de transplantes.',
    vinculos: { ORIENTACOES: ['ORIENTAR'], SOLICITACOES: ['ABRIR'] },
  },
  {
    codigo: 'SES09',
    nome: 'Ouvidoria do SUS',
    descricao:
      'Orientação e registro interno de manifestações sobre serviços de saúde.',
    vinculos: { ORIENTACOES: ['ORIENTAR'], MANIFESTACOES: ['ABRIR'] },
  },
  {
    codigo: 'SES10',
    nome: 'Acompanhamento de manifestação',
    descricao:
      'Acompanhamento local ou indicação do canal externo da Ouvidoria.',
    vinculos: { MANIFESTACOES: ['ACOMPANHAR'] },
  },
];

export const inicioDemo = new Date('2026-10-19T08:30:00-04:00');
const hora = 60 * 60 * 1000;
const municipios = ['5103403', '5107602', '5108402'];

export function dataDemo(semana: number, horas = 0) {
  return new Date(inicioDemo.getTime() + (semana * 7 * 24 + horas) * hora);
}

export function idDemo(chave: string) {
  const hash = createHash('sha256')
    .update(`ficdev:kev02:${chave}`)
    .digest('hex');
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    '8' + hash.slice(13, 16),
    '8' + hash.slice(17, 20),
    hash.slice(20, 32),
  ].join('-');
}

type Etapa =
  | { transferirPara: string }
  | {
      situacao: Situacao;
      motivo?: string;
      decisao?: DecisaoResposta;
      pendencia?: 'ABRIR' | 'RESOLVER';
    };

const triagem: Etapa = { situacao: 'EM_TRIAGEM' };
const analise: Etapa = { situacao: 'EM_ANALISE' };
const analiseInicial = [triagem, analise];
const revisao: Etapa = { situacao: 'EM_REVISAO' };
const aprovar: Etapa = { situacao: 'APROVADO', decisao: 'APROVADA' };
const corrigir: Etapa = {
  situacao: 'EM_CORRECAO',
  decisao: 'CORRECAO_SOLICITADA',
  motivo: 'Ajustar o encaminhamento descrito na minuta de demonstração.',
};
const reprovar: Etapa = {
  situacao: 'EM_CORRECAO',
  decisao: 'REPROVADA',
  motivo: 'Revisar a minuta de demonstração antes do envio.',
};
const publicar: Etapa = { situacao: 'RESPONDIDO' };
const encerrar: Etapa = {
  situacao: 'ENCERRADO',
  motivo: 'Encerramento administrativo de demonstração.',
};
const reabrir: Etapa = {
  situacao: 'EM_ANALISE',
  motivo: 'Retomar a análise do processo de demonstração.',
};
const complementar: Etapa = {
  situacao: 'AGUARDANDO_COMPLEMENTO',
  pendencia: 'ABRIR',
};
const resolver: Etapa = { situacao: 'EM_ANALISE', pendencia: 'RESOLVER' };
const falhaExtracao: Etapa = {
  situacao: 'ERRO_PROCESSAMENTO',
  motivo: 'FALHA_EXTRACAO',
};
const limiteTentativas: Etapa = {
  situacao: 'ERRO_PROCESSAMENTO',
  motivo: 'LIMITE_TENTATIVAS',
};
const transferirCeaf: Etapa = { transferirPara: 'ANALISE_CEAF' };
const transferirOuvidoria: Etapa = { transferirPara: 'REVISAO_OUVIDORIA' };

type SemanaDemo = {
  solicitacoes: readonly [readonly Etapa[], readonly Etapa[]];
  manifestacao: { modalidade: Modalidade; etapas: readonly Etapa[] };
};

export const semanas: readonly SemanaDemo[] = [
  {
    solicitacoes: [
      [],
      [...analiseInicial, transferirCeaf, revisao, aprovar, publicar],
    ],
    manifestacao: { modalidade: 'IDENTIFICADA', etapas: [triagem] },
  },
  {
    solicitacoes: [[triagem], [triagem, complementar]],
    manifestacao: {
      modalidade: 'ANONIMA',
      etapas: [...analiseInicial, revisao, encerrar],
    },
  },
  {
    solicitacoes: [analiseInicial, [...analiseInicial, revisao, corrigir]],
    manifestacao: {
      modalidade: 'SIGILOSA',
      etapas: [...analiseInicial, transferirOuvidoria, revisao, aprovar],
    },
  },
  {
    solicitacoes: [
      [triagem, falhaExtracao],
      [...analiseInicial, revisao, encerrar],
    ],
    manifestacao: {
      modalidade: 'IDENTIFICADA',
      etapas: [...analiseInicial, revisao, aprovar, publicar],
    },
  },
  {
    solicitacoes: [
      [...analiseInicial, revisao],
      [...analiseInicial, revisao, aprovar],
    ],
    manifestacao: { modalidade: 'ANONIMA', etapas: [] },
  },
  {
    solicitacoes: [
      [
        ...analiseInicial,
        revisao,
        reprovar,
        analise,
        revisao,
        aprovar,
        publicar,
      ],
      [...analiseInicial, revisao, aprovar, publicar, reabrir],
    ],
    manifestacao: {
      modalidade: 'SIGILOSA',
      etapas: [...analiseInicial, revisao, corrigir],
    },
  },
  {
    solicitacoes: [
      [...analiseInicial, revisao, encerrar, reabrir, revisao, encerrar],
      [...analiseInicial, complementar],
    ],
    manifestacao: {
      modalidade: 'ANONIMA',
      etapas: [...analiseInicial, revisao, encerrar],
    },
  },
  {
    solicitacoes: [
      [triagem, complementar, resolver],
      [triagem, limiteTentativas, triagem, analise, revisao, aprovar, publicar],
    ],
    manifestacao: {
      modalidade: 'IDENTIFICADA',
      etapas: [...analiseInicial, revisao, aprovar, publicar],
    },
  },
];

export function montarProcesso(
  semana: number,
  posicao: number,
  modalidade: Modalidade | null,
  etapas: readonly Etapa[],
  servicoCategoriaId: string,
  responsavelRef: string,
) {
  const numero = semana * 3 + posicao + 1;
  const chave = `processo:${numero}`;
  const processoId = idDemo(chave);
  const canal: Canal =
    modalidade === 'ANONIMA' ? 'ANONIMO' : posicao === 1 ? 'CHATBOT' : 'PORTAL';
  const abertoEm = dataDemo(semana, posicao * 27);
  const processo: Processo = {
    id: processoId,
    operacaoAberturaId: idDemo(`${chave}:abertura`),
    servicoCategoriaId,
    situacao: 'RECEBIDO',
    revisao: 1,
    modalidade,
    protocolo:
      modalidade === 'ANONIMA'
        ? null
        : `MT-D3M0${String(numero).padStart(8, '0')}`,
    setorAtual: null,
    municipioIbge:
      modalidade === 'ANONIMA' || numero % 7 === 0
        ? null
        : municipios[(semana + posicao) % municipios.length],
    identificado: false,
    titularRef: null,
    cpfStatus: 'NAO_SE_APLICA',
    abertoEm,
    encerradoEm: null,
  };
  const movimentos: MovimentacaoProcesso[] = [
    {
      id: idDemo(`${chave}:movimento:1`),
      processoId,
      revisao: 1,
      evento: 'ABERTURA',
      situacaoAnterior: null,
      situacaoNova: 'RECEBIDO',
      setorAnterior: null,
      setorNovo: null,
      origem: canal,
      responsavelRef: null,
      motivo: null,
      registradaEm: abertoEm,
    },
  ];
  const pendencias: PendenciaProcesso[] = [];
  const versoes: Omit<VersaoRespostaProcesso, 'dicionario' | 'autorRef' | 'origem'>[] = [];

  for (const [indice, etapa] of etapas.entries()) {
    const revisaoAtual = processo.revisao;
    const novaRevisao = revisaoAtual + 1;
    const registradaEm = new Date(
      abertoEm.getTime() + (indice + 1) * (4 + (numero % 5)) * hora,
    );
    const contexto = { processoId, revisaoEsperada: revisaoAtual };
    const comando: MovimentarProcesso =
      'transferirPara' in etapa
        ? {
            ...contexto,
            evento: 'TRANSFERENCIA',
            setorNovo: etapa.transferirPara,
            origem: 'SERVIDOR',
            responsavelRef,
          }
        : {
            ...contexto,
            evento: 'MUDANCA_SITUACAO',
            situacaoNova: etapa.situacao,
            origem: 'SISTEMA',
            motivo: etapa.motivo,
          };

    if (
      'situacao' in etapa &&
      (etapa.decisao || etapa.situacao === 'ENCERRADO' || processo.encerradoEm)
    ) {
      comando.origem = 'SERVIDOR';
      comando.responsavelRef = responsavelRef;
    }
    const anteriorAoErro =
      processo.situacao === 'ERRO_PROCESSAMENTO'
        ? movimentos.at(-1)?.situacaoAnterior
        : undefined;
    const proxima = proximaMovimentacao(
      processo,
      comando,
      registradaEm,
      anteriorAoErro,
    );
    movimentos.push({
      id: idDemo(`${chave}:movimento:${novaRevisao}`),
      processoId,
      revisao: novaRevisao,
      evento: proxima.evento,
      situacaoAnterior: processo.situacao,
      situacaoNova: proxima.situacao,
      setorAnterior: processo.setorAtual,
      setorNovo: proxima.setor,
      origem: comando.origem,
      responsavelRef: comando.responsavelRef ?? null,
      motivo: comando.motivo ?? null,
      registradaEm,
    });
    processo.situacao = proxima.situacao;
    processo.setorAtual = proxima.setor;
    processo.revisao = novaRevisao;
    processo.encerradoEm = proxima.encerradoEm;

    if (!('situacao' in etapa)) continue;
    if (etapa.pendencia === 'ABRIR') {
      pendencias.push({
        orientacao: null,
        complemento: null,
        id: idDemo(`${chave}:pendencia:${novaRevisao}`),
        processoId,
        tipo: 'DADO_AUSENTE',
        requisitoId: null,
        campo: 'medicamentos_qtd',
        revisaoAbertura: novaRevisao,
        revisaoResolucao: null,
        abertaEm: registradaEm,
        resolvidaEm: null,
      });
    }
    if (etapa.pendencia === 'RESOLVER') {
      const aberta = pendencias.find(
        (pendencia) => pendencia.resolvidaEm === null,
      );
      if (!aberta)
        throw new Error(
          'O roteiro do seed deve abrir a pendência antes de resolvê-la.',
        );
      aberta.revisaoResolucao = novaRevisao;
      aberta.resolvidaEm = registradaEm;
    }

    if (etapa.situacao === 'EM_REVISAO' && processo.protocolo) {
      const numeroVersao = versoes.length + 1;
      versoes.push({
        id: idDemo(`${chave}:versao:${numeroVersao}`),
        processoId,
        numero: numeroVersao,
        conteudo:
          'Resposta administrativa fictícia para demonstração do fluxo interno.',
        criadaEm: new Date(registradaEm.getTime() - hora),
        decisao: null,
        revisorRef: null,
        justificativa: null,
        revisaoDecisao: null,
        decididaEm: null,
        revisaoPublicacao: null,
        publicadaEm: null,
      });
    }
    const versao = versoes.at(-1);
    if (etapa.decisao) {
      if (!versao)
        throw new Error(
          'O roteiro do seed deve criar a versão antes da decisão.',
        );
      versao.decisao = etapa.decisao;
      versao.revisorRef = responsavelRef;
      versao.justificativa = etapa.motivo ?? null;
      versao.revisaoDecisao = novaRevisao;
      versao.decididaEm = registradaEm;
    }
    if (etapa.situacao === 'RESPONDIDO') {
      if (versao?.decisao !== 'APROVADA')
        throw new Error(
          'O roteiro do seed deve aprovar a versão antes da publicação.',
        );
      versao.revisaoPublicacao = novaRevisao;
      versao.publicadaEm = registradaEm;
    }
  }

  return { processo, canal, movimentos, pendencias, versoes };
}
