BEGIN;
SET LOCAL ROLE ficdev_app_owner;

-- Idempotente: o deploy roda este arquivo a cada publicação.
ALTER TABLE "operacao"."ConteudoProcesso"
    ADD COLUMN IF NOT EXISTS "veredito" TEXT,
    ADD COLUMN IF NOT EXISTS "vereditoJustificativa" TEXT;

-- Cenários que passam a abrir solicitação. Em banco sem catálogo não insere
-- nada: o seed cria os vínculos. Vínculo já existente não é alterado.
INSERT INTO "operacao"."ServicoCategoria"
    ("id", "servicoId", "categoriaCodigo", "acoesHabilitadas")
SELECT gen_random_uuid(), s."id", 'SOLICITACOES', ARRAY['ABRIR']::"operacao"."Acao"[]
FROM "operacao"."Servico" s
WHERE s."codigo" IN ('SES04', 'SES05', 'SES06', 'SES08')
ON CONFLICT ("servicoId", "categoriaCodigo") DO NOTHING;
COMMIT;
