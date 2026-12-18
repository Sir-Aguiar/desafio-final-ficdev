-- Autor e origem de cada versão da minuta. Só aditiva: linhas antigas ficam com origem nula.
DO $$ BEGIN
  CREATE TYPE operacao."OrigemMinuta" AS ENUM ('IA', 'GESTOR');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE operacao."VersaoRespostaProcesso"
  ADD COLUMN IF NOT EXISTS "autorRef" uuid,
  ADD COLUMN IF NOT EXISTS "origem" operacao."OrigemMinuta";
