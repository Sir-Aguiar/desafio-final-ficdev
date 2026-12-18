BEGIN;
SET LOCAL ROLE ficdev_app_owner;

-- Pré-veredito: a sugestão, a análise e a flag de informações incompletas
-- ficam no JSONB do dicionário (pre_veredito). Aqui só o controle de
-- tentativas e a confirmação humana. Aditiva e idempotente.
ALTER TABLE operacao."ConteudoProcesso"
  ADD COLUMN IF NOT EXISTS "preVereditoTentativas" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "preVereditoProximaEm" timestamptz(3),
  ADD COLUMN IF NOT EXISTS "preVereditoErro" text,
  ADD COLUMN IF NOT EXISTS "vereditoAnalise" text,
  ADD COLUMN IF NOT EXISTS "vereditoConfirmado" text,
  ADD COLUMN IF NOT EXISTS "vereditoConfirmadoPor" uuid,
  ADD COLUMN IF NOT EXISTS "vereditoConfirmadoEm" timestamptz(3),
  ADD COLUMN IF NOT EXISTS "vereditoConfirmadoFrase" text,
  ADD COLUMN IF NOT EXISTS "vereditoConfirmadoSobre" integer;

-- Dados estruturados da auditoria (sem relato, nome, telefone ou texto da minuta).
ALTER TABLE operacao."EventoAuditoria" ADD COLUMN IF NOT EXISTS "detalhe" jsonb;
COMMIT;
