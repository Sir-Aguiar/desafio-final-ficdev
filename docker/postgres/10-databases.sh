#!/usr/bin/env bash
set -eu

: "${APP_NODE_DB_PASSWORD:?}" "${APP_PYTHON_DB_PASSWORD:?}" "${N8N_DB_PASSWORD:?}"

psql -X --no-password --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<'SQL'
\getenv node_password APP_NODE_DB_PASSWORD
\getenv python_password APP_PYTHON_DB_PASSWORD
\getenv n8n_password N8N_DB_PASSWORD

SELECT format('CREATE ROLE %I', name)
FROM (VALUES ('ficdev_app_owner'), ('ficdev_node'), ('ficdev_python'), ('ficdev_n8n')) AS roles(name)
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = roles.name)
\gexec

ALTER ROLE ficdev_node LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'node_password';
ALTER ROLE ficdev_python LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'python_password';
ALTER ROLE ficdev_n8n LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'n8n_password';

SELECT 'CREATE DATABASE ficdev_app OWNER ficdev_app_owner'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'ficdev_app')
\gexec
SELECT 'CREATE DATABASE ficdev_n8n OWNER ficdev_n8n'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'ficdev_n8n')
\gexec

REVOKE CONNECT ON DATABASE ficdev_app, ficdev_n8n FROM PUBLIC;
GRANT CONNECT ON DATABASE ficdev_app TO ficdev_node, ficdev_python;
GRANT CONNECT ON DATABASE ficdev_n8n TO ficdev_n8n;
SQL
