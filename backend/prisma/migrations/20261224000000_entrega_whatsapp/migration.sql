BEGIN;
SET LOCAL ROLE ficdev_app_owner;

CREATE TABLE IF NOT EXISTS operacao."EntregaWhatsapp" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "processoId" uuid NOT NULL,
  versao integer NOT NULL,
  estado text NOT NULL DEFAULT 'PENDENTE',
  tentativas integer NOT NULL DEFAULT 0,
  "codigoErro" text,
  "criadaEm" timestamptz(3) NOT NULL DEFAULT now(),
  "atualizadaEm" timestamptz(3) NOT NULL DEFAULT now(),
  "enviadaEm" timestamptz(3),
  CONSTRAINT "EntregaWhatsapp_resposta_fkey"
    FOREIGN KEY ("processoId", versao)
    REFERENCES operacao."VersaoRespostaProcesso" ("processoId", numero) ON DELETE RESTRICT,
  CONSTRAINT "EntregaWhatsapp_processo_versao_key" UNIQUE ("processoId", versao),
  CONSTRAINT "EntregaWhatsapp_estado_valido"
    CHECK (estado IN ('PENDENTE', 'ENVIADA', 'FORA_DA_JANELA', 'SEM_CANAL', 'FALHOU')),
  CONSTRAINT "EntregaWhatsapp_tentativas_nao_negativas" CHECK (tentativas >= 0)
);

CREATE INDEX IF NOT EXISTS "EntregaWhatsapp_estado_idx"
  ON operacao."EntregaWhatsapp" (estado);

GRANT SELECT, INSERT, UPDATE ON operacao."EntregaWhatsapp" TO ficdev_node;
GRANT SELECT ON operacao."EntregaWhatsapp" TO ficdev_python;

COMMIT;
