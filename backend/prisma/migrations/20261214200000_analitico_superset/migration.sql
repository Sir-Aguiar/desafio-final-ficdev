BEGIN;

SET LOCAL ROLE ficdev_app_owner;
CREATE SCHEMA analitico;

CREATE VIEW analitico.vw_atendimentos_semanais AS
SELECT date_trunc('week', a."registradoEm" AT TIME ZONE 'America/Cuiaba')::date AS semana,
       s.codigo AS servico_codigo,
       sc."categoriaCodigo"::text AS categoria,
       a.canal::text AS canal,
       a.desfecho::text AS desfecho,
       count(*) AS total_atendimentos
FROM operacao."Atendimento" a
JOIN operacao."ServicoCategoria" sc ON sc.id = a."servicoCategoriaId"
JOIN operacao."Servico" s ON s.id = sc."servicoId"
GROUP BY 1, 2, 3, 4, 5;

CREATE VIEW analitico.vw_fluxo_processos_semanal AS
WITH eventos AS (
    SELECT p."servicoCategoriaId", p."abertoEm" AS ocorrido_em, 'ABERTURA' AS evento
    FROM operacao."Processo" p
    UNION ALL
    SELECT p."servicoCategoriaId",
           m."registradaEm",
           CASE WHEN m.evento = 'REABERTURA' THEN 'REABERTURA'
                ELSE m."situacaoNova"::text END
    FROM operacao."MovimentacaoProcesso" m
    JOIN operacao."Processo" p ON p.id = m."processoId"
    WHERE m.evento = 'REABERTURA'
       OR (m.evento = 'MUDANCA_SITUACAO' AND m."situacaoNova" IN ('RESPONDIDO', 'ENCERRADO'))
)
SELECT date_trunc('week', e.ocorrido_em AT TIME ZONE 'America/Cuiaba')::date AS semana,
       s.codigo AS servico_codigo,
       sc."categoriaCodigo"::text AS categoria,
       e.evento,
       count(*) AS total_eventos
FROM eventos e
JOIN operacao."ServicoCategoria" sc ON sc.id = e."servicoCategoriaId"
JOIN operacao."Servico" s ON s.id = sc."servicoId"
GROUP BY 1, 2, 3, 4;

CREATE VIEW analitico.vw_processos_situacao_atual AS
SELECT date_trunc('week', p."abertoEm" AT TIME ZONE 'America/Cuiaba')::date AS semana_abertura,
       s.codigo AS servico_codigo,
       sc."categoriaCodigo"::text AS categoria,
       p.situacao::text AS situacao,
       CASE WHEN p."setorAtual" IN ('ANALISE_CEAF', 'REVISAO_OUVIDORIA') THEN p."setorAtual"
            WHEN p."setorAtual" IS NULL THEN 'SEM_SETOR'
            ELSE 'OUTROS_SETORES' END AS setor,
       count(*) AS total_processos
FROM operacao."Processo" p
JOIN operacao."ServicoCategoria" sc ON sc.id = p."servicoCategoriaId"
JOIN operacao."Servico" s ON s.id = sc."servicoId"
GROUP BY 1, 2, 3, 4, 5;

CREATE VIEW analitico.vw_processos_municipio_mensal AS
SELECT date_trunc('month', p."abertoEm" AT TIME ZONE 'America/Cuiaba')::date AS mes_abertura,
       sc."categoriaCodigo"::text AS categoria,
       CASE WHEN p."municipioIbge" ~ '^[0-9]{7}$' THEN p."municipioIbge"::text END AS municipio_ibge,
       count(*) AS total_processos
FROM operacao."Processo" p
JOIN operacao."ServicoCategoria" sc ON sc.id = p."servicoCategoriaId"
GROUP BY 1, 2, 3;

CREATE VIEW analitico.vw_pendencias_semanais AS
SELECT date_trunc('week', pe."abertaEm" AT TIME ZONE 'America/Cuiaba')::date AS semana_abertura,
       s.codigo AS servico_codigo,
       sc."categoriaCodigo"::text AS categoria,
       pe.tipo::text AS tipo,
       pe.tipo IN ('DOCUMENTO_AUSENTE', 'DOCUMENTO_ILEGIVEL', 'DOCUMENTO_INVALIDO') AS documental,
       count(*) AS total_pendencias,
       count(*) FILTER (WHERE pe."resolvidaEm" IS NULL) AS pendencias_abertas
FROM operacao."PendenciaProcesso" pe
JOIN operacao."Processo" p ON p.id = pe."processoId"
JOIN operacao."ServicoCategoria" sc ON sc.id = p."servicoCategoriaId"
JOIN operacao."Servico" s ON s.id = sc."servicoId"
GROUP BY 1, 2, 3, 4, 5;

CREATE VIEW analitico.vw_permanencia_setor_semanal AS
WITH marcos AS (
    SELECT m."processoId",
           m."setorNovo" AS setor,
           m."registradaEm" AS entrada,
           m."situacaoNova" IN ('RESPONDIDO', 'ENCERRADO') AS terminal,
           lead(m."registradaEm") OVER (
               PARTITION BY m."processoId" ORDER BY m.revisao
           ) AS saida
    FROM operacao."MovimentacaoProcesso" m
    WHERE m.evento IN ('ABERTURA', 'TRANSFERENCIA', 'REABERTURA')
       OR (m.evento = 'MUDANCA_SITUACAO' AND m."situacaoNova" IN ('RESPONDIDO', 'ENCERRADO'))
)
SELECT date_trunc('week', m.saida AT TIME ZONE 'America/Cuiaba')::date AS semana_saida,
       CASE WHEN m.setor IN ('ANALISE_CEAF', 'REVISAO_OUVIDORIA') THEN m.setor
            ELSE 'OUTROS_SETORES' END AS setor,
       sc."categoriaCodigo"::text AS categoria,
       count(*) AS passagens_concluidas,
       sum(extract(epoch FROM m.saida - m.entrada)) AS segundos_totais
FROM marcos m
JOIN operacao."Processo" p ON p.id = m."processoId"
JOIN operacao."ServicoCategoria" sc ON sc.id = p."servicoCategoriaId"
WHERE NOT m.terminal AND m.setor IS NOT NULL AND m.saida >= m.entrada
GROUP BY 1, 2, 3;

CREATE VIEW analitico.vw_revisoes_semanais AS
SELECT date_trunc('week', v."decididaEm" AT TIME ZONE 'America/Cuiaba')::date AS semana,
       s.codigo AS servico_codigo,
       sc."categoriaCodigo"::text AS categoria,
       v.decisao::text AS decisao,
       count(*) AS total_decisoes
FROM operacao."VersaoRespostaProcesso" v
JOIN operacao."Processo" p ON p.id = v."processoId"
JOIN operacao."ServicoCategoria" sc ON sc.id = p."servicoCategoriaId"
JOIN operacao."Servico" s ON s.id = sc."servicoId"
WHERE v."decididaEm" IS NOT NULL AND v.decisao IS NOT NULL
GROUP BY 1, 2, 3, 4;

CREATE VIEW analitico.vw_falhas_processamento_semanais AS
SELECT date_trunc('week', m."registradaEm" AT TIME ZONE 'America/Cuiaba')::date AS semana,
       s.codigo AS servico_codigo,
       sc."categoriaCodigo"::text AS categoria,
       CASE WHEN m.motivo IN ('FALHA_EXTRACAO', 'LIMITE_TENTATIVAS') THEN m.motivo
            ELSE 'OUTRA' END AS codigo_falha,
       count(*) AS total_falhas
FROM operacao."MovimentacaoProcesso" m
JOIN operacao."Processo" p ON p.id = m."processoId"
JOIN operacao."ServicoCategoria" sc ON sc.id = p."servicoCategoriaId"
JOIN operacao."Servico" s ON s.id = sc."servicoId"
WHERE m.evento = 'MUDANCA_SITUACAO'
  AND m."situacaoNova" = 'ERRO_PROCESSAMENTO'
  AND m."situacaoAnterior" IS DISTINCT FROM 'ERRO_PROCESSAMENTO'
GROUP BY 1, 2, 3, 4;

COMMIT;
