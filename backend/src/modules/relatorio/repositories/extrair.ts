import type { Prisma } from '../../../generated/prisma/client.js';
import type { GerarDto } from '../dto/gerar.dto.js';
import { montar, type Linha } from '../snapshot.js';

export async function extrair(tx: Prisma.TransactionClient, d: GerarDto) {
  const cats = d.categorias,
    estados = d.situacoes;
  const rows = await tx.$queryRaw<Linha[]>`
 WITH dados(grupo,dia,categoria,eixo,serie,valor,segundos) AS (
 SELECT 'fluxo',semana,categoria,servico_codigo,evento,total_eventos,0 FROM analitico.vw_fluxo_processos_semanal
 UNION ALL SELECT 'fila',semana_abertura,categoria,setor,situacao,total_processos,0 FROM analitico.vw_processos_situacao_atual
 WHERE cardinality(${estados}::text[])=0 OR situacao=ANY(${estados}::text[])
 UNION ALL SELECT 'atendimento',semana,categoria,servico_codigo,desfecho,total_atendimentos,0 FROM analitico.vw_atendimentos_semanais
 UNION ALL SELECT 'pendencia',semana_abertura,categoria,servico_codigo,tipo,pendencias_abertas,0 FROM analitico.vw_pendencias_semanais
 UNION ALL SELECT 'decisao',semana,categoria,servico_codigo,decisao,total_decisoes,0 FROM analitico.vw_revisoes_semanais
 UNION ALL SELECT 'tempo',semana_saida,categoria,setor,'',passagens_concluidas,segundos_totais FROM analitico.vw_permanencia_setor_semanal)
 SELECT grupo,to_char(dia,'YYYY-MM-DD') semana,categoria,eixo,serie,sum(valor)::float8 valor,sum(segundos)::float8 segundos
 FROM dados WHERE dia<=${d.fim}::date AND (dia>=${d.inicio}::date OR (grupo='fluxo' AND dia>=${d.inicio}::date-(${d.fim}::date-${d.inicio}::date+1)))
 AND (cardinality(${cats}::text[])=0 OR categoria=ANY(${cats}::text[]))
 GROUP BY 1,2,3,4,5 ORDER BY 1,2,3,4,5`;
  const [hora] = await tx.$queryRaw<{ agora: Date; ultimo: Date | null }[]>`
 WITH eventos AS (
 SELECT "servicoCategoriaId" sc,"registradoEm" instante FROM operacao."Atendimento"
 UNION ALL SELECT p."servicoCategoriaId",m."registradaEm" FROM operacao."MovimentacaoProcesso" m JOIN operacao."Processo" p ON p.id=m."processoId"
 UNION ALL SELECT p."servicoCategoriaId",v."decididaEm" FROM operacao."VersaoRespostaProcesso" v JOIN operacao."Processo" p ON p.id=v."processoId")
 SELECT now() agora,max(instante) ultimo FROM eventos e JOIN operacao."ServicoCategoria" s ON s.id=e.sc
 WHERE date_trunc('week',instante AT TIME ZONE 'America/Cuiaba')::date BETWEEN ${d.inicio}::date AND ${d.fim}::date
 AND (cardinality(${cats}::text[])=0 OR s."categoriaCodigo"::text=ANY(${cats}::text[]))`;
  return montar(
    d,
    rows,
    hora.agora.toISOString(),
    hora.ultimo?.toISOString() ?? null,
  );
}
