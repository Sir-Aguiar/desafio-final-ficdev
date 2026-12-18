# Replay do atendimento: contrato do backend (fase 1)

Trilha de passos de cada atendimento, lida pelo painel do gestor. Decisões da Parte 10: qualquer gestor logado vê; denúncia nunca gera trilha visível (SIGILO); só caminho (nós, etapas, decisões em código), nunca texto do cidadão ou do bot, telefone, token ou segredo; retenção de 12 meses; atendimentos antigos mostram "sem trilha".

Tipos TypeScript do contrato: `backend/src/modules/trilha/trilha.tipos.ts`. Todas as respostas do painel levam `Cache-Control: no-store`.

## Rotas

| Rota | Quem chama | Auth |
| --- | --- | --- |
| `POST /v1/trilha/passos` | n8n e backend | `Authorization: Bearer <CHATBOT_API_TOKEN>` (ChatbotGuard) |
| `GET /painel/replay/atendimentos` | frontend do gestor | JWT do gestor (qualquer gestor logado) |
| `GET /painel/replay/atendimentos/:ref` | frontend do gestor | JWT; grava o acesso (servidor e data) |
| `GET /painel/replay/catalogo` | frontend do gestor | JWT |
| `GET /painel/replay/mapa` | fase 3 (F-97) | não implementada nesta fase |

Sem login: 401. Não existe rota de edição ou exclusão da trilha.

## Estados do atendimento

- `COM_TRILHA`: há passos gravados e não há marca SIGILO.
- `SEM_TRILHA`: atendimento anterior ao replay (ou sem passos gravados). `:ref` é o id do processo.
- `SIGILO`: o atendimento é ou virou denúncia. Só se sabe canal e data. Nenhum passo, tempo, contagem, fluxo, desfecho ou protocolo é devolvido. Os passos gravados antes da virada continuam no banco, mas nunca saem na API nem entram em agregados.

## GET /painel/replay/atendimentos

Query (todos opcionais): `page` (1), `limit` (1 a 50, padrão 50), `inicio` e `fim` (AAAA-MM-DD, dia em America/Cuiaba), `canal` (`WEB`|`WHATSAPP`), `fluxo` (`DUVIDA`|`SOLICITACAO`|`MANIFESTACAO`|`CONSULTA`|`MENU`), `desfecho` (`REGISTRADO`|`CONSULTADO`|`ORIENTADO`|`CANCELADO`|`EXPIRADO`|`ABANDONADO`|`URGENCIA`|`INDISPONIVEL`), `estado`, `comFalha` (`true`|`false`), `protocolo` (`MT-...`). Filtros de fluxo, desfecho, falha e protocolo só alcançam `COM_TRILHA`. Ordem: mais recente primeiro. Cada conversa é um item (o mesmo telefone não agrupa).

```json
{
  "itens": [
    {
      "estado": "COM_TRILHA",
      "atendimentoRef": "0b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
      "refCurta": "0b1f2c3d",
      "canal": "WHATSAPP",
      "fluxo": "SOLICITACAO",
      "desfecho": "REGISTRADO",
      "iniciadoEm": "2026-12-27T14:03:11.402Z",
      "passos": 14,
      "falhas": 0,
      "protocolo": "MT-ABC123"
    },
    { "estado": "SIGILO", "atendimentoRef": "…", "refCurta": "…", "canal": "WEB", "iniciadoEm": "…" },
    { "estado": "SEM_TRILHA", "atendimentoRef": "…(id do processo)", "refCurta": "…", "canal": null, "iniciadoEm": "…", "protocolo": "MT-XYZ789" }
  ],
  "total": 3, "page": 1, "limit": 50, "totalPages": 1
}
```

Horários vêm em ISO UTC; a tela exibe em America/Cuiaba.

## GET /painel/replay/atendimentos/:ref

`:ref` é UUID. Query: `de` (sequência inicial, padrão 1) e `limite` (1 a 500, padrão 500). Ref inexistente: 404 genérico. Registra o acesso (servidor e data) também para SIGILO.

`SIGILO` ou `SEM_TRILHA` (200):

```json
{ "estado": "SIGILO", "atendimentoRef": "…", "aviso": "Sem trilha por sigilo." }
```

`COM_TRILHA` (200):

```json
{
  "estado": "COM_TRILHA",
  "atendimentoRef": "…",
  "canal": "WEB",
  "fluxo": "MANIFESTACAO",
  "desfecho": "REGISTRADO",
  "iniciadoEm": "…",
  "ultimoEm": "…",
  "versaoFluxo": "1",
  "protocolo": "MT-ABC123",
  "processoId": "…",
  "passos": [
    {
      "tipo": "PASSO", "sequencia": 1, "ocorridoEm": "…",
      "no": "CS.PASSO.MENU", "noRemovido": false,
      "macroetapa": "ROTEAMENTO", "origem": "BACKEND",
      "passoAntes": "livre", "passoDepois": "menu",
      "decisao": "ABRIR_MENU", "ferramenta": null,
      "motor": "REGRA", "resultado": "CONCLUIDA", "duracaoMs": 3,
      "tentativa": null, "codigoErro": null,
      "fontes": [], "referencias": [], "versaoFluxo": "1", "tokens": null
    },
    { "tipo": "NAO_REGISTRADO", "sequencia": 2 },
    {
      "tipo": "PASSO", "sequencia": 3, "no": "WF06.CLASSIFICAR", "motor": "OPENAI",
      "tokens": { "modelo": "gpt-4.1-mini", "entrada": 210, "saida": 24, "custoUsd": 0.000122 }
    }
  ],
  "proximo": null,
  "resumo": {
    "macroetapas": [
      { "macroetapa": "ENTRADA_CONSENTIMENTO", "status": "CONCLUIDA", "passos": 2, "duracaoMs": 40, "falhas": 0, "novasTentativas": 0 }
    ],
    "totais": { "passos": 14, "duracaoMs": 910, "falhas": 0, "novasTentativas": 0, "tokensEntrada": 210, "tokensSaida": 24, "custoUsd": 0.000122 }
  }
}
```

(Passos abreviados no exemplo: todo `PASSO` traz todos os campos de `PassoSaida`.)

- `passos` vem ordenado por `sequencia`. Lacuna na sequência vira `{ "tipo": "NAO_REGISTRADO", "sequencia": n }`. Nada é inventado.
- `proximo` é a próxima sequência a pedir em `de` quando há mais de `limite` passos; `null` no fim.
- `desfecho` é `EM_ANDAMENTO` enquanto não há desfecho gravado. Coleta expirada ou abandonada termina com `EXPIRADO` ou `ABANDONADO`.
- `noRemovido: true` quando o `no` não existe no catálogo da `versaoFluxo` gravada (a API não falha).
- `resumo.macroetapas` vem sempre com as 7 macroetapas na ordem: `ENTRADA_CONSENTIMENTO`, `ROTEAMENTO`, `COLETA_DADOS`, `CONSULTA_ACERVO`, `RESPOSTA`, `REGISTRO_PROTOCOLO`, `REVISAO_HUMANA`. `status`: `CONCLUIDA`, `COM_FALHA`, `EM_ANDAMENTO` (última etapa de atendimento sem desfecho) ou `NAO_PERCORRIDA`. O resumo soma todos os passos do atendimento, não só o trecho devolvido, e confere com a linha do tempo.
- `resumo.auditoria` traz contagens do `EventoAuditoria` do protocolo (`eventos`, `falhas`, `revisaoHumana`), lidas da auditoria que já existe (sem duplicar); `null` sem protocolo. A macroetapa `REVISAO_HUMANA` vira `CONCLUIDA` quando há revisão na auditoria, mesmo sem passos de trilha.
- `fontes[].titulo` é o título do documento do acervo (texto público), nunca conteúdo da conversa.
- `referencias` traz só `tipo` e `estado` (ex.: `ANEXO_RECEBIDO` com `ARQUIVO_EXCLUIDO`), nunca o arquivo.

## GET /painel/replay/catalogo

Query opcional `versao`. Devolve o esqueleto: nós (código estável, rótulo, macroetapa, origem, canal, nome no n8n, se emite passo) e ligações. Um nó com `canal` só vale nesse canal; `canal: null` vale nos dois. A versão gravada em cada passo (`versaoFluxo`) escolhe o catálogo no replay.

```json
{ "versao": "1", "nos": [ { "no": "WF06.REGRAS", "rotulo": "Aplicar regras", "macroetapa": "ROTEAMENTO", "origem": "WF-06", "canal": null, "nomeN8n": "Aplicar regras", "instrumentado": true } ], "ligacoes": [ { "de": "WF06.WEBHOOK", "para": "WF06.REGRAS" } ] }
```

Fonte canônica: `n8n/catalogo-nos.json` (copiada para `backend/src/modules/trilha/catalogo-nos.ts`; um teste exige que as duas e os JSON dos workflows concordem).

## POST /v1/trilha/passos

Corpo estrito (campo fora do esquema: 400; texto livre não passa pelos formatos). Campos:

| Campo | Tipo | Obrigatório |
| --- | --- | --- |
| `chave` | string `[A-Za-z0-9_.:-]` de 8 a 100 | sim (idempotência) |
| `atendimentoRef` | UUID do atendimento | sim |
| `canal` | `WEB` ou `WHATSAPP` | sim |
| `origem` | `BACKEND`, `WF-01` a `WF-06` | sim |
| `no` | código do catálogo (`[A-Z][A-Z0-9_.:-]*`) | sim |
| `macroetapa` | uma das 7 acima | sim |
| `motor` | `REGRA`, `LOCAL`, `OPENAI` | sim |
| `resultado` | `CONCLUIDA`, `FALHOU`, `NOVA_TENTATIVA`, `ENCAMINHADA`, `BLOQUEADA`, `CONTINGENCIA` | sim |
| `versaoFluxo` | string curta | sim |
| `sequencia` | inteiro | não (o servidor assume a próxima; se a informada já existir, também) |
| `duracaoMs`, `passoAntes`, `passoDepois`, `decisao`, `ferramenta`, `tentativa{atual,maximo}`, `codigoErro`, `fontes[{documentoId,versao}]`, `referencias[{tipo,estado,id}]`, `fluxo`, `desfecho`, `processoId`, `protocolo` (`MT-...`, o servidor o liga ao processo) | | não |
| `modelo`, `tokensEntrada`, `tokensSaida`, `custoUsd` | números | só com `motor=OPENAI`, e os quatro juntos |
| `sigilo` | `true` | não: o atendimento é denúncia |

Não existe `ocorridoEm` no corpo: o horário é do servidor. Resposta 200: `{ "status": "GRAVADO" | "DUPLICADO" | "SIGILO" | "DESLIGADA" }`.

- `DUPLICADO`: a mesma `chave` já existia; nada novo foi gravado.
- `SIGILO`: `sigilo: true` ou atendimento já marcado; o passo não foi gravado. Passos anteriores permanecem, mas escondidos.
- `DESLIGADA`: `TRILHA_ATIVA=false`.
- Sem `Authorization` válido: 401/403 e nada é gravado.

## Interface interna (backend)

`TrilhaService.registrarPasso(passo): void`. Nunca lança erro, nunca espera o banco (fila em ordem por atendimento), falha vira log técnico sem conteúdo. Passo com `origem=BACKEND`. `TrilhaService.marcarSigilo(atendimentoRef, canal): void` com a mesma garantia.

## Privacidade

A tabela e a API não têm campo de texto livre, nome ou telefone. `atendimentoRef` é um UUID gerado por atendimento (não deriva do telefone nem da sessão). A resposta da API nunca traz prompt, resposta da OpenAI, `Idempotency-Key`, URL interna ou cabeçalho.

## Retenção

Passos com mais de 12 meses são apagados em lotes (rotina diária, idempotente, registra só contagens). A trilha é apagada junto com o atendimento (resumo e passos sem resumo).

## Instrumentação (como os passos nascem)

- Backend (`ConversaService`): um atendimento = um `atendimentoRef` UUID guardado no estado da conversa (Redis) enquanto há coleta ou resposta pendente; some quando o atendimento acaba ou vence. Por turno: `CS.MENSAGEM`, o caminho (`CS.ORQUESTRAR`, `CS.CONTINGENCIA`, `CS.DUVIDA`, `CS.CONSULTA_PROTOCOLO`, `CS.REGISTRO`...), `CS.PASSO.<PASSO>` e `CS.RESPOSTA`. Os passos do turno ficam guardados até o fim; se o atendimento for denúncia, nada é enviado e só a marca SIGILO é gravada.
- n8n: o backend manda `atendimento_ref` (WF-01) e `trilha.ref` (WF-06) só em atendimento comum e com `TRILHA_ATIVA=true`. Cada nó marcado como instrumentado no catálogo tem um nó `Trilha <código>` (HTTP, timeout de 1,5 s, `onError: continueRegularOutput`, sem saída). Sem ref, o backend recusa com 400 e nada é gravado.
- Tokens: a ferramenta `classificar` devolve `uso` (modelo, tokens, custo) e o WF-06 o repassa no passo `WF06.FERRAMENTA` (`motor=OPENAI`). `UsoOpenAi` não mudou.
- Medição: com 1 milhão de passos (100 mil atendimentos) a lista leva ~40 ms; por isso a migration `20261227020000_trilha_agregado` não foi criada (só o mapa acumulado, F-97, pode precisar).
