> **DESATIVADO** (workflow em `docker/desativados/deploy-master.yml`, fora de `.github/workflows`). Veja como reativar abaixo.

# Deploy da branch master em uma VPS

Fluxo análogo ao da `develop` ([deploy-vps.md](deploy-vps.md)), em `docker/desativados/deploy-master.yml`. **DESATIVADO:** o arquivo saiu de `.github/workflows`, então o GitHub Actions não o carrega e nenhum deploy da master roda; só a `develop` é o ambiente. **Como reativar:** `git mv docker/desativados/deploy-master.yml .github/workflows/deploy-master.yml`, defina o gatilho em `on:` e ajuste `docker/test_deploy_master.py` (caminho e testes de gatilho). Quando estava ativo: push na `master` não constrói nem implanta; o deploy só roda por `workflow_dispatch` (manual) e o `pull_request` só valida (sem build). A `develop` continua sendo o ambiente. Para o automático, adicione `push: branches: [master]` em `on:` do workflow e ajuste o teste `test_gatilho_so_manual_sem_push`. O deploy da `develop` não foi alterado. A `master` é a única stack da VPS por ora: porta principal, sem porta 81. Ambiente simulado: seed atual (dados fictícios), banco da `develop` reaproveitável.

Este arquivo cobre só o que muda. Preparação da VPS, chave SSH, `known_hosts` e `.env` seguem o `deploy-vps.md`.

## Como o fluxo funciona

- Job `validar` (limite de 10 min): valida o Compose, `bash -n`, o teste `python3 -m unittest docker/test_deploy_master.py`, a lista de migrations do deploy e roda build, lint e testes unitários do backend e testes do frontend. Os testes pesados (integração, e2e, Python) rodam na `develop` e nos PRs, não de novo na `master`.
- Job `construir`: publica as imagens em `ghcr.io/<dono>/<repo>` com o cache de camadas compartilhado com a `develop` (mesmo `ref` de cache). Roda em paralelo com `validar`.
- Job `implantar`: só depois dos dois, só em `workflow_dispatch` na `master`, só com `MASTER_VPS_HOST` definido. Meta total: até 10 min com cache quente.
- `docker/deploy-vps.sh` ganhou o 4º argumento (nome do projeto Compose e do diretório em `$HOME`). Sem ele, vale `ficdev-develop`, então o deploy da `develop` segue igual.
- Seed: o passo roda `seed.js --stdin` com `SEED_EXIGIR_GESTOR_SENHA=1`. Nesse modo, sem senha e sem gestor ativo o seed falha com a mensagem "GESTOR_SENHA é obrigatório neste ambiente" e não cria `ana@ses.mt.gov.br`. Com gestor ativo já existente, é no-op seguro e nunca troca a senha dele. O workflow também recusa seguir sem `MASTER_GESTOR_EMAIL` e `MASTER_GESTOR_SENHA`.

## Segredos e variáveis (Settings, Secrets and variables, Actions)

| Tipo | Nome | Uso |
| --- | --- | --- |
| Variable | `MASTER_VPS_HOST` | Sem ela, só a validação roda. |
| Variable | `MASTER_VPS_USER`, `MASTER_VPS_PORT` | Usuário e porta SSH (padrão 22). |
| Variable | `MASTER_COMPOSE_PROJECT` | Projeto Compose e diretório em `$HOME`. Padrão `ficdev-develop` (reaproveita a stack da develop); normalmente não precisa ser cadastrada. Regex `^[a-z0-9][a-z0-9_-]*$`. |
| Variable | `MASTER_COMPOSE_PROFILES` | Perfis do Compose (ex.: `superset`). |
| Secret | `MASTER_VPS_SSH_KEY`, `MASTER_VPS_KNOWN_HOSTS` | Acesso SSH. |
| Secret | `MASTER_GESTOR_EMAIL`, `MASTER_GESTOR_SENHA` | **Obrigatórios.** Senha com pelo menos 12 caracteres. |
| Variable | `MASTER_GESTOR_NOME` | Nome do gestor (padrão "Gestor"). |
| Secret | `OPENAI_API_KEY` | Compartilhado com a `develop`. |
| Variable | `MASTER_WA_PHONE_NUMBER_ID`, `MASTER_WA_META_APP_ID`, `MASTER_WA_META_CONFIG_ID`, `MASTER_WA_GRAPH_VERSION`, `MASTER_WA_PUBLIC_WEBHOOK_URL`, `MASTER_WA_N8N_WEBHOOK_URL`, `MASTER_BIANO_ROUTE_ADMIN_URL` | Configuração do WhatsApp e da rota do Biano. |
| Secret | `MASTER_WA_META_ACCESS_TOKEN`, `MASTER_WA_META_APP_SECRET`, `MASTER_WA_META_STORAGE_KEY`, `MASTER_WA_META_REGISTRATION_PIN`, `MASTER_WA_PROXY_SHARED_SECRET`, `MASTER_WA_VERIFY_TOKEN`, `MASTER_WA_SESSION_SECRET`, `MASTER_WA_N8N_HEADER_KEY`, `MASTER_BIANO_ROUTE_ADMIN_SECRET` | Segredos do WhatsApp. |

Obrigatórios, no mínimo: `MASTER_VPS_HOST`, `MASTER_VPS_USER`, `MASTER_VPS_SSH_KEY`, `MASTER_VPS_KNOWN_HOSTS`, `MASTER_GESTOR_EMAIL` e `MASTER_GESTOR_SENHA`. As `MASTER_WA_*`, `MASTER_BIANO_*` e `OPENAI_API_KEY` são **opcionais**: o deploy só reescreve `~/ficdev-develop/.env.whatsapp` se TODAS as obrigatórias do WhatsApp (todas as variáveis acima, exceto o PIN) vierem preenchidas. Caso contrário, não toca no arquivo e registra no log do job "mantendo .env.whatsapp existente". O `.env` da VPS também é preservado (o deploy só acrescenta segredos internos ausentes).

Os valores nunca vão a documento, log ou commit. O `.env` da VPS (o mesmo da develop) fica em `~/ficdev-develop/.env` (modo 600) e as senhas de banco, Redis e a chave de criptografia do n8n ficam nele.

## Migração para a master (decisão: reaproveitar tudo)

A master passa a ser a branch de referência da versão. Projeto Compose, diretório, `.env`, volumes e banco continuam os da develop: `MASTER_COMPOSE_PROJECT` tem padrão `ficdev-develop` e não precisa ser cadastrada. Não há migração de dados, só as migrations aditivas e idempotentes que o deploy já aplica. Como os volumes levam o nome do projeto (`ficdev-develop_postgres_data` etc.), nada é orfanado nem recriado.

**Estes passos mexem no GitHub e na VPS e dependem de OK explícito do usuário. Nada foi executado.**

1. Cadastre os segredos `MASTER_*` (tabela acima). O gestor da master usa credenciais **próprias**, diferentes das `DEV_GESTOR_*`.
2. **Desative o workflow da develop** para ele não sobrescrever a master na mesma stack: GitHub, aba Actions, "Validar e implantar develop", menu "...", **Disable workflow**. (Alternativa: esvazie a variável `DEV_VPS_HOST`.) O arquivo `deploy-develop.yml` não é alterado nem removido. Os dois fluxos usam o mesmo grupo de `concurrency`, então nunca rodam juntos.
3. Rode `workflow_dispatch` na master (push não dispara). O deploy sobe o projeto existente, aplica migrations e roda o seed em modo estrito.
4. Depois do deploy, confira `docker compose -p ficdev-develop ps` e o login do gestor da master.
5. Desative a conta de demonstração da develop (veja abaixo).

### Gestor da master no banco que já tem gestor

Com `SEED_EXIGIR_GESTOR_SENHA=1` e `MASTER_GESTOR_EMAIL` e `MASTER_GESTOR_SENHA` definidos, o seed cria o gestor com esse e-mail se ele ainda não existir, mesmo havendo outros gestores. Nunca altera nem sobrescreve a senha de uma conta existente (rodar de novo com outra senha não muda nada) e nunca cria `ana@ses.mt.gov.br`. Para trocar a senha do gestor da master depois, use o fluxo de recuperação de senha da aplicação. Testado em `backend/test/seed.integration.ts`.

### Desativar a conta de demonstração da develop (depois do OK)

Sem expor valores, com o superusuário do Postgres da stack:

```sh
cd "$HOME/ficdev-develop/current"
docker compose -p ficdev-develop --env-file "$HOME/ficdev-develop/.env" -f compose.yaml -f compose.deploy.yaml \
  exec -T postgres psql -X -U postgres -d ficdev_app -v ON_ERROR_STOP=1 \
  -c "UPDATE operacao.\"User\" SET ativo = false WHERE email = 'ana@ses.mt.gov.br'"
```

Antes, entre com o gestor da master e confirme que o acesso funciona. Para reativar: o mesmo comando com `ativo = true`.

### Rollback

- Reative o workflow da develop (Actions, "Enable workflow") e rode-o por `workflow_dispatch`, ou reaplique a versão anterior na VPS: `cd ~/ficdev-develop/current` e `docker compose -p ficdev-develop ... up -d --no-build`. O próprio deploy já reaplica a versão anterior se os checks de inicialização falharem.
- Como o banco e os volumes são os mesmos e as migrations são aditivas, não há dado a reverter.
- Se criou o gestor da master e quer removê-lo, desative-o (`ativo = false`) em vez de apagar.

## Pendências fora deste fluxo (RF-GP-38)

Acervo carregado por `/acervo` e indexado, workflows n8n importados, credenciais do n8n, WhatsApp e dashboards do Superset não fazem parte do seed e precisam ser tratados separadamente.

## Porta pública

Os serviços do Compose publicam em `127.0.0.1` (`FRONTEND_PORT`, padrão 3000). A exposição na porta principal (80/443) depende do proxy reverso da VPS, fora deste repositório. Confirme que o proxy da `develop` na 81 não é necessário.
