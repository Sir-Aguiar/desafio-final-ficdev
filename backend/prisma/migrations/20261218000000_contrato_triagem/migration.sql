BEGIN;
SET LOCAL ROLE ficdev_app_owner;

-- Preserve legacy columns for rollback; never silently choose conflicting results.
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM operacao."ConteudoProcesso"
    WHERE "veredito" IS NOT NULL AND (
      "veredito" NOT IN ('VIAVEL', 'NAO_VIAVEL') OR
      ("resultadoTriagem" IS NOT NULL AND "resultadoTriagem" <> "veredito")
    )
  ) THEN
    RAISE EXCEPTION 'Conflito no resultado da triagem: reconciliar dados antes de migrar';
  END IF;
END $$;

UPDATE operacao."ConteudoProcesso"
SET "resultadoTriagem" = "veredito"
WHERE "resultadoTriagem" IS NULL AND "veredito" IS NOT NULL;

COMMIT;
