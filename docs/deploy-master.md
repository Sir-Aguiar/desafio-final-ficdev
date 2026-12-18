# Deploy da branch master em uma VPS

Fluxo análogo ao da `develop` ([deploy-vps.md](deploy-vps.md)), em `.github/workflows/deploy-master.yml`. Dispara em push na `master` (e `workflow_dispatch`). O deploy da `develop` não foi alterado. A `master` é a única stack da VPS por ora: porta principal, sem porta 81. Ambiente simulado: seed atual (dados fictícios), banco da `develop` reaproveitável.

Este arquivo cobre só o que muda. Preparação da VPS, chave SSH, `known_hosts` e `.env` seguem o `deploy-vps.md`.

## Como o fluxo funciona

- Job `validar` (limite de 10 min): valida o Compose, `bash -n`, o teste `python3 -m unittest docker/test_deploy_master.py`, a lista de migrations do deploy e roda build, lint e testes unitários do backend e testes do frontend. Os testes pesados (integração, e2e, Python) rodam na `develop` e nos PRs, não de novo na `master`.
- Job `construir`: publica as imagens em `ghcr.io/<dono>/<repo>` com o cache de camadas compartilhado com a `develop` (mesmo `ref` de cache). Roda em paralelo com `validar`.
- Job `implantar`: só depois dos dois, só em push na `master`, só com `MASTER_VPS_HOST` definido. Meta total: até 10 min com cache quente.
- `docker/deploy-vps.sh` ganhou o 4º argumento (nome do projeto Compose e do diretório em `$HOME`). Sem ele, vale `ficdev-develop`, então o deploy da `develop` segue igual.
- Seed: o passo roda `seed.js --stdin` com `SEED_EXIGIR_GESTOR_SENHA=1`. Nesse modo, sem senha e sem gestor ativo o seed falha com a mensagem "GESTOR_SENHA é obrigatório neste ambiente" e não cria `ana@ses.mt.gov.br`. Com gestor ativo já existente, é no-op seguro e nunca troca a senha dele. O workflow também recusa seguir sem `MASTER_GESTOR_EMAIL` e `MASTER_GESTOR_SENHA`.

## Segredos e variáveis (Settings, Secrets and variables, Actions)

| Tipo | Nome | Uso |
| --- | --- | --- |
| Variable | `MASTER_VPS_HOST` | Sem ela, só a validação roda. |
| Variable | `MASTER_VPS_USER`, `MASTER_VPS_PORT` | Usuário e porta SSH (padrão 22). |
| Variable | `MASTER_COMPOSE_PROJECT` | Projeto Compose e diretório em `$HOME`. Padrão `ficdev-master`. Regex `^[a-z0-9][a-z0-9_-]*$`. |
| Variable | `MASTER_COMPOSE_PROFILES` | Perfis do Compose (ex.: `superset`). |
| Secret | `MASTER_VPS_SSH_KEY`, `MASTER_VPS_KNOWN_HOSTS` | Acesso SSH. |
| Secret | `MASTER_GESTOR_EMAIL`, `MASTER_GESTOR_SENHA` | **Obrigatórios.** Senha com pelo menos 12 caracteres. |
| Variable | `MASTER_GESTOR_NOME` | Nome do gestor (padrão "Gestor"). |
| Secret | `OPENAI_API_KEY` | Compartilhado com a `develop`. |
| Variable | `MASTER_WA_PHONE_NUMBER_ID`, `MASTER_WA_META_APP_ID`, `MASTER_WA_META_CONFIG_ID`, `MASTER_WA_GRAPH_VERSION`, `MASTER_WA_PUBLIC_WEBHOOK_URL`, `MASTER_WA_N8N_WEBHOOK_URL`, `MASTER_BIANO_ROUTE_ADMIN_URL` | Configuração do WhatsApp e da rota do Biano. |
| Secret | `MASTER_WA_META_ACCESS_TOKEN`, `MASTER_WA_META_APP_SECRET`, `MASTER_WA_META_STORAGE_KEY`, `MASTER_WA_META_REGISTRATION_PIN`, `MASTER_WA_PROXY_SHARED_SECRET`, `MASTER_WA_VERIFY_TOKEN`, `MASTER_WA_SESSION_SECRET`, `MASTER_WA_N8N_HEADER_KEY`, `MASTER_BIANO_ROUTE_ADMIN_SECRET` | Segredos do WhatsApp. |

Os valores nunca vão a documento, log ou commit. O `.env` da VPS fica em `~/<projeto>/.env` (modo 600) e as senhas de banco, Redis e a chave de criptografia do n8n ficam nele.

## Migração do projeto `ficdev-develop` para a master

**Este passo mexe na VPS e depende de OK explícito do usuário. Nada foi executado.** Não rode antes da autorização.

Fato central: volumes nomeados do Compose levam o nome do projeto (`<projeto>_postgres_data`, `<projeto>_n8n_data` etc.). Projeto com nome diferente cria volumes novos e vazios, e os antigos ficam órfãos (com dados, ocupando disco, sem uso).

### Opção A (recomendada, sem mover volumes): manter o nome `ficdev-develop`

1. Defina `MASTER_COMPOSE_PROJECT=ficdev-develop`. O deploy usa o mesmo diretório `~/ficdev-develop`, o mesmo `.env` e os mesmos volumes. O grupo de `concurrency` fica igual ao da `develop`, então os dois fluxos não rodam juntos.
2. Para que a `develop` não sobrescreva a master, desative o workflow da `develop` na interface do GitHub (Actions, Disable workflow) ou deixe `DEV_VPS_HOST` vazio. O arquivo `deploy-develop.yml` não é removido.
3. Confira que `GESTOR_*` e demais segredos `MASTER_*` estão cadastrados.
4. Faça push na `master`. O deploy sobe o projeto existente com `up --remove-orphans`, aplica migrations idempotentes e roda o seed (no-op com gestor existente).
5. Se o banco da `develop` já tem `ana@ses.mt.gov.br` ativa (conta de demonstração), ela continua existindo. Desative-a ou troque a senha depois, pois a URL é pública. O seed não altera contas existentes.

Risco: o nome do projeto continua dizendo "develop". Efeito é só estético.

### Opção B: projeto novo `ficdev-master` copiando os volumes

1. Backup antes de tudo: `pg_dump` dos bancos `ficdev_app` e `ficdev_n8n` e cópia do volume do n8n (a chave de criptografia do n8n precisa ser preservada: sem ela as credenciais salvas ficam ilegíveis).
2. Pare a stack antiga: `docker compose -p ficdev-develop ... stop` (sem `down -v`; nunca use `-v`).
3. Crie `~/ficdev-master`, copie `.env` e `.env.whatsapp` do diretório antigo.
4. Crie os volumes `ficdev-master_<nome>` e copie o conteúdo dos antigos (`postgres_data`, `n8n_data`, `acervo_data`, `anexos_data`, `redis_*_data`, `superset_home`) com um contêiner temporário que já exista na VPS. Copie com o Postgres parado.
5. Push na `master` e valide `docker compose -p ficdev-master ps`.
6. Mantenha os volumes antigos por alguns dias. Só remova depois de validar e com novo OK.

Riscos: orfanar volumes (se `MASTER_COMPOSE_PROJECT` for diferente e os volumes não forem copiados, o app sobe com banco vazio e os dados antigos ficam órfãos); porta em conflito se as duas stacks rodarem juntas (por isso a antiga deve estar parada); perda da chave do n8n; disco duplicado.

### Rollback

- Opção A: reaplicar o deploy da versão anterior (o script já reaplica a versão anterior se o `up` falhar; manualmente, `cd ~/ficdev-develop/current` e `docker compose ... up -d --no-build`). Reative o workflow da `develop`.
- Opção B: `stop` no projeto `ficdev-master`, `start` no `ficdev-develop` (volumes antigos intactos). Se o schema da master foi migrado no volume copiado, o antigo não foi tocado.
- Migrations do deploy são aditivas e idempotentes; não há migration destrutiva a reverter.

## Pendências fora deste fluxo (RF-GP-38)

Acervo carregado por `/acervo` e indexado, workflows n8n importados, credenciais do n8n, WhatsApp e dashboards do Superset não fazem parte do seed e precisam ser tratados separadamente.

## Porta pública

Os serviços do Compose publicam em `127.0.0.1` (`FRONTEND_PORT`, padrão 3000). A exposição na porta principal (80/443) depende do proxy reverso da VPS, fora deste repositório. Sem a porta 81, confirme que o proxy da `develop` na 81 não é necessário.
