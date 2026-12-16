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

# Use a leitura do Compose para respeitar a sintaxe e a precedência do .env.
if [[ -z "${JWT_SECRET:-}" ]]; then
  unset JWT_SECRET
fi
jwt_config=$(docker compose --project-name ficdev-develop --env-file "$root/.env" -f - config --format json <<'YAML'
services:
  backend-node:
    image: scratch
    environment:
      JWT_SECRET: ${JWT_SECRET:-}
YAML
)
jwt_configurado=$(python3 -c '
import json
import sys

secret = json.load(sys.stdin)["services"]["backend-node"]["environment"]["JWT_SECRET"]
print("sim" if secret and secret.strip() else "nao")
' <<< "$jwt_config")
unset jwt_config

if [[ "$jwt_configurado" == nao ]]; then
  jwt_secret_novo=$(openssl rand -hex 32)
  chmod go-rwx "$root/.env"
  printf '\nJWT_SECRET=%s\n' "$jwt_secret_novo" >> "$root/.env"
  unset jwt_secret_novo
fi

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
compose_config=$(compose_base "$release" "$whatsapp_novo" config --format json)
python3 -c '
import json
import sys

services = json.load(sys.stdin)["services"]
print("services:")
for name, service in services.items():
    if service.get("build"):
        print(f"  {name}:")
        # O seed usa a imagem do backend e só roda pelo `compose run` do workflow,
        # depois das migrations e com o gestor definido nos secrets.
        imagem = "backend-node" if name == "backend-seed" else name
        print(f"    image: ficdev-develop/{imagem}:{sys.argv[1]}")
        if name == "backend-seed":
            print("    profiles: [manual]")
    elif name == "redis-1":
        print(f"  {name}:")
    if name in ("postgres", "redis-1"):
        print("    ports: !reset []")
' "$sha" <<< "$compose_config" > "$release/compose.deploy.yaml"
unset compose_config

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

  # Este script chega pela entrada padrão do SSH: todo comando que lê stdin
  # precisa de redirecionamento, senão consome o restante do script.
  psql_app() {
    compose "$release" "$whatsapp_atual" exec -T postgres \
      psql -X -q -U postgres -d ficdev_app -v ON_ERROR_STOP=1 "$@"
  }
  migracao="$release/backend/prisma/migrations/20261215230000_conteudo_processo/migration.sql"
  falha_migracao="A stack está no ar, mas a migration ConteudoProcesso não foi aplicada. Registro pelo WhatsApp e painel ficam indisponíveis."
  if ! existe=$(psql_app -Atc "SELECT to_regclass('operacao.\"ConteudoProcesso\"') IS NOT NULL" </dev/null); then
    echo "$falha_migracao (falha ao consultar o banco)" >&2
    exit 1
  fi
  if [[ "$existe" == f ]]; then
    # O arquivo abre a própria transação: ou aplica tudo, ou nada.
    if ! psql_app < "$migracao"; then
      echo "$falha_migracao" >&2
      exit 1
    fi
    echo "Migration ConteudoProcesso aplicada."
  fi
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
