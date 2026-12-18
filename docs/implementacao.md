# Implementação: Solicitação e Manifestação pelo WhatsApp

**Validação atual da recuperação KEV-01 a KEV-12:** [alterações, escopo, resultados reproduzidos e pendências](entrega-kev-01-12.md). Os números de testes nas seções abaixo são registros históricos, não certificam a árvore atual.

**Atualização de acesso — KEV-05/06:** [consulta de usuários, acesso uniforme e logout local](kev-05-06.md). A configuração do WhatsApp e as demais áreas internas agora exigem sessão. Esta atualização substitui as observações históricas abaixo sobre áreas administrativas abertas. Não há administração nem desativação de contas nesta entrega.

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

- Situação histórica, superada pelo [KEV-05/06](kev-05-06.md): estas áreas estavam sem autenticação. Agora WhatsApp, acervo, serviços, painel, auditoria e usuários exigem sessão.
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

Com o guard global, acervo, catálogo e processos passam a exigir sessão. A abertura de `/gestor/whatsapp` existente neste merge foi removida pelo [KEV-05/06](kev-05-06.md): a configuração agora exige JWT.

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

## E1 da Parte 2: conversa sem menu no n8n (branch feat/atendimento-agentico-n8n)

### O que foi feito

- **WF-06** (`n8n/workflows/WF-06.json`, webhook `atendimento-mt`): conduz a conversa por regras fixas. Saudação com aviso, confirmação do assunto, uma pergunta por mensagem, resumo, confirmação, protocolo, consulta, dúvida, "algo mais?" e despedida. Transplante e denúncia recebem só orientação.
- **NestJS**: continua recebendo o WhatsApp, guardando o estado no Redis por remetente, registrando e consultando. O n8n chama `POST /chatbot/ferramentas/registrar` e `/consultar`, protegidas por `CHATBOT_API_TOKEN`.
- **Registro pela ferramenta**: o n8n envia só a sessão. O NestJS grava o resumo que ele próprio guardou e recusa se não houver resumo aguardando.
- **Urgência (P-09)**: avaliada no NestJS antes do limite e do n8n. O texto urgente não vai ao n8n.
- **N-1**: o texto de uma coleta passa pelo WF-06, que é o condutor, e nunca vai ao workflow de dúvida (WF-01). O NestJS recusa a ação de dúvida durante a coleta.
- **10 minutos (P-14)**: relógio no NestJS, a cada 30 s. Avisa o cidadão e apaga o estado. Funciona com o n8n fora. O telefone fica no Redis só enquanto há resposta pendente.
- **Limites (P-15)**: 30 mensagens em janela de 10 minutos, com um único aviso; 3 registros em 24 horas.
- **Contingência (P-12)**: se o WF-06 falhar ou passar de 8 s, vale o menu numerado. Na contingência não há dúvida.
- **Histórico do n8n**: o WF-06 usa `saveData*: none`. Isso só oculta a execução: o n8n mantém os dados no banco até a limpeza definitiva (1 h por padrão). O Compose agora define `EXECUTIONS_DATA_HARD_DELETE_BUFFER=0` e intervalo de 1 minuto. Vale para todos os workflows.

### Arquivos

`n8n/workflows/WF-06.json`, `n8n/setup.cjs`, `n8n/README.md`, `compose.yaml`; em `backend/src/modules/chatbot/`: `conversa.ts`, `conversa.service.ts`, `orquestracao.ts`, `ferramentas.controller.ts`, `inatividade.service.ts`, `enviar-texto.ts`, `whatsapp.controller.ts`, `chatbot.module.ts`; testes `conversa.n8n.spec.ts`, `conversa.service.spec.ts`, `conversa.qa.spec.ts`, `test/redis-falso.ts`, `test/ferramentas.e2e-spec.ts`.

Testes alterados por mudança de comportamento: sem o n8n, "oi" agora mostra o menu (antes ia à dúvida) e a falta do schema responde indisponibilidade.

### Como testar manualmente

No WhatsApp: "oi"; "quero fazer uma reclamação"; "sim"; "sim"; município; relato; "sim"; "não". Depois: parar no meio de uma coleta por 11 minutos; enviar "socorro"; parar o contêiner `n8n` e enviar "oi" (deve aparecer o menu).

### Pendências e pontos para o product-owner

- N-1 foi reinterpretado, porque o n8n agora conduz a coleta. Confirmar.
- O aviso de "recebi" para respostas acima de 8 s não foi implementado: acima disso vale a contingência.
- As regras de reconhecimento são simples (palavras-chave). Texto livre completo é a E2.
- Na primeira mensagem com o assunto, o que foi dito não é reaproveitado como relato: o sistema pergunta de novo.
- Os limites e o relógio dependem do Redis; o deploy preserva o volume.

## Correção: upload no acervo com EACCES

- **Causa**: o volume `acervo_data` é montado em um caminho que não existe na imagem, por isso nasce como `root`. O backend roda como `node` (uid 1000).
- **Correção**: serviço `acervo-init` no `compose.yaml`, que roda a cada subida e executa `chown -R 1000:1000` e `chmod -R u=rwX,go=rX`. Corrige também o volume já criado. O `backend-node` só sobe depois dele. O `deploy-vps.sh` não mudou.
- **Worker Python** (uid 10001): monta o volume somente leitura e lê pela permissão de "outros".
- **Testado** em volume descartável, de `root` e com arquivo 0600: o serviço rodou duas vezes; o uid 1000 gravou; o uid 10001 leu o arquivo novo e o antigo. A imagem usada no teste foi `postgres:16-alpine` e os usuários foram simulados por uid.
- **Não testado**: upload real por `POST /acervo/documentos`, ingestão pelo worker e VPS.

### Resultado das verificações (16/12/2026)

- Tipos: sem erros. Lint: sem avisos. Build e `build:seed`: ok.
- Testes unitários: 129 passaram. E2E: 17 passaram. Integração com banco real: não executada (não houve mudança de schema nem de repositório).
- `docker compose config`, `bash -n docker/deploy-vps.sh` e `node --check n8n/setup.cjs`: ok.
- WF-06 em n8n **2.42.5** real, com backend falso: saudação, confirmação, dúvida, chamada autenticada das duas ferramentas e falha da ferramenta. Histórico vazio após a limpeza.
- **Não testado**: n8n 3.5.6, backend real com WF-06 (juntos), WhatsApp real, `setup.cjs verificar` com a nova checagem da conversa, frontend (sem mudança).
- Run 49715488618 (develop): concluído com sucesso; o provisionamento do n8n 3.5.6 montou e o webhook do WF-01 respondeu.

## Correções do QA da E1 (16/12/2026)

- **A-3 (dúvida)**: quando o WF-01 responde `CONFIRMAR_ASSUNTO`, o passo fica em `duvida` e a próxima mensagem volta ao WF-01. Só um pedido explícito ("quero...", "preciso...") troca de assunto. No passo "algo mais?", `2` deixou de significar "não".
- **M-7 (urgência atrás de resposta lenta)**: com a trava do número ocupada, a urgência é respondida sem esperar, o estado é apagado e a mensagem em andamento não o regrava.
- **M-6 (registro gravado e resposta perdida)**: o NestJS guarda o protocolo da última confirmação. Se o WF-06 falhar ou a ferramenta terminar tarde, o cidadão recebe o protocolo em vez de "nada foi registrado".
- **M-8**: após 7 s sem resposta, o sistema envia "Recebi sua mensagem. Já respondo."
- **B-16**: README do n8n atualizado.
- Os testes `it.fails` do QA viraram `it` e passam. B-11 a B-15 não foram tratados.

## E1.1: triagem e contato

- A solicitação coleta tipo, município, medicamento ("não sei" aceito), motivo, nome e telefone, no WF-06 e na contingência. Manifestação não mudou. Transplante segue só com orientação.
- Início da coleta e protocolo avisam que é triagem, não é o pedido formal e não garante atendimento.
- O número do WhatsApp não vai ao n8n: o fluxo usa `[[telefone]]`, preenchido pelo NestJS. Nome e outro telefone digitado passam pelo WF-06 (execução apagada em cerca de 1 minuto).
- A minuta não lista documentos. O detalhe do item mostra medicamento, nome e telefone ("não informado" nos antigos). A lista e a consulta por protocolo não mostram o contato.
- **Banco**: migration `20261216120000_contato_triagem` (três colunas opcionais, idempotente). O `deploy-vps.sh` a aplica a cada deploy. No ambiente local, rode `npx prisma migrate deploy` em `backend` com conexão administrativa. Sem ela, o registro fica indisponível e o painel falha.
- Arquivos além dos já listados: `backend/prisma/schema.prisma`, a migration, `modules/item/item.ts`, `item.service.ts`, `item.spec.ts`, `docker/deploy-vps.sh`, `frontend/app/(acesso_gestor)/manifestacoes/acesso.ts` e `[id]/detalhe.tsx`.

**Teste manual**: "preciso de um remédio", "sim", "sim", "inicial", município, medicamento, motivo, nome, "sim" (ou "não" e outro número), conferir o resumo, "sim". Abrir o item no painel.

**Para o product-owner**: o telefone do WhatsApp é guardado como a Meta o envia (com 55 e, às vezes, sem o nono dígito).

**Verificações**: tipos e lint sem erros no backend; frontend sem erros de tipo e com 2 avisos antigos de lint. 137 testes unitários, 17 e2e e 23 de integração passaram. Build e `build:seed` ok. `bash -n` ok.
A integração rodou em `pgvector/pgvector:pg16`, com a extensão 0.8.7 apresentada como 0.8.2 só no contêiner descartável. A migration nova rodou duas vezes sobre uma tabela sem as colunas. O WF-06 novo respondeu em n8n 2.42.5.

**Não testado**: n8n 3.5.6, stack completa com WF-06 e backend juntos, PostgreSQL 17, deploy na VPS, painel no navegador, `frontend` build e WhatsApp real.

## Parte 3: encaminhamento de aptidão para todos os cenários (branch feat/aptidao-cenarios)

### O que foi feito

- **F-01**: "falta de ar", "dor no peito" e "dor forte no peito" orientam 192 e interrompem a coleta. "Falta de ar condicionado" segue como relato.
- **F-02**: M-9, a urgência atrás de uma mensagem em andamento diz que nada foi registrado, descarta a resposta antiga e impede a gravação (protocolo já gravado ainda é informado). M-10, resposta não entendida sobre o telefone repete a pergunta.
- **F-03**: solicitação só aceita "viável" ou "não viável", sem opção pré-marcada. Os dois exigem texto de resposta; "não viável" exige justificativa interna. O cidadão vê o veredito só depois de liberado, sem a justificativa. Editar o texto depois retira a liberação. Manifestação não mudou.
- **F-04 e F-05**: consulta (SES04), exame (SES05), TFD (SES06) e transplante (SES08) usam a mesma triagem do medicamento, com 6 perguntas. Também na contingência (opção 2 do menu pergunta o cenário).
- **F-06**: pergunta vai à dúvida e, se citar um serviço com triagem, o robô oferece abrir. Serviço citado sem verbo de pedido: pergunta "dúvida ou pedido?". Cirurgia, vacina, leito, ambulância e afins: informa que não abre o pedido.
- **F-07**: lista com coluna e filtro de cenário.

### Decisões técnicas

- As perguntas de cada cenário estão em `backend/src/modules/item/item.ts` (`cenarios`) e vão ao WF-06 no pedido.
- Sem colunas novas para os dados dos cenários: `medicamento` guarda o item pedido (especialidade, exame, tratamento, órgão) e `tipo` guarda a indicação médica. O cenário vem do serviço do catálogo.
- Migration `20261217000000_veredito_triagem`: colunas `veredito` e `vereditoJustificativa` e vínculos de solicitação para SES04, SES05, SES06 e SES08. Idempotente, incluída no `deploy-vps.sh`. Em banco novo, os vínculos vêm do seed (`prisma/demo.ts`). No ambiente local com banco antigo: `npx prisma migrate deploy` em `backend`.

### Como testar manualmente

WhatsApp: "quero marcar uma consulta", "sim", "sim", e responder até o resumo; "como faço um exame?"; "transplante"; "estou com dor no peito". Painel: filtrar por cenário, abrir a solicitação, escolher o veredito, registrar e consultar o protocolo no WhatsApp.

### Verificações (16/12/2026)

- Tipos e lint sem erros (frontend com 2 avisos antigos). Unitários: 166. E2E: 27. Integração com a imagem PostgreSQL do projeto, Redis e Mailpit: 30. Build e `build:seed` ok. `bash -n` ok.
- Trecho de migrations do deploy em banco com catálogo sem os vínculos novos: rodado duas vezes, sem erro.
- **Não testado**: WF-06 em n8n real nesta rodada (o código dos nós roda nos testes), telas do painel no navegador, build do frontend, WhatsApp e VPS.

### Pendências

- "Dor no peito" ou "falta de ar" como motivo de um pedido interrompe a triagem (risco já registrado no backlog).
- O reconhecimento é por palavras-chave; frases fora do previsto caem em "Não entendi".
- A opção "Salvar texto" continua disponível antes do veredito.

## Parte 3: correções do ciclo 1 do QA (A-4, M-11, M-12)

### O que mudou

- A-4: quando o WF-01 pergunta qual é o serviço, o cenário (consulta, exame etc.) continua guardado na conversa. Depois da escolha, o WF-06 responde e oferece a triagem. A primeira resposta continua sendo a pergunta do WF-01, sem a oferta.
- M-11: "consultar" junto de médico, especialista ou "me consultar" é pedido de consulta. "quero consultar", protocolo, pedido, solicitação e andamento continuam consultando protocolo.
- M-12: a urgência passa a cobrir "dores no peito", "dor no meu peito", "dor (muito) forte no peito", "aperto no peito", "estou sem ar", "faltando ar" e "infartando". "Sem ar condicionado", "a sala está sem ar" e "sem armário" não acionam.

### Arquivos

`n8n/workflows/WF-06.json`, `backend/src/modules/chatbot/conversa.ts`, `conversa.spec.ts`, `conversa.n8n.spec.ts`.

### Como testar

1. "como faço um exame?", escolher um serviço na lista: a resposta termina com "Quer abrir a triagem de exame?".
2. "quero consultar com um cardiologista": "abrir um pedido de consulta".
3. "estou infartando": orientação do 192.

### Pendências

- Para o product-owner: a lista de termos de urgência passou das três frases de F-01; falsos positivos como "não tenho dor no peito" continuam. Os itens B-22 a B-26 não foram tratados.
- O WF-01 ainda não reconhece "consulta" nem "exame" por essas palavras, por isso pergunta o serviço.
- Não verificado: n8n real (2.42.5 ou 3.5.6), WhatsApp e VPS.

## Parte 3: correção do ciclo 2 do QA (M-14)

- Falta de ar de terceiros ("minha mãe está sem ar", "meu pai ta sem ar") agora orienta o 192. A regra exige uma pessoa antes de "está sem ar": "a sala está sem ar" e "sem ar condicionado" não acionam.
- Arquivos: `conversa.ts`, `conversa.spec.ts`, `conversa.n8n.spec.ts`.
- Limites: parentesco fora da lista ou nome próprio ("a Maria está sem ar") não aciona. "o quarto da minha mãe está sem ar" aciona.
- M-13 segue aberto (`it.fails` mantido). B-27 a B-29 não foram tratados.

## Dúvida pelo acervo (RAG) e PDF da triagem

Branch `feat/aptidao-cenarios`, depois de trazer `origin/develop` (conflito só em `docs/backlog.md`; os dois conteúdos foram mantidos).

### Dúvida no WhatsApp e no chat

- O WF-02 chama `POST /chatbot/ferramentas/buscar-trechos` (1 trecho) e responde com o texto e "Fonte: título". Trecho com mais de 3000 caracteres é cortado.
- Sem trecho, sem `OPENAI_API_KEY` (503) ou com erro na rota, vale o comportamento anterior (`find_guidance`).
- A rota não é chamada em urgência, orientação clínica, trilha anônima, sem texto ou sem serviço reconhecido (`OUTROS`).
- Quando o cidadão escolhe o serviço por número, a pergunta original não está guardada: a busca usa o nome do serviço.
- A rota exige serviço. Pergunta sem serviço reconhecido continua pedindo o serviço.

### PDF da triagem

- `backend-python`: `POST /comprovante` (`comprovante.py`, `fpdf2`), com `Authorization: Bearer CHATBOT_API_TOKEN`. Gera em memória; nada vai a disco ou log. O logo foi copiado para `backend-python/assets/`.
- Prazo: `PRAZO_ANALISE_DIAS_UTEIS` (padrão 15). Conta segunda a sexta e não considera feriados.
- O NestJS envia o PDF depois do protocolo em texto (upload de mídia e mensagem `document`). Se falhar, o texto continua valendo; não há nova tentativa. Manifestação e denúncia não geram PDF.
- Emojis e letras fora do latin-1 saem como "?" no PDF.
- Novas variáveis no Compose: `PYTHON_API_URL` (backend-node), `CHATBOT_API_TOKEN` e `PRAZO_ANALISE_DIAS_UTEIS` (backend-python). Para o RAG na VPS, preencher `OPENAI_API_KEY` no `.env` da VPS. `deploy-vps.sh` não mudou.
- Backend no host (sem Compose): definir `PYTHON_API_URL` e publicar a porta 8000 do Python.

### Como testar

1. Indexar no acervo um documento de um serviço e perguntar sobre ele: a resposta traz o trecho e a fonte.
2. Concluir uma solicitação no WhatsApp: chega o protocolo e, em seguida, o PDF.

### Pendências para o product-owner

- O PDF leva nome e telefone e fica na conversa do WhatsApp.
- O texto do cidadão passa a ser enviado à OpenAI na dúvida (já mascarado pelo WF-01).

### Não verificado

n8n real com o novo WF-02, OpenAI real, envio de mídia pela Meta, construção da imagem do `backend-python` e VPS.

## Urgência: parada respiratória (M-15)

- "estou sem respirar", "ele não está respirando", "ela não respira", "parou de respirar" e "não consegue respirar" orientam o 192. "Esse tecido não respira" e "não respira pelo nariz" não acionam.
- "não respira" exige uma pessoa antes, ou estar no começo da mensagem. "sem respirar" aciona em qualquer frase.
- M-13, M-16 e M-17 não foram tratados.

## Deploy: `OPENAI_API_KEY`

O workflow leva o secret `OPENAI_API_KEY` até a VPS no mesmo arquivo do WhatsApp. Substitui a orientação anterior de preencher o `.env` da VPS à mão. Detalhes em `docs/deploy-vps.md`. Testado localmente com valor falso; o workflow e a VPS não foram executados.

# Parte 4: anexos de mídia e denúncia como manifestação (17/12/2026)

Branch `feat/anexos-midia` (a partir de `origin/develop`). Sem commit, push ou deploy.

## O que foi feito por história

| História | Estado | Resumo |
|---|---|---|
| F-17 Denúncia como manifestação | Feita | Tipo `Denúncia` em `tiposDeManifestacao` (opção 5 do menu). Ciência própria (sigilo parcial, sem anonimato, Fale Cidadão para anônima, sem nome nem telefone). Relato até 3.000 caracteres. Registra como manifestação com `modalidade = SIGILOSA`. Mesma lógica no TypeScript (`conversa.ts`) e no WF-06. Vale também a classificação do gestor (`Denúncia` em `ClassificacaoDto` e no formulário do painel). |
| F-08 Ciência com anexos | Feita | Texto aprovado em `TEXTO_ANEXOS` (`conversa.ts`) e em `ANEXOS` (WF-06), antes de "Você aceita?". |
| F-09 Receber e guardar | Feita para o WhatsApp | Baixa da Meta por streaming, confere o tipo real pelo conteúdo (`tipo-real.ts`), grava com nome gerado, registra em `operacao."Anexo"` e publica em `anexos:processar`. Resposta "Recebi seu arquivo e vou analisá-lo. Pode continuar." sem esperar o processamento. Recusas: fora de coleta, antes de responder ciência/tipo, denúncia, download, tipo/corrompido, disco. Idempotente por `origemId` (id da mensagem). Python fora: o anexo fica `RECEBIDO` e é retomado. Legenda com urgência vale como texto (P-09). |
| F-10 Gestor vê e baixa | Feita | `GET /painel/itens/:id/anexos`, `GET /painel/anexos/:id/arquivo[?baixar=1]` (JWT, sem URL pública, `nosniff`, `no-store`), `AcessoAnexo` (quem, quando, ação, anexo, item; sem conteúdo). Bloco "Anexos do cidadão" no detalhe, separado do relato, com rótulo "extraído automaticamente, pode conter erros", estado em texto e atualização sozinha enquanto processa. Texto extraído nunca altera situação, decisão ou veredito (nenhum código lê o texto). |
| F-16 Salvaguardas | Feita | Um único consumidor sequencial no Python (uma tarefa pesada por vez). Cada ferramenta roda em subprocesso com prazo: 3 min imagem, 15 min áudio e vídeo. Falha só do anexo. Disco: `GET /painel/anexos/resumo`; alerta visual em 80%, bloqueio de anexos novos em 90%; contagem e disco na lista. `mem_limit: 2g` e `cpus: 1.5` no `backend-python`. |
| F-11 Imagem OCR | Feita | Pillow normaliza (e detecta corrupção) e Tesseract `por+eng`. Sem texto = `SEM_TEXTO`. |
| F-12 Áudio | Feita | faster-whisper `small`, int8, CPU, `language=pt`, VAD, em subprocesso (`midia/transcrever.py`). Modelo baixado na construção da imagem; em execução `local_files_only`. Cidadão não vê nem confirma a transcrição. |
| F-15 Retenção | Feita | `AnexoService.varrer` (a cada 1 h): sem confirmar em 24 h, ou 90 dias após a última decisão APROVADA/REPROVADA. Também descarta na hora ao cancelar, interromper por urgência ou encerrar por inatividade. Fica só o registro (tipo, tamanho, datas, motivo), sem arquivo nem texto. Gestor também apaga (botão com confirmação). |
| F-14 Reprocessar | Feita | `POST /painel/anexos/:id/reprocessar` (só estados finais; 409 em andamento), botão desabilitado em processamento, ação registrada em `AcessoAnexo`, não toca situação nem decisão. |
| F-13 Vídeo | Feita | ffprobe detecta trilha; sem áudio só os quadros. ffmpeg extrai áudio (Whisper) e 1 quadro a cada 5 s, até 12 (OCR). Texto montado como `[Fala] ...` e `[Quadro n] ...`. Estouro de 15 min: `EVIDENCIA` / `TEMPO_ESGOTADO`; com a fila vazia o worker refaz em segundo plano (até 30 min), terminando em `PROCESSADO`/`SEM_TEXTO` ou `TEMPO_ESGOTADO_FINAL`. |
| F-18 Denúncia com aviso, sem EXIF, quadros | Não feita | Por segurança, **denúncia não aceita arquivo** nesta rodada (o robô avisa). Sem isso, a cópia com EXIF não poderia ser evitada. |

## Arquivos principais

- Banco: `backend/prisma/schema.prisma` (`Anexo`, `AcessoAnexo`), `backend/prisma/migrations/20261219000000_anexos_midia/migration.sql`, `docker/deploy-vps.sh` (linha `aplicar_migracao ... anexos_midia`). Permissões: node SELECT/INSERT/UPDATE; python SELECT/UPDATE em `Anexo`.
- Backend: `backend/src/modules/anexo/` (`tipo-real.ts`, `meta-midia.ts`, `anexo.service.ts`, `anexo.controller.ts`, `anexo.module.ts` e specs), `chatbot/whatsapp.controller.ts`, `chatbot/conversa.service.ts` (`situacaoParaAnexo`, vínculo ao registrar, descarte), `chatbot/conversa.ts`, `chatbot/orquestracao.ts`, `item/item.ts`, `config/env.schema.ts` (`ANEXOS_DIR`), `infra/fila/filas.ts` (`FILA_ANEXOS`).
- n8n: `n8n/workflows/WF-06.json`.
- Python: `backend-python/midia/` (`ferramentas.py`, `transcrever.py`, `processar.py`, `worker.py`), `app.py`, `Dockerfile` (tesseract, ffmpeg, modelo Whisper), `requirements.txt` (Pillow, faster-whisper), `tests/test_midia.py`.
- Infra: `compose.yaml` (volume `anexos_data`, `anexos-init`, `ANEXOS_DIR`, limites do Python), `compose.dev.yaml`.
- Frontend: `manifestacoes/[id]/anexos.tsx`, `manifestacoes/[id]/detalhe.tsx`, `manifestacoes/acesso.ts`, `manifestacoes/lista.tsx`, `manifestacoes/schemas/triagem.ts`.

## Decisões técnicas

- Sem serviço novo: segundo consumidor Redis no `backend-python`, no padrão do worker de ingestão (fila `anexos:processar`, grupo `workers`). Reentrega não duplica (estado final é ignorado). Varredura a cada 30 s com a fila vazia recupera `RECEBIDO` sem mensagem (Redis fora) e vídeos em segundo plano.
- Anexo nasce sem item (`processoId` nulo) e é ligado ao item quando o registro é confirmado (`vincular` pelo `operacaoId`). Soltos somem em 24 h ou ao encerrar a coleta.
- Anexo só entra depois de ciência e tipo conhecidos (passos município em diante), para saber se é denúncia.
- Python só lê o volume de anexos (`:ro`). Quem grava e apaga é o Node. Arquivos criados com modo 0666 sob umask 022 (leitura para o Python).
- Nenhuma mídia ou texto extraído vai a IA externa, log ou auditoria. Logs do Python trazem só id do anexo e estado; falhas guardam código curto (`ARQUIVO_INVALIDO`, `TEMPO_ESGOTADO`...).
- Tipo real por assinatura do arquivo (JPEG, PNG, WebP, WAV, OGG, AMR, MP3, WebM, MP4/3GP/M4A). Corrupção profunda só aparece no processamento (`FALHOU`/`ARQUIVO_INVALIDO`, original visível), não na recepção.
- Auditoria de acesso em tabela própria `AcessoAnexo`, para não poluir a tela de auditoria existente.

## Divergências do backlog e o que ficou de fora

- Chat web (botão de anexo, teto 50 MB ou 5 min): **não feito**. O chat web não usa a máquina de conversa do WhatsApp (WF-01 a WF-05, sem estado no NestJS nem item no painel), então não há onde ligar o anexo sem redesenho. Entrega o WhatsApp.
- Álbum: cada foto gera uma resposta própria, não "Recebi 3 arquivos".
- Resumo antes de confirmar não lista anexos e o cidadão não remove anexo antes de confirmar (só "cancelar" descarta tudo).
- Arquivo recusado por tipo não é distinguido de corrompido na recepção (mesma mensagem).
- Dúvida ou conversa sem coleta: o robô diz que só recebe em solicitação ou manifestação, mas não pergunta se quer abrir uma.
- Denúncia sem arquivo (F-18 pendente). "Todo operador vê" já vale (painel sem perfil).
- Teto de 100 MB no download é só válvula técnica contra resposta anômala; vale a Meta.
- Retenção usa decisão APROVADA ou REPROVADA como "decisão do gestor" (correção pedida não conta).
- Contagem de uso de disco só no painel de manifestações; o alerta ao operador é visual, sem e-mail.

## Como testar manualmente

1. Aplicar a migração (`deploy-vps.sh` já faz) e subir `docker compose up -d --build` (o `backend-python` baixa o Whisper na construção; imagem grande).
2. No WhatsApp de homologação: "quero fazer uma reclamação" > sim > sim (ciência com texto de anexos) > tipo > município. Enviar uma foto de texto fictício: resposta "Recebi seu arquivo...". Concluir e confirmar o registro.
3. Painel > Pedidos e manifestações > item: bloco "Anexos do cidadão" com estado, texto extraído, Ver, Baixar original, Reprocessar, Apagar. O estado muda de "Recebido" para "Processado" sozinho.
4. Enviar áudio de voz e vídeo curto: transcrição (`[Fala]`) e texto dos quadros.
5. Enviar foto antes da ciência ou fora de coleta: recusa. Denúncia: "quero denunciar" > sim > ciência de sigilo parcial > município > relato > confirmar; no painel aparece com tipo "Denúncia" e sem telefone. Enviar foto na denúncia: recusa.
6. Retenção: `UPDATE operacao."Anexo" SET "recebidoEm" = now() - interval '25 hours' WHERE "processoId" IS NULL` e esperar a varredura horária (ou reiniciar o backend e chamar `varrer`).

## Resultados dos comandos

- Backend: `npx tsc --noEmit` ok; `npm run lint` (oxlint) sem avisos; `npm test` 245 passaram (2 xfail esperados); `npm run test:e2e` 56 passaram. Corrigido um teste que dependia do relógio (`avancar(null, frase, 1)`: o carimbo de tempo contendo "192" quebrava o teste de urgência, independente desta entrega).
- Python: `python -m unittest discover -s tests` 33 testes ok (incluindo OCR real com Tesseract); `ruff check` sem erros nos arquivos novos (restam avisos antigos em `comprovante.py` e `ingestao/`).
- Frontend: `npm run lint` ok. `npx tsc --noEmit` só acusa 2 erros antigos (`informativos` e `solicitacoes` layouts, `LayoutRoutes`). `npm test` falha antes de rodar: o Node 22 local não tem suporte a TypeScript (`ERR_NO_TYPESCRIPT`), igual antes da mudança.

## Pendências e riscos

- Verificado localmente com Docker: a imagem do `backend-python` constrói (Tesseract 5.3, ffmpeg 5.1, Whisper `small` embutido, Python 3.14), os 33 testes passam dentro dela, o Whisper roda offline como usuário `python-app` e o ffmpeg lê um vídeo fictício. `av` foi fixado em 16.1.0 porque a 19.x quebra o faster-whisper 1.2.1 (`metadata_errors`). Não verificado: o fluxo real com a Meta, tempo do Whisper em fala real, compose completo e a VPS. Testes unitários usam ferramentas falsas, exceto OCR (real).
- Medir o tempo do Whisper `small` em 2 vCPU. Áudio longo pode cair em `FALHOU / TEMPO_ESGOTADO` (reprocessar não resolve se for sempre longo).
- A tarefa em segundo plano de vídeo pode ocupar a vaga por até 30 min; uma tarefa nova espera.
- Memória: `mem_limit: 2g` no Python; Whisper `small` int8 usa cerca de 1 GB mais o ffmpeg. Ajustar conforme medição.
- Migração e permissões só rodam no deploy; `docker/postgres` inicial não foi alterado (o `GRANT` vai na migração).
- Sem antivírus (decisão do usuário). Texto extraído é exibido como texto puro.

# Parte 5: chat web, OpenAI no WF-06, RAG com geração (17/12/2026)

## O que foi feito por história

| História | Estado | Resumo |
|---|---|---|
| F-19 PDF sem acentos quebrados | Feita | `backend-python/ingestao/extrair.py`: `pypdf`, depois `pdftotext -enc UTF-8` (poppler), depois OCR (`pdftoppm` + Tesseract `por+eng`, até 40 páginas). Cada resultado passa por `texto_legivel` (proporção de CJK, U+FFFD, uso privado, controle e mojibake `Ã§` acima de 1% reprova). Só texto aprovado é indexado; senão `ErroIngestao` com motivo legível. PDF bom não chama poppler nem OCR. `poppler-utils` entrou no `Dockerfile`. Aviso "Confira os trechos extraídos depois do cadastro" na tela do acervo. Reindexação pela rota existente `POST /documentos/:id/reindexar` (a persistência já troca os trechos antigos pelos novos). |
| F-20 WF-02 gera resposta | Feita | `buscar-trechos` com `limite: 5`; novo nó "Gerar resposta" chama `POST /chatbot/ferramentas/responder-duvida`. O backend (`IaService.responderDuvida`) manda à OpenAI só a pergunta mascarada e os trechos; exige JSON `{encontrou, resposta, fontes[]}`; sem base devolve "Não encontrei base..." com o Fale Cidadão; a fonte (título) é montada no código, não pelo modelo; resposta com "apto/inapto" é descartada. Sem chave, erro, tempo ou sem trecho: `{ok:false}` e o WF-02 usa o trecho cru de antes. Contrato `mensagem`/`fontes` igual. Prompt trata pergunta e trechos como dado. |
| F-21 Registro de uso | Feita | Tabela `operacao."UsoOpenAi"` (migração `20261220000000_uso_openai`, também no `docker/deploy-vps.sh`): data, canal, workflow, etapa, modelo, tokens, custo estimado, duração, sucesso, código curto de erro, versão do prompt. Preço e modelo em `OPENAI_MODELO`, `OPENAI_PRECO_ENTRADA`, `OPENAI_PRECO_SAIDA`. Falha de gravação só loga o nome do erro. Sem limite nem teto. |
| F-22 OpenAI no WF-06 | Feita | Ferramenta `POST /chatbot/ferramentas/classificar`. No WF-06, só quando as regras não entendem (`precisa_ia`), no passo `assunto` ou `mais`, depois do aviso inicial, o nó chama a ferramenta e volta ao "Aplicar regras" com o resultado (nó "Voltar às regras?"). O resultado é validado (cenário e tipo só das listas; nunca Denúncia). Texto com cara de denúncia (`PARECE_DENUNCIA`) vai direto ao tipo Denúncia, sem OpenAI. Falha, sem chave ou resposta fora do esquema: aviso simples e menu numerado (passo `menu`, agora aceito em `orquestracao.ts`). Urgência, "cancelar" e "menu" nunca chamam a OpenAI. O aviso inicial agora cita o provedor externo. Canal (`WHATSAPP`/`WEB`) vai no pedido ao WF-06. |
| F-23 Chat web | Feita | Backend: `WebController` (`/chatbot/web/mensagem`, `estado`, `apagar`, `minuta`), protegido por `ChatbotGuard`; chama `ConversaService.responder(..., {web:true})`, o mesmo ponto do WhatsApp (as duas chamadas ao n8n foram extraídas para `fluxo-n8n.ts`). Pergunta de telefone vira "Qual telefone com DDD? Por exemplo: 65 99999-0000." e nunca oferece o número do WhatsApp. Frontend: página `/atendimento/conversa` (`conversa-web.tsx`, `guardado.ts`) com `sessionStorage` por aba, 10 min, recarregar reabre, aviso de encerramento, "Apagar esta conversa", texto sempre como texto. Rotas do Next em `app/api/conversa/*` guardam `NODE_API_URL` e `CHATBOT_API_TOKEN` (adicionado ao serviço `frontend` no `compose.yaml`); o navegador não vê token nem chave do n8n. UUID v4 validado no Next e no Nest. |
| F-24 Consulta de protocolo no web | Feita | `ConversaService.consultarNoWeb`: só pelo protocolo (qualquer protocolo existente), resposta só com "Situação" (e o veredito da triagem quando já publicado), sem texto da resposta, nome, telefone, relato ou anexos. Formato inválido, inexistente e denúncia sem decisão têm a mesma frase. Limite de 10 consultas em 10 min **por sessão** (sem limite por IP, decisão do usuário). Verificação do protocolo: `MT-` + 12 caracteres de `randomBytes` em base 32 (`gerarProtocolo`, `prisma-processo.repository.ts`), **não é sequencial**; nada foi trocado. O WhatsApp segue como antes (só protocolos da própria sessão). O WF-06 passa `canal` à ferramenta `consultar`. |
| F-25 Minuta | Feita | "comprovante" virou "minuta" em código, PDF, rotas, testes e docs novos: `minuta.ts`, `minuta.py`, `POST /minuta` do Python, chave Redis `chatbot:wa:minuta:*`, nome do arquivo `minuta-<protocolo>.pdf`, título "Minuta de triagem". O PDF diz que não é decisão e que o gestor decide apto ou inapto, e traz o prazo em dias úteis. No web: botão "Baixar minuta" (`GET /chatbot/web/minuta?sessao=`), gerada em memória, disponível por 5 min só para a sessão que registrou; manifestação e denúncia não geram minuta. Resta "comprovante" apenas em `docs/` antigos (qa.md, backlog, requisitos, implementacao anteriores, `docs/rag/inventario-fontes.md`), que são registro histórico. |
| F-26 Relatório de uso | Feita (SQL) | Consultas em `docs/uso-openai.md` (por dia e canal, por workflow/etapa/modelo, erros, pico). Sem tela. |
| F-27 Anexos pelo web | Não feita | Não coube. O texto de ciência no web diz que fotos, áudios e vídeos ainda não são aceitos neste canal (`TEXTO_ANEXOS_WEB`). |

### Correções do QA da Parte 4

- **M-1** (`whatsapp.controller.ts`, `conversa.service.ts`): depois do download, `conciliarAnexo(sessaoRef, inicio)` toma a trava e, se a coleta acabou nesse meio tempo, liga o anexo ao item registrado depois do início do download (`registrado.em >= inicio`) ou o descarta. Sem trava durante o download (que pode levar 60 s).
- **M-2** (`midia/processar.py`, `midia/worker.py`): `retomar_segundo_plano` roda uma vez ao iniciar o consumidor (único) e volta `EM_SEGUNDO_PLANO` para `TEMPO_ESGOTADO`, o que o devolve à fila de segundo plano.
- **M-3** (`anexo.service.ts`, `anexo.controller.ts`): `GET /painel/itens/:id/anexos` grava `AcessoAnexo` com ação `VER_TEXTO` quando devolve texto extraído, no máximo uma vez a cada 10 min por usuário e anexo (a tela consulta a lista sozinha enquanto processa).
- **B-5**: `anexos.tsx` revoga a URL do blob 30 s depois do clique.

## Arquivos principais

- Backend: `src/modules/ia/` (`ia.service.ts`, `uso-openai.service.ts`, `mascarar.ts`, `ia.module.ts`, spec), `chatbot/web.controller.ts`, `chatbot/fluxo-n8n.ts`, `chatbot/minuta.ts`, `chatbot/ferramentas.controller.ts`, `chatbot/conversa.service.ts`, `chatbot/orquestracao.ts`, `chatbot/whatsapp.controller.ts`, `item/` (consulta sem sessão), `anexo/`, `config/env.schema.ts`, `prisma/schema.prisma` e migração `20261220000000_uso_openai`.
- n8n: `WF-02.json` (nó "Gerar resposta"), `WF-06.json` (IA, `Voltar às regras?`, aviso, canal), `n8n/README.md`.
- Python: `ingestao/extrair.py`, `minuta.py`, `midia/`, `Dockerfile`, testes.
- Frontend: `app/(acesso_cidadao)/atendimento/conversa/`, `app/api/conversa/`, `app/(acesso_gestor)/acervo/formulario.tsx`, `manifestacoes/[id]/anexos.tsx`, links na home e no chat antigo.
- Infra: `compose.yaml` (`OPENAI_MODELO`, preços, `CHATBOT_API_TOKEN` no frontend), `.env.example`, `docker/deploy-vps.sh`.
- Docs: `docs/decisoes.md` (OpenAI no WF-06), `docs/uso-openai.md`.

## Decisões técnicas

- **A OpenAI é chamada pelo backend, não por um nó do n8n.** O WF-06 e o WF-02 decidem quando (orquestração) e chamam ferramentas do NestJS. Motivo: a chave fica num só lugar, o registro de uso (F-21), a máscara, o esquema de saída e a versão do prompt ficam em TypeScript testável, e não é preciso credencial nova no n8n. A "OpenAI orquestrando" do pedido foi lida como "n8n orquestra, OpenAI classifica e redige".
- **Classificação só do texto livre do começo da conversa**, e só quando as regras fixas não entendem. Manifestação e relato coletados depois não vão à OpenAI (menos exposição que o permitido). O WF-02 manda à OpenAI a pergunta já mascarada pelo WF-01 (e mascara de novo no backend) e os trechos públicos do acervo.
- Mascaramento em `mascarar.ts` com as mesmas duas expressões do WF-01.
- Esquema da classificação em `classificacaoSchema` (zod): é o "dicionário de resposta" do RF10 para a IA. Versões de prompt: `classificar-v1`, `responder-v1` (RF12, gravadas em F-21).
- Web: `destino` vazio e opção `{web:true}`; o estado e a trava são os do WhatsApp. O telefone do web vem do passo `telefone` com `recusouNumero: true` (já existia), então não há campo novo no estado.
- Timeouts: OpenAI 6 s; chamada de dúvida (WF-01 + acervo + geração) 20 s; orquestração 12 s. O aviso "Recebi sua mensagem" do WhatsApp (7 s) continua.
- O chat novo está em `/atendimento/conversa`. `/atendimento` (trilha anônima e formulário do CEAF) **não foi removido**, como pedido; a home aponta o botão principal para a conversa e o chat antigo ganhou o link "Conversa".

## Divergências do backlog

- A consulta no web mostra só a situação, sem o texto da resposta aprovada (o backlog F-24 admitia o texto; o usuário pediu "só a situação, sem dados pessoais").
- F-24: sem limite por IP (o backlog sugeria 10 em 10 min por IP; o usuário disse "sem limite por IP"). Só por sessão, que se burla trocando o UUID.
- A mensagem de telefone no web é "Qual telefone com DDD? Por exemplo: 65 99999-0000." (um texto só).
- Campos extraídos pela OpenAI: só assunto, cenário e tipo de manifestação. Município e relato continuam sendo perguntados (mais simples e menos dado ao provedor).
- Mensagem espontânea de encerramento por inatividade não existe no web; o chat avisa ao reabrir ou ao enviar depois de 10 min (cronômetro no navegador, o servidor descarta pela mesma regra).
- A minuta no web fica 5 min (TTL do Redis) e pode ser baixada de novo nesse prazo.
- "Aposentadoria" da trilha anônima e do CEAF: mantidas.

## Como testar manualmente

1. Aplicar a migração (`deploy-vps.sh` já faz) e subir o compose. `OPENAI_API_KEY` precisa estar no backend.
2. PDF: cadastrar no acervo um PDF gerado por "Imprimir, Salvar como PDF" do navegador com "terapêutica". O trecho deve sair legível (conferir em Acervo, ficha do documento). Documento antigo quebrado: reindexar.
3. WF-02: no WhatsApp ou web, com acervo carregado, perguntar algo coberto: resposta curta com "Fonte: título". Sem `OPENAI_API_KEY`: trecho cru com "Fonte".
4. WF-06: mandar "oi", depois "o posto me tratou mal ontem". Primeira resposta traz o aviso do provedor externo. Depois, `SELECT * FROM operacao."UsoOpenAi" ORDER BY em DESC` mostra a chamada sem conteúdo. "quero denunciar um desvio" não gera linha de uso.
5. Web: abrir `/atendimento/conversa`, "preciso de uma consulta com ortopedista", seguir até o resumo (a pergunta é "Qual telefone com DDD?"), confirmar, "Baixar minuta". Recarregar antes de 10 min mantém a conversa. "Apagar esta conversa" limpa. Consultar protocolo: "consultar protocolo" e o número.
6. Re-importar os workflows (`n8n/workflows`) no n8n da VPS: WF-02 e WF-06 mudaram.

## Resultados dos comandos

- Backend: `npx tsc --noEmit` ok; `npm run lint` sem avisos; `npm test` 297 passaram (2 xfail esperados); `npm run test:e2e` 56 passaram. Antes da suíte, `prisma generate` (rodado) regenerou o cliente com `UsoOpenAi`.
- Python (venv local, sem Whisper): `pytest tests` 40 passaram; `ruff check` só com 2 avisos antigos de estilo. As suítes de OCR real e `pdftotext` real rodaram com Tesseract e poppler da máquina.
- Frontend: `npx eslint app` sem avisos; `npx tsc --noEmit` só os 2 erros antigos (`informativos` e `solicitacoes` layouts). `npm test` não roda aqui (Node sem `--experimental-strip-types`, igual antes); o teste novo `tests/conversa-guardado.test.mjs` foi validado compilando `guardado.ts` à parte (3 passaram).

## Pendências e riscos

- Não testei com a OpenAI real, com o n8n real nem com a Meta. Testes usam `fetch` simulado e rodam o JavaScript dos nós do WF-06 e WF-02 contra o serviço. É preciso reimportar os workflows e testar o fluxo na VPS.
- Imagem do Python precisa ser reconstruída (poppler). Não construí a imagem Docker nesta rodada.
- Sem PDF real quebrado para reproduzir "terap锚utica": o teste simula a falha do `pypdf` e confere a cascata. Vale testar com o PDF do relato.
- Sem limite por IP, sem teto de gasto e sem CAPTCHA (decisões do usuário, R-20 do backlog): qualquer pessoa pode gerar custo na OpenAI pelo `/atendimento/conversa`. Só o limite por sessão (30 mensagens em 10 min, 3 registros por dia) vale e se burla trocando o UUID. Reavaliar com `docs/uso-openai.md`.
- `PARECE_DENUNCIA` é uma lista de palavras: uma denúncia sem essas palavras, escrita como primeira mensagem, pode ir mascarada à OpenAI para classificar. O aviso inicial diz o que vai ao provedor.
- Lacunas do backlog que continuam abertas e que o PO deve decidir: RF02 (PDF, DOCX etc. enviados pelo cidadão), RF07 (painéis no Superset), RF08 (minuta gerencial do gestor), RF10 formal, RF11 (PEAS). O RF10 está parcialmente atendido pelo esquema da classificação.
- F-27 (anexos no web) fica para outra rodada. A trilha anônima e o formulário do CEAF seguem ativos; falta o QA validar se o chat novo cobre C-01, C-04, C-05, C-06, C-08, C-10 e C-11 antes de remover.
- O erro `ENCERRADO` mostrado no web depende do relógio do navegador.

## Parte 5: correções depois do QA (17/12/2026)

- **A-1 (denúncia e OpenAI):** o WF-06 só manda à OpenAI texto de até 120 caracteres (`LIMITE_IA`; a ferramenta `classificar` também recusa mais que isso). Texto mais longo cai no menu sem IA. A lista `PARECE_DENUNCIA` foi ampliada (cobra, extorsão, ameaça, maus-tratos, discriminação, esquema, vende, etc.) e passou a valer também no passo `duvida`: texto com cara de denúncia não segue para a resposta gerada, e sim para a confirmação do tipo Denúncia. O aviso inicial (WF-06 e `conversa-web.tsx`) agora diz só o que é verdade: mensagens curtas não reconhecidas e perguntas sobre serviços vão à OpenAI, sem e-mails nem números longos, e quem diz "denúncia" tem o relato fora da IA. Risco que fica: denúncia curta sem nenhuma palavra da lista, na 2ª mensagem, ainda pode ser classificada pela OpenAI.
- **A-2 (consulta web):** `consultar` do repositório devolve também `tipo`; denúncia sem resposta publicada responde com a mesma frase de protocolo inexistente.
- **Consulta sem limite (decisão do usuário):** removido o limite de 10 consultas em 10 min por sessão da F-24. Continua só a situação, protocolo imprevisível e formato validado antes do banco. Substitui o que a tabela da Parte 5 dizia sobre limite por sessão.
- **M-1:** a partir da 32ª mensagem em 10 min o web recebe o aviso de limite em vez de resposta vazia (o WhatsApp mantém o aviso único).
- **M-2:** `texto_legivel` também reprova texto com proporção de vogais fora de 30% a 65% (a partir de 20 letras; textos curtos não são reprovados). O `\f` do `pdftotext` virou quebra de parágrafo e não conta como caractere estranho.
- **Baixos:** resposta da OpenAI fora do esquema agora grava `sucesso=false` com `RESPOSTA_INVALIDA`; novo `backend-python/requirements-dev.txt` (pytest e ruff).
- **Testes:** `qa-parte5.spec.ts` sem `it.fails`; novos testes de texto longo e do limite no web.
- **Resultados:** backend `tsc` ok, `lint` sem avisos, `vitest` 304 passaram (2 xfail esperados); Python `pytest` 40 passaram.

## Deploy sem build na VPS (GHCR)

Medições locais do `backend-python` sem cache (legacy builder): total 147 s; apt (Tesseract, poppler, ffmpeg) ~45 s; pip ~40 s (todas as dependências têm wheel, incluindo `av` e Pillow, sem compilação); download do modelo Whisper `base` ~12 s. Imagem 1,89 GB, 542 MB com `gzip -1`. Causa da explosão: o envio por `docker save | ssh` a ~0,5 MB/s (backend-node 13 min, backend-python acima de 15 min); o build no runner leva ~6 min.

- `deploy-develop.yml`: job `construir` publica no GHCR com `buildx bake` e cache de registro por serviço, em paralelo a `validar`; `implantar` faz pull só das imagens ausentes via SSH, com token por stdin e `DOCKER_CONFIG` temporário. Build de `validar` só fora de develop. Timeouts: job 25 min, passo 20 min, 10 min por pull.
- `compose-deploy.py <sha> <prefixo>`: tag `ghcr.io/<dono>/<repo>/<serviço>:<sha>`; `deploy-vps.sh` recebe o prefixo, confere as imagens, mantém migrations, rollback e limpeza (nunca volumes).
- Python: `mem_limit: 1g`, Whisper `base` (`WHISPER_MODELO`). Divisão leve/pesado não feita: com o registro, o cache de camadas já faz o pull das camadas pesadas só uma vez.
- Verificado: `compose config`, `compose-deploy.py`, `bash -n`, parse YAML. buildx, actionlint e shellcheck indisponíveis localmente; o fluxo de bake e pull só valida no CI.

## Unificação da geração do RAG

- O WF-02 chama uma única ferramenta de geração em `POST /chatbot/ferramentas/responder`. A busca pgvector continua no `RagService`. A rota reaproveita a classificação de serviço quando recebe `OUTROS`, a pergunta anterior para continuação e até cinco trechos de documentos ativos e vigentes.
- A redação deve citar os trechos escolhidos no JSON de saída. O backend valida comprimento, referências, URLs e termos proibidos, incluindo títulos. O WF-02 acrescenta `Fonte:` e orienta o canal oficial em caso de ausência de evidência, chave ou resposta válida. Os dois endpoints do acervo devolvem JSON ASCII para evitar caracteres corrompidos no n8n.
- A triagem local trata relatos e coleta de denúncia antes das ferramentas. A entrada externa fica restrita a consultas com forma e vocabulário administrativos. Perguntas fora desse vocabulário podem precisar ser reformuladas ou enviadas ao canal oficial. Os filtros de saída se somam às instruções do modelo. A cobertura é a dos cenários automatizados e de homologação.
- A geração e a classificação de serviço registram canal, etapa, modelo, tokens, custo, duração, status e versão do prompt em `UsoOpenAi`. A vetorização de consulta também tem registro de uso. A tabela e os logs ficam sem pergunta, resposta, telefone e protocolo. Valores padrão e data de desligamento do modelo estão em [uso-openai.md](uso-openai.md).
- A fachada registra orientações no painel de modo idempotente, inclusive turnos consecutivos com o mesmo desfecho. O Web usa a categoria de canal existente `PORTAL` e o WhatsApp usa `CHATBOT`, preservando a compatibilidade com os dados históricos e o rollback. O recebimento do chatbot e o uso da OpenAI preservam o canal original.
- A tela de auditoria exibe motivo e ferramentas. O chat antigo preserva o texto digitado quando ocorre erro no envio. O Superset usa a paleta SIMT. A documentação de deploy preserva o fluxo das imagens pelo GHCR.

### Etapa 4 do plano do Daniel · RF05

O painel Informativos contabiliza a orientação sem evidência quando existe um vínculo operacional do serviço. O evento de auditoria da consulta fica disponível como encaminhado, e o cidadão recebe a indicação do canal oficial. O painel exibe um agregado por serviço e canal. A etapa 4 fica aberta para registrar a pergunta mascarada numa fila de revisão humana, com motivo e item acionável por servidor, inclusive com serviço ainda sem classificação. A etapa estará concluída quando o gestor puder abrir o item individual e o cidadão receber a confirmação de que a dúvida foi encaminhada. [Plano do Daniel](plano-daniel.md)

### Validação

Execute tipos, lint, testes unitários, e2e e integração no backend, `next build` no frontend e `docker compose config` com valores fictícios. Para conferir no n8n isolado, reimporte WF-01, WF-02 e WF-06, reaplique o schema com WF-05 e envie uma consulta administrativa fictícia nos dois canais. Verifique a fonte, o acento em “terapêutica”, o fallback sem acervo e a gravação de metadados em `UsoOpenAi`. [Parecer de QA](qa.md)

Na validação do desenvolvimento, tipos e lint passaram. O backend teve 346 testes unitários aprovados e dois marcados como falhas esperadas da Parte 3, 59 e2e e 46 de integração. Uma rodada anterior teve falha intermitente no teste preexistente de expiração exata do token de recuperação de senha. A repetição integral passou. O `next build` gerou 32 páginas, e o Compose validou com valores fictícios.

## Merge da develop (RF10 dicionário) em feat/unifica-rag (17/12/2026)

- Mesclado `origin/develop` (d4c0c8f) em `feat/unifica-rag` (a9a251c). Sem marcadores de conflito.
- Coerência conferida: `schema.prisma`, migrations `20261221000000_dicionario_resposta` e `20261222000000_complemento_rf10`, client Prisma regenerado sem diferença. `ferramentas.controller.ts`, `WF-02.json` e `wf02.n8n.spec.ts` seguem o plano: `buscar-trechos` do Felipe, rota `responder` da Beatriz, sem `responder-duvida` (só o teste e2e que confirma 404), `UsoOpenAi`, limite de 5 trechos e trava apto/inapto preservados.
- Nada novo de escopo; a fila humana RF05 não foi tocada.
- Checks: backend `tsc --noEmit` ok; `npm run lint` sem achados; `npm test` 371 passados (2 expected fail); `npm run test:e2e` 61 passados; integração `operacao`, `rag` e `seed` 50 passados em PostgreSQL/Redis descartáveis (removidos). `recuperacao-senha.integration` não rodou (exige SMTP/Mailpit). Frontend: `tsc` ok, `eslint` ok, `next build` ok. `npm test` do frontend falha por limitação do Node local (`ERR_NO_TYPESCRIPT`), sem relação com o merge.
- Pendências: homologação real com OpenAI e WhatsApp de teste (etapa F do plano); etapas D/E/F/G do plano seguem conforme o estado da branch; sem push, sem deploy.

## Merge de origin/develop (1492634) em feat/unifica-rag

- Conflitos em `ferramentas.controller.ts`, `wf02.n8n.spec.ts`, `ia.service.ts`, `ia.service.spec.ts` e `WF-02.json`: ficou o lado da `feat/unifica-rag` (`buscar-trechos` do Felipe + `responder` da Beatriz). `responder-duvida`, `IaService.responderDuvida` e o nó "Gerar resposta" não voltaram.
- Origem por trecho: `RespostaService` devolve `local` (página, aba, tabela, parágrafo, linha) em cada fonte, e o WF-02 exibe "Fonte: Título (Página 3)". Teste novo em `resposta.service.spec.ts`.
- Migrations em ordem: `20261220000000_uso_openai`, `20261221000000_dicionario_resposta`, `20261222000000_complemento_rf10`, `20261223000000_job_ingestao`. `docker/deploy-vps.sh` (vindo da develop) aplica as quatro, nessa ordem.
- Cliente Prisma gerado e versionado foi regenerado.
- Checks: backend `tsc` ok, lint sem achados, 374 unitários, 61 e2e, integração `operacao`/`rag`/`seed` 50 passados (PostgreSQL com pgvector e Redis descartáveis, removidos); `recuperacao-senha.integration` não rodou (exige SMTP/Mailpit). Frontend `tsc`, `eslint` e `next build` ok.
- Pendência: homologação com OpenAI real e WhatsApp de teste; sem push, merge na develop nem deploy.

## Parte 7: chat web em Streamlit (F-43 a F-51, 17/12/2026)

### O que foi entregue

- **F-43 e F-44:** serviço `chat-streamlit` (Streamlit 1.52.2, Python 3.14) em `/chat/`, repassado pelo Next.js (`rewrites`, websocket incluso), embutido por iframe em `/atendimento/conversa`; `frame-ancestors 'self'` no próprio Streamlit e `frame-src 'self'` só nesta página; healthcheck, `depends_on` do backend, reinício automático e limites. A tela só chama `/chatbot/web/*` pela rede interna, com o token só no servidor do Streamlit. Texto, reenvio idempotente (mesmo `mensagem`), "Digitando...", "Apagar esta conversa" e "Baixar minuta".
- **F-46:** `X-Real-IP` do proxy, validado como IP no Streamlit e repassado como `X-Cidadao-IP`; o backend só o aceita de faixa privada (teste com cabeçalho forjado). Há limite folgado por IP (150 mensagens em 10 min, hash no Redis, urgência nunca barrada), sinalizado ao PO em `docs/decisoes.md`.
- **F-45:** histórico no `localStorage` por um componente HTML dentro do iframe (só texto, 30 mensagens, UUID, batida de 30 s, descarte após 15 min sem batida); navegador sem armazenamento recebe aviso.
- **F-47 e F-48:** inferência de serviço, desempate, resumo curto e menu nos dois canais, no WF-06 e em `conversa.ts`, com teste de paridade WhatsApp x web.
- **F-49:** `POST /chatbot/web/anexo` (corpo cru, teto de 50 MB lido aos poucos), mesmo fluxo do WhatsApp; no histórico só "Anexo enviado".
- **F-50:** removidos `/api/conversa*`, `conversa-web.tsx`, `guardado.ts` e o teste do guardado; não sobrou `sessionStorage` de conversa (os restantes são do token do gestor).
- **F-51 (esta rodada):** `memswap_limit: 400m` e `pids_limit: 200` no `chat-streamlit` (além de `mem_limit: 400m` e `cpus: 0.5`), script de carga `chat-streamlit/tests/carga.py` e a seção de capacidade em `docs/deploy-vps.md`.

### Auditoria contra o backlog

Conferido contra os critérios de F-43 a F-50: sem lacuna de código encontrada, exceto:

1. **5 minutos de duração no anexo web (F-49) não é checada na entrada.** Hoje só valem os 50 MB (conferidos no `Content-Length` e durante a leitura) e os prazos de processamento do worker (3 min imagem, 15 min áudio e vídeo); o comentário de `web.controller.ts` diz que a duração "fica com o worker", mas o worker não recusa por duração. Não corrigido aqui por tocar `backend-python/midia` e `anexo`, que estavam em edição paralela (áudio); o `ferramentas.duracao` que apareceu nessa edição serve de base.
2. **Medição de memória no contêiner** não foi possível (sem acesso ao Docker nesta máquina): ver abaixo.
3. **F-52 (QA em navegador real, proxy real, celular 375 px)** continua pendente; `AppTest` e o script de carga não substituem.

### Medição de memória (F-51)

Processo `python servidor.py` local (venv com `streamlit==1.52.2` e `requests==2.34.2`, Python 3.14.6, configuração do repositório), RSS lido em `/proc`, sessões abertas por websocket com `chat-streamlit/tests/carga.py`:

| Situação | RSS |
| --- | --- |
| Recém-iniciado, sem sessão | ~56 MB |
| Após a primeira sessão rodar o script | ~95 MB |
| 10 sessões simultâneas rodando o script | ~95 MB (sem crescimento visível) |
| Mais um upload de 45 MB (HTTP 204) | ~140 MB |
| Mais um upload de 49 MB (total 94 MB enviados) | ~189 MB (continuou ~193 MB depois de 1 min: o arquivo fica na memória do servidor e o alocador não devolve tudo) |

Leitura: 10 conversas de texto cabem folgadas na meta de ~300 MB. Um upload de 50 MB soma cerca de +50 MB retidos, e o envio ao backend copia o conteúdo mais uma vez (`getvalue`), o que dá um pico estimado (não medido de ponta a ponta) de ~200 a 250 MB com um upload, abaixo dos 400 MB. Vários uploads grandes simultâneos podem encostar no limite e reiniciar só o Streamlit. Esta medição é de processo, não de contêiner (a imagem Docker não foi construída por falta de acesso ao daemon); refazer na VPS.

### Verificação desta rodada

- Backend: `tsc --noEmit` só acusa `bcrypt` sem tipos em `test/*.ts` (dependência nativa não instalada neste ambiente), nenhum erro em `src/`; `npm run lint` sem achados; `npm test` 410 passados e 2 falhas esperadas; `npm run test:e2e` 61 passados. Os arquivos de áudio em edição paralela estavam no working tree nesse momento.
- Integração com Postgres e Redis descartáveis: **não executada** (sem acesso ao Docker, nem Postgres ou Redis locais).
- Frontend: depois de `npm ci --ignore-scripts` (faltavam `axios` e `@superset-ui/embedded-sdk` em `node_modules`), `tsc --noEmit`, `eslint .` e `npm run build` passaram. `npm test` do front falha porque o Node do ambiente não tem suporte a TypeScript (`--experimental-strip-types`).
- Chat Streamlit: `python -m unittest discover -s tests` 25 testes aprovados.

## Parte 8: áudio no chatbot (17/12/2026)

**QA do 92b3362 (A-01 a A-05):** `pedidoDeDenuncia` ancorado (só a frase de pedido); a OpenAI só refaz a transcrição se `consultaAdministrativa` do texto local; aviso sem prometer evidência fora de denúncia (`TEXTO_ANEXOS`, WF-06, backlog, `AVISO_AUDIO`, audio.md); `it.each` por passo usa o parâmetro; teste do WF-06 real com o pedido falado abrindo a coleta de denúncia; `it.fails` da QA viraram testes normais.

**Triagem local (pedido do usuário):** `AudioService.atender` lê todo áudio no Whisper local, retém relato de denúncia (nunca OpenAI, evidência), trata pedido curto (`pedidoDeDenuncia`) com o texto local e só no passo de dúvida refaz com a OpenAI (cai no texto local se falhar). Aviso de privacidade (`TEXTO_ANEXOS`, WF-06, backlog, `AVISO_AUDIO`) e docs atualizados (QA-P8-05). Testes em `audio.service.spec.ts` e `protecao-denuncia.spec.ts`.

**Correções do QA, ciclo 1:** QA-P8-01 (`motorDeAudio`: OpenAI só no passo de dúvida; testes por passo); QA-P8-02 (duração desconhecida recusada no áudio, `audio.py`, e no vídeo, `anexo.service`, que agora também recusa se o Python não responde; xfail removido); QA-P7-01 (aviso no log do backend na primeira mensagem sem `X-Cidadao-IP`, exigência em `docs/deploy-vps.md`); gravação que falhou não é reenviada (`file_id`); `max_completion_tokens` do modo JSON 500 para 900; `__pycache__` fora do índice e no `.gitignore`. QA-P7-02 e P7-04 seguem como estão.


- **Backend:** `audio.service`, `transcricao.service` (OpenAI), `backend-python/audio.py` (`/audio/duracao`, `/audio/transcrever`, `/midia/duracao`) e as specs já estavam no wip e passam; `POST /chatbot/web/audio`, áudio do WhatsApp, `motorDeAudio`, `env.schema`, `compose.yaml` e `.env.example` conferidos. 5 minutos checados na entrada: áudio (Python) e vídeo (`anexo.service`, F-49) nos dois canais.
- **Textos:** `TEXTO_ANEXOS`, `CIENCIA_DENUNCIA`, `AVISOS_ANEXO.denuncia` (`conversa.ts`, `anexo-avisos.ts`), WF-06 e `docs/backlog.md` dizem quando o áudio vai à OpenAI e que em denúncia nunca vai. Spec `conversa.n8n.spec.ts` garante paridade WF-06 x serviço.
- **n8n:** WF-06 (aviso) e WF-01 (tipos de áudio aceitos na normalização de teste: mp4, webm, wav). WF-02 não muda. Reimportar WF-01 e WF-06 no n8n.
- **Streamlit:** `cliente.enviar_audio`; `st.audio_input` em "Gravar um áudio" e anexo de áudio no chat vão a `/chatbot/web/audio`; mostra "Áudio: “texto entendido”" só se foi lido; `AVISO_AUDIO` na tela. Testes AppTest novos.
- **Docs:** `docs/audio.md`, `docs/decisoes.md`, `docs/retomada.md`.
- **Checks:** backend `tsc` ok, lint sem achados, `npm test` 456 passados (2 expected fail), e2e 61, integração `operacao`/`rag`/`seed` 50 passados (PostgreSQL pgvector e Redis descartáveis, removidos; `recuperacao-senha` exige SMTP e não rodou); backend-python pytest 58; chat-streamlit 30 testes; frontend `tsc`, `eslint`, `build` ok.
- **Pendências:** homologação real (OpenAI, WhatsApp, `st.audio_input` em navegador real com permissão de microfone); a espera do Streamlit pelo áudio local pode chegar a ~5,5 min.

## Integração gestor v1

Branch `integracao/gestor-v1` (a partir de `feat/chat-streamlit` 3251d22). Merges: B (minuta-preveredito), F (dicionario-agente), E (entrega-whatsapp-resposta), A (tabelas-status), C (minuta-front), D (deploy-master). A ordem real foi B, F, E, A, C, D (E antes de A/C por um deploy do merge interrompido por alterações locais em `docs/`; sem efeito no resultado).

Conflitos e ajustes:
- `prisma-chatbot.repository.ts`: imports de `OrientacaoRegistrada` (F) e `EstadoFinalEntrega` (E) mantidos juntos.
- `backend/src/generated/prisma`: conflitos em `class.ts` e `VersaoRespostaProcesso.ts` resolvidos regenerando o client (`prisma generate`).
- `docker/deploy-vps.sh`: acrescentadas `20261223000000_minuta_autor_origem` (coluna `origem`) e `20261223010000_preveredito_confirmacao` (coluna `vereditoConfirmado`), entre `job_ingestao` e `entrega_whatsapp`. As migrations são aditivas e idempotentes; reaplicadas duas vezes sem erro.
- `PUT itens/:id/texto` já aceita `LIMITE_MINUTA` (20.000); a minuta rica usa `PUT .../minuta` (até 4x). Nenhum `maxLength` de 3000 restante.
- `backend/test/entrega-whatsapp.integration.ts`: o helper de publicação agora confirma o veredito (`confirmarVeredito`) antes de aprovar, exigido pela regra da trilha B.

Verificação:
- backend: `tsc --noEmit` ok; `npm run lint` ok; unit 583 passed (2 expected fail); e2e 61 passed.
- integração (Postgres 17 + pgvector, Redis, Mailpit descartáveis em 25434/26384/21025/28025, removidos): 73 passed com `--no-file-parallelism`. Em paralelo, `entrega-whatsapp` falha porque `recuperacao-senha` faz `flushdb` no mesmo Redis (db 14); pendência de teste, não de produto.
- migrations aplicadas do zero (todas, em ordem) sem erro.
- frontend: `tsc` ok, `eslint` ok, `next build` ok; testes `node --test` 14 passed (Node 24 em container; o Node 22 local não tem strip-types).
- backend-python 58 passed, 2 skipped; chat-streamlit 31 passed; `python -m unittest docker/test_deploy_master.py` 11 ok.

Pendências: veredito de funcionamento só na VPS; isolar o Redis db de cada suíte de integração; testes manuais de WhatsApp/navegador não feitos aqui.

## Replay do atendimento: trilha backend (fase 1), branch `feat/replay-trilha`

Contrato, rotas, estados e exemplos: `docs/trilha-replay-backend.md`.

| História | Situação | Onde |
| --- | --- | --- |
| F-80 | Feita | Migration `20261227000000_trilha_atendimento` (`PassoAtendimento` com `chave` única e `UNIQUE(atendimentoRef, sequencia)`, `AtendimentoTrilha` como resumo para a lista, `SigiloAtendimento`), com `SET LOCAL ROLE ficdev_app_owner`, CHECKs de formato (sem texto livre) e índices. Módulo `backend/src/modules/trilha/**`. `registrarPasso` nunca lança e não espera o banco (fila por atendimento). |
| F-81 | Feita | `POST /v1/trilha/passos` com `ChatbotGuard`, esquema estrito (`passoSchema`), idempotente pela `chave`. Sequência assumida pelo servidor quando falta ou já existe. |
| F-82 | Feita | `sigilo: true` ou virada no turno: marca SIGILO e não grava; passos antigos ficam no banco, nunca saem na API. Denúncia antiga sem marca (`ConteudoProcesso.tipo`) também vira SIGILO na lista e no detalhe. |
| F-83 | Parcial | Modelo, tokens e custo no passo (só com `motor=OPENAI`, quatro juntos); soma no detalhe. Plumbing só da ferramenta `classificar` (`uso` na resposta e no WF-06). A geração do `responder` (RAG) ainda não devolve números: o passo `WF02.ACERVO` sai com `motor=OPENAI` sem tokens. `UsoOpenAi` intacto (teste de colunas). |
| F-84 | Feita | `TrilhaService.executarRetencao`: a cada 6 h, em lotes de 1000, passos com mais de 12 meses, passos de processo apagado, resumos sem passo e marcas SIGILO antigas. Só contagens no log. Sem rota de edição ou exclusão. |
| F-85 | Feita | `ConversaService` (turno, urgência, limite, contingência, dúvida, consulta, complemento, registro, encerramento por inatividade, apagar) e `trilha-conversa.ts`. Teste: resposta idêntica com trilha ligada, desligada e com o banco fora. |
| F-86 | Feita (mínimo) | Nós `Trilha <código>` em WF-01 a WF-06 (11 nós), sem saída, `onError: continueRegularOutput`, timeout 1,5 s. WF-01 aceita `atendimento_ref`. Teste lê os JSON. |
| F-87 | Feita | API só devolve códigos; `Cache-Control: no-store`; teste de integração varre as respostas por telefone, nome e relato. |
| F-88 | Feita | Migration `20261227010000_acesso_replay`; o detalhe grava servidor e data (também SIGILO); lista e catálogo não gravam. |
| F-89, F-90 | Feitas | `GET /painel/replay/atendimentos` e `/:ref` (COM_TRILHA, SEM_TRILHA, SIGILO), resumo por macroetapa, lacunas, `noRemovido`, trecho de até 500, `resumo.auditoria` lido de `EventoAuditoria`. |
| F-94 | Feita | `n8n/catalogo-nos.json` (63 nós, 111 ligações) e cópia `trilha/catalogo-nos.ts`; teste compara com os JSON dos workflows e as duas cópias. `GET /painel/replay/catalogo`. |
| F-97 | Não feita | Mapa acumulado (fase 3). `GET /painel/replay/mapa` não existe. Medição: lista com 1 milhão de passos em ~40 ms, então a migration `20261227020000_trilha_agregado` não foi criada. |

Arquivos principais: `backend/prisma/schema.prisma`, `backend/prisma/migrations/20261227000000_trilha_atendimento`, `20261227010000_acesso_replay`, `backend/src/modules/trilha/**`, `backend/src/modules/chatbot/{conversa.service,trilha-conversa,fluxo-n8n,orquestracao,ferramentas.controller,chatbot.module}.ts`, `backend/src/modules/ia/ia.service.ts`, `backend/src/config/env.schema.ts` (`TRILHA_ATIVA`), `n8n/workflows/WF-01..06.json`, `n8n/catalogo-nos.json`, `docker/deploy-vps.sh`, `.env.example`.

Decisões: um atendimento é uma coleta ou resposta pendente (ref no Redis, vence com a conversa); o ref não deriva do telefone nem da sessão; o `protocolo` (MT-...) liga o passo ao processo; `ocorridoEm` é sempre do servidor; mapa e `GET /painel/replay/mapa` ficam para a fase 3.

Como testar: `docs/trilha-replay-backend.md` (rotas) e, no backend, `npm test`, `npm run test:e2e`, `npm run test:integracao -- test/trilha.integration.ts` (com `TEST_POSTGRES_ADMIN_URL`, `TEST_POSTGRES_NODE_URL`, `TEST_REDIS_URL`). Reimportar WF-01 a WF-06 no n8n.

Pendências: tokens do `responder` (RAG); anexo recebido na trilha (`referencias`) ainda sem emissor; instrumentar passos do `encerrarInativos` no web só ocorre se a sessão ainda está no Redis; WF-05 só emite o nó de entrada; veredito só na VPS.

## Integração v2

Branch `integracao/v2`, criada a partir de `integracao/gestor-v1` (6d727bd). Merges, nesta ordem e sem conflitos: `fix/integracao-qa1` (0502281), `feat/replay-trilha` (c8b7896), `feat/replay-front` (9d355eb).

Ajustes de frontend (trilha C):
- `manifestacoes/[id]/detalhe.tsx`: a liberação com veredito confirmado envia a justificativa só se digitada (`|| undefined`); vale a dada na confirmação (decisoes.md, B5/B6). O texto de ajuda do campo foi atualizado.
- `manifestacoes/[id]/minuta.tsx`: aviso "Editar suspende a consulta do texto até nova aprovação." ao editar resposta já publicada (RESPONDIDO/APROVADO), antes de salvar.

Migrations: `docker/deploy-vps.sh` aplica todas em ordem cronológica, até 20261223000000 (job_ingestao e minuta_autor_origem), 20261223010000, 20261224000000, 20261227000000, 20261227010000. Verificado: `prisma migrate deploy` do zero; sequência do script (psql) do zero e reaplicada sem erro; as duas novas reexecutadas diretamente sem erro.

Resultados: backend tsc, oxlint, unit (661 ok, 2 expected fail) e e2e (70) verdes; integração com `--no-file-parallelism` 7 arquivos, 87 testes; frontend eslint, `next build` e tsc verdes; `node --test` 21/21 (rodado em node:24 via Docker, pois o node 22 do host não tem suporte a TypeScript); pytest backend-python 60 e chat-streamlit 31; `unittest docker/test_deploy_master.py` 11 ok; JSON WF-01..06 e catálogo válidos (jq) e `catalogo.workflows.spec` passa.

Pendências: M1 (consulta por protocolo) não implementada, aguarda decisão do usuário. Importação real dos WF no n8n não testada (só validação estrutural).

## Integração v3

Branch `integracao/v3`, criada de `integracao/v2` (7bc04db). Merges: `feat/aviso-manifestacao` (502dbc9: aviso WhatsApp de manifestação aprovada/reprovada, migration `20261228000000_entrega_manifestacao`) e `feat/deploy-master-ajuste` (5acf82a: padrão `MASTER_COMPOSE_PROJECT=ficdev-develop`, preservação do `.env.whatsapp`). Por decisão do usuário, tudo fica em dev; o material de deploy da master (workflow, doc, teste, seed estrito, `--completo`) permanece e será podado depois. `deploy-develop.yml` não foi alterado. O `deploy-master.yml` só implanta em push na master (PR roda só a validação). Todas as linhas `aplicar_migracao` seguem em ordem cronológica, a última é `20261228000000_entrega_manifestacao`.

Verificação (Node 24 via Docker; Postgres, Redis e Mailpit descartáveis em portas livres, já removidos):
- backend: tsc, oxlint (0 erros), unit 663 ok + 2 expected fail, e2e 70, integração `--no-file-parallelism` 7 arquivos/92 testes (inclui `migrate deploy` do zero com todas as migrations).
- frontend: `next build`, tsc, eslint verdes; `node --test` 21/21.
- pytest: backend-python 58 ok/2 skipped; chat-streamlit 31 ok (na imagem `chat-streamlit:teste`).
- `bash -n docker/deploy-vps.sh`, `unittest docker/test_deploy_master.py` 14 ok; JSON WF-01..06 e catálogo válidos (jq).
- Não testado: reaplicação do script de deploy via psql nesta rodada, SSH/VPS reais.
