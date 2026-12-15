BEGIN;
SET LOCAL ROLE ficdev_app_owner;

CREATE TABLE "operacao"."RecebimentoChatbot" (
    "id" UUID NOT NULL,
    "atendimentoId" UUID NOT NULL,
    "servicoCategoriaId" UUID,
    "tipo" TEXT NOT NULL,
    "resumo" JSONB NOT NULL,
    "recebidoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RecebimentoChatbot_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RecebimentoChatbot_servicoCategoriaId_fkey"
        FOREIGN KEY ("servicoCategoriaId") REFERENCES "operacao"."ServicoCategoria"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "RecebimentoChatbot_atendimentoId_recebidoEm_idx"
ON "operacao"."RecebimentoChatbot"("atendimentoId", "recebidoEm");

GRANT SELECT, INSERT, UPDATE ON "operacao"."RecebimentoChatbot" TO ficdev_node;
COMMIT;
