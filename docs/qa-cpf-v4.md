# QA ciclo 3 da Parte 11 (CPF v4: complemento com documento de apoio)

Branch `integracao/cpf-v4`, commit `3839ecf`. Worktree `.claude/worktrees/qa-cpf3`. Data: 18/12/2026. Infraestrutura descartável `qacpf3-pg` (pgvector/PG17 com as roles do projeto), `qacpf3-redis`, `qacpf3-mailpit`, removida ao fim. Só dados e CPF fictícios (`529.982.247-25`, `111.444.777-35`).

## Parecer: REPROVADO

Um problema Alto aberto: o complemento com documento não recusa pedido com veredito já confirmado (QA-CPF3-01), contra o contrato (`docs/contrato-cpf.md`, item 8 do complemento). Os Altos do ciclo 2 (QA-CPF2-01 e QA-CPF2-02) estão corrigidos. O restante do pedido passou.

## Comandos executados

| Comando | Resultado |
| --- | --- |
| backend `npx prisma generate` + `npx tsc --noEmit` | 0 erros |
| backend `npm run lint` (oxlint type-aware, src e test) | saída vazia, código 0 (inclui meu teste novo) |
| backend `npm test` | 67 arquivos, 1043 passaram, 5 falhas esperadas (`it.fails` de limitações aceitas) |
| backend `npm run test:e2e` | 4 arquivos, 70 passaram |
| backend `npm run test:integracao -- --no-file-parallelism` (antes do meu arquivo) | 13 arquivos, 198 passaram (inclui `complemento-documento`, `qa-cpf2`, `recuperacao-senha` com Mailpit) |
| meu `backend/test/qa-cpf3.integration.ts` | 11 passam + 6 `it.fails` (defeitos abertos abaixo) |
| `node --test n8n/testes/*.mjs` | respostas.producao 7/7, wf06.cpf 22/22, wf06.ses04 7/7 |
| chat-streamlit, venv limpo, `unittest discover -s tests -t tests` | 44 OK |
| `python3 -m unittest docker/test_deploy_master.py` | 20 OK |
| `jq empty` nos 6 workflows e no catálogo | OK |
| Varredura por regex nos arquivos de resposta (backend `src`, `chat-streamlit`, `frontend`, 6 workflows, seed) | só ocorrências internas (ver matriz) |

Não verificado: backend compilado com HTTP real (exercitei `ConversaService` e `AnexoService`, que os dois controladores usam); n8n real; OpenAI real; WhatsApp Meta real; áudio ditado dentro de `complemento_cpf` (leitura de código apenas).

## Matriz

| Critério | Verificação | Resultado |
| --- | --- | --- |
| (1) QA-CPF2-01: nenhuma resposta com protótipo, fictício, dados de teste, homologação, simulado, "não é um protocolo oficial" | teste novo `respostas.producao.test.mjs` (7/7, varre os 6 workflows e executa o nó "Compor resposta"), grep próprio em backend/Streamlit/frontend/seed/workflows, e `todas[]` das respostas reais do meu teste | Passou. Sobram só nomes internos (nós e webhook `saude-mt-homologacao`, canal `HOMOLOGACAO`, rótulos do gestor "encaminhamento simulado", Replay `SIMULADO`, seed e fixtures), todos fora do alcance do cidadão e listados na decisão B |
| (1) Transparência mantida (assistente virtual, OpenAI, denúncia fora da IA, CPF cifrado e mascarado, 15 min, 192/190) | leitura `chat-streamlit/app.py:8-24`, resposta real de urgência no teste | Passou. Nota: o texto do Streamlit diz "sem e-mails nem números longos"; a decisão B cita também "nem CPF" (o CPF é coberto por "números longos" e por "ele não vai à IA", Baixo, ver QA-CPF3-07) |
| (2) `complementar MT-...` + CPF do titular, mesma conferência da consulta | `complemento-documento.integration.ts` (10 combinações) + meu teste (minúsculas, `COMPLEMENTAR ... DOCUMENTO`, CPF só dígitos, espaçado) | Passou |
| (2) Resposta genérica única e bloqueio de 5 erros | testes dev + meu "CPF de outra pessoa" | Passou. Bloqueio zera trocando de sessão (QA-CPF2-04, aceito; reconfirmado em QA-CPF3-03) |
| (2) CPF de outra pessoa | meu teste (titular B existente tentando o protocolo de A) | Passou: resposta genérica, sem coleta |
| (2) Só imagem; vídeo e áudio recusados com mensagem clara; PDF | `situacaoParaAnexo` devolve `so_imagem`; PDF no WhatsApp tem aviso próprio; meu teste com mp4, HTML e arquivo vazio declarados como IMAGEM (conteúdo manda: recusados, 0 anexos) | Passou |
| (2) Vínculo ao processo, pré-veredito refeito (SES04 sai de retido; demais perdem motivo h), 5 serviços, web e WhatsApp | testes dev (10 combinações), incluindo confirmação de aptidão pelo gestor na SES04 | Passou |
| (2) Auditoria sem CPF | meu teste e dev (`DOCUMENTO_DE_APOIO_ANEXADO`, `detalhe` com origem, anexos, preVereditoRefeito) | Passou |
| (2) Nada vai à IA/n8n | dev: `orquestrar` e `duvida` não chamados; `ia.preVeredito` só na regeneração | Passou |
| (2) Processos antigos só por protocolo | dev (web) + meu teste (WhatsApp de outra conversa: recusa, `sem_coleta`) | Passou. Web x WhatsApp diferem por herança M1 (QA-CPF2-07, aceito) |
| (2) Pedido com veredito confirmado ou encerrado recusa | meu teste: encerrado/respondido/aprovado recusam; veredito confirmado (`vereditoConfirmado` preenchido, `situacao` segue RECEBIDO) NÃO recusa | FALHOU (QA-CPF3-01) |
| (2) Race (2 imagens simultâneas) | meu teste, 2 uploads + 2 `conciliarAnexo` em paralelo | Passou: 0 soltas, 1 auditoria, pré-veredito completo |
| (3) QA-CPF2-03 ("pular.", "não tenho!") | dev e testes de unidade | Passou. Resta o CPF com ponto final (QA-CPF3-05) |
| (3) QA-CPF2-05 (separadores `;` `|` `+`, zero-width, largura total) | `mascarar.qa-cpf2.spec.ts`, `cpf-casos.json`, Streamlit e WF-06 (mesma tabela) | Passou. Restam só as limitações aceitas (2+4+5, 2+5+4, mais de 4 separadores) |
| (3) QA-CPF2-08 (PDF no WhatsApp) | `whatsapp.controller.spec.ts` + leitura do controlador (`AVISO_DOCUMENTO`) | Passou |
| (4) Documento de apoio nos 5 serviços, SES04 retida e 422, mascaramento sem tocar telefone/MT-/data, consulta protocolo+CPF, denúncia sem CPF e sem IA, menu, urgência, minuta, pré-veredito, aviso WhatsApp, Replay, chaves do deploy | suítes acima (unit, e2e, integração, n8n, Streamlit, deploy_master) | Passou |
| (4) CPF nunca em claro: banco, Redis, logs, trilha, localStorage, OpenAI | despejo do banco e do Redis ao fim do meu teste; grep dos CPFs na saída completa das suítes (0 ocorrências); `app.py` e `componente/index.html` (só versão mascarada vai ao histórico); CPF não vai ao n8n/IA no complemento | Passou |

## Problemas

### QA-CPF3-01 (Alto): pedido com veredito confirmado ainda aceita documento (e o estado não é revalidado na hora da imagem)
Onde: `prisma-item.repository.ts`, `SITUACOES_ABERTAS` e `localizarParaDocumento` (`aberto` usa só `Processo.situacao`); `documentoDeApoioRecebido` não confere nada.
Reproduzir (teste `it.fails` "pedido com veredito confirmado..." em `backend/test/qa-cpf3.integration.ts`): registrar solicitação SES01 sem documento, `pre.reprocessar`, gestor `confirmarVeredito(VIAVEL)`. A `situacao` do processo continua `RECEBIDO` (a confirmação grava `vereditoConfirmado*` em `conteudoProcesso`). Outra sessão: `complementar MT-...` + CPF do titular.
Esperado: "Este pedido já foi decidido ou encerrado e não recebe mais documentos" (contrato, item 8: "processo com veredito já confirmado ou encerrado não recebe"). Obtido: "Certo. Envie agora a foto do documento de apoio". Enviada a imagem, o anexo é ligado, o `pre_veredito` é apagado e regenerado e a resposta é "Recebi o documento... um servidor vai avaliar", embora o veredito confirmado do gestor continue valendo sobre uma análise antiga.
Agravante (mesma causa raiz, teste `it.fails` "TOCTOU" e teste de passagem "ENCERRADO"): a checagem de `aberto` ocorre só no passo do CPF. Se o pedido for confirmado ou encerrado entre o CPF e a imagem (a conversa vale até 48 h), a imagem é aceita e vinculada. Esperado: rechecar dentro da transação de `documentoDeApoioRecebido` (já faz `FOR UPDATE`). Correção sugerida: tratar `vereditoConfirmado != null` como fechado nos dois pontos e conferir `situacao` e `vereditoConfirmado` dentro da transação.

### QA-CPF3-02 (Médio): AGUARDANDO_COMPLEMENTO e ERRO_PROCESSAMENTO são tratados como "decidido ou encerrado"
Onde: `SITUACOES_ABERTAS` (`prisma-item.repository.ts:129-135`) não lista `AGUARDANDO_COMPLEMENTO` nem `ERRO_PROCESSAMENTO`.
Reproduzir: `prisma.processo.update({situacao:'AGUARDANDO_COMPLEMENTO'})`, `complementar MT-...` + CPF certo.
Esperado: aceitar o documento (o gestor está esperando complemento) ou, no mínimo, mensagem correta. Obtido: "Este pedido já foi decidido ou encerrado e não recebe mais documentos", falso e que bloqueia justamente quem foi chamado a complementar. Teste `it.fails` "AGUARDANDO_COMPLEMENTO e ERRO_PROCESSAMENTO".

### QA-CPF3-03 (Médio, herdado QA-CPF2-04, aceito pelo time): trocar de sessão zera o bloqueio de 5 erros
Reproduzir: 4 sessões novas, 5 CPFs errados cada, mesmo protocolo: nenhuma recebe "Muitas tentativas" (teste `it.fails`). Agora o acerto também permite escrever no processo (anexar e apagar o pré-veredito), e não só ler. Mitigação existente: 150 mensagens por IP; só vale se o proxy repassar `X-Cidadao-IP` (VPS). Sugestão: contador também por protocolo.

### QA-CPF3-04 (Baixo): imagem solta de uma coleta anterior da mesma sessão é arrastada para o outro processo
Reproduzir: sessão S inicia a SES04 de um titular, manda a foto do encaminhamento (solta, `sessaoRef=S`), desiste sem `cancelar`, diz `complementar MT-OUTRO` + CPF de OUTRO titular e manda uma imagem. `vincularDocumento` liga as duas imagens ao processo alheio (2 anexos ligados, esperado 1). Exige o mesmo cidadão digitar os dois CPFs, então só vaza o que ele próprio mandou; mas a imagem sai da coleta que ele largou. Teste `it.fails`.

### QA-CPF3-05 (Baixo): CPF com ponto final é recusado no complemento
`529.982.247-25.` (ponto final) volta "Não consegui conferir esse CPF". `pular.` e `não tenho.` já são aceitos. Mensagem é clara e o cidadão tenta de novo. Teste `it.fails`.

### QA-CPF3-06 (Baixo): exemplo do texto não é um protocolo válido
As frases `SEM_DOCUMENTO_DE_APOIO` e `SEM_ENCAMINHAMENTO` (`conversa.ts:125,128`) dão como exemplo `complementar MT-2026-0000001`. O protocolo real é `MT-` mais 12 letras e números (`prisma-processo.repository.ts:29`), sem hífen; quem copia o exemplo cai na resposta genérica.

### QA-CPF3-07 (Baixo): redação da transparência do Streamlit diverge da decisão B
`app.py:11` diz "sem e-mails nem números longos"; a decisão B diz "sem e-mails, números longos nem CPF". O CPF está coberto por "números longos" e pela frase seguinte ("ele não vai à IA"), então a transparência está mantida; só vale alinhar o texto.

### Observações sem classificação
- Dentro de `complemento_anexo`, "menu" responde "Há uma coleta em andamento. Responda ou envie cancelar" (é o comportamento de toda coleta). Coerente.
- Áudio ditado no WhatsApp dentro de `complemento_cpf`: Whisper local primeiro, OpenAI só para dúvida administrativa (`audio.service.ts:225-256`), e o eco "Entendi seu áudio" devolve o número ao próprio cidadão. É o QA-CPF-06 aceito; não verificado em execução.
- Seguem aceitos sem mudança: QA-CPF-04, 05, 06, 07; QA-CPF2-04, 06, 07.

## Só vale na VPS (não verificado)
n8n real (texto do WF-06 em produção, execuções salvas); proxy e `X-Cidadao-IP` (QA-CPF3-03 depende dele); WhatsApp Meta (download de mídia, tipo `document`); OpenAI real; `deploy-vps.sh` real com as chaves do CPF (só `test_deploy_master.py`); Streamlit com navegador real (localStorage lido só por código e testes).

## Arquivos de teste adicionados
- `backend/test/qa-cpf3.integration.ts` (17 casos: 11 passam, 6 `it.fails` documentam QA-CPF3-01, 02, 03, 04, 05 e o TOCTOU). Quando o dev corrigir, os `it.fails` passam a falhar: trocar por `it`.

## Para o dev
1. QA-CPF3-01 (bloqueia a aprovação): fechar o pedido com `vereditoConfirmado` e rechecar na transação de `documentoDeApoioRecebido`.
2. QA-CPF3-02: incluir `AGUARDANDO_COMPLEMENTO` (e decidir `ERRO_PROCESSAMENTO`) ou corrigir a mensagem.
3. Opcional: QA-CPF3-03 a 07.
