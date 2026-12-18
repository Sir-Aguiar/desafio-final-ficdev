import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { persistir } from '../../../infra/prisma/db.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { TIPO_DENUNCIA } from '../../item/item.js';
import type { ListaReplayDto } from '../dto/trilha.dto.js';
import {
  MACROETAPAS,
  type Canal,
  type EstadoAtendimento,
  type Macroetapa,
  type PassoValido,
} from '../trilha.tipos.js';
import {
  TrilhaRepository,
  type Cabecalho,
  type LinhaLista,
  type LinhaPasso,
  type ResultadoGravacao,
  type SomaMacroetapa,
  type SomaTotal,
} from './trilha.repository.js';

type LinhaBruta = Omit<LinhaLista, 'passos' | 'falhas'> & {
  passos: number | null;
  falhas: number | null;
};

@Injectable()
export class PrismaTrilhaRepository implements TrilhaRepository {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  gravar(passo: PassoValido, em: Date): Promise<ResultadoGravacao> {
    return persistir(() =>
      this.db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${passo.atendimentoRef}))`;
        if (
          await tx.sigiloAtendimento.findUnique({
            where: { atendimentoRef: passo.atendimentoRef },
          })
        )
          return 'SIGILO';
        if (await tx.passoAtendimento.findUnique({ where: { chave: passo.chave } }))
          return 'DUPLICADO';
        let sequencia = passo.sequencia;
        const ocupada =
          sequencia !== undefined &&
          (await tx.passoAtendimento.findUnique({
            where: {
              atendimentoRef_sequencia: {
                atendimentoRef: passo.atendimentoRef,
                sequencia,
              },
            },
            select: { id: true },
          }));
        if (sequencia === undefined || ocupada) {
          const { _max } = await tx.passoAtendimento.aggregate({
            where: { atendimentoRef: passo.atendimentoRef },
            _max: { sequencia: true },
          });
          sequencia = (_max.sequencia ?? 0) + 1;
        }
        await tx.passoAtendimento.create({
          data: {
            chave: passo.chave,
            atendimentoRef: passo.atendimentoRef,
            sequencia,
            ocorridoEm: em,
            duracaoMs: passo.duracaoMs,
            canal: passo.canal,
            origem: passo.origem,
            no: passo.no,
            macroetapa: passo.macroetapa,
            passoAntes: passo.passoAntes,
            passoDepois: passo.passoDepois,
            decisao: passo.decisao,
            ferramenta: passo.ferramenta,
            motor: passo.motor,
            resultado: passo.resultado,
            tentativa: passo.tentativa?.atual,
            tentativaMaximo: passo.tentativa?.maximo,
            codigoErro: passo.codigoErro,
            fontes: passo.fontes,
            referencias: passo.referencias,
            versaoFluxo: passo.versaoFluxo,
            fluxo: passo.fluxo,
            desfecho: passo.desfecho,
            processoId: passo.processoId,
            modelo: passo.modelo,
            tokensEntrada: passo.tokensEntrada,
            tokensSaida: passo.tokensSaida,
            custoUsd: passo.custoUsd,
          },
        });
        const processoId =
          passo.processoId ??
          (passo.protocolo
            ? (
                await tx.processo.findUnique({
                  where: { protocolo: passo.protocolo },
                  select: { id: true },
                })
              )?.id
            : undefined);
        if (processoId && !passo.processoId)
          await tx.passoAtendimento.update({
            where: { chave: passo.chave },
            data: { processoId },
          });
        const falhas = passo.resultado === 'FALHOU' ? 1 : 0;
        const tentativas = passo.resultado === 'NOVA_TENTATIVA' ? 1 : 0;
        await tx.atendimentoTrilha.upsert({
          where: { atendimentoRef: passo.atendimentoRef },
          create: {
            atendimentoRef: passo.atendimentoRef,
            canal: passo.canal,
            iniciadoEm: em,
            ultimoEm: em,
            passos: 1,
            falhas,
            tentativas,
            fluxo: passo.fluxo,
            desfecho: passo.desfecho,
            processoId,
            tokensEntrada: passo.tokensEntrada ?? 0,
            tokensSaida: passo.tokensSaida ?? 0,
            custoUsd: passo.custoUsd ?? 0,
          },
          update: {
            ultimoEm: em,
            passos: { increment: 1 },
            falhas: { increment: falhas },
            tentativas: { increment: tentativas },
            ...(passo.fluxo && { fluxo: passo.fluxo }),
            ...(passo.desfecho && { desfecho: passo.desfecho }),
            ...(processoId && { processoId }),
            tokensEntrada: { increment: passo.tokensEntrada ?? 0 },
            tokensSaida: { increment: passo.tokensSaida ?? 0 },
            custoUsd: { increment: passo.custoUsd ?? 0 },
          },
        });
        return 'GRAVADO';
      }),
    );
  }

  async marcarSigilo(ref: string, canal: Canal) {
    await persistir(() =>
      this.db.sigiloAtendimento.upsert({
        where: { atendimentoRef: ref },
        create: { atendimentoRef: ref, canal },
        update: {},
      }),
    );
  }

  listar(filtros: ListaReplayDto) {
    return persistir(async () => {
      const f = filtros;
      const condicoes: Prisma.Sql[] = [];
      if (f.inicio)
        condicoes.push(
          Prisma.sql`inicio >= (${f.inicio}::date)::timestamp AT TIME ZONE 'America/Cuiaba'`,
        );
      if (f.fim)
        condicoes.push(
          Prisma.sql`inicio < ((${f.fim}::date) + 1)::timestamp AT TIME ZONE 'America/Cuiaba'`,
        );
      if (f.canal) condicoes.push(Prisma.sql`canal = ${f.canal}`);
      if (f.estado) condicoes.push(Prisma.sql`estado = ${f.estado}`);
      if (f.fluxo) condicoes.push(Prisma.sql`fluxo = ${f.fluxo}`);
      if (f.desfecho) condicoes.push(Prisma.sql`desfecho = ${f.desfecho}`);
      if (f.comFalha === true) condicoes.push(Prisma.sql`falhas > 0`);
      if (f.comFalha === false) condicoes.push(Prisma.sql`falhas = 0`);
      if (f.protocolo) condicoes.push(Prisma.sql`protocolo = ${f.protocolo}`);
      const onde = condicoes.length
        ? Prisma.sql`WHERE ${Prisma.join(condicoes, ' AND ')}`
        : Prisma.empty;
      const base = Prisma.sql`
        WITH base AS (
          SELECT a."atendimentoRef" AS ref, 'COM_TRILHA'::text AS estado, a.canal,
                 a."iniciadoEm" AS inicio, a.fluxo, a.desfecho, a.passos, a.falhas, p.protocolo
            FROM operacao."AtendimentoTrilha" a
            LEFT JOIN operacao."Processo" p ON p.id = a."processoId"
            LEFT JOIN operacao."ConteudoProcesso" c ON c."processoId" = a."processoId"
           WHERE NOT EXISTS (SELECT 1 FROM operacao."SigiloAtendimento" s
                              WHERE s."atendimentoRef" = a."atendimentoRef")
             AND COALESCE(c.tipo, '') <> ${TIPO_DENUNCIA}
          UNION ALL
          SELECT s."atendimentoRef", 'SIGILO', s.canal, s."marcadoEm",
                 NULL, NULL, NULL::integer, NULL::integer, NULL
            FROM operacao."SigiloAtendimento" s
          UNION ALL
          SELECT p.id, 'SIGILO', NULL, p."abertoEm", NULL, NULL, NULL::integer, NULL::integer, NULL
            FROM operacao."Processo" p
            JOIN operacao."ConteudoProcesso" c ON c."processoId" = p.id
           WHERE c.tipo = ${TIPO_DENUNCIA}
             AND NOT EXISTS (SELECT 1 FROM operacao."AtendimentoTrilha" a WHERE a."processoId" = p.id)
          UNION ALL
          SELECT p.id, 'SEM_TRILHA', NULL, p."abertoEm", NULL, NULL, NULL::integer, NULL::integer, p.protocolo
            FROM operacao."Processo" p
            LEFT JOIN operacao."ConteudoProcesso" c ON c."processoId" = p.id
           WHERE COALESCE(c.tipo, '') <> ${TIPO_DENUNCIA}
             AND NOT EXISTS (SELECT 1 FROM operacao."AtendimentoTrilha" a WHERE a."processoId" = p.id)
        )`;
      const [linhas, contagem] = await Promise.all([
        this.db.$queryRaw<LinhaBruta[]>`${base}
          SELECT ref::text AS ref, estado, canal, inicio, fluxo, desfecho, passos, falhas, protocolo
            FROM base ${onde}
           ORDER BY inicio DESC, ref
           LIMIT ${f.limit} OFFSET ${(f.page - 1) * f.limit}`,
        this.db.$queryRaw<{ total: bigint }[]>`${base}
          SELECT count(*) AS total FROM base ${onde}`,
      ]);
      return {
        linhas: linhas as LinhaLista[],
        total: Number(contagem[0]?.total ?? 0),
      };
    });
  }

  async estadoDe(ref: string): Promise<EstadoAtendimento | null> {
    return persistir(async () => {
      if (await this.db.sigiloAtendimento.findUnique({ where: { atendimentoRef: ref } }))
        return 'SIGILO';
      const trilha = await this.db.atendimentoTrilha.findUnique({
        where: { atendimentoRef: ref },
        select: { processoId: true },
      });
      const processoId = trilha?.processoId ?? (trilha ? null : ref);
      const conteudo = processoId
        ? await this.db.conteudoProcesso.findUnique({
            where: { processoId },
            select: { tipo: true },
          })
        : null;
      if (conteudo?.tipo === TIPO_DENUNCIA) return 'SIGILO';
      if (trilha) return 'COM_TRILHA';
      if (!processoId) return null;
      const processo = await this.db.processo.findUnique({
        where: { id: processoId },
        select: { id: true },
      });
      return processo ? 'SEM_TRILHA' : null;
    });
  }

  async cabecalho(ref: string): Promise<Cabecalho | null> {
    return persistir(async () => {
      const a = await this.db.atendimentoTrilha.findUnique({
        where: { atendimentoRef: ref },
      });
      if (!a) return null;
      const processo = a.processoId
        ? await this.db.processo.findUnique({
            where: { id: a.processoId },
            select: { protocolo: true },
          })
        : null;
      return {
        atendimentoRef: a.atendimentoRef,
        canal: a.canal as Canal,
        iniciadoEm: a.iniciadoEm,
        ultimoEm: a.ultimoEm,
        fluxo: a.fluxo,
        desfecho: a.desfecho,
        processoId: a.processoId,
        protocolo: processo?.protocolo ?? null,
      };
    });
  }

  passos(ref: string, de: number, limite: number): Promise<LinhaPasso[]> {
    return persistir(async () => {
      const linhas = await this.db.passoAtendimento.findMany({
        where: { atendimentoRef: ref, sequencia: { gte: de } },
        orderBy: { sequencia: 'asc' },
        take: limite + 1,
      });
      return linhas.map((l) => ({
        sequencia: l.sequencia,
        ocorridoEm: l.ocorridoEm,
        no: l.no,
        macroetapa: l.macroetapa,
        origem: l.origem,
        passoAntes: l.passoAntes,
        passoDepois: l.passoDepois,
        decisao: l.decisao,
        ferramenta: l.ferramenta,
        motor: l.motor,
        resultado: l.resultado,
        duracaoMs: l.duracaoMs,
        tentativa: l.tentativa,
        tentativaMaximo: l.tentativaMaximo,
        codigoErro: l.codigoErro,
        fontes: l.fontes,
        referencias: l.referencias,
        versaoFluxo: l.versaoFluxo,
        modelo: l.modelo,
        tokensEntrada: l.tokensEntrada,
        tokensSaida: l.tokensSaida,
        custoUsd: l.custoUsd === null ? null : Number(l.custoUsd),
      }));
    });
  }

  async somas(ref: string) {
    return persistir(async () => {
      const [grupos, total, ultimo] = await Promise.all([
        this.db.$queryRaw<
          {
            macroetapa: string;
            passos: bigint;
            duracao: bigint;
            falhas: bigint;
            novas: bigint;
          }[]
        >`SELECT macroetapa, count(*) AS passos, COALESCE(sum("duracaoMs"), 0) AS duracao,
                 count(*) FILTER (WHERE resultado = 'FALHOU') AS falhas,
                 count(*) FILTER (WHERE resultado = 'NOVA_TENTATIVA') AS novas
            FROM operacao."PassoAtendimento"
           WHERE "atendimentoRef" = ${ref}::uuid
           GROUP BY macroetapa`,
        this.db.passoAtendimento.aggregate({
          where: { atendimentoRef: ref },
          _sum: { tokensEntrada: true, tokensSaida: true, custoUsd: true },
        }),
        this.db.passoAtendimento.findFirst({
          where: { atendimentoRef: ref },
          orderBy: { sequencia: 'desc' },
          select: { macroetapa: true },
        }),
      ]);
      const porMacroetapa: SomaMacroetapa[] = grupos
        .filter((g) => (MACROETAPAS as readonly string[]).includes(g.macroetapa))
        .map((g) => ({
          macroetapa: g.macroetapa as Macroetapa,
          passos: Number(g.passos),
          duracaoMs: Number(g.duracao),
          falhas: Number(g.falhas),
          novasTentativas: Number(g.novas),
        }));
      const soma: SomaTotal = {
        tokensEntrada: total._sum.tokensEntrada ?? 0,
        tokensSaida: total._sum.tokensSaida ?? 0,
        custoUsd: Number(total._sum.custoUsd ?? 0),
      };
      const ultima = (MACROETAPAS as readonly string[]).includes(
        ultimo?.macroetapa ?? '',
      )
        ? (ultimo?.macroetapa as Macroetapa)
        : null;
      return { porMacroetapa, total: soma, ultimaMacroetapa: ultima };
    });
  }

  auditoriaDe(processoId: string) {
    return persistir(async () => {
      const grupos = await this.db.eventoAuditoria.groupBy({
        by: ['etapa', 'resultado'],
        where: { referenciaId: processoId },
        _count: { _all: true },
      });
      const soma = (f: (g: (typeof grupos)[number]) => boolean) =>
        grupos.filter(f).reduce((t, g) => t + g._count._all, 0);
      return {
        eventos: soma(() => true),
        falhas: soma((g) => g.resultado === 'FALHOU'),
        revisaoHumana: soma((g) => g.etapa === 'REVISAO_HUMANA' || g.etapa === 'PUBLICACAO'),
      };
    });
  }

  async titulosDeDocumentos(ids: string[]) {
    if (!ids.length) return new Map<string, string>();
    const docs = await persistir(() =>
      this.db.documento.findMany({
        where: { id: { in: ids } },
        select: { id: true, titulo: true },
      }),
    );
    return new Map(docs.map((d) => [d.id, d.titulo]));
  }

  async registrarAcesso(usuarioRef: string, ref: string) {
    await persistir(() =>
      this.db.acessoReplay.create({
        data: { usuarioRef, atendimentoRef: ref },
      }),
    );
  }

  async apagarVencidos(corte: Date, lote: number) {
    return persistir(async () => {
      let passos = 0;
      let atendimentos = 0;
      let sigilos = 0;
      for (;;) {
        // Passo com mais de 12 meses, ou de processo que não existe mais.
        const n = await this.db.$executeRaw`
          DELETE FROM operacao."PassoAtendimento"
           WHERE id IN (
             SELECT id FROM operacao."PassoAtendimento" p
              WHERE p."ocorridoEm" < ${corte}
                 OR (p."processoId" IS NOT NULL AND NOT EXISTS (
                      SELECT 1 FROM operacao."Processo" x WHERE x.id = p."processoId"))
              LIMIT ${lote})`;
        passos += n;
        if (n < lote) break;
      }
      for (;;) {
        const n = await this.db.$executeRaw`
          DELETE FROM operacao."AtendimentoTrilha"
           WHERE "atendimentoRef" IN (
             SELECT a."atendimentoRef" FROM operacao."AtendimentoTrilha" a
              WHERE NOT EXISTS (SELECT 1 FROM operacao."PassoAtendimento" p
                                 WHERE p."atendimentoRef" = a."atendimentoRef")
              LIMIT ${lote})`;
        atendimentos += n;
        if (n < lote) break;
      }
      for (;;) {
        const n = await this.db.$executeRaw`
          DELETE FROM operacao."SigiloAtendimento"
           WHERE "atendimentoRef" IN (
             SELECT "atendimentoRef" FROM operacao."SigiloAtendimento"
              WHERE "marcadoEm" < ${corte} LIMIT ${lote})`;
        sigilos += n;
        if (n < lote) break;
      }
      return { passos, atendimentos, sigilos };
    });
  }
}
