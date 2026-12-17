import { ApplicationError } from '../../common/errors/application-error.js';
import type { EventoDto, GetAuditoriaDto } from './dto/auditoria.dto.js';
import { Inject, Injectable } from '@nestjs/common';
import { AuditoriaRepository } from './repositories/auditoria.repository.js';
@Injectable()
export class AuditoriaService {
  constructor(
    @Inject(AuditoriaRepository) private readonly repo: AuditoriaRepository,
  ) {}
  receber(dados: EventoDto) {
    return this.repo.receber(dados);
  }
  async listar(query: GetAuditoriaDto) {
    if (query.inicio && query.fim && query.fim < query.inicio)
      throw new ApplicationError(400, 'Informe periodo valido.');
    let registros = (await this.repo.listar()).map((r) => ({
      id: r.id,
      ocorridoEm: r.ocorridoEm,
      referencia: {
        tipo: r.referenciaTipo,
        rotulo: r.referenciaRotulo ?? r.referenciaId,
        href:
          r.referenciaTipo === 'ATENDIMENTO'
            ? '/acervo/consulta'
            : r.referenciaTipo === 'RELATORIO'
              ? `/painel/relatorios/${r.referenciaId}`
              : `/manifestacoes/${r.referenciaId}`,
      },
      etapa: r.etapa,
      executor: { tipo: r.executorTipo, nome: r.executorNome ?? null },
      ferramenta: r.ferramenta,
      resultado: r.resultado,
      duracaoMs: r.duracaoMs,
      tentativa: r.tentativa,
      fontes: r.fontesLidas ?? [],
      modelo: r.modelo,
      codigoErro: r.codigoErro,
      decisao: r.decisao ? { descricao: r.decisao, justificativa: null } : null,
    }));
    const dia = (d: Date) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Cuiaba' }).format(
        d,
      );
    registros = registros.filter(
      (r) =>
        (!query.inicio || dia(r.ocorridoEm) >= query.inicio) &&
        (!query.fim || dia(r.ocorridoEm) <= query.fim) &&
        (!query.etapa || r.etapa === query.etapa) &&
        (!query.resultado || r.resultado === query.resultado) &&
        (!query.executor || r.executor.tipo === query.executor) &&
        (!query.busca || r.referencia.rotulo.includes(query.busca)),
    );
    const total = registros.length;
    return {
      registros: registros.slice(
        (query.page - 1) * query.limit,
        query.page * query.limit,
      ),
      total,
      page: query.page,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
      resumo: {
        total: registros.length,
        falhas: registros.filter((r) => r.resultado === 'FALHOU').length,
        novasTentativas: registros.filter(
          (r) => r.resultado === 'NOVA_TENTATIVA',
        ).length,
        decisoesHumanas: registros.filter((r) => r.decisao).length,
      },
    };
  }
}
