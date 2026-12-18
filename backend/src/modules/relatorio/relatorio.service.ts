import { conferir, type montar } from './snapshot.js';
import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../common/errors/application-error.js';
import { RelatorioRepository } from './repositories/relatorio.repository.js';
import type {
  ReceberRelatorioDto,
  TextoRelatorioDto,
  DecidirRelatorioDto,
} from './dto/relatorio.dto.js';
import type {
  RelatorioGerencial,
  Prisma,
} from '../../generated/prisma/client.js';
type Versao = {
  versao: number;
  texto: string;
  criadaEm: string;
  autor: string;
  origem: string;
  assinatura?: string;
};
@Injectable()
export class RelatorioService {
  constructor(
    @Inject(RelatorioRepository) private readonly repo: RelatorioRepository,
  ) {}
  async gerar(d: import('./dto/gerar.dto.js').GerarDto, autor: string) {
    return this.apresentar(await this.repo.gerar(d, autor));
  }
  private apresentar(r: RelatorioGerencial) {
    return {
      id: r.id,
      ...(r.pacote as object),
      geradoEm: r.geradoEm,
      situacao: r.situacao,
      versaoAtual: (r.versoes as Versao[]).at(-1)!.versao,
      versoes: r.versoes,
      decisoes: r.decisoes,
    };
  }
  async listar(situacao?: string) {
    return (await this.repo.listar())
      .filter((r) => !situacao || r.situacao === situacao)
      .map((r) => this.apresentar(r));
  }
  async exigir(id: string) {
    const r = await this.repo.buscar(id);
    if (!r) throw new ApplicationError(404, 'Relatorio ausente.');
    return r;
  }
  async buscar(id: string) {
    return this.apresentar(await this.exigir(id));
  }
  async receber(chave: string, dados: ReceberRelatorioDto) {
    if (!/^[0-9a-f-]{36}$/i.test(chave ?? ''))
      throw new ApplicationError(400, 'Informe chave UUID de idempotencia.');
    const { texto, relatorioId, versaoEsperada, ...pacote } = dados;
    return this.apresentar(
      await this.repo.receber(
        chave,
        pacote,
        [
          {
            versao: 1,
            texto,
            criadaEm: pacote.versaoDados.extraidoEm,
            autor: 'Geracao automatica',
            origem: 'GERADA',
            pacote,
          },
        ],
        relatorioId,
        versaoEsperada,
      ),
    );
  }
  async editar(id: string, dados: TextoRelatorioDto, autor: string) {
    const r = await this.exigir(id);
    const versoes = r.versoes as Versao[];
    if (r.situacao !== 'AGUARDANDO_REVISAO')
      throw new ApplicationError(
        422,
        'Somente minuta aguardando revisao pode ser editada.',
      );
    if (versoes.at(-1)!.versao !== dados.versao)
      throw new ApplicationError(409, 'Versao desatualizada.');
    if (
      versoes.at(-1)?.assinatura &&
      !conferir(dados.texto, r.pacote as ReturnType<typeof montar>['pacote'])
    ) {
      throw new ApplicationError(
        422,
        'O texto contém números ausentes dos indicadores.',
      );
    }
    await this.repo.atualizar(
      id,
      r.revisao,
      {
        versoes: [
          ...versoes,
          {
            versao: dados.versao + 1,
            texto: dados.texto,
            autor,
            criadaEm: new Date().toISOString(),
            origem: 'EDITADA',
            pacote: r.pacote as Prisma.JsonObject,
            ...(versoes.at(-1)?.assinatura
              ? { assinatura: versoes.at(-1)!.assinatura }
              : {}),
          },
        ],
        publicadaVersao: null,
      },
      autor,
    );
    return this.buscar(id);
  }
  async decidir(id: string, dados: DecidirRelatorioDto, autor: string) {
    const r = await this.exigir(id);
    if (
      r.situacao !== 'AGUARDANDO_REVISAO' ||
      (r.versoes as Versao[]).at(-1)!.versao !== dados.versao
    )
      throw new ApplicationError(409, 'Recarregue o relatorio.');
    if (dados.decisao !== 'APROVADO' && !dados.justificativa)
      throw new ApplicationError(422, 'Informe justificativa.');
    const decisoes = [
      ...(r.decisoes as Prisma.JsonObject[]),
      {
        id: crypto.randomUUID(),
        versao: dados.versao,
        decisao: dados.decisao,
        revisor: autor,
        decididaEm: new Date().toISOString(),
        justificativa: dados.justificativa ?? null,
      },
    ];
    await this.repo.atualizar(
      id,
      r.revisao,
      {
        situacao: dados.decisao === 'CORRECAO' ? 'EM_CORRECAO' : dados.decisao,
        decisoes,
        publicadaVersao: dados.decisao === 'APROVADO' ? dados.versao : null,
      },
      autor,
      dados.decisao,
    );
    return this.buscar(id);
  }
  async publicada(id: string) {
    const r = await this.exigir(id);
    if (!r.publicadaVersao) {
      await this.repo.bloquear(id);
      throw new ApplicationError(422, 'Publicacao sem aprovacao bloqueada.');
    }
    return (r.versoes as Versao[]).find((v) => v.versao === r.publicadaVersao);
  }
}
