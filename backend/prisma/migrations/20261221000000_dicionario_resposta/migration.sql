-- Respostas anteriores ao RF10 continuam legíveis sem inventar dados históricos.
ALTER TABLE operacao."VersaoRespostaProcesso" ADD COLUMN "dicionario" jsonb;
