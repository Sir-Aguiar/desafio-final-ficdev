import type { GerarDto } from './dto/gerar.dto.js';
import { createHash } from 'node:crypto';
export type Linha = {
  grupo: string;
  semana: string;
  categoria: string;
  eixo: string;
  serie: string;
  valor: number;
  segundos: number;
};
export const hash = (v: unknown) =>
  createHash('sha256').update(JSON.stringify(v)).digest('hex');
const fmt = (n: number) =>
  n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
export function montar(
  d: GerarDto,
  dados: Linha[],
  extraidoEm: string,
  ultimoEventoEm: string | null,
) {
  const periodo = { inicio: d.inicio, fim: d.fim };
  const filtros = { categorias: d.categorias, situacoes: d.situacoes };
  const atuais = dados.filter((r) => r.semana >= d.inicio);
  const grupo = (g: string) => atuais.filter((r) => r.grupo === g);
  const soma = (rows: Linha[], s?: string) =>
    rows.reduce((a, r) => a + (!s || r.serie === s ? r.valor : 0), 0);
  const fluxo = grupo('fluxo'),
    decisoes = grupo('decisao'),
    tempo = grupo('tempo');
  const total = soma(fluxo, 'ABERTURA'),
    n = soma(decisoes),
    passagens = soma(tempo);
  const aprovadas = soma(decisoes, 'APROVADA');
  const abertos = grupo('fila').filter(
    (r) => !['RESPONDIDO', 'ENCERRADO'].includes(r.serie),
  );
  const dias = (Date.parse(d.fim) - Date.parse(d.inicio)) / 86400000 + 1;
  const inicioAnterior = new Date(Date.parse(d.inicio) - dias * 86400000)
    .toISOString()
    .slice(0, 10);
  const anterior = dados.filter(
    (r) => r.semana < d.inicio && r.grupo === 'fluxo',
  );
  const metrica = (
    nome: string,
    valor: number | null,
    unidade: string,
    denominador: string,
    amostra = valor,
    tipo = 'fluxo',
  ) => ({
    id: nome,
    nome,
    valor: valor === null ? null : Number(valor.toFixed(2)),
    unidade,
    n: amostra,
    denominador,
    tipo,
  });
  const indicadores = [
    metrica('Aberturas', total, 'processos', 'Processos abertos no período'),
    metrica(
      'Em aberto',
      soma(abertos),
      'processos',
      'Abertos no período ainda em fila',
      soma(abertos),
      'estoque',
    ),
    metrica(
      'Pendências abertas',
      soma(grupo('pendencia')),
      'pendências',
      'Criadas no período e ainda abertas',
      soma(grupo('pendencia')),
      'estoque',
    ),
    metrica(
      'Taxa de aprovação',
      n ? (100 * aprovadas) / n : null,
      '%',
      'Versões decididas',
      n,
    ),
    metrica(
      'Tempo médio por passagem',
      passagens
        ? tempo.reduce((a, r) => a + r.segundos, 0) / passagens / 3600
        : null,
      'h',
      'Passagens concluídas',
      passagens,
    ),
  ];
  const limitacoes = [
    'Semanas agrupadas pela segunda-feira em America/Cuiaba. As datas selecionam inícios de semana. A fila e as pendências refletem a extração.',
    'Situação filtra apenas processos em aberto, distribuição por situação e fila por setor. Atendimentos e processos não se somam.',
    'Tempo por passagem não mede o prazo até a resposta. Aptidão e tempo total de resposta indisponíveis nesta visão.',
  ];
  if (!atuais.length) limitacoes.unshift('Sem dados no período.');
  for (const i of indicadores) {
    if (i.valor === null) limitacoes.push(i.nome + ': sem dados.');
    else if (i.n !== null && i.n > 0 && i.n < 5)
      limitacoes.push(i.nome + ': amostra pequena.');
  }
  const servicos = [...new Set(fluxo.map((r) => r.eixo))]
    .map((nome) => ({
      nome,
      total: soma(
        fluxo.filter((r) => r.eixo === nome),
        'ABERTURA',
      ),
    }))
    .filter((v) => v.total)
    .sort((a, b) => b.total - a.total);
  const resumo = {
    inicioAnterior,
    solicitacoes: soma(
      fluxo.filter((r) => r.categoria === 'SOLICITACOES'),
      'ABERTURA',
    ),
    manifestacoes: soma(
      fluxo.filter((r) => r.categoria === 'MANIFESTACOES'),
      'ABERTURA',
    ),
    orientacoes: soma(grupo('atendimento'), 'ORIENTADO'),
    aprovadas,
    reprovadas: soma(decisoes, 'REPROVADA'),
    correcoes: soma(decisoes, 'CORRECAO_SOLICITADA'),
    anterior: anterior.length ? soma(anterior, 'ABERTURA') : null,
    servicos,
  };
  const pacote = {
    periodo,
    filtros,
    versaoIndicadores: 'RF08-v1',
    indicadores,
    resumo,
    linhas: atuais,
    limitacoes,
    fontes: [],
    versaoDados: { extraidoEm, ultimoEventoEm },
  };
  const r = pacote.resumo;
  const texto = [
    'Resultados',
    ...indicadores.map(
      (i) =>
        i.nome +
        ': ' +
        (i.valor === null ? 'sem dados' : fmt(i.valor) + ' ' + i.unidade),
    ),
    'Solicitações: ' +
      fmt(r.solicitacoes) +
      '. Manifestações: ' +
      fmt(r.manifestacoes) +
      '. Orientações prestadas: ' +
      fmt(r.orientacoes) +
      '.',
    'Serviços com mais aberturas: ' +
      (r.servicos
        .slice(0, 3)
        .map((v) => v.nome + ' (' + fmt(v.total) + ')')
        .join(', ') || 'sem dados') +
      '.',
    'Aprovações: ' +
      fmt(r.aprovadas) +
      '. Reprovações: ' +
      fmt(r.reprovadas) +
      '. Correções: ' +
      fmt(r.correcoes) +
      '.',
    'Tendência',
    r.anterior === null || !fluxo.length
      ? 'Sem dados para comparação.'
      : 'Aberturas ' +
        (total > r.anterior
          ? 'aumentaram'
          : total < r.anterior
            ? 'diminuíram'
            : 'permaneceram estáveis') +
        ' entre o período anterior de mesma duração (' +
        fmt(r.anterior) +
        ') e o atual (' +
        fmt(total) +
        ').',
    'Limitações',
    ...limitacoes,
  ].join('\n');
  return {
    pacote,
    texto,
    assinatura: hash({ ...pacote, versaoDados: { ultimoEventoEm } }),
  };
}
export function conferir(
  texto: string,
  p: ReturnType<typeof montar>['pacote'],
) {
  const valores = new Set<string>();
  JSON.stringify([p.indicadores, p.resumo], (_, v) => {
    if (typeof v === 'number') valores.add(fmt(v));
    return v;
  });
  return (texto.match(/(?<![\p{L}\d])\d+(?:\.\d{3})*(?:,\d+)?/gu) ?? []).every(
    (v) => valores.has(v),
  );
}
