BEGIN;
SET LOCAL ROLE ficdev_app_owner;

-- Trilha do atendimento (replay no painel do gestor). Só códigos, ids e números:
-- nenhuma coluna guarda texto livre, nome, telefone ou conteúdo da conversa.

CREATE TABLE IF NOT EXISTS operacao."PassoAtendimento" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave text NOT NULL,
  "atendimentoRef" uuid NOT NULL,
  sequencia integer NOT NULL,
  "ocorridoEm" timestamptz(3) NOT NULL DEFAULT now(),
  "duracaoMs" integer NOT NULL DEFAULT 0,
  canal text NOT NULL,
  origem text NOT NULL,
  no text NOT NULL,
  macroetapa text NOT NULL,
  "passoAntes" text,
  "passoDepois" text,
  decisao text,
  ferramenta text,
  motor text NOT NULL,
  resultado text NOT NULL,
  tentativa integer,
  "tentativaMaximo" integer,
  "codigoErro" text,
  fontes jsonb NOT NULL DEFAULT '[]'::jsonb,
  referencias jsonb NOT NULL DEFAULT '[]'::jsonb,
  "versaoFluxo" text NOT NULL,
  fluxo text,
  desfecho text,
  "processoId" uuid,
  modelo text,
  "tokensEntrada" integer,
  "tokensSaida" integer,
  "custoUsd" numeric(12, 6),
  CONSTRAINT "PassoAtendimento_chave_key" UNIQUE (chave),
  CONSTRAINT "PassoAtendimento_ref_sequencia_key" UNIQUE ("atendimentoRef", sequencia),
  CONSTRAINT "PassoAtendimento_canal_valido" CHECK (canal IN ('WEB', 'WHATSAPP')),
  CONSTRAINT "PassoAtendimento_sequencia_positiva" CHECK (sequencia > 0),
  CONSTRAINT "PassoAtendimento_duracao_valida" CHECK ("duracaoMs" >= 0),
  CONSTRAINT "PassoAtendimento_motor_valido" CHECK (motor IN ('REGRA', 'LOCAL', 'OPENAI')),
  CONSTRAINT "PassoAtendimento_codigos_validos" CHECK (
    no ~ '^[A-Z][A-Z0-9_.:-]{0,99}$'
    AND macroetapa ~ '^[A-Z][A-Z0-9_]{0,49}$'
    AND origem ~ '^[A-Z][A-Z0-9_-]{0,19}$'
    AND resultado ~ '^[A-Z][A-Z0-9_]{0,49}$'
    AND ("versaoFluxo" ~ '^[A-Za-z0-9._-]{1,30}$')
    AND ("passoAntes" IS NULL OR "passoAntes" ~ '^[a-z][a-z0-9_]{0,29}$')
    AND ("passoDepois" IS NULL OR "passoDepois" ~ '^[a-z][a-z0-9_]{0,29}$')
    AND (decisao IS NULL OR decisao ~ '^[A-Z][A-Z0-9_.:-]{0,99}$')
    AND (ferramenta IS NULL OR ferramenta ~ '^[A-Za-z][A-Za-z0-9_.:-]{0,99}$')
    AND ("codigoErro" IS NULL OR "codigoErro" ~ '^[A-Z][A-Z0-9_.:-]{0,99}$')
    AND (fluxo IS NULL OR fluxo ~ '^[A-Z][A-Z0-9_]{0,29}$')
    AND (desfecho IS NULL OR desfecho ~ '^[A-Z][A-Z0-9_]{0,29}$')
    AND (modelo IS NULL OR modelo ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,59}$')
  ),
  CONSTRAINT "PassoAtendimento_numeros_validos" CHECK (
    (tentativa IS NULL OR tentativa > 0)
    AND ("tentativaMaximo" IS NULL OR "tentativaMaximo" > 0)
    AND ("tokensEntrada" IS NULL OR "tokensEntrada" >= 0)
    AND ("tokensSaida" IS NULL OR "tokensSaida" >= 0)
    AND ("custoUsd" IS NULL OR "custoUsd" >= 0)
  )
);

CREATE INDEX IF NOT EXISTS "PassoAtendimento_ocorridoEm_idx"
  ON operacao."PassoAtendimento" ("ocorridoEm");
CREATE INDEX IF NOT EXISTS "PassoAtendimento_processoId_idx"
  ON operacao."PassoAtendimento" ("processoId") WHERE "processoId" IS NOT NULL;

-- Resumo por atendimento: sustenta a lista sem varrer todos os passos.
CREATE TABLE IF NOT EXISTS operacao."AtendimentoTrilha" (
  "atendimentoRef" uuid PRIMARY KEY,
  canal text NOT NULL,
  "iniciadoEm" timestamptz(3) NOT NULL,
  "ultimoEm" timestamptz(3) NOT NULL,
  passos integer NOT NULL DEFAULT 0,
  falhas integer NOT NULL DEFAULT 0,
  tentativas integer NOT NULL DEFAULT 0,
  fluxo text,
  desfecho text,
  "processoId" uuid,
  "tokensEntrada" integer NOT NULL DEFAULT 0,
  "tokensSaida" integer NOT NULL DEFAULT 0,
  "custoUsd" numeric(14, 6) NOT NULL DEFAULT 0,
  CONSTRAINT "AtendimentoTrilha_canal_valido" CHECK (canal IN ('WEB', 'WHATSAPP'))
);

CREATE INDEX IF NOT EXISTS "AtendimentoTrilha_iniciadoEm_idx"
  ON operacao."AtendimentoTrilha" ("iniciadoEm" DESC);
CREATE INDEX IF NOT EXISTS "AtendimentoTrilha_processoId_idx"
  ON operacao."AtendimentoTrilha" ("processoId") WHERE "processoId" IS NOT NULL;

-- Marca SIGILO (denúncia): só ref, canal e data. Os passos já gravados ficam,
-- mas nunca são exibidos nem agregados, e nenhum passo novo é gravado.
CREATE TABLE IF NOT EXISTS operacao."SigiloAtendimento" (
  "atendimentoRef" uuid PRIMARY KEY,
  canal text NOT NULL,
  "marcadoEm" timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT "SigiloAtendimento_canal_valido" CHECK (canal IN ('WEB', 'WHATSAPP'))
);

CREATE INDEX IF NOT EXISTS "SigiloAtendimento_marcadoEm_idx"
  ON operacao."SigiloAtendimento" ("marcadoEm" DESC);

-- A trilha é imutável pelo painel; só a retenção apaga (DELETE).
GRANT SELECT, INSERT, UPDATE, DELETE ON operacao."PassoAtendimento" TO ficdev_node;
GRANT SELECT, INSERT, UPDATE, DELETE ON operacao."AtendimentoTrilha" TO ficdev_node;
GRANT SELECT, INSERT, DELETE ON operacao."SigiloAtendimento" TO ficdev_node;

COMMIT;
