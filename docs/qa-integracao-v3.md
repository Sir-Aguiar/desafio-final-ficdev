# QA integração v3 (branch integracao/v3, 9e502da), ciclo 2

Data: 18/12/2026. Escopo: tudo do ciclo 1 (`docs/qa-integracao-gestor-v1.md`, correções em `fix/integracao-qa1`, decisão M1) mais replay (trilha no backend e aba no front), aviso WhatsApp de manifestação aprovada/reprovada (`EntregaWhatsapp.evento`, migration `20261228000000`), ajustes de front (justificativa única, aviso ao editar publicada) e deploy-master (inativo). A Parte 11 (LGPD/CPF) foi adiada e não foi validada.

**Aviso: o funcionamento real só vale na VPS.** Tudo abaixo foi local: Postgres 17 com pgvector (imagem `ficdev-postgres:kev04-test`, porta 36434), Redis (36384) e Mailpit (36025/36825) descartáveis, já removidos; OpenAI simulada (embeddings constantes, pré-veredito sempre "viável"); WhatsApp simulado por um servidor local (o `fetch` para `graph.facebook.com` foi redirecionado por um hook de teste, sem tocar no código); n8n ausente (o chat roda na contingência, o menu local); dados fictícios. Não foram tocados `chat-medicao`, `ficdev-rf05-qa-*` nem `pe007-*`.

## Parecer: APROVADO (sem Crítico nem Alto; 2 Médios e vários Baixos abertos)

O A1 do ciclo 1 foi corrigido e verificado. Os achados A1/B3/B4/B5/B6/B8/M3 e a decisão M1 estão refletidos no código. Replay e aviso de manifestação funcionam como documentado e não vazam dado pessoal nos testes feitos.

## Comandos

| Comando | Resultado |
|---|---|
| backend `tsc --noEmit` | ok |
| backend `npm run lint` (oxlint type-aware) | ok, saída 0 |
| backend `npx vitest run` (unit) | 54 arquivos, 663 passaram, 2 expected fail |
| backend `npm run test:e2e` | 4 arquivos, 70 passaram |
| backend `test:integracao --no-file-parallelism` | 7 arquivos, 92 passaram (inclui `migrate deploy` do zero) |
| frontend `tsc --noEmit`, `eslint .`, `next build` (Node 24.24.0 em contêiner) | ok |
| frontend `npm test` (`node --test`, Node 24) | 21 passaram |
| backend-python `pytest` (venv no scratchpad) | 60 passaram |
| chat-streamlit `pytest` (venv no scratchpad) | 31 passaram |
| `python3 -m unittest docker/test_deploy_master.py` | 14 ok |
| `bash -n docker/deploy-vps.sh` | ok |
| `jq empty` WF-01..06 e `n8n/catalogo-nos.json` | ok |
| catálogo x workflows (script próprio) | 11 nós instrumentados fora do backend, todos com nó `Trilha <código>` no WF; nenhum `nomeN8n` inexistente; nenhuma ligação órfã; JSON e `catalogo-nos.ts` batem |
| migrations do zero (`prisma migrate deploy`) | ok |
| migrations pelo bloco `aplicar_migracao` de `docker/deploy-vps.sh`, extraído e rodado por `psql` num banco novo | 23 linhas aplicadas em ordem; 2ª passada sem erro (só NOTICE); a última (`entrega_manifestacao`) reexecutada à mão sem erro |
| esquema do banco pelo script x esquema pelo Prisma (`pg_dump -s`) | idênticos (só muda a tabela `_prisma_migrations`) |

Observação: não rodei as suítes de integração em paralelo (o flushdb do ciclo 1, B1, segue como estava; o CI usa `--no-file-parallelism`).

## Matriz de verificação (fluxos ponta a ponta pela API local)

| Item | Como foi verificado | Resultado |
|---|---|---|
| Chat web e paridade com WhatsApp | webhook assinado (HMAC) x chat web, 7 sequências (menu, protocolo, manifestação, dúvida, solicitação parcial, 192, risco à vida) | passou: respostas idênticas. Sem assinatura ou com timestamp velho: 401 |
| Pré-veredito, busca estruturada (A1) | solicitações "Cardiologia" e "Losartana" (fora do vocabulário), acervo estadual e nacional | passou: VIAVEL; estadual sem flag; só nacional com flag motivo b; antes do A1 saía NAO_VIAVEL "documento ausente" |
| Pré-veredito, demais casos | "não sei" (motivos b,c), TFD e transplante sem acervo (a), denúncia (f, sem busca), IA fora do ar (motivo e, sem pré-veredito, gestor confirma à mão) | passou |
| Chamadas à OpenAI | log do servidor simulado, 4 chamadas de triagem | só cenário, dado, indicação e trechos; sem nome, telefone nem relato; denúncia sem chamada |
| Minuta: versões, 409, 422, XSS | 32 verificações (histórico, texto igual não cria versão, restaurar original, 20.000 ok e 20.001 recusado, 80.001 e NUL recusados, campo extra, script/on*/javascript/iframe/svg/style removidos, RF10) | 32/32 |
| B3 entidades HTML | `&#64;`, `&#x40;`, `&#32;`, `&#8209;` na minuta e na decisão | passou: 422 |
| Confirmação com frase | frase oposta/incompleta/vazia, sem frase, veredito inválido, sem justificativa, versão errada, "  CONFIRMO   APTIDAO " | passou. Auditoria sem relato. Aprovar com resultado diferente do confirmado: 422 |
| Complemento do cidadão (CA-GP-17) | `complementar MT-... 4 ...` pelo WhatsApp | passou: confirmação apagada, item volta a "Aguardando análise" |
| Aprovação, B6 | NAO_VIAVEL confirmado com justificativa, aprovado sem justificativa nova | passou: 200 |
| Aviso WhatsApp, solicitação | aprovada com janela aberta; janela vencida; sessão web | passou: ENVIADA (texto só com protocolo e "solicitação"), FORA_DA_JANELA, SEM_CANAL |
| Aviso WhatsApp, manifestação | APROVADA, REPROVADA (com janela aberta e vencida) | passou: ENVIADA com texto "manifestação"; FORA_DA_JANELA |
| Denúncia no aviso | denúncia aprovada e reprovada, janela aberta | passou: nenhuma mensagem enviada; `SEM_CANAL` com `codigoErro=SIGILO` |
| Idempotência e retentativa | reinício do backend (contagem de entregas e de mensagens igual); Meta simulada com 500 | passou: nada reenviado; `HTTP_500` com tentativas 1, 2, 3 e depois sucesso (ENVIADA). O estado FALHOU (3 falhas seguidas) não foi reproduzido ao vivo; está coberto pela suíte de integração (passou) |
| B4 | editar e reaprovar item já avisado | gera novo aviso para a nova versão (ver B-V3-2) |
| Consulta por protocolo (M1) | 7 casos, sessão diferente da do cidadão | passou: situação + texto aprovado, só por número; sem nome, telefone, relato ou dado informado; protocolo minúsculo funciona; inexistente e tentativa de injeção: "Não encontrei" |
| Replay: autorização | 10 rotas sem JWT; token do chatbot; JWT em `POST /v1/trilha/passos` | 401/403 |
| Replay: conteúdo | varredura de 4 detalhes por nome, telefone, relato, dado informado, token, segredo, URL | nada achado; só códigos (`CS.PASSO.TEXTO` etc.); o banco tem CHECKs que recusam texto livre |
| Replay: denúncia | lista `estado=SIGILO`, detalhe, filtro por protocolo, `sigilo:true` no POST | item só com estado, ref, canal e data; detalhe só com o aviso; denúncia fora de filtros por fluxo e por protocolo; passo após a marca não grava |
| Replay: contratos | paginação de passos (`de`, `limite`, `proximo`), resumo soma tudo, 400 em filtros inválidos, 404 em ref inexistente, `Cache-Control: no-store`, sem rota de escrita/exclusão, catálogo com versão inexistente 404, acesso registrado em `AcessoReplay` | passou |
| Replay: POST de passos | gravar, duplicado, campo livre 400, `decisao` com texto 400, tokens sem OpenAI 400 | passou |
| Replay: retenção de 12 meses | só pela suíte de integração (`trilha.integration.ts`, passou); a rotina roda a cada 6 h, não forcei | não verificado ao vivo |
| Trilha ligada x desligada | 5 sequências idênticas com `TRILHA_ATIVA=true` e `false` | passou: respostas idênticas; desligada não grava passos e a lista mostra SEM_TRILHA |
| Rotas sem JWT | 43 rotas (painel, replay, acervo, catálogo, usuário, WhatsApp do gestor, v1, chat) | 401/403 em todas (as duas 404 do primeiro varrimento eram caminhos errados meus; reconferi) |
| Regressão: chat | 21 verificações (anexos recusados/aceitos, >50 MB, denúncia sem foto, áudio sem backend-python recusado, urgência 192/190/188, "urgência" solta, limite de 30 por sessão, 400 em vazio/4001/sessão inválida, reenvio idempotente, estado/apagar) | 20/21; a falha é 403 (não 401) sem token, comportamento já conhecido do ciclo 1, não é regressão |
| Regressão de aprovados | A1/B3/B4/B5/B6/B8/M3, M1, entregas | sem regressão |
| deploy-master | `deploy-master.yml`: PR só valida; os jobs de construir e implantar exigem push na `master` e a variável `MASTER_VPS_HOST`; `deploy-develop.yml` sem mudança desde a v2 | inativo, como pedido |
| Aba Replay e telas do gestor no navegador | só build, tipos, eslint e 21 testes de `node --test`; sem navegador | não verificado |

## Achados

Sem Crítico. Sem Alto.

### Médio

**M-V3-1. Aviso "há uma atualização" em manifestação reprovada leva a uma consulta sem novidade.**
Reproduzir: manifestação (sugestão) registrada pelo WhatsApp; gestor reprova com justificativa; aguardar 30 s; o cidadão recebe "Há uma atualização na sua manifestação, protocolo MT-... Para ver, ... Consultar um protocolo"; enviar `menu`, `4`, protocolo.
Esperado: a consulta mostrar algo que corresponda à atualização.
Obtido: "Situação: Em análise. Último andamento ... Este não é um protocolo oficial da SES." Sem texto. É coerente com a decisão (reprovação não publica texto), mas o aviso promete uma atualização que o cidadão não consegue ver. Decisão do PO: manter o texto do aviso, mudar o aviso de reprovada ou mostrar a situação "Reprovada".

**M-V3-2. Pré-veredito de manifestação (elogio, sugestão, reclamação) diz "Documento necessário ausente do acervo", com flag.**
Reproduzir: registrar uma sugestão pelo chat; abrir o item no painel.
Esperado: nada ou um texto que faça sentido para manifestação. Obtido: `preVeredito=NAO_VIAVEL`, motivo `a`, análise "Informações insuficientes para concluir. Documento necessário ausente do acervo.". Não bloqueia (a aprovação de manifestação não exige veredito), mas pode confundir o gestor. Confirmar com o PO se manifestação deve ter pré-veredito.

### Baixo

- B-V3-1. Documentos desencontrados na branch: `docs/decisoes.md` ainda diz "M1 pendente de decisão" e `docs/requisitos.md` mantém RF-ST-13 e CA-ST-15 ("nenhum texto de resposta aprovada"); a correção só aparece na Parte 11, que existe apenas como alteração local não commitada no checkout principal (junto com as Partes 9, 10 e 11 de `requisitos.md` e `backlog.md`). Na branch `integracao/v3` esses arquivos têm só as Partes 1 a 7.
- B-V3-2. Editar e reaprovar um item já avisado gera um segundo aviso (nova versão, mesmo evento). Está documentado em `docs/trilha-e.md` ("nova versão ... gera novo aviso") e pendente de confirmação do PO. O texto é o mesmo, então o cidadão pode receber dois avisos iguais para o mesmo protocolo.
- B-V3-3. Os passos de uma denúncia gravados antes da marca SIGILO (e os do mesmo atendimento depois, se chegarem de outra origem não) permanecem no banco (por exemplo, 30 passos de `CS.PASSO.MUNICIPIO`, `CS.PASSO.TEXTO` num atendimento SIGILO). São só códigos e a API nunca os devolve, como documentado; fica a decisão de apagá-los junto com a marca.
- B-V3-4. Aviso de edição duplicado no front: `minuta.tsx` e `detalhe.tsx` mostram um alerta quando o item está publicado (textos quase iguais, vistos no código; não vi na tela).
- B-V3-5. Chat web sem token devolve 403 e não 401 (já visto no ciclo 1). Sem impacto.
- B-V3-6. Abertos do ciclo 1 sem mudança: B1/B2 (flushdb e teste de relógio na suíte de recuperação de senha), B7 (paráfrase de relato de denúncia passa no RF10), B9 (o número do cidadão fica 30 dias no Redis, `chatbot:wa:janela:*`, agora também usado pelo aviso de manifestação; conferir o aviso de privacidade).
- B-V3-7. A contingência (n8n fora) produz 50 a 60 `ERROR ... Falha ao conduzir item (TypeError)` no log por rodada de teste. Sem dado pessoal; é esperado com o n8n ausente, mas na VPS um n8n fora do ar encheria o log.

## O que só vale na VPS (não verificado aqui)

- WhatsApp real: entrega pela Meta (token, `phone_number_id`, janela de 24 h, falhas e `FALHOU` ao vivo), recebimento e assinatura do webhook, PDF da minuta.
- n8n real: WF-01..06, a conversa por IA (WF-06), o que gera os passos do replay (nós `Trilha ...`) e a ligação com `atendimento_ref`/`trilha.ref`; só o contrato do endpoint foi testado.
- OpenAI real (classificação, pré-veredito, RAG, transcrição) e Whisper local (áudio): usei respostas simuladas; o áudio falha fechado sem o backend-python.
- Navegador: aba Replay (player, teclado, "reduzir movimento"), telas do gestor, alerta de edição, iframe do Streamlit e websocket.
- Proxy com `X-Cidadao-IP` (M2 do ciclo 1) e HTTPS.
- Acervo real preenchido (CA-GP-21), seed do deploy e o próprio script `deploy-vps.sh` de ponta a ponta (SSH, compose, imagens). Só o bloco de migrations foi rodado por `psql`.
- Retenção de 12 meses da trilha rodando sozinha (a cada 6 h).
