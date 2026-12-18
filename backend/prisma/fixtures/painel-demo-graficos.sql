-- Massa fictícia para os gráficos do painel (Superset). Só para desenvolvimento e demonstração.
--
-- Gera 12 semanas de dados que terminam na semana atual (fuso America/Cuiaba), com volume
-- crescente, para atendimentos, abertura e fluxo de processos, pendências, revisões, falhas de
-- processamento, permanência por setor e distribuição por município.
--
-- Os processos NÃO recebem linha em operacao."ConteudoProcesso". As listas do sistema nascem dessa
-- tabela, então os registros fictícios aparecem só nas views analíticas e não entram na fila dos gestores.
--
-- Pré-requisito: catálogo já carregado (seed do KEV-02) e ao menos um usuário ativo.
-- Não é reentrante: se já foi carregado, aborta. Para recarregar, rode antes painel-demo-graficos-limpar.sql.
--
--   docker compose exec -T postgres psql -X -U postgres -d ficdev_app -v ON_ERROR_STOP=1 \
--     < backend/prisma/fixtures/painel-demo-graficos.sql

BEGIN;
SET LOCAL ROLE ficdev_app_owner;

DO $$
DECLARE
    faltam text;
BEGIN
    IF EXISTS (
        SELECT 1 FROM operacao."Processo"
        WHERE "operacaoAberturaId" = md5('ficdev:painel-demo:abertura:1')::uuid
    ) THEN
        RAISE EXCEPTION 'A massa do painel já foi carregada. Rode painel-demo-graficos-limpar.sql antes de repetir.';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM operacao."User" WHERE ativo) THEN
        RAISE EXCEPTION 'Nenhum usuário ativo. Cadastre o gestor antes de carregar a massa.';
    END IF;

    SELECT string_agg(v.servico || '/' || v.categoria, ', ') INTO faltam
    FROM (VALUES
        ('SES01', 'SOLICITACOES'), ('SES04', 'SOLICITACOES'), ('SES05', 'SOLICITACOES'),
        ('SES06', 'SOLICITACOES'), ('SES08', 'SOLICITACOES'), ('SES03', 'SOLICITACOES'),
        ('SES09', 'MANIFESTACOES'), ('SES10', 'MANIFESTACOES'),
        ('SES01', 'ORIENTACOES'), ('SES02', 'ORIENTACOES'), ('SES04', 'ORIENTACOES'),
        ('SES05', 'ORIENTACOES'), ('SES06', 'ORIENTACOES'), ('SES07', 'ORIENTACOES'),
        ('SES08', 'ORIENTACOES'), ('SES09', 'ORIENTACOES')
    ) AS v(servico, categoria)
    WHERE NOT EXISTS (
        SELECT 1
        FROM operacao."ServicoCategoria" sc
        JOIN operacao."Servico" s ON s.id = sc."servicoId"
        WHERE s.codigo = v.servico AND sc."categoriaCodigo"::text = v.categoria
    );
    IF faltam IS NOT NULL THEN
        RAISE EXCEPTION 'Catálogo incompleto, faltam os vínculos: %', faltam;
    END IF;
END;
$$;

-- Requisito documental usado nas pendências de documento.
INSERT INTO operacao."RequisitoDocumental" (id, "servicoId", codigo, nome, obrigatorio)
SELECT md5('ficdev:painel-demo:req:' || s.codigo)::uuid, s.id,
       'DEMO_PAINEL', 'Documento fictício do painel', false
FROM operacao."Servico" s
WHERE s.codigo IN ('SES01', 'SES04', 'SES05', 'SES06', 'SES08')
ON CONFLICT ("servicoId", codigo) DO NOTHING;

CREATE TEMP TABLE _cfg ON COMMIT DROP AS
SELECT (SELECT id FROM operacao."User" WHERE ativo ORDER BY "criadoEm", id LIMIT 1) AS usuario;

-- Serviço e categoria de cada processo, na proporção dos pesos (20 posições).
CREATE TEMP TABLE _alvo ON COMMIT DROP AS
SELECT (row_number() OVER (ORDER BY v.servico, g) - 1)::int AS pos, v.servico, v.categoria
FROM (VALUES
    ('SES01', 'SOLICITACOES', 5), ('SES04', 'SOLICITACOES', 3), ('SES05', 'SOLICITACOES', 3),
    ('SES06', 'SOLICITACOES', 2), ('SES08', 'SOLICITACOES', 1), ('SES09', 'MANIFESTACOES', 6)
) AS v(servico, categoria, peso)
CROSS JOIN LATERAL generate_series(1, v.peso) AS g;

-- Processos: de 10 na primeira semana a mais de 30 na atual.
CREATE TEMP TABLE _proc ON COMMIT DROP AS
SELECT x.n, x.w, x.k, x.servico, x.categoria, x.aberto, sc.id AS sc_id,
       CASE WHEN x.categoria = 'MANIFESTACOES'
            THEN (ARRAY['IDENTIFICADA', 'IDENTIFICADA', 'SIGILOSA', 'ANONIMA', 'IDENTIFICADA', 'ANONIMA'])[(x.n % 6) + 1]
       END AS modalidade,
       (ARRAY[
           'TRI,ANA,CEAF,REV,APR,PUB',
           'TRI,ANA,CEAF,REV,APR,PUB',
           'TRI,ANA,CEAF,REV,APR,PUB',
           'TRI,ANA,REV,APR,PUB',
           'TRI,ANA,REV,APR,PUB',
           'TRI,ANA,REV,APR,PUB',
           'TRI,ANA,CEAF,REV,COR,ANA,REV,APR,PUB',
           'TRI,ANA,CEAF,REV,COR,ANA,REV,APR,PUB',
           'TRI,ANA,REV,ENC',
           'TRI,ANA,REV,ENC',
           'TRI,COM,ANA,REV,APR,PUB',
           'TRI,COM,ANA,CEAF,REV,APR,PUB',
           'TRI,COM',
           'TRI,COM',
           'TRI,ANA,REV',
           'TRI,ANA,CEAF',
           'TRI,ERR,TRI,ANA,REV,APR,PUB',
           'TRI,LIM',
           'TRI,ANA,REV,APR,PUB,REA,ANA,REV,APR,PUB',
           'TRI,ANA,CEAF,REV,REP,ANA,REV,APR,PUB',
           'TRI,ANA,REV,COR',
           'TRI',
           '',
           'TRI,ANA,CEAF,REV,APR'
       ])[((x.n * 13) % 24) + 1] AS cenario
FROM (
    SELECT d.n, d.w, d.k, a.servico, a.categoria,
           ((d.inicio::timestamp
             + ((d.k * 37) % 5) * interval '1 day'
             + (8 + (d.k * 11) % 9) * interval '1 hour') AT TIME ZONE 'America/Cuiaba') AS aberto
    FROM (
        SELECT b.n, b.w, b.k,
               (date_trunc('week', now() AT TIME ZONE 'America/Cuiaba')::date - (11 - b.w) * 7) AS inicio
        FROM (
            SELECT w, k, (row_number() OVER (ORDER BY w, k))::int AS n
            FROM generate_series(0, 11) AS w,
                 LATERAL generate_series(1, 10 + 2 * w + 2 * (w % 3)) AS k
        ) b
    ) d
    JOIN _alvo a ON a.pos = (d.n * 7 + d.w) % 20
) x
JOIN operacao."Servico" s ON s.codigo = x.servico
JOIN operacao."ServicoCategoria" sc
     ON sc."servicoId" = s.id AND sc."categoriaCodigo"::text = x.categoria
WHERE x.aberto < now() - interval '6 hours';

ALTER TABLE _proc ADD COLUMN canal text;
UPDATE _proc
SET canal = CASE WHEN modalidade = 'ANONIMA' THEN 'ANONIMO'
                 WHEN n % 2 = 0 THEN 'CHATBOT'
                 ELSE 'PORTAL' END;

-- Passos de cada processo. Só entram os que já aconteceram: os mais recentes ficam em andamento.
CREATE TEMP TABLE _passo ON COMMIT DROP AS
SELECT q.n, q.i, q.cod, q.quando
FROM (
    SELECT p.n, (t.i)::int AS i, t.cod,
           p.aberto + make_interval(
               hours => (sum(3 + ((p.n + t.i * 5) % 8)) OVER (PARTITION BY p.n ORDER BY t.i))::int
           ) AS quando
    FROM _proc p
    CROSS JOIN LATERAL unnest(string_to_array(
        replace(p.cenario, 'CEAF', CASE WHEN p.categoria = 'MANIFESTACOES' THEN 'OUV' ELSE 'CEAF' END),
        ','
    )) WITH ORDINALITY AS t(cod, i)
) q
WHERE q.quando <= now() - interval '1 hour';

-- Movimentações: situação e setor vigentes em cada passo.
CREATE TEMP TABLE _mov ON COMMIT DROP AS
WITH base AS (
    SELECT ps.n, ps.i, ps.cod, ps.quando,
           CASE ps.cod
               WHEN 'TRI' THEN 'EM_TRIAGEM' WHEN 'ANA' THEN 'EM_ANALISE' WHEN 'REV' THEN 'EM_REVISAO'
               WHEN 'COM' THEN 'AGUARDANDO_COMPLEMENTO' WHEN 'APR' THEN 'APROVADO'
               WHEN 'COR' THEN 'EM_CORRECAO' WHEN 'REP' THEN 'EM_CORRECAO'
               WHEN 'PUB' THEN 'RESPONDIDO' WHEN 'ENC' THEN 'ENCERRADO' WHEN 'REA' THEN 'EM_ANALISE'
               WHEN 'ERR' THEN 'ERRO_PROCESSAMENTO' WHEN 'LIM' THEN 'ERRO_PROCESSAMENTO'
           END AS sit_raw,
           CASE ps.cod WHEN 'CEAF' THEN 'ANALISE_CEAF' WHEN 'OUV' THEN 'REVISAO_OUVIDORIA' END AS setor_raw
    FROM _passo ps
), grupos AS (
    SELECT b.*,
           count(b.sit_raw) OVER (PARTITION BY b.n ORDER BY b.i) AS g_sit,
           count(b.setor_raw) OVER (PARTITION BY b.n ORDER BY b.i) AS g_setor
    FROM base b
), vigente AS (
    SELECT g.*,
           COALESCE(first_value(g.sit_raw) OVER (PARTITION BY g.n, g.g_sit ORDER BY g.i), 'RECEBIDO') AS sit_eff,
           first_value(g.setor_raw) OVER (PARTITION BY g.n, g.g_setor ORDER BY g.i) AS setor_eff
    FROM grupos g
)
SELECT v.n, v.i, v.cod, v.quando, v.sit_eff, v.setor_eff,
       lag(v.sit_eff, 1, 'RECEBIDO') OVER (PARTITION BY v.n ORDER BY v.i) AS sit_ant,
       lag(v.setor_eff) OVER (PARTITION BY v.n ORDER BY v.i) AS setor_ant
FROM vigente v;

CREATE TEMP TABLE _fim ON COMMIT DROP AS
SELECT p.n,
       COALESCE(u.sit_eff, 'RECEBIDO') AS situacao,
       COALESCE(u.i, 0) + 1 AS revisao,
       u.setor_eff,
       u.quando
FROM _proc p
LEFT JOIN LATERAL (
    SELECT m.* FROM _mov m WHERE m.n = p.n ORDER BY m.i DESC LIMIT 1
) u ON true;

INSERT INTO operacao."Processo" (
    id, "operacaoAberturaId", "servicoCategoriaId", situacao, revisao, modalidade, protocolo,
    "setorAtual", "municipioIbge", "abertoEm", "encerradoEm"
)
SELECT md5('ficdev:painel-demo:p:' || p.n)::uuid,
       md5('ficdev:painel-demo:abertura:' || p.n)::uuid,
       p.sc_id,
       f.situacao::operacao."Situacao",
       f.revisao,
       p.modalidade::operacao."Modalidade",
       CASE WHEN p.modalidade = 'ANONIMA' THEN NULL ELSE 'MT-PNL' || lpad(p.n::text, 8, '0') END,
       CASE WHEN f.situacao IN ('RESPONDIDO', 'ENCERRADO') THEN NULL ELSE f.setor_eff END,
       CASE WHEN p.modalidade = 'ANONIMA' OR p.n % 9 = 0 THEN NULL
            ELSE (ARRAY['5103403', '5103403', '5103403', '5108402', '5108402',
                        '5107602', '5107909', '5107958', '5102504', '5107925'])[((p.n * 3) % 10) + 1]
       END,
       p.aberto,
       CASE WHEN f.situacao IN ('RESPONDIDO', 'ENCERRADO') THEN f.quando END
FROM _proc p
JOIN _fim f ON f.n = p.n;

INSERT INTO operacao."MovimentacaoProcesso" (
    id, "processoId", revisao, evento, "situacaoAnterior", "situacaoNova",
    "setorAnterior", "setorNovo", origem, "responsavelRef", motivo, "registradaEm"
)
SELECT md5('ficdev:painel-demo:mov:' || p.n || ':1')::uuid,
       md5('ficdev:painel-demo:p:' || p.n)::uuid,
       1, 'ABERTURA'::operacao."Evento", NULL, 'RECEBIDO'::operacao."Situacao",
       NULL, NULL, p.canal, NULL, NULL, p.aberto
FROM _proc p
UNION ALL
SELECT md5('ficdev:painel-demo:mov:' || m.n || ':' || (m.i + 1))::uuid,
       md5('ficdev:painel-demo:p:' || m.n)::uuid,
       m.i + 1,
       (CASE WHEN m.cod IN ('CEAF', 'OUV') THEN 'TRANSFERENCIA'
             WHEN m.cod = 'REA' THEN 'REABERTURA'
             ELSE 'MUDANCA_SITUACAO' END)::operacao."Evento",
       m.sit_ant::operacao."Situacao",
       m.sit_eff::operacao."Situacao",
       m.setor_ant,
       CASE WHEN m.cod IN ('CEAF', 'OUV', 'REA') THEN m.setor_eff END,
       CASE WHEN m.cod IN ('CEAF', 'OUV', 'APR', 'COR', 'REP', 'PUB', 'ENC', 'REA') THEN 'SERVIDOR' ELSE 'SISTEMA' END,
       CASE WHEN m.cod IN ('CEAF', 'OUV', 'APR', 'COR', 'REP', 'PUB', 'ENC', 'REA') THEN (SELECT usuario FROM _cfg) END,
       CASE m.cod
           WHEN 'ERR' THEN 'FALHA_EXTRACAO'
           WHEN 'LIM' THEN 'LIMITE_TENTATIVAS'
           WHEN 'COM' THEN 'Documentação pendente (demonstração).'
           WHEN 'COR' THEN 'Ajustar o encaminhamento descrito na minuta fictícia.'
           WHEN 'REP' THEN 'Revisar a minuta fictícia antes do envio.'
           WHEN 'ENC' THEN 'Encerramento administrativo fictício.'
       END,
       m.quando
FROM _mov m;

-- Pendências: abrem no passo COM e fecham no passo ANA seguinte, quando existe.
INSERT INTO operacao."PendenciaProcesso" (
    id, "processoId", tipo, "requisitoId", campo, "revisaoAbertura", "revisaoResolucao", "abertaEm", "resolvidaEm"
)
SELECT md5('ficdev:painel-demo:pend:' || m.n)::uuid,
       md5('ficdev:painel-demo:p:' || m.n)::uuid,
       t.tipo::operacao."TipoPendencia",
       CASE WHEN t.tipo LIKE 'DOCUMENTO%' THEN r.id END,
       CASE WHEN t.tipo = 'DADO_AUSENTE' THEN 'telefone'
            WHEN t.tipo = 'DADO_INCONSISTENTE' THEN 'municipio' END,
       m.i + 1,
       r2.i + 1,
       m.quando,
       r2.quando
FROM _mov m
JOIN _proc p ON p.n = m.n
CROSS JOIN LATERAL (
    SELECT CASE WHEN p.categoria = 'MANIFESTACOES'
                THEN (ARRAY['DADO_AUSENTE', 'DADO_INCONSISTENTE'])[((m.n / 7) % 2) + 1]
                ELSE (ARRAY['DOCUMENTO_AUSENTE', 'DOCUMENTO_ILEGIVEL', 'DADO_AUSENTE', 'DOCUMENTO_INVALIDO'])[((m.n / 7) % 4) + 1]
           END AS tipo
) t
LEFT JOIN operacao."Servico" s ON s.codigo = p.servico
LEFT JOIN operacao."RequisitoDocumental" r ON r."servicoId" = s.id AND r.codigo = 'DEMO_PAINEL'
LEFT JOIN LATERAL (
    SELECT m2.i, m2.quando FROM _mov m2
    WHERE m2.n = m.n AND m2.i > m.i AND m2.cod = 'ANA'
    ORDER BY m2.i LIMIT 1
) r2 ON true
WHERE m.cod = 'COM'
  AND (t.tipo NOT LIKE 'DOCUMENTO%' OR r.id IS NOT NULL);

-- Versões da resposta: uma por entrada em revisão, com a decisão do passo seguinte.
INSERT INTO operacao."VersaoRespostaProcesso" (
    id, "processoId", numero, conteudo, "criadaEm", decisao, "revisorRef", justificativa,
    "revisaoDecisao", "decididaEm", "revisaoPublicacao", "publicadaEm"
)
SELECT md5('ficdev:painel-demo:versao:' || m.n || ':' || m.i)::uuid,
       md5('ficdev:painel-demo:p:' || m.n)::uuid,
       (row_number() OVER (PARTITION BY m.n ORDER BY m.i))::int,
       'Minuta fictícia de resposta para demonstração do painel.',
       m.quando,
       (CASE d.cod WHEN 'APR' THEN 'APROVADA' WHEN 'COR' THEN 'CORRECAO_SOLICITADA' WHEN 'REP' THEN 'REPROVADA' END)::operacao."DecisaoResposta",
       CASE WHEN d.i IS NOT NULL THEN (SELECT usuario FROM _cfg) END,
       CASE d.cod WHEN 'COR' THEN 'Ajustar o encaminhamento descrito na minuta fictícia.'
                  WHEN 'REP' THEN 'Revisar a minuta fictícia antes do envio.' END,
       d.i + 1,
       d.quando,
       pub.i + 1,
       pub.quando
FROM _mov m
LEFT JOIN LATERAL (
    SELECT m2.i, m2.cod, m2.quando FROM _mov m2
    WHERE m2.n = m.n AND m2.i > m.i AND m2.cod IN ('APR', 'COR', 'REP')
    ORDER BY m2.i LIMIT 1
) d ON true
LEFT JOIN LATERAL (
    SELECT m3.i, m3.quando FROM _mov m3
    WHERE d.cod = 'APR' AND m3.n = m.n AND m3.i > d.i AND m3.cod = 'PUB'
    ORDER BY m3.i LIMIT 1
) pub ON true
WHERE m.cod = 'REV';

-- Atendimento de abertura de cada processo.
INSERT INTO operacao."Atendimento" (id, "servicoCategoriaId", "processoId", acao, canal, desfecho, "registradoEm")
SELECT md5('ficdev:painel-demo:atend:ab:' || p.n)::uuid,
       p.sc_id,
       md5('ficdev:painel-demo:p:' || p.n)::uuid,
       'ABRIR'::operacao."Acao",
       p.canal::operacao."Canal",
       'PROCESSO_ABERTO'::operacao."Desfecho",
       p.aberto
FROM _proc p;

-- Atendimentos sem processo: orientações (maior volume), conferências e acompanhamentos.
CREATE TEMP TABLE _evt ON COMMIT DROP AS
WITH sem AS (
    SELECT w, (date_trunc('week', now() AT TIME ZONE 'America/Cuiaba')::date - (11 - w) * 7) AS inicio
    FROM generate_series(0, 11) AS w
), gen AS (
    SELECT 'ORI'::text AS tipo, s.w, s.inicio, k
    FROM sem s, LATERAL generate_series(1, 45 + 7 * s.w + 6 * (s.w % 4)) AS k
    UNION ALL
    SELECT 'CNF', s.w, s.inicio, k
    FROM sem s, LATERAL generate_series(1, 6 + s.w) AS k
    UNION ALL
    SELECT 'ACO', s.w, s.inicio, k
    FROM sem s, LATERAL generate_series(1, 4 + s.w / 2) AS k
)
SELECT g.tipo, g.w, g.k,
       (row_number() OVER (ORDER BY g.tipo, g.w, g.k))::int AS n,
       ((g.inicio::timestamp
         + ((g.k * 53) % 7) * interval '1 day'
         + (7 + (g.k * 17) % 14) * interval '1 hour'
         + ((g.k * 29) % 60) * interval '1 minute') AT TIME ZONE 'America/Cuiaba') AS quando
FROM gen g;

INSERT INTO operacao."Atendimento" (id, "servicoCategoriaId", "processoId", acao, canal, desfecho, "registradoEm")
SELECT md5('ficdev:painel-demo:atend:' || e.tipo || ':' || e.n)::uuid,
       sc.id,
       NULL,
       (CASE e.tipo WHEN 'ORI' THEN 'ORIENTAR' WHEN 'CNF' THEN 'CONFERIR' ELSE 'ACOMPANHAR' END)::operacao."Acao",
       (CASE e.tipo
            WHEN 'ORI' THEN CASE WHEN e.k % 10 < 5 THEN 'CHATBOT' WHEN e.k % 10 < 9 THEN 'PORTAL' ELSE 'ANONIMO' END
            WHEN 'CNF' THEN CASE WHEN e.k % 2 = 0 THEN 'PORTAL' ELSE 'CHATBOT' END
            ELSE CASE WHEN e.k % 3 = 0 THEN 'ANONIMO' ELSE 'PORTAL' END
        END)::operacao."Canal",
       (CASE e.tipo
            WHEN 'ORI' THEN 'ORIENTADO'
            WHEN 'CNF' THEN 'DOCUMENTOS_CONFERIDOS'
            ELSE CASE WHEN e.k % 4 = 0 THEN 'ENCAMINHADO_CANAL_EXTERNO' ELSE 'ACOMPANHAMENTO_LOCAL' END
        END)::operacao."Desfecho",
       e.quando
FROM _evt e
CROSS JOIN LATERAL (
    SELECT CASE e.tipo
               WHEN 'ORI' THEN (ARRAY[
                   'SES01', 'SES01', 'SES01', 'SES01', 'SES01', 'SES02', 'SES02', 'SES02',
                   'SES02', 'SES04', 'SES04', 'SES04', 'SES05', 'SES05', 'SES05', 'SES06',
                   'SES06', 'SES06', 'SES07', 'SES07', 'SES08', 'SES09', 'SES09', 'SES09'
               ])[((e.n * 5 + e.w) % 24) + 1]
               WHEN 'CNF' THEN 'SES03'
               ELSE 'SES10'
           END AS servico,
           CASE e.tipo WHEN 'ORI' THEN 'ORIENTACOES' WHEN 'CNF' THEN 'SOLICITACOES' ELSE 'MANIFESTACOES' END AS categoria
) alvo
JOIN operacao."Servico" s ON s.codigo = alvo.servico
JOIN operacao."ServicoCategoria" sc ON sc."servicoId" = s.id AND sc."categoriaCodigo"::text = alvo.categoria
WHERE e.quando <= now() - interval '30 minutes';

SELECT 'processos' AS tabela, count(*) FROM operacao."Processo" WHERE protocolo LIKE 'MT-PNL%' OR "operacaoAberturaId" IN (SELECT md5('ficdev:painel-demo:abertura:' || n)::uuid FROM _proc)
UNION ALL SELECT 'movimentacoes', count(*) FROM operacao."MovimentacaoProcesso" WHERE "processoId" IN (SELECT md5('ficdev:painel-demo:p:' || n)::uuid FROM _proc)
UNION ALL SELECT 'pendencias', count(*) FROM operacao."PendenciaProcesso" WHERE "processoId" IN (SELECT md5('ficdev:painel-demo:p:' || n)::uuid FROM _proc)
UNION ALL SELECT 'versoes', count(*) FROM operacao."VersaoRespostaProcesso" WHERE "processoId" IN (SELECT md5('ficdev:painel-demo:p:' || n)::uuid FROM _proc)
UNION ALL SELECT 'atendimentos', count(*) FROM operacao."Atendimento" WHERE id IN (SELECT md5('ficdev:painel-demo:atend:' || tipo || ':' || n)::uuid FROM _evt)
                                                                  OR "processoId" IN (SELECT md5('ficdev:painel-demo:p:' || n)::uuid FROM _proc);

COMMIT;
