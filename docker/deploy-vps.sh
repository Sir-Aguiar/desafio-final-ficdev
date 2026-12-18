#!/usr/bin/env bash
set -euo pipefail

sha=${1:?Informe o SHA do deploy}
archive_name=${2:?Informe o nome do arquivo}
# Prefixo das imagens no registro (ex.: ghcr.io/dono/repo). A CI já as baixou na VPS.
# Quarto argumento opcional: nome do projeto Compose (padrão ficdev-develop).
prefix=${3:-ficdev-develop}
# Nome do projeto Compose e do diretório em $HOME (padrão ficdev-develop; a master reaproveita o mesmo projeto).
projeto=${4:-ficdev-develop}
if [[ ! "$projeto" =~ ^[a-z0-9][a-z0-9_-]*$ ]]; then
  echo "Nome de projeto Compose inválido." >&2
  exit 1
fi
if [[ ! "$sha" =~ ^[0-9a-f]{40}$ || ! "$archive_name" =~ ^[0-9]+-[0-9]+\.tar\.gz$ || ! "$prefix" =~ ^[a-z0-9][a-z0-9._/-]*$ ]]; then
  echo "SHA ou nome de arquivo inválido." >&2
  exit 1
fi

umask 077
root="$HOME/$projeto"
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
# CPF_CHAVE (cifra) e CPF_HMAC_CHAVE (busca) são gravadas uma única vez e nunca trocadas: perder a CPF_CHAVE
# torna os CPFs já gravados irrecuperáveis. Cada uma recebe seu próprio valor aleatório (64 hex).
for segredo in JWT_SECRET CHATBOT_API_TOKEN WA_N8N_HEADER_KEY CHATBOT_DB_PASSWORD CPF_CHAVE CPF_HMAC_CHAVE; do
  if [[ -z "${!segredo:-}" ]]; then
    unset "$segredo"
  fi
  config=$(docker compose --project-name "$projeto" --env-file "$root/.env" -f - config --format json <<YAML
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
  local args=(--project-name "$projeto" --env-file "$root/.env")
  if [[ -f "$whatsapp" ]]; then
    args+=(--env-file "$whatsapp")
  fi
  docker compose "${args[@]}" --file "$directory/compose.yaml" "$@"
}

# Use a configuração resolvida para incluir todas as imagens locais dos perfis ativos.
compose_config=$(compose_base "$release" "$whatsapp_novo" config --format json)
python3 "$release/docker/compose-deploy.py" "$sha" "$prefix" <<< "$compose_config" > "$release/compose.deploy.yaml"
unset compose_config

compose() {
  local directory=$1 whatsapp=$2
  shift 2
  compose_base "$directory" "$whatsapp" --file "$directory/compose.deploy.yaml" "$@"
}

compose "$release" "$whatsapp_novo" config --quiet
# Nada é construído na VPS (2 vCPU, sem swap): a CI publica as imagens no registro e
# baixa as novas aqui. Sem elas, o deploy para antes de tocar na stack.
faltando=$(python3 - "$release/compose.deploy.yaml" <<'PY'
import re, subprocess, sys
for imagem in sorted(set(re.findall(r"image: (\S+)", open(sys.argv[1]).read()))):
    if subprocess.run(["docker", "image", "inspect", imagem], capture_output=True).returncode:
        print(imagem)
PY
)
if [[ -n "$faltando" ]]; then
  echo "Imagens ausentes na VPS (a CI deve baixá-las antes):" >&2
  echo "$faltando" >&2
  exit 1
fi

# Prepare o banco antes de iniciar o backend, o seed e os workflows novos.
compose "$release" "$whatsapp_novo" up --detach --no-build --wait --wait-timeout 120 postgres
psql_app() {
  compose "$release" "$whatsapp_novo" exec -T postgres \
    psql -X -q -U postgres -d ficdev_app -v ON_ERROR_STOP=1 "$@"
}
rodar_migracao() {
  local nome=$1
  # Cada arquivo abre sua própria transação; uma falha impede a troca da aplicação.
  if ! psql_app < "$release/backend/prisma/migrations/$nome/migration.sql"; then
    echo "Não foi possível aplicar a migration $nome. A aplicação anterior foi preservada." >&2
    return 1
  fi
}
# Sem histórico do Prisma na VPS: cada migration é reconhecida pela tabela ou coluna que cria.
falta() {
  local objeto=$1 coluna=${2:-} existe consulta
  consulta="SELECT to_regclass('$objeto') IS NOT NULL"
  if [[ -n "$coluna" ]]; then
    consulta="SELECT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('$objeto') AND attname = '$coluna' AND attnum > 0 AND NOT attisdropped)"
  fi
  if ! existe=$(psql_app -Atc "$consulta" </dev/null); then
    echo "Não foi possível consultar $objeto no banco." >&2
    exit 1
  fi
  [[ "$existe" == f ]]
}
aplicar_migracao() {
  local nome=$1 objeto=$2 coluna=${3:-}
  if falta "$objeto" "$coluna"; then
    rodar_migracao "$nome"
    echo "Migration $nome aplicada."
  fi
}
aplicar_migracao 20261214000000_init_operacao 'operacao."Servico"'
aplicar_migracao 20261214193000_recebimento_chatbot 'operacao."RecebimentoChatbot"'
aplicar_migracao 20261214200000_analitico_superset 'analitico.vw_atendimentos_semanais'
if falta 'operacao."TrechoDocumento"'; then
  # A tabela usa vector e halfvec. Só o superusuário cria ou atualiza a extensão.
  psql_app -c 'CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public' \
    -c 'ALTER EXTENSION vector UPDATE' </dev/null
  aplicar_migracao 20261214210000_trechos_documento 'operacao."TrechoDocumento"'
fi
# Só concede permissão: pode rodar a cada deploy.
rodar_migracao 20261215220500_requisito_escrita
aplicar_migracao 20261215230000_conteudo_processo 'operacao."ConteudoProcesso"'
aplicar_migracao 20261216120000_recuperacao_senha 'operacao."RecuperacaoSenha"'
# Só acrescenta colunas (ADD COLUMN IF NOT EXISTS): pode rodar a cada deploy.
rodar_migracao 20261216120000_contato_triagem
aplicar_migracao 20261217000000_revisao_auditoria 'operacao."EventoAuditoria"'
# Colunas do veredito e vínculos dos cenários; idempotente.
rodar_migracao 20261217000000_veredito_triagem
# Reconciliação idempotente; conflito de resultados interrompe o deploy.
rodar_migracao 20261218000000_contrato_triagem
rodar_migracao 20261218120000_rf08
# Anexos de mídia: tabelas novas e permissões; idempotente.
aplicar_migracao 20261219000000_anexos_midia 'operacao."Anexo"'
# Registro de uso da OpenAI (sem conteúdo): tabela nova; idempotente.
aplicar_migracao 20261220000000_uso_openai 'operacao."UsoOpenAi"'
# Os ALTER TABLE de cada migration são atômicos; a coluna indica se já foi aplicada.
aplicar_migracao 20261221000000_dicionario_resposta 'operacao."VersaoRespostaProcesso"' dicionario
aplicar_migracao 20261222000000_complemento_rf10 'operacao."PendenciaProcesso"' complemento
aplicar_migracao 20261223000000_job_ingestao 'operacao."JobIngestao"'
aplicar_migracao 20261223000000_minuta_autor_origem 'operacao."VersaoRespostaProcesso"' origem
aplicar_migracao 20261223010000_preveredito_confirmacao 'operacao."ConteudoProcesso"' vereditoConfirmado
aplicar_migracao 20261224000000_entrega_whatsapp 'operacao."EntregaWhatsapp"'
# Replay do atendimento: trilha de passos (só códigos e números), marca SIGILO e registro de acesso; idempotente.
aplicar_migracao 20261227000000_trilha_atendimento 'operacao."PassoAtendimento"'
aplicar_migracao 20261227010000_acesso_replay 'operacao."AcessoReplay"'
aplicar_migracao 20261228000000_entrega_manifestacao 'operacao."EntregaWhatsapp"' evento
# CPF cifrado do titular (hash HMAC para busca) e vínculo opcional do processo; idempotente.
aplicar_migracao 20261229000000_titular_cpf 'operacao."Titular"'

if compose "$release" "$whatsapp_novo" up --detach --no-build --wait --wait-timeout 420 --remove-orphans; then
  if [[ "$whatsapp_novo" == "$whatsapp_enviado" ]]; then
    mv -Tf "$whatsapp_enviado" "$whatsapp_atual"
  fi
  anterior=""
  if [[ -L "$root/current" ]]; then
    anterior=$(basename "$(readlink -f "$root/current")")
    anterior=${anterior%%.*}
  fi
  ln -s "$release" "$release/current-link"
  mv -Tf "$release/current-link" "$root/current"
  echo "Deploy confirmado: $sha"

  # Libera disco: fica só a imagem deste deploy e a do anterior (para o rollback).
  # Só imagens do projeto; volumes não são tocados e imagem em uso nunca é removida.
  { docker image ls --format '{{.Repository}}:{{.Tag}}' "$prefix/*"
    docker image ls --format '{{.Repository}}:{{.Tag}}' 'ficdev-develop/*'; } |
    while IFS= read -r imagem; do
      tag=${imagem##*:}
      if [[ "$tag" != "$sha" && "$tag" != "$anterior" ]]; then
        docker image rm "$imagem" >/dev/null 2>&1 || true
      fi
    done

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
