import { randomUUID } from 'node:crypto';
import {
  open,
  mkdir,
  readdir,
  rename,
  rm,
  stat,
  statfs,
} from 'node:fs/promises';
import { createReadStream, createWriteStream, openAsBlob } from 'node:fs';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { join, resolve, sep } from 'node:path';
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ApplicationError } from '../../common/errors/application-error.js';
import { EnvService } from '../../config/env.service.js';
import { FILA_ANEXOS } from '../../infra/fila/filas.js';
import { FilaService } from '../../infra/fila/fila.service.js';
import { persistir } from '../../infra/prisma/db.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { baixarMidia, type CanalMidia } from './meta-midia.js';
import { compativel, tipoReal, type TipoAnexo } from './tipo-real.js';

/** F-16: alerta em 80% de disco e bloqueio de anexos novos em 90%. */
export const DISCO_ALERTA = 80;
export const DISCO_BLOQUEIO = 90;
const AUDITORIA_TEXTO_MS = 10 * 60 * 1000;
const RETENCAO_COLETA_MS = 24 * 60 * 60 * 1000;
const RETENCAO_DECISAO_MS = 90 * 24 * 60 * 60 * 1000;
const INTERVALO_MS = 60 * 60 * 1000;
const FINAIS = ['PROCESSADO', 'SEM_TEXTO', 'FALHOU', 'EVIDENCIA'];

class FalhaDeTamanho extends Error {}

export type Recebimento =
  | { ok: true; duplicado: boolean }
  | { ok: false; motivo: 'DISCO' | 'DOWNLOAD' | 'TIPO' | 'LONGO' };

export type Temporario =
  | { ok: true; temporario: string }
  | { ok: false; motivo: 'DISCO' | 'DOWNLOAD' };

export type EntradaDaMeta = {
  sessaoRef: string;
  origemId: string;
  categoria: TipoAnexo;
  mediaId: string;
  canal: CanalMidia;
};

@Injectable()
export class AnexoService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AnexoService.name);
  private relogio?: NodeJS.Timeout;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(EnvService) private readonly env: EnvService,
    @Inject(FilaService) private readonly fila: FilaService,
  ) {}

  onModuleInit() {
    this.relogio = setInterval(() => void this.varrer(), INTERVALO_MS);
    this.relogio.unref();
  }

  onModuleDestroy() {
    clearInterval(this.relogio);
  }

  private diretorio() {
    return resolve(this.env.get('ANEXOS_DIR'));
  }

  private caminho(chave: string) {
    const base = this.diretorio();
    const destino = resolve(base, chave);
    if (!destino.startsWith(base + sep))
      throw new ApplicationError(404, 'Arquivo não encontrado.');
    return destino;
  }

  /** Percentual de uso do disco que guarda os anexos. */
  async usoDeDisco() {
    await mkdir(this.diretorio(), { recursive: true });
    const { blocks, bavail } = await statfs(this.diretorio());
    return blocks ? Math.round((1 - bavail / blocks) * 100) : 0;
  }

  async receberDaMeta(entrada: EntradaDaMeta): Promise<Recebimento> {
    if (
      await this.prisma.anexo.findUnique({
        where: { origemId: entrada.origemId },
      })
    )
      return { ok: true, duplicado: true };
    const baixado = await this.baixarDaMeta(entrada.mediaId, entrada.canal);
    if (!baixado.ok) return baixado;
    return this.guardar(baixado.temporario, entrada);
  }

  /** Baixa a mídia da Meta para um arquivo temporário, que quem chama guarda ou apaga. */
  async baixarDaMeta(
    mediaId: string,
    canal: CanalMidia,
  ): Promise<Temporario & { motivo?: 'DISCO' | 'DOWNLOAD' }> {
    if ((await this.usoDeDisco()) >= DISCO_BLOQUEIO)
      return { ok: false, motivo: 'DISCO' };
    const temporario = join(this.diretorio(), `.tmp-${randomUUID()}`);
    try {
      await baixarMidia(canal, mediaId, temporario);
    } catch (erro) {
      await rm(temporario, { force: true });
      this.logger.warn(
        `Mídia não baixada (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
      );
      return { ok: false, motivo: 'DOWNLOAD' };
    }
    return { ok: true, temporario };
  }

  /** Chat web: o arquivo chega pelo corpo da requisição, com teto em bytes lido aos poucos. */
  async receberDoWeb(
    entrada: Omit<EntradaDaMeta, 'mediaId' | 'canal'>,
    corpo: Readable,
    tetoBytes: number,
  ): Promise<Recebimento | { ok: false; motivo: 'GRANDE' }> {
    if (
      await this.prisma.anexo.findUnique({
        where: { origemId: entrada.origemId },
      })
    )
      return { ok: true, duplicado: true };
    const baixado = await this.baixarDoWeb(corpo, tetoBytes);
    if (!baixado.ok) return baixado;
    return this.guardar(baixado.temporario, entrada);
  }

  /** Grava o corpo em arquivo temporário (teto em bytes lido aos poucos). */
  async baixarDoWeb(
    corpo: Readable,
    tetoBytes: number,
  ): Promise<Temporario | { ok: false; motivo: 'GRANDE' }> {
    if ((await this.usoDeDisco()) >= DISCO_BLOQUEIO)
      return { ok: false, motivo: 'DISCO' };
    const temporario = join(this.diretorio(), `.tmp-${randomUUID()}`);
    let lidos = 0;
    const limite = new Transform({
      transform(parte: Buffer, _codificacao, pronto) {
        lidos += parte.length;
        if (lidos > tetoBytes) pronto(new FalhaDeTamanho());
        else pronto(null, parte);
      },
    });
    try {
      await pipeline(
        corpo,
        limite,
        createWriteStream(temporario, { mode: 0o666 }),
      );
    } catch (erro) {
      await rm(temporario, { force: true });
      if (erro instanceof FalhaDeTamanho)
        return { ok: false, motivo: 'GRANDE' };
      this.logger.warn(
        `Anexo web não recebido (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
      );
      return { ok: false, motivo: 'DOWNLOAD' };
    }
    return { ok: true, temporario };
  }

  async descartarTemporario(temporario: string) {
    await rm(temporario, { force: true });
  }

  /** Confere o tipo real, dá nome próprio ao arquivo e registra o anexo. */
  async guardar(
    temporario: string,
    {
      sessaoRef,
      origemId,
      categoria,
    }: Pick<EntradaDaMeta, 'sessaoRef' | 'origemId' | 'categoria'>,
    /** Áudio de denúncia já transcrito: fica como evidência, sem passar pela fila. */
    textoJaLido?: string,
  ): Promise<Recebimento> {
    const cabecalho = Buffer.alloc(32);
    const arquivo = await open(temporario, 'r');
    try {
      await arquivo.read(cabecalho, 0, 32, 0);
    } finally {
      await arquivo.close();
    }
    const real = tipoReal(cabecalho);
    const { size } = await stat(temporario);
    if (!real || !compativel(real, categoria) || size === 0) {
      await rm(temporario, { force: true });
      return { ok: false, motivo: 'TIPO' };
    }
    if (categoria === 'VIDEO') {
      const segundos = await this.duracaoEmSegundos(temporario);
      // Duração desconhecida ou Python fora do ar: não verificado, recusa.
      if (segundos === undefined || segundos > 300) {
        await rm(temporario, { force: true });
        return { ok: false, motivo: segundos === undefined ? 'TIPO' : 'LONGO' };
      }
    }
    const id = randomUUID();
    const chaveArquivo = `${id}.${real.extensao}`;
    await rename(temporario, this.caminho(chaveArquivo));
    try {
      await this.prisma.anexo.create({
        data: {
          id,
          sessaoRef,
          origemId,
          tipo: categoria,
          mimeType: real.mime,
          tamanhoBytes: size,
          chaveArquivo,
          ...(textoJaLido !== undefined && {
            estado: textoJaLido ? 'PROCESSADO' : 'SEM_TEXTO',
            textoExtraido: textoJaLido || null,
            processadoEm: new Date(),
          }),
        },
      });
    } catch (erro) {
      await rm(this.caminho(chaveArquivo), { force: true });
      // Mesmo aviso entregue duas vezes ao mesmo tempo.
      if (await this.prisma.anexo.findUnique({ where: { origemId } }))
        return { ok: true, duplicado: true };
      throw erro;
    }
    if (textoJaLido === undefined) await this.enfileirar(id);
    return { ok: true, duplicado: false };
  }

  /** Duração pelo backend-python; `undefined` quando não foi possível medir. */
  private async duracaoEmSegundos(caminho: string) {
    try {
      const token = this.env.get('CHATBOT_API_TOKEN');
      if (!token) return undefined;
      const url =
        this.env.get('PYTHON_API_URL') ?? 'http://backend-python:8000';
      const resposta = await fetch(`${url}/midia/duracao`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/octet-stream',
        },
        body: await openAsBlob(caminho),
        signal: AbortSignal.timeout(20_000),
        redirect: 'error',
      });
      const corpo = (await resposta.json()) as { segundos?: unknown };
      return resposta.ok && typeof corpo.segundos === 'number'
        ? corpo.segundos
        : undefined;
    } catch {
      return undefined;
    }
  }

  /** Sem fila o anexo fica RECEBIDO e o worker o encontra na varredura. */
  private async enfileirar(anexoId: string) {
    try {
      await this.fila.publish(FILA_ANEXOS, { anexoId });
    } catch {
      this.logger.warn('Anexo guardado, mas a fila está indisponível.');
    }
  }

  /** Liga os anexos da coleta ao item recém-registrado. */
  async vincular(sessaoRef: string, operacaoId: string) {
    const processo = await this.prisma.processo.findUnique({
      where: { operacaoAberturaId: operacaoId },
      select: { id: true },
    });
    if (!processo) return;
    await this.prisma.anexo.updateMany({
      where: { sessaoRef, processoId: null, excluidoEm: null },
      data: { processoId: processo.id },
    });
  }

  /**
   * Complemento com documento de apoio: liga ao processo as imagens soltas desta sessão e devolve os ids.
   * Só imagem (tipo conferido pelo conteúdo no recebimento).
   */
  async vincularDocumento(sessaoRef: string, processoId: string) {
    const soltos = await this.prisma.anexo.findMany({
      where: {
        sessaoRef,
        processoId: null,
        excluidoEm: null,
        tipo: 'IMAGEM',
      },
      select: { id: true },
    });
    if (!soltos.length) return [];
    await this.prisma.anexo.updateMany({
      where: { id: { in: soltos.map((a) => a.id) } },
      data: { processoId },
    });
    return soltos.map((a) => a.id);
  }

  /** SES04: há imagem de encaminhamento guardada nesta coleta (ainda sem item)? */
  async temEncaminhamentoDaColeta(sessaoRef: string) {
    return (
      (await this.prisma.anexo.count({
        where: {
          sessaoRef,
          processoId: null,
          excluidoEm: null,
          tipo: 'IMAGEM',
        },
      })) > 0
    );
  }

  /** SES04: o item gravado tem imagem de encaminhamento não apagada? */
  async temEncaminhamentoDaOperacao(operacaoId: string) {
    return (
      (await this.prisma.anexo.count({
        where: {
          excluidoEm: null,
          tipo: 'IMAGEM',
          processo: { operacaoAberturaId: operacaoId },
        },
      })) > 0
    );
  }

  /** Coleta cancelada, interrompida ou abandonada: os arquivos soltos saem já. */
  async descartar(sessaoRef: string) {
    const soltos = await this.prisma.anexo.findMany({
      where: { sessaoRef, processoId: null, excluidoEm: null },
    });
    for (const anexo of soltos)
      await this.apagar(anexo, 'COLETA_NAO_CONFIRMADA');
  }

  /**
   * M-3: o texto extraído pode ter dado sensível. Quem o recebe fica registrado
   * (`VER_TEXTO`), no máximo uma vez a cada 10 minutos por anexo, porque a tela
   * consulta a lista sozinha enquanto o anexo processa.
   */
  async listar(processoId: string, usuarioRef: string) {
    const anexos = await persistir(() =>
      this.prisma.anexo.findMany({
        where: { processoId },
        orderBy: { recebidoEm: 'asc' },
        select: {
          id: true,
          tipo: true,
          mimeType: true,
          tamanhoBytes: true,
          estado: true,
          textoExtraido: true,
          detalhe: true,
          recebidoEm: true,
          processadoEm: true,
          excluidoEm: true,
          motivoExclusao: true,
        },
      }),
    );
    await this.auditarTexto(anexos, processoId, usuarioRef);
    return anexos;
  }

  private async auditarTexto(
    anexos: { id: string; textoExtraido: string | null }[],
    processoId: string,
    usuarioRef: string,
  ) {
    const comTexto = anexos.filter((a) => a.textoExtraido).map((a) => a.id);
    if (!comTexto.length) return;
    const recentes = await this.prisma.acessoAnexo.findMany({
      where: {
        usuarioRef,
        acao: 'VER_TEXTO',
        anexoId: { in: comTexto },
        em: { gt: new Date(Date.now() - AUDITORIA_TEXTO_MS) },
      },
      select: { anexoId: true },
    });
    const vistos = new Set(recentes.map((r) => r.anexoId));
    for (const id of comTexto.filter((id) => !vistos.has(id)))
      await this.registrarAcesso({ id, processoId }, usuarioRef, 'VER_TEXTO');
  }

  async abrir(id: string, usuarioRef: string, baixar: boolean) {
    const anexo = await this.exigir(id);
    if (anexo.excluidoEm) throw new ApplicationError(404, 'Anexo apagado.');
    await this.registrarAcesso(anexo, usuarioRef, baixar ? 'BAIXAR' : 'VER');
    return {
      fluxo: createReadStream(this.caminho(anexo.chaveArquivo)),
      mime: anexo.mimeType,
      nome: `anexo-${anexo.id}.${anexo.chaveArquivo.split('.').pop()}`,
    };
  }

  async reprocessar(id: string, usuarioRef: string) {
    const anexo = await this.exigir(id);
    if (anexo.excluidoEm) throw new ApplicationError(404, 'Anexo apagado.');
    if (!FINAIS.includes(anexo.estado))
      throw new ApplicationError(409, 'O anexo ainda está em processamento.');
    await this.prisma.anexo.update({
      where: { id },
      data: {
        estado: 'RECEBIDO',
        textoExtraido: null,
        detalhe: null,
        processadoEm: null,
      },
    });
    await this.registrarAcesso(anexo, usuarioRef, 'REPROCESSAR');
    await this.enfileirar(id);
  }

  async excluir(id: string, usuarioRef: string) {
    const anexo = await this.exigir(id);
    if (anexo.excluidoEm) return;
    await this.registrarAcesso(anexo, usuarioRef, 'EXCLUIR');
    await this.apagar(anexo, 'GESTOR');
  }

  /** Só contagem e disco. Nunca conteúdo. */
  async resumo() {
    const grupos = await this.prisma.anexo.groupBy({
      by: ['estado'],
      where: { excluidoEm: null },
      _count: { _all: true },
    });
    const uso = await this.usoDeDisco();
    return {
      total: grupos.reduce((soma, g) => soma + g._count._all, 0),
      porEstado: Object.fromEntries(
        grupos.map((g) => [g.estado, g._count._all]),
      ),
      usoDeDiscoPercentual: uso,
      alertaDeDisco: uso >= DISCO_ALERTA,
      bloqueado: uso >= DISCO_BLOQUEIO,
    };
  }

  /** F-15: 24 h sem confirmar ou 90 dias depois da decisão. */
  async varrer(agora = Date.now()) {
    try {
      const soltos = await this.prisma.anexo.findMany({
        where: {
          processoId: null,
          excluidoEm: null,
          recebidoEm: { lt: new Date(agora - RETENCAO_COLETA_MS) },
        },
      });
      for (const anexo of soltos)
        await this.apagar(anexo, 'COLETA_NAO_CONFIRMADA');
      const corte = new Date(agora - RETENCAO_DECISAO_MS);
      const decididos = await this.prisma.anexo.findMany({
        where: {
          excluidoEm: null,
          processo: {
            versoesResposta: {
              some: {
                decisao: { in: ['APROVADA', 'REPROVADA'] },
                decididaEm: { lt: corte },
              },
              none: {
                decisao: { in: ['APROVADA', 'REPROVADA'] },
                decididaEm: { gte: corte },
              },
            },
          },
        },
      });
      for (const anexo of decididos) await this.apagar(anexo, 'PRAZO');
      await this.limparTemporarios(agora);
    } catch (erro) {
      this.logger.error(
        `Falha na retenção de anexos (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
      );
    }
  }

  /** Temporário que sobrou de uma queda no meio do download: some depois de 1 hora. */
  private async limparTemporarios(agora: number) {
    const base = this.diretorio();
    for (const nome of await readdir(base).catch(() => [] as string[])) {
      if (!nome.startsWith('.tmp-')) continue;
      const caminho = join(base, nome);
      const info = await stat(caminho).catch(() => undefined);
      if (info && agora - info.mtimeMs > 60 * 60 * 1000)
        await rm(caminho, { force: true });
    }
  }

  /** Apaga arquivo e texto; fica o registro sem conteúdo (tipo, tamanho, data, motivo). */
  private async apagar(
    anexo: { id: string; chaveArquivo: string },
    motivo: string,
  ) {
    await rm(this.caminho(anexo.chaveArquivo), { force: true });
    await this.prisma.anexo.update({
      where: { id: anexo.id },
      data: {
        excluidoEm: new Date(),
        motivoExclusao: motivo,
        textoExtraido: null,
      },
    });
  }

  private registrarAcesso(
    anexo: { id: string; processoId: string | null },
    usuarioRef: string,
    acao: string,
  ) {
    return this.prisma.acessoAnexo.create({
      data: {
        anexoId: anexo.id,
        processoId: anexo.processoId,
        usuarioRef,
        acao,
      },
    });
  }

  private async exigir(id: string) {
    const anexo = await persistir(() =>
      this.prisma.anexo.findUnique({ where: { id } }),
    );
    if (!anexo) throw new ApplicationError(404, 'Anexo não encontrado.');
    return anexo;
  }
}
