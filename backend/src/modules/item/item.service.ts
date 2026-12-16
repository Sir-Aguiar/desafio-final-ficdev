import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../common/errors/application-error.js';
import type { DecisaoResposta, Prisma } from '../../generated/prisma/client.js';
import { persistir } from '../../infra/prisma/db.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { ProcessoRepository } from '../processo/repositories/processo.repository.js';
import { montarMinuta, situacaoDoItem, situacoes, type Fluxo } from './item.js';

export type NovoItem = {
  operacaoId: string;
  sessaoRef: string;
  fluxo: Fluxo;
  tipo: string;
  municipio: string;
  relato: string;
  medicamento?: string;
  contatoNome?: string;
  contatoTelefone?: string;
};

export type Decisao = {
  versao: number;
  texto: string;
  decisao: DecisaoResposta;
  justificativa?: string;
};

const vinculos = {
  solicitacao: { codigo: 'SES01', categoria: 'SOLICITACOES' },
  manifestacao: { codigo: 'SES09', categoria: 'MANIFESTACOES' },
} as const;

const incluir = {
  processo: {
    include: {
      servicoCategoria: true,
      versoesResposta: { orderBy: { numero: 'desc' } },
    },
  },
} satisfies Prisma.ConteudoProcessoInclude;

type Registro = Prisma.ConteudoProcessoGetPayload<{ include: typeof incluir }>;

function resumir(registro: Registro) {
  const { processo, tipo, municipio, processoId, textoResposta } = registro;
  let situacao = situacaoDoItem(
    processo.situacao,
    processo.versoesResposta[0]?.decisao,
  );
  // "Aprovado" só vale se o texto exibido é o que o cidadão recebe.
  const publicada = processo.versoesResposta.find((v) => v.publicadaEm);
  if (
    situacao === situacoes.APROVADO &&
    publicada?.conteudo !== textoResposta.trim()
  )
    situacao = situacoes.AGUARDANDO;
  return {
    id: processoId,
    protocolo: processo.protocolo,
    fluxo: (processo.servicoCategoria.categoriaCodigo === 'MANIFESTACOES'
      ? 'manifestacao'
      : 'solicitacao') satisfies Fluxo,
    tipo,
    municipio,
    abertoEm: processo.abertoEm,
    situacao,
  };
}

@Injectable()
export class ItemService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ProcessoRepository)
    private readonly processos: ProcessoRepository,
  ) {}

  private schemaPronto = false;

  /** O deploy não aplica migrations: sem a tabela, não há registro. */
  async disponivel(): Promise<boolean> {
    if (this.schemaPronto) return true;
    try {
      const [linha] = await this.prisma.$queryRaw<{ pronto: boolean }[]>`
        SELECT EXISTS (SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'operacao' AND table_name = 'ConteudoProcesso'
            AND column_name = 'contatoTelefone') AS pronto`;
      this.schemaPronto = linha?.pronto === true;
    } catch {
      return false;
    }
    return this.schemaPronto;
  }

  /** Idempotente por `operacaoId`: repetir a confirmação não duplica. */
  async registrar(novo: NovoItem): Promise<string> {
    const { codigo, categoria } = vinculos[novo.fluxo];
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
      textoResposta:
        novo.fluxo === 'solicitacao'
          ? montarMinuta({
              tipo,
              municipio,
              medicamento: novo.medicamento,
              descricao: relato,
            })
          : '',
    };
    const { protocolo } = await this.processos.abrir(
      {
        operacaoId: novo.operacaoId,
        servicoCategoriaId: vinculo.id,
        canal: 'CHATBOT',
        modalidade: novo.fluxo === 'manifestacao' ? 'IDENTIFICADA' : undefined,
      },
      // Mesma transação: não sobra processo sem conteúdo.
      (tx, processoId) =>
        tx.conteudoProcesso.upsert({
          where: { processoId },
          create: { processoId, ...conteudo },
          update: {},
        }),
    );
    return protocolo!;
  }

  /** Retorna `null` tanto para protocolo inexistente quanto de outro número. */
  async consultar(protocolo: string, sessaoRef: string) {
    const item = await persistir(() =>
      this.prisma.conteudoProcesso.findFirst({
        where: { sessaoRef, processo: { protocolo } },
        include: incluir,
      }),
    );
    if (!item) return null;
    const { situacao } = resumir(item);
    const publicada =
      situacao === situacoes.APROVADO
        ? await this.processos.buscarRespostaPublicada(item.processoId)
        : null;
    return { situacao, texto: publicada?.conteudo };
  }

  async listar() {
    const itens = await persistir(() =>
      this.prisma.conteudoProcesso.findMany({
        include: incluir,
        orderBy: { processo: { abertoEm: 'desc' } },
      }),
    );
    return itens.map(resumir);
  }

  async detalhar(id: string) {
    const item = await this.exigir(id);
    const versoes = item.processo.versoesResposta;
    const revisores = await persistir(() =>
      this.prisma.user.findMany({
        where: { id: { in: versoes.flatMap((v) => v.revisorRef ?? []) } },
        select: { id: true, nome: true },
      }),
    );
    return {
      ...resumir(item),
      relato: item.relato,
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
    servidorId: string,
  ) {
    const item = await this.exigir(id);
    await this.reservar(id, versao, item.textoResposta);
    const aprovado = ['APROVADO', 'RESPONDIDO'].includes(
      item.processo.situacao,
    );
    // Texto editado perde a aprovação.
    if (aprovado && texto !== item.textoResposta)
      await this.voltarParaAnalise(id, servidorId);
    await persistir(() =>
      this.prisma.conteudoProcesso.update({
        where: { processoId: id },
        data: { textoResposta: texto },
      }),
    );
    return this.detalhar(id);
  }

  async decidir(id: string, dados: Decisao, servidorId: string) {
    const aprovar = dados.decisao === 'APROVADA';
    const texto = dados.texto.trim();
    const motivo = dados.justificativa?.trim();
    if (aprovar && !texto)
      throw new ApplicationError(422, 'Escreva a resposta antes de aprovar.');
    if (!aprovar && !motivo)
      throw new ApplicationError(422, 'Informe a justificativa.');
    await this.exigir(id);
    await this.reservar(id, dados.versao, dados.texto);

    let revisaoEsperada = await this.voltarParaAnalise(id, servidorId);
    const processoId = id;
    const versao = await this.processos.criarVersaoResposta({
      processoId,
      revisaoEsperada,
      conteudo: texto || '(sem texto de resposta)',
    });
    ({ revisao: revisaoEsperada } = await this.processos.movimentar({
      processoId,
      revisaoEsperada,
      evento: 'MUDANCA_SITUACAO',
      situacaoNova: 'EM_REVISAO',
      origem: 'SERVIDOR',
      responsavelRef: servidorId,
    }));
    ({ revisao: revisaoEsperada } = await this.processos.decidirResposta({
      processoId,
      revisaoEsperada,
      versaoId: versao.id,
      decisao: dados.decisao,
      responsavelRef: servidorId,
      motivo: aprovar ? undefined : motivo,
    }));
    if (aprovar) {
      await this.processos.publicarResposta({
        processoId,
        revisaoEsperada,
        versaoId: versao.id,
      });
    }
    return this.detalhar(id);
  }

  private async exigir(id: string) {
    const item = await persistir(() =>
      this.prisma.conteudoProcesso.findUnique({
        where: { processoId: id },
        include: incluir,
      }),
    );
    if (!item) throw new ApplicationError(404, 'Item não encontrado.');
    return item;
  }

  /** Controle de concorrência: só grava se ninguém alterou o item. */
  private async reservar(id: string, versao: number, textoResposta: string) {
    const { count } = await persistir(() =>
      this.prisma.conteudoProcesso.updateMany({
        where: { processoId: id, versao },
        data: { textoResposta, versao: { increment: 1 } },
      }),
    );
    if (!count)
      throw new ApplicationError(
        409,
        'O item mudou depois que você o abriu. Recarregue a página.',
      );
  }

  /**
   * Leva o processo a EM_ANALISE pelas transições do ciclo, também a partir de
   * um estado intermediário deixado por uma falha. Retorna a revisão atual.
   */
  private async voltarParaAnalise(processoId: string, servidorId: string) {
    let { situacao, revisao } = (await this.processos.buscar(processoId))!;
    const comum = { processoId, responsavelRef: servidorId };
    const mover = async (situacaoNova: 'EM_TRIAGEM' | 'EM_ANALISE') => {
      ({ situacao, revisao } = await this.processos.movimentar({
        ...comum,
        revisaoEsperada: revisao,
        evento: 'MUDANCA_SITUACAO',
        situacaoNova,
        origem: 'SERVIDOR',
        motivo: 'Revisão da resposta',
      }));
    };
    if (situacao === 'EM_REVISAO' || situacao === 'APROVADO') {
      const ultima = (await this.exigir(processoId)).processo
        .versoesResposta[0]!;
      ({ situacao, revisao } =
        situacao === 'APROVADO'
          ? await this.processos.publicarResposta({
              processoId,
              revisaoEsperada: revisao,
              versaoId: ultima.id,
            })
          : await this.processos.decidirResposta({
              ...comum,
              revisaoEsperada: revisao,
              versaoId: ultima.id,
              decisao: 'CORRECAO_SOLICITADA',
              motivo: 'Versão substituída',
            }));
    }
    if (situacao === 'RECEBIDO') await mover('EM_TRIAGEM');
    if (situacao !== 'EM_ANALISE') await mover('EM_ANALISE');
    return revisao;
  }
}
