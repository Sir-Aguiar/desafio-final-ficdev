# QA: Solicitação e Manifestação pelo WhatsApp

Data: 15/12/2026. Branch `feat/whatsapp-solicitacao-manifestacao`.

## Parecer: APROVADO

Revalidação da árvore mesclada com `origin/develop` (merge em andamento, sem commit), com o login JWT do `develop` e P-10 em `auth.service.ts`. Não há problema Crítico nem Alto introduzido por esta entrega.

Antes de publicar:

- Aplicar a migration `20261215230000_conteudo_processo` e conferir o catálogo. O deploy não faz isso.
- Não expor o frontend publicamente sem tratar o risco de `/gestor/whatsapp` (abaixo).
- Não rodar o seed em base acessível a outras pessoas: ele cria um gestor com senha pública.

## Resultado por tema

| Tema | Verificação executada | Resultado |
|---|---|---|
| Autorização | 33 rotas chamadas sem token | `/painel/itens`, `/catalogo`, `/acervo` e `/auth/me` retornam 401. Sem JWT: `/`, `/auth/login`, webhook (assinatura), `/v1` (guard próprio, 503 sem token configurado) e `/gestor/whatsapp` |
| JWT | HTTP | adulterado e `alg: none` 401; conta desativada 401; validade de 8 h |
| P-10 | HTTP, Redis e Chrome | 6ª tentativa 429, TTL 900 s, respostas idênticas para e-mail inexistente, variação de maiúsculas e espaços no mesmo contador, 30 em paralelo = 5 x 401 e 25 x 429, mensagem na tela |
| Conversa e dúvida | webhook real, Graph e n8n falsos | registro, reentrega (um item), consulta, urgência P-09 e dúvida sem regressão |
| N-1 | reinício e banco fora no meio da coleta, nos passos de relato e protocolo | **corrigido**: nada vai ao n8n; o cidadão é avisado e os dados são mantidos |
| A-1, M-2 | falha injetada | seguem corrigidos |
| A-2 | tabela ausente | segue corrigido: tudo vira dúvida, nenhum `Processo`, urgência continua respondendo |

## Deploy

`deploy-vps.sh` executado em uma HOME temporária, com o nome do projeto trocado para `qawa-deploy`.

| Passo | Resultado |
|---|---|
| Geração do `JWT_SECRET` | gerado; `.env` com permissão 600; uma segunda execução dessa parte não altera o arquivo |
| Build das quatro imagens do projeto (`postgres`, `backend-node`, `backend-python`, `frontend`) | ok |
| `up` completo pelo script | **não concluído**: faltou disco nesta máquina ao baixar a imagem do n8n |
| `up` manual de `postgres`, `redis-1`, `backend-node`, `frontend` | os quatro ficaram saudáveis, com o banco sem migrations |
| Estado da VPS (migrations antigas) | login 200; `/painel/itens` 500; anônimo 401 |
| `criar-gestor.js` dentro do contêiner | conta criada e login aceito (bcrypt funciona na imagem) |
| Migration nova pelo `psql` documentado | `/painel/itens` 200 sem reiniciar |

Não verificado: n8n e `backend-python` em execução, rollback do script, e a conversa do WhatsApp dentro da stack do deploy (sem credenciais).

O `.env` fica com a linha vazia `JWT_SECRET=` e a gerada no fim; a última vale.

## Problemas abertos

### Médio

#### M-5. "Sair" não invalida o token

Onde: `frontend/.../manifestacoes/sair.tsx` só apaga o token do navegador. O backend não tem revogação.

Reprodução (executada): entrar, guardar o `accessToken`, clicar em "Sair", chamar `GET /painel/itens` com o token.

Esperado (H-01): rotas protegidas voltam a ser recusadas. Obtido: 200 até expirar (8 h).

É o desenho do login do `develop`, escolhido pelo usuário. Exige que o token tenha vazado antes. Com "Lembrar de mim", ele fica em `localStorage`. O product-owner deve ajustar o critério ou pedir revogação.

### Baixo

| ID | Problema | Reprodução | Esperado / obtido |
|---|---|---|---|
| N-2 | Aprovar e salvar ao mesmo tempo aceita os dois | 25 rodadas concorrentes | CB-08 / em 24 os dois recebem 200. Nenhuma mostrou "Aprovado" com texto diferente do publicado |
| B-7 | Limites das frases de P-09 | `estou com muita falta de ar`; `vão me cortar o remédio` | Vira relato; o segundo recebe a mensagem do CVV. Conforme o backlog |
| B-8 | Terceiro pode bloquear a conta de um gestor | 5 senhas erradas | Pedido em P-10. Sem limite por origem |
| B-9 | Login leva a `/acervo`, não à fila de manifestações | Entrar | Vem do `develop` |
| B-10 | "Entrar com MT Login" e "Esqueci minha senha" são simulados | Tela de login (por leitura) | Informam sucesso sem fazer nada. Vêm do `develop`; P-05 excluía recuperação |
| B-1 | `cancelar.` com ponto não cancela | Passo do relato (rodada anterior) | Vira o relato |
| B-2 | Opção com rótulo é recusada | `1. Reclamação` (rodada anterior) | "Não entendi" |
| B-3 | Trocar a senha não encerra sessões | `criar-gestor` com o mesmo e-mail (por leitura) | Token antigo segue válido |
| B-4 | Item reprovado pode ser aprovado depois | Rodada anterior | Confirmar com o product-owner |
| B-5 | Minuta sem documentos com o seed padrão | Rodada anterior | Cadastrar requisitos antes da demonstração |
| B-6 | Links da auditoria simulada não abrem | `auditoria/acesso.ts` (por leitura) | Já consta nas pendências |

### Riscos vindos do `develop` (não contam no parecer)

- **Alto se o frontend for público:** `/gestor/whatsapp` é `@Public`. Sem sessão, `GET` retorna 200 e `POST conectar` e `apagar` chegam ao serviço (503 aqui por falta de configuração).
- O gestor de demonstração do seed (`ana@ses.mt.gov.br` / `senha-local`) entra onde o seed tiver sido executado (confirmado no banco descartável). Os vínculos de catálogo necessários são criados pelo mesmo seed: em base compartilhada, cadastre-os por outro meio ou troque a senha em seguida.
- `/api/node/api-json` expõe a documentação da API sem sessão.

## Comandos

| Comando | Resultado |
|---|---|
| Backend `prisma generate` | ok; cliente gerado idêntico |
| Backend `tsc --noEmit`, `npm run lint`, `npm run build` | sem erros |
| Backend `npm test` | 105 passaram |
| Backend `npm run test:e2e` | 15 passaram |
| Backend integração | 23 passaram (na cópia, com a URL do Redis apontada para o contêiner do QA) |
| Frontend `next build`, `tsc --noEmit` | sem erros |
| Frontend `npm run lint` | 0 erros, 2 avisos |
| Frontend testes | o projeto não tem script de testes |

## Como foi testado

PostgreSQL 17 com pgvector e Redis 7 descartáveis; backend compilado; `fetch` para Graph API e n8n substituído; frontend no deploy simulado, verificado no Chrome headless. Nenhum `.env` do repositório foi lido e nenhuma mensagem real saiu. Não houve commit, merge, push nem deploy, e o merge em andamento não foi tocado. Contêineres, volumes e imagens criados pelo QA foram removidos.

## Matriz de critérios

"Passou" significa verificado por execução nesta rodada, sobre a árvore mesclada, salvo indicação.

| Critério | Como foi verificado | Resultado |
|---|---|---|
| H-01 tela sem sessão vai ao login | Chrome em `/manifestacoes` no deploy simulado; token falso | passou |
| H-01 rota sem autenticação dá 401 | varredura anônima das 33 rotas; e2e; JWT adulterado e `alg: none` | passou |
| H-01 login correto e incorreto, mesma mensagem | `/auth/login` por HTTP e pelo proxy | passou (vai para `/acervo`, ver B-9) |
| H-01 sair recusa telas e rotas | Chrome e HTTP | telas: passou. Rotas: **falhou**, o token antigo continua aceito (M-5) |
| H-02 menu, ciência, cancelar, opção inválida | webhook | passou (ver B-1, B-2) |
| H-02 texto livre é dúvida | webhook com n8n falso | passou |
| H-02 mídia | `audio` no webhook | passou (`location` e `interactive` são ignorados) |
| H-02 urgência (P-09): frases, pontuação, todos os passos, dois grupos | webhook | passou (ver B-7) |
| P-09 critérios de aceite (188/192, 192/190 sem n8n, três relatos aceitos) | webhook | passou |
| P-09 sem a tabela nova | webhook | passou |
| H-01 P-10: sexta tentativa 429 mesmo com senha certa, 15 min | HTTP e TTL do Redis (900 s); expiração forçada | passou |
| H-01 P-10: e-mail inexistente com resposta idêntica | HTTP | passou (ignorado o `timestamp`) |
| H-01 P-10: 40 tentativas paralelas | 5 respostas 401, 35 respostas 429 | passou |
| H-01 P-10: mensagem de bloqueio na tela | Chrome | passou |
| H-02 número fora da lista | webhook | passou |
| H-03 coleta, confirmação, protocolo, mensagem | webhook | passou |
| H-03 limite de 500 | 501 letras e 500 emojis | passou |
| H-03 denúncia | webhook | passou |
| H-03 não confirmar não cria item | teste unitário existente | passou |
| H-03 reentrega | mesma `id` em série e em paralelo | passou |
| H-03 falha mantém os passos, sem item órfão | banco fora na confirmação; integração. A injeção por trigger é da rodada anterior (código não alterado) | passou |
| H-03 relato fora de logs e n8n | log do backend, corpo enviado ao n8n | passou. Histórico de um n8n real não verificado |
| H-04 lista e detalhe com o conteúdo enviado | HTTP e Chrome | passou |
| H-04 persiste após reiniciar | reinício do backend no deploy simulado (status 200) | passou |
| H-04 sem dados fictícios em memória | Chrome | passou |
| H-04 teclado | lista, detalhe e Aprovar com Tab e Enter | passou; leitor de tela não verificado |
| H-05 aprovar, registrar autor, data e versão | HTTP e banco | passou |
| H-05 vazio e sem justificativa recusados | HTTP (422) | passou |
| H-05 editar aprovado retira a aprovação | HTTP, com falha injetada nas duas etapas | passou |
| H-05 dois servidores | decisões em paralelo; aprovar contra salvar | passou para duas decisões; ver N-2 |
| H-06 situação, texto aprovado, sem justificativa | webhook | passou |
| H-06 outro número e inexistente iguais | webhook | passou |
| H-07 coleta, minuta, lista separada, decisão, consulta | webhook, HTTP, Chrome | passou (ver B-5) |
| H-08 descarte após 24 h | teste unitário existente; TTL de 48 h no Redis | passou; a expiração real não foi aguardada |
| CB-07 falha no envio após registrar | Graph falsa com 500 | passou: item no painel, reentrega não duplica |
| CA-07 reentrega | webhook | passou |
| CA-08 dúvida como antes | webhook, antes e depois da migration | passou com n8n falso |
| Webhook: assinatura e verify token | varredura (401 sem assinatura, 403 sem token) | passou |
| Conexão do WhatsApp | merge só acrescenta `@Public` em `whatsapp-gestor`; `GET /gestor/whatsapp` 200 e tela abre | passou na leitura; conectar com a Meta não verificado |
| Portal `/atendimento` | build | parcial: conversa do portal não verificada |
| RNF-06 resposta em até 8 s | só ambiente local com serviços falsos | não verificável |
| Envio real pelo WhatsApp, VPS | fora do permitido | não verificado |

## Testes do QA no repositório

`backend/src/modules/chatbot/conversa.qa.spec.ts` e `backend/src/modules/item/item.service.qa.spec.ts`, incluídos nos 105. Não há `it.fails` pendente.
