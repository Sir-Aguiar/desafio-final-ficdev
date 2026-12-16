# QA: Solicitação e Manifestação pelo WhatsApp

Data: 15/12/2026. Branch `feat/whatsapp-solicitacao-manifestacao`, mudanças não commitadas.

## Parecer: APROVADO

Revalidação sobre o estado final, com as correções de A-1, A-2, M-1 e M-2 e a entrega de P-09 e P-10. Não há problema Crítico nem Alto aberto.

Condições e ressalvas:

- A migration e o catálogo continuam sendo passos manuais. Sem eles, o registro e o painel não funcionam.
- Há um problema Médio novo (N-1), trazido pela correção de A-2. Recomendo corrigir antes de usar com cidadãos.
- O envio real pelo WhatsApp e a VPS não foram testados.

## Revalidação

| ID | Situação | Verificação executada |
|---|---|---|
| A-1 | Corrigido | Falha injetada na reabertura: texto antigo, "Aprovado", cidadão recebe o mesmo texto. Falha na gravação final: texto antigo, "Aguardando análise". Repetir o salvamento funciona |
| A-2 | Corrigido | Sem a migration, `menu`, `3`, `4`, protocolo e `cancelar` seguem como dúvida e nenhum `Processo` é criado. Depois da migration, o menu volta sem reiniciar. O painel segue com erro até a migration |
| M-1 | Corrigido | Falha no `INSERT` do conteúdo: `Processo`, `Atendimento`, movimentação e conteúdo sem alteração. Depois, confirmar em paralelo criou um item só. Texto com U+0000 registra; no painel retorna 400 |
| M-2 | Corrigido | Falha na consulta: o cidadão recebe aviso e o reenvio do protocolo funciona |
| M-3 | Corrigido (P-10) | Ver matriz |
| M-4 | Corrigido (P-09) | Ver matriz |

B-1 a B-6 não foram retestados e seguem abertos.

## Problemas abertos

### Médio

#### N-1. Relato vai para o n8n quando a checagem do schema falha (regressão da correção de A-2)

Onde: `item.service.ts`, `disponivel()` devolve `false` também quando o banco está fora. `conversa.service.ts`, `responder`, chama então `duvida()` com o texto do cidadão. O resultado positivo só fica em memória, então a janela reabre a cada reinício do backend.

Reprodução (executada duas vezes):

1. De um número de teste: `3`, `1`, `1`, `Sinop`. A coleta fica no passo do relato.
2. Reiniciar o backend (como em um deploy).
3. Deixar o banco indisponível: `ALTER ROLE ficdev_node NOLOGIN` e encerrar as conexões.
4. Enviar o relato.

Esperado: o relato não sai do backend; o cidadão recebe o resumo ou um aviso para tentar de novo (RNF-05).

Obtido: o relato é enviado ao webhook do n8n como `ORIENTAR`, e o cidadão recebe uma resposta do acervo. Sem o reinício (controle), o fluxo se comporta bem.

Por que Médio: exige reinício, banco fora e coleta em andamento ao mesmo tempo. Os cinco workflows estão configurados para não salvar execuções (por leitura). Não verifiquei se algum campo derivado do texto é persistido por eles. Contraria a decisão de que o relato não passa pelo n8n.

Sugestão: só cair para a dúvida quando a consulta confirmar que a tabela não existe, ou quando não houver coleta em andamento.

Teste: `conversa.qa.spec.ts`, `it.fails` "QA N-1".

### Baixo

| ID | Problema | Reprodução | Esperado / obtido |
|---|---|---|---|
| N-2 | Aprovar e salvar ao mesmo tempo aceita os dois | 30 rodadas de decisão e salvamento concorrentes | CB-08: o segundo é avisado / em parte das rodadas os dois recebem 200; em 6 o painel mostrou "Aguardando análise" com o `Processo` em `RESPONDIDO`. Nenhuma rodada mostrou "Aprovado" com texto diferente do publicado. O indicador pode contar como respondido |
| B-7 | Limites das frases fixas de P-09 (conforme o backlog; decisão do product-owner) | `estou com muita falta de ar`; `vão me cortar o remédio` | O primeiro vira relato, sem orientação. O segundo recebe a mensagem do CVV e perde a coleta |
| B-8 | Terceiro pode bloquear a conta de um servidor | 5 senhas erradas com o e-mail dele | É o comportamento pedido em P-10. Não há limite por origem |
| B-1 | `cancelar.` com ponto não cancela | No passo do relato, enviar `cancelar.` | Cancelar / vira o relato |
| B-2 | Opção com rótulo é recusada | Enviar `1. Reclamação` | Aceitar ou dar outro exemplo / "Não entendi" |
| B-3 | Trocar a senha não encerra sessões | Logar, rodar `criar-servidor` para o mesmo e-mail, usar o cookie antigo | 401 / 200 por até 8 h |
| B-4 | Item reprovado pode ser aprovado depois | Reprovar e depois aprovar o mesmo item | Confirmar com o product-owner (P-03) |
| B-5 | Minuta sem documentos com o seed padrão | Registrar solicitação logo após o seed | Cadastrar os requisitos antes da demonstração |
| B-6 | Links da auditoria simulada não abrem (por leitura) | `auditoria/acesso.ts:101` | Já consta nas pendências |

### Risco pré-existente, fora deste diff (não conta no parecer)

`/gestor/whatsapp`, `/acervo` e `/catalogo` seguem sem autenticação, e o rewrite `/api/node/:path*` os expõe pelo frontend. `GET /api/node/gestor/whatsapp` sem sessão retornou 200 na primeira rodada. A gravidade é alta se o frontend for público. Recomendo tratar antes de expor.

## Como foi testado

- Backend compilado (`dist/main.js`) com PostgreSQL 17 e pgvector 0.8.2 e Redis 7 em contêineres próprios (`qawa-*`), removidos ao final.
- Webhook real, com assinatura válida. `fetch` para a Graph API e o n8n foi substituído por um falso. Nenhuma mensagem real saiu.
- Frontend com `next build` e `next start`, verificado por HTTP e no Chrome headless.
- Builds e comandos rodaram em uma cópia sem arquivos `.env`. Nenhum `.env` foi lido pelo QA.
- Não houve commit, push nem deploy. Código de produção não foi alterado.

## Comandos (estado final)

| Comando | Resultado |
|---|---|
| Backend `prisma generate` | ok; cliente gerado idêntico ao do repositório |
| Backend `tsc --noEmit` | sem erros |
| Backend `npm run lint` | sem erros |
| Backend `npm test` | 104 passaram; com o teste de N-1, mais 1 falha esperada |
| Backend `npm run test:e2e` | 5 passaram |
| Backend `npm run build` | ok |
| Backend integração | 22 passaram (na cópia, com a URL do Redis apontada para o contêiner do QA) |
| Frontend `tsc --noEmit`, `npm run build` | sem erros |
| Frontend `npm run lint` | 0 erros, 2 avisos de `<img>` |
| Frontend testes | o projeto não tem script de testes |

## Matriz de critérios

"Passou" significa verificado por execução. As linhas de teclado, listagem, persistência, mídia, denúncia e conexão do WhatsApp vêm da primeira rodada; o código delas não mudou nas correções.

| Critério | Como foi verificado | Resultado |
|---|---|---|
| H-01 tela sem sessão vai ao login | Chrome em `/manifestacoes` | passou |
| H-01 rota sem autenticação dá 401 | e2e e HTTP nas rotas de itens | passou |
| H-01 login correto e incorreto, mesma mensagem | HTTP, e-mail certo e inexistente | passou |
| H-01 sair | HTTP (204, depois 401) e botão no Chrome, inclusive "voltar" | passou |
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
| H-03 falha mantém os passos, sem item órfão | webhook com falha injetada por trigger | passou |
| H-03 relato fora de logs, views e n8n | log do backend, corpo enviado ao n8n, `view_column_usage` | passou no caminho normal; o relato chega ao n8n no caso N-1. Histórico de um n8n real não verificado |
| H-04 lista e detalhe com o conteúdo enviado | HTTP e Chrome | passou |
| H-04 persiste após reiniciar | reinício do backend | passou |
| H-04 sem dados fictícios em memória | Chrome e leitura | passou |
| H-04 teclado | login, lista e detalhe só com Tab e Enter | passou; leitor de tela não verificado |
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
| Webhook: assinatura e verify token | HTTP sem assinatura (401) e token errado (403) | passou |
| Conexão do WhatsApp | diff não toca `whatsapp-gestor` nem `whatsapp-canal`; `GET /gestor/whatsapp` 200 direto e pelo frontend | passou na leitura de status; conectar com a Meta não verificado |
| Portal `/atendimento` | build e HTTP 200 | parcial: conversa do portal não verificada |
| RNF-06 resposta em até 8 s | só ambiente local com serviços falsos | não verificável |
| Envio real pelo WhatsApp, VPS | fora do permitido | não verificado |

## Testes adicionados

- `backend/src/modules/chatbot/conversa.qa.spec.ts`
- `backend/src/modules/item/item.service.qa.spec.ts`

O caso `it.fails` (N-1) passa enquanto o defeito existir. Após a correção, trocar por `it`.
