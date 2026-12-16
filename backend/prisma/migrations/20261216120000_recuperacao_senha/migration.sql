BEGIN;
SET LOCAL ROLE ficdev_app_owner;

ALTER TABLE "operacao"."User" ADD COLUMN "versaoSessao" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "operacao"."RecuperacaoSenha" (
    "userId" UUID PRIMARY KEY REFERENCES "operacao"."User"("id") ON DELETE CASCADE,
    "pedidoId" UUID NOT NULL UNIQUE,
    "tokenHash" VARCHAR(64) UNIQUE,
    "solicitadoEm" TIMESTAMPTZ(3) NOT NULL,
    "expiraEm" TIMESTAMPTZ(3) NOT NULL,
    "utilizadoEm" TIMESTAMPTZ(3),
    CONSTRAINT "recuperacao_validade" CHECK ("expiraEm" > "solicitadoEm")
);

GRANT SELECT, INSERT, UPDATE ON "operacao"."RecuperacaoSenha" TO ficdev_node;

COMMIT;
