import { extname } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../common/errors/application-error.js';
import { ArquivoService } from '../../infra/arquivos/arquivo.service.js';
import {
  extensoesArquivo,
  limiteArquivo,
  mensagemExtensao,
} from '../../infra/arquivos/limites.js';
import { FilaService } from '../../infra/fila/fila.service.js';
import { FILA_INGESTAO } from '../../infra/fila/filas.js';
import { CatalogoRepository } from '../catalogo/repositories/catalogo.repository.js';
import type { CreateDocumentoDto } from './dto/create-documento.dto.js';
import type { GetDocumentosQueryDto } from './dto/get-documentos-query.dto.js';
import type { GetIngestaoQueryDto } from './dto/get-ingestao-query.dto.js';
import type { GetTrechosQueryDto } from './dto/get-trechos-query.dto.js';
import type { UpdateDocumentoDto } from './dto/update-documento.dto.js';
import type { OrigemDoJob } from './repositories/documento.repository.js';
import { DocumentoRepository } from './repositories/documento.repository.js';
import { tiposDocumento } from './tipos.js';

export interface ArquivoRecebido {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

@Injectable()
export class DocumentoService {
  constructor(
    @Inject(DocumentoRepository)
    private readonly documentos: DocumentoRepository,
    @Inject(CatalogoRepository)
    private readonly catalogo: CatalogoRepository,
    private readonly arquivos: ArquivoService,
    private readonly fila: FilaService,
  ) {}

  listarTipos() {
    return tiposDocumento;
  }

  listarServicos() {
    return this.catalogo.listarAtivos();
  }

  listar(query: GetDocumentosQueryDto) {
    return this.documentos.listar(query);
  }

  async buscar(id: string) {
    const documento = await this.documentos.buscarGestao(id);
    if (!documento)
      throw new ApplicationError(404, 'Documento não encontrado.');
    return documento;
  }

  async listarTrechos(id: string, query: GetTrechosQueryDto) {
    const documento = await this.documentos.buscar(id);
    if (!documento)
      throw new ApplicationError(404, 'Documento não encontrado.');
    return this.documentos.listarTrechos(id, query);
  }

  async criar(
    dados: CreateDocumentoDto,
    cadastradoPorId: string,
    arquivo?: ArquivoRecebido,
  ) {
    this.validarArquivo(arquivo);
    await this.exigirServico(dados.servico);
    const gravado = await this.arquivos.gravar(
      arquivo.buffer,
      arquivo.originalname,
    );
    let documento;
    try {
      documento = await this.documentos.criar({
        titulo: dados.titulo,
        tipo: dados.tipo,
        servicoId: dados.servico,
        cadastradoPorId,
        descricao: dados.descricao,
        autor: dados.autor,
        inicioVigencia: dados.inicioVigencia,
        fimVigencia: dados.fimVigencia,
        tags: dados.tags,
        modeloEmbedding: dados.modelo,
        chaveArquivo: gravado.chave,
        nomeArquivo: nomeDoArquivo(arquivo.originalname),
        mimeType: arquivo.mimetype || 'application/octet-stream',
        tamanhoBytes: gravado.tamanho,
      });
    } catch (erro) {
      await this.arquivos.remover(gravado.chave);
      if (erro instanceof ApplicationError) throw erro;
      throw new ApplicationError(500, 'Falha de persistência.', erro);
    }
    try {
      await this.enfileirar(documento);
    } catch (erro) {
      if (erro instanceof ApplicationError) throw erro;
      throw new ApplicationError(
        503,
        'O documento foi salvo, mas a indexação não foi enfileirada.',
        erro,
      );
    }
    return documento;
  }

  async editar(id: string, dados: UpdateDocumentoDto) {
    if (dados.servico) await this.exigirServico(dados.servico);
    try {
      const documento = await this.documentos.editar(id, {
        titulo: dados.titulo,
        tipo: dados.tipo,
        servicoId: dados.servico,
        descricao: dados.descricao,
        autor: dados.autor,
        inicioVigencia: dados.inicioVigencia,
        fimVigencia: dados.fimVigencia,
        tags: dados.tags,
        ativo: dados.ativo,
      });
      if (!documento) {
        throw new ApplicationError(404, 'Documento não encontrado.');
      }
      return documento;
    } catch (erro) {
      if (erro instanceof ApplicationError) throw erro;
      throw new ApplicationError(500, 'Falha de persistência.', erro);
    }
  }

  async abrir(id: string) {
    const documento = await this.buscar(id);
    const stream = await this.arquivos.abrir(documento.chaveArquivo);
    return { documento, stream };
  }

  listarIngestao(query: GetIngestaoQueryDto) {
    return this.documentos.listarJobs(query);
  }

  async reindexar(id: string) {
    const documento = await this.buscar(id);
    if (!documento.ativo)
      throw new ApplicationError(422, 'Ative o documento antes de reindexar.');
    try {
      return await this.enfileirar(documento);
    } catch (erro) {
      if (erro instanceof ApplicationError) throw erro;
      throw new ApplicationError(
        503,
        'A indexação não foi enfileirada. Tente de novo.',
        erro,
      );
    }
  }

  private async enfileirar(documento: OrigemDoJob) {
    const { job, novo } = await this.documentos.abrirJob(documento);
    if (!novo) {
      return {
        documentoId: documento.id,
        jobId: job.id,
        versao: job.versao,
        situacao: job.situacao,
        repetido: true,
        mensagemId: null,
      };
    }
    try {
      const mensagemId = await this.fila.publish(FILA_INGESTAO, {
        ...mensagemIngestao(documento),
        jobId: job.id,
        versao: job.versao,
      });
      await this.documentos.registrarFila(job.id, mensagemId);
      return {
        documentoId: documento.id,
        jobId: job.id,
        versao: job.versao,
        situacao: job.situacao,
        repetido: false,
        mensagemId,
      };
    } catch (erro) {
      try {
        await this.documentos.marcarFalha(
          job.id,
          'FILA_INDISPONIVEL',
          'A indexação não foi enfileirada.',
        );
      } catch {
        // A resposta segue a falha da fila. O job aberto expira e libera nova tentativa.
      }
      throw erro;
    }
  }

  private async exigirServico(id: string) {
    const servico = await this.catalogo.buscar(id);
    if (!servico) throw new ApplicationError(404, 'Serviço não encontrado.');
    return servico;
  }

  private validarArquivo(
    arquivo?: ArquivoRecebido,
  ): asserts arquivo is ArquivoRecebido {
    if (!arquivo?.buffer) {
      throw new ApplicationError(400, 'Escolha um arquivo.');
    }
    const extensao = extname(arquivo.originalname).toLowerCase();
    if (!extensoesArquivo.some((item) => item === extensao)) {
      throw new ApplicationError(400, mensagemExtensao);
    }
    const tamanho = arquivo.buffer.length || arquivo.size;
    if (tamanho <= 0) {
      throw new ApplicationError(400, 'Escolha um arquivo com conteúdo.');
    }
    if (tamanho > limiteArquivo) {
      throw new ApplicationError(400, 'Escolha um arquivo de até 25 MB.');
    }
  }
}

function nomeDoArquivo(nomeOriginal: string) {
  const nome = nomeOriginal.split(/[/\\]/).pop()?.trim();
  return nome || 'documento';
}

function mensagemIngestao(documento: {
  id: string;
  chaveArquivo: string;
  nomeArquivo: string;
  titulo: string;
  tipo: string;
  servicoId: string;
  modeloEmbedding: string;
  descricao?: string | null;
  autor?: string | null;
  inicioVigencia?: Date | null;
  fimVigencia?: Date | null;
  tags?: string[];
}) {
  return {
    documentoId: documento.id,
    chaveArquivo: documento.chaveArquivo,
    nomeArquivo: documento.nomeArquivo,
    titulo: documento.titulo,
    tipo: documento.tipo,
    servicoId: documento.servicoId,
    modeloEmbedding: documento.modeloEmbedding,
    descricao: documento.descricao ?? null,
    autor: documento.autor ?? null,
    inicioVigencia: dataIso(documento.inicioVigencia),
    fimVigencia: dataIso(documento.fimVigencia),
    tags: documento.tags ?? [],
  };
}

function dataIso(data?: Date | null) {
  if (!data) return null;
  const dia = String(data.getUTCDate()).padStart(2, '0');
  const mes = String(data.getUTCMonth() + 1).padStart(2, '0');
  return `${data.getUTCFullYear()}-${mes}-${dia}`;
}
