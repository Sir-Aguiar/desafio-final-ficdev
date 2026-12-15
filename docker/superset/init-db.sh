#!/usr/bin/env bash
set -eu
: "${PGPASSWORD:?}" "${SUPERSET_DB_PASSWORD:?Preencha SUPERSET_DB_PASSWORD}"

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
