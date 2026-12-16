# KEV-04 — Recuperação de senha

O fluxo atende às contas locais de gestores. Cada link vale por 30 minutos a partir do pedido, inclusive o tempo na fila. Outro pedido invalida o link anterior imediatamente. A redefinição exige uma senha de pelo menos 8 caracteres, consome o token e encerra todas as sessões do gestor.

## Configuração e publicação

Execute `npm ci` no backend. Na VPS, o script de deploy aplica as migrations incrementais de `ConteudoProcesso` e do KEV-04 antes de iniciar a nova aplicação e o seed. Em uma instalação fora desse deploy, aplique `npx prisma migrate deploy` com a conexão administrativa da base correta (`DATABASE_URL` incluindo `?schema=public`). A migration do KEV-04 adiciona uma tabela e uma coluna com valor padrão, preservando as senhas existentes.

Defina no `.env` da stack:

```dotenv
SMTP_URL=smtps://usuario:senha-com-escape-de-url@smtp.exemplo.org:465
MAIL_FROM=no-reply@exemplo.org
APP_PUBLIC_URL=https://sistema.exemplo.org
SMTP_REQUIRE_TLS=true
```

As três primeiras variáveis devem ser preenchidas juntas. Sem elas, o login funciona, mas a recuperação retorna 503 e o consumidor não inicia. Em porta 587, use `smtp://` com `SMTP_REQUIRE_TLS=true` para exigir STARTTLS. Use escape de URL nas credenciais. O endereço público deve conter apenas a origem HTTPS; HTTP é aceito em localhost.

Rotas públicas, com `Cache-Control: no-store`:

- `POST /auth/recuperar-senha`, corpo `{ email }`: retorna 202 com mensagem genérica, inclusive para contas desconhecidas ou inativas.
- `POST /auth/redefinir-senha`, corpo `{ token, senha, confirmacaoSenha }`: retorna 204 sem login automático; link inválido, expirado, substituído ou usado retorna 400.

Os limites são 3 solicitações por e-mail e 5 tentativas por token em 15 minutos, com chaves SHA-256 no Redis. Senhas usam bcrypt de custo 10, têm limite de 72 bytes UTF-8 e seguem o `trim()` do login existente. JWTs antigos sem versão equivalem à versão zero; a redefinição incrementa a versão na mesma transação que altera a senha e consome o token.

## Fila e diagnóstico

A fila `auth:recuperacao-senha`, grupo `email`, contém somente o identificador do pedido. O consumidor gera o token em memória, persiste apenas seu SHA-256 no PostgreSQL e envia um link `/redefinir-senha#token=...`. O token não fica no Redis nem nas URLs HTTP recebidas pelos servidores. Não habilite logs de corpos nessas rotas.

O consumidor tem timeout SMTP total de 10 segundos e até 3 tentativas; mensagens pendentes por 60 segundos podem ser retomadas. Cada tentativa gera outro token sem estender a expiração. Pedidos usados, substituídos, expirados ou de contas inativas são descartados. Uma falha entre envio e confirmação pode gerar outro e-mail; somente o token vigente funciona.

Falha de publicação retorna 503, embora o pedido já possa ter invalidado o link anterior; solicite novamente. Após três falhas de entrega, a mensagem sai da fila e o gestor precisa solicitar outro pedido.

```sh
docker compose exec redis-1 sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli XLEN auth:recuperacao-senha'
docker compose exec redis-1 sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli XPENDING auth:recuperacao-senha email'
docker compose logs --tail 100 backend-node
```

Acompanhe fila crescente e pendências antigas. Os logs registram identificador e tentativa, sem senha, token, destinatário ou erro bruto do SMTP.

## Caixa local

```dotenv
SMTP_URL=smtp://mailpit:1025
MAIL_FROM=no-reply@localhost.test
APP_PUBLIC_URL=http://localhost:3000
SMTP_REQUIRE_TLS=false
```

Execute `docker compose --profile email-local up -d --build --wait`. Abra o login em `http://localhost:3000` e a caixa de mensagens em `http://localhost:8025`. O Mailpit captura os e-mails, sem entrega externa. Fora do Docker, use `smtp://localhost:1025`.

## Testes descartáveis

Na raiz:

```sh
docker compose -p kev04-tests -f backend/test/compose.recuperacao.yaml up -d --build --wait
```

No PowerShell, dentro de `backend`:

```powershell
$env:TEST_POSTGRES_ADMIN_URL='postgresql://postgres:kev04-local-only@127.0.0.1:15434/postgres'
$env:TEST_POSTGRES_NODE_URL='postgresql://ficdev_node:kev04-node-only@127.0.0.1:15434/ficdev_app'
$env:TEST_POSTGRES_PYTHON_URL='postgresql://ficdev_python:kev04-python-only@127.0.0.1:15434/ficdev_app'
$env:TEST_REDIS_URL='redis://127.0.0.1:16384/14'
$env:TEST_SMTP_URL='smtp://127.0.0.1:11025'
$env:TEST_MAILPIT_URL='http://127.0.0.1:18025'
npm test
npm run test:e2e
npm run test:integracao
```

As credenciais são exclusivas do Compose de teste. A suíte cria e remove bancos próprios. Use Redis e Mailpit exclusivos: o banco Redis indicado e a caixa são limpos entre os testes. Os cenários incluem SMTP real, redefinição concorrente, revogação de sessão, expiração, substituição, conta inativa, rollback e retomada da fila.

A pipeline de `develop` executa essa suíte com infraestrutura descartável antes de construir e publicar a aplicação.

Depois, na raiz:

```sh
docker compose -p kev04-tests -f backend/test/compose.recuperacao.yaml down -v
```
