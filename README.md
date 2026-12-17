# Desafio Final FicDev

As APIs de triagem, manifestações, revisão gerencial e auditoria estão descritas no [guia KEV-07/08/09/11](docs/kev-07-08-09-11.md), incluindo a migration necessária e os contratos para o n8n.

## Desenvolvimento local com Docker Compose

Use Docker Engine com o plugin Docker Compose v2. A stack local tem sete serviços.

Para publicar a branch `develop` em uma VPS por SSH, siga o [guia de deploy](docs/deploy-vps.md).

Para configurar SMTP, testar a caixa local e publicar a recuperação de senha, siga o [guia do KEV-04](docs/kev-04.md).

| Serviço          | Endereço interno             | Função                                                                                                |
| ---------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------- |
| `postgres`       | `postgres:5432`              | Hospeda `ficdev_app` para os dois backends e `ficdev_n8n` para o n8n.                                 |
| `redis-1`        | `redis-1:6379`               | Redis Streams de ingestão e do worker de teste Python, na rede `python-redis`.                        |
| `redis-2`        | `redis-2:6379`               | Armazena a memória do agente do n8n quando o workflow usa Redis Chat Memory.                          |
| `backend-node`   | `http://backend-node:3000`   | NestJS 12.0.1 com `GET /` e conexão autenticada ao Redis 1 na inicialização.                          |
| `backend-python` | `http://backend-python:8000` | FastAPI com `GET /health`, conexão a `ficdev_app` e ao Redis 1, e worker de teste.                    |
| `frontend`       | `http://frontend:3000`       | Next.js 16.5.1 com App Router, página inicial pré-renderizada e servidor Next.js para o proxy de API. |
| `n8n`            | `http://n8n:5678`            | Editor e execução de workflows em modo regular, com fuso `America/Cuiaba`.                            |

Os dois projetos JavaScript usam `npm ci` com seus respectivos `package-lock.json`, compilam com `npm run build` e executam em Node 24. O build do frontend usa acesso à rede para baixar as fontes Geist via `next/font/google`.

### Configuração e execução

1. Na raiz do repositório, crie o arquivo de configuração local. Se já existir um `.env`, mantenha seus valores e acrescente os campos que faltarem.

   ```sh
   cp -n .env.example .env
   chmod 600 .env
   ```

2. Execute `openssl rand -hex 32` uma vez para cada campo vazio e preencha o `.env` com valores distintos.

   | Variável                     | Uso                                                                               |
   | ---------------------------- | --------------------------------------------------------------------------------- |
   | `POSTGRES_PASSWORD`          | Administração da instância PostgreSQL.                                            |
   | `APP_NODE_DB_PASSWORD`       | Senha do usuário reservado `ficdev_node`.                                         |
   | `APP_PYTHON_DB_PASSWORD`     | Senha de `ficdev_python`, usada pelo backend Python em `ficdev_app`.              |
   | `N8N_DB_PASSWORD`            | Senha de `ficdev_n8n`, usada pelo n8n.                                            |
   | `REDIS_1_PASSWORD`           | Senha do Redis 1, repassada ao NestJS como `REDIS_PASSWORD`.                      |
   | `JWT_SECRET`                | Segredo exclusivo do backend Node com pelo menos 32 caracteres.                |
   | `JWT_EXPIRES_IN`            | Duração do token do gestor, como `8h`.                                          |
   | `REDIS_2_PASSWORD`           | Senha do Redis 2, usada na credencial Redis do n8n.                               |
   | `N8N_ENCRYPTION_KEY`         | Chave estável para as credenciais do n8n. Guarde uma cópia segura com os backups. |
   | `FRONTEND_PORT` e `N8N_PORT` | Portas locais do host. Os padrões são 3000 e 5678.                                |

3. Valide e suba a stack.

   ```sh
   docker compose config --quiet
   docker compose up -d --build --wait
   docker compose ps
   ```

4. Abra o frontend em <http://localhost:3000> e crie a conta proprietária do n8n em <http://localhost:5678>. Ajuste as URLs se tiver alterado as portas no `.env`.

Apenas frontend e n8n publicam portas no host, vinculadas a `127.0.0.1`. O Compose usa HTTP local e configura o n8n para aceitar cookies nesse ambiente. Os webhooks gerados usam `localhost`. Receber webhooks externos requer domínio, proxy reverso com HTTPS e configuração das URLs públicas, dos cabeçalhos encaminhados e dos cookies seguros do n8n. [Proxy e webhooks do n8n](https://docs.n8n.io/deploy/host-n8n/configure-n8n/basic-configuration/configuration-examples/configure-webhook-urls-with-reverse-proxy).

### APIs e workflows

- No navegador, use `/api/node`, `/api/node/<rota>` ou `/api/python/health`. O Next.js encaminha as chamadas pela rede Docker, com destinos definidos pelos argumentos de build `NODE_API_URL` e `PYTHON_API_URL`. A página inicial pré-renderizada serve de ponto de entrada.
- No servidor do frontend e em nós **HTTP Request** do n8n, use `http://backend-node:3000/` para testar o único endpoint atual. Configure método, rota e credenciais no workflow conforme a API passar a oferecê-los.
- Para o agente, cadastre uma credencial Redis no editor do n8n com host `redis-2`, porta `6379`, banco `0`, senha de `REDIS_2_PASSWORD` e SSL desligado na rede interna local. Selecione-a no nó **Redis Chat Memory** do agente. Defina a chave por sessão e o TTL conforme o workflow. [Credencial Redis](https://docs.n8n.io/integrations/builtin/credentials/redis), [Redis Chat Memory](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.memoryredischat/).
- No n8n, use `http://backend-python:8000/health` para consultar a saúde do serviço Python pela rede interna. O endpoint retorna 200 quando PostgreSQL, Redis e o processo de consumo estão disponíveis.

Cada Redis tem volume próprio, AOF com sincronização a cada segundo e política `noeviction`. O contrato do NestJS define `ingestao:documentos` e `ingestao:falhas`. O Python consome o stream separado `ingestao:teste` no grupo `workers` para validar o transporte sem consumir a fila de documentos. O Redis 2 preserva a memória do agente entre reinicializações quando o workflow usa Redis Chat Memory.

Para conferir o proxy e a comunicação do n8n com a API atual, use as portas do ambiente:

```sh
curl -fsS http://localhost:3000/api/node
curl -fsS http://localhost:3000/api/python/health
docker compose exec -T n8n node -e 'fetch("http://backend-node:3000/").then(async r => { if (!r.ok) throw Error(r.status); console.log(await r.text()) })'
```

### Testar o worker Python

Envie um evento sintético e confira o ID correspondente no log.

```sh
docker compose exec -T redis-1 sh -ec '
  export REDISCLI_AUTH="$REDIS_PASSWORD"
  exec redis-cli XADD ingestao:teste "*" dados "$1"
' sh '{"documentoId":"teste-1"}'
docker compose logs --tail=20 backend-python
```

O script `python -m ingestao` extrai PDF, DOCX, CSV, XLSX, TXT ou Markdown, gera o embedding do modelo informado e grava os trechos em `operacao."TrechoDocumento"`, junto dos metadados recebidos com o arquivo. A fila `ingestao:documentos` continua sem consumidor.

O [guia de homologação do chatbot](n8n/README.md) contém os cinco workflows importáveis e o schema de teste.

### Bancos e migrations

O n8n conecta a `ficdev_n8n` como dono dessa base e aplica as próprias migrations na inicialização. O Python usa a conta `ficdev_python` para consultar a disponibilidade de `ficdev_app`. Os logins `ficdev_node` e `ficdev_python` têm acesso de conexão à base compartilhada, com senhas distintas e sem privilégios administrativos.

O NestJS lê `PORT`, `REDIS_URL` e `DATABASE_URL`. O Compose espera os healthchecks do Redis 1 e do PostgreSQL e fornece as credenciais de execução por `REDIS_PASSWORD` e `PGPASSWORD`. Para iniciar fora da stack, use `backend/.env.example` e endereços acessíveis ao host.

Com o NestJS no host, os uploads do acervo ficam em `backend/storage/acervo`. Para o worker de ingestão do Python ler esses arquivos, suba-o com o override local: `docker compose -f compose.yaml -f compose.dev.yaml up -d --build backend-python`. Sem ele, os documentos ficam como "Ainda não indexado".

O Prisma 7 conecta o NestJS a `ficdev_app` como `ficdev_node`. A primeira migration ativa o pgvector e cria as 11 tabelas de `operacao`. A imagem em `docker/postgres` usa PostgreSQL 17.12 Bookworm com a extensão pgvector 0.8.2. O deploy usa uma conexão administrativa para instalar a extensão e assume `ficdev_app_owner` para o DDL. A migration aplica os grants de execução. Consulte o [DER, a matriz de estados e os testes de integração](backend/docs/arquitetura/operacao.md).

Para verificar o deploy pelo host, crie um projeto Compose descartável com nome próprio. Use um arquivo de override temporário com uma porta livre vinculada ao loopback e uma rede adicional para essa conexão. Por exemplo, com a porta 55432:

```yaml
services:
  postgres:
    networks: [database, migration_host]
    ports: ["127.0.0.1:55432:5432"]
networks:
  migration_host:
```

Com as variáveis da stack definidas localmente, suba apenas o serviço `postgres` do projeto descartável e aguarde o healthcheck. Use o mesmo nome de projeto e os mesmos arquivos Compose para encerrar o ambiente após a verificação.

```sh
docker compose -p kev02-validacao -f compose.yaml -f compose.migration.local.yaml up -d --build --wait postgres
```

Na pasta `backend`, instale as dependências e defina `DATABASE_URL` com a conexão administrativa para `ficdev_app` no host, incluindo `?schema=public` para o histórico da migration. Preencha a senha local do PostgreSQL com escape de URL. As credenciais de execução continuam nas variáveis `APP_NODE_DB_PASSWORD` e `APP_PYTHON_DB_PASSWORD`. Mantenha os valores no ambiente local. Execute duas vezes:

```sh
npx prisma migrate deploy
```

O primeiro deploy cria o schema e ativa a extensão. O segundo informa que não há migrations pendentes. Para conferir a versão instalada e o funcionamento do tipo vetorial em `ficdev_app`, execute:

```sql
SELECT extversion, public.vector_dims('[1,2,3]'::public.vector) AS dimensoes
FROM pg_extension WHERE extname = 'vector';
```

### Seed local de demonstração

Na pasta `backend`, com a conexão administrativa do PostgreSQL **local e descartável** ainda em `DATABASE_URL`, gere o cliente Prisma e execute o seed explicitamente:

```sh
npm run prisma:generate
npx prisma db seed
npx prisma db seed
```

O seed grava a massa em uma transação como `ficdev_app_owner`. IDs e datas fixos reproduzem os mesmos registros em uma base limpa. Os upserts preservam os registros existentes. A massa inclui dois operadores fictícios inativos, um gestor de demonstração e protocolos internos sem validade na SES.

### Login do gestor em desenvolvimento

Preencha `JWT_SECRET` com um valor aleatório exclusivo de pelo menos 32 caracteres e configure `JWT_EXPIRES_IN` com uma duração como `8h` no arquivo de ambiente local. No Compose, use o `.env` da raiz. Ao executar o Nest diretamente, configure o ambiente em `backend/.env` e inicie o Next com `NODE_API_URL=http://localhost:3000` em uma porta diferente da API.

Na base local de demonstração populada pelo seed, acesse `/login` com o e-mail `ana@ses.mt.gov.br` e a senha local `senha-local`. Use essa conta fictícia exclusivamente na base local descartável.

A demonstração cobre as oito semanas iniciadas em 19/10/2026, no fuso `America/Cuiaba`. Use esse período nas consultas de abertura do painel. Os indicadores são calculados a partir dos registros operacionais. Consulte os [cenários e as verificações do KEV-02](backend/docs/arquitetura/operacao.md#seed-de-demonstração-do-kev-02).

Para usar os indicadores no Superset, siga o [guia de conexão e datasets do KEV-12](docs/superset-kev-12.md).

### Painéis de indicadores no sistema

Os painéis **Visão geral**, **Solicitações**, **Manifestações** e **Orientações** ficam versionados em `docker/superset/paineis/` e aparecem em iframe nas páginas do sistema (Painel, Solicitações, Manifestações e Informativos). A conexão analítica vai sem senha no repositório.

1. No `.env`, além das variáveis do Superset, preencha `SUPERSET_GUEST_TOKEN_SECRET` e `SUPERSET_SERVICE_PASSWORD`, cada uma com `openssl rand -hex 32`, e mantenha `COMPOSE_PROFILES=superset`.
2. Aplique as migrations e provisione o leitor analítico (`superset-db-init analitico`), como no guia do KEV-12.
3. Suba a stack com `docker compose up -d --build --wait`. O serviço `superset-init` importa os painéis, grava a senha da conexão analítica e roda `docker/superset/provisionar_painel.py`, que cria o papel de convidado **Painel incorporado** (só leitura), o usuário de serviço `painel_servico` (só emite token de convidado) e a incorporação dos 4 painéis.

O servidor do Next pede ao Superset, pela rede interna, um token de convidado válido para um único painel por 5 minutos (`/api/painel/token`). O navegador só recebe esse token. O Superset aceita ser mostrado em iframe apenas pelas origens de `SUPERSET_EMBED_ORIGINS` (padrão `http://localhost:3000`). Na VPS, defina essa variável e `SUPERSET_PUBLIC_URL` com os endereços públicos. Para alterar um painel, edite no Superset, exporte e substitua os arquivos de `docker/superset/paineis/`, removendo a senha da conexão.

### Volumes de PostgreSQL existentes

A imagem do PostgreSQL roda `docker/postgres/10-databases.sh` automaticamente apenas quando inicializa um volume vazio. Para um volume existente, faça backup antes, confira a versão principal do cluster e revise possíveis conflitos com os nomes `ficdev_*`. O script cria apenas os bancos e papéis ausentes, mas reaplica senhas e permissões de conexão dos papéis gerenciados. Ele preserva a propriedade de bancos preexistentes. Se o n8n já existir com outro dono, revise a propriedade do schema e dos objetos com o administrador antes de conectar o serviço.

Para reutilizar um volume deste Compose, use o mesmo nome de projeto. Se o volume existente tiver outro nome, aponte `postgres_data` para ele em um arquivo Compose de override antes de iniciar. Em um volume compatível que já usa `postgres` como administrador, aplique o script manualmente pelo socket local. Em um cluster com outro administrador ou autenticação local por senha, use as credenciais administrativas existentes e ajuste o comando ao cluster. [Inicialização da imagem PostgreSQL](https://hub.docker.com/_/postgres).

```sh
docker compose up -d postgres
docker compose exec -u postgres postgres bash /docker-entrypoint-initdb.d/10-databases.sh
docker compose up -d --wait
```

### Operação, backup e restauração

```sh
docker compose logs -f
docker compose logs -f backend-node n8n
docker compose stop
docker compose down
```

Os volumes nomeados guardam os dados do PostgreSQL, de cada Redis e de `/home/node/.n8n`. `docker compose down` preserva esses volumes. Para copiar dados, pare os serviços que escrevem neles. Os comandos abaixo mantêm o PostgreSQL ativo para o `pg_dump`.

```sh
umask 077
mkdir -p backups
docker compose stop backend-node backend-python redis-1 redis-2 n8n
for db in ficdev_app ficdev_n8n; do
  docker compose exec -T -u postgres postgres pg_dump -U postgres -Fc "$db" > "backups/$db.dump"
done
docker compose run --rm --no-deps -T --entrypoint tar redis-1 -czf - -C /data . > backups/redis-1.tar.gz
docker compose run --rm --no-deps -T --entrypoint tar redis-2 -czf - -C /data . > backups/redis-2.tar.gz
docker compose run --rm --no-deps -T --entrypoint tar n8n -czf - -C /home/node/.n8n . > backups/n8n.tar.gz
docker compose up -d --wait
```

Para restaurar, copie o `.env` correspondente ao backup, incluindo a chave original do n8n. Use um nome de projeto novo com volumes vazios e aguarde a inicialização do PostgreSQL. Depois de restaurar os dados, escolha portas livres no `.env` antes de subir os serviços se a stack original ainda estiver em execução. Os dumps dependem dos papéis PostgreSQL criados pelo script de inicialização. Se a aplicação ganhar novos papéis, inclua-os no procedimento de backup e restauração.

```sh
docker compose -p ficdev-restore up -d --wait postgres
for db in ficdev_app ficdev_n8n; do
  docker compose -p ficdev-restore exec -T -u postgres postgres \
    pg_restore -U postgres --exit-on-error -d "$db" < "backups/$db.dump"
done
docker compose -p ficdev-restore run --rm --no-deps -T --entrypoint tar redis-1 -xzf - -C /data < backups/redis-1.tar.gz
docker compose -p ficdev-restore run --rm --no-deps -T --entrypoint tar redis-2 -xzf - -C /data < backups/redis-2.tar.gz
docker compose -p ficdev-restore run --rm --no-deps -T --entrypoint tar n8n -xzf - -C /home/node/.n8n < backups/n8n.tar.gz
docker compose -p ficdev-restore up -d --wait
```
