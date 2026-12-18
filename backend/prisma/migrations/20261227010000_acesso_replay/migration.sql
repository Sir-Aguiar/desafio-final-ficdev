BEGIN;
SET LOCAL ROLE ficdev_app_owner;

-- Quem abriu o detalhe de um atendimento no replay. Nunca guarda conteúdo.
CREATE TABLE IF NOT EXISTS operacao."AcessoReplay" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "usuarioRef" uuid NOT NULL,
  "atendimentoRef" uuid NOT NULL,
  em timestamptz(3) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "AcessoReplay_atendimentoRef_em_idx"
  ON operacao."AcessoReplay" ("atendimentoRef", em);
CREATE INDEX IF NOT EXISTS "AcessoReplay_em_idx"
  ON operacao."AcessoReplay" (em);

GRANT SELECT, INSERT ON operacao."AcessoReplay" TO ficdev_node;

COMMIT;
