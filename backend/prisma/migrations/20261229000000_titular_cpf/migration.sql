BEGIN;
SET LOCAL ROLE ficdev_app_owner;

-- Situação da coleta do CPF. Nunca guarda o número.
DO $$
BEGIN
  CREATE TYPE operacao."CpfStatus" AS ENUM ('INFORMADO', 'RECUSADO', 'NAO_SE_APLICA');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- CPF só cifrado; busca só pelo HMAC. Sem coluna em claro.
CREATE TABLE IF NOT EXISTS operacao."Titular" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "cpfCifrado" bytea NOT NULL,
  "chaveVersao" integer NOT NULL DEFAULT 1,
  "cpfHash" char(64) NOT NULL,
  "criadoEm" timestamptz(3) NOT NULL DEFAULT now(),
  "atualizadoEm" timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT "Titular_cpfHash_formato" CHECK ("cpfHash" ~ '^[0-9a-f]{64}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS "Titular_cpfHash_key" ON operacao."Titular" ("cpfHash");

ALTER TABLE operacao."Processo"
  ADD COLUMN IF NOT EXISTS identificado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "titularRef" uuid,
  ADD COLUMN IF NOT EXISTS "cpfStatus" operacao."CpfStatus" NOT NULL DEFAULT 'NAO_SE_APLICA';

ALTER TABLE operacao."Processo" DROP CONSTRAINT IF EXISTS "Processo_titularRef_fkey";
ALTER TABLE operacao."Processo"
  ADD CONSTRAINT "Processo_titularRef_fkey"
  FOREIGN KEY ("titularRef") REFERENCES operacao."Titular"(id) ON DELETE SET NULL ON UPDATE CASCADE;

-- Denúncia e processo sem CPF informado nunca ficam ligados a um titular.
ALTER TABLE operacao."Processo" DROP CONSTRAINT IF EXISTS "Processo_titularRef_status";
ALTER TABLE operacao."Processo"
  ADD CONSTRAINT "Processo_titularRef_status"
  CHECK ("titularRef" IS NULL OR ("cpfStatus" = 'INFORMADO' AND identificado));

CREATE INDEX IF NOT EXISTS "Processo_titularRef_idx" ON operacao."Processo" ("titularRef");

GRANT SELECT, INSERT, UPDATE ON operacao."Titular" TO ficdev_node;

COMMIT;
