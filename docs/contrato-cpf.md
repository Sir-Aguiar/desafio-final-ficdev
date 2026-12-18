# Contrato de dados do CPF (Parte 11, fatia 1A), schema da T0

Escopo deste arquivo: contrato de dados do schema (T0) e contrato do CPF no backend, no webhook `/v1` e na conversa (T1, F-117), para a T2 (n8n) e a T3 (Streamlit) codarem contra ele. Migration: `backend/prisma/migrations/20261229000000_titular_cpf`. Limpeza do `chatbot_hml` e API da aba LGPD ficam para a fatia seguinte (T4).

## Tabela `operacao."Titular"` (Prisma `Titular`)

| Campo | Tipo | Regra |
| --- | --- | --- |
| `id` | uuid, PK | `gen_random_uuid()` |
| `cpfCifrado` | bytea (`Bytes`) | AES-256-GCM: `iv` (12 bytes) + `tag` (16 bytes) + texto cifrado. Chave de ambiente. |
| `chaveVersao` | int, padrão 1 | Versão da chave de cifra, para troca de chave. |
| `cpfHash` | char(64), único | HMAC-SHA-256 do CPF normalizado (11 dígitos) com pepper de ambiente distinto da chave de cifra. Hexadecimal minúsculo. CHECK `^[0-9a-f]{64}$`. |
| `criadoEm`, `atualizadoEm` | timestamptz(3) | `now()`. Prisma não atualiza `atualizadoEm` sozinho: a T1 define na escrita. |

- Nenhuma coluna guarda CPF em claro, máscara ou últimos dígitos. A máscara `***.***.***-NN` (só os dois últimos dígitos) é calculada na leitura, decifrando.
- Índice: `Titular_cpfHash_key` (único). Única forma de achar um titular.
- Relação: `Titular.processos` (1:N com `Processo`).
- Grants: `ficdev_node` tem SELECT, INSERT, UPDATE. DELETE entra na migration da fatia 2 (apagamento).
- Variáveis de ambiente: ver a seção "Variáveis de ambiente" abaixo.

## Colunas novas em `operacao."Processo"`

| Campo | Tipo | Regra |
| --- | --- | --- |
| `identificado` | boolean, padrão `false` | true em processo identificado (não anônimo, não denúncia). |
| `titularRef` | uuid, anulável, FK para `Titular.id` | `ON DELETE SET NULL`. Índice `Processo_titularRef_idx`. |
| `cpfStatus` | enum `CpfStatus`, padrão `NAO_SE_APLICA` | `INFORMADO`, `RECUSADO`, `NAO_SE_APLICA`. Nunca guarda o número. |

- CHECK `Processo_titularRef_status`: `titularRef IS NULL OR (cpfStatus = 'INFORMADO' AND identificado)`. Logo `titularRef` exige `INFORMADO` e `identificado = true`.
- Denúncia (inclusive identificada): `titularRef` nulo, `cpfStatus = NAO_SE_APLICA`. A regra de nunca gravar é da T1; o banco só impede titular sem `INFORMADO`.
- Processos antigos: continuam válidos (`identificado = false`, `titularRef` nulo, `NAO_SE_APLICA`).
- `ConteudoProcesso` e demais tabelas: sem coluna de CPF nem de titular.
- `Atendimento` não ganha vínculo: o titular chega por `Atendimento.processoId` -> `Processo.titularRef`.

## Fora desta fatia

`PedidoApagamento` e `LapideApagamento` (fatias 2 e 3, nova migration depois de `20261229000000`).

---

# Contrato da T1 (backend do CPF, fatia 1A)

## Variáveis de ambiente (`backend/src/config/env.schema.ts`)

| Variável | Regra |
| --- | --- |
| `CPF_CHAVE` | 64 caracteres hexadecimais (32 bytes; `openssl rand -hex 32`). Chave do AES-256-GCM. |
| `CPF_HMAC_CHAVE` | 32 ou mais caracteres. Pepper do HMAC-SHA-256. Diferente de `CPF_CHAVE` (o boot falha se forem iguais). |
| `CPF_CHAVE_VERSAO` | Inteiro, padrão 1. Gravado em `Titular.chaveVersao`. Só a versão configurada decifra; a troca de chave exige reencriptar antes (a rotina de rotação não existe nesta fatia). |
| `NODE_ENV` | Em `production`, ausência de `CPF_CHAVE` ou `CPF_HMAC_CHAVE` derruba o boot com `Informe CPF_CHAVE em produção (cifra e busca do CPF).`. Fora de produção, ausentes, valem chaves fixas de teste (`cifra-cpf.ts`); nunca use em produção. |

`compose.yaml` repassa as três ao `backend-node`. O deploy precisa gerar e guardar as chaves (fora desta fatia): sem elas o backend em produção não sobe.

## Formato e validação (F-101)

- Entrada aceita: `^\d{3}[.\s-]?\d{3}[.\s-]?\d{3}[.\s-]?\d{2}$` depois de `trim`. Normaliza para 11 dígitos.
- Rejeita: tamanho diferente de 11, sequência repetida (`000...0` a `999...9`), dígito verificador errado.
- Verificadores: `d9 = (soma(i=0..8, dig[i] * (10 - i)) * 10 % 11) % 10` e `d10 = (soma(i=0..9, dig[i] * (11 - i)) * 10 % 11) % 10`.
- Tabela de casos única (backend, n8n e Streamlit devem passar nela): `backend/src/modules/titular/cpf-casos.json`. Só CPFs fictícios.
- Máscara de exibição: `***.***.***-NN` (regex `^\*{3}\.\*{3}\.\*{3}-\d{2}$`).

## Mascaramento `[CPF]` (F-118)

- Backend: `mascararCpf()` e `mascarar()` em `backend/src/modules/ia/mascarar.ts`. Algoritmo (QA-CPF-01): os grupos de dígitos do texto (sequências de `\d`) são ligados em correntes quando o que fica entre dois grupos são 1 a 4 separadores quaisquer entre espaço (inclusive vários e quebra de linha), `.`, `,`, `/`, `\`, `_`, hífen e travessões (U+2010 a U+2015, U+2212). Dentro de uma corrente, qualquer sequência de grupos vizinhos que some exatamente 11 dígitos e passe nos dígitos verificadores vira `[CPF]` (do primeiro ao último dígito; o separador fora do CPF fica). Cobre `529.982.247 - 25`, `529,982,247,25`, `5 2 9 9 8 2 2 4 7 2 5`, hífen/travessão unicode, `529.982.247-` + quebra de linha + `25`. Não trocam: telefone com forma de DDD + 9 dígitos (grupos 2+5+4, 2+4+5, 2+9), `MT-` colado antes da corrente (protocolo), data/hora (`:` não separa) e números com mais ou menos de 11 dígitos na corrente. O que não passa segue para a regra de números longos (7+ dígitos viram espaço).
- O mesmo algoritmo está em `chat-streamlit/logica.py` (`mascarar_cpf`, exibe `***.***.***-NN` e, na dúvida 3+3+3+2, `[CPF]`) e no nó "Aplicar regras" do WF-06 (`mascararCpf`). Tabela comum em `backend/src/modules/titular/cpf-casos.json`: `mascaramento.casos` (13 variações que devem virar CPF mascarado, incluindo as 10 do QA) e `preservar.casos` (telefone, protocolo, data e dígitos soltos que não podem mudar). Testes: `mascarar.spec.ts`, `mascarar.qa-cpf.spec.ts`, `cpf-openai.spec.ts` (F-119, cada variação em chat, embedding e transcrição), `n8n/testes/wf06.cpf.test.mjs` e `chat-streamlit/tests/test_cpf.py`.
- Onde o backend aplica: início de `ConversaService.responder` (fora da etapa do CPF), `fluxoN8n` (texto enviado ao n8n, WF-01 e WF-06), `avancar` (estado da conversa: município, relato, medicamento, nome), `novoItem` (o que é gravado), complemento, e a última barreira em `GeracaoService`, `EmbeddingService` e `IaService` (todo corpo à OpenAI).
- n8n e Streamlit: o texto que já chega ao backend é mascarado ali. O que o n8n ou o Streamlit guardar por conta própria (histórico, `localStorage`, log, execução salva) precisa aplicar a mesma regra e a tabela de `cpf-casos.json`/`mascarar.spec.ts`.

## Estado da conversa (WF-06 e canais)

`Conversa` (`backend/src/modules/chatbot/conversa.ts`, espelhado em `orquestracao.ts`) ganha:

| Campo | Tipo | Regra |
| --- | --- | --- |
| `passo` | novo valor `cpf` | Etapa do CPF. Mensagem lida só por regra, no backend. |
| `titularRef` | uuid | Referência do `Titular`. Só com `cpfStatus = INFORMADO`. |
| `cpfMascara` | `***.***.***-NN` | Para mostrar ao cidadão. |
| `cpfStatus` | `INFORMADO` \| `RECUSADO` \| `NAO_SE_APLICA` | `RECUSADO` só aparece no estado `menu` logo depois da recusa. |
| `cpfTentativas` | 0 a 5 | Inválidos seguidos na etapa. |

O número do CPF NUNCA entra no estado, em `chat_sessions`, `processed_messages`, `api_outbox.payload` nem no Redis. A T2 deve preservar esses quatro campos no `conversa` devolvido pelo WF-06 e gravar no `chat_sessions` só o que o backend devolver.

### Transições (o backend impõe; o WF-06 pode espelhar)

1. Solicitação (qualquer cenário): `ciencia` (resposta 1) -> `cpf` -> `tipo` -> `municipio` -> ...
2. Manifestação que não é denúncia: `ciencia` -> `tipo` -> `cpf` -> `municipio` -> `texto` -> ...
3. Denúncia (anônima ou identificada): `tipo` (Denúncia) -> `ciencia` própria -> `municipio`. NUNCA passa por `cpf`; o backend remove `titularRef`/`cpf*` de qualquer conversa de denúncia.
4. Porta no backend: se o WF-06 devolver `tipo`, `municipio`, `medicamento`, `texto`, `nome`, `telefone` ou `resumo` de solicitação (ou de manifestação não denúncia, depois do `tipo`) sem `cpfStatus = INFORMADO`, o backend troca o passo por `cpf` e responde com a pergunta fixa. Isso garante a ordem mesmo com WF-06 desatualizado.
5. Na etapa `cpf` a mensagem NÃO vai ao WF-06, ao WF-01, ao RAG nem à OpenAI: o backend não chama `orquestrar` nem `duvida`. Mídia na etapa recebe o aviso "só texto" e repete a pergunta.
6. CPF válido: o backend grava o `Titular`, responde `Recebi o CPF ***.***.***-NN. Se estiver errado, envie "cancelar" e comece de novo.` mais a próxima pergunta, e a conversa segue com `titularRef`, `cpfMascara` e `cpfStatus = INFORMADO` (solicitação -> `tipo`; manifestação -> `municipio`).
7. CPF inválido: `Não consegui conferir esse CPF. ...` e repete; `cpfTentativas` sobe. Na 3ª tentativa a pergunta vira `1. Seguir sem CPF (só dúvidas, nada será registrado)` e `2. Voltar ao menu`.
8. Recusa (`prefiro não informar`, `não quero informar`, `recuso`, `sem cpf`, `pular` ou `1` depois da 3ª tentativa): `conversa = { passo: 'menu', cpfStatus: 'RECUSADO' }`, nada é coletado nem registrado, e o cidadão segue só com dúvidas (D2). `cancelar` e `menu` valem na etapa como em qualquer coleta.
9. Registro: `registrarConfirmado` (ferramenta `registrar`) e o registro local NÃO gravam solicitação nem manifestação identificada sem `cpfStatus = INFORMADO` e `titularRef`. Resposta da ferramenta sem resumo aguardando: `409 Não há resumo aguardando confirmação.`.
10. Processo gravado: identificado -> `Processo.identificado = true`, `titularRef`, `cpfStatus = INFORMADO`; denúncia -> `identificado = false`, `titularRef = null`, `cpfStatus = NAO_SE_APLICA`.

Pergunta fixa da etapa (texto canônico, em `conversa.ts`): `Para identificar seu pedido e permitir a consulta depois, informe seu CPF, só números. Ele é guardado cifrado, não é repetido por inteiro nesta conversa e você pode pedir a exclusão dos seus dados a qualquer momento.` e, na linha seguinte, `Se preferir não informar, responda "prefiro não informar": sem CPF eu só posso tirar dúvidas, não registro solicitação nem manifestação identificada.` O backend sempre devolve este texto ao entrar na etapa; o WF-06 não precisa copiá-lo.

### Replay (trilha)

- Sem nó `CS.PASSO.CPF` (o catálogo `n8n/catalogo-nos.json` é da T2; adicionar o nó lá e na cópia `catalogo-nos.ts` é pendência). O fato aparece em `CS.RESPOSTA` com `decisao = CPF_INFORMADO` ou `CPF_RECUSADO`, sem valor nem máscara. `passoAntes`/`passoDepois` aceitam `cpf`.

## Webhook `/v1` (WF-05 -> backend), F-102 e F-117

Rotas: `POST /v1/solicitacoes/minutas`, `POST /v1/ouvidoria/manifestacoes`, `POST /v1/atendimentos`. Cabeçalhos como antes (`Idempotency-Key` UUID, token interno).

### Campos novos no corpo (minuta e manifestação)

| Campo | Tipo | Regra |
| --- | --- | --- |
| `cpf` | string, 11 dígitos, opcional | Campo próprio. Só dígitos, com verificadores certos (`400` se inválido). Também vale `paciente.cpf`, `identificacao_restrita_ouvidoria.cpf` ou `cidadao.cpf` (agora opcionais). Se vier, o backend cifra e cria ou acha o `Titular`. Nunca em `relato` nem em texto livre. |
| `titular_ref` | uuid, opcional | Titular já gravado pelo backend na conversa. É o que o n8n e a `api_outbox.payload` devem carregar no lugar do CPF. Titular inexistente: `422`. |

Informe `cpf` OU `titular_ref`, nunca os dois (`422`). O `api_outbox.payload` NÃO pode guardar o CPF em claro: use `titular_ref`.

### Regras por rota

| Rota | CPF |
| --- | --- |
| `solicitacoes/minutas` | Identificada: exige `cpf` ou `titular_ref` (`422 Informe o CPF do titular em registro identificado.`). |
| `ouvidoria/manifestacoes`, `tipologia != DENUNCIA` e `modalidade_identificacao != ANONIMA` | Exige `cpf` ou `titular_ref`. |
| `ouvidoria/manifestacoes`, `tipologia = DENUNCIA` (anônima, sigilosa ou identificada) ou `modalidade = ANONIMA` | Rejeita `cpf` e `titular_ref` (`422 Este registro não aceita CPF nem titular.`). `identificacao_restrita_ouvidoria.cpf` também. |
| `atendimentos` (orientação) | Rejeita CPF (`422`). |

### Resposta

`201`/`200` como antes, com campos novos só em registro identificado, sem o CPF:

```json
{
  "recebimento_id": "uuid",
  "atendimento_id": "uuid",
  "status": "PENDENTE_REVISAO_HUMANA",
  "cpf_status": "INFORMADO",
  "cpf_mascara": "***.***.***-25"
}
```

O resumo do recebimento guarda `titular_ref`, `cpf_status` e `cpf_mascara` (nunca o número). Repetir a mesma `Idempotency-Key` com o mesmo corpo devolve o mesmo recibo; com corpo diferente, `409`.

### Códigos de erro

| Status | Quando |
| --- | --- |
| `400` | Corpo inválido, inclusive `cpf` com dígito errado, formato com pontuação (o campo aceita só 11 dígitos) ou `titular_ref` que não é uuid. A mensagem não ecoa o valor. |
| `422` | Falta CPF/titular em registro identificado, CPF/titular em registro que não aceita, `cpf` e `titular_ref` juntos, `titular_ref` desconhecido, `CPF inválido.` na gravação do titular. |
| `409` | Idempotency-Key já usada com outro corpo. |

## Chaves Redis (sem mudança de nome)

`chatbot:wa:conversa:{sessaoRef}` guarda o estado da conversa (com `titularRef`, `cpfMascara`, `cpfStatus`, `cpfTentativas`, nunca o CPF). Nenhuma chave nova. A limpeza por titular (F-112) é da T4.

## Consulta por protocolo + CPF (F-104, CA-CR-10, M1; QA-CPF-02)

Vale no chat web e no WhatsApp, igual, pelo mesmo `ConversaService`.

1. Menu `4`, "quero consultar" ou o protocolo no texto levam ao passo `protocolo` (pede o número). O texto digitado segue para o passo novo `consulta_cpf`, sem consultar nada: o bot não diz se o protocolo existe. O protocolo fica em `conversa.protocoloConsulta` (nunca o CPF).
2. No passo `consulta_cpf` o backend lê a mensagem por regra fixa (como a etapa `cpf`: nada vai ao n8n, à OpenAI nem ao RAG; o texto não é mascarado porque é o CPF, e não é registrado na trilha). CPF válido: consulta com protocolo + CPF. "não tenho", "pular", "prefiro não informar" (com ou sem pontuação): consulta só com o protocolo (processos antigos). CPF inválido: pede de novo, sem consultar e sem contar tentativa.
3. A comparação é pelo titular: o CPF vira o hash HMAC, acha o `Titular`, e a consulta só abre se `Processo.titularRef` for o mesmo. Processo identificado com CPF errado, ausente ou protocolo inexistente: a mesma resposta, `Não encontrei um registro com esse protocolo e CPF. Confira os dados e tente de novo pelo menu.` Processo sem titular (antigos, anônimos): continua só por protocolo, como na M1 (WhatsApp: só da própria conversa; web: qualquer sessão).
4. Bloqueio: 5 respostas "não encontrei" para o mesmo par sessão + protocolo bloqueiam a consulta por 15 minutos (Redis `chatbot:wa:consulta:{sessaoRef}:{PROTOCOLO}`, contador com TTL; protocolo fora do formato `MT-...` conta em `invalido`). Bloqueada, até o CPF certo recebe `Muitas tentativas para esse protocolo. Aguarde alguns minutos para tentar de novo.` O bloqueio vale mesmo para protocolo inexistente (não revela a existência). Constantes em `conversa.service.ts` (`TENTATIVAS_CONSULTA`, `BLOQUEIO_CONSULTA_SEGUNDOS`).
5. Contrato com o n8n: o WF-06 nunca chama a ferramenta `consultar`; ele responde o pedido do CPF e devolve `passo = consulta_cpf` com `protocoloConsulta`. O endpoint `POST /chatbot/ferramentas/consultar` continua existindo, mas sem CPF só devolve processo sem titular. Novo valor de `passo`: `consulta_cpf` (schema de `orquestracao.ts`, trilha e WF-06).
6. O CPF existe só na memória do turno (`Passo.cpf`); não vai a log, trilha (o passo `consulta_cpf` não gera `CS.PASSO`), estado ou banco. O complemento com documento de apoio usa a mesma conferência (seção abaixo). Falta o desbloqueio manual.

## O que NÃO está nesta fatia (T1)

- Complemento de TEXTO por protocolo + CPF (F-104): o comando `complementar MT-... <n> <texto>` continua só por protocolo e sessão; o texto livre com CPF é mascarado antes de gravar. A CONSULTA por protocolo + CPF (QA-CPF-02) e o complemento COM DOCUMENTO DE APOIO (QA-CPF2-02, seção abaixo) já usam protocolo + CPF.
- Reaproveitar o CPF na mesma sessão (RF-CP-11) e a pergunta "o pedido é para você?" (RF-CP-07).
- Confirmação "termina em NN" antes de gravar o titular (CB-CP-10): hoje o titular é gravado e o cidadão vê a máscara na resposta, com `cancelar` para recomeçar. Um titular digitado errado fica sem processo (a T4 deve tratar titular órfão).
- Endpoint de limpeza do `chatbot_hml` (F-112/F-117, parte da limpeza) e rotação de chave.

---

# Contrato da T7 (SES04 com encaminhamento anexado, fatia 1B)

Decisões e regras em `docs/decisoes.md` ("SES04 com encaminhamento anexado").

## Estado da conversa

| Campo | Tipo | Regra |
| --- | --- | --- |
| `passo` | novo valor `encaminhamento` | Só na SES04 (`cenario = consulta`), depois de `telefone` e antes de `resumo`. A mensagem é lida só por regra, no backend: não vai ao WF-06, ao WF-01, ao RAG nem à OpenAI. |
| `encaminhamento` | `anexado` \| `pendente` | Como a etapa terminou. Ausente: etapa não feita. Só o fato, nunca conteúdo. |

O arquivo não passa pelo estado: é um anexo da coleta (`Anexo.sessaoRef`, `processoId` nulo) e o backend consulta o banco a cada mensagem da etapa.

## O que a T2 (n8n, WF-06) precisa fazer

O backend já impõe tudo isto e não depende do WF-06 novo, mas o WF-06 de hoje ainda erra a SES04. Alinhar:

1. Passo `tipo` da SES04: o WF-06 faz `if (conversa.cenario && conversa.cenario !== 'medicamento')` e cai na pergunta sim/não/não sei. Trocar a condição para "o cenário tem `perguntaIndicacao` não vazia" (SES05, SES06, SES08). Na SES04 (sem `perguntaIndicacao`) vale a lista `Inicial`/`Renovação` como no SES01. O backend manda `cenarios[*].indicacao` sempre preenchido (SES04: `Tipo`) e a SES04 SEM `perguntaIndicacao`.
2. Depois de `telefone`, na SES04, o próximo passo é `encaminhamento` (não `resumo`). Se o WF-06 devolver `resumo` sem `conversa.encaminhamento`, o backend o troca por `encaminhamento` com a pergunta fixa (porta, como a do CPF). O WF-06 deve aceitar `encaminhamento` no enum de `passo` e preservar `conversa.encaminhamento`.
3. No passo `encaminhamento` o WF-06 não é chamado (o backend responde). Só devolver a conversa inalterada se um dia for chamado.
4. Resumo da SES04 no WF-06: `Tipo: ...` e `Encaminhamento anexado: sim|pendente` (nunca "Tem encaminhamento médico").
5. Anexo: o canal já aceita arquivo depois do CPF. O WF-05/WF-06 não precisa transportar o arquivo; ele segue pelo canal de anexos do backend.
6. Catálogo do Replay: `CS.PASSO.ENCAMINHAMENTO` não existe em `n8n/catalogo-nos.json` (nem na cópia `catalogo-nos.ts`). O backend não emite o nó (como no CPF); `passoAntes`/`passoDepois` aceitam `encaminhamento`. Adicionar o nó é pendência da T2.
7. Canal web/Streamlit (T3): a SES04 pede o encaminhamento depois do telefone; o botão de anexo deve estar habilitado desde o passo `municipio` (o backend recusa antes do CPF, com "Responda a pergunta atual e depois envie o arquivo."). "Enviei" ou "não tenho" seguem como texto normal.

## Detalhe do item (para o painel, T5)

Dois campos novos no detalhe: `encaminhamentoAnexado: boolean | null` e `avisoSemEncaminhamento: string | null`. `motivosIncompletos` pode trazer `g`, com o texto "Encaminhamento ausente: aguardando documento de encaminhamento anexado." em `motivosIncompletosTexto`.

---

# Complemento com documento de apoio (QA-CPF2-02, integração CPF v4)

Vale no chat web e no WhatsApp, igual, pelo mesmo `ConversaService`. Sem migration: usa `Anexo.processoId`, o dicionário do pré-veredito (JSON) e `EventoAuditoria`.

1. Comando: `complementar MT-...` (sem número de pendência; `complementar MT-... documento` também vale). Os textos "pode enviar depois" da etapa do documento (`SEM_DOCUMENTO_DE_APOIO`, `SEM_ENCAMINHAMENTO`) citam esse comando. O comando antigo `complementar MT-... <n> <texto>` (pendência do gestor) não muda.
2. Passo novo `complemento_cpf`: pede o CPF do titular por regra fixa (como `consulta_cpf`: nada vai ao n8n, à OpenAI nem ao RAG; o CPF só existe na memória do turno). "não tenho" (com ou sem pontuação) vale para processo antigo, sem titular (só protocolo; web: qualquer sessão; WhatsApp: só a própria conversa, regra da M1). CPF mal formado pede de novo sem contar.
3. Conferência: `ItemService.localizarParaDocumento(protocolo, sessao, web, titularRef)` aplica a mesma regra de titular da consulta (`podeAbrir`). Protocolo inexistente, CPF errado ou ausente em processo identificado: a mesma resposta genérica da consulta e a mesma contagem (Redis `chatbot:wa:consulta:{sessaoRef}:{PROTOCOLO}`, 5 erros bloqueiam por 15 minutos, inclusive com o CPF certo). Só solicitação aceita o documento (`Só solicitações aceitam documento de apoio.`); pedido já decidido ou encerrado (fora de RECEBIDO, EM_TRIAGEM, EM_ANALISE, EM_REVISAO, EM_CORRECAO) recebe aviso.
4. Passo novo `complemento_anexo` (estado: `processoComplemento` = id do processo já conferido, `protocoloConsulta`; nunca o CPF). `situacaoParaAnexo(sessao, categoria)` devolve `ok` só para IMAGEM; vídeo e áudio recebem `AVISOS_ANEXO.so_imagem`. Texto no lugar da imagem: `Ainda não recebi a imagem do documento.` PDF no WhatsApp (`type: document`) recebe `Só aceito imagem como documento...` (QA-CPF2-08) e a pergunta atual. `cancelar` desiste e descarta o arquivo solto; urgência (192/190) interrompe sem dizer que havia coleta.
5. Imagem recebida (WhatsApp `receberAnexo`, web `POST /chatbot/web/anexo`): o arquivo é gravado como qualquer anexo (tipo real conferido, `Anexo.sessaoRef`, `processoId` nulo) e `ConversaService.conciliarAnexo` (sob a trava da sessão) detecta `complemento_anexo` e: (a) `AnexoService.vincularDocumento(sessao, processoId)` liga as imagens soltas ao processo; (b) `ItemRepository.documentoDeApoioRecebido(processoId, anexoIds)` remove o `pre_veredito` do dicionário (zera tentativas) e grava `EventoAuditoria` (`etapa = RECEPCAO`, `decisao = DOCUMENTO_DE_APOIO_ANEXADO`, `detalhe = { origem, anexos, preVereditoRefeito }`, sem CPF); (c) `PreVereditoService.gerar(processoId)` refaz o pré-veredito já com o anexo (SES04 sai de retido; nos demais o motivo `h` some; falha aqui não desfaz o vínculo, o relógio de 30 s refaz); (d) a conversa volta a `livre` e o cidadão recebe `Recebi o documento de apoio e juntei ao protocolo MT-.... A análise do pedido foi atualizada e um servidor vai avaliar.` (retorno de `conciliarAnexo`, usado pelos dois controladores no lugar de `Recebi seu arquivo`).
6. `gravarPreVeredito` não sobrescreve um pré-veredito concluído gerado enquanto esperava a trava e usa chave de auditoria com a hora quando já existe o `ok` anterior (a regeneração depois do complemento não colide).
7. Trilha: `complemento_cpf` e `complemento_anexo` não geram `CS.PASSO` (como `consulta_cpf`). Valem em `passoAntes`/`passoDepois` e no schema de `orquestracao.ts` (para o estado voltar do WF-06 sem erro; o WF-06 nunca é chamado nesses passos).
8. Limites: só 1 imagem por complemento (a conversa termina ao receber); processo com veredito já confirmado ou encerrado não recebe; PDF fora (QA-CPF-04).
