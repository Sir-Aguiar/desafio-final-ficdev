#!/usr/bin/env bash
set -eu
: "${PGPASSWORD:?}"

if [ "${1:-}" = analitico ]; then
    : "${SUPERSET_READER_DB_PASSWORD:?Preencha SUPERSET_READER_DB_PASSWORD}"

    psql -X --no-password --set ON_ERROR_STOP=1 --dbname ficdev_app <<'SQL'
\getenv password SUPERSET_READER_DB_PASSWORD
BEGIN;
SELECT pg_advisory_xact_lock(20261214, 12);
SELECT 'CREATE ROLE ficdev_superset_reader'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ficdev_superset_reader')
\gexec
ALTER ROLE ficdev_superset_reader LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'password';
ALTER ROLE ficdev_superset_reader IN DATABASE ficdev_app SET default_transaction_read_only TO on;
GRANT CONNECT ON DATABASE ficdev_app TO ficdev_superset_reader;
GRANT USAGE ON SCHEMA analitico TO ficdev_superset_reader;
GRANT SELECT ON
    analitico.vw_atendimentos_semanais,
    analitico.vw_fluxo_processos_semanal,
    analitico.vw_processos_situacao_atual,
    analitico.vw_processos_municipio_mensal,
    analitico.vw_pendencias_semanais,
    analitico.vw_permanencia_setor_semanal,
    analitico.vw_revisoes_semanais,
    analitico.vw_falhas_processamento_semanais
TO ficdev_superset_reader;
COMMIT;
SQL
    exit
fi

: "${SUPERSET_DB_PASSWORD:?Preencha SUPERSET_DB_PASSWORD}"

psql -X --no-password --set ON_ERROR_STOP=1 --dbname postgres <<'SQL'
\getenv password SUPERSET_DB_PASSWORD
SELECT 'CREATE ROLE ficdev_superset LOGIN'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ficdev_superset')
\gexec
ALTER ROLE ficdev_superset LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'password';
SELECT 'CREATE DATABASE ficdev_superset OWNER ficdev_superset'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'ficdev_superset')
\gexec
REVOKE CONNECT ON DATABASE ficdev_superset FROM PUBLIC;
GRANT CONNECT ON DATABASE ficdev_superset TO ficdev_superset;
SQL
