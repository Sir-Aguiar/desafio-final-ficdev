import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import type { TrechoEncontrado } from './repositories/trecho.repository.js';
import { ApplicationError } from '../../common/errors/application-error.js';
import { EnvService } from '../../config/env.service.js';
import { EmbeddingService } from '../../infra/openai/embedding.service.js';
import type { BuscarTrechosDto } from './dto/buscar-trechos.dto.js';
import { mascarar } from '../ia/mascarar.js';
import { buscaAdministrativa } from '../ia/protecao-denuncia.js';
import { TrechoRepository } from './repositories/trecho.repository.js';

@Injectable()
export class RagService {
  constructor(
    @Inject(TrechoRepository)
    private readonly trechos: TrechoRepository,
    @Inject(EmbeddingService)
    private readonly embeddings: EmbeddingService,
    @Inject(EnvService) private readonly env: EnvService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  /**
   * `estruturado`: a consulta vem de dados do pedido (cenário e dado que
   * decide), não de texto livre do cidadão. Dispensa o vocabulário fixo, mas
   * segue mascarada.
   */
  async buscar(
    dados: BuscarTrechosDto,
    opcoes: { estruturado?: boolean } = {},
  ) {
    const inicio = Date.now();
    const referenciaId = randomUUID();
    let encontrados: TrechoEncontrado[];
    try {
      encontrados = await this.recuperar(dados, undefined, opcoes.estruturado);
    } catch (erro) {
      await this.auditoria.receber({
        chave: randomUUID(),
        referenciaId,
        referenciaTipo: 'ATENDIMENTO',
        etapa: 'CONSULTA_ACERVO',
        executorTipo: 'SISTEMA',
        resultado: 'FALHOU',
        ferramenta: 'BUSCAR_TRECHOS',
        duracaoMs: Date.now() - inicio,
        codigoErro: 'FALHA_CONSULTA_ACERVO',
        fontes: [],
      });
      throw erro;
    }
    await this.auditoria.receber({
      chave: randomUUID(),
      referenciaId,
      referenciaTipo: 'ATENDIMENTO',
      etapa: 'CONSULTA_ACERVO',
      executorTipo: 'SISTEMA',
      resultado: 'CONCLUIDA',
      ferramenta: 'BUSCAR_TRECHOS',
      duracaoMs: Date.now() - inicio,
      // Impressão do conteúdo institucional efetivamente lido; sem pergunta ou texto.
      fontes: encontrados.map((t) => ({
        documentoId: t.documentoId,
        versao:
          'SHA256_' +
          createHash('sha256').update(t.conteudo).digest('hex').toUpperCase(),
      })),
    });
    return {
      trechos: encontrados.map((trecho) => ({
        texto: trecho.conteudo,
        titulo: trecho.titulo,
        documentoId: trecho.documentoId,
        nomeArquivo: trecho.nomeArquivo,
        indice: trecho.indice,
        distancia: trecho.distancia,
        origem: trecho.origem,
      })),
    };
  }

  /** Catálogo para a classificação automática da pergunta. */
  servicosAtivos() {
    return this.trechos.servicosAtivos();
  }

  /** Também usado pela RespostaService, que redige a resposta. */
  async recuperar(
    dados: Pick<
      BuscarTrechosDto,
      'pergunta' | 'servicoCodigo' | 'limite' | 'canal'
    >,
    sinal?: AbortSignal,
    estruturado = false,
  ) {
    if (!estruturado && !buscaAdministrativa(dados.pergunta)) return [];
    const pergunta = mascarar(dados.pergunta);
    if (!pergunta) return [];

    const servico = await this.trechos.servicoAtivoPorCodigo(
      dados.servicoCodigo,
    );
    if (!servico) throw new ApplicationError(404, 'Serviço não encontrado.');

    const vetor = await this.embeddings.vetorizar(pergunta, {
      canal: dados.canal ?? 'SISTEMA',
      workflow: sinal ? 'WF-02' : 'BUSCAR_TRECHOS',
      sinal,
    });
    return this.trechos.buscar({
      vetor,
      servicoId: servico.id,
      limite: dados.limite,
      distanciaMaxima: this.env.get('RAG_DISTANCIA_MAXIMA'),
    });
  }
}
