import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { persistir } from '../../../infra/prisma/db.js';
import { ApplicationError } from '../../../common/errors/application-error.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { RelatorioRepository } from './relatorio.repository.js';
import { extrair } from './extrair.js';
import type { GerarDto } from '../dto/gerar.dto.js';
import { hash, conferir } from '../snapshot.js';
@Injectable()
export class PrismaRelatorioRepository implements RelatorioRepository {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  async gerar(d: GerarDto, autor: string) {
    // Uma transação concorrente pode ter iniciado antes do commit da primeira.
    try {
      return await this.gravarGeracao(d, autor);
    } catch (error) {
      if (
        !d.relatorioId &&
        error instanceof ApplicationError &&
        error.status === 409
      )
        return this.gravarGeracao(d, autor);
      throw error;
    }
  }
  private async gravarGeracao(d: GerarDto, autor: string) {
    const chave = 'rf08:' + hash([d.inicio, d.fim, d.categorias, d.situacoes]);
    const salvo = await persistir(() =>
      this.db.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${chave}))`;
          const atual = await tx.relatorioGerencial.findUnique({
            where: d.relatorioId ? { id: d.relatorioId } : { chave },
          });
          if (d.relatorioId && !atual)
            throw new ApplicationError(404, 'Relatório ausente.');
          const antigas = (atual?.versoes ?? []) as Prisma.JsonObject[];
          const ultima = antigas.at(-1);
          if (
            d.relatorioId &&
            (ultima?.versao !== d.versaoEsperada ||
              !['EM_CORRECAO', 'REPROVADO'].includes(atual!.situacao))
          )
            throw new ApplicationError(409, 'Recarregue o relatório.');
          const { pacote, texto, assinatura } = await extrair(tx, d);
          if (atual && ultima?.assinatura === assinatura && !d.relatorioId)
            return atual;
          const id = atual?.id ?? crypto.randomUUID();
          const valido = conferir(texto, pacote);
          await tx.eventoAuditoria.create({
            data: {
              chave: crypto.randomUUID(),
              referenciaId: id,
              referenciaTipo: 'RELATORIO',
              etapa: 'GERACAO',
              executorTipo: 'SERVIDOR',
              executorRef: autor,
              ferramenta: 'gerar_minuta_gerencial',
              resultado: valido ? 'CONCLUIDA' : 'FALHA',
              codigoErro: valido ? null : 'NUMERO_INVALIDO',
            },
          });
          if (!valido) return null;
          const versao = {
            versao: antigas.length + 1,
            texto,
            autor,
            origem: 'GERADA',
            criadaEm: pacote.versaoDados.extraidoEm,
            pacote,
            assinatura,
          };
          const data = {
            chave,
            pacote,
            versoes: [...antigas, versao],
            geradoEm: new Date(versao.criadaEm),
            situacao: 'AGUARDANDO_REVISAO',
            publicadaVersao: null,
          };
          if (!atual)
            return tx.relatorioGerencial.create({ data: { id, ...data } });
          return tx.relatorioGerencial.update({
            where: { id, revisao: atual.revisao },
            data: { ...data, revisao: { increment: 1 } },
          });
        },
        { isolationLevel: 'RepeatableRead' },
      ),
    );
    if (!salvo)
      throw new ApplicationError(422, 'Números inconsistentes na minuta.');
    return salvo;
  }
  async bloquear(id: string) {
    await persistir(() =>
      this.db.eventoAuditoria.create({
        data: {
          chave: crypto.randomUUID(),
          referenciaId: id,
          referenciaTipo: 'RELATORIO',
          etapa: 'PUBLICACAO',
          executorTipo: 'SISTEMA',
          resultado: 'BLOQUEADA',
          codigoErro: 'PUBLICACAO_SEM_APROVACAO',
        },
      }),
    );
  }
  listar() {
    return persistir(() =>
      this.db.relatorioGerencial.findMany({ orderBy: { geradoEm: 'desc' } }),
    );
  }
  buscar(id: string) {
    return persistir(() =>
      this.db.relatorioGerencial.findUnique({ where: { id } }),
    );
  }
  receber(
    chave: string,
    pacote: Prisma.InputJsonValue,
    versoes: Prisma.InputJsonValue,
    id?: string,
    versaoEsperada?: number,
  ) {
    return persistir(() =>
      this.db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${chave}))`;
        const reciboChave = `recebimento-relatorio:${chave}`;
        const hash = createHash('sha256')
          .update(JSON.stringify({ pacote, versoes, id, versaoEsperada }))
          .digest('hex');
        const recibo = await tx.eventoAuditoria.findUnique({
          where: { chave: reciboChave },
        });
        if (recibo) {
          if (recibo.ferramenta !== hash)
            throw new ApplicationError(
              409,
              'Chave reutilizada com outro conteudo.',
            );
          return tx.relatorioGerencial.findUniqueOrThrow({
            where: { id: recibo.referenciaId },
          });
        }
        let salvo;
        if (id) {
          const atual = await tx.relatorioGerencial.findUnique({
            where: { id },
          });
          if (!atual) throw new ApplicationError(404, 'Relatorio ausente.');
          const anteriores = atual.versoes as Prisma.JsonObject[];
          if (
            !['EM_CORRECAO', 'REPROVADO'].includes(atual.situacao) ||
            anteriores.at(-1)?.versao !== versaoEsperada
          )
            throw new ApplicationError(409, 'Versao nao aguarda correcao.');
          const nova = (versoes as Prisma.JsonObject[])[0];
          const { count } = await tx.relatorioGerencial.updateMany({
            where: { id, revisao: atual.revisao },
            data: {
              pacote,
              versoes: [
                ...anteriores,
                { ...nova, versao: versaoEsperada! + 1 },
              ],
              situacao: 'AGUARDANDO_REVISAO',
              revisao: { increment: 1 },
              publicadaVersao: null,
            },
          });
          if (!count)
            throw new ApplicationError(409, 'Recarregue o relatorio.');
          salvo = await tx.relatorioGerencial.findUniqueOrThrow({
            where: { id },
          });
        } else
          salvo = await tx.relatorioGerencial.create({
            data: { chave, pacote, versoes },
          });
        await tx.eventoAuditoria.create({
          data: {
            chave: reciboChave,
            referenciaId: salvo.id,
            referenciaTipo: 'RELATORIO',
            etapa: 'RECEPCAO',
            executorTipo: 'SISTEMA',
            resultado: 'CONCLUIDA',
            ferramenta: hash,
          },
        });
        return salvo;
      }),
    );
  }
  atualizar(
    id: string,
    revisao: number,
    dados: Prisma.RelatorioGerencialUpdateManyMutationInput,
    autor: string | null,
    decisao?: string,
  ) {
    return persistir(() =>
      this.db.$transaction(async (tx) => {
        const { count } = await tx.relatorioGerencial.updateMany({
          where: { id, revisao },
          data: { ...dados, revisao: { increment: 1 } },
        });
        if (!count)
          throw new ApplicationError(409, 'Relatorio alterado. Recarregue.');
        await tx.eventoAuditoria.create({
          data: {
            chave: `relatorio:${id}:${revisao}`,
            referenciaId: id,
            referenciaTipo: 'RELATORIO',
            etapa: 'REVISAO_HUMANA',
            executorTipo: autor ? 'SERVIDOR' : 'SISTEMA',
            executorRef: autor,
            resultado: 'CONCLUIDA',
            decisao,
          },
        });
      }),
    );
  }
}
