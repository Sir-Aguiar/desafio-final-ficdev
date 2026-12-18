-- Remove a massa criada por painel-demo-graficos.sql. Não toca em nenhum outro registro.
--
--   docker compose exec -T postgres psql -X -U postgres -d ficdev_app -v ON_ERROR_STOP=1 \
--     < backend/prisma/fixtures/painel-demo-graficos-limpar.sql

BEGIN;
SET LOCAL ROLE ficdev_app_owner;

CREATE TEMP TABLE _ids ON COMMIT DROP AS
SELECT md5('ficdev:painel-demo:p:' || g)::uuid AS processo FROM generate_series(1, 5000) AS g;

DELETE FROM operacao."PendenciaProcesso" WHERE "processoId" IN (SELECT processo FROM _ids);
DELETE FROM operacao."VersaoRespostaProcesso" WHERE "processoId" IN (SELECT processo FROM _ids);
DELETE FROM operacao."MovimentacaoProcesso" WHERE "processoId" IN (SELECT processo FROM _ids);
DELETE FROM operacao."Atendimento"
WHERE "processoId" IN (SELECT processo FROM _ids)
   OR id IN (
       SELECT md5('ficdev:painel-demo:atend:' || t.tipo || ':' || g)::uuid
       FROM (VALUES ('ORI'), ('CNF'), ('ACO')) AS t(tipo), generate_series(1, 5000) AS g
   );
DELETE FROM operacao."Processo" WHERE id IN (SELECT processo FROM _ids);
DELETE FROM operacao."RequisitoDocumental"
WHERE codigo = 'DEMO_PAINEL'
  AND id IN (SELECT md5('ficdev:painel-demo:req:' || codigo)::uuid FROM operacao."Servico");

COMMIT;
