BEGIN;
SET LOCAL ROLE ficdev_app_owner;

ALTER TABLE operacao."EntregaWhatsapp"
  ADD COLUMN IF NOT EXISTS evento text NOT NULL DEFAULT 'PUBLICADA';

ALTER TABLE operacao."EntregaWhatsapp"
  DROP CONSTRAINT IF EXISTS "EntregaWhatsapp_processo_versao_key";

ALTER TABLE operacao."EntregaWhatsapp"
  DROP CONSTRAINT IF EXISTS "EntregaWhatsapp_processo_versao_evento_key";
ALTER TABLE operacao."EntregaWhatsapp"
  ADD CONSTRAINT "EntregaWhatsapp_processo_versao_evento_key"
  UNIQUE ("processoId", versao, evento);

ALTER TABLE operacao."EntregaWhatsapp"
  DROP CONSTRAINT IF EXISTS "EntregaWhatsapp_evento_valido";
ALTER TABLE operacao."EntregaWhatsapp"
  ADD CONSTRAINT "EntregaWhatsapp_evento_valido"
  CHECK (evento IN ('PUBLICADA', 'REPROVADA'));

COMMIT;
