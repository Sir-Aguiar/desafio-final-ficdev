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
whatsapp_atual="$root/.env.whatsapp"
whatsapp_enviado="$archive.whatsapp"
whatsapp_novo="$whatsapp_atual"
if [[ -f "$whatsapp_enviado" ]]; then
  whatsapp_novo="$whatsapp_enviado"
  trap 'if [[ -f "$whatsapp_enviado" ]]; then unlink "$whatsapp_enviado"; fi' EXIT
fi

release=$(mktemp -d "$root/releases/$sha.XXXXXX")
# O grupo postgres no contêiner precisa ler o script montado de inicialização.
(umask 022; tar --extract --gzip --no-same-owner --no-same-permissions --file "$archive" --directory "$release")
unlink "$archive"

compose_base() {
  local directory=$1 whatsapp=$2
  shift 2
  local args=(--project-name ficdev-develop --env-file "$root/.env")
  if [[ -f "$whatsapp" ]]; then
    args+=(--env-file "$whatsapp")
  fi
  docker compose "${args[@]}" --file "$directory/compose.yaml" "$@"
}

# Use a configuração resolvida para incluir todas as imagens locais dos perfis ativos.
compose_base "$release" "$whatsapp_novo" config --format json |
  python3 -c '
import json
import sys

services = json.load(sys.stdin)["services"]
print("services:")
for name, service in services.items():
    if service.get("build"):
        print(f"  {name}:")
        print(f"    image: ficdev-develop/{name}:{sys.argv[1]}")
    elif name == "redis-1":
        print(f"  {name}:")
    if name in ("postgres", "redis-1"):
        print("    ports: !reset []")
' "$sha" > "$release/compose.deploy.yaml"

compose() {
  local directory=$1 whatsapp=$2
  shift 2
  compose_base "$directory" "$whatsapp" --file "$directory/compose.deploy.yaml" "$@"
}

compose "$release" "$whatsapp_novo" config --quiet
compose "$release" "$whatsapp_novo" build
if compose "$release" "$whatsapp_novo" up --detach --no-build --wait --wait-timeout 240 --remove-orphans; then
  if [[ "$whatsapp_novo" == "$whatsapp_enviado" ]]; then
    mv -Tf "$whatsapp_enviado" "$whatsapp_atual"
  fi
  ln -s "$release" "$release/current-link"
  mv -Tf "$release/current-link" "$root/current"
  echo "Deploy confirmado: $sha"
  exit 0
fi

echo "A atualização falhou nos checks de inicialização." >&2
if [[ -L "$root/current" ]]; then
  previous=$(readlink -f "$root/current")
  echo "Reaplicando a versão anterior: $previous" >&2
  if ! compose "$previous" "$whatsapp_atual" up --detach --no-build --wait --wait-timeout 240 --remove-orphans; then
    echo "A recuperação falhou. Confira o estado da stack na VPS." >&2
  fi
fi
exit 1
