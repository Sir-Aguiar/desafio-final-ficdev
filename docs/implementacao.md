# Implementação: Solicitação e Manifestação pelo WhatsApp

H-01 a H-08 implementadas. Nada foi commitado nem implantado.

## Por história

| História | O que foi feito |
|---|---|
| H-01 | Login com a tabela `User` (scrypt), sessão no Redis (8 h), cookie HttpOnly. Rotas `/painel/itens` exigem sessão. Botão Sair. Script de criação de conta. |
| H-02 | Menu, ciência, cancelamento, urgência e aviso de "só texto" em `chatbot/conversa.ts`. |
| H-03 | Coleta, resumo, confirmação e protocolo. Cria `Processo` e `ConteudoProcesso`. |
| H-04 | `/manifestacoes` e detalhe com dados reais. A simulação foi removida. |
| H-05 | Salvar texto, aprovar, pedir correção, reprovar, histórico de decisões e aviso de item alterado. |
| H-06 | Consulta por protocolo, restrita ao número que abriu. |
| H-07 | Fluxo SES01 com minuta, listado à parte das manifestações. |
| H-08 | Coleta parada há mais de 24 h é descartada. O Redis apaga a chave em 48 h. |

## Arquivos

- Backend novo: `src/modules/item/`, `src/modules/chatbot/conversa*.ts`, `src/scripts/criar-servidor.ts`, `test/painel.e2e-spec.ts`, migration `20261215230000_conteudo_processo`.
- Backend alterado: `whatsapp.controller.ts`, `chatbot.module.ts`, `app.module.ts`, `schema.prisma`, cliente Prisma gerado, `test/operacao.integration.ts`.
- Frontend: `app/(acesso_gestor)/login/` e `app/(acesso_gestor)/manifestacoes/`. Removidos os modais e schemas simulados, a recuperação de senha e o MT Login.

## Decisões técnicas

- A coleta roda só no NestJS. Relato e descrição não passam pelo n8n. Só a dúvida vai ao workflow, como antes. Os WF-01 a WF-05 também estão configurados para não salvar execuções.
- O ciclo usa o `ProcessoRepository` existente. Aprovar publica a versão (`RESPONDIDO`). Editar um item aprovado reabre o processo.
- `ConteudoProcesso.versao` controla a concorrência entre servidores. A tabela fica fora das views analíticas.
- Nenhuma variável de ambiente nova e nenhuma dependência nova.

## Preparar o ambiente

A falta destes passos não derruba o deploy (o healthcheck não usa as tabelas novas) e a dúvida continua funcionando. O registro e o painel só funcionam depois deles. Sem a migration, o WhatsApp não oferece menu, registro nem consulta: tudo segue como dúvida (ver a correção A-2 abaixo).

1. **Migration.** O deploy não aplica migrations. Em desenvolvimento, na pasta `backend` com conexão administrativa: `npx prisma migrate deploy`. Na VPS, onde o PostgreSQL não publica porta e a imagem não tem o CLI do Prisma:

   ```sh
   cd "$HOME/ficdev-develop/current"
   docker compose -p ficdev-develop --env-file "$HOME/ficdev-develop/.env" -f compose.yaml -f compose.deploy.yaml \
     exec -T postgres psql -U postgres -d ficdev_app -v ON_ERROR_STOP=1 \
     < backend/prisma/migrations/20261215230000_conteudo_processo/migration.sql
   ```

   Aplicado assim, o histórico do Prisma não registra a migration. Antes de um `migrate deploy` futuro nessa base, rode `npx prisma migrate resolve --applied 20261215230000_conteudo_processo`.

2. **Catálogo.** São necessários os vínculos SES01/Solicitações e SES09/Manifestações com a ação "Abrir" (o seed de demonstração os cria). A minuta lista os requisitos documentais ativos do SES01. O seed não cria requisitos: cadastre-os em `/servicos`.

3. **Primeira conta** (repetir o comando para o mesmo e-mail gera uma senha nova):

   ```sh
   docker compose -p ficdev-develop --env-file "$HOME/ficdev-develop/.env" -f compose.yaml -f compose.deploy.yaml \
     exec backend-node node dist/scripts/criar-servidor.js servidor@exemplo.gov.br "Nome do Servidor"
   ```

   No ambiente local, use `docker compose exec backend-node ...`. A senha aparece uma única vez.

4. Fora do Docker, o frontend precisa de `NODE_API_URL` (endereço do backend) para o proxy `/api/node`.

## Testar manualmente

1. De um número de teste: `menu`, `3`, `1`, tipo, município, relato, `1`. Guarde o protocolo.
2. Repita com `menu`, `2` para a solicitação.
3. Entre em `/login`, abra o item em `/manifestacoes`, escreva a resposta e aprove.
4. No WhatsApp: `menu`, `4`, protocolo.

## Verificação

| Comando | Resultado |
|---|---|
| Backend `tsc --noEmit`, `npm run lint`, `npm run build` | sem erros |
| Backend `npm test` | 79 testes passaram |
| Backend `npm run test:e2e` | 5 testes passaram |
| Backend `npm run test:integracao` | 22 testes passaram |
| Frontend `tsc --noEmit`, `npm run build` | sem erros |
| Frontend `npm run lint` | 0 erros, 2 avisos anteriores sobre `<img>` |
| Frontend testes | o projeto não tem script de testes |

Também foi executado um roteiro ponta a ponta com PostgreSQL e Redis descartáveis: registro dos dois fluxos (chamando o serviço de conversa), login, decisões, concorrência, consulta e logout por HTTP. Não foram testados o envio real pelo WhatsApp nem as telas em navegador.

O teste de integração já esperava uma lista de tabelas sem `TrechoDocumento`. A lista foi atualizada com ela e com `ConteudoProcesso`.

## Pendências (para o product-owner)

- `/gestor/whatsapp`, `/acervo`, `/servicos`, `/painel` e suas rotas continuam **sem autenticação**. H-01 cobre só os itens. Recomendado tratar antes de expor o frontend publicamente.
- O login não limita tentativas.
- Município é texto livre; `municipioIbge` fica vazio e os indicadores por município não contam esses itens.
- P-07 interrompe a coleta mesmo quando o termo aparece no relato em outro sentido (ex.: "setor de urgência").
- A tela simulada de auditoria ainda tem links para manifestações fictícias, que agora não abrem.
- O Redis usa AOF: dados de coletas apagadas permanecem no arquivo até a reescrita.

## Correções do QA (ciclo 1)

| ID | Correção |
|---|---|
| A-1 | O texto novo só é gravado depois que a aprovação é retirada. O item só aparece como "Aprovado", no painel e na consulta, se o texto exibido for igual ao publicado. |
| A-2 | Resolvido no código: sem a tabela `ConteudoProcesso`, as mensagens de texto seguem como dúvida, como antes. O painel continua respondendo erro até a migration ser aplicada. Depois de aplicada, não é preciso reiniciar. |
| M-1 | `Processo`, `Atendimento` e conteúdo são gravados na mesma transação (`ProcessoRepository.abrir` recebe um complemento). O caractere U+0000 é removido no WhatsApp e recusado (400) no painel. |
| M-2 | Falha na consulta responde ao cidadão e permite reenviar o protocolo. |

M-3 e M-4 não foram alterados (product-owner).

O deploy não passou a aplicar migrations: não se sabe como as anteriores foram aplicadas na VPS. Sem o histórico do Prisma, `migrate deploy` tentaria recriar o schema e faria o deploy falhar.

Nos testes de QA, `it.fails` virou `it` e os dublês de `ItemService` passaram a informar `disponivel`. As verificações não mudaram.

Verificação após as correções: backend com tipos, lint e build sem erros, 91 testes unitários, 5 e2e e 22 de integração; frontend com tipos e build sem erros e lint com 0 erros. Em banco descartável, o roteiro ponta a ponta repetiu o resultado anterior, a falha de gravação não deixou processo órfão e, sem a tabela, `menu` foi tratado como dúvida.

## P-09 e P-10

Resolvem M-4 e M-3 e encerram as pendências acima sobre limite de login e sobre a lista P-07.

- **P-09 (`chatbot/conversa.ts`).** Frases fixas do backlog, com resposta própria para risco à vida (CVV 188 e SAMU 192). Vale com e sem coleta, não chama o n8n e funciona mesmo sem a migration. "com falta de ar" não casa quando seguida de "condicionado", para atender o critério de aceite.
- **P-10 (`item/sessao.service.ts`).** Contador por e-mail no Redis, incrementado antes de conferir a senha. A sexta tentativa recebe 429; o bloqueio dura 15 minutos a partir da quinta. Login correto zera a contagem. A tela mostra a mensagem de bloqueio.
- **Teste de QA alterado.** Em `conversa.qa.spec.ts`, a lista de termos ainda seguia a P-07. Foi trocada por frases da P-09.
- **Limite para o product-owner.** Como a comparação ignora acentos, "é urgente" também casa com "e urgente" (ex.: "demorado e urgente"). "urgência" solta não casa dentro de um relato.

Para testar: no passo do relato, envie "quero me matar"; sem coleta, "é uma urgencia". No login, erre a senha 5 vezes e tente a correta.

Verificação: backend com tipos, lint e build sem erros, 104 testes unitários e 5 e2e; frontend com tipos e build sem erros e lint com 0 erros. A integração não foi repetida (schema e persistência não mudaram). O limite foi testado com Redis simulado.

## Correção do QA (ciclo 2): N-1

Com coleta em andamento (qualquer passo além do menu), a mensagem não passa mais pela checagem do schema e nunca vai ao n8n. Se o banco falhar, a conversa segue: a confirmação e a consulta respondem pedindo para tentar de novo. A queda para a dúvida vale só sem coleta, quando a tabela não existe ou não pode ser verificada. O `it.fails` "QA N-1" virou `it`.

Verificação: backend com tipos, lint e build sem erros, 105 testes unitários e 5 e2e; frontend com tipos e build sem erros e lint com 0 erros. A integração não foi repetida (schema e persistência não mudaram). N-2 e os itens Baixo seguem abertos.

## Merge com origin/develop: login do gestor com JWT

Por decisão do usuário, o painel usa o login de gestor do `develop`. **Esta seção substitui o que está acima sobre login, sessão, cookie, `/painel/sessao` e `criar-servidor`.**

- Removidos o login próprio (sessão no Redis, guard, controller, hash scrypt). `backend/src/modules/auth` e a tela de login são os do `develop`.
- `/painel/itens` é protegido pelo guard JWT global. `/manifestacoes` usa `SessaoGestor` e envia o token.
- P-10 foi reaplicado em `auth.service.ts`: contador por e-mail no Redis, 429 na sexta tentativa, bloqueio de 15 minutos.
- No `test/app.e2e-spec.ts`, o dublê do Redis ganhou `set`, `incr` e `del` por causa do contador. Nenhuma verificação mudou.
- `criar-servidor` virou `criar-gestor` e grava hash bcrypt, o formato que o login compara.

### Criar o primeiro gestor

O `develop` só tem o gestor de demonstração do seed (`ana@ses.mt.gov.br` / `senha-local`), para base local descartável. **Se o seed tiver sido executado numa base acessível a outras pessoas, essa senha pública vale lá**: troque-a rodando o comando abaixo com esse e-mail ou desative a conta.

```sh
cd "$HOME/ficdev-develop/current"
docker compose -p ficdev-develop --env-file "$HOME/ficdev-develop/.env" -f compose.yaml -f compose.deploy.yaml \
  exec backend-node node dist/scripts/criar-gestor.js gestor@exemplo.gov.br "Nome do Gestor"
```

No ambiente local: `docker compose exec backend-node node dist/scripts/criar-gestor.js ...`. A senha é gerada e exibida uma vez. Repetir o comando gera outra e reativa a conta.

### Deploy

- O `deploy-vps.sh` **não aplica migrations**. A migration manual descrita acima continua necessária.
- Variáveis novas, vindas do `develop`: `JWT_SECRET` (gerado pelo script de deploy se faltar) e `JWT_EXPIRES_IN` (padrão `8h`). No ambiente local, preencha `JWT_SECRET` com 32 caracteres ou mais, senão o backend não sobe.
- Rode `npm ci` no backend: há dependências novas.

### Autenticação das demais rotas

Com o guard global, acervo, catálogo e processos passam a exigir sessão. `/gestor/whatsapp` foi marcado como público no `develop` e **continua sem autenticação**.

### Verificação após o merge

Backend: tipos, lint e build sem erros; 105 testes unitários, 15 e2e e 23 de integração. Frontend: tipos e build sem erros; lint com 0 erros e 2 avisos. Em banco descartável, o roteiro ponta a ponta passou com conta criada por `criar-gestor` e token de `/auth/login`, incluindo o bloqueio 429. As telas não foram testadas em navegador.

## Deploy: migration e primeiro gestor automáticos

**Substitui o que está acima sobre o deploy não aplicar a migration e sobre criar o primeiro gestor à mão.**

- **Migration.** Depois de um `up` bem-sucedido, `docker/deploy-vps.sh` aplica `20261215230000_conteudo_processo/migration.sql` pelo `psql` do contêiner `postgres`, só se a tabela não existir. O arquivo roda em uma transação. Se falhar, o job fica vermelho com mensagem, a stack nova continua no ar e o próximo deploy tenta de novo. Vale só para essa migration.
- O histórico do Prisma não registra essa aplicação. Antes de um `prisma migrate deploy` nessa base, rode `npx prisma migrate resolve --applied 20261215230000_conteudo_processo`.
- **Gestor.** Se os secrets existirem, o workflow cria a conta depois do deploy. E-mail, nome e senha seguem pela entrada padrão do SSH: não vão para argumentos de comando nem arquivos. Conta já existente não é alterada, então o redeploy não troca senha. Sem os dois secrets, o deploy segue normal; com só um, o job falha depois de publicar.

### Configurar (antes do push em `develop`)

Cada comando de secret pede o valor no terminal, sem deixá-lo no histórico:

```sh
gh secret set DEV_GESTOR_EMAIL --repo Sir-Aguiar/desafio-final-ficdev
gh secret set DEV_GESTOR_SENHA --repo Sir-Aguiar/desafio-final-ficdev
gh variable set DEV_GESTOR_NOME --repo Sir-Aguiar/desafio-final-ficdev --body "Nome do Gestor"   # opcional
```

A senha precisa de pelo menos 12 caracteres, no máximo 72 bytes, sem espaço nas pontas nem quebra de linha. Senha inválida deixa o job vermelho, sem exibir o valor; a aplicação já está publicada.

Para trocar a senha de uma conta existente, o secret não basta. Na VPS, rode `criar-gestor.js <e-mail> "<nome>"` (sem `--stdin`), como mostrado acima: ele gera uma senha nova. Se o e-mail do secret for o do gestor de demonstração (`ana@ses.mt.gov.br`) e ele já existir, a senha pública dele permanece: use outro e-mail.

### Verificação

Backend: tipos, lint e build sem erros, 110 testes unitários e 15 e2e. `bash -n` no script e leitura do YAML sem erros. Em PostgreSQL descartável (pg16, dados em memória): o trecho de migration do script, executado por `bash -s`, falhou sem deixar tabela, aplicou e não reaplicou; `criar-gestor --stdin` criou a conta, preservou o hash na repetição e recusou senha curta. A integração não foi repetida. Não testados: `docker compose exec` e SSH reais, o workflow no GitHub e a VPS.

## Seed inicial ao subir a stack

**Substitui o que está acima sobre `criar-gestor --stdin` e `--manter-existente`** (removidos; `criar-gestor` voltou a gerar a senha e serve para trocá-la).

- O serviço `backend-seed` do `compose.yaml` roda uma vez e termina. Usa a imagem do backend, que agora inclui o seed compilado (`dist-seed`, `npm run build:seed`).
- **Catálogo vazio:** roda o seed completo. **Catálogo presente:** nada do seed é recriado nem sobrescrito.
- **Gestor:** com `DEV_GESTOR_SENHA`, cria a conta (`DEV_GESTOR_EMAIL`, ou `ana@ses.mt.gov.br`) se ela não existir, mesmo em base já populada. Sem a senha, cria `ana@ses.mt.gov.br` / `senha-local` só se não houver gestor ativo. Conta existente nunca é alterada.
- **Schema ausente:** o serviço avisa e termina sem erro. As migrations iniciais continuam manuais; depois delas, suba a stack de novo.
- **Local:** `docker compose up` executa o seed; os valores vêm do `.env` (`$` na senha precisa de aspas simples). Uma senha inválida impede o frontend de subir.
- **VPS:** o serviço fica fora do `up` (perfil no `compose.deploy.yaml`). O workflow o executa depois do deploy e da migration, passando os secrets pela entrada padrão. Falha deixa o job vermelho com a stack no ar. Os `gh secret set` acima continuam valendo.

**Dados fictícios.** O seed não insere só catálogo e usuário: insere também dois operadores inativos, 24 processos e 48 atendimentos com movimentações, pendências e respostas. Eles aparecem nos indicadores, não na tela de pedidos.

**Senha pública.** Numa VPS sem os secrets e sem gestor, vale `ana@ses.mt.gov.br` / `senha-local`, por decisão do usuário. Definir os secrets depois não altera essa conta: troque a senha com `criar-gestor` ou desative-a.

Verificação: backend com tipos, lint e build sem erros, 110 testes unitários, 15 e2e e 23 de integração; `bash -n`, YAML e `docker compose config` sem erros. Em PostgreSQL descartável: sem schema, base vazia com e sem senha, repetição preservando catálogo e senha, e senha curta. O comportamento de `up --wait` e do perfil foi conferido com um Compose mínimo (2.40.3). Não testados: build da imagem do backend, a stack completa, o workflow e a VPS.

## WhatsApp responde a qualquer número

Por decisão do usuário, o filtro por `WA_TEST_NUMBERS` foi removido. **Substitui o que está acima, no backlog e nos requisitos sobre números de teste.**

- A variável saiu do webhook, das pendências da tela do gestor, do `env.schema`, do `compose.yaml`, do workflow e do `docker/whatsapp-env.py`. Um valor antigo no `.env` da VPS ou o secret `DEV_WA_TEST_NUMBERS` são ignorados e podem ser apagados.
- Continuam valendo: assinatura do proxy, `phone_number_id` do canal, só texto (mídia recebe aviso) e reentrega sem duplicar.
- Sessão, coleta, trava e consulta por protocolo seguem isoladas por remetente (identificador derivado do canal e do telefone). Coberto por `whatsapp.controller.spec.ts`.

**Riscos abertos para o product-owner.** Qualquer pessoa pode iniciar registros, o que permite dados reais de cidadãos (inclusive de saúde) num protótipo e volume indevido no painel. Não há limite de mensagens ou de registros por remetente.

Verificação: backend com tipos, lint e build sem erros, 113 testes unitários e 15 e2e; `bash -n`, YAML e `docker compose config` sem erros. A integração não foi repetida (schema e persistência não mudaram). Não testado com o WhatsApp real.

## n8n montado automaticamente

**O que roda.** `n8n-db-init` (Compose) aplica `n8n/schema.sql` e define a senha de `ficdev_chatbot`. Antes de o servidor subir, `n8n/setup.cjs` importa as três credenciais e os WF-01 a WF-05 (IDs preservados) e publica na ordem 05, 02, 03, 04, 01. Com `DEV_GESTOR_EMAIL` e `DEV_GESTOR_SENHA`, cria a conta owner. No deploy, o workflow testa o webhook com um `ORIENTAR` sintético.

**Segredos.** Na VPS, `CHATBOT_API_TOKEN`, `WA_N8N_HEADER_KEY` e `CHATBOT_DB_PASSWORD` são gerados no `.env` se faltarem (como o `JWT_SECRET`). No ambiente local, preencha os três no `.env`.

**O que é sobrescrito.**
- A senha do papel `ficdev_chatbot` e as funções do `schema.sql`: a cada subida.
- Credenciais e os cinco workflows: só quando os arquivos de `n8n/workflows` ou os segredos mudam, ou se algum workflow sumir. **Nesse caso, edições feitas no editor nesses cinco se perdem.** A primeira montagem também sobrescreve workflows importados à mão com os mesmos IDs.
- Sem mudança no repositório, as edições são mantidas; um workflow despublicado volta a ser publicado.
- Outros workflows e credenciais, e a conta owner já existente: nunca alterados.

**Falhas.** A montagem não derruba a stack: o n8n sobe mesmo assim e o motivo fica no log do contêiner; o teste do webhook deixa o job vermelho. O n8n passa a demorar mais para ficar saudável, por isso o `--wait-timeout` do deploy subiu para 420 s.

**Owner.** O n8n exige senha com 8 a 64 caracteres, um número e uma maiúscula. Fora disso, o owner não é criado (aviso no log) e o restante funciona. Sem owner, o editor (só em loopback) pede o cadastro no primeiro acesso.

**O que a dúvida responde hoje.** A base `chatbot_hml.orientacoes` está vazia e nada foi inventado. Para uma pergunta sobre um serviço reconhecido: "A base de homologação ainda não tem um trecho vigente para esta pergunta. Consulte o canal oficial do serviço." Sem assunto reconhecido: pede para escolher o serviço numa lista. Ouvidoria: indica o Fale Cidadão. Cada teste do webhook grava um atendimento sintético.

**Testado** com Compose descartável e n8n **2.42.5** (a imagem 3.5.6 não está na máquina): montagem em banco vazio, owner, webhook 200, recriação sem duplicar e reimportação após mudança, também o trecho que gera os segredos. A 2.42.5 não tem o nó Postgres 2.9 dos workflows; o webhook só respondeu com uma cópia de teste usando 2.7. **Não testados:** n8n 3.5.6, entrega do WF-05 ao backend, stack completa, workflow no GitHub e VPS.
