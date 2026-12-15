BEGIN;

-- A extensão é instalada pelo administrador da conexão de migração.
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public VERSION '0.8.2';

-- O papel sem login conserva a propriedade dos objetos da aplicação.
SET LOCAL ROLE ficdev_app_owner;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "operacao";

-- CreateEnum
CREATE TYPE "operacao"."CodigoCategoria" AS ENUM ('ORIENTACOES', 'SOLICITACOES', 'MANIFESTACOES');

-- CreateEnum
CREATE TYPE "operacao"."Acao" AS ENUM ('ORIENTAR', 'CONFERIR', 'ABRIR', 'ACOMPANHAR');

-- CreateEnum
CREATE TYPE "operacao"."Situacao" AS ENUM ('RECEBIDO', 'EM_TRIAGEM', 'EM_ANALISE', 'AGUARDANDO_COMPLEMENTO', 'ERRO_PROCESSAMENTO', 'EM_REVISAO', 'EM_CORRECAO', 'APROVADO', 'RESPONDIDO', 'ENCERRADO');

-- CreateEnum
CREATE TYPE "operacao"."Modalidade" AS ENUM ('IDENTIFICADA', 'SIGILOSA', 'ANONIMA');

-- CreateEnum
CREATE TYPE "operacao"."TipoPendencia" AS ENUM ('DOCUMENTO_AUSENTE', 'DOCUMENTO_ILEGIVEL', 'DOCUMENTO_INVALIDO', 'DADO_AUSENTE', 'DADO_INCONSISTENTE');

-- CreateEnum
CREATE TYPE "operacao"."DecisaoResposta" AS ENUM ('APROVADA', 'REPROVADA', 'CORRECAO_SOLICITADA');

-- CreateEnum
CREATE TYPE "operacao"."Evento" AS ENUM ('ABERTURA', 'MUDANCA_SITUACAO', 'TRANSFERENCIA', 'REABERTURA');

-- CreateEnum
CREATE TYPE "operacao"."Canal" AS ENUM ('PORTAL', 'CHATBOT', 'HOMOLOGACAO', 'ANONIMO');

-- CreateEnum
CREATE TYPE "operacao"."Desfecho" AS ENUM ('ORIENTADO', 'DOCUMENTOS_CONFERIDOS', 'PROCESSO_ABERTO', 'ACOMPANHAMENTO_LOCAL', 'ENCAMINHADO_CANAL_EXTERNO');

-- CreateTable
CREATE TABLE "operacao"."Servico" (
    "id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Servico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operacao"."Categoria" (
    "codigo" "operacao"."CodigoCategoria" NOT NULL,
    "nome" TEXT NOT NULL,

    CONSTRAINT "Categoria_pkey" PRIMARY KEY ("codigo")
);

-- CreateTable
CREATE TABLE "operacao"."ServicoCategoria" (
    "id" UUID NOT NULL,
    "servicoId" UUID NOT NULL,
    "categoriaCodigo" "operacao"."CodigoCategoria" NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "acoesHabilitadas" "operacao"."Acao"[] DEFAULT ARRAY[]::"operacao"."Acao"[],

    CONSTRAINT "ServicoCategoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operacao"."Atendimento" (
    "id" UUID NOT NULL,
    "servicoCategoriaId" UUID NOT NULL,
    "processoId" UUID,
    "acao" "operacao"."Acao" NOT NULL,
    "canal" "operacao"."Canal" NOT NULL,
    "desfecho" "operacao"."Desfecho" NOT NULL,
    "registradoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Atendimento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operacao"."Processo" (
    "id" UUID NOT NULL,
    "operacaoAberturaId" UUID NOT NULL,
    "servicoCategoriaId" UUID NOT NULL,
    "situacao" "operacao"."Situacao" NOT NULL DEFAULT 'RECEBIDO',
    "revisao" INTEGER NOT NULL DEFAULT 1,
    "modalidade" "operacao"."Modalidade",
    "protocolo" TEXT,
    "setorAtual" TEXT,
    "municipioIbge" VARCHAR(7),
    "abertoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "encerradoEm" TIMESTAMPTZ(3),

    CONSTRAINT "Processo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operacao"."MovimentacaoProcesso" (
    "id" UUID NOT NULL,
    "processoId" UUID NOT NULL,
    "revisao" INTEGER NOT NULL,
    "evento" "operacao"."Evento" NOT NULL,
    "situacaoAnterior" "operacao"."Situacao",
    "situacaoNova" "operacao"."Situacao" NOT NULL,
    "setorAnterior" TEXT,
    "setorNovo" TEXT,
    "origem" TEXT NOT NULL,
    "responsavelRef" UUID,
    "motivo" TEXT,
    "registradaEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MovimentacaoProcesso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operacao"."User" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "senhaHash" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operacao"."Documento" (
    "id" UUID NOT NULL,
    "titulo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "servicoId" UUID NOT NULL,
    "cadastradoPorId" UUID,
    "descricao" TEXT,
    "autor" TEXT,
    "inicioVigencia" DATE,
    "fimVigencia" DATE,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "modeloEmbedding" TEXT NOT NULL,
    "chaveArquivo" TEXT NOT NULL,
    "nomeArquivo" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "tamanhoBytes" INTEGER NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Documento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operacao"."RequisitoDocumental" (
    "id" UUID NOT NULL,
    "servicoId" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "obrigatorio" BOOLEAN NOT NULL DEFAULT true,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "RequisitoDocumental_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operacao"."PendenciaProcesso" (
    "id" UUID NOT NULL,
    "processoId" UUID NOT NULL,
    "tipo" "operacao"."TipoPendencia" NOT NULL,
    "requisitoId" UUID,
    "campo" TEXT,
    "revisaoAbertura" INTEGER NOT NULL,
    "revisaoResolucao" INTEGER,
    "abertaEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvidaEm" TIMESTAMPTZ(3),

    CONSTRAINT "PendenciaProcesso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operacao"."VersaoRespostaProcesso" (
    "id" UUID NOT NULL,
    "processoId" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "conteudo" TEXT NOT NULL,
    "criadaEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decisao" "operacao"."DecisaoResposta",
    "revisorRef" UUID,
    "justificativa" TEXT,
    "revisaoDecisao" INTEGER,
    "decididaEm" TIMESTAMPTZ(3),
    "revisaoPublicacao" INTEGER,
    "publicadaEm" TIMESTAMPTZ(3),

    CONSTRAINT "VersaoRespostaProcesso_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Servico_codigo_key" ON "operacao"."Servico"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "ServicoCategoria_servicoId_categoriaCodigo_key" ON "operacao"."ServicoCategoria"("servicoId", "categoriaCodigo");

-- CreateIndex
CREATE INDEX "Atendimento_processoId_registradoEm_idx" ON "operacao"."Atendimento"("processoId", "registradoEm");

-- CreateIndex
CREATE UNIQUE INDEX "Processo_operacaoAberturaId_key" ON "operacao"."Processo"("operacaoAberturaId");

-- CreateIndex
CREATE UNIQUE INDEX "Processo_protocolo_key" ON "operacao"."Processo"("protocolo");

-- CreateIndex
CREATE UNIQUE INDEX "MovimentacaoProcesso_processoId_revisao_key" ON "operacao"."MovimentacaoProcesso"("processoId", "revisao");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "operacao"."User"("email");

-- CreateIndex
CREATE INDEX "Documento_servicoId_ativo_idx" ON "operacao"."Documento"("servicoId", "ativo");

-- CreateIndex
CREATE INDEX "Documento_cadastradoPorId_idx" ON "operacao"."Documento"("cadastradoPorId");

-- CreateIndex
CREATE UNIQUE INDEX "RequisitoDocumental_servicoId_codigo_key" ON "operacao"."RequisitoDocumental"("servicoId", "codigo");

-- CreateIndex
CREATE INDEX "PendenciaProcesso_processoId_resolvidaEm_idx" ON "operacao"."PendenciaProcesso"("processoId", "resolvidaEm");

-- CreateIndex
CREATE UNIQUE INDEX "VersaoRespostaProcesso_processoId_numero_key" ON "operacao"."VersaoRespostaProcesso"("processoId", "numero");

-- AddForeignKey
ALTER TABLE "operacao"."ServicoCategoria" ADD CONSTRAINT "ServicoCategoria_servicoId_fkey" FOREIGN KEY ("servicoId") REFERENCES "operacao"."Servico"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operacao"."ServicoCategoria" ADD CONSTRAINT "ServicoCategoria_categoriaCodigo_fkey" FOREIGN KEY ("categoriaCodigo") REFERENCES "operacao"."Categoria"("codigo") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operacao"."Atendimento" ADD CONSTRAINT "Atendimento_servicoCategoriaId_fkey" FOREIGN KEY ("servicoCategoriaId") REFERENCES "operacao"."ServicoCategoria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operacao"."Atendimento" ADD CONSTRAINT "Atendimento_processoId_fkey" FOREIGN KEY ("processoId") REFERENCES "operacao"."Processo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operacao"."Processo" ADD CONSTRAINT "Processo_servicoCategoriaId_fkey" FOREIGN KEY ("servicoCategoriaId") REFERENCES "operacao"."ServicoCategoria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operacao"."MovimentacaoProcesso" ADD CONSTRAINT "MovimentacaoProcesso_processoId_fkey" FOREIGN KEY ("processoId") REFERENCES "operacao"."Processo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operacao"."Documento" ADD CONSTRAINT "Documento_servicoId_fkey" FOREIGN KEY ("servicoId") REFERENCES "operacao"."Servico"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operacao"."Documento" ADD CONSTRAINT "Documento_cadastradoPorId_fkey" FOREIGN KEY ("cadastradoPorId") REFERENCES "operacao"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operacao"."RequisitoDocumental" ADD CONSTRAINT "RequisitoDocumental_servicoId_fkey" FOREIGN KEY ("servicoId") REFERENCES "operacao"."Servico"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operacao"."PendenciaProcesso" ADD CONSTRAINT "PendenciaProcesso_processoId_fkey" FOREIGN KEY ("processoId") REFERENCES "operacao"."Processo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operacao"."PendenciaProcesso" ADD CONSTRAINT "PendenciaProcesso_requisitoId_fkey" FOREIGN KEY ("requisitoId") REFERENCES "operacao"."RequisitoDocumental"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operacao"."VersaoRespostaProcesso" ADD CONSTRAINT "VersaoRespostaProcesso_processoId_fkey" FOREIGN KEY ("processoId") REFERENCES "operacao"."Processo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Cada pendência tem um único alvo compatível com seu tipo.
ALTER TABLE "operacao"."PendenciaProcesso"
    ADD CONSTRAINT "pendencia_alvo" CHECK (
        CASE WHEN "tipo" IN ('DOCUMENTO_AUSENTE', 'DOCUMENTO_ILEGIVEL', 'DOCUMENTO_INVALIDO')
             THEN "requisitoId" IS NOT NULL AND "campo" IS NULL
             ELSE "requisitoId" IS NULL AND "campo" IS NOT NULL AND btrim("campo") <> ''
        END
    );

-- Os prefixos distinguem um código de campo de um ID de requisito.
CREATE UNIQUE INDEX "pendencia_aberta_unica"
    ON "operacao"."PendenciaProcesso" (
        "processoId", (CASE WHEN "requisitoId" IS NOT NULL
                            THEN 'requisito:' || "requisitoId"::text
                            ELSE 'campo:' || "campo" END)
    )
    WHERE "resolvidaEm" IS NULL;

GRANT USAGE ON SCHEMA "operacao" TO ficdev_node;
GRANT SELECT ON "operacao"."RequisitoDocumental" TO ficdev_node;
GRANT SELECT, INSERT ON
    "operacao"."Servico", "operacao"."Categoria", "operacao"."ServicoCategoria",
    "operacao"."Atendimento", "operacao"."Processo", "operacao"."MovimentacaoProcesso",
    "operacao"."User", "operacao"."Documento", "operacao"."PendenciaProcesso",
    "operacao"."VersaoRespostaProcesso"
TO ficdev_node;
GRANT UPDATE ON
    "operacao"."Servico", "operacao"."Categoria", "operacao"."ServicoCategoria",
    "operacao"."Processo", "operacao"."User", "operacao"."Documento",
    "operacao"."PendenciaProcesso", "operacao"."VersaoRespostaProcesso"
TO ficdev_node;

COMMIT;
