BEGIN;
SET LOCAL ROLE ficdev_app_owner;

CREATE TABLE IF NOT EXISTS operacao."UsoOpenAi" (
  id uuid PRIMARY KEY,
  em timestamptz(3) NOT NULL DEFAULT now(),
  canal text NOT NULL CHECK (canal IN ('WHATSAPP', 'WEB', 'SISTEMA')),
  workflow text NOT NULL,
  etapa text NOT NULL,
  modelo text NOT NULL,
  "tokensEntrada" integer NOT NULL CHECK ("tokensEntrada" >= 0),
  "tokensSaida" integer NOT NULL CHECK ("tokensSaida" >= 0),
  "custoEstimadoUsd" numeric(12, 6) NOT NULL CHECK ("custoEstimadoUsd" >= 0),
  "duracaoMs" integer NOT NULL CHECK ("duracaoMs" >= 0),
  sucesso boolean NOT NULL,
  "codigoErro" text,
  "versaoPrompt" text NOT NULL
);
CREATE INDEX IF NOT EXISTS "UsoOpenAi_em_idx" ON operacao."UsoOpenAi" (em);

GRANT SELECT, INSERT ON operacao."UsoOpenAi" TO ficdev_node;
COMMIT;
