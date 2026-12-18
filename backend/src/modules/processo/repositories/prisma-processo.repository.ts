import { randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../../common/errors/application-error.js';
import type { Prisma, Processo } from '../../../generated/prisma/client.js';
import { persistir } from '../../../infra/prisma/db.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CatalogoRepository } from '../../catalogo/repositories/catalogo.repository.js';
import { proximaMovimentacao } from '../movimentacao.js';
import { atualizarPendencias } from '../pendencias.js';
import {
  ProcessoRepository,
  type AbrirProcesso,
  type ComplementoDaAbertura,
  type CriarVersaoResposta,
  type DecidirResposta,
  type MovimentarProcesso,
  type ProcessoNaRevisao,
  type PublicarResposta,
} from './processo.repository.js';

const historico = {
  movimentacoes: { orderBy: { revisao: 'asc' } },
  pendencias: { orderBy: [{ abertaEm: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.ProcessoInclude;

function gerarProtocolo() {
  const alfabeto = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  return (
    'MT-' + Array.from(randomBytes(12), (byte) => alfabeto[byte % 32]).join('')
  );
}

function aberturaExistente(processo: Processo, dados: AbrirProcesso) {
  if (
    processo.servicoCategoriaId !== dados.servicoCategoriaId ||
    processo.modalidade !== (dados.modalidade ?? null)
  ) {
    throw new ApplicationError(
      409,
      'ID de operação já utilizado em outra abertura.',
    );
  }
  return { id: processo.id, protocolo: processo.protocolo };
}

@Injectable()
export class PrismaProcessoRepository implements ProcessoRepository {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CatalogoRepository) private readonly catalogo: CatalogoRepository,
  ) {}

  buscar(id: string) {
    return persistir(() =>
      this.prisma.processo.findUnique({ where: { id }, include: historico }),
    );
  }

  buscarPorProtocolo(protocolo: string) {
    return persistir(() =>
      this.prisma.processo.findUnique({
        where: { protocolo },
        include: historico,
      }),
    );
  }

  abrir(dados: AbrirProcesso, complementar?: ComplementoDaAbertura) {
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        const aberto = await this.abrirNa(tx, dados);
        await complementar?.(tx, aberto.id);
        return aberto;
      }),
    );
  }

  private async abrirNa(tx: Prisma.TransactionClient, dados: AbrirProcesso) {
    const where = { operacaoAberturaId: dados.operacaoId };
    const anterior = await tx.processo.findUnique({ where });
    if (anterior) return aberturaExistente(anterior, dados);

    const { servicoCategoriaId, modalidade } = dados;
    const vinculo = await this.catalogo.exigirAcaoHabilitada(
      servicoCategoriaId,
      'ABRIR',
      tx,
    );
    if (
      (vinculo.categoriaCodigo === 'MANIFESTACOES') !==
      (modalidade != null)
    ) {
      throw new ApplicationError(
        422,
        'Informe modalidade apenas para manifestações.',
      );
    }
    if (
      dados.municipioIbge !== undefined &&
      !/^\d{7}$/.test(dados.municipioIbge)
    ) {
      throw new ApplicationError(422, 'Código IBGE inválido.');
    }
    const anonima = modalidade === 'ANONIMA';
    const cpfStatus = dados.cpfStatus ?? 'NAO_SE_APLICA';
    if (
      dados.titularRef &&
      (cpfStatus !== 'INFORMADO' ||
        !dados.identificado ||
        modalidade === 'SIGILOSA' ||
        anonima)
    ) {
      throw new ApplicationError(
        422,
        'Titular só em processo identificado com CPF informado.',
      );
    }
    const id = randomUUID();
    // ON CONFLICT DO NOTHING permite verificar a reentrega ou tentar outro
    // protocolo dentro da mesma transação, inclusive sob concorrência.
    for (let tentativa = 0; tentativa < 5; tentativa++) {
      const protocolo = anonima ? null : gerarProtocolo();
      const insercao = await tx.processo.createMany({
        data: {
          id,
          ...where,
          protocolo,
          servicoCategoriaId,
          modalidade,
          municipioIbge: anonima ? null : dados.municipioIbge,
          identificado: dados.identificado ?? false,
          titularRef: dados.titularRef ?? null,
          cpfStatus,
        },
        skipDuplicates: true,
      });
      if (!insercao.count) {
        const concorrente = await tx.processo.findUnique({ where });
        if (concorrente) return aberturaExistente(concorrente, dados);
        continue;
      }
      const canal = anonima ? 'ANONIMO' : dados.canal;
      await tx.atendimento.create({
        data: {
          servicoCategoriaId,
          processoId: id,
          canal,
          acao: 'ABRIR',
          desfecho: 'PROCESSO_ABERTO',
        },
      });
      await tx.movimentacaoProcesso.create({
        data: {
          processoId: id,
          revisao: 1,
          evento: 'ABERTURA',
          situacaoNova: 'RECEBIDO',
          origem: canal,
        },
      });
      return { id, protocolo };
    }
    throw new ApplicationError(409, 'Falha ao reservar protocolo único.');
  }

  movimentar(dados: MovimentarProcesso) {
    return this.naRevisao(dados, async (tx, atual) => {
      const agora = new Date();
      let anteriorAoErro: Processo['situacao'] | null | undefined;
      if (dados.evento === 'MUDANCA_SITUACAO') {
        if (
          ['APROVADO', 'EM_CORRECAO', 'RESPONDIDO'].includes(dados.situacaoNova)
        ) {
          throw new ApplicationError(
            422,
            'Use a operação de revisão ou publicação da resposta.',
          );
        }
        if (atual.situacao === 'ERRO_PROCESSAMENTO') {
          const erro = await tx.movimentacaoProcesso.findFirst({
            where: {
              processoId: atual.id,
              evento: 'MUDANCA_SITUACAO',
              situacaoNova: 'ERRO_PROCESSAMENTO',
            },
            orderBy: { revisao: 'desc' },
            select: { situacaoAnterior: true },
          });
          anteriorAoErro = erro?.situacaoAnterior;
        }
      }
      const nova = proximaMovimentacao(atual, dados, agora, anteriorAoErro);
      if (dados.evento === 'MUDANCA_SITUACAO') {
        await atualizarPendencias(tx, atual, dados, agora);
      }
      return this.registrarMovimentacao(tx, atual, dados, nova, agora);
    });
  }

  criarVersaoResposta(dados: CriarVersaoResposta) {
    return this.naRevisao(dados, async (tx, atual) => {
      if (
        atual.situacao !== 'EM_ANALISE' ||
        !atual.protocolo ||
        !dados.conteudo.trim()
      ) {
        throw new ApplicationError(
          422,
          'Crie uma resposta com conteúdo para um processo em análise com protocolo.',
        );
      }
      const ultima = await tx.versaoRespostaProcesso.findFirst({
        where: { processoId: atual.id },
        orderBy: { numero: 'desc' },
        select: { numero: true },
      });
      return tx.versaoRespostaProcesso.create({
        data: {
          processoId: atual.id,
          numero: (ultima?.numero ?? 0) + 1,
          conteudo: dados.conteudo,
          origem: 'IA',
        },
      });
    });
  }

  decidirResposta(dados: DecidirResposta) {
    return this.naRevisao(dados, async (tx, atual) => {
      const aprovada = dados.decisao === 'APROVADA';
      const motivo = dados.motivo?.trim();
      if (
        !atual.protocolo ||
        !dados.responsavelRef.trim() ||
        (!aprovada && !motivo)
      ) {
        throw new ApplicationError(
          422,
          'A revisão exige protocolo, servidor responsável e justificativa para correção ou reprovação.',
        );
      }
      const agora = new Date();
      const movimento = {
        ...dados,
        evento: 'MUDANCA_SITUACAO',
        origem: 'SERVIDOR',
        situacaoNova: aprovada ? 'APROVADO' : 'EM_CORRECAO',
        motivo,
      } as const;
      const nova = proximaMovimentacao(atual, movimento, agora);
      const versao = await tx.versaoRespostaProcesso.findFirst({
        where: { processoId: atual.id },
        orderBy: { numero: 'desc' },
        select: { id: true, decisao: true },
      });
      if (versao?.id !== dados.versaoId || versao.decisao !== null) {
        throw new ApplicationError(
          422,
          'Selecione a última versão do processo que ainda aguarda decisão.',
        );
      }
      await tx.versaoRespostaProcesso.update({
        where: { id: versao.id },
        data: {
          decisao: dados.decisao,
          revisorRef: dados.responsavelRef,
          justificativa: motivo,
          revisaoDecisao: atual.revisao + 1,
          decididaEm: agora,
        },
      });
      return this.registrarMovimentacao(tx, atual, movimento, nova, agora);
    });
  }

  publicarResposta(dados: PublicarResposta) {
    return this.naRevisao(dados, async (tx, atual) => {
      if (!atual.protocolo) {
        throw new ApplicationError(
          422,
          'A publicação exige um processo com protocolo.',
        );
      }
      const agora = new Date();
      const movimento = {
        ...dados,
        evento: 'MUDANCA_SITUACAO',
        origem: 'SISTEMA',
        situacaoNova: 'RESPONDIDO',
      } as const;
      const nova = proximaMovimentacao(atual, movimento, agora);
      const aprovacao = await tx.movimentacaoProcesso.findFirst({
        where: {
          processoId: atual.id,
          situacaoAnterior: 'EM_REVISAO',
          situacaoNova: 'APROVADO',
        },
        orderBy: { revisao: 'desc' },
        select: { revisao: true },
      });
      if (!aprovacao)
        throw new ApplicationError(
          422,
          'A publicação exige uma decisão de aprovação.',
        );
      const versao = await tx.versaoRespostaProcesso.updateMany({
        where: {
          id: dados.versaoId,
          processoId: atual.id,
          decisao: 'APROVADA',
          revisaoDecisao: aprovacao.revisao,
          publicadaEm: null,
        },
        data: { publicadaEm: agora, revisaoPublicacao: atual.revisao + 1 },
      });
      if (versao.count !== 1) {
        throw new ApplicationError(
          422,
          'Selecione a versão aprovada no ciclo atual.',
        );
      }
      return this.registrarMovimentacao(tx, atual, movimento, nova, agora);
    }).catch(async (erro) => {
      if (erro instanceof ApplicationError && erro.status === 422) {
        const processo = await persistir(() =>
          this.prisma.processo.findUnique({
            where: { id: dados.processoId },
            select: { servicoCategoria: { select: { categoriaCodigo: true } } },
          }),
        );
        await persistir(() =>
          this.prisma.eventoAuditoria.create({
            data: {
              chave: randomUUID(),
              referenciaId: dados.processoId,
              referenciaTipo:
                processo?.servicoCategoria.categoriaCodigo === 'MANIFESTACOES'
                  ? 'MANIFESTACAO'
                  : 'SOLICITACAO',
              etapa: 'PUBLICACAO',
              executorTipo: 'SISTEMA',
              resultado: 'BLOQUEADA',
              codigoErro: 'PUBLICACAO_SEM_APROVACAO',
            },
          }),
        );
      }
      throw erro;
    });
  }

  buscarRespostaPublicada(processoId: string) {
    return persistir(() =>
      this.prisma.versaoRespostaProcesso.findFirst({
        where: {
          processoId,
          processo: { situacao: 'RESPONDIDO' },
          publicadaEm: { not: null },
          decisao: 'APROVADA',
          revisorRef: { not: null },
          decididaEm: { not: null },
        },
        orderBy: { numero: 'desc' },
      }),
    );
  }

  private naRevisao<T>(
    dados: ProcessoNaRevisao,
    executar: (tx: Prisma.TransactionClient, atual: Processo) => Promise<T>,
  ) {
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        // Todos os comandos sobre o mesmo processo usam o mesmo bloqueio, inclusive a numeração de versões.
        await tx.$queryRaw`SELECT id FROM operacao."Processo" WHERE id = ${dados.processoId}::uuid FOR UPDATE`;
        const atual = await tx.processo.findUniqueOrThrow({
          where: { id: dados.processoId },
        });
        if (atual.revisao !== dados.revisaoEsperada) {
          throw new ApplicationError(409, 'Revisão desatualizada.');
        }
        // Itens do painel exigem a validação e o versionamento do dicionário.
        if (
          !('evento' in dados) &&
          (await tx.conteudoProcesso.findUnique({
            where: { processoId: atual.id },
            select: { processoId: true },
          }))
        )
          throw new ApplicationError(
            422,
            'Use a revisão do item para validar o dicionário.',
          );
        return executar(tx, atual);
      }),
    );
  }

  private async registrarMovimentacao(
    tx: Prisma.TransactionClient,
    atual: Processo,
    dados: Pick<MovimentarProcesso, 'origem' | 'responsavelRef' | 'motivo'>,
    nova: ReturnType<typeof proximaMovimentacao>,
    agora: Date,
  ) {
    const processo = await tx.processo.update({
      where: { id: atual.id },
      data: {
        situacao: nova.situacao,
        setorAtual: nova.setor,
        encerradoEm: nova.encerradoEm,
        revisao: { increment: 1 },
      },
    });
    await tx.movimentacaoProcesso.create({
      data: {
        processoId: atual.id,
        revisao: processo.revisao,
        evento: nova.evento,
        situacaoAnterior: atual.situacao,
        situacaoNova: nova.situacao,
        setorAnterior: atual.setorAtual,
        setorNovo: nova.setor,
        origem: dados.origem,
        responsavelRef: dados.responsavelRef,
        motivo: dados.motivo?.trim(),
        registradaEm: agora,
      },
    });
    return processo;
  }
}
