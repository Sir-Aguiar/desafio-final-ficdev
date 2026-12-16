BEGIN;
SET LOCAL ROLE ficdev_app_owner;

-- Conteúdo enviado pelo cidadão. Fica fora das views analíticas.
CREATE TABLE "operacao"."ConteudoProcesso" (
    "processoId" UUID NOT NULL,
    "sessaoRef" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "municipio" TEXT NOT NULL,
    "relato" TEXT NOT NULL,
    "textoResposta" TEXT NOT NULL DEFAULT '',
    "versao" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "ConteudoProcesso_pkey" PRIMARY KEY ("processoId"),
    CONSTRAINT "ConteudoProcesso_processoId_fkey"
        FOREIGN KEY ("processoId") REFERENCES "operacao"."Processo"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE
);

GRANT SELECT, INSERT, UPDATE ON "operacao"."ConteudoProcesso" TO ficdev_node;
COMMIT;
