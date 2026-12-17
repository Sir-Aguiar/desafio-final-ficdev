BEGIN;
SET LOCAL ROLE ficdev_app_owner;

DO $$
BEGIN
  CREATE TYPE operacao."SituacaoIngestao" AS ENUM (
    'ENFILEIRADO',
    'PROCESSANDO',
    'INDEXADO',
    'FALHOU'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS operacao."JobIngestao" (
  id uuid PRIMARY KEY,
  "documentoId" uuid NOT NULL,
  versao integer NOT NULL,
  situacao operacao."SituacaoIngestao" NOT NULL DEFAULT 'ENFILEIRADO',
  parametros jsonb NOT NULL,
  "mensagemFila" text,
  trechos integer NOT NULL DEFAULT 0,
  "codigoErro" text,
  motivo text,
  "criadoEm" timestamptz(3) NOT NULL DEFAULT now(),
  "iniciadoEm" timestamptz(3),
  "concluidoEm" timestamptz(3),
  CONSTRAINT "JobIngestao_documento_fkey"
    FOREIGN KEY ("documentoId") REFERENCES operacao."Documento" (id) ON DELETE RESTRICT,
  CONSTRAINT "JobIngestao_documento_versao_key" UNIQUE ("documentoId", versao),
  CONSTRAINT "JobIngestao_versao_positiva" CHECK (versao > 0),
  CONSTRAINT "JobIngestao_trechos_nao_negativos" CHECK (trechos >= 0)
);

CREATE INDEX IF NOT EXISTS "JobIngestao_situacao_criadoEm_idx"
  ON operacao."JobIngestao" (situacao, "criadoEm");

-- Uma indexação aberta por documento. A nova tentativa espera esta terminar
-- ou o prazo esgotar, para não gravar dois índices do mesmo arquivo.
CREATE UNIQUE INDEX IF NOT EXISTS "JobIngestao_documento_aberto_idx"
  ON operacao."JobIngestao" ("documentoId")
  WHERE situacao IN ('ENFILEIRADO', 'PROCESSANDO');

GRANT SELECT, INSERT, UPDATE ON operacao."JobIngestao" TO ficdev_node;
GRANT SELECT, UPDATE ON operacao."JobIngestao" TO ficdev_python;

COMMIT;
