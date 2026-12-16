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
