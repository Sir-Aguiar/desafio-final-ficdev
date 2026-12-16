BEGIN;
SET LOCAL ROLE ficdev_app_owner;

CREATE TABLE "operacao"."TrechoDocumento" (
    "id" UUID NOT NULL,
    "documentoId" UUID,
    "indice" INTEGER NOT NULL,
    "conteudo" TEXT NOT NULL,
    "modeloEmbedding" TEXT NOT NULL,
    "embeddingPequeno" vector(1536),
    "embeddingGrande" halfvec(3072),
    "titulo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "servicoId" UUID,
    "descricao" TEXT,
    "autor" TEXT,
    "inicioVigencia" DATE,
    "fimVigencia" DATE,
    "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "nomeArquivo" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "metadados" JSONB NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrechoDocumento_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trecho_modelo_embedding" CHECK (
        (
            "modeloEmbedding" = 'text-embedding-3-small'
            AND "embeddingPequeno" IS NOT NULL
            AND "embeddingGrande" IS NULL
        )
        OR (
            "modeloEmbedding" = 'text-embedding-3-large'
            AND "embeddingGrande" IS NOT NULL
            AND "embeddingPequeno" IS NULL
        )
    ),
    CONSTRAINT "trecho_vigencia" CHECK (
        "fimVigencia" IS NULL
        OR "inicioVigencia" IS NULL
        OR "fimVigencia" >= "inicioVigencia"
    )
);

CREATE INDEX "TrechoDocumento_documentoId_idx"
    ON "operacao"."TrechoDocumento"("documentoId");

CREATE INDEX "TrechoDocumento_servicoId_idx"
    ON "operacao"."TrechoDocumento"("servicoId");

CREATE INDEX "TrechoDocumento_embeddingPequeno_idx"
    ON "operacao"."TrechoDocumento"
    USING hnsw ("embeddingPequeno" vector_cosine_ops)
    WHERE "embeddingPequeno" IS NOT NULL;

CREATE INDEX "TrechoDocumento_embeddingGrande_idx"
    ON "operacao"."TrechoDocumento"
    USING hnsw ("embeddingGrande" halfvec_cosine_ops)
    WHERE "embeddingGrande" IS NOT NULL;

GRANT USAGE ON SCHEMA "operacao" TO ficdev_python;
GRANT SELECT ON "operacao"."TrechoDocumento" TO ficdev_node;
GRANT SELECT, INSERT, DELETE ON "operacao"."TrechoDocumento" TO ficdev_python;

COMMIT;
