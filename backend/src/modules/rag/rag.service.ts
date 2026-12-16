import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../common/errors/application-error.js';
import { EnvService } from '../../config/env.service.js';
import { EmbeddingService } from '../../infra/openai/embedding.service.js';
import type { BuscarTrechosDto } from './dto/buscar-trechos.dto.js';
import { TrechoRepository } from './repositories/trecho.repository.js';

@Injectable()
export class RagService {
  constructor(
    @Inject(TrechoRepository)
    private readonly trechos: TrechoRepository,
    @Inject(EmbeddingService)
    private readonly embeddings: EmbeddingService,
    @Inject(EnvService) private readonly env: EnvService,
  ) {}

  async buscar(dados: BuscarTrechosDto) {
    const servico = await this.trechos.servicoAtivoPorCodigo(
      dados.servicoCodigo,
    );
    if (!servico) throw new ApplicationError(404, 'Serviço não encontrado.');

    const vetor = await this.embeddings.vetorizar(dados.pergunta);
    const encontrados = await this.trechos.buscar({
      vetor,
      servicoId: servico.id,
      limite: dados.limite,
      distanciaMaxima: this.env.get('RAG_DISTANCIA_MAXIMA'),
    });

    return {
      trechos: encontrados.map((trecho) => ({
        texto: trecho.conteudo,
        titulo: trecho.titulo,
        documentoId: trecho.documentoId,
        nomeArquivo: trecho.nomeArquivo,
        indice: trecho.indice,
        distancia: trecho.distancia,
      })),
    };
  }
}
