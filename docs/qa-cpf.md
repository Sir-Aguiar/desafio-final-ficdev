# QA da Parte 11, fatias 1A e 1B (CPF e SES04 com encaminhamento)

Branch validada: `integracao/cpf`, commit `71585eb`. Worktree do QA: `.claude/worktrees/qa-cpf` (a partir do commit, sem alterar código-fonte). Data: 18/12/2026. Dados fictícios: CPF `529.982.247-25`, nenhum segredo real. Infraestrutura descartável: `qacpf-pg` (pgvector 0.8.2/PG17), `qacpf-redis`, `qacpf-mailpit`, removida ao fim.

## Parecer: REPROVADO

Três problemas Altos abertos (QA-CPF-01, 02 e 03). Nenhum Crítico. O restante do escopo passou e os mecanismos centrais (cifra, hash, ordem da coleta, denúncia sem titular, F-119, SES04, deploy) se comportaram como pedido.

## Comandos executados (resultado real)

| Comando | Resultado |
| --- | --- |
| `backend`: `npx tsc --noEmit` | 0 erros |
| `backend`: `npm run lint` (oxlint type-aware) | 0 avisos, exit 0 |
| `backend`: `npm test` | 64 arquivos, 840 passaram, 12 falhas esperadas (`it.fails` do QA) |
| `backend`: `npm run test:e2e` | 4 arquivos, 70 passaram |
| `backend`: `npm run test:integracao -- --no-file-parallelism` | 10 arquivos, 118 passaram, 3 falhas esperadas (achados do QA) |
| `n8n/testes/*.mjs` (`node --test`) | wf06.cpf 17/17, wf06.ses04 6/6 |
| `chat-streamlit` (`unittest discover`, venv com `requirements.txt`) | 40 testes OK |
| `docker/test_deploy_master.py` | 20 testes OK |
| Teste F-119 (`src/modules/ia/cpf-openai.spec.ts`) | passa (chat, embedding, transcrição; varredura do código e dos JSON de workflow) |
| Migrate do zero (`prisma migrate deploy`), repetido, e SQL da migration `20261229000000_titular_cpf` reaplicado | OK, sem erro; reaplicação só gera NOTICE "already exists" |
| Boot em `NODE_ENV=production` sem `CPF_CHAVE`, sem `CPF_HMAC_CHAVE`, com as duas iguais | falha com mensagem clara em cada caso; com as duas diferentes, sobe |
| `n8n/schema.sql` aplicado duas vezes em banco limpo | OK (idempotente) |
| Backend compilado + chamadas HTTP reais ao chat web (`/chatbot/web/mensagem`) com injeção contendo CPF; grep em log do backend, Redis e banco | 0 ocorrências do CPF |

Arquivos de teste adicionados pelo QA (únicos arquivos alterados):
- `backend/test/qa-cpf.integration.ts` (18 cenários adversos contra Postgres e Redis reais).
- `backend/src/modules/ia/mascarar.qa-cpf.spec.ts` (variações do CPF no mascaramento).

Os testes dos achados usam `it.fails`: a suíte fica verde hoje e acusa quando o defeito for corrigido (aí trocar por `it`).

## Matriz de critérios

| Critério | Como foi verificado | Resultado |
| --- | --- | --- |
| CA-CR-01 mascaramento `[CPF]` (formatado, só dígitos, espaços, hífen) | `mascarar.spec.ts` existente + `mascarar.qa-cpf.spec.ts` | Passou para as formas do critério; falhou para variações (QA-CPF-01) |
| CA-CR-02 teste que prova ausência na OpenAI (chat, embedding, transcrição, ponto fora da lista) | F-119 rodado; variações no QA | Passou nas formas cobertas; vaza com separadores extras (QA-CPF-01) |
| CA-CR-03 etapa do CPF sem chamada à OpenAI/n8n | Espiões em `duvida` e `orquestrar` (`qa-cpf.integration.ts`) e fluxo HTTP real | Passou |
| CA-CR-04 denúncia nunca pede CPF, nenhuma coluna preenchida | Denúncia com CPF no relato: sem titular, `identificado=false`, `NAO_SE_APLICA`, relato mascarado, nenhum Titular novo | Passou |
| CA-CR-05 SES04 sem anexo: texto "tenho encaminhamento" não vale, pré-veredito retido | `ses04.integration.ts` + QA (3 repetições do engano, nada registrado) | Passou |
| CA-CR-06 com anexo: pré-veredito gerado, ficha "sim" | `ses04.integration.ts` (web) | Passou com imagem. PDF não é aceito (QA-CPF-05) |
| CA-CR-07 ordem nome, CPF, anexo, viabilidade; anexo nunca antes do CPF | QA: `situacaoParaAnexo` = `responder_antes` na ciência/CPF, `ok` só depois dos dados | Passou |
| CA-CR-08 SES01/05/06/08 mantêm sim/não/não sei | Unit e n8n `wf06.ses04.test.mjs`; regressão integrada | Passou (não testei SES05/06/08 de ponta a ponta com n8n real) |
| CA-CR-09 varredura de logs, trilha, auditoria, `api_outbox`, `chat_sessions`, `processed_messages`, execuções n8n, `localStorage` | Dump de todas as tabelas `operacao` e do Redis nos testes; log do backend; `saveData*="none"` nos 6 workflows; Streamlit `mascarar_cpf` antes de histórico e `localStorage` | Passou no que é local; n8n real e proxy só na VPS. Streamlit herda QA-CPF-01 |
| CA-CR-10 protocolo de processo novo + CPF diferente = resposta idêntica à de inexistente | Teste QA com duas sessões web | FALHOU (QA-CPF-02) |
| CA-CR-11 CPF só cifrado em `Titular`, hash HMAC acha | `titular.integration.ts` + QA (6 sessões paralelas, 1 titular, 6 processos com o mesmo `titularRef`) | Passou |
| RF-CP: 3 tentativas inválidas, recusa só informativa, sem registro | QA: 3 CPFs com dígitos trocados oferecem saída; "1" volta ao menu; recusas "recuso", "Sem CPF", "PULAR", "não quero informar", "nao informar"; nada gravado; forçar passos seguintes após recusa não registra | Passou |
| Paridade web x WhatsApp | Mesmo `ConversaService.responder` nos dois controllers (`web.controller.ts:101`, `whatsapp.controller.ts:207`); testes de SES04 nos dois canais | Passou (webhook real do WhatsApp não exercitado, só o serviço) |
| SES04: pré-veredito retido, 422 ao confirmar aptidão sem anexo, anexo chegando depois, anexo apagado barra aprovação | `ses04.integration.ts` | Passou |
| Botão de anexo no Streamlit desde o passo certo | `st.chat_input(accept_file=True)` sempre ativo; backend recusa antes do CPF (`conversa.service.ts:408`) | Passou (comportamento por recusa, não por botão desabilitado) |
| Regressões: menu, urgência, complemento, limites, SES01/05/06/08, minuta, aviso WhatsApp, Replay | Suítes unit, e2e e integração completas; urgência com CPF na etapa e "cancelar" na etapa (QA) | Passou |
| Consulta M1 por protocolo | Manteve só protocolo | Ver QA-CPF-02 |
| Deploy: chaves idempotentes, boot sem chave, migrate | `test_deploy_master.py`, boots reais, migrate duas vezes | Passou |

## Problemas

### QA-CPF-01 (Alto): mascaramento não cobre separadores além de um único `.`, espaço ou hífen

Onde: `backend/src/modules/ia/mascarar.ts:4` (regex `[.\s-]?` única), espelhada em `chat-streamlit/logica.py:17` e no nó do WF-06.
Reproduzir: `mascararCpf('529.982.247 - 25')` devolve o texto intacto. Idem `529.982.247  25` (dois espaços), `529 . 982 . 247 - 25`, `529,982,247,25`, `529/982/247/25`, hífen não separável, travessão, `5 2 9 9 8 2 2 4 7 2 5`, `529.982.247-` + quebra de linha + `25`, `529_982_247_25`. Teste: `src/modules/ia/mascarar.qa-cpf.spec.ts` (10 casos, todos vazam hoje).
Efeito: o texto livre com essas formas segue à OpenAI (o último ponto antes do n8n é `fluxoN8n`, e `GeracaoService`, `EmbeddingService`, `IaService` usam só `mascararCpf`), é gravado em `ConteudoProcesso.relato` (teste `QA-CPF-01` em `qa-cpf.integration.ts` achou o CPF no relato do banco) e vai ao histórico e ao `localStorage` do Streamlit. O requisito diz "nunca sai para a OpenAI em nenhuma forma".
Esperado: tolerar qualquer sequência de separadores não alfanuméricos entre os 11 dígitos (mantendo a validação dos dígitos verificadores) ou, no mínimo, `\s*[.\-–]?\s*`. Atualizar `cpf-casos.json`, Streamlit e WF-06 com a mesma tabela.
Obtido: vaza.

### QA-CPF-02 (Alto): consulta por protocolo não exige CPF (F-104, CA-CR-10, fatia 1B)

Onde: `backend/src/modules/item/repositories/prisma-item.repository.ts:365-376` (`consultar` só filtra por protocolo; no web nem por sessão: `...(!web && { sessaoRef })`).
Reproduzir: registrar solicitação identificada com CPF (sessão A) e, de outra sessão web B, enviar `menu`, `4`, o protocolo. B recebe "Situação: Recebida. Último andamento..." (e, com resposta aprovada, o texto da resposta). Protocolo inexistente devolve "Não encontrei um registro com esse protocolo." Teste: `QA-5 (achado QA-CPF-02)` em `qa-cpf.integration.ts`.
Esperado: CA-CR-10, resposta idêntica para CPF diferente ou ausente; o complemento igual (RF-CP, F-104). Observação: `docs/contrato-cpf.md` (linha 153) declara a F-104 fora da fatia 1A; mas a fatia 1B do backlog a inclui e a entrega "consulta protegida" não existe. O WhatsApp só consulta o protocolo da própria conversa (`sessaoRef`), o web não.
Obtido: dado do processo identificado exposto a quem souber o protocolo; também não há bloqueio por 5 tentativas.

### QA-CPF-03 (Alto): CHECK `*_sem_cpf` do `chatbot_hml` recusa telefones de 11 dígitos que passam nos dígitos verificadores

Onde: `n8n/schema.sql`, função `chatbot_hml.contem_cpf` e constraints em `chat_sessions.state`, `processed_messages.response`, `atendimentos.envelope`, `minutas.dossie`, `manifestacoes.dossie`, `api_outbox.payload`.
Reproduzir: no banco com o schema aplicado, `select chatbot_hml.contem_cpf('{"telefone":"65900000001"}'::jsonb)` devolve `t`; `insert into chatbot_hml.chat_sessions ... state '{"conversa":{"telefone":"65900000001"}}'` falha com `violates check constraint "chat_sessions_sem_cpf"`. Cerca de 1 em 100 telefones de 11 dígitos (DDD + 9 dígitos) tem dígitos verificadores de CPF válidos.
Esperado: o telefone do cidadão não pode derrubar o turno nem o registro (o `telefone` é guardado como string no estado da conversa e no payload).
Obtido: o `commit_turn`/outbox falharia para esses cidadãos, de forma silenciosa e esporádica. Só se manifesta com o n8n real (na VPS); aqui provei a constraint isolada no Postgres.
Sugestão: não tratar string de 11 dígitos de campo conhecido de telefone como CPF (excluir chaves `telefone`, `contatoTelefone`, `phone`) ou deixar só a chave `cpf` e a máscara no CHECK, já que o backend mascara o texto.

### QA-CPF-04 (Médio): PDF não aceito como encaminhamento

Requisito (RF-CR, F-121, CA-CR-06) diz "PDF ou imagem". `chat-streamlit/logica.py:13` e `backend/src/modules/anexo/tipo-real.ts` aceitam só imagem, áudio e vídeo. Reproduzir: tentar anexar PDF no Streamlit (o seletor não oferece). Pendência já registrada em `docs/decisoes.md`; falta decisão do PO.

### QA-CPF-05 (Médio): titular gravado antes da confirmação "termina em NN"

`docs/contrato-cpf.md` (itens fora da fatia): a confirmação CB-CP-10 e o tratamento de titular órfão não existem. Reproduzir: informar CPF válido digitado errado e enviar `cancelar`; a linha de `Titular` com o CPF errado permanece sem processo. Também ausentes: "o pedido é para você?" (RF-CP-07) e reaproveitar o CPF na mesma sessão (RF-CP-11). O titular órfão acumula CPF de terceiros cifrado e precisará de limpeza na fatia da aba LGPD.

### QA-CPF-06 (Médio): CPF falado em áudio sai para a transcrição da OpenAI

O áudio é enviado ao provedor antes de haver texto para mascarar (`backend/src/infra/openai/transcricao.service.ts`); só a transcrição é mascarada depois. O nome do arquivo enviado é fixo (`audio.<ext>`), então CPF no nome do arquivo não vaza. Na etapa do CPF, mídia é recusada ("só texto"). Fora dela, quem dita o CPF expõe o número ao provedor. Não eliminável por regra de texto; precisa de aviso ao cidadão ou política. Só verificável com OpenAI real (VPS).

### QA-CPF-07 (Médio): constraints `*_sem_cpf` são `NOT VALID`

Linhas antigas do `chatbot_hml` não são relidas e podem conter CPF em claro de testes anteriores (fatia 3 prevê a limpeza). Em produção, rodar varredura antes de validar a constraint. Não verificável aqui (sem dados antigos).

### QA-CPF-08 (Baixo): "Prefiro não informar." com ponto final conta como CPF inválido

`backend/src/modules/chatbot/conversa.ts:125` (`RECUSA_CPF` compara a frase inteira, sem tolerar pontuação). O cidadão perde uma das 3 tentativas. Teste `QA-CPF-08` (`it.fails`). Esperado: ignorar pontuação final.

## O que só vale na VPS (não verificado aqui)

- n8n real em produção: execuções salvas (os seis workflows têm `saveData*="none"`, `EXECUTIONS_DATA_HARD_DELETE_BUFFER=0` e intervalo de 1 minuto no `compose.yaml`; não executei o n8n 3.5.6, então a janela de menos de 1 minuto do hard-delete não foi medida) e log do contêiner do n8n.
- Proxy (Caddy/Nginx): log de acesso com URL; `X-Cidadao-IP`.
- WhatsApp real (Meta) e Evolution: webhook ponta a ponta, aviso ao cidadão.
- OpenAI real: confirmar nos logs do provedor e em `UsoOpenAi`; áudio ditado (QA-CPF-06).
- `docker/deploy-vps.sh` real: geração das chaves no `.env` (testado só por `test_deploy_master.py` com valores de teste) e `aplicar_migracao` contra o volume de produção.
- Efeito do QA-CPF-03 em turnos reais do n8n.

## Limitações desta validação

- WF-06 e demais workflows só foram exercitados pelos testes `n8n/testes/*.mjs`; o backend usou a contingência local (n8n inalcançável), então o caminho "n8n responde registro" não foi percorrido.
- Algarismos de largura total (Unicode) não foram avaliados como forma de CPF.
- Não testei carga nem expiração de sessão com CPF.

## Itens para o dev corrigir antes de nova rodada

1. QA-CPF-01: regex tolerante e tabela comum (backend, Streamlit, WF-06); depois trocar `it.fails` por `it`.
2. QA-CPF-02: exigir protocolo + CPF em consulta e complemento de processo identificado, com resposta idêntica e bloqueio por tentativas; processo antigo continua só por protocolo.
3. QA-CPF-03: CHECK sem falso positivo para telefone.
