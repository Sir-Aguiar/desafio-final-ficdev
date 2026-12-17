# Análise: origin/alteracoes-ana-testes x develop local (17/12/2026)

Base comum: `c707bbc`. Nada foi mesclado nem alterado no código. A Ana tem 6 commits (28 arquivos, +1232/-471) sobre `c707bbc`; a develop local tem o commit `815af01` (Partes 4 e 5) e `a9d833b` (testes de integração).

## (a) O que as duas fizeram (sobreposições) e qual é melhor

| Ponto | Ana | Develop | Melhor e por quê |
|---|---|---|---|
| Geração do RAG com fonte | `rag/resposta.service.ts` + `infra/openai/geracao.service.ts`; rota `POST /chatbot/ferramentas/responder`. Recupera, redige (3 frases, linguagem simples, "SEM_EVIDENCIA"), devolve `resposta`, `fontes[{titulo,documentoId}]`, `servicoCodigo`, `servicoNome`. Aceita `contexto` (pergunta anterior). Um só passo no n8n | `modules/ia/ia.service.ts` (`responderDuvida`) + rota `responder-duvida`. n8n: `buscar-trechos` (5) depois "Gerar resposta". Valida JSON, descarta "apto/inapto", monta a fonte no código | **Ana** como base: um só nó no WF-02, auditoria da consulta, contexto de continuação ("e aqui em MT?"), prompt melhor para leigo. Da develop, reaproveitar: registro de uso `UsoOpenAi`, trava anti "apto/inapto", limite de 5 trechos, canal. |
| WF-02 | Troca `buscar-trechos` por `responder` (timeout 12 s), guarda `pergunta`/`ultima_pergunta` no estado, usa o serviço que a IA identificou | Mantém `buscar-trechos` (limite 5) e acrescenta o nó "Gerar resposta" | Ana (menos nós e menos chamadas). |
| Classificação do serviço | `RespostaService.classificar` (quando o serviço vem `OUTROS`), código só do catálogo, registra auditoria `CLASSIFICAR_SERVICO` | Não tem (a develop classifica o assunto da conversa no WF-06, não o serviço da dúvida) | Ana. São coisas diferentes e complementares. |
| `ferramentas.controller.ts` | `buscar-trechos` e `responder` devolvem JSON só com ASCII (`jsonAscii`) | Acrescenta `classificar`, `responder-duvida`, `canal` em `consultar` | Ana no `jsonAscii`: o n8n lê o UTF-8 como GB18030 e produz "terap锚utica". **É a causa provável do defeito relatado**, junto com o `pypdf` (a develop só corrigiu o `pypdf`). Manter os dois. |
| Auditoria | `RESPONDER_ACERVO` e `CLASSIFICAR_SERVICO` em `EventoAuditoria` com modelo e versão do prompt; telas do gestor mostram motivo e ferramentas | `UsoOpenAi` (tokens, custo, duração, canal) | Complementares: auditoria é "o que foi lido", `UsoOpenAi` é "quanto custou". Manter as duas. |
| Modelo | fixo `gpt-4.1-mini` no código | `OPENAI_MODELO` e preços em configuração | Develop (preço e modelo configuráveis para estimar custo). |
| Frontend `atendimento/chat.tsx` | campo de texto esvazia ao enviar, texto volta se falhar | chat novo em `/atendimento/conversa`; o antigo ficou | Ana no ajuste do campo, aplicável ao chat antigo; sem relação com o novo. |

## (b) O que a Ana fez e a develop não tem (vale reaproveitar)

1. **Registrar orientações no painel:** `chatbot.service.ts` (`orientacao()`), `chatbot.repository.ts`, `prisma-chatbot.repository.ts` (transação: recebimento + `Atendimento` com ação ORIENTAR) e `chatbot.service.spec.ts`. Faz o painel contar dúvidas respondidas (requisito de indicadores). Hoje a dúvida pelo WhatsApp/web da develop não gera `Atendimento`.
2. **Auditoria com motivo e ferramentas:** `frontend/app/(acesso_gestor)/auditoria/{acesso.ts,registros.tsx,rotulos.tsx}` (códigos `FALHA_CONSULTA_ACERVO`, `FALHA_CLASSIFICACAO`, rótulos das ferramentas, "Motivo" sem quebrar com código novo).
3. **`jsonAscii`** em `ferramentas.controller.ts` (ver acima).
4. **Paleta do Superset:** `docker/superset/superset_config.py` (`EXTRA_CATEGORICAL_COLOR_SCHEMES` "SIMT").
5. **Documentos:** `docs/matriz-testes.md` (casos por frente, evidências), `docs/relatorio-tecnico.md` (relatório do desafio), `docs/indicadores.md` (reescrito, -437 linhas), `docs/deploy-vps.md` (+73, endereço HTTPS de produção e situação real).
6. `rag.service.ts`/`prisma-trecho.repository.ts`: `servicosAtivos()` e `recuperar` público; DTO `contexto`; WF-01 (ajuste no nó que monta a decisão, para guardar a pergunta) e `ferramentas.e2e-spec.ts` (+1 linha).
7. Specs: `resposta.service.spec.ts` (194 linhas), `wf02.n8n.spec.ts` ampliado.

## (c) O que a develop tem e a Ana não

Anexos de mídia (Parte 4: OCR, Whisper, vídeo, retenção, painel de anexos, `AcessoAnexo`), `UsoOpenAi` e `docs/uso-openai.md`, OpenAI no WF-06 (classificação de texto livre, menu de contingência, aviso do provedor, denúncia fora da IA), chat web na conversa do WhatsApp (`/chatbot/web/*`, `/atendimento/conversa`), consulta de protocolo pelo web, minuta (renome e PDF no web), extração de PDF em cascata (pypdf, poppler, OCR) com validação de texto, correções M-1/M-2/M-3, `fluxo-n8n.ts`, migrações `anexos_midia` e `uso_openai`, `docs/decisoes.md` (OpenAI no WF-06), testes de integração atualizados.

## (d) Conflitos previstos por arquivo

Testados em uma tentativa de merge (descartada): conflitos reais em **3 arquivos**.

| Arquivo | Conflito | Como resolver |
|---|---|---|
| `backend/src/modules/chatbot/ferramentas.controller.ts` | construtor (`IaService` x `RespostaService`); rotas `responder-duvida` x `responder` | Manter os dois serviços; remover `responder-duvida` e `IaService.responderDuvida` (duplicata). |
| `n8n/workflows/WF-02.json` | nó `Preparar decisão`, corpo do `Buscar no acervo` (limite 5 x 4, contexto) | Ficar com o WF-02 da Ana; pôr `limite: 5` e `canal` no corpo; descartar o nó "Gerar resposta". |
| `backend/src/modules/chatbot/wf02.n8n.spec.ts` | testes de formas diferentes de ler o WF-02 | Ficar com o da Ana; descartar o da develop (testava `Gerar resposta`). |

Sem conflito textual, mas com **acoplamento a tratar**: `GeracaoService` (Ana) não registra `UsoOpenAi` e fixa o modelo; precisa receber `UsoOpenAiService` (via `IaModule`) e ler `OPENAI_MODELO`/preços. `RespostaService` precisa passar canal, workflow, etapa e versão do prompt. Defaults de modelo/preço (develop: `gpt-4o-mini`) devem passar a `gpt-4.1-mini` para não mudar o modelo que a Ana escolheu. Teste de integração `operacao.integration.ts` não é tocado pela Ana. Lint: a Ana traz 1 aviso novo (`no-misused-spread` em `resposta.service.ts`).

## (e) Ordem de integração proposta (menor risco; não executada)

1. **Ana primeiro, sozinha, em branch de integração a partir da develop:** resolver os 3 conflitos (acima), manter `responder` e remover a duplicata. Rodar tipos, lint, unitários, e2e e integração.
2. **Religar o registro de uso:** `GeracaoService` grava `UsoOpenAi` (sem conteúdo), modelo e preços por configuração, `canal` no DTO de `buscar-trechos`/`responder`, limite de 5 trechos no WF-02. Teste novo de que a linha não carrega texto.
3. **Garantir as regras:** conferir que a ferramenta `responder` não recebe relato de denúncia (a dúvida só passa pelo WF-02 depois da checagem do WF-06) e que nenhum log leva conteúdo; manter o descarte de "apto/inapto" também na saída da Ana.
4. **Frontend e documentos da Ana:** auditoria, ajuste do campo do chat antigo, paleta do Superset e os quatro `docs/*.md`; revisar `docs/indicadores.md` e `deploy-vps.md` contra o que a develop mudou (minuta, chat web, uso da OpenAI) antes de aceitar.
5. **Registrar orientações no painel** (`chatbot.service` e repositório) com o teste da Ana, e acrescentar o canal `WEB` ao `Atendimento` se o painel precisar separar canais.
6. Reimportar WF-02 e WF-06 na VPS, testar com OpenAI real (dúvida com acervo e sem acervo, "terapêutica") e só então fazer o push.

Riscos: duas gerações de RAG se a duplicata não for removida (custo dobrado e comportamentos diferentes); regressão do `jsonAscii` se for perdido na resolução do controller; a Ana ainda não tem o registro de uso, então qualquer chamada dela hoje não aparece em `UsoOpenAi`.
