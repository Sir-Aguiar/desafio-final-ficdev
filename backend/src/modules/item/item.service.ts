import type { GetItensDto } from './dto/item.dto.js';
import { ApplicationError } from '../../common/errors/application-error.js';
import { Inject, Injectable } from '@nestjs/common';
import { ItemRepository } from './repositories/item.repository.js';
import type { NovoItem, Decisao } from './item.types.js';
export type { NovoItem, Decisao } from './item.types.js';
import type { DecisaoResposta, Prisma } from '../../generated/prisma/client.js';
import { persistir } from '../../infra/prisma/db.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { ProcessoRepository } from '../processo/repositories/processo.repository.js';
import {
  cenarioDoServico,
  cenarios,
  montarMinuta,
  situacaoDoItem,
  situacoes,
  type Cenario,
  type Fluxo,
  type Veredito,
} from './item.js';

export type NovoItem = {
  operacaoId: string;
  sessaoRef: string;
  fluxo: Fluxo;
  tipo: string;
  municipio: string;
  relato: string;
  cenario?: Cenario;
  medicamento?: string;
  contatoNome?: string;
  contatoTelefone?: string;
};

export type Decisao = {
  versao: number;
  texto: string;
  decisao: DecisaoResposta;
  justificativa?: string;
  veredito?: Veredito;
};

const vinculos = {
  solicitacao: { codigo: 'SES01', categoria: 'SOLICITACOES' },
  manifestacao: { codigo: 'SES09', categoria: 'MANIFESTACOES' },
} as const;

const incluir = {
  processo: {
    include: {
      servicoCategoria: { include: { servico: { select: { codigo: true } } } },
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
  const fluxo: Fluxo =
    processo.servicoCategoria.categoriaCodigo === 'MANIFESTACOES'
      ? 'manifestacao'
      : 'solicitacao';
  const cenario =
    fluxo === 'solicitacao'
      ? cenarioDoServico(processo.servicoCategoria.servico.codigo)
      : undefined;
  return {
    id: processoId,
    protocolo: processo.protocolo,
    fluxo,
    cenario: cenario ? cenarios[cenario].rotulo : 'Manifestação',
    // Só depois de liberado: antes disso o veredito não vale.
    veredito:
      situacao === situacoes.APROVADO
        ? (registro.veredito as Veredito | null)
        : null,
    tipo,
    municipio,
    abertoEm: processo.abertoEm,
    situacao,
  };
}

@Injectable()
export class ItemService {
  constructor(@Inject(ItemRepository) private readonly itens: ItemRepository) {}
  alterarManifestacao(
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
    return this.itens.alterarManifestacao(id, versao, autor, dados);
  }
  disponivel() {
    return this.itens.disponivel();
  }
  registrar(dados: NovoItem) {
    return this.itens.registrar(dados);
  }
  consultar(protocolo: string, sessao: string) {
    return this.itens.consultar(protocolo, sessao);
  }
  async listar(query: GetItensDto) {
    if (query.inicio && query.fim && query.fim < query.inicio)
      throw new ApplicationError(400, 'Informe periodo valido.');
    const itens = (await this.itens.listar()).filter(
      (i) =>
        (!query.fluxo || i.fluxo === query.fluxo) &&
        (!query.tipo || i.tipo === query.tipo) &&
        (!query.situacao || i.situacao === query.situacao) &&
        (!query.municipio || i.municipio === query.municipio) &&
        (!query.protocolo || i.protocolo?.includes(query.protocolo)) &&
        (!query.inicio ||
          i.abertoEm >= new Date(`${query.inicio}T00:00:00-04:00`)) &&
        (!query.fim ||
          i.abertoEm <
            new Date(
              new Date(`${query.fim}T00:00:00-04:00`).getTime() + 86400000,
            )),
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
            AND column_name = 'veredito') AS pronto`;
      this.schemaPronto = linha?.pronto === true;
    } catch {
      return false;
    }
    return this.schemaPronto;
  }

  /** Idempotente por `operacaoId`: repetir a confirmação não duplica. */
  async registrar(novo: NovoItem): Promise<string> {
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
      textoResposta:
        novo.fluxo === 'solicitacao'
          ? montarMinuta({
              cenario: novo.cenario,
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
    const { situacao, veredito } = resumir(item);
    const publicada =
      situacao === situacoes.APROVADO
        ? await this.processos.buscarRespostaPublicada(item.processoId)
        : null;
    return { situacao, veredito, texto: publicada?.conteudo };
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
    const resumo = resumir(item);
    const cenario =
      cenarios[
        cenarioDoServico(item.processo.servicoCategoria.servico.codigo) ??
          'medicamento'
      ];
    return {
      itens: itens.slice(
        (query.page - 1) * query.limit,
        query.page * query.limit,
      ),
      total: itens.length,
    };
  }

  detalhar(id: string) {
    return this.itens.detalhar(id);
  }
  salvarTexto(id: string, versao: number, texto: string, autor: string) {
    return this.itens.salvarTexto(id, versao, texto, autor);
      ...resumo,
      rotulos: { detalhe: cenario.detalhe, indicacao: cenario.indicacao },
      vereditoJustificativa: item.vereditoJustificativa,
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
    const solicitacao = resumir(await this.exigir(id)).fluxo === 'solicitacao';
    // Solicitação: só viável ou não viável (P-20). Os dois liberam uma resposta.
    if (solicitacao && (!aprovar || !dados.veredito))
      throw new ApplicationError(422, 'Escolha viável ou não viável.');
    if (!solicitacao && dados.veredito)
      throw new ApplicationError(422, 'Manifestação não tem veredito.');
    if (dados.veredito === 'NAO_VIAVEL' && !motivo)
      throw new ApplicationError(422, 'Informe a justificativa.');
    await this.reservar(id, dados.versao, dados.texto, {
      veredito: dados.veredito ?? null,
      vereditoJustificativa: dados.veredito === 'NAO_VIAVEL' ? motivo : null,
    });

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
  private async reservar(
    id: string,
    versao: number,
    textoResposta: string,
    veredito?: {
      veredito: Veredito | null;
      vereditoJustificativa?: string | null;
    },
  ) {
    const { count } = await persistir(() =>
      this.prisma.conteudoProcesso.updateMany({
        where: { processoId: id, versao },
        data: { textoResposta, versao: { increment: 1 }, ...veredito },
      }),
    );
    if (!count)
      throw new ApplicationError(
        409,
        'O item mudou depois que você o abriu. Recarregue a página.',
      );
  }
  decidir(id: string, dados: Decisao, autor: string) {
    return this.itens.decidir(id, dados, autor);
  }
}
