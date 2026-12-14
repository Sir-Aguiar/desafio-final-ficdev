#!/usr/bin/env bash
set -euo pipefail

sha=${1:?Informe o SHA do deploy}
archive_name=${2:?Informe o nome do arquivo}
if [[ ! "$sha" =~ ^[0-9a-f]{40}$ || ! "$archive_name" =~ ^[0-9]+-[0-9]+\.tar\.gz$ ]]; then
  echo "SHA ou nome de arquivo inválido." >&2
  exit 1
fi

umask 077
root="$HOME/ficdev-develop"
archive="$root/.incoming/$archive_name"
if [[ ! -r "$root/.env" || ! -f "$archive" ]]; then
  echo "Confira o .env da VPS e o arquivo enviado em $root." >&2
  exit 1
fi

mkdir -p "$root/releases"
exec 9>"$root/deploy.lock"
flock -w 300 9
release=$(mktemp -d "$root/releases/$sha.XXXXXX")
# O grupo postgres no contêiner precisa ler o script montado de inicialização.
(umask 022; tar --extract --gzip --no-same-owner --no-same-permissions --file "$archive" --directory "$release")
unlink "$archive"

cat > "$release/compose.deploy.yaml" <<YAML
services:
  postgres:
    image: ficdev-develop/postgres:$sha
  backend-node:
    image: ficdev-develop/backend-node:$sha
  backend-python:
    image: ficdev-develop/backend-python:$sha
  frontend:
    image: ficdev-develop/frontend:$sha
YAML

compose() {
  local directory=$1
  shift
  docker compose --project-name ficdev-develop --env-file "$root/.env" \
    --file "$directory/compose.yaml" --file "$directory/compose.deploy.yaml" "$@"
}

compose "$release" config --quiet
compose "$release" build postgres backend-node backend-python frontend
if compose "$release" up --detach --no-build --wait --wait-timeout 240 --remove-orphans; then
  ln -s "$release" "$release/current-link"
  mv -Tf "$release/current-link" "$root/current"
  echo "Deploy confirmado: $sha"
  exit 0
fi

echo "A atualização falhou nos checks de inicialização." >&2
if [[ -L "$root/current" ]]; then
  previous=$(readlink -f "$root/current")
  echo "Reaplicando a versão anterior: $previous" >&2
  if ! compose "$previous" up --detach --no-build --wait --wait-timeout 240 --remove-orphans; then
    echo "A recuperação falhou. Confira o estado da stack na VPS." >&2
  fi
fi
exit 1
