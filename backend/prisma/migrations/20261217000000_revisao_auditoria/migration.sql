BEGIN;
SET LOCAL ROLE ficdev_app_owner;
ALTER TABLE operacao."ConteudoProcesso" ADD COLUMN "resultadoTriagem" text, ADD COLUMN "classificacao" text, ADD COLUMN "classificacaoSugerida" text, ADD COLUMN "historicoClassificacao" jsonb NOT NULL DEFAULT '[]', ADD COLUMN "orgaoSugerido" text, ADD COLUMN "encaminhamentos" jsonb NOT NULL DEFAULT '[]';
CREATE TABLE operacao."EventoAuditoria" (id uuid PRIMARY KEY, chave text NOT NULL UNIQUE, "ocorridoEm" timestamptz(3) NOT NULL DEFAULT now(), "referenciaId" uuid NOT NULL, "referenciaTipo" text NOT NULL, etapa text NOT NULL, "executorTipo" text NOT NULL, "executorRef" uuid, resultado text NOT NULL, ferramenta text, "duracaoMs" integer NOT NULL DEFAULT 0, tentativa jsonb, fontes jsonb NOT NULL DEFAULT '[]', modelo jsonb, "codigoErro" text, decisao text);
CREATE INDEX ON operacao."EventoAuditoria" ("ocorridoEm");
CREATE TABLE operacao."RelatorioGerencial" (id uuid PRIMARY KEY, chave text NOT NULL UNIQUE, revisao integer NOT NULL DEFAULT 1, situacao text NOT NULL DEFAULT 'AGUARDANDO_REVISAO', "geradoEm" timestamptz(3) NOT NULL DEFAULT now(), pacote jsonb NOT NULL, versoes jsonb NOT NULL, decisoes jsonb NOT NULL DEFAULT '[]', "publicadaVersao" integer);
GRANT SELECT, INSERT ON operacao."EventoAuditoria" TO ficdev_node;
GRANT SELECT, INSERT, UPDATE ON operacao."RelatorioGerencial" TO ficdev_node;

ALTER TABLE operacao."ConteudoProcesso" ADD CONSTRAINT triagem_resultado_valido CHECK ("resultadoTriagem" IN ('VIAVEL','NAO_VIAVEL'));
ALTER TABLE operacao."RelatorioGerencial" ADD CONSTRAINT relatorio_situacao_valida CHECK (situacao IN ('AGUARDANDO_REVISAO','EM_CORRECAO','APROVADO','REPROVADO'));
ALTER TABLE operacao."EventoAuditoria" ADD CONSTRAINT auditoria_duracao_valida CHECK ("duracaoMs" >= 0);
COMMIT;
