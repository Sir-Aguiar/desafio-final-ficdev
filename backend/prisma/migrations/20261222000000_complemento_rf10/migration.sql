ALTER TABLE operacao."PendenciaProcesso"
  ADD COLUMN "orientacao" text,
  ADD COLUMN "complemento" text,
  ADD CONSTRAINT "complemento_resolvido" CHECK ("complemento" IS NULL OR "resolvidaEm" IS NOT NULL);
