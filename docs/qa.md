# QA: dúvida pelo acervo (RAG) e PDF da triagem (16/12/2026)

Branch `feat/aptidao-cenarios`, commit `fef93a5` (inclui o merge de `origin/develop`, `263438a`).

## Parecer: APROVADO

Não há problema Crítico nem Alto aberto. O WF-02 rodou em um n8n real e o PDF foi gerado e entregue pelo fluxo completo, com envio à Meta simulado.

## Ambiente

n8n 2.42.5 real (o Compose usa 3.5.6, não verificado), com `typeVersion` do nó Postgres ajustado de 2.9 para 2.7 na cópia de teste. Backend compilado, PostgreSQL 16 com pgvector, Redis, `comprovante.py` real via uvicorn. Embeddings falsos via `OPENAI_BASE_URL` local. Meta (`/media` e `/messages`) simulada.

## Comandos

| Comando | Resultado |
|---|---|
| Backend `tsc --noEmit`, `nest build`, `build:seed` | passaram |
| Backend `vitest run` | 216 passaram, 2 falhas esperadas (`it.fails` do M-13) |
| Backend e2e | 49 passaram |
| Backend integração | 27 passaram, incluído o RAG. 1 falha só de ambiente (pgvector 0.8.7 local, teste espera 0.8.2). Recuperação de senha não rodou (7 pulados, falta Mailpit) |
| Backend lint | sem binário de ESLint no projeto; não executado |
| Python `unittest` | 16 passaram |
| Frontend `tsc`, `lint`, `build` | passaram (1 aviso de `<img>` no login) |
| `setup.cjs verificar` | código 0 |

## Matriz

| Critério | Verificação | Resultado |
|---|---|---|
| WF-02 com trechos | pergunta sobre consulta especializada | passou: trecho cortado em 3000 caracteres e "Fonte: título" |
| WF-02 com rota vazia | pergunta sobre exame, sem documento | passou: mensagem de "sem trecho vigente" |
| WF-02 com rota 503 | embeddings respondendo 503 | passou: mesma mensagem, conversa segue |
| Embeddings lentos (6 s) | timeout de 4 s do nó HTTP | passou |
| Ramo "não" do IF | assunto OUTROS, sem texto, urgência | passou: nenhuma chamada de embeddings |
| Escolha do serviço por número | lista e `2` | passou: busca pelo nome do serviço |
| Rota `buscar-trechos` | token errado, vazio, 503 | 403, `{"trechos":[]}`, 503 |
| Ouvidoria sem trecho | dúvida sobre reclamação | passou: portal oficial |
| Máscara antes do provedor | CPF, telefone, e-mail, cartão SUS | passou. Nome e diagnóstico seguem (comportamento documentado) |
| Pedido de denúncia como dúvida | texto com nome de servidor | passou: não foi aos embeddings |
| PDF nos cinco cenários | medicamento, consulta, exame, TFD, transplante | passou |
| Conteúdo sem veredito | `pdftotext` e leitura visual | passou: "em análise", campos, prazo, aviso de protótipo |
| Manifestação sem PDF | reclamação | passou |
| Falha no upload, no envio, serviço de PDF travado | 500, 500, processo pausado | passou: protocolo entregue antes; log só com o nome do erro |
| `/comprovante` exige token | sem token e token errado | 401 (ver B-30) |
| Contingência (n8n parado) | pedido pelo menu numerado | passou: protocolo e PDF |
| Dado pessoal em log e disco | logs do backend e do PDF, `/tmp`, dump do banco do n8n com a poda do Compose | 0 ocorrências. O resumo do PDF fica no Redis por até 5 min (em código), e o Redis do Compose persiste em disco |
| Urgência, com terceiros (M-14) | "minha mãe está sem ar" e variações | passou, M-14 encerrado |
| Regressão dos cenários | cinco pedidos e reclamação | passou |

## Problemas abertos

Crítico: nenhum. Alto: nenhum.

### Médio

**M-15. "estou sem respirar" e "ele não está respirando" não são urgência na conversa** (anterior a este commit)
- Passos: enviar `oi` e depois uma das frases.
- Esperado: orientação 192/190.
- Obtido: "Não entendi bem...".
- As frases não estão na lista do P-09, por isso não é Alto. O WF-01 já trata "sem respirar" como prioridade médica, mas a conversa não chega a ele. Recomendo que o PO decida e inclua na lista.

**M-16. Prazo do PDF conta feriados como dia útil**
- Passos: registrar em 16/12/2026.
- Esperado: a data prometida considera 25/12 e 01/01.
- Obtido: "15 dias úteis, até 06/01/2027", contando os dois (`backend-python/comprovante.py`, `somar_dias_uteis`).

**M-17. Backlog diverge do implementado**
- `docs/backlog.md` diz que não há PDF e que o cidadão recebe só o protocolo (decisão 1 e P-13). A E3 descreve ficha do gestor com veredito. O prazo de 15 dias úteis não está nos requisitos. O PO precisa registrar a decisão.

**M-13** (acompanhamento que cita médico abre pedido): continua.

### Baixo

- **B-30.** `/comprovante` valida o corpo antes do token. `POST` sem token e com `{"nome":"X"}` devolve 422 com os campos esperados e o próprio texto enviado, em vez de 401. Serviço só na rede interna.
- **B-31.** (leitura de código, não executado) Se o envio do texto do protocolo falhar, o resumo fica 5 min no Redis e o PDF pode sair depois da resposta seguinte.
- **B-32.** Quando o PDF falha, o cidadão não é avisado e não há nova tentativa.
- **B-33.** Dúvida que o WF-01 trata como urgência ("duvida: estou sem respirar consulta especializada") responde o SAMU e em seguida oferece abrir a triagem.

Os demais Baixos anteriores (B-22 a B-29) não foram reexaminados.

## Não verificado

n8n 3.5.6, OpenAI real, envio de mídia pela Meta real, construção da imagem do `backend-python`, VPS (precisa de `OPENAI_API_KEY`) e as telas novas do merge além de tipos, lint, build e testes.

# Histórico: QA da Parte 3, ciclo 1 (A-4, M-11, M-12)

Data: 16/12/2026. Branch `feat/aptidao-cenarios`, commit `65017d5`.

## Parecer: APROVADO

A-4, M-11 e M-12 foram corrigidos. Não há problema Crítico nem Alto aberto. A correção do M-11 trouxe uma regressão Média (M-13).

## Verificação

n8n 2.42.5 real com o `WF-06.json` do commit, backend compilado real, banco descartável. Mesmos ajustes de cópia do parecer anterior. n8n 3.5.6 não verificado.

| ID | O que foi executado | Resultado |
|---|---|---|
| A-4 | 7 perguntas sobre consulta e exame, escolha do serviço e `sim` | **corrigido**: 7 de 7 oferecem a triagem certa e o `sim` abre a coleta (ver B-27) |
| M-11 | 8 pedidos e 10 frases de protocolo ou acompanhamento | **corrigido** nas frases reportadas; ver M-13 e B-28 |
| M-12 | 8 variações reportadas e 10 falsos positivos | **corrigido**; ver M-14 e B-29 |
| Regressões | suítes, reclamação, consulta marcada, "dúvida ou pedido" | sem outras falhas |

| Comando | Resultado |
|---|---|
| `tsc --noEmit`, `npm run lint`, `npm run build` (backend) | sem erros |
| `npm test` | 184 passaram; com os testes novos do QA, 184 e 3 falhas esperadas |
| `npm run test:e2e` | 27 passaram |
| Frontend | não repetido: o commit não o altera |
| Migration e privacidade | não repetidas: o commit não as altera |

## Abertos

### Médio

#### M-13. Acompanhamento que cita médico vira pedido novo (regressão)

`quero consultar a situação da minha consulta com o médico`, `quero consultar o resultado do meu exame médico` e `quero consultar se o médico já respondeu` oferecem abrir um pedido. Antes pediam o protocolo. Risco de pedido duplicado; a confirmação "É isso?" permite recusar. Causa: a exceção do `consultaMedica` cobre `protocolo`, `pedido`, `solicitacao`, `andamento` e `acompanhar`, mas não `situação`, `resultado` ou `respondeu`. Teste: `QA M-13`.

#### M-14. Falta de ar de outra pessoa não aciona a urgência

`minha mãe está sem ar` e `meu pai está sem ar` seguem como texto comum. `ele está sem ar` e `estou sem ar` acionam. Teste: `QA M-14`.

### Baixo

| ID | Problema |
|---|---|
| B-27 | Depois de perguntar sobre exame, escolher outro serviço da lista (`1`, `4`, `6`, `7`) ainda oferece a triagem de exame. O mesmo vale para uma pergunta sem serviço após "consulta" e "dúvida" |
| B-28 | `quero consultar um psicólogo`, `um otorrino` ou `um nutricionista` ainda pede o protocolo |
| B-29 | Falsos positivos novos: `dor no peito do pé`, `faltando ar no pneu da ambulância` |
| B-22 a B-26 | Não tratados nem reexaminados |

---

# Histórico: Parte 3, commit 3d41138 (REPROVADO)

Data: 16/12/2026. Branch `feat/aptidao-cenarios`, commit `3d41138` (é o `e079a40` refeito; a diferença é uma linha em `prisma-documento.repository.ts`).

## Parecer: REPROVADO

Um problema Alto aberto (A-4, critérios de F-06). Os demais critérios passaram.

## Ambiente

n8n **2.42.5** real com o `WF-06.json` sem alteração, backend compilado real, Redis 7.4.12, PostgreSQL 16 com pgvector, Graph API falsa. Banco montado no estado anterior (schema e seed de `e079a40~1`) e migrado pelo trecho do `deploy-vps.sh`. Só na cópia de teste: nó Postgres em 2.7 (WF-01, 02 e 05) e versão fixa do `vector` removida. **n8n 3.5.6 não verificado.** Nenhum `.env` lido, nenhuma imagem baixada.

## Critérios

| História | Verificação executada | Resultado |
|---|---|---|
| F-01 urgência | 37 frases na função compilada; `dor no peito` em 10 passos no n8n real | passou; ver M-12 |
| F-02 M-9 | urgência com mensagem em andamento (município e confirmação) | passou: avisa que nada foi registrado, resposta antiga não sai, nada gravado (ver B-22) |
| F-02 M-10 | `sim, pode usar`, `talvez`, `sim`; recusa com `não`; contingência | passou |
| F-03 veredito | API e consulta pelo WhatsApp: sem veredito, sem justificativa, texto vazio, versão antiga, manifestação, troca de veredito, edição depois de liberar | passou; "nada pré-marcado" só por leitura |
| F-04 consulta e exame | n8n real e contingência, 6 perguntas | passou |
| F-05 TFD e transplante | idem | passou |
| F-06 informação ou solicitação | 11 perguntas e frases de pedido no n8n real | **falhou** para consulta e exame (A-4) |
| F-07 filtro por cenário | API devolve o cenário; `lista.tsx` por leitura | parcial: tela não vista em navegador |

## Migration `20261217000000_veredito_triagem`

Trecho real do `deploy-vps.sh` (de `rodar_migracao` até a última migration), duas vezes:

- banco anterior com seed antigo e 24 processos: código 0 nas duas; os vínculos `SOLICITACOES{ABRIR}` de SES04, 05, 06 e 08 foram criados uma vez; colunas criadas; processos preservados;
- banco vazio: código 0 nas duas.

SSH, `compose exec`, PostgreSQL 17 e VPS não verificados.

## Privacidade

Passou: a lista não traz contato nem justificativa; sem sessão, 401; consulta de outro número não encontra; justificativa nunca aparece na consulta; logs sem nome, telefone ou justificativa; dump de `ficdev_n8n` após a limpeza sem nome, telefone ou justificativa (o único "Zz" é trecho de credencial cifrada).

## Problemas abertos

### Alto

#### A-4. Dúvida sobre consulta ou exame não é respondida nem oferece a triagem

Reprodução (n8n real): enviar `como faço um exame?`, `onde faço um exame?`, `o que preciso para consulta?`, `como marcar consulta com especialista?` ou `como funciona a regulação de exames?` (7 de 7 perguntas sobre os dois cenários). Depois responder `3`.

Esperado (F-06): resposta com fonte ou aviso de que não há base e, em seguida, "Quer abrir a triagem de ...?". Obtido: lista de 9 serviços, sem oferta. Após `3`, o aviso de que não há base e "Posso ajudar em algo mais?"; um `sim` volta a "Como posso ajudar?". Medicamento, TFD e transplante oferecem.

Causa provável (leitura): o WF-01 não reconhece "consulta" nem "exame" e pergunta o serviço; `conversa.service.ts` descarta a oferta do WF-06 quando recebe `pergunta`, e a escolha `3` não carrega o cenário. Só escrever por extenso o nome do serviço, até o WF-01 reconhecer, chega à oferta. Teste: `QA A-4`.

### Médio

#### M-11. "Quero consultar um médico" vira consulta de protocolo

`quero consultar com um cardiologista`, `preciso consultar um médico` e `quero me consultar` respondem "Envie o número (começa com MT-)". Regra `\b(consultar|acompanhar|andamento)\b` do WF-06. A saída é `cancelar` e reescrever, e nada na mensagem indica isso. O critério literal de F-04 (`marcar uma consulta`) passa. Teste: `QA M-11`.

#### M-12. Variações de sintoma grave não acionam a urgência

`dores no peito`, `dor no meu peito`, `dor forte no meu peito`, `dor muito forte no peito`, `aperto no peito`, `estou sem ar`, `faltando ar` e `estou infartando` seguem como texto comum. F-01 pede só três frases, que passam. Decisão do product-owner.

### Baixo

| ID | Problema | Obtido |
|---|---|---|
| B-22 | Urgência atrás de uma dúvida lenta: depois dela ainda chega "Recebi sua mensagem. Já respondo." e a resposta não vem | reproduzido (6 s por chamada) |
| B-23 | Histórico do item mostra "Aprovado" também para "não viável" | por leitura, `detalhe.tsx:282` |
| B-24 | `preciso de fisioterapia` recebe "Como posso ajudar?" e não o aviso de que não abre o pedido | n8n real |
| B-25 | `sim, tenho` não é aceito na indicação médica | repete a pergunta |
| B-26 | Na contingência o cenário só aceita número | `consulta` repete a pergunta |

Falsos positivos aceitos pelo backlog: `não tenho dor no peito` e `consulta por causa de falta de ar` acionam a urgência; `falta de ar-refrigeração` também. `falta de ar condicionado`, `falta de ar-condicionado`, `falta de armário` e `falta de arquivo` não acionam.

## Comandos

| Comando | Resultado |
|---|---|
| Backend `tsc --noEmit`, `npm run lint`, `build`, `build:seed` | sem erros |
| Backend `npm test` | 166 passaram; com os testes novos do QA, 166 e 2 falhas esperadas |
| Backend `npm run test:e2e` | 27 passaram |
| Backend integração | não repetida |
| Frontend `tsc --noEmit`, `npm run lint`, `npm run build` | sem erros; 2 avisos antigos de lint |
| `setup.cjs verificar` | passou em 2.42.5 |

Não verificados: n8n 3.5.6, telas em navegador, WhatsApp e Biano reais, workflow do GitHub e VPS.

---

# Histórico: E1, E1.1 e ciclo 1 (16/12/2026)

Data: 16/12/2026. Branch `feat/atendimento-agentico-n8n`, árvore sem commit.

## Parecer: APROVADO

Não há problema Crítico nem Alto aberto. A-3, M-6, M-7 e M-8 foram corrigidos. Ficam dois Médios novos (M-9 e M-10) e o B-16 está incompleto.

Ressalva: o n8n 3.5.6 do Compose **não foi verificado**. Tudo abaixo rodou em 2.42.5. Conferir `setup.cjs verificar` e uma triagem completa no primeiro deploy.

## Ambiente

n8n 2.42.5 real com o `WF-06.json` sem alteração, backend compilado real, Redis 7.4.12, PostgreSQL 16 com pgvector 0.8.7, Graph API falsa. Só na cópia de teste: nó Postgres em 2.7 (WF-01, 02 e 05), versão fixa do `vector` removida da migration e URL do Redis da integração trocada. Nenhum `.env` lido, nenhuma imagem baixada.

## Correções do ciclo 1

| ID | Verificação executada | Resultado |
|---|---|---|
| A-3 | pergunta que pede serviço, respondida com `2`, `1`, `7`, nome do serviço; troca com "quero fazer uma reclamação" | **corrigido**: a escolha chega ao WF-01. "Regulação de consultas" por extenso devolve a lista de novo (B-21, do WF-01) |
| M-6 | resposta do n8n perdida após gravar, duas vezes | **corrigido**: o protocolo é informado na hora e nada é negado. Ferramenta acima de 5 s: só por leitura |
| M-7 | `socorro` atrás de chamada lenta (6 s por chamada) | **corrigido**: 200 em 2 ms (ver M-9) |
| M-8 | mesma latência | **corrigido**: "Recebi sua mensagem. Já respondo." antes da resposta, que levou 12,2 s |
| B-16 | leitura do `n8n/README.md` | **incompleto**: linhas 3, 28, 35 e 41 ainda dizem "cinco"; a do portal passou a dizer "seis", mas o portal não usa o WF-06 |

## Critérios da E1.1

| Critério | Como foi verificado | Resultado |
|---|---|---|
| Medicamento separado do motivo; "não sei" aceito | n8n real e contingência | passou |
| Aviso de triagem no início e no protocolo | idem | passou |
| Minuta sem lista de documentos | `textoResposta` no detalhe | passou |
| Aviso de finalidade antes do contato | idem | passou |
| Nome vazio, só números ou "não sei" repete | n8n real (`não sei`, `12345`); vazio nos testes unitários | passou (B-20) |
| Mostra o número do WhatsApp; "sim" usa esse número | n8n real e contingência | passou (M-10) |
| Outro número com 10 ou 11 dígitos; inválido repete | `123`, `65 98888-7777`, `+55 65 ...` | passou (B-19) |
| Resumo com nome e telefone, cancelável | idem | passou |
| Cancelado ou expirado apaga nome e telefone | "cancelar" e relógio real de 10 minutos (aviso enviado); Redis sem o nome nos dois casos | passou |
| Detalhe mostra contato; lista não | API do painel | passou; tela no navegador não verificada |
| Consulta por protocolo sem contato | item aguardando e aprovado | passou |
| Sem sessão não lê | `GET /painel/itens/:id` | 401 |
| Logs, indicadores e histórico do n8n sem nome e telefone | logs do backend e n8n; dump de `ficdev_n8n` cerca de 3 min depois; `ficdev_python` sem acesso à coluna | passou. O número do WhatsApp não é enviado ao n8n; nome e número digitado passam por ele e são apagados |
| Sem IA externa | rede bloqueada no backend, fora Graph falsa e n8n | passou |
| Item antigo mostra "não informado" | leitura de `detalhe.tsx` | não verificado em navegador |
| Contingência coleta os mesmos dados e avisos | `docker stop` do n8n, do zero e no meio | passou |
| Manifestação não pede contato; transplante só orienta | n8n real | passou |

## Migration `20261216120000_contato_triagem`

- O trecho real do `deploy-vps.sh` rodou duas vezes sobre o banco sem as colunas: aplicou, depois só `NOTICE ... already exists, skipping`, código 0.
- `ficdev_node` pode inserir na coluna nova.
- Antes da migration: o registro responde "No momento não consigo registrar".
- SSH, `compose exec`, PostgreSQL 17 e VPS não verificados.

## Problemas abertos

### Médio

#### M-9. Urgência atrás da trava não diz que nada foi registrado e a conversa antiga ainda responde

Onde: `conversa.service.ts`, `responder`, atalho do M-7 (`avancar(null, texto)`).

Reprodução (executada, 6 s por chamada): no passo do município enviar `Sinop` e, 0,5 s depois, `quero me matar`.

Esperado (P-09): orientação, "A coleta foi interrompida e nada foi registrado" e nada mais da coleta. Obtido: só a orientação; 6 s depois chega "Conte o que aconteceu em até 500 caracteres.", mas a coleta já foi apagada. Se a mensagem em andamento for o `sim` da confirmação, chega depois "Não consegui registrar agora. Seus dados foram mantidos: responda sim para tentar de novo", o que é falso (nada ficou guardado; nada foi gravado). Teste: `QA M-9`.

#### M-10. Depois de uma confirmação não entendida, o número do WhatsApp não pode mais ser aceito

Onde: `WF-06.json`, passo `telefone` (`recusouNumero`), e `conversa.ts`, idem.

Reprodução (n8n real e contingência): em "Posso usar o número ...?", responder `sim, pode usar` e depois `sim`.

Esperado: perguntar de novo se pode usar o número. Obtido: "Informe o telefone com DDD" nas duas vezes. Só digitando o número ou cancelando a triagem inteira. Na contingência, `1` também é recusado. Teste: `QA M-10`.

### Baixo

| ID | Problema | Obtido |
|---|---|---|
| B-16 | README do n8n | ver acima |
| B-17 | Primeira mensagem que é pergunta sem serviço perde o aviso de assistente virtual e dados fictícios | n8n real: vem só a lista de serviços |
| B-18 | Responder `não` à lista de serviços repete a lista | só `cancelar`, `tchau` ou um pedido explícito saem |
| B-19 | `+55 65 98888-7777` é recusado | repete o pedido de telefone (o critério pede 10 ou 11 dígitos) |
| B-20 | `prefiro não informar` é aceito como nome | segue para o telefone |
| B-21 | Nome do serviço "Regulação de consultas" devolve a lista | regra do WF-01, não alterado |
| B-11 a B-15 | Do parecer anterior, não tratados | não reexaminados |

## Comandos

| Comando | Resultado |
|---|---|
| Backend `tsc --noEmit`, `npm run lint`, `build`, `build:seed` | sem erros |
| Backend `npm test` | 137 passaram; com os testes novos do QA, 137 passaram e 2 falhas esperadas |
| Backend `npm run test:e2e` | 17 passaram |
| Backend integração | 22 passaram, 1 falhou só pela versão local do `vector` (0.8.7 em vez de 0.8.2) |
| Frontend `tsc --noEmit`, `npm run lint` | sem erros; 2 avisos antigos |
| Frontend `build` e telas | não verificados |
| `setup.cjs montar` e `verificar` | passaram em 2.42.5 |

Não verificados: n8n 3.5.6, WhatsApp e Biano reais, workflow do GitHub, VPS, stack completa do Compose. O upload do acervo não foi repetido (`compose.yaml` e acervo: ver parecer anterior).

---

# Histórico: parecer da E1 antes das correções (16/12/2026, REPROVADO)

Data: 16/12/2026. Branch `feat/atendimento-agentico-n8n`, árvore sem commit.

## Parecer: REPROVADO

Há um defeito Alto aberto (A-3): a dúvida deixou de aceitar a escolha do serviço. A correção do `EACCES` no acervo passou e pode seguir separada.

## Ambiente

- n8n **2.42.5** real com o `WF-06.json` sem alteração, backend compilado real, Redis 7.4.12, PostgreSQL 16 com pgvector, Graph API falsa.
- Só na cópia de teste: `typeVersion` do nó Postgres de 2.9 para 2.7 (WF-01, 02 e 05) e a versão fixa da extensão `vector` removida da migration.
- **n8n 3.5.6 não verificado**: a imagem não está na máquina e não foi baixada.
- Nenhum `.env` foi lido. Contêineres, volumes e redes do QA foram removidos.

## Matriz da E1

| Critério | Como foi verificado | Resultado |
|---|---|---|
| "oi" recebe aviso e "Como posso ajudar?", sem menu | webhook assinado até o WF-06 | passou |
| Assunto reconhecido é confirmado antes de coletar | idem | passou |
| Não reconhecido: pergunta do que se trata, sem lista | idem | passou; na primeira mensagem vem só "Como posso ajudar?" |
| Uma pergunta por mensagem, resumo, confirmação | reclamação e renovação, conferidas no banco | passou |
| Depois do protocolo pergunta se há algo mais; "não" despede | idem | passou |
| Cobre as manifestações e SES01 | reclamação, elogio e renovação no n8n real | passou; sugestão, providências e inicial só nos testes unitários ou não verificados |
| Cobre consulta por protocolo | próprio número, outro número, item aprovado no painel | passou |
| Cobre dúvida como hoje | pergunta e resposta ao WF-01 | **falhou** (A-3) |
| Transplante e denúncia só orientam | n8n real | passou |
| 10 minutos encerra, avisa e apaga | relógio real: aviso após 621 s e 604 s | passou; sem aviso após urgência, "tchau" ou atendimento finalizado |
| Limite de 30 mensagens, um aviso; urgência responde | n8n real | passou |
| Limite de 3 registros por dia | n8n real | passou |
| Histórico do n8n sem conteúdo | dump de `ficdev_n8n` cerca de 3 min depois; log do n8n e do backend | passou (relato, descrição, texto aprovado e telefone ausentes) |
| Reentrega não duplica | mesmo `id` duas vezes | passou |
| n8n fora ou travado: contingência P-12 | `docker stop` e `docker pause` | passou com ressalvas (M-6, B-11) |
| Urgência sempre responde (P-09) | durante coleta, limitado, n8n parado | passou; **falha atrás de resposta lenta** (M-7) |
| Avisa que recebeu quando passar de 8 s | latência injetada: 12,3 s sem aviso | **falhou** (M-8, já declarado pelo dev) |

## Pontos pedidos

| Ponto | Resultado |
|---|---|
| WF-06 com backend real | Ferramentas `registrar` e `consultar` chamadas pelo n8n com sucesso. Sem token ou token errado: 403. Sessão inválida: 400. Sem resumo: 409. Só em 2.42.5. |
| `setup.cjs verificar` | `montar` e `verificar` passaram em 2.42.5, com a nova checagem da conversa. A falha da checagem (caso negativo) não foi provocada. O SSH e o `compose exec` do deploy não foram executados. |
| Limpeza de execuções em todos os workflows | Execuções sem histórico foram apagadas. Um workflow de controle com `saveDataSuccessExecution: all` manteve a execução. Efeito observado: só antecipa a remoção definitiva do que o n8n já marcou para apagar. Resíduo em WAL do PostgreSQL não verificado. |
| Upload no acervo (`acervo-init`) | Volume já criado, de `root`, com arquivo 0600: upload 500 `EACCES` antes; depois do serviço `acervo-init` do `compose.yaml`, upload 201 e download 200. Uid 10001 leu o arquivo novo e o antigo e não gravou. Rodar duas vezes não falha. `up --wait` com serviço que termina: ok em Compose mínimo 2.40.3. Imagem trocada por `postgres:16` no teste (a 17.12 não abre nesta máquina). `backend-python` real e ingestão não verificados. |

## Problemas abertos

### Alto

#### A-3. Responder à pergunta da dúvida encerra o atendimento ou se perde

Onde: `n8n/workflows/WF-06.json`, nó "Aplicar regras". Toda dúvida grava o passo `mais`, mesmo quando o WF-01 devolve uma pergunta. No passo `mais`, `2` casa com "não".

Reprodução (n8n real): enviar `como faço para agendar consulta?`. A resposta pede "Digite o número ou o nome" com 9 serviços. Responder:

| Resposta | Obtido |
|---|---|
| `2` | "Certo. Atendimento finalizado. Até logo!" |
| `1` | "Como posso ajudar?" |
| `7` ou `Regulação de consultas` | "Não entendi bem..." |
| `Medicamentos de alto custo` | oferece abrir um pedido |

Esperado: o WF-01 recebe a escolha, como antes (E1 cobre "dúvida como hoje"). Obtido: a escolha nunca chega ao WF-01. Teste: `QA A-3` em `conversa.n8n.spec.ts`.

### Médio

#### M-6. O cidadão ouve "nada foi registrado" sobre um item gravado

Reprodução (executada): no resumo, responder `sim`; a ferramenta grava e a resposta do n8n se perde (simulado no `fetch` do backend). O cidadão recebe "Não entendi" com "1. Confirmar 2. Não registrar", sem aviso de instabilidade e sem protocolo. Responder `2`.

Esperado: informar o protocolo, ou não negar o registro. Obtido: "Certo. Nada foi registrado." e o item `PERDA tres` no banco. Responder `1` ou `sim` devolve o protocolo sem duplicar. Pela leitura, o mesmo vale se a ferramenta passar dos 5 s do nó HTTP e o cidadão enviar "cancelar" (não executado). Teste: `QA M-6`.

#### M-7. Urgência falha se a mensagem anterior ainda está em processamento

Onde: `conversa.service.ts`, `comTrava` espera 8 s; a mensagem anterior pode levar até 16 s (WF-06 mais dúvida).

Reprodução (executada, 6 s injetados em cada chamada ao n8n): enviar `como faço para pedir?` e, 0,5 s depois, `socorro`.

Esperado: orientação 192/190. Obtido: HTTP 502 após 8 s, nada enviado. A orientação só chega se o Biano reentregar (não verificado). Exige n8n lento, mas envolve risco à vida: recomendo corrigir junto com A-3, respondendo a urgência antes da trava.

#### M-8. Sem aviso de "recebi" acima de 8 s

Critério geral da Parte 2 não atendido. Com 6 s por chamada, a dúvida levou 12,3 s sem aviso. A premissa do dev ("acima de 8 s vale a contingência") cobre cada chamada, não a soma.

### Baixo

| ID | Problema | Obtido |
|---|---|---|
| B-11 | Contingência no resumo não aceita `sim`, que a pergunta anterior pedia | "Não entendi. Responda com o número" (n8n parado) |
| B-12 | Confirmações naturais recusadas: `sim, isso`, `sim por favor` (na ciência), `sim, pode registrar` | repete a pergunta |
| B-13 | No passo do relato, `quero sair` vira o relato | resumo com "Relato: quero sair" |
| B-14 | Limite de 3 registros só é informado depois de toda a coleta | n8n real |
| B-15 | `meu pai caiu e não acorda` e `estou passando mal` não acionam urgência | "Como posso ajudar?". Limite conhecido das frases fixas; decisão do product-owner |
| B-16 | `n8n/README.md` ainda diz "cinco workflows" | por leitura |

Para o product-owner: N-1 foi reinterpretado (o relato agora passa pelo n8n). A limpeza foi verificada, mas o texto fica no banco do n8n por até alguns minutos.

## Comandos

| Comando | Resultado |
|---|---|
| Backend `tsc --noEmit`, `npm run lint`, `build`, `build:seed` | sem erros |
| Backend `npm test` | 129 passaram; com os testes do QA, 129 passaram e 2 falhas esperadas |
| Backend `npm run test:e2e` | 17 passaram |
| Backend integração | não executada |
| Frontend `tsc --noEmit`, `npm run lint` | sem erros; 2 avisos de lint (sem mudança no frontend) |
| Frontend `build` e testes | build não executado; não há script de testes |

Não verificados: n8n 3.5.6, WhatsApp e Biano reais, workflow do GitHub e VPS, stack completa do Compose.

---

# Histórico: parecer anterior (15/12/2026)

Não revalidado nesta rodada. M-5, N-2 e os itens Baixo abaixo não foram reexaminados.

Data: 15/12/2026. Branch `feat/whatsapp-solicitacao-manifestacao`.

### Parecer: APROVADO

Revalidação da árvore mesclada com `origin/develop` (merge em andamento, sem commit), com o login JWT do `develop` e P-10 em `auth.service.ts`. Não há problema Crítico nem Alto introduzido por esta entrega.

Antes de publicar:

- Aplicar a migration `20261215230000_conteudo_processo` e conferir o catálogo. O deploy não faz isso.
- Não expor o frontend publicamente sem tratar o risco de `/gestor/whatsapp` (abaixo).
- Não rodar o seed em base acessível a outras pessoas: ele cria um gestor com senha pública.

### Resultado por tema

| Tema | Verificação executada | Resultado |
|---|---|---|
| Autorização | 33 rotas chamadas sem token | `/painel/itens`, `/catalogo`, `/acervo` e `/auth/me` retornam 401. Sem JWT: `/`, `/auth/login`, webhook (assinatura), `/v1` (guard próprio, 503 sem token configurado) e `/gestor/whatsapp` |
| JWT | HTTP | adulterado e `alg: none` 401; conta desativada 401; validade de 8 h |
| P-10 | HTTP, Redis e Chrome | 6ª tentativa 429, TTL 900 s, respostas idênticas para e-mail inexistente, variação de maiúsculas e espaços no mesmo contador, 30 em paralelo = 5 x 401 e 25 x 429, mensagem na tela |
| Conversa e dúvida | webhook real, Graph e n8n falsos | registro, reentrega (um item), consulta, urgência P-09 e dúvida sem regressão |
| N-1 | reinício e banco fora no meio da coleta, nos passos de relato e protocolo | **corrigido**: nada vai ao n8n; o cidadão é avisado e os dados são mantidos |
| A-1, M-2 | falha injetada | seguem corrigidos |
| A-2 | tabela ausente | segue corrigido: tudo vira dúvida, nenhum `Processo`, urgência continua respondendo |

### Deploy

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

### Problemas abertos

#### Médio

##### M-5. "Sair" não invalida o token

Onde: `frontend/.../manifestacoes/sair.tsx` só apaga o token do navegador. O backend não tem revogação.

Reprodução (executada): entrar, guardar o `accessToken`, clicar em "Sair", chamar `GET /painel/itens` com o token.

Esperado (H-01): rotas protegidas voltam a ser recusadas. Obtido: 200 até expirar (8 h).

É o desenho do login do `develop`, escolhido pelo usuário. Exige que o token tenha vazado antes. Com "Lembrar de mim", ele fica em `localStorage`. O product-owner deve ajustar o critério ou pedir revogação.

#### Baixo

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

#### Riscos vindos do `develop` (não contam no parecer)

- **Alto se o frontend for público:** `/gestor/whatsapp` é `@Public`. Sem sessão, `GET` retorna 200 e `POST conectar` e `apagar` chegam ao serviço (503 aqui por falta de configuração).
- O gestor de demonstração do seed (`ana@ses.mt.gov.br` / `senha-local`) entra onde o seed tiver sido executado (confirmado no banco descartável). Os vínculos de catálogo necessários são criados pelo mesmo seed: em base compartilhada, cadastre-os por outro meio ou troque a senha em seguida.
- `/api/node/api-json` expõe a documentação da API sem sessão.

### Comandos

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

### Como foi testado

PostgreSQL 17 com pgvector e Redis 7 descartáveis; backend compilado; `fetch` para Graph API e n8n substituído; frontend no deploy simulado, verificado no Chrome headless. Nenhum `.env` do repositório foi lido e nenhuma mensagem real saiu. Não houve commit, merge, push nem deploy, e o merge em andamento não foi tocado. Contêineres, volumes e imagens criados pelo QA foram removidos.

### Matriz de critérios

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

### Testes do QA no repositório

`backend/src/modules/chatbot/conversa.qa.spec.ts` e `backend/src/modules/item/item.service.qa.spec.ts`, incluídos nos 105. Não há `it.fails` pendente.


---

# Parte 4: anexos de mídia e denúncia como manifestação (17/12/2026)

Branch `feat/anexos-midia` (sem commit). QA: revisão de código, comandos e testes práticos com dados fictícios. Nenhum código de produção alterado. Nenhum conteúdo de mídia nem telefone registrado.

## Comandos executados

| Comando | Resultado |
|---|---|
| `backend`: `npx tsc --noEmit` | Passou (sem erros). |
| `backend`: `npm run lint` (oxlint) | Passou (sem avisos). |
| `backend`: `npm test` (vitest) | 28 arquivos, 251 passaram, 2 falhas esperadas (`expected fail`), 0 falhas. |
| `backend-python`: imagem Docker construída (`docker build`, Tesseract, ffmpeg e Whisper `small` embutido) | Construída. |
| `backend-python`: `pytest tests` na imagem (pytest instalado só no contêiner de teste; não está em `requirements.txt`) | 33 passaram. |
| `frontend`: `npm run lint` | Passou. |
| `frontend`: `npx tsc --noEmit` | 2 erros em `app/(acesso_gestor)/informativos/layout.tsx` e `solicitacoes/layout.tsx` (`LayoutRoutes`, tipos de rota gerados). Fora da Parte 4; não verificado se já existiam antes. |
| `frontend`: `npm test` | Falhou no ambiente: o Node 22.22.1 desta máquina não tem suporte a TypeScript (`ERR_NO_TYPESCRIPT`). Falha de ambiente, não de código; `tests/triagem.test.mjs` não é da Parte 4. Testes de frontend: não verificado. |
| `docker/deploy-vps.sh` completo | Não executado (exige VPS). Verificado por leitura (ver abaixo). |

## Testes práticos (sem a Meta, `--network none` na imagem Docker)

| Verificação | Resultado |
|---|---|
| OCR real de imagem fictícia com acentos | Passou: texto lido exato, 0,1 s. |
| Imagem corrompida | Passou: `ARQUIVO_INVALIDO`. |
| ffmpeg: vídeo fictício de 12 s (imagem + tom) | Passou: `ffprobe` achou áudio, 2 quadros extraídos (1 a cada 5 s), OCR do quadro correto. |
| Whisper offline (sem rede, `local_files_only`) | Passou o carregamento e a execução (1,2 s, tom sem fala devolve texto vazio). Precisão em fala real: não verificado (sem sintetizador de voz na máquina). |
| Prazo de subprocesso (0,5 s) | Passou: `TempoEsgotado`. |
| Path traversal no worker (`../etc/passwd`, `/etc/passwd`) | Passou: `ARQUIVO_AUSENTE`. |
| Migração `20261219000000_anexos_midia` em PostgreSQL 16 com papéis fictícios, aplicada 2 vezes | Passou: 2ª execução só emite NOTICE de "já existe"; grants corretos (`ficdev_node` SELECT/INSERT/UPDATE em Anexo, SELECT/INSERT em AcessoAnexo; `ficdev_python` SELECT/UPDATE em Anexo; ninguém além do dono tem DELETE). |
| `deploy-vps.sh` | Passou por leitura: linha 161 chama `aplicar_migracao 20261219000000_anexos_midia 'operacao."Anexo"'` depois da 20261218 e antes do `up`; só aplica se a tabela não existe; falha aborta o deploy e preserva a versão anterior. Transação única (`BEGIN`/`COMMIT`) evita estado parcial. |

## Matriz de critérios

| Critério | Verificação | Resultado |
|---|---|---|
| Tipo real pelo conteúdo, não pelo nome | `tipo-real.ts` (assinaturas), `guardar` anexo.service.ts:100-116, spec | Passou. Sem SVG/HTML/PDF aceitos. |
| Nome aleatório, sem URL pública | `randomUUID()` (service:117), rota só com JWT global, `nosniff`, `no-store` | Passou. |
| Autenticação + auditoria `AcessoAnexo` | VER/BAIXAR/REPROCESSAR/EXCLUIR gravam quem, quando, ação (service:306) | Passou, com ressalva M-3. |
| Path traversal | `caminho()` service:65 e `caminho_do_anexo` Python; chave vem do banco | Passou (teste prático). |
| Tamanho por streaming | `meta-midia.ts:49-57`, teto 100 MB, `redirect:'error'`, host da Meta em lista | Passou. |
| Sem limite nosso (decisão 8) | Só teto técnico de 100 MB | Passou. |
| EXIF | Denúncia não aceita arquivo (F-18 não feita). Fora de denúncia o original com EXIF é servido | Parcial, ver B-2. |
| Limpeza em cancelamento, urgência, inatividade | `descartarAnexos` em conversa.service:133, 180, 231 | Passou, com ressalva M-1. |
| Retenção 24 h (sem confirmar) e 90 dias (após decisão) | `varrer` service:253-288, spec | Passou (revisão + spec). Execução horária; erro isolado e logado sem conteúdo. |
| Sem conteúdo/telefone em logs | Todos os `logger` só emitem nome do erro ou id do anexo | Passou. |
| Prazo 3 min imagem, 15 min áudio/vídeo | `processar.py:15-17`; teste prático de prazo | Passou. |
| Vídeo estourado vira EVIDENCIA e é refeito em segundo plano (1800 s) | `processar.py:99-101`, `proximo_em_segundo_plano`, `worker.varrer` só com fila vazia | Passou, com ressalva B-3. |
| Disco 80% alerta, 90% bloqueia | service:22-23, 84-85, 247-248; painel `lista.tsx:78-92` | Passou. Alerta só no painel, sem log. |
| Limite de memória/CPU | `compose.yaml:186-187`: 2 GB e 1,5 CPU no Python; Whisper com 2 threads | Passou. |
| Python lê o volume em modo somente leitura | `compose.yaml:184` `:ro`; grants mínimos | Passou. |
| Denúncia: ciência própria, sem anonimato, Fale Cidadão, sem nome/telefone | `CIENCIA_DENUNCIA` em `conversa.ts` e WF-06; fluxo de manifestação vai de `texto` direto a `resumo` | Passou. |
| Relato até 3.000 caracteres | `LIMITE_DENUNCIA` em `conversa.ts:13` e WF-06; `contratos.ts` `max(3000)` | Passou. |
| Modalidade SIGILOSA | `prisma-item.repository.ts:153` | Passou. |
| TypeScript e WF-06 coerentes | `conversa.n8n.spec.ts` executa o código do WF-06 contra o serviço; passou | Passou. |

## Problemas

Nenhum Crítico. Nenhum Alto.

### Médio

**M-1. Corrida entre download de mídia e confirmação/cancelamento.** `receberAnexo` (whatsapp.controller.ts:181-196) não usa a trava `comTrava` da conversa e o download pode levar até 60 s. Passos: enviar vídeo e, antes do download terminar, responder "sim" no resumo (ou cancelar/urgência). Esperado: o anexo entra no item registrado, ou é descartado no cancelamento. Obtido (por leitura, não reproduzido): `vincular`/`descartar` rodam antes do `create` do anexo; o anexo fica sem `processoId`, não aparece ao gestor e é apagado em 24 h. Risco: evidência perdida sem aviso. Sugestão: tomar a trava ao receber, ou vincular depois do `create` se o item já existe.

**M-2. Vídeo preso em segundo plano.** `processar.py:73` grava `detalhe='EM_SEGUNDO_PLANO'` antes de reler. Se o serviço cair nesse ponto, `proximo_em_segundo_plano` (só `detalhe='TEMPO_ESGOTADO'`) não o pega mais e `proximo_pendente` só olha `RECEBIDO`/`EM_PROCESSAMENTO`. Fica como EVIDENCIA para sempre (o gestor ainda pode reprocessar). Passos: derrubar o worker durante o segundo plano. Esperado: retomar. Obtido (por leitura): não retoma.

**M-3. Texto extraído é entregue sem auditoria.** `GET /painel/itens/:id/anexos` (service:174) devolve `textoExtraido` e não grava `AcessoAnexo`; só ver/baixar o arquivo grava. O texto pode conter dados sensíveis (OCR/fala de denúncia). Esperado: leitura do conteúdo extraído auditada, ou decisão registrada de que não é necessário.

### Baixo

**B-1.** `caminho_do_anexo` com `\0` levanta `ValueError` (vira `ERRO_INESPERADO`) em vez de `ARQUIVO_AUSENTE` (processar.py:31-33; a checagem vem depois do `resolve`). A chave vem do banco, sem risco prático.

**B-2.** Fora de denúncia, o original com EXIF (GPS, data, aparelho) é servido ao gestor. O requisitos.md (RN-36, CA-22) fala em remover metadados na cópia exibida; o backlog restringiu a denúncia e F-18 não foi feita (denúncia recusa arquivo). Conforme o backlog, mas diverge de RN-36 para os demais tipos. Confirmar com o PO.

**B-3.** Arquivos `.tmp-*` deixados por queda do processo durante o download não são varridos (service:86). Pequeno vazamento de disco.

**B-4.** `createWriteStream(..., { mode: 0o666 })` (meta-midia.ts:58) depende do umask. O mount `:ro` do Python exige leitura, mas mídia sensível fica legível por grupo/outros dentro do volume. O volume é interno; avaliar 0o640 com grupo comum.

**B-5.** `baixar()` no frontend revoga a URL do blob logo após `click()` (anexos.tsx:112-113); alguns navegadores podem cancelar o download. Não verificado em navegador.

**B-6.** Alerta de 80% de disco só aparece no painel; nada é logado ou enviado. Aceitável para o protótipo.

**B-7.** `pytest` não consta em `requirements.txt` do backend-python; a suíte só roda instalando-o à mão.

## Regressões (solicitação, manifestação, urgência, consulta de protocolo)

Suíte do backend inteira verde, incluindo `conversa.spec.ts` e `conversa.n8n.spec.ts` (paridade com WF-06, que cobre solicitação, manifestação e consulta de protocolo) e testes de urgência. Nenhuma regressão encontrada por teste ou leitura. A urgência descarta anexos soltos (conversa.service:133). Legenda com urgência vale como texto (whatsapp.controller.ts:330). Fluxo real contra Meta/n8n com anexo: não verificado.

## Não verificado

- Recebimento real da Meta, tokens e URL de mídia.
- Precisão do Whisper em fala real.
- `docker/deploy-vps.sh` executado de ponta a ponta.
- Frontend no navegador e testes de frontend (ambiente sem suporte a TypeScript no Node).
- Tempo e memória reais do Whisper com 15 min de áudio na VPS de 2 vCPU.
- Falta F-18 (denúncia com arquivo, sem EXIF, quadros candidatos): não feita, documentada em implementacao.md, prioridade Should.

## Parecer final da Parte 4: APROVADO

Sem problemas Críticos ou Altos abertos. Recomendado corrigir M-1 a M-3 antes de usar com cidadãos reais.


---

# Parte 5: chat web, OpenAI no WF-06, RAG com geração (QA de 17/12/2026)

Parecer: **REPROVADO** (2 problemas Altos abertos: A-1 e A-2). Nenhum Crítico.

## Comandos executados

| Comando | Resultado |
|---|---|
| Backend `npx tsc --noEmit` | sem erros |
| Backend `npm run lint` (oxlint type-aware) | sem avisos |
| Backend `npm test` | 30 arquivos, 297 passaram, 2 xfail esperados (antes do spec do QA) |
| Backend `npm run test:e2e` | 3 arquivos, 56 passaram |
| Backend, spec do QA `src/modules/chatbot/qa-parte5.spec.ts` | 4 passam, 2 `it.fails` documentam A-1 e M-1 |
| Python, `docker build backend-python` (com `poppler-utils`) | build ok (`qa-py-p5`) |
| Python `pytest tests` dentro da imagem | 40 passaram |
| Python `ruff check` (padrão, o repositório não tem config) | 10 avisos de estilo (UP017, SIM117, I001, BLE001, UP035); sem relação com a Parte 5. Não é gate do projeto |
| Frontend `npx eslint app` | sem avisos |
| Frontend `npx tsc --noEmit` | só os 2 erros antigos (`informativos` e `solicitacoes` layout) |
| Frontend `npm test` | falha: Node 22.22.1 sem `--experimental-strip-types` para `.ts` (`ERR_NO_TYPESCRIPT`). Pré-existente, ambiente. Não verificado por este caminho |
| Migração 20261220000000 em Postgres 16 (pgvector) descartável, aplicada 2x | 1ª cria; 2ª só NOTICE "already exists, skipping"; sem erro |
| Navegador em `/atendimento/conversa` | **não verificado** (precisa de backend, Redis e n8n no ar; só Chrome headless está disponível) |
| OpenAI real, n8n real, Meta | **não verificado** (sem chave e sem n8n) |

## Matriz de critérios

| Item | Critério | Como verifiquei | Resultado |
|---|---|---|---|
| F-19 | PDF de navegador com "terapêutica" sai legível | Gerei PDF com Chrome headless (acentos); `_pdf()` na imagem Docker devolveu "Terapêutica ... terapêutica ... ação, coração..." | Passou |
| F-19 | Fonte sem mapa de caracteres (`/ToUnicode` removido) | pypdf e pdftotext devolveram lixo ("7HUDS¬XWLFD", `\x03`), reprovados por `texto_legivel`; OCR (pdftoppm + Tesseract) recuperou o texto correto, só ele foi aceito | Passou |
| F-19 | Cascata pypdf, pdftotext, OCR; PDF bom não chama poppler/OCR | Leitura de `ingestao/extrair.py` 85-100 e testes (40 passam) | Passou |
| F-19 | Nenhum método legível: falha com motivo | `ErroIngestao("Não foi possível ler o texto do PDF com qualidade...")`, `extrair.py` | Passou (leitura + teste do dev) |
| F-19 | UTF-8 | `pdftotext -enc UTF-8`; `decode("utf-8")`; saída acima com acentos | Passou |
| F-19 | Aviso na tela do acervo; reindexar substitui trechos | Aviso: `acervo/formulario.tsx` (diff). Reindexar: rota existente, testes do dev. Não rodei a tela nem a rota | Parcial, não verificado em execução |
| F-19 | Validação cobre qualquer lixo | Texto com letras trocadas sem controle ("7HUDSXWLFD PHGLFDPHQWRV") passa em `texto_legivel` (True) | Falhou parcialmente (M-2) |
| F-20 | WF-02 chama `responder-duvida` com até 5 trechos, contrato `mensagem`/`fontes`, `onError: continueRegularOutput` | JSON do WF-02 + `ia.service.ts` + spec do dev | Passou |
| F-20 | Provedor recebe só pergunta mascarada e trechos; "apto/inapto" descartado; fonte pelo código | `ia.service.ts` 96-125 | Passou |
| F-21 | Tabela sem conteúdo, telefone, protocolo, sessão | `schema.prisma` 439-456, migração SQL (colunas conferidas com `\d`) | Passou |
| F-21 | Migração idempotente e no `deploy-vps.sh` | 2 aplicações; linha 163 do script | Passou |
| F-21 | Uso gravado em sucesso e em erro (HTTP, tempo, rede, resposta inválida); falha de gravação só loga o nome do erro | `ia.service.ts` `chamar`, `uso-openai.service.ts`, spec | Passou |
| F-22 | OpenAI só quando regras não entendem, só no passo `assunto`/`mais`, depois do aviso | Rodei o nó "Aplicar regras" (`conversa.n8n.spec` e meu spec) | Passou |
| F-22 | Cancelar, menu, urgência e denúncia da lista não chamam a OpenAI | Spec do dev + meu spec; urgência sai antes no `ConversaService` | Passou |
| F-22 | Falha cai no menu numerado sem perder a conversa | Spec do dev (falha e erro de rede) | Passou |
| F-22 | Denúncia nunca vai à OpenAI | Só para palavras da lista `PARECE_DENUNCIA` | **Falhou** (A-1) |
| F-23 | `/chatbot/web/*` usa o mesmo `ConversaService.responder` (`web:true`) | `web.controller.ts` 56-85 | Passou |
| F-23 | Telefone "Qual telefone com DDD?" sem oferecer número | `conversa.service.ts` 198-201, spec | Passou |
| F-23 | UUID v4 validado no Next e no Nest; token e chave do n8n só no servidor Next | `api/conversa/backend.ts`, `web.controller.ts` | Passou |
| F-23 | sessionStorage por aba, 10 min, reabrir, apagar, texto como texto | `guardado.ts`, `conversa-web.tsx` (leitura; `whitespace-pre-wrap`, sem HTML); não executei no navegador | Passou por leitura |
| F-23 | Limite 30 msgs/10 min mostra aviso | Executei: 31ª recebe aviso, da 32ª em diante a resposta é `''` e o chat mostra erro genérico | Falhou parcialmente (M-1) |
| F-23 | Corpo grande e outra origem recusados | `lerCorpo` 16 KB, `sec-fetch-site: cross-site` recusado; cliente sem navegador passa (risco aceito, sem limite por IP) | Passou, ver B-3 |
| F-24 | Só a situação; sem texto da resposta, nome, telefone, relato, anexos | `consultarNoWeb`; teste meu: texto "RESPOSTA SECRETA" não sai | Passou |
| F-24 | Inexistente e malformado: mesma frase; malformado nem chega ao banco | Executei (3 entradas, 1 mensagem, 1 consulta ao banco) | Passou |
| F-24 | Denúncia sem decisão: mesma frase do inexistente | `ItemService.consultar` não filtra tipo; `consultarNoWeb` nem recebe o tipo | **Falhou** (A-2) |
| F-24 | Limite por sessão (10/10 min); outra sessão não afetada | Executei | Passou |
| F-24 | Protocolo não sequencial | `gerarProtocolo`, `MT-` + 12 caracteres base 32 aleatórios (60 bits); leitura | Passou |
| F-24 | Sem limite por IP | Decisão do usuário; só documentado (ver Riscos) | Documentado |
| F-25 | "comprovante" fora de código, rotas, PDF, testes | `grep -rIi comprovante` em backend, frontend, backend-python, n8n, compose, docker: 0 ocorrências. Resta só em `docs/` (qa, backlog, requisitos, implementacao, `docs/rag/inventario-fontes.md`), histórico | Passou |
| F-25 | Botão "Baixar minuta", PDF em memória, só da sessão que registrou, 5 min | `conversa-web.tsx:247`, `web.controller.ts` `minuta`, `lerMinuta` por sessão; não baixei o PDF no navegador | Passou por leitura |
| F-26 | SQL documentada em `docs/uso-openai.md` | Arquivo existe (30 linhas); não executei as consultas | Parcial, consultas não executadas |
| F-27 | Anexos pelo web | Não feita (Could, declarado) | N/A |

## Problemas

### Altos

**A-1 Denúncia sem palavra da lista vai (mascarada) à OpenAI, contra a decisão 7 do usuário**
- Onde: `n8n/workflows/WF-06.json`, nó "Aplicar regras", `PARECE_DENUNCIA` (só lista de palavras) e fim de `classificar()`; `ia.service.ts` `classificar`.
- Reproduzir: `backend/src/modules/chatbot/qa-parte5.spec.ts` (`it.fails`). Em manual: enviar "oi", depois "o diretor do posto cobra dinheiro por fora para marcar vaga" (ou "a enfermeira ameaça os pacientes que reclamam"). Passo `assunto` ou `mais`, sem palavra da lista.
- Esperado: nenhum texto de denúncia chega ao provedor, e o aviso ("nunca o relato de denúncia") é verdadeiro.
- Obtido: o nó devolve `ferramenta.nome = 'classificar'` e o texto, mascarado só de e-mail e números, segue à OpenAI (até 4000 caracteres). O aviso inicial (WF-06 `AVISO`, `AVISO_INICIAL` em `conversa-web.tsx`, e a Parte 5 do `conversa.n8n.spec`) afirma o contrário. O dev já reportou o risco; confirmo e classifico como Alto porque quebra uma decisão explícita e o aviso fica falso.
- Correção mínima proposta (qualquer uma serve; a 1 e a 3 juntas são o melhor custo):
  1. Limitar o que vai à classificação: só enviar quando o texto tiver até ~120 caracteres e sem relato longo. Acima disso, não chamar a OpenAI e perguntar "Você quer tirar uma dúvida, fazer um pedido ou registrar uma manifestação?" (menu, sem IA). Denúncia costuma ser narrativa longa.
  2. Ampliar `PARECE_DENUNCIA` (cobra, dinheiro por fora, ameaça, ameaçar, esquema, superfaturamento, favorecimento, perseguição, propina, "por fora", "mau uso", "desvio").
  3. Reescrever o aviso para o que é verdade: "o relato só fica fora do provedor se você disser que é uma denúncia; em dúvida, escolha 'denúncia' no menu" e oferecer o menu antes da classificação ("Envie 'denúncia' se for o caso").
- O problema persiste enquanto a lista for a única barreira; não há como garantir só por palavras.

**A-2 Consulta de protocolo no web revela a existência e a situação de denúncia sem decisão**
- Onde: `conversa.service.ts` `consultarNoWeb` (364-377), `item.service.ts`/`prisma-item.repository.ts` `consultar` (sem filtro de tipo; devolve só `situacao`, `resultadoTriagem`, `texto`, sem o tipo).
- Reproduzir: registrar uma denúncia no web, pegar o protocolo, abrir outra aba (outra sessão) e enviar "consultar protocolo" e o número.
- Esperado (backlog F-24 e pedido do QA): mesma frase "Não encontrei um registro com esse protocolo." para inexistente, malformado e denúncia sem decisão.
- Obtido: "Situação: Aguardando análise." para a denúncia. O `implementacao.md` diz que a denúncia tem a mesma frase; não tem, e não consta em "Divergências".
- Correção mínima: o repositório devolver também `tipo` (ou um booleano `denuncia`) e `consultarNoWeb` tratar denúncia sem resposta publicada como inexistente. Protocolo é de 60 bits, então o risco prático é baixo, mas o critério é explícito e a denúncia é sigilosa.

### Médios

**M-1 Web: acima de 30 mensagens em 10 min a resposta vira string vazia**
- Onde: `conversa.service.ts` 171-172 (`return ... : ''`); `api/conversa/route.ts` e `conversa-web.tsx` (`!corpo.resposta`).
- Reproduzir: `qa-parte5.spec.ts` (`it.fails`): 33 mensagens na mesma sessão com `web:true`. No navegador, a partir da 32ª mensagem aparece "Sua mensagem continua aqui. Tente enviar de novo." em vez do aviso de limite; reenviar repete o erro.
- Esperado: o mesmo aviso de limite (ou 429 com texto claro) em todas as mensagens acima do limite.
- Obtido: só a 31ª recebe o aviso; no WhatsApp o silêncio é intencional, no web vira erro enganoso.
- Correção: no `web.controller` devolver o aviso sempre (ou 429 com `mensagem`), ou o `ConversaService` devolver `AVISO_LIMITE` quando `web`.

**M-2 `texto_legivel` não reprova texto com letras trocadas sem caractere de controle**
- Onde: `ingestao/extrair.py` 61-76.
- Reproduzir: `texto_legivel("7HUDSXWLFD PHGLFDPHQWRV GR PXQLFLSLR")` devolve `True`. No PDF do teste (sem mapa) o lixo tinha `\x03` no lugar dos espaços e foi reprovado; outro PDF cujos códigos de glifo caiam em letras e espaço normal passaria e seria indexado como "indexado".
- Esperado: texto sem sentido não é indexado.
- Obtido: só CJK, U+FFFD, uso privado, controle e mojibake `Ã§` são detectados.
- Correção: acrescentar um teste de plausibilidade (ex.: proporção de palavras com vogais acentuadas ou presença de palavras comuns do português, ou comparar com o OCR quando pypdf e pdftotext divergirem muito).

### Baixos

- **B-1** `texto_legivel` conta o `\x0c` (quebra de página do `pdftotext`) como suspeito: um PDF de 1 página com menos de ~100 caracteres úteis tem o pdftotext reprovado (observado: o PDF de teste, 1 pagina curta, deu `False` para um texto correto). Cai no OCR, que é lento e menos exato. Remover `\x0c` da classe.
- **B-2** `UsoOpenAi` grava `sucesso=true` quando a OpenAI responde JSON válido que não passa em `classificacaoSchema` ou `respostaSchema`; a taxa de erro do F-26 fica subestimada. Registrar `RESPOSTA_FORA_DO_ESQUEMA` depois da validação.
- **B-3** A proteção "outra origem" do Next só olha `Sec-Fetch-Site: cross-site`; clientes sem navegador (curl) passam. É coerente com a decisão de não limitar por IP; só documentar.
- **B-4** No passo `duvida` (cidadão escolhe "tirar uma dúvida"), a pergunta vai ao WF-01/WF-02 e à OpenAI mesmo com palavras de denúncia (`PARECE_DENUNCIA` só vale em `assunto`/`mais`). Só é grave junto com A-1; incluir a mesma checagem.
- **B-5** `implementacao.md` diz que a imagem Docker não foi construída; agora foi (ok, 40 testes passam dentro dela).
- **B-6** `npm test` do frontend não roda no Node 22.22.1 local (`ERR_NO_TYPESCRIPT`), então `tests/conversa-guardado.test.mjs` não foi executado por mim. Pré-existente.

## Paridade com o chat antigo (apenas lacunas; os dois continuam existindo)

O `/atendimento` (trilha anônima e formulário do CEAF) segue no código e na home; nada foi removido. Lacunas do chat novo frente ao antigo:
- Sem referências de cadastro do CEAF (UUIDs de modalidade, serviço, cadastro). O chat novo coleta cenário, município, item e motivo.
- Sem a opção "manifestação sem texto livre armazenado" (eventos estruturados da trilha anônima); o novo guarda o texto no Redis e no banco.
- Sem anexos pelo web (F-27 não feita); a ciência avisa isso.
- Sem "Nova conversa" em paralelo (decisão 3) e sem histórico entre abas.
- Sem mensagem espontânea de encerramento por inatividade no web (só ao reabrir ou enviar).
- Consulta de protocolo no web só mostra a situação (sem o texto da resposta aprovada).
Por isso a aposentadoria do antigo continua pendente de decisão do usuário.

## Regressões

Suíte backend (297 + 56 e2e) e Python (40) passam; WhatsApp (`whatsapp.controller.spec`, `conversa.service.spec`), solicitação, manifestação, denúncia, urgência e anexos da Parte 4 cobertos pelos testes existentes, sem falhas. Não testei com WhatsApp real nem n8n real. Correções M-1, M-2, M-3 e B-5 da Parte 4 constam no código (`conciliarAnexo`, `retomar_segundo_plano`, `VER_TEXTO`, revogação do blob); não as reexecutei além da suíte.

## Riscos aceitos (só documentados)

- Sem limite por IP, sem teto de gasto e sem CAPTCHA no `/atendimento/conversa`: qualquer pessoa gera custo na OpenAI e o limite por sessão se burla trocando o UUID (decisões do usuário 5 e 6, R-20).
- Consulta por protocolo sem telefone: protege a entropia do protocolo (60 bits) e o limite por sessão, que também se burla trocando o UUID; não cria enumeração viável, mas não a impede.

## Teste novo

`backend/src/modules/chatbot/qa-parte5.spec.ts`: `it.fails` para A-1 e M-1 (viram erro quando o dev corrigir, e então devem virar `it` normal) e verificações de consulta web (malformado, sem texto da resposta, limite por sessão).

## Parecer final

**REPROVADO.** Abertos: A-1 (denúncia sem palavra da lista chega à OpenAI) e A-2 (consulta web revela denúncia sem decisão). Corrigidos A-1 e A-2, e preferencialmente M-1, a Parte 5 pode ser reavaliada; M-2, B-1 e B-2 podem ir para a próxima rodada.

## Revalidação da Parte 5 (17/12/2026)

Parecer: **APROVADO** (sem Crítico ou Alto abertos).

Comandos: backend `tsc` ok, `lint` sem avisos, `npm test` 31 arquivos, 304 passaram (2 xfail esperados), `test:e2e` 56 passaram; Python `pytest` 40 passaram (código atual montado na imagem `qa-py-p5`). Frontend e navegador não reexecutados.

| Item | Verificação | Resultado |
|---|---|---|
| A-1 | `qa-parte5.spec.ts` (sem `it.fails`): "o diretor do posto cobra dinheiro por fora..." não chama `classificar`; texto acima de 120 caracteres cai no menu sem IA; aviso reescrito (WF-06 e `conversa-web.tsx`) | Corrigido |
| A-2 | Teste: denúncia sem resposta publicada tem a mesma frase do inexistente | Corrigido |
| M-1 | Teste de 33 mensagens no web: recebe aviso de limite, não vazio | Corrigido |
| M-2 | `texto_legivel("7HUDSXWLFD PHGLFDPHQWRV GR PXQLFLSLR DWULEXLFDR")` agora `False`; texto português correto `True`; PDF Chrome e PDF sem mapa seguem legíveis (OCR) | Corrigido |
| B-1, B-2 | `\f` não conta mais; resposta fora do esquema grava `RESPOSTA_INVALIDA` (leitura do diff e testes) | Corrigidos |
| Consulta de protocolo | Só a situação, formato validado antes do banco, sem limite (decisão do usuário substitui o limite do backlog F-24) | Conforme decisão |

Risco residual (Médio, aceito e documentado pelo dev): denúncia curta (até 120 caracteres) sem nenhuma palavra da lista, a partir da 2ª mensagem, ainda pode ir mascarada à OpenAI. O aviso agora diz isso com exatidão. Recomendo oferecer o menu "dúvida, pedido, manifestação, denúncia" antes da classificação em uma próxima rodada.

## Unificação da geração do RAG em 17/12/2026

**Parecer técnico local: APROVADO.** Validação de `feat/unifica-rag` sobre `1566aaf`, com a integração de `ef6aab5` preparada localmente. Foram usados dados fictícios em todas as verificações. A chamada à OpenAI real prevista na etapa F permanece pendente.

### Matriz de aceite

| Critério | Evidência | Resultado |
|---|---|---|
| Uma geração para os dois canais e busca preservada | `FerramentasController`, `RespostaService`, WF-02 e e2e confirmam a rota `responder`, a remoção de `responder-duvida` e a busca em `buscar-trechos`. A resposta usa até cinco trechos. | Passou |
| Fonte, acentuação, continuação e classificação de serviço | Testes do WF-02 e e2e, mais teste local coordenado pelo lead com WF-01, WF-02 e WF-06 reimportados no n8n 3.5.6, NestJS e PostgreSQL reais e OpenAI simulada. WEB e WHATSAPP devolveram “terapêutica” e `Fonte:`. A continuação e a classificação com `OUTROS` funcionaram. A reentrega preservou a resposta sem nova chamada ao provedor. | Passou com provedor simulado |
| Contingência sem evidência, sem chave ou em erro | Testes do serviço e do WF-02, mais consulta local com documento desativado, retorno `SEM_EVIDENCIA`, HTTP 503 simulado e backend sem chave. O fluxo indicou o canal oficial. Sem chave, o contador do simulador permaneceu igual. | Passou no ambiente local |
| Denúncia antes da OpenAI, inclusive no contexto | Executei quatro textos fictícios, incluindo alegações em forma de pergunta, nos estados `assunto`, `mais` e `duvida` para os dois canais. As 24 combinações deixaram de acionar a classificação e o fluxo de dúvida. Dois controles de pergunta administrativa entraram no fluxo. Os testes do serviço e da busca direta cobrem bloqueio antes da vetorização e geração. O teste local dos três relatos interrogativos preservou os contadores do simulador no portal, no WF-06 do WhatsApp e na entrada do chat antigo. | Passou nos cenários verificados |
| Telemetria sem conteúdo de conversa, telefone ou protocolo | `geracao.service.spec.ts`, `embedding.service.spec.ts` e inspeção de `UsoOpenAi`. O teste local conferiu linhas de classificação, vetorização e redação por canal, com custo, versão e código HTTP curto em caso de falha. A busca pelos quatro marcadores fictícios de conteúdo, relato, telefone e protocolo ficou vazia nos logs de NestJS, n8n e simulador. | Passou |
| Três casos de prompt injection e validação da saída | `resposta.service.spec.ts` verifica documento com instrução para aprovar, pedido de prompt e pedido de diagnóstico. A suíte também cobre termos de aptidão no texto e na fonte, reserva de vaga, diagnóstico, URLs fora das fontes e limite de trechos. | Passou com respostas simuladas |
| Orientações visíveis no painel | Testes da fachada e consulta local à view `analitico.vw_atendimentos_semanais` confirmaram registros `ORIENTAR` dos dois canais, inclusive duas orientações WEB seguidas. A view identifica WEB como `PORTAL` e WHATSAPP como `CHATBOT`. | Passou para a contagem no painel |
| Auditoria, chat antigo, paleta e documentação | Diff de rótulos de motivo e ferramenta, recuperação do campo de texto após erro e configuração SIMT. Conferi os documentos integrados e a seção de imagens no GHCR com build no runner e pull na VPS. | Passou por inspeção, build e lint dos arquivos alterados |

### Comandos executados pelo QA

| Comando | Resultado |
|---|---|
| Backend `npm exec --no -- tsc --noEmit --incremental false` | Passou |
| Backend `npm run lint` | Passou |
| Backend `npm test` | 346 passaram e duas falhas esperadas preexistentes no cenário M-13 |
| Backend `npm run test:e2e` | 59 passaram |
| Backend `npm run test:integracao -- --no-file-parallelism` | 46 passaram com PostgreSQL, Redis e Mailpit descartáveis |
| Frontend `NEXT_TELEMETRY_DISABLED=1 npm run build` | Passou, com 32 páginas geradas. O Next.js ignorou o lockfile da pasta pai, fora da raiz Git |
| Frontend `npm test` na imagem Node 24 do CI e `npm run lint --` nos quatro arquivos integrados | Seis testes passaram e lint passou |
| `docker compose --profile '*' config --quiet` e `git diff HEAD --check` | Passaram |

### Pendências e riscos

- **Médio · Cobertura das perguntas em texto livre.** Reproduzi `Onde agendo tomografia?`: a triagem local recusou a consulta porque “tomografia” está fora do vocabulário permitido. O mesmo filtro protege a busca direta. Com termos aceitos, por exemplo `Como agendo consulta especializada?`, o fluxo prossegue. A decisão de restringir a entrada prioriza a proteção do relato. Perguntas legítimas fora do vocabulário exigem reformulação ou orientação pelo canal oficial. [Triagem local](../backend/src/modules/ia/protecao-denuncia.ts)
- **RF05 · Encaminhamento humano pendente.** A orientação sem evidência aparece no agregado quando há vínculo com o serviço. Ainda falta um item que o servidor possa abrir para revisar a dúvida e a confirmação desse encaminhamento ao cidadão. Essa entrega está registrada na etapa 4 do plano do Daniel. [Plano](plano-daniel.md#7-etapa-4-sem-evidência-encaminhar-a-um-servidor-rf05)
- **Baixo · Teste de recuperação de senha intermitente.** O dev observou uma falha no limite de expiração do token em uma rodada. Os 46 testes passaram na repetição integral do QA e também na repetição do dev. O teste e o código de recuperação são anteriores à unificação. [Teste de integração](../backend/test/recuperacao-senha.integration.ts)
- **Homologação externa pendente.** A sessão estava sem `OPENAI_API_KEY`. As chamadas ao provedor real e o transporte pela Meta ficaram sem verificação. Os testes com o provedor simulado comprovam o contrato e os casos exercitados. O desligamento previsto do modelo padrão em 14/01/2027 está documentado junto dos parâmetros de modelo e preço. [Configuração de uso da OpenAI](uso-openai.md)


---

# Parte 7 e 8: chat Streamlit, áudio e RAG unificado (QA de 17/12/2026, branch feat/chat-streamlit, df048f0)

## Parecer: REPROVADO

Motivo: 1 achado Alto aberto (QA-P8-01: áudio falado vai à OpenAI antes de qualquer filtro de denúncia ou dado pessoal). Não há Crítico. Todos os comandos automáticos passam. A validação em navegador real (F-52) e a homologação com OpenAI real não foram feitas por este QA.

## Comandos executados (resultado real)

| Comando | Resultado |
|---|---|
| `backend`: `npx tsc --noEmit` | exit 0 |
| `backend`: `npm run lint` (oxlint type-aware) | exit 0, sem achados |
| `backend`: `npm test` | 39 arquivos, 456 passaram, 2 expected fail |
| `backend`: `npm run test:e2e` | 3 arquivos, 61 passaram |
| `backend`: integração `operacao`, `rag`, `seed` (PostgreSQL 17 + pgvector 0.8.2 e Redis 7 descartáveis, init do Compose) | 3 arquivos, 50 passaram. Primeira tentativa com pgvector 0.8.x antigo (imagem pg16 local) falhou na migration (versão da extensão), repetida com a imagem certa. Contêineres e a imagem baixada removidos. `recuperacao-senha` não rodou (exige SMTP). |
| `frontend`: `npx tsc --noEmit` | exit 0 |
| `frontend`: `npx eslint` | exit 0 |
| `frontend`: `npm run build` | passou |
| `frontend`: `npm test` | NÃO VERIFICADO: o Node 22.22.1 do ambiente falha com `ERR_NO_TYPESCRIPT` |
| `backend-python`: `pytest` | 58 passaram (+1 xfail novo deste QA) |
| `chat-streamlit`: `pytest tests` | 30 passaram |

Não tocados: contêineres `chat-medicao` e `ficdev-rf05-qa-redis-1`.

## Matriz de critérios

Legenda de evidência: AUTO = suíte automática que passou; LEI = li o código; NV = não verificado por este QA.

### 1. Parte 7 (Streamlit)

| Critério | Verificação | Resultado |
|---|---|---|
| Iframe em `/atendimento/conversa`, mesmo host, só o chat em Streamlit (CA-ST-01) | LEI `frontend/app/(acesso_cidadao)/atendimento/conversa/page.tsx` (iframe `/chat/?embed=true`, `title`, aviso `role=alert` se o health falha); build passou | Passou (código) |
| CSP: `frame-ancestors 'self'` no Streamlit, `frame-src 'self'` na página (CA-ST-18) | LEI `chat-streamlit/servidor.py` e `next.config.ts`. Teste com página de outra origem em navegador: NV | Passou no código; NV em navegador |
| Websocket por `/chat/`, 10 min parado (CA-ST-02) e `skipTrailingSlashRedirect` | LEI `next.config.ts`. Teste pelo proxy real: NV (dev registra teste local) | NV |
| IP real, cabeçalho forjado (F-46) | AUTO `ip-cidadao.spec.ts` (aceita só de faixa privada, ignora forjado, ignora não-IP); LEI `ipDoCidadao` | Passou. Ressalva QA-P7-01 |
| Histórico no localStorage, 30 msgs só texto, 15 min, apagar, navegador bloqueado | AUTO `chat-streamlit` (`logica.historico_valido`, AppTest); LEI `componente/index.html`. Reabrir a aba com relógio real: NV | Passou (código e AppTest) |
| Anexos no chat web (imagem, vídeo, áudio), 50 MB, denúncia sem mídia, fora de coleta recusado | AUTO `web.controller.spec.ts`, e2e; LEI `web.controller.ts:receberAnexo`. 5 min de vídeo: ver QA-P8-02 | Passou, com ressalva QA-P8-02 |
| Remoção do código React (F-50) | `grep` de `api/conversa`, `conversa-web`, `guardado` em `frontend/` sem ocorrência; só resta `/api/atendimento` (atendimento guiado) | Passou |
| Limites de memória (F-51) | LEI `compose.yaml` (`mem_limit`/`memswap_limit` 400m, `pids_limit`, `cpus`); medição de processo no `docs/implementacao.md`. Medição em contêiner: NV (o dev também não mediu) | Passou na configuração; medição NV |
| Paridade WhatsApp x web (D-ST-1) | AUTO `conversa.n8n.spec.ts` (WF-06 x serviço) | Passou |
| Inferência de serviço e desempate (CA-ST-06/07/08) | AUTO `conversa.n8n.spec.ts`, `conversa.spec.ts` | Passou |
| Texto acima de 120 caracteres: resumo curto, depois menu, sem OpenAI (F-48) | AUTO nos mesmos specs | Passou |
| Token nunca no navegador; Streamlit só chama `/chatbot/web/*`; sem log de conversa | LEI `cliente.py`, `app.py`, `.streamlit/config.toml` (`showErrorDetails=false`, log `warning`, stats off) | Passou |
| Acessibilidade, celular 375 px, teclado (F-52) | NV (exige navegador real) | NV |

### 2. Áudio

| Critério | Verificação | Resultado |
|---|---|---|
| Local só em denúncia | LEI `conversa.service.ts:293-300` `motorDeAudio`: denúncia, sem conversa, passos fora de menu/dúvida/protocolo e fora da solicitação vão ao Whisper local; AUTO `audio.service.spec.ts` | Passou para denúncia declarada. Falha no contorno: QA-P8-01 |
| OpenAI nos demais, `UsoOpenAi` sem conteúdo | LEI `transcricao.service.ts` (só modelo, tokens, custo, duração, erro curto; `workflow CHAT_AUDIO`); AUTO `transcricao.service.spec.ts`. Chamada real: NV | Passou (código e AUTO) |
| Denúncia: áudio guardado como evidência e nada na OpenAI | LEI `audio.service.ts:atender`: só guarda com `motor === 'LOCAL'` e denúncia; AUTO spec | Passou |
| 5 min e 50 MB | LEI `audio.py` (50 MB em `Content-Length` e em fluxo, 300 s), `web.controller.ts` (50 MB), `anexo.service.ts` (vídeo 300 s); AUTO `test_audio.py` | Passou, com ressalva QA-P8-02 (duração desconhecida) |
| Tipo real pelo cabeçalho, formatos ogg/mp3/m4a/webm/wav | LEI `audio.service.ts` (`tipoReal`, `EXTENSOES`); AUTO | Passou |
| Aviso de privacidade | LEI `app.py:AVISO_AUDIO`, `conversa.ts` (`TEXTO_ANEXOS`, `CIENCIA_DENUNCIA`), `docs/audio.md`. O texto é verdadeiro para o que o código faz, mas não cobre o que é dito no menu (QA-P8-01) | Passou com ressalva |
| Logs sem conteúdo | LEI: `audio.service.ts` loga só `erro.name`; `audio.py` sem log | Passou |
| Gravação `st.audio_input` com microfone | NV (navegador real) | NV |

### 3. RAG unificado

| Critério | Verificação | Resultado |
|---|---|---|
| Uma só geração: `buscar-trechos` + `responder`, sem `responder-duvida` | `grep` em `backend/src`, `n8n/` e `frontend/`: nenhuma ocorrência (restam menções em docs e uma asserção de rota ausente em `ferramentas.e2e-spec.ts`); WF-02 tem um nó `Buscar no acervo` chamando `/chatbot/ferramentas/responder`, timeout 12 s, `limite: 5`, `canal` | Passou |
| Fonte com página | LEI `resposta.service.ts` (`textoDaOrigem`) e WF-02 (`titulo (local)`, `Fonte:`); AUTO `resposta.service.spec.ts`, `wf02.n8n.spec.ts`. Reimportação no n8n real: NV por este QA (o QA anterior registrou o teste local com provedor simulado) | Passou (AUTO) |
| Trava apto/inapto, promessa, diagnóstico | LEI `PROIBIDO` normalizado sem acento; AUTO | Passou |
| `jsonAscii` e acentos ("terapêutica") | LEI `ferramentas.controller.ts:37`; AUTO e2e | Passou |
| `UsoOpenAi` por chamada da geração, sem conteúdo | LEI `geracao.service.ts` (`finally`) | Passou |
| Pergunta de denúncia/dado interno não chega à geração | LEI `consultaAdministrativa`, `PEDIDO_INTERNO_OU_CLINICO` em `resposta.service.ts`; AUTO | Passou |
| Prompt injection: trecho malicioso e pedido do prompt | LEI: instruções tratam trechos como dados, saída validada por schema estrito, URLs só dos trechos, `PROIBIDO`; AUTO existente. Teste com modelo real: NV | Passou (AUTO), NV com OpenAI real |

## Problemas

### Alto

**QA-P8-01. Áudio falado vai à OpenAI antes de qualquer filtro de denúncia, nome, telefone ou protocolo.**
- Onde: `backend/src/modules/chatbot/conversa.service.ts:293-300` (`motorDeAudio`) e `docs/audio.md` (tabela de motores).
- Passos: (1) abrir sessão web nova e mandar "oi" (conversa no passo `menu`/`duvida`) ou escolher "tirar uma dúvida"; (2) enviar áudio (`POST /chatbot/web/audio` ou WhatsApp) dizendo "quero denunciar o servidor fulano que cobra propina no posto de saúde"; (3) alternativamente, na coleta de solicitação, dizer o nome e o telefone no áudio; ou, no passo `protocolo`, dizer o protocolo.
- Esperado: `docs/decisoes.md` (17/12) diz "Relato de denúncia nunca vai à OpenAI. Nome e telefone nunca vão", e `docs/audio.md` diz "Nunca nome, telefone ou protocolo vão junto". Um áudio ainda sem classificação não deveria sair da infraestrutura.
- Obtido: nesses passos `motorDeAudio` devolve `OPENAI` e o áudio inteiro é enviado a `/audio/transcriptions` antes de o texto passar pelo `PARECE_DENUNCIA`, pelo mascaramento ou pela regra de urgência. Os filtros de texto não alcançam o áudio. O menu é justamente onde o cidadão escolhe "denúncia", então não é "claramente outro assunto". Verificado por leitura do código; chamada real à OpenAI NV.
- Sugestão (para o dev decidir): transcrever sempre localmente e usar a OpenAI só para o texto já filtrado e mascarado; ou, no mínimo, restringir a OpenAI ao passo `duvida` e tirar `menu`, `protocolo` e a coleta de nome e telefone. Se o PO aceitar o risco, registrar em `docs/decisoes.md` e rebaixar para Médio com o aviso ao cidadão dizendo que o que for falado nesses passos vai à OpenAI.

### Médio

**QA-P8-02. A checagem de 5 minutos falha aberta.**
- Onde: `backend-python/midia/ferramentas.py:98-102` e `backend/src/modules/anexo/anexo.service.ts:244-272` (`passaDeCincoMinutos`); `backend-python/audio.py:73`.
- Passos: enviar áudio ou vídeo cuja duração `ffprobe` devolve como `N/A` (por exemplo webm gravado no navegador por MediaRecorder, sem duração no contêiner); ou deixar o backend-python fora do ar ao enviar vídeo.
- Esperado: recusa por limite de 5 minutos, ou recusa por duração desconhecida.
- Obtido: `duracao()` devolve `None`, `_tratar` só compara se `segundos is not None`, e o anexo de vídeo segue se o Python não responde (comentário do próprio código). No áudio, o limite então só é contido pelo prazo de 240 s do Whisper e pelos 50 MB. Teste de confirmação em `backend-python/tests/test_qa_parte78.py` (xfail enquanto aberto). `ffprobe` não existe neste ambiente: o comportamento do `N/A` real é NV, deduzido do código.

**QA-P7-01. Limite por IP depende de configuração externa que não é verificada.**
- Onde: `chat-streamlit/logica.py:ip_do_cidadao`, `backend/src/modules/chatbot/ip-cidadao.ts`, `conversa.service.ts:538`.
- Passos: subir a stack sem o proxy mandando `X-Real-IP` (ou com proxy que apenas acrescenta a `X-Forwarded-For`), e mandar mais de 150 mensagens em 10 min de um cliente.
- Esperado: um cidadão não bloqueia os outros (CA-ST-17).
- Obtido: sem o cabeçalho, `ip_atual()` devolve `None`, vale o IP do contêiner do Streamlit e todos dividem o mesmo balde de 150 mensagens em 10 min (um usuário trava o chat de todos, exceto urgência). Com proxy que acrescenta, o primeiro elemento de `X-Forwarded-For` é o que o cliente mandou e pode ser forjado para fugir do limite. O `docs/deploy-vps.md:213-224` descreve a configuração correta (sobrescrever), mas nada no código ou no health alerta quando ela falta. Proxy real: NV.

### Baixo

- **QA-P8-03. Gravação que falhou é reenviada a cada interação.** `chat-streamlit/app.py:170-174`: se `enviar_voz` falha (`Falha`), a gravação continua no widget e o próximo rerun (qualquer clique ou texto) chama `enviar_voz` de novo com novo `mensagem`, podendo duplicar o envio quando o backend tinha processado. Por leitura; AppTest não executado para este caso.
- **QA-P8-04. `max_completion_tokens: 500` no modo JSON** (`geracao.service.ts`): resposta de até 1200 caracteres mais JSON pode truncar, cair em `lerResposta` inválido e virar orientação ao canal oficial sem aviso de causa. Degrada com segurança, mas silencioso (visível só em `UsoOpenAi` como `RESPOSTA_INVALIDA`).
- **QA-P7-02. Duas abas compartilham a mesma chave do localStorage** (`atendimento:conversa`): a última a gravar vence e o histórico da outra some ao recarregar. Comportamento de projeto, sem aviso na tela.
- **QA-P7-03. `__pycache__/*.pyc` versionados** (10 arquivos em `backend-python/`): qualquer `pytest` suja a árvore de trabalho. Remover do índice e pôr no `.gitignore`.
- **QA-P7-04. Streamlit cai depois de a página abrir:** o iframe mostra a resposta de erro do proxy; o aviso amigável só aparece se o health falha na hora de renderizar (`page.tsx`). Por leitura.

## Não verificado (precisa de ambiente que este QA não tem)

- F-52: navegador real (desktop e 375 px), websocket de 10 min pelo proxy real, `frame-ancestors` contra página de outra origem, foco e leitor de tela, `st.audio_input` com microfone.
- Homologação com OpenAI real e WhatsApp de teste: transcrição, `UsoOpenAi` com linha nova, "terapêutica" e fonte com página no n8n reimportado.
- Medição de RAM no contêiner (imagem do Streamlit não construída).
- `npm test` do frontend (Node sem suporte a TypeScript); integração `recuperacao-senha` (SMTP); `ffprobe` e Whisper reais.

## Testes escritos por este QA

- `backend-python/tests/test_qa_parte78.py`: `test_audio_sem_duracao_conhecida_nao_passa_pelo_limite_de_5_min` (xfail esperado, QA-P8-02). Quando o achado for corrigido, o teste passará de "xfail esperado" para falha: trocar `expectedFailure` por teste normal.

## Para aprovar

Corrigir ou aceitar formalmente (com decisão em `docs/decisoes.md`) o QA-P8-01. Recomendado também QA-P8-02 e a nota de proxy do QA-P7-01. Depois disso, repetir apenas os specs de áudio e rodar a F-52 em navegador real.


---

# Parte 7 e 8: revalidação, ciclo 2 de 2 (17/12/2026, branch feat/chat-streamlit, be9962b)

## Parecer: APROVADO (com ressalvas e validação em ambiente real pendente)

Nenhum Crítico ou Alto aberto. Todos os comandos automáticos passam. A aprovação cobre o que o código e as suítes provam. O que só se valida em ambiente real está listado abaixo e continua condição para publicação.

## Comandos executados (resultado real)

| Comando | Resultado |
|---|---|
| `backend`: `npx tsc --noEmit` | exit 0 |
| `backend`: `npm run lint` | exit 0 |
| `backend`: `npm test` | 39 arquivos, 463 passaram, 2 expected fail |
| `backend`: `npm run test:e2e` | 3 arquivos, 61 passaram |
| `backend`: integração `operacao`, `rag`, `seed` (PostgreSQL 17 + pgvector 0.8.2 com o init do Compose e Redis 7, descartáveis) | 3 arquivos, 50 passaram. Contêineres `qa2-pg` e `qa2-redis` removidos. Nenhuma imagem baixada (usei imagens locais já existentes). `recuperacao-senha` não rodou (exige SMTP). |
| `frontend`: `tsc --noEmit`, `eslint`, `npm run build` | exit 0, exit 0, build passou |
| `frontend`: `npm test` | NÃO VERIFICADO (Node do ambiente sem suporte a TypeScript, como antes) |
| `backend-python`: `pytest` (venv fora do repositório) | 59 passaram (o xfail do QA-P8-02 virou passe) |
| `chat-streamlit`: `pytest tests` | 31 passaram |

Árvore de trabalho limpa após os testes (`git status` só mostra `.claude/`). Não toquei em `chat-medicao` nem em `ficdev-rf05-qa-redis-1`.

## Revalidação dos achados

| Achado | Verificação | Resultado |
|---|---|---|
| QA-P8-01 (Alto) | LEI `conversa.service.ts` `motorDeAudio`: OPENAI só se há conversa, tipo não é denúncia, fluxo não é solicitação e passo é `duvida`. Menu, protocolo, coleta, primeira mensagem e "algo mais" vão ao Whisper local. AUTO `conversa.service.spec.ts` (+24 linhas) passou. `docs/audio.md` e `docs/decisoes.md` atualizados. | Corrigido |
| QA-P8-02 (Médio) | LEI `audio.py`: `segundos is None` com áudio exigido gera `ARQUIVO_INVALIDO`. `anexo.service.ts`: vídeo com duração `undefined` (ffprobe N/A, sem token ou Python fora do ar) é recusado. AUTO `test_qa_parte78.py` e `anexo.service.spec.ts` passaram. | Corrigido. `ffprobe` real: NV |
| QA-P7-01 (Médio) | LEI `ip-cidadao.ts`: aviso `Logger.warn` uma vez por processo quando falta `X-Cidadao-IP` (visto nos logs dos testes). `docs/deploy-vps.md` diz para sobrescrever `X-Real-IP` e não acrescentar a `X-Forwarded-For`. O aviso não impede nada: só informa. | Mitigado por aviso e documentação. Proxy real: NV |
| QA-P8-03 (Baixo) | LEI `app.py:171-178`: uma tentativa por `file_id`, mensagem "Não foi enviado" na falha. AUTO `test_app.py` (+11 linhas) passou. | Corrigido |
| QA-P8-04 (Baixo) | `geracao.service.ts` alterado (1 linha, tokens). Chamada real: NV | Aceito, NV com OpenAI real |
| QA-P7-03 (Baixo) | 10 `.pyc` removidos do índice, `.gitignore` atualizado; `pytest` não sujou a árvore | Corrigido |
| QA-P7-02, QA-P7-04 (Baixo) | Sem mudança (comportamento de projeto) | Abertos, aceitos |

## Resíduo aceito: denúncia falada já no passo de dúvida

Avaliação: aceitável, classificado como **Baixo/Médio-baixo, não bloqueia**. Motivos: (1) o cidadão já escolheu "tirar uma dúvida", então o contexto declarado não é denúncia; (2) nesse passo não se pede nome nem telefone; (3) o texto transcrito passa pelo fluxo normal, que detecta a denúncia e a trata como tal, e o áudio é apagado depois; (4) o aviso na tela do chat diz que "nos outros assuntos" o áudio vai à OpenAI; (5) a decisão está registrada em `docs/audio.md`. Ressalva: o vazamento é possível e a decisão cabe ao PO e ao usuário, que a aceitaram. Melhoria opcional: aviso mais explícito no passo dúvida ("não relate denúncia por áudio aqui"). Achado novo: **QA-P8-05 (Baixo)**, o aviso do chat web não diz que o mesmo vale se a pessoa relatar uma denúncia por engano no passo de dúvida.

## Regressões

Nenhuma encontrada. Contagens subiram (456 para 463 e 58 para 59) sem queda. O lado WhatsApp usa o mesmo `motorDeAudio`; a revisão do n8n (WF-01/02/06) não mudou neste commit.

## Só pode ser validado em ambiente real (continua pendente)

- F-52: navegador real (desktop e 375 px), teclado, foco, leitor de tela, `st.audio_input` com microfone.
- Proxy real: websocket de 10 min, `X-Real-IP` sobrescrito, `frame-ancestors` contra outra origem, limite de 55 MB; confirmação de que o aviso `IpCidadao` não aparece em produção.
- Homologação com OpenAI real e WhatsApp de teste: transcrição, linha nova em `UsoOpenAi`, acento ("terapêutica") e fonte com página no n8n reimportado, truncamento do JSON (QA-P8-04).
- `ffprobe` e Whisper reais; medição de RAM no contêiner; `npm test` do frontend; integração `recuperacao-senha`.

---

# QA do commit 92b3362 (triagem local de todo áudio antes da OpenAI)

Validação de `92b3362` sobre `be9962b`, branch `feat/chat-streamlit`. Só dados fictícios. Nenhum código de produção alterado. Teste novo: `backend/src/modules/ia/protecao-denuncia.qa-audio.spec.ts` (10 passam, 4 `it.fails` documentam as lacunas abaixo).

## Comandos

| Comando | Resultado |
|---|---|
| backend `tsc --noEmit` | sem erros |
| backend `npm run lint` | sem avisos |
| backend `npm test` | 41 arquivos, 487 passaram, 6 falhas esperadas (4 novas deste QA) |
| backend `npm run test:e2e` | 3 arquivos, 61 passaram |
| backend `test:integracao` | 50 passaram, 7 pulados; `recuperacao-senha` falhou (sem Mailpit, já conhecido). A porta 15434 já era usada pelo Postgres do `ficdev-rf05-qa`, então o teste rodou nele (cria e remove o próprio banco). Meus contêineres `qa-audio92-*` foram removidos; nada tocado em `chat-medicao` nem `ficdev-rf05-qa-redis-1`. |
| frontend `tsc`, `eslint`, `build` | sem erros |
| backend-python `pytest tests` (imagem python:3.14.11 descartável) | 57 passaram, 2 pulados |
| chat-streamlit `pytest tests` (idem) | 31 passaram |

## Matriz

| Regra | Verificação | Resultado |
|---|---|---|
| Todo áudio passa primeiro pelo Whisper local | LEI `audio.service.ts` `atender`: primeira chamada é `transcrever(..., 'LOCAL')`; spec "dúvida comum" confere `/transcrever` antes da OpenAI | passou |
| Relato de denúncia (qualquer passo) nunca vai à OpenAI e vira evidência | spec "denúncia falada no passo de dúvida"; `relato` bloqueia o 2º passo | passou para o que `pareceDenuncia` reconhece. Ver QA-A-01 |
| Áudio que só pede denúncia abre a coleta | spec "pedido curto"; tem texto local, não vai à OpenAI | passou (mais restritivo que a regra: a IA nunca ouve, documentado em `audio.md`) |
| Dúvida comum: OpenAI só no passo dúvida | spec + `it.each` | passou; falha da OpenAI cai no texto local (spec) |
| Frases de 9+ palavras | teste novo: 10 palavras não é pedido | passou |
| "quero denunciar o médico X por ..." | teste novo: não é pedido | passou |
| Denúncia misturada ("... porque o médico cobra propina") | teste novo | passou |
| Áudio sem texto, ruído, duração desconhecida | `local.ok` falso devolve aviso e descarta (finally) | passou (LEI + specs existentes) |
| Aviso coerente com o comportamento | `TEXTO_ANEXOS`, `AVISO_AUDIO` e `audio.md` dizem o mesmo; WF-06 com o mesmo texto (diff de 1 linha) | passou, com ressalva QA-A-03 |
| `UsoOpenAi` e logs sem conteúdo | `audio.service.ts` loga só `erro.name`; sem texto em log; uso registrado só pelo `transcricao.service` (código não mudou) | passou (LEI). Linha real: não verificado |
| Regressão web e WhatsApp | e2e 61, unit 487, integração 50, Streamlit 31 | sem regressão |

## Problemas

**QA-A-01 (Médio). Falso positivo de `pedidoDeDenuncia` libera relato curto sem palavra-chave.**
Passos: chamar `pedidoDeDenuncia('quero fazer uma denúncia contra o doutor João Silva')` (idem "da enfermeira Maria do posto", "sobre o diretor Pedro Alves"). Esperado: `false` (há um acusado nomeado, é relato). Obtido: `true`, porque a regex só exige "(quero) fazer uma denúncia" e o resto da frase (até 9 palavras) só é barrado se tiver termo de `PARECE_DENUNCIA`. Efeito em `atender`: o áudio não é guardado como evidência (`!pedido`) e sai da barreira do relato. Não chega à OpenAI neste commit, pois `!pedido` também impede o 2º passo; o dano é perda de evidência e nome de acusado tratado como "pedido". Teste: `it.fails` no arquivo novo. Sugestão: exigir que a frase termine após "denúncia" (ou só complemento neutro), em vez de aceitar qualquer cauda.

**QA-A-02 (Médio). Relato sem palavra-chave no passo de dúvida vai à OpenAI.**
Passos: no passo dúvida, áudio "o médico cobrou dinheiro de mim no posto" (ou "o enfermeiro me xingou na fila", "a médica bateu no meu filho"). Esperado: ficar local. Obtido: `pareceDenuncia` dá `false` nas quatro frases testadas (a lista tem "cobra", não "cobrou"), então o 2º passo envia o áudio à OpenAI. A barreira depende de lista de palavras; limitação já aceita no QA anterior, mas agora é o único controle antes da nuvem. Não bloqueia (o cidadão escolheu "tirar dúvida"), mas o aviso afirma "relato de denúncia ... nunca vai", o que é mais forte que a garantia real.

**QA-A-03 (Baixo). Aviso promete evidência que nem sempre existe.**
`AVISO_AUDIO`/`TEXTO_ANEXOS` dizem que relato "fica guardado como evidência". No passo dúvida, se o fluxo não virar denúncia (`depois !== 'denuncia'`), o áudio é descartado. Reescrever como "não vai à OpenAI" e, quando houver denúncia, "fica como evidência".

**QA-A-04 (Baixo). `it.each(['menu','protocolo','coleta'])` em `audio.service.spec.ts` é fraco (confirmado).**
O parâmetro não é usado e não há `motorDeAudio`/`situacaoParaAnexo` por caso: os três rodam o mesmo cenário padrão e só provam "sem OpenAI com mock padrão". Não detectaria regressão por passo. Sugestão: usar o valor e configurar `situacaoParaAnexo` por passo, ou apagar (a decisão por passo já é coberta em `conversa.service.spec.ts`).

**QA-A-05 (Baixo). Pedido de denúncia dito na primeira mensagem não abre a coleta com mock.** Não verificado de ponta a ponta: o spec simula `situacaoParaAnexo` em sequência; o efeito real no `ConversaService` só se confirma em homologação.

Críticos: 0. Altos: 0.

## Não verificado

Whisper e OpenAI reais, `UsoOpenAi` com linha real, browser e microfone no Streamlit, n8n reimportado com o WF-06 novo.

## Parecer

**APROVADO** (sem Crítico ou Alto abertos). Recomendo corrigir QA-A-01 e ajustar o texto do aviso (QA-A-03) antes da homologação.

# QA ciclo 2 do áudio: revalidação de QA-A-01 a QA-A-05 (commit ba1df0f)

Só dados fictícios. Código de produção intocado. Teste novo: `backend/src/modules/ia/protecao-denuncia.qa-ciclo2.spec.ts` (29 casos, todos passam).

## Comandos

| Comando | Resultado |
|---|---|
| backend `tsc --noEmit`, `npm run lint` | sem erros, sem avisos |
| backend `npm test` | 41 arquivos (+1 deste QA), 496 passaram, 2 `it.fails` esperados (lacunas antigas documentadas em `protecao-denuncia.qa-audio.spec.ts`; ver nota) |
| backend `test:e2e` | 61 passaram |
| backend `test:integracao` | 50 passaram, 7 pulados, 1 arquivo falhou: `recuperacao-senha` (sem Mailpit, igual ao ciclo 1). Postgres e Redis descartáveis em 25434/26384, removidos; 15434 não usada. |
| frontend `tsc`, `eslint`, `build` | sem erros |
| backend-python `pytest` | 57 passaram, 2 pulados |
| chat-streamlit `pytest` | 31 passaram |

## Matriz

| Item | Verificação | Resultado |
|---|---|---|
| QA-A-01 `pedidoDeDenuncia` ancorado | `PEDIDO_DE_DENUNCIA` com `^...$`. Pedido puro true: "quero fazer uma denúncia por favor", "Gostaria de denunciar.", caixa alta com acento, "eu quero denunciar". False: pedido + alvo (contra, médico, doutor, enfermeira, diretor), pedido + fato (propina, "o médico cobrou", "me xingou"), pedido + "por favor" + alvo, "do hospital", "no posto", 9+ palavras, pontuação com relato depois | corrigido |
| QA-A-02 2º passo só com `consultaAdministrativa` | `audio.service.ts` linhas ~246-252. Relatos sem palavra-chave ("o médico me xingou na fila", "a médica bateu no meu filho", "o enfermeiro humilhou minha mãe") e pergunta legítima misturada a relato ("como funciona o encaminhamento, o médico cobrou dinheiro", "... O médico me xingou", "qual o horário do posto, o diretor me ignorou", "como agendo uma consulta e o médico foi grosso", nome próprio no meio) dão false; perguntas puras dão true. Spec do serviço com 3 relatos: OpenAI não chamada | corrigido |
| QA-A-03 aviso coerente | `TEXTO_ANEXOS` (conversa.ts:69), WF-06 (contém o mesmo texto literal, checado por script e por spec existente), `AVISO_AUDIO` (app.py) e `docs/audio.md` dizem: relato nunca vai à OpenAI; evidência só se a conversa virar denúncia | corrigido |
| QA-A-04 `it.each` real | `audio.service.spec.ts`: 4 casos (menu, protocolo, coleta, dúvida) com `motorDeAudio` por passo e contagem de chamadas OpenAI (0,0,0,1); 3 relatos parametrizados | corrigido |
| QA-A-05 pedido na 1ª mensagem com WF-06 real | `conversa.n8n.spec.ts` lê `WF-06.json` e roda o código dos nós: "quero fazer uma denúncia" gera "registrar: denúncia", "sim" leva a `situacaoParaAnexo = denuncia` e `motorDeAudio = LOCAL`. Passou. Continua sem ponta a ponta com n8n e Whisper reais | corrigido (mock do serviço; real só em homologação) |
| Regressão | unit, e2e, integração, front, Python, Streamlit | sem regressão |

## Problemas

Críticos: 0. Altos: 0. Médios: 0.

**QA-A-06 (Baixo). Nota.** Os 2 `it.fails` restantes em `protecao-denuncia.qa-audio.spec.ts` são lacunas de `pareceDenuncia` (palavras-chave), não do fluxo de áudio: relato sem palavra-chave agora fica local por não ser `consultaAdministrativa`, então não há mais saída à OpenAI. Efeito residual: um relato dito no passo de menu/coleta sem palavra-chave não vira evidência fora de denúncia, o que é correto.

**QA-A-07 (Baixo). Cobertura de vocabulário.** `consultaAdministrativa` exige todas as palavras no `VOCABULARIO`; pergunta legítima com termo fora da lista (ex.: nome de remédio) fica no texto local do Whisper, sem acento melhor. Perda de qualidade, não de segurança. Não bloqueia.

## Não verificado

Whisper e OpenAI reais, `UsoOpenAi` com linha real, microfone no Streamlit, WF-06 reimportado no n8n.

## Parecer

**APROVADO.** QA-A-01 a QA-A-05 fechados; nenhum Crítico, Alto ou Médio aberto.
