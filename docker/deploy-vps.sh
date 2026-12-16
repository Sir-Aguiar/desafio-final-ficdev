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

# Gera no .env os segredos internos que faltarem. Os existentes são preservados.
# A leitura usa o Compose para respeitar a sintaxe e a precedência do .env.
for segredo in JWT_SECRET CHATBOT_API_TOKEN WA_N8N_HEADER_KEY CHATBOT_DB_PASSWORD; do
  if [[ -z "${!segredo:-}" ]]; then
    unset "$segredo"
  fi
  config=$(docker compose --project-name ficdev-develop --env-file "$root/.env" -f - config --format json <<YAML
services:
  leitura:
    image: scratch
    environment:
      VALOR: \${$segredo:-}
YAML
)
  configurado=$(python3 -c '
import json
import sys

valor = json.load(sys.stdin)["services"]["leitura"]["environment"]["VALOR"]
print("sim" if valor and valor.strip() else "nao")
' <<< "$config")
  unset config

  if [[ "$configurado" == nao ]]; then
    novo=$(openssl rand -hex 32)
    chmod go-rwx "$root/.env"
    printf '\n%s=%s\n' "$segredo" "$novo" >> "$root/.env"
    unset novo
  fi
done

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

# Prepare o banco antes de iniciar o backend, o seed e os workflows novos.
compose "$release" "$whatsapp_novo" up --detach --no-build --wait --wait-timeout 120 postgres
psql_app() {
  compose "$release" "$whatsapp_novo" exec -T postgres \
    psql -X -q -U postgres -d ficdev_app -v ON_ERROR_STOP=1 "$@"
}
aplicar_migracao() {
  local nome=$1 tabela=$2 existe
  if ! existe=$(psql_app -Atc "SELECT to_regclass('operacao.\"$tabela\"') IS NOT NULL" </dev/null); then
    echo "Não foi possível consultar a migration $nome." >&2
    return 1
  fi
  if [[ "$existe" == f ]]; then
    # Cada arquivo abre sua própria transação; uma falha impede a troca da aplicação.
    if ! psql_app < "$release/backend/prisma/migrations/$nome/migration.sql"; then
      echo "Não foi possível aplicar a migration $nome. A aplicação anterior foi preservada." >&2
      return 1
    fi
    echo "Migration $tabela aplicada."
  fi
}
aplicar_migracao 20261215230000_conteudo_processo ConteudoProcesso
aplicar_migracao 20261216120000_recuperacao_senha RecuperacaoSenha
# Só acrescenta colunas (ADD COLUMN IF NOT EXISTS): pode rodar a cada deploy.
if ! psql_app < "$release/backend/prisma/migrations/20261216120000_contato_triagem/migration.sql"; then
  echo "Não foi possível aplicar a migration contato_triagem. A aplicação anterior foi preservada." >&2
  exit 1
fi

if compose "$release" "$whatsapp_novo" up --detach --no-build --wait --wait-timeout 420 --remove-orphans; then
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
  if ! compose "$previous" "$whatsapp_atual" up --detach --no-build --wait --wait-timeout 420 --remove-orphans; then
    echo "A recuperação falhou. Confira o estado da stack na VPS." >&2
  fi
fi
exit 1
