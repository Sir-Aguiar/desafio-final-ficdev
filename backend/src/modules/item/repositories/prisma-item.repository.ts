import { atualizarPendencias } from '../../processo/pendencias.js';
import { rotuloPublico, textoPublicavel } from '../publicacao.js';
import {
  LIMITE_MINUTA,
  minutaParaTexto,
  minutaParaWhatsapp,
  sanitizarMinuta,
} from '../minuta-rica.js';
import { buscarFontes, validarFontes } from './fontes.js';
import { ItemRepository } from './item.repository.js';
import { lerDicionario, montarDicionario } from '../dicionario.js';
import { rascunhoIa } from '../rascunho-ia.js';
import {
  dicionarioSchema,
  preVereditoSchema,
  type PreVeredito,
} from '../dto/dicionario.js';
import { MAX_TENTATIVAS, rotulosDosMotivos } from '../pre-veredito.js';
import type {
  NovoItem,
  Decisao,
  ItemResumo,
  VersaoMinuta,
  VersaoMinutaResumo,
  DadosPreVeredito,
  ConfirmarVeredito,
} from '../item.types.js';
import { proximaMovimentacao } from '../../processo/movimentacao.js';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ApplicationError } from '../../../common/errors/application-error.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { persistir } from '../../../infra/prisma/db.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { ProcessoRepository } from '../../processo/repositories/processo.repository.js';
import {
  cenarioDoServico,
  cenarios,
  exigeEncaminhamento,
  rotuloDaIndicacao,
  type Veredito,
  situacaoDoItem,
  situacoes,
  TIPO_DENUNCIA,
  type Fluxo,
} from '../item.js';

const vinculos = {
  solicitacao: { codigo: 'SES01', categoria: 'SOLICITACOES' },
  manifestacao: { codigo: 'SES09', categoria: 'MANIFESTACOES' },
} as const;

const incluir = {
  processo: {
    include: {
      servicoCategoria: { include: { servico: { select: { codigo: true } } } },
      versoesResposta: { orderBy: { numero: 'desc' } },
      movimentacoes: {
        orderBy: { revisao: 'desc' },
        take: 1,
        select: { registradaEm: true },
      },
      pendencias: { orderBy: { id: 'asc' } },
    },
  },
} satisfies Prisma.ConteudoProcessoInclude;

type Registro = Prisma.ConteudoProcessoGetPayload<{ include: typeof incluir }>;

const incluirAtual = {
  processo: {
    include: {
      ...incluir.processo.include,
      versoesResposta: { ...incluir.processo.include.versoesResposta, take: 1 },
    },
  },
} satisfies Prisma.ConteudoProcessoInclude;

async function registrarErro(tx: Prisma.TransactionClient, item: Registro) {
  const { processo, processoId } = item;
  const motivo = 'DICIONARIO_INVALIDO';
  if (processo.situacao === 'ERRO_PROCESSAMENTO') return;
  const revisao = processo.revisao + 1;
  const situacaoNova = 'ERRO_PROCESSAMENTO';
  const origem = 'SISTEMA';
  const evento = 'MUDANCA_SITUACAO';
  proximaMovimentacao(
    processo,
    {
      processoId,
      revisaoEsperada: processo.revisao,
      evento,
      origem,
      motivo,
      situacaoNova,
    },
    new Date(),
  );
  await tx.movimentacaoProcesso.create({
    data: {
      processoId,
      revisao,
      evento,
      origem,
      motivo,
      situacaoAnterior: processo.situacao,
      situacaoNova,
    },
  });
  await tx.processo.update({
    where: { id: processoId },
    data: { revisao, situacao: situacaoNova, encerradoEm: null },
  });
  await tx.eventoAuditoria.create({
    data: {
      chave: 'dicionario:' + processoId + ':' + revisao,
      referenciaId: processoId,
      referenciaTipo:
        processo.servicoCategoria.categoriaCodigo === 'SOLICITACOES'
          ? 'SOLICITACAO'
          : 'MANIFESTACAO',
      etapa: 'REVISAO_HUMANA',
      executorTipo: origem,
      resultado: 'BLOQUEADA',
      codigoErro: motivo,
    },
  });
}

const SITUACOES_ABERTAS: readonly string[] = [
  'RECEBIDO',
  'EM_TRIAGEM',
  'EM_ANALISE',
  'AGUARDANDO_COMPLEMENTO',
  'ERRO_PROCESSAMENTO',
  'EM_REVISAO',
  'EM_CORRECAO',
];

function resumir(registro: Registro): ItemResumo {
  const { processo, tipo, municipio, processoId, textoResposta } = registro;
  let situacao = situacaoDoItem(
    processo.situacao,
    processo.versoesResposta[0]?.decisao,
  );
  // "Aprovado" só vale se o texto exibido é o que o cidadão recebe.
  const publicada = processo.versoesResposta[0];
  if (
    situacao === situacoes.APROVADO &&
    (!publicada?.publicadaEm ||
      publicada.decisao !== 'APROVADA' ||
      !publicada.revisorRef ||
      !publicada.decididaEm ||
      publicada.conteudo !== textoResposta.trim() ||
      (publicada.dicionario !== null && !publicacaoValida(registro, publicada)))
  )
    situacao = situacoes.AGUARDANDO;
  return {
    id: processoId,
    estado: processo.situacao,
    protocolo: processo.protocolo,
    fluxo: (processo.servicoCategoria.categoriaCodigo === 'MANIFESTACOES'
      ? 'manifestacao'
      : 'solicitacao') satisfies Fluxo,
    cenario:
      processo.servicoCategoria.categoriaCodigo === 'MANIFESTACOES'
        ? 'Manifestação'
        : cenarios[
            cenarioDoServico(processo.servicoCategoria.servico.codigo) ??
              'medicamento'
          ].rotulo,
    tipo,
    municipio,
    abertoEm: processo.abertoEm,
    situacao,
    resultadoTriagem: registro.resultadoTriagem as Veredito | null,
    informacoesIncompletas:
      preDoRegistro(registro)?.informacoes_incompletas ?? false,
  };
}

/** Pré-veredito gravado no dicionário da versão mais recente (sem chamada extra). */
function preDoRegistro(registro: Registro): PreVeredito | null {
  const bruto = registro.processo.versoesResposta[0]?.dicionario;
  const pre =
    bruto && typeof bruto === 'object' && 'pre_veredito' in bruto
      ? bruto.pre_veredito
      : null;
  return preVereditoSchema.safeParse(pre).data ?? null;
}

function publicacaoValida(
  item: Registro,
  versao: Registro['processo']['versoesResposta'][number],
) {
  const d = lerDicionario(item, versao);
  return (
    d?.situacao === 'RESPONDIDO' &&
    (d.resultado_proposto?.triagem ?? null) === item.resultadoTriagem
  );
}

function rascunho(numero: number, conteudo: string) {
  return {
    numero,
    conteudo: conteudo.trim(),
    decisao: null,
    revisorRef: null,
    justificativa: null,
    decididaEm: null,
  };
}

const SEM_ENCAMINHAMENTO_VIAVEL =
  'Sem documento de encaminhamento anexado: o item não pode ser confirmado nem aprovado como Viável.';
const AVISO_SEM_ENCAMINHAMENTO =
  'Sem encaminhamento: o pré-veredito fica retido até o documento de encaminhamento ser anexado.';

/**
 * SES04 (Parte 11): `true`/`false` se há imagem de encaminhamento não apagada
 * no processo; `null` nos cenários que não a exigem.
 */
async function encaminhamentoDoProcesso(
  cliente: Pick<Prisma.TransactionClient, 'anexo'>,
  processoId: string,
  servicoCodigo: string,
): Promise<boolean | null> {
  const cenario = cenarioDoServico(servicoCodigo);
  if (!cenario || !exigeEncaminhamento(cenario)) return null;
  return documentoDeApoioAnexado(cliente, processoId);
}

/** Todo cenário de solicitação: há imagem de documento de apoio não apagada no processo? */
async function documentoDeApoioDoProcesso(
  cliente: Pick<Prisma.TransactionClient, 'anexo'>,
  processoId: string,
  servicoCodigo: string,
): Promise<boolean | null> {
  if (!cenarioDoServico(servicoCodigo)) return null;
  return documentoDeApoioAnexado(cliente, processoId);
}

async function documentoDeApoioAnexado(
  cliente: Pick<Prisma.TransactionClient, 'anexo'>,
  processoId: string,
): Promise<boolean> {
  return (
    (await cliente.anexo.count({
      where: { processoId, excluidoEm: null, tipo: 'IMAGEM' },
    })) > 0
  );
}

/**
 * F-104 (CA-CR-10): processo identificado só abre para o titular; o antigo (sem titular) segue como antes
 * (WhatsApp: só da própria conversa; web: qualquer sessão). Anônimo nunca abre.
 */
function podeAbrir(
  item: {
    sessaoRef: string | null;
    processo: { modalidade: string | null; titularRef: string | null };
  },
  sessaoRef: string,
  web: boolean,
  titularRef?: string,
): boolean {
  if (item.processo.modalidade === 'ANONIMA') return false;
  if (item.processo.titularRef) return item.processo.titularRef === titularRef;
  return web || item.sessaoRef === sessaoRef;
}

@Injectable()
export class PrismaItemRepository implements ItemRepository {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ProcessoRepository)
    private readonly processos: ProcessoRepository,
  ) {}

  private readonly logger = new Logger(PrismaItemRepository.name);
  private schemaPronto = false;

  /** O deploy não aplica migrations: sem a tabela, não há registro. */
  async disponivel(): Promise<boolean> {
    if (this.schemaPronto) return true;
    try {
      const [linha] = await this.prisma.$queryRaw<{ pronto: boolean }[]>`
        SELECT EXISTS (SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'operacao' AND table_name = 'ConteudoProcesso'
            AND column_name = 'resultadoTriagem') AND EXISTS (
          SELECT 1 FROM information_schema.columns WHERE table_schema = 'operacao'
            AND table_name = 'VersaoRespostaProcesso' AND column_name = 'dicionario') AND EXISTS (
            SELECT 1 FROM information_schema.columns WHERE table_schema = 'operacao'
            AND table_name = 'PendenciaProcesso' AND column_name = 'complemento') AND EXISTS (
            SELECT 1 FROM information_schema.columns WHERE table_schema = 'operacao'
            AND table_name = 'VersaoRespostaProcesso' AND column_name = 'origem') AND EXISTS (
            SELECT 1 FROM information_schema.columns WHERE table_schema = 'operacao'
            AND table_name = 'ConteudoProcesso' AND column_name = 'vereditoConfirmado') AS pronto`;
      this.schemaPronto = linha?.pronto === true;
    } catch {
      return false;
    }
    return this.schemaPronto;
  }

  /** Idempotente por `operacaoId`: repetir a confirmação não duplica. */
  async registrar(novo: NovoItem): Promise<string> {
    if (
      novo.fluxo === 'solicitacao' &&
      [
        novo.tipo,
        novo.municipio,
        novo.relato,
        novo.medicamento,
        novo.contatoNome,
        novo.contatoTelefone,
      ].some((v) => !v?.trim())
    )
      throw new ApplicationError(
        422,
        'Preencha os dados da triagem e contato.',
      );
    const { categoria } = vinculos[novo.fluxo];
    const codigo =
      novo.fluxo === 'solicitacao'
        ? cenarios[novo.cenario ?? 'medicamento'].codigo
        : vinculos.manifestacao.codigo;
    const vinculo = await this.prisma.servicoCategoria.findFirst({
      where: { servico: { codigo }, categoriaCodigo: categoria },
    });
    if (!vinculo)
      throw new ApplicationError(422, 'Serviço indisponível no catálogo.');

    const { sessaoRef, tipo, municipio, relato } = novo;
    const conteudo = {
      sessaoRef,
      tipo,
      municipio,
      relato,
      medicamento: novo.medicamento,
      contatoNome: novo.contatoNome,
      contatoTelefone: novo.contatoTelefone,
      textoResposta: '',
    };
    const { protocolo } = await this.processos.abrir(
      {
        operacaoId: novo.operacaoId,
        servicoCategoriaId: vinculo.id,
        canal: 'CHATBOT',
        identificado: novo.identificado,
        titularRef: novo.titularRef,
        cpfStatus: novo.cpfStatus,
        modalidade:
          novo.fluxo !== 'manifestacao'
            ? undefined
            : novo.tipo === TIPO_DENUNCIA
              ? 'SIGILOSA'
              : 'IDENTIFICADA',
      },
      // Mesma transação: não sobra processo sem conteúdo.
      async (tx, processoId) => {
        const anterior = await tx.conteudoProcesso.findUnique({
          where: { processoId },
        });
        if (
          anterior &&
          Object.entries(conteudo).some(
            ([k, v]) =>
              k !== 'textoResposta' &&
              (anterior[k as keyof typeof anterior] ?? null) !== (v ?? null),
          )
        )
          throw new ApplicationError(
            409,
            'Operacao reutilizada com outro conteudo.',
          );
        const chave = `abertura:${novo.operacaoId}`;
        if (!(await tx.eventoAuditoria.findUnique({ where: { chave } })))
          await tx.eventoAuditoria.create({
            data: {
              chave,
              referenciaId: processoId,
              referenciaTipo:
                novo.fluxo === 'solicitacao' ? 'SOLICITACAO' : 'MANIFESTACAO',
              etapa: 'RECEPCAO',
              executorTipo: 'SISTEMA',
              resultado: 'CONCLUIDA',
            },
          });
        const item = await tx.conteudoProcesso.upsert({
          where: { processoId },
          create: { processoId, ...conteudo },
          update: {},
          include: incluirAtual,
        });
        if (anterior || item.processo.versoesResposta.length) return;
        const inicial = rascunho(1, item.textoResposta);
        const d = montarDicionario(item, inicial, new Date());
        if (!d.success) {
          await registrarErro(tx, item);
          return;
        }
        await tx.versaoRespostaProcesso.create({
          data: { processoId, ...inicial, dicionario: d.data },
        });
      },
    );
    return protocolo!;
  }

  async consultar(
    protocolo: string,
    sessaoRef: string,
    web = false,
    titularRef?: string,
  ) {
    if (!sessaoRef || !protocolo) return null;
    const item = await persistir(() =>
      this.prisma.$transaction(
        (tx) =>
          tx.conteudoProcesso.findFirst({
            where: { processo: { protocolo } },
            include: incluirAtual,
          }),
        { isolationLevel: 'RepeatableRead' },
      ),
    );
    if (!item || !podeAbrir(item, sessaoRef, web, titularRef)) return null;
    const p = item.processo;
    const publicada =
      resumir(item).situacao === situacoes.APROVADO
        ? p.versoesResposta[0]
        : null;
    const liberada =
      publicada &&
      textoPublicavel(
        item,
        minutaParaTexto(publicada.conteudo),
        publicada.justificativa,
      );
    if (
      web &&
      item.tipo === TIPO_DENUNCIA &&
      !liberada &&
      (p.situacao !== 'AGUARDANDO_COMPLEMENTO' || item.sessaoRef !== sessaoRef)
    )
      return null;
    const pendencias =
      p.situacao === 'AGUARDANDO_COMPLEMENTO' && item.sessaoRef === sessaoRef
        ? p.pendencias.flatMap((a) =>
            !a.resolvidaEm && a.orientacao
              ? [
                  a.orientacao +
                    '\nEnvie “complementar ' +
                    protocolo +
                    ' ' +
                    a.revisaoAbertura +
                    '” seguido da informação solicitada.',
                ]
              : [],
          )
        : [];
    return {
      protocolo,
      situacao:
        p.situacao === 'RESPONDIDO' && !liberada
          ? 'Em análise'
          : rotuloPublico[p.situacao],
      atualizadoEm: p.movimentacoes[0]?.registradaEm ?? p.abertoEm,
      pendencias,
      minuta_resposta: liberada ? minutaParaWhatsapp(publicada.conteudo) : null,
    };
  }

  async localizarParaDocumento(
    protocolo: string,
    sessaoRef: string,
    web = false,
    titularRef?: string,
  ) {
    if (!sessaoRef || !protocolo) return null;
    const item = await persistir(() =>
      this.prisma.conteudoProcesso.findFirst({
        where: { processo: { protocolo } },
        select: {
          sessaoRef: true,
          tipo: true,
          processoId: true,
          vereditoConfirmado: true,
          processo: {
            select: {
              modalidade: true,
              titularRef: true,
              situacao: true,
              servicoCategoria: {
                select: {
                  categoriaCodigo: true,
                  servico: { select: { codigo: true } },
                },
              },
            },
          },
        },
      }),
    );
    if (!item || !podeAbrir(item, sessaoRef, web, titularRef)) return null;
    const p = item.processo;
    return {
      processoId: item.processoId,
      aceitaDocumento:
        p.servicoCategoria.categoriaCodigo === 'SOLICITACOES' &&
        !!cenarioDoServico(p.servicoCategoria.servico.codigo),
      aberto:
        SITUACOES_ABERTAS.includes(p.situacao) && !item.vereditoConfirmado,
    };
  }

  /**
   * Documento de apoio enviado depois do registro: o pré-veredito é refeito sem o motivo h (SES04: sai de
   * retido). O que já foi gerado é descartado e o relógio (ou `gerar`) o refaz com o anexo. Auditado.
   */
  async documentoDeApoioRecebido(
    id: string,
    sessaoRef: string,
    desde: number,
    executorRef: string,
  ): Promise<string[] | 'fechado'> {
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM operacao."Processo" WHERE id = ${id}::uuid FOR UPDATE`;
        const item = await tx.conteudoProcesso.findUnique({
          where: { processoId: id },
          include: incluirAtual,
        });
        const ultima = item?.processo.versoesResposta[0];
        if (!item || !ultima) return [];
        // Reconferido já com a trava: o pedido pode ter sido confirmado ou encerrado depois do CPF.
        if (
          item.vereditoConfirmado ||
          !SITUACOES_ABERTAS.includes(item.processo.situacao)
        )
          return 'fechado';
        // Só a imagem recebida no complemento: a solta da coleta anterior fica de fora.
        const soltos = await tx.anexo.findMany({
          where: {
            sessaoRef,
            processoId: null,
            excluidoEm: null,
            tipo: 'IMAGEM',
            recebidoEm: { gte: new Date(desde) },
          },
          select: { id: true },
        });
        if (!soltos.length) return [];
        const anexoIds = soltos.map((a) => a.id);
        await tx.anexo.updateMany({
          where: { id: { in: anexoIds } },
          data: { processoId: id },
        });
        const d =
          ultima.dicionario != null ? lerDicionario(item, ultima) : null;
        const refeito = !!d?.pre_veredito;
        if (d?.pre_veredito) {
          const { pre_veredito: _anterior, ...resto } = d;
          await tx.versaoRespostaProcesso.update({
            where: { id: ultima.id },
            data: { dicionario: resto },
          });
          await tx.conteudoProcesso.update({
            where: { processoId: id },
            data: {
              preVereditoTentativas: 0,
              preVereditoErro: null,
              preVereditoProximaEm: null,
            },
          });
        }
        await tx.eventoAuditoria.create({
          data: {
            chave: `documento-apoio:${id}:${anexoIds.join(',')}`,
            referenciaId: id,
            referenciaTipo: 'SOLICITACAO',
            etapa: 'RECEPCAO',
            executorTipo: 'SISTEMA',
            resultado: 'CONCLUIDA',
            decisao: 'DOCUMENTO_DE_APOIO_ANEXADO',
            detalhe: {
              origem: executorRef,
              anexos: anexoIds.length,
              preVereditoRefeito: refeito,
            },
          },
        });
        return anexoIds;
      }),
    );
  }

  async fontes(id: string, busca: string) {
    const item = await this.exigir(id);
    return persistir(() =>
      buscarFontes(
        this.prisma,
        item.processo.servicoCategoria.servicoId,
        busca,
      ),
    );
  }

  async pedirComplemento(
    id: string,
    versao: number,
    orientacao: string,
    autor: string,
  ) {
    await this.mudarPendencia(id, {
      autor,
      versao,
      orientacao: orientacao.trim(),
    });
    return this.detalhar(id);
  }

  async complementar(
    protocolo: string,
    sessao: string,
    revisao: number,
    resposta: string,
  ) {
    if (
      !sessao ||
      !resposta.trim() ||
      resposta.length > 2000 ||
      resposta.includes('\0')
    )
      return false;
    const origem = await persistir(() =>
      this.prisma.conteudoProcesso.findFirst({
        where: { sessaoRef: sessao, processo: { protocolo } },
        select: { processoId: true },
      }),
    );
    if (!origem) return false;
    return this.mudarPendencia(origem.processoId, {
      sessao,
      revisao,
      resposta: resposta.trim(),
    });
  }

  private async mudarPendencia(
    id: string,
    acao:
      | { autor: string; versao: number; orientacao: string }
      | { sessao: string; revisao: number; resposta: string },
  ) {
    const resultado = await persistir(() =>
      this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM operacao."Processo" WHERE id = ${id}::uuid FOR UPDATE`;
        const item = await tx.conteudoProcesso.findUniqueOrThrow({
          where: { processoId: id },
          include: incluirAtual,
        });
        const processo = item.processo;
        const ultima = processo.versoesResposta[0];
        if (!processo.protocolo || processo.modalidade === 'ANONIMA')
          throw new ApplicationError(422, 'Item sem protocolo.');
        const salvo =
          ultima?.dicionario != null ? lerDicionario(item, ultima) : null;
        if (ultima?.dicionario != null && !salvo) {
          await registrarErro(tx, item);
          return null;
        }
        const agora = new Date();
        const pedir = 'autor' in acao;
        const responsavelRef = pedir ? acao.autor : undefined;
        const origem = pedir ? 'SERVIDOR' : 'SISTEMA';
        const motivo = pedir
          ? 'COMPLEMENTO_SOLICITADO'
          : 'COMPLEMENTO_RECEBIDO';
        let atual = processo;
        const mover = async (
          situacaoNova: typeof processo.situacao,
          resolver?: string,
        ) => {
          const dados = {
            processoId: id,
            revisaoEsperada: atual.revisao,
            evento: 'MUDANCA_SITUACAO' as const,
            situacaoNova,
            origem,
            responsavelRef,
            motivo,
            pendencias:
              situacaoNova === 'AGUARDANDO_COMPLEMENTO'
                ? [{ tipo: 'DADO_AUSENTE' as const, campo: 'complemento' }]
                : [],
            pendenciasResolvidasIds: resolver ? [resolver] : [],
          } as const;
          const mov = proximaMovimentacao(atual, dados, agora);
          await atualizarPendencias(tx, atual, dados, agora);
          const revisao = atual.revisao + 1;
          await tx.movimentacaoProcesso.create({
            data: {
              processoId: id,
              revisao,
              evento: mov.evento,
              situacaoAnterior: atual.situacao,
              situacaoNova,
              origem,
              responsavelRef,
              motivo,
              registradaEm: agora,
            },
          });
          atual = { ...atual, revisao, situacao: situacaoNova };
        };
        if (pedir) {
          if (item.versao !== acao.versao)
            throw new ApplicationError(409, 'Recarregue o item.');
          if (
            !acao.autor ||
            acao.orientacao.length < 5 ||
            !textoPublicavel(item, acao.orientacao)
          )
            throw new ApplicationError(
              422,
              'Informe uma orientação pública sem dados pessoais.',
            );
          if (
            !['RECEBIDO', 'EM_TRIAGEM', 'EM_ANALISE', 'EM_CORRECAO'].includes(
              atual.situacao,
            )
          )
            throw new ApplicationError(
              422,
              'Não é possível solicitar complemento nesta situação.',
            );
          if (processo.situacao === 'RECEBIDO') await mover('EM_TRIAGEM');
          if (processo.situacao === 'EM_CORRECAO') await mover('EM_ANALISE');
          await mover('AGUARDANDO_COMPLEMENTO');
          await tx.pendenciaProcesso.updateMany({
            where: {
              processoId: id,
              revisaoAbertura: atual.revisao,
              campo: 'complemento',
            },
            data: { orientacao: acao.orientacao },
          });
        } else {
          if (item.sessaoRef !== acao.sessao) return false;
          const pendencia = processo.pendencias.find(
            (p) => p.revisaoAbertura === acao.revisao && p.orientacao,
          );
          if (!pendencia) return false;
          if (pendencia.resolvidaEm)
            return pendencia.complemento === acao.resposta;
          if (processo.situacao !== 'AGUARDANDO_COMPLEMENTO') return false;
          await mover('EM_ANALISE', pendencia.id);
          await tx.pendenciaProcesso.update({
            where: { id: pendencia.id },
            data: { complemento: acao.resposta },
          });
        }
        await tx.processo.update({
          where: { id },
          data: { situacao: atual.situacao, revisao: atual.revisao },
        });
        const novo = await tx.conteudoProcesso.update({
          where: { processoId: id },
          data: {
            versao: { increment: 1 },
            textoResposta: ultima?.decisao ? '' : item.textoResposta,
            // Complemento recebido: o veredito confirmado perde a validade e
            // o pré-veredito é refeito (a versão anterior fica no histórico).
            ...(pedir
              ? {}
              : {
                  vereditoConfirmado: null,
                  vereditoConfirmadoPor: null,
                  vereditoConfirmadoEm: null,
                  vereditoConfirmadoFrase: null,
                  vereditoConfirmadoSobre: null,
                  vereditoAnalise: null,
                  preVereditoTentativas: 0,
                  preVereditoProximaEm: null,
                  preVereditoErro: null,
                }),
          },
          include: incluirAtual,
        });
        const r = rascunho((ultima?.numero ?? 0) + 1, novo.textoResposta);
        const d = montarDicionario(
          novo,
          r,
          agora,
          ultima?.decisao ? [] : salvo?.fontes,
          // O complemento do cidadão refaz o pré-veredito; o pedido do gestor não.
          pedir ? (salvo?.pre_veredito ?? null) : null,
        );
        if (!d.success) {
          await registrarErro(tx, novo);
          return null;
        }
        await tx.versaoRespostaProcesso.create({
          data: { processoId: id, ...r, dicionario: d.data },
        });
        await tx.eventoAuditoria.create({
          data: {
            chave: 'complemento:' + id + ':' + atual.revisao,
            referenciaId: id,
            referenciaTipo:
              processo.servicoCategoria.categoriaCodigo === 'SOLICITACOES'
                ? 'SOLICITACAO'
                : 'MANIFESTACAO',
            etapa: pedir ? 'REVISAO_HUMANA' : 'RECEPCAO',
            executorTipo: origem,
            executorRef: responsavelRef,
            resultado: 'CONCLUIDA',
            decisao: motivo,
          },
        });
        return true;
      }),
    );
    if (resultado === null)
      throw new ApplicationError(422, 'DICIONARIO_INVALIDO');
    return resultado;
  }

  async listar() {
    const itens = await persistir(() =>
      this.prisma.conteudoProcesso.findMany({
        include: incluirAtual,
        orderBy: { processo: { abertoEm: 'desc' } },
      }),
    );
    return itens.map(resumir);
  }

  async detalhar(id: string) {
    const item = await this.exigir(id);
    const versoes = item.processo.versoesResposta;
    const ultima = versoes[0];
    // A revisão de um rascunho precisa mostrar também pendências abertas
    // depois da coleta. Uma decisão concluída preserva o retrato daquela data.
    const salvo =
      ultima?.dicionario != null ? lerDicionario(item, ultima) : null;
    const invalido = ultima?.dicionario != null && !salvo;
    let dicionario = salvo;
    if (!invalido && (!salvo || !ultima?.decisao)) {
      const temDecisao = ['RESPONDIDO', 'APROVADO', 'EM_CORRECAO'].includes(
        item.processo.situacao,
      );
      const resposta =
        temDecisao && ultima?.decisao
          ? ultima
          : rascunho(ultima?.numero ?? 1, item.textoResposta);
      dicionario =
        montarDicionario(
          item,
          resposta,
          ultima?.criadaEm ?? item.processo.abertoEm,
          salvo?.fontes,
          salvo?.pre_veredito ?? null,
        ).data ?? null;
    }
    const revisores = await persistir(() =>
      this.prisma.user.findMany({
        where: { id: { in: versoes.flatMap((v) => v.revisorRef ?? []) } },
        select: { id: true, nome: true },
      }),
    );
    const chaveDoCenario =
      cenarioDoServico(item.processo.servicoCategoria.servico.codigo) ??
      'medicamento';
    const { detalhe } = cenarios[chaveDoCenario];
    const indicacao = rotuloDaIndicacao(chaveDoCenario);
    const encaminhamentoAnexado = await persistir(() =>
      encaminhamentoDoProcesso(
        this.prisma,
        id,
        item.processo.servicoCategoria.servico.codigo,
      ),
    );
    const documentoApoioAnexado = await persistir(() =>
      documentoDeApoioDoProcesso(
        this.prisma,
        id,
        item.processo.servicoCategoria.servico.codigo,
      ),
    );
    const pre = dicionario?.pre_veredito ?? null;
    const confirmador = item.vereditoConfirmadoPor
      ? await persistir(() =>
          this.prisma.user.findUnique({
            where: { id: item.vereditoConfirmadoPor! },
            select: { nome: true },
          }),
        )
      : null;
    return {
      ...resumir(item),
      dicionario,
      preVeredito: pre?.sugestao ?? null,
      analise: pre?.analise ?? null,
      fontes:
        pre?.fontes.map((f) => ({
          documentoId: f.documento_id,
          titulo: f.titulo,
          esfera: f.esfera,
        })) ?? [],
      informacoesIncompletas: pre?.informacoes_incompletas ?? false,
      motivosIncompletos: pre?.motivos_incompletos ?? [],
      motivosIncompletosTexto: (pre?.motivos_incompletos ?? []).map(
        (m) => rotulosDosMotivos[m],
      ),
      encaminhamentoAnexado,
      documentoApoioAnexado,
      avisoSemEncaminhamento:
        encaminhamentoAnexado === false ? AVISO_SEM_ENCAMINHAMENTO : null,
      preVereditoPendente:
        !pre &&
        !!dicionario &&
        item.preVereditoTentativas < MAX_TENTATIVAS &&
        !!item.processo.protocolo,
      confirmacao:
        item.vereditoConfirmado && item.vereditoConfirmadoEm
          ? {
              veredito: item.vereditoConfirmado as Veredito,
              analise: item.vereditoAnalise,
              justificativa: item.vereditoJustificativa,
              confirmadoPor: confirmador?.nome ?? null,
              confirmadoEm: item.vereditoConfirmadoEm,
            }
          : null,
      versoes: versoes.map((v) => ({
        numero: v.numero,
        dicionario: lerDicionario(item, v),
      })),
      complementos: item.processo.pendencias.flatMap((p) =>
        p.orientacao
          ? [
              {
                orientacao: p.orientacao,
                resposta: p.complemento,
                data: p.resolvidaEm,
              },
            ]
          : [],
      ),
      relato: item.relato,
      historico: (await this.processos.buscar(id))?.movimentacoes ?? [],
      rotulos: { detalhe, indicacao },
      justificativaTriagem:
        item.resultadoTriagem === 'NAO_VIAVEL'
          ? (versoes[0]?.justificativa ?? item.vereditoJustificativa)
          : null,
      classificacao: item.classificacao,
      classificacaoSugerida: item.classificacaoSugerida,
      historicoClassificacao: item.historicoClassificacao,
      orgaoSugerido: item.orgaoSugerido,
      encaminhamentos: item.encaminhamentos,
      // Só no detalhe, para o servidor autenticado (P-27).
      medicamento: item.medicamento,
      contatoNome: item.contatoNome,
      contatoTelefone: item.contatoTelefone,
      textoResposta: item.textoResposta,
      versao: item.versao,
      decisoes: versoes
        .filter((v) => v.decisao)
        .map((v) => ({
          numero: v.numero,
          decisao: v.decisao,
          autor: revisores.find((r) => r.id === v.revisorRef)?.nome ?? null,
          decididaEm: v.decididaEm,
          justificativa: v.justificativa,
        })),
    };
  }

  async salvarTexto(
    id: string,
    versao: number,
    texto: string,
    autor: string,
    trechos?: string[],
  ) {
    await this.gravar(id, versao, texto, autor, undefined, trechos);
    return this.detalhar(id);
  }
  async decidir(id: string, dados: Decisao, autor: string) {
    await this.gravar(id, dados.versao, dados.texto, autor, dados);
    return this.detalhar(id);
  }
  async dadosPreVeredito(id: string): Promise<DadosPreVeredito | null> {
    const item = await this.exigir(id);
    const p = item.processo;
    const ultima = p.versoesResposta[0];
    const d = ultima?.dicionario != null ? lerDicionario(item, ultima) : null;
    const refazer =
      d?.pre_veredito?.sugestao === null &&
      item.preVereditoTentativas < MAX_TENTATIVAS;
    if (
      !p.protocolo ||
      !d ||
      (d.pre_veredito && !refazer) ||
      ![
        'RECEBIDO',
        'EM_TRIAGEM',
        'EM_ANALISE',
        'EM_REVISAO',
        'EM_CORRECAO',
      ].includes(p.situacao)
    )
      return null;
    const solicitacao = p.servicoCategoria.categoriaCodigo === 'SOLICITACOES';
    const cenario =
      cenarios[
        cenarioDoServico(p.servicoCategoria.servico.codigo) ?? 'medicamento'
      ];
    return {
      denuncia: item.tipo === TIPO_DENUNCIA,
      solicitacao,
      servicoCodigo: p.servicoCategoria.servico.codigo,
      rotulo: solicitacao ? cenario.rotulo : 'Manifestação',
      detalhe: solicitacao ? item.medicamento : null,
      indicacao: solicitacao ? item.tipo : null,
      exigeEncaminhamento: exigeEncaminhamento(
        cenarioDoServico(p.servicoCategoria.servico.codigo) ?? 'medicamento',
      ),
      encaminhamento: solicitacao
        ? await persistir(() =>
            documentoDeApoioDoProcesso(
              this.prisma,
              id,
              p.servicoCategoria.servico.codigo,
            ),
          )
        : null,
    };
  }

  documentosDoAcervo(ids: string[]) {
    return persistir(() =>
      this.prisma.documento.findMany({
        where: { id: { in: ids } },
        select: { id: true, tags: true, autor: true },
      }),
    );
  }

  async pendentesPreVeredito(limite: number) {
    const linhas = await persistir(
      () => this.prisma.$queryRaw<{ id: string }[]>`
        SELECT c."processoId" AS id
        FROM operacao."ConteudoProcesso" c
        JOIN operacao."Processo" p ON p.id = c."processoId"
        JOIN LATERAL (
          SELECT v.dicionario FROM operacao."VersaoRespostaProcesso" v
          WHERE v."processoId" = c."processoId" ORDER BY v.numero DESC LIMIT 1
        ) v ON true
        WHERE p.protocolo IS NOT NULL
          AND p.situacao IN ('RECEBIDO','EM_TRIAGEM','EM_ANALISE','EM_REVISAO','EM_CORRECAO')
          AND v.dicionario IS NOT NULL
          AND (
            v.dicionario->'pre_veredito' IS NULL
            OR v.dicionario->'pre_veredito' = 'null'::jsonb
            OR (v.dicionario->'pre_veredito'->>'sugestao' IS NULL)
          )
          -- SES04 retida (motivo g) só volta à fila quando houver anexo de encaminhamento (o motivo h não retém).
          AND NOT (
            COALESCE(v.dicionario->'pre_veredito'->'motivos_incompletos' @> '["g"]'::jsonb, false)
            AND NOT EXISTS (
              SELECT 1 FROM operacao."Anexo" a
              WHERE a."processoId" = p.id AND a."excluidoEm" IS NULL AND a.tipo = 'IMAGEM'
            )
          )
          AND c."preVereditoTentativas" < ${MAX_TENTATIVAS}
          AND (c."preVereditoProximaEm" IS NULL OR c."preVereditoProximaEm" <= now())
        ORDER BY p."abertoEm" LIMIT ${limite}`,
    );
    return linhas.map((l) => l.id);
  }

  async gravarPreVeredito(
    id: string,
    pre: PreVeredito,
    falha: boolean,
    agora: Date,
  ) {
    await persistir(() =>
      this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM operacao."Processo" WHERE id = ${id}::uuid FOR UPDATE`;
        const item = await tx.conteudoProcesso.findUnique({
          where: { processoId: id },
          include: incluirAtual,
        });
        const ultima = item?.processo.versoesResposta[0];
        if (
          !item ||
          !ultima ||
          item.preVereditoTentativas >= MAX_TENTATIVAS + 1
        )
          return;
        // Rascunho da IA só em versão 1 ainda vazia, sem origem nem decisão.
        const texto =
          !falha &&
          ultima.numero === 1 &&
          !ultima.conteudo.trim() &&
          !ultima.origem &&
          !ultima.decisao &&
          !item.textoResposta.trim()
            ? rascunhoIa(pre, {
                solicitacao:
                  item.processo.servicoCategoria.categoriaCodigo ===
                  'SOLICITACOES',
                denuncia: item.tipo === TIPO_DENUNCIA,
              })
            : null;
        const atual = texto ? { ...ultima, conteudo: texto } : ultima;
        const base =
          ultima.dicionario != null ? lerDicionario(item, ultima) : null;
        // Outro processo já gerou um pré-veredito concluído enquanto este esperava a trava: não sobrescreve.
        if (base?.pre_veredito && base.pre_veredito.sugestao !== null) return;
        const completo = dicionarioSchema.safeParse(
          base
            ? {
                ...base,
                pre_veredito: pre,
                ...(texto && { minuta_resposta: texto }),
              }
            : montarDicionario(item, atual, ultima.criadaEm, [], pre).data,
        );
        if (!completo.success) {
          // Sem conteúdo do item: só o aviso de que o esquema recusou a saída.
          this.logger.error('Dicionário recusado pelo esquema (pré-veredito).');
          return;
        }
        const tentativas = item.preVereditoTentativas + (falha ? 1 : 0);
        await tx.versaoRespostaProcesso.update({
          where: { id: ultima.id },
          data: {
            dicionario: completo.data,
            ...(texto && { conteudo: texto, origem: 'IA' as const }),
          },
        });
        if (texto)
          await tx.conteudoProcesso.update({
            where: { processoId: id },
            data: { textoResposta: texto },
          });
        await tx.conteudoProcesso.update({
          where: { processoId: id },
          data: falha
            ? {
                preVereditoTentativas: tentativas,
                preVereditoErro: 'FALHA_PRE_VEREDITO',
                preVereditoProximaEm: new Date(
                  agora.getTime() + 2 ** tentativas * 60_000,
                ),
              }
            : { preVereditoErro: null, preVereditoProximaEm: null },
        });
        const chaveOk = `previeredito:${id}:${ultima.numero}:${tentativas}:ok`;
        await tx.eventoAuditoria.create({
          data: {
            // Retido (sem veredito e sem falha): a chave leva a hora, porque o item é refeito quando o anexo chega.
            // Refeito depois do documento de apoio (complemento): o `ok` anterior existe, então também leva a hora.
            chave: falha
              ? `previeredito:${id}:${ultima.numero}:${tentativas}:f`
              : pre.sugestao === null
                ? `previeredito:${id}:${ultima.numero}:${tentativas}:ret${agora.getTime()}`
                : (await tx.eventoAuditoria.findUnique({
                      where: { chave: chaveOk },
                      select: { id: true },
                    }))
                  ? `${chaveOk}${agora.getTime()}`
                  : chaveOk,
            referenciaId: id,
            referenciaTipo:
              item.processo.servicoCategoria.categoriaCodigo === 'SOLICITACOES'
                ? 'SOLICITACAO'
                : 'MANIFESTACAO',
            etapa: 'VERIFICACAO_REGRAS',
            executorTipo: 'SISTEMA',
            resultado: falha ? 'FALHOU' : 'CONCLUIDA',
            codigoErro: falha ? 'FALHA_PRE_VEREDITO' : undefined,
            decisao: pre.sugestao ?? undefined,
            detalhe: {
              origem: pre.origem,
              informacoesIncompletas: pre.informacoes_incompletas,
              motivos: pre.motivos_incompletos,
            },
          },
        });
      }),
    );
  }

  async confirmarVeredito(id: string, dados: ConfirmarVeredito, autor: string) {
    await persistir(() =>
      this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM operacao."Processo" WHERE id = ${id}::uuid FOR UPDATE`;
        const item = await tx.conteudoProcesso.findUnique({
          where: { processoId: id },
          include: incluirAtual,
        });
        if (!item) throw new ApplicationError(404, 'Item ausente.');
        if (item.versao !== dados.versao)
          throw new ApplicationError(409, 'Recarregue o item.');
        const p = item.processo;
        if (
          !p.protocolo ||
          p.modalidade === 'ANONIMA' ||
          ![
            'RECEBIDO',
            'EM_TRIAGEM',
            'EM_ANALISE',
            'EM_REVISAO',
            'EM_CORRECAO',
          ].includes(p.situacao)
        )
          throw new ApplicationError(
            422,
            'O veredito só pode ser confirmado em item aberto para análise. Em item aprovado vale a reabertura ou a correção.',
          );
        if (dados.veredito === 'NAO_VIAVEL' && !dados.justificativa?.trim())
          throw new ApplicationError(422, 'Informe justificativa.');
        // SES04: sem encaminhamento anexado, "confirmo aptidão" não vale.
        if (
          dados.veredito === 'VIAVEL' &&
          (await encaminhamentoDoProcesso(
            tx,
            id,
            p.servicoCategoria.servico.codigo,
          )) === false
        )
          throw new ApplicationError(422, SEM_ENCAMINHAMENTO_VIAVEL);
        const ultima = p.versoesResposta[0];
        const pre =
          ultima?.dicionario != null
            ? (lerDicionario(item, ultima)?.pre_veredito ?? null)
            : null;
        if (
          !pre &&
          ultima?.dicionario != null &&
          item.preVereditoTentativas < MAX_TENTATIVAS
        )
          throw new ApplicationError(
            422,
            'O pré-veredito ainda está sendo gerado. Aguarde alguns instantes e tente de novo.',
          );
        const analise = dados.analise?.trim() || null;
        const agora = new Date();
        await tx.conteudoProcesso.update({
          where: { processoId: id },
          data: {
            versao: { increment: 1 },
            vereditoConfirmado: dados.veredito,
            vereditoConfirmadoPor: autor,
            vereditoConfirmadoEm: agora,
            vereditoConfirmadoFrase: dados.frase,
            vereditoConfirmadoSobre: ultima?.numero ?? null,
            vereditoAnalise: analise,
            vereditoJustificativa: dados.justificativa?.trim() || null,
          },
        });
        const incompleto = pre?.informacoes_incompletas ?? false;
        await tx.eventoAuditoria.create({
          data: {
            chave: `veredito:${id}:${dados.versao}`,
            referenciaId: id,
            referenciaTipo:
              p.servicoCategoria.categoriaCodigo === 'SOLICITACOES'
                ? 'SOLICITACAO'
                : 'MANIFESTACAO',
            etapa: 'REVISAO_HUMANA',
            executorTipo: 'SERVIDOR',
            executorRef: autor,
            resultado: 'CONCLUIDA',
            decisao: incompleto
              ? 'VEREDITO_CONFIRMADO_INFORMACAO_INCOMPLETA'
              : 'VEREDITO_CONFIRMADO',
            // Sem relato, nome, telefone nem texto da minuta.
            detalhe: {
              versaoPreVeredito: ultima?.numero ?? null,
              vereditoSugeridoIa: pre?.sugestao ?? null,
              vereditoConfirmado: dados.veredito,
              alterouVeredito: (pre?.sugestao ?? null) !== dados.veredito,
              alterouAnalise: analise !== null && analise !== pre?.analise,
              flagAtiva: incompleto,
              motivos: pre?.motivos_incompletos ?? [],
              confirmadoComInformacaoIncompleta: incompleto,
              fraseNormalizada: dados.frase,
            },
          },
        });
      }),
    );
    return this.detalhar(id);
  }

  async salvarMinuta(id: string, versao: number, texto: string, autor: string) {
    await this.gravar(id, versao, texto, autor, undefined, undefined, {
      validar: true,
    });
    return this.ultimaVersaoMinuta(id);
  }
  async restaurarOriginal(id: string, versao: number, autor: string) {
    await this.gravar(id, versao, '', autor, undefined, undefined, {
      restaurar: true,
    });
    return this.ultimaVersaoMinuta(id);
  }
  async versoesMinuta(id: string): Promise<VersaoMinutaResumo[]> {
    const versoes = await this.versoes(id);
    return versoes.map(({ conteudo: _conteudo, ...resumo }) => resumo);
  }
  async versaoMinuta(id: string, numero: number): Promise<VersaoMinuta> {
    const versao = (await this.versoes(id)).find((v) => v.numero === numero);
    if (!versao) throw new ApplicationError(404, 'Versão ausente.');
    return versao;
  }
  private async ultimaVersaoMinuta(id: string) {
    const [ultima] = await this.versoes(id);
    const item = await persistir(() =>
      this.prisma.conteudoProcesso.findUniqueOrThrow({
        where: { processoId: id },
        select: { versao: true },
      }),
    );
    if (!ultima) throw new ApplicationError(404, 'Versão ausente.');
    return { ...ultima, itemVersao: item.versao };
  }
  /** Da mais nova para a mais antiga. */
  private async versoes(id: string): Promise<VersaoMinuta[]> {
    await this.exigir(id);
    const linhas = await persistir(() =>
      this.prisma.versaoRespostaProcesso.findMany({
        where: { processoId: id },
        orderBy: { numero: 'desc' },
      }),
    );
    const autores = await persistir(() =>
      this.prisma.user.findMany({
        where: { id: { in: linhas.flatMap((v) => v.autorRef ?? []) } },
        select: { id: true, nome: true },
      }),
    );
    return linhas.map((v) => ({
      numero: v.numero,
      autor: autores.find((a) => a.id === v.autorRef)?.nome ?? null,
      origem: v.origem,
      criadaEm: v.criadaEm,
      decisao: v.decisao,
      publicadaEm: v.publicadaEm,
      conteudo: v.conteudo,
    }));
  }
  private async gravar(
    id: string,
    versao: number,
    bruto: string,
    autor: string,
    dados?: Decisao,
    trechos = dados?.trechos,
    opcoes: { validar?: boolean; restaurar?: boolean } = {},
  ) {
    let texto = sanitizarMinuta(bruto);
    if (minutaParaTexto(texto).length > LIMITE_MINUTA)
      throw new ApplicationError(
        422,
        `O texto passa de ${LIMITE_MINUTA.toLocaleString('pt-BR')} caracteres.`,
      );
    const valido = await persistir(() =>
      this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM operacao."Processo" WHERE id = ${id}::uuid FOR UPDATE`;
        const item = await tx.conteudoProcesso.findUnique({
          where: { processoId: id },
          include: incluirAtual,
        });
        if (!item) throw new ApplicationError(404, 'Item ausente.');
        if (item.versao !== versao)
          throw new ApplicationError(409, 'Recarregue o item.');
        if (!autor?.trim())
          throw new ApplicationError(422, 'Informe o responsável.');
        if (item.processo.situacao === 'ERRO_PROCESSAMENTO')
          throw new ApplicationError(
            422,
            'Resolva o erro de processamento antes da revisão.',
          );
        const ultima = item.processo.versoesResposta[0];
        if (
          !item.processo.protocolo ||
          item.processo.modalidade === 'ANONIMA' ||
          item.processo.situacao === 'AGUARDANDO_COMPLEMENTO' ||
          item.processo.situacao === 'ENCERRADO'
        )
          throw new ApplicationError(
            422,
            'Revisão indisponível para este item.',
          );
        if (opcoes.restaurar) {
          const original = await tx.versaoRespostaProcesso.findFirst({
            where: { processoId: id, origem: 'IA', NOT: { conteudo: '' } },
            orderBy: { numero: 'asc' },
          });
          if (!original)
            throw new ApplicationError(
              422,
              'Este item não tem texto original da IA.',
            );
          texto = original.conteudo;
        }
        if (
          opcoes.validar &&
          !textoPublicavel(item, minutaParaTexto(texto), null)
        )
          throw new ApplicationError(
            422,
            'Revise o texto: remova e-mail, telefone, nomes, trechos do relato, promessa de atendimento, "apto" ou "inapto" e orientação clínica.',
          );
        const anteriores = ultima?.dicionario
          ? (lerDicionario(item, ultima)?.fontes.map((f) => f.trecho_ref) ?? [])
          : [];
        const refs = trechos ?? anteriores;
        const mudouFontes = JSON.stringify(anteriores) !== JSON.stringify(refs);
        const alterou =
          mudouFontes || texto.trim() !== item.textoResposta.trim();
        if (!dados && !alterou) return true;
        if (
          dados &&
          ['APROVADO', 'RESPONDIDO'].includes(item.processo.situacao)
        )
          throw new ApplicationError(
            422,
            'Salve uma nova minuta antes de revisar novamente.',
          );
        const solicitacao =
          item.processo.servicoCategoria.categoriaCodigo === 'SOLICITACOES';
        if (dados?.resultadoTriagem && !solicitacao)
          throw new ApplicationError(
            422,
            'Viabilidade exclusiva de solicitacao.',
          );
        if (
          dados &&
          solicitacao &&
          (dados.decisao !== 'APROVADA' || !dados.resultadoTriagem)
        )
          throw new ApplicationError(422, 'Informe viabilidade.');
        // A justificativa dada na confirmação vale na aprovação: pedida uma vez só.
        const justificativa =
          dados?.justificativa?.trim() ||
          (dados?.resultadoTriagem === 'NAO_VIAVEL' &&
          item.vereditoConfirmado === 'NAO_VIAVEL'
            ? item.vereditoJustificativa?.trim()
            : '') ||
          '';
        if (
          dados &&
          (dados.resultadoTriagem === 'NAO_VIAVEL' ||
            (!solicitacao && dados.decisao !== 'APROVADA')) &&
          !justificativa
        )
          throw new ApplicationError(422, 'Informe justificativa.');
        if (
          dados &&
          (solicitacao || dados.decisao === 'APROVADA') &&
          !texto.trim()
        )
          throw new ApplicationError(422, 'Informe a resposta.');
        const agora = new Date();
        const aprovar = dados?.decisao === 'APROVADA';
        if (
          aprovar &&
          !textoPublicavel(item, minutaParaTexto(texto), justificativa)
        )
          throw new ApplicationError(
            422,
            'Revise a resposta pública. Remova dados pessoais, relato, justificativa, veredito oficial ou promessa de atendimento.',
          );
        if (
          aprovar &&
          solicitacao &&
          (!item.vereditoConfirmado ||
            item.vereditoConfirmado !== dados?.resultadoTriagem)
        )
          throw new ApplicationError(
            422,
            'Confirme o veredito digitando a frase antes de aprovar a resposta.',
          );
        // Mesma regra na aprovação, caso o anexo tenha sido apagado depois da confirmação.
        if (
          aprovar &&
          solicitacao &&
          dados?.resultadoTriagem === 'VIAVEL' &&
          (await encaminhamentoDoProcesso(
            tx,
            id,
            item.processo.servicoCategoria.servico.codigo,
          )) === false
        )
          throw new ApplicationError(422, SEM_ENCAMINHAMENTO_VIAVEL);
        const fontes = await validarFontes(
          tx,
          item.processo.servicoCategoria.servicoId,
          refs,
        );
        const mesmaMinuta =
          ultima &&
          !ultima.decisao &&
          !mudouFontes &&
          ultima.conteudo === texto.trim();
        const numero = mesmaMinuta ? ultima.numero : (ultima?.numero ?? 0) + 1;
        const resposta = {
          numero,
          conteudo: texto.trim(),
          decisao: dados?.decisao ?? null,
          revisorRef: dados ? autor : null,
          justificativa: justificativa || null,
          decididaEm: dados ? agora : null,
        };
        const resultadoTriagem = dados?.resultadoTriagem ?? null;
        const destino = dados
          ? aprovar
            ? 'RESPONDIDO'
            : 'EM_CORRECAO'
          : [
                'RECEBIDO',
                'EM_TRIAGEM',
                'RESPONDIDO',
                'APROVADO',
                'EM_CORRECAO',
              ].includes(item.processo.situacao)
            ? 'EM_ANALISE'
            : item.processo.situacao;
        const d = montarDicionario(
          {
            ...item,
            resultadoTriagem,
            processo: { ...item.processo, situacao: destino },
          },
          resposta,
          agora,
          fontes,
          ultima?.dicionario
            ? (lerDicionario(item, ultima)?.pre_veredito ?? null)
            : null,
        );
        if (
          !d.success ||
          (ultima?.dicionario != null && !lerDicionario(item, ultima))
        ) {
          await registrarErro(tx, item);
          return false;
        }
        let { revisao, situacao } = item.processo;
        const mover = async (nova: typeof situacao) => {
          const movimento = proximaMovimentacao(
            { ...item.processo, revisao, situacao },
            {
              processoId: id,
              revisaoEsperada: revisao,
              evento: 'MUDANCA_SITUACAO',
              situacaoNova: nova,
              origem: 'SERVIDOR',
              responsavelRef: autor,
              motivo: 'REVISAO_RESPOSTA',
            },
            new Date(),
          );
          await tx.movimentacaoProcesso.create({
            data: {
              processoId: id,
              revisao: ++revisao,
              evento: movimento.evento,
              motivo: 'REVISAO_RESPOSTA',
              situacaoAnterior: situacao,
              situacaoNova: nova,
              origem: 'SERVIDOR',
              responsavelRef: autor,
            },
          });
          situacao = nova;
        };
        if (situacao === 'RECEBIDO') await mover('EM_TRIAGEM');
        if (dados) {
          if (situacao !== 'EM_REVISAO') {
            if (situacao !== 'EM_ANALISE') await mover('EM_ANALISE');
            await mover('EM_REVISAO');
          }
          await mover(aprovar ? 'APROVADO' : 'EM_CORRECAO');
        } else if (destino !== situacao) await mover(destino);
        const data = {
          ...resposta,
          dicionario: d.data,
          revisaoDecisao: dados ? revisao : null,
          publicadaEm: aprovar ? agora : null,
          revisaoPublicacao: aprovar ? revisao + 1 : null,
        };
        if (mesmaMinuta) {
          await tx.versaoRespostaProcesso.update({
            where: { id: ultima.id },
            data,
          });
        } else {
          await tx.versaoRespostaProcesso.create({
            data: {
              processoId: id,
              ...data,
              autorRef: autor,
              origem: 'GESTOR',
            },
          });
        }
        if (aprovar) await mover('RESPONDIDO');
        await tx.processo.update({
          where: { id },
          data: {
            situacao,
            revisao,
            encerradoEm: situacao === 'RESPONDIDO' ? new Date() : null,
          },
        });
        await tx.conteudoProcesso.update({
          where: { processoId: id },
          data: {
            textoResposta: texto,
            versao: { increment: 1 },
            resultadoTriagem,
          },
        });
        await tx.eventoAuditoria.create({
          data: {
            chave: `item:${id}:${versao}`,
            referenciaId: id,
            referenciaTipo: solicitacao ? 'SOLICITACAO' : 'MANIFESTACAO',
            etapa: 'REVISAO_HUMANA',
            executorTipo: 'SERVIDOR',
            executorRef: autor,
            resultado: 'CONCLUIDA',
            fontes: fontes.map((f) => ({
              documentoId: f.documento_id,
              versao: f.versao,
            })),
            decisao:
              dados?.resultadoTriagem ??
              dados?.decisao ??
              `${opcoes.restaurar ? 'MINUTA_RESTAURADA' : 'MINUTA_EDITADA'}_V${numero}`,
          },
        });
        return true;
      }),
    );
    // Só lança depois do commit para preservar o erro e a auditoria.
    if (!valido) throw new ApplicationError(422, 'DICIONARIO_INVALIDO');
  }

  async alterarManifestacao(
    id: string,
    versao: number,
    autor: string | null,
    dados: {
      sugestao?: boolean;
      classificacao?: string;
      orgaoSugerido?: string;
      destino?: string;
      justificativa: string;
    },
  ) {
    await persistir(() =>
      this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM operacao."Processo" WHERE id = ${id}::uuid FOR UPDATE`;
        const item = await tx.conteudoProcesso.findUnique({
          where: { processoId: id },
          include: incluirAtual,
        });
        if (!item) throw new ApplicationError(404, 'Item ausente.');
        if (item.versao !== versao)
          throw new ApplicationError(409, 'Recarregue o item.');
        if (item.processo.servicoCategoria.categoriaCodigo !== 'MANIFESTACOES')
          throw new ApplicationError(
            422,
            'Operacao exclusiva de manifestacao.',
          );
        const historico = item.encaminhamentos as Prisma.JsonObject[];
        await tx.conteudoProcesso.update({
          where: { processoId: id },
          data: {
            versao: { increment: 1 },
            historicoClassificacao: dados.classificacao
              ? [
                  ...(item.historicoClassificacao as Prisma.JsonObject[]),
                  {
                    anterior: item.classificacao,
                    nova: dados.classificacao,
                    justificativa: dados.justificativa,
                    autor,
                    registradoEm: new Date().toISOString(),
                    sugestao: !!dados.sugestao,
                  },
                ]
              : undefined,
            classificacao: dados.sugestao ? undefined : dados.classificacao,
            classificacaoSugerida: dados.sugestao
              ? dados.classificacao
              : undefined,
            orgaoSugerido: dados.orgaoSugerido,
            encaminhamentos: dados.destino
              ? [
                  ...historico,
                  {
                    destino: dados.destino,
                    justificativa: dados.justificativa,
                    autor,
                    registradoEm: new Date().toISOString(),
                    simulado: true,
                  },
                ]
              : undefined,
          },
        });
        await tx.eventoAuditoria.create({
          data: {
            chave: `item:${id}:${versao}`,
            referenciaId: id,
            referenciaTipo: 'MANIFESTACAO',
            etapa: autor ? 'REVISAO_HUMANA' : 'CLASSIFICACAO',
            executorTipo: autor ? 'SERVIDOR' : 'AGENTE',
            executorRef: autor,
            resultado: dados.destino ? 'ENCAMINHADA' : 'CONCLUIDA',
            decisao: autor
              ? dados.destino
                ? 'ENCAMINHAMENTO_SIMULADO'
                : 'CLASSIFICACAO_CONFIRMADA'
              : undefined,
          },
        });
      }),
    );
    return this.detalhar(id);
  }
  private async exigir(id: string) {
    const item = await persistir(() =>
      this.prisma.conteudoProcesso.findUnique({
        where: { processoId: id },
        include: incluir,
      }),
    );
    if (!item) throw new ApplicationError(404, 'Item ausente.');
    return item;
  }
}
