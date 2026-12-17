BEGIN;
SET LOCAL ROLE ficdev_app_owner;

CREATE TABLE IF NOT EXISTS operacao."Anexo" (
  id uuid PRIMARY KEY,
  "sessaoRef" uuid NOT NULL,
  "processoId" uuid REFERENCES operacao."Processo"(id) ON DELETE RESTRICT,
  "origemId" text NOT NULL UNIQUE,
  tipo text NOT NULL CHECK (tipo IN ('IMAGEM', 'AUDIO', 'VIDEO')),
  "mimeType" text NOT NULL,
  "tamanhoBytes" integer NOT NULL CHECK ("tamanhoBytes" >= 0),
  "chaveArquivo" text NOT NULL,
  estado text NOT NULL DEFAULT 'RECEBIDO'
    CHECK (estado IN ('RECEBIDO', 'EM_PROCESSAMENTO', 'PROCESSADO', 'SEM_TEXTO', 'FALHOU', 'EVIDENCIA')),
  "textoExtraido" text,
  detalhe text,
  "recebidoEm" timestamptz(3) NOT NULL DEFAULT now(),
  "processadoEm" timestamptz(3),
  "excluidoEm" timestamptz(3),
  "motivoExclusao" text
);
CREATE INDEX IF NOT EXISTS "Anexo_processoId_idx" ON operacao."Anexo" ("processoId");
CREATE INDEX IF NOT EXISTS "Anexo_sessaoRef_processoId_idx" ON operacao."Anexo" ("sessaoRef", "processoId");
CREATE INDEX IF NOT EXISTS "Anexo_estado_idx" ON operacao."Anexo" (estado);

CREATE TABLE IF NOT EXISTS operacao."AcessoAnexo" (
  id uuid PRIMARY KEY,
  "anexoId" uuid NOT NULL REFERENCES operacao."Anexo"(id) ON DELETE RESTRICT,
  "processoId" uuid,
  "usuarioRef" uuid NOT NULL,
  acao text NOT NULL,
  em timestamptz(3) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "AcessoAnexo_anexoId_em_idx" ON operacao."AcessoAnexo" ("anexoId", em);

GRANT SELECT, INSERT, UPDATE ON operacao."Anexo" TO ficdev_node;
GRANT SELECT, INSERT ON operacao."AcessoAnexo" TO ficdev_node;
-- O worker de mídia só lê e atualiza o resultado do processamento.
GRANT SELECT, UPDATE ON operacao."Anexo" TO ficdev_python;
COMMIT;
