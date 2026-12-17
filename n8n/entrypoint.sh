#!/bin/sh
set -eu

# n8n 3 creates its active credential key on the first server startup.
# A fresh database can therefore reject the initial credential import.
if ! timeout 240 node /setup/setup.cjs montar; then
  if ! grep -q 'No active encryption key found' /tmp/ficdev-setup.erro; then
    echo '[setup] Falha na montagem; servidor nao iniciado.' >&2
    exit 1
  fi
  /docker-entrypoint.sh &
  bootstrap_pid=$!
  trap 'kill -TERM "$bootstrap_pid" 2>/dev/null || true' EXIT INT TERM
  timeout 240 node /setup/setup.cjs aguardar
  kill -TERM "$bootstrap_pid"
  wait "$bootstrap_pid" || true
  trap - EXIT INT TERM
  timeout 240 node /setup/setup.cjs montar
fi

node /setup/setup.cjs dono &
exec /docker-entrypoint.sh
