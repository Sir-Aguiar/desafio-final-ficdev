BEGIN;
SET LOCAL ROLE ficdev_app_owner;

-- Triagem (E1.1). Itens antigos ficam sem estes dados.
ALTER TABLE "operacao"."ConteudoProcesso"
    ADD COLUMN IF NOT EXISTS "medicamento" TEXT,
    ADD COLUMN IF NOT EXISTS "contatoNome" TEXT,
    ADD COLUMN IF NOT EXISTS "contatoTelefone" TEXT;
COMMIT;
