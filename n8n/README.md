# Workflows de homologação do Chatbot Saúde Integrada MT

Os arquivos em [workflows/](workflows/) usam o n8n 3.5.6 previsto no Compose. Eles entram desativados. A única entrada HTTP é um webhook local com autenticação de cabeçalho, para eventos sintéticos. As filas PostgreSQL são internas de homologação e guardam referências opacas, sem receber laudos, mídia, CPF, CNS ou dados brutos de WhatsApp.

| Workflow | Comportamento disponível |
| --- | --- |
| [WF-01](workflows/WF-01.json) | Valida o evento, mascara padrões numéricos e e-mails do texto, recupera a sessão, trata reentregas e encaminha um item ao especialista. Decide por evento explícito ou regras de assunto. Reconhece sinais limitados de urgência e fornece resposta de contingência para falhas do banco ou do sub-workflow. |
| [WF-02](workflows/WF-02.json) | Consulta o acervo pela rota `/chatbot/ferramentas/buscar-trechos` (até 5 trechos) e gera uma resposta curta só a partir deles pela rota `/chatbot/ferramentas/responder-duvida` (OpenAI, com a fonte ao final). Sem chave, com erro ou sem trecho, responde com o trecho cru e o título da fonte. Sem trecho ou sem a rota, responde com trechos textuais aprovados, filtrados por serviço, vigência e município. Encaminha urgência, questões clínicas, dúvidas sem fonte e consulta SES10 ao canal apropriado. |
| [WF-03](workflows/WF-03.json) | Coleta referências e metadados sintéticos de CEAF por turnos, avalia pendências formais e pede aceite. Depois do aceite, grava minuta pendente de revisão humana. |
| [WF-04](workflows/WF-04.json) | Valida tipologia, modalidade, elementos mínimos e metadados de evidências. Pede aceite e grava pré-registro pendente de triagem da Ouvidoria. Ao concluir ou cancelar uma coleta anônima, descarta o estado local da sessão. |
| [WF-06](workflows/WF-06.json) | Conversa do WhatsApp e do chat web sem menu, por regras fixas. Só quando as regras não entendem a mensagem (e depois do aviso inicial, fora da coleta e sem cara de denúncia) chama a OpenAI, pela ferramenta `/chatbot/ferramentas/classificar`, só para classificar; falha cai no menu numerado. Não guarda estado nem histórico: recebe o estado do NestJS e chama as ferramentas `/chatbot/ferramentas/registrar` e `/consultar` com a credencial `Authorization`. |
| [WF-05](workflows/WF-05.json) | Grava o turno e os envios pendentes em uma transação. Entrega os contratos à fachada NestJS, com reenvio e idempotência. |

## Preparar a instância

No Compose (local e VPS) a montagem abaixo é automática: `n8n-db-init` aplica o `schema.sql`, e `setup.cjs` cria as credenciais, importa e publica os seis workflows. Preencha `CHATBOT_DB_PASSWORD`, `CHATBOT_API_TOKEN` e `WA_N8N_HEADER_KEY` no `.env`. Para conferir: `docker compose exec -T n8n node /setup/setup.cjs verificar`. Os passos manuais valem apenas para uma instância fora do Compose.

1. Suba o Compose da raiz e conclua o primeiro acesso no editor do n8n.
2. Aplique as [migrations do backend e o catálogo de demonstração](../backend/docs/arquitetura/operacao.md). Depois, aplique o schema na base `ficdev_app` com a conta administrativa e escolha uma senha própria para a credencial do papel `ficdev_chatbot`.

   ```sh
   docker compose exec -T -u postgres postgres psql -U postgres -d ficdev_app < n8n/schema.sql
   docker compose exec -u postgres postgres psql -U postgres -d ficdev_app
   ```

   No prompt do PostgreSQL, execute `\password ficdev_chatbot` e saia com `\q`.

3. Da raiz do projeto, importe os cinco arquivos juntos pelo CLI para preservar seus IDs e manter as referências internas. Em uma instalação compartilhada, indique o projeto de homologação com `--projectId`. Reimportar os mesmos IDs atualiza os workflows correspondentes.

   ```sh
   docker compose cp n8n/workflows n8n:/tmp/saude-mt-workflows
   docker compose exec -T n8n n8n import:workflow --separate --input=/tmp/saude-mt-workflows
   ```

   Pela interface, importe os cinco JSONs no mesmo projeto. Se a interface atribuir novos IDs, ajuste os três IDs da variável `workflowId` no nó **Escolher especialista** do WF-01, além da referência ao WF-05 no nó **Enviar ao integrador** de cada especialista. O ID fica na URL de edição de cada workflow.

4. Crie uma credencial **Postgres** para host `postgres`, porta `5432`, banco `ficdev_app`, usuário `ficdev_chatbot` e senha escolhida no passo anterior. Associe-a aos nós **Ler estado e mensagem** (WF-01), **Buscar trechos homologados** (WF-02) e **Registrar turno em transação**, **Reservar entrega à API** e **Confirmar entrega à API** (WF-05). Associe ao nó **Buscar no acervo** (WF-02) a credencial `Authorization` das ferramentas. No webhook do WF-01 vincule uma credencial **Header Auth**, por exemplo, com nome `X-Saude-Hml-Key` e valor aleatório.
5. Crie outra credencial **Header Auth** com nome `Authorization` e valor `Bearer <CHATBOT_API_TOKEN>`. Associe ao nó **Entregar à fachada v1** do WF-05.
6. Salve e publique primeiro o WF-05, depois os especialistas WF-02 a WF-04 e, por último, o WF-01. Teste pela rota `/webhook/saude-mt-homologacao`. Os especialistas e o integrador são chamados internamente por ID.

## Exercitar os cinco fluxos

Exporte a chave local em `SAUDE_HML_KEY` no seu terminal. Gere um UUID v4 aleatório e distinto para cada sessão e cada mensagem. Reutilize o `session_id` entre os turnos da mesma conversa e o `message_id` apenas quando reenviar exatamente o mesmo evento identificado. Os UUIDs precisam ser independentes de telefone e identificação.

```sh
curl -fsS http://localhost:5678/webhook/saude-mt-homologacao \
  -H 'Content-Type: application/json' \
  -H "X-Saude-Hml-Key: $SAUDE_HML_KEY" \
  -d '{
    "session_id":"c5ba2306-04f0-4d89-8c0c-a894d385e101",
    "message_id":"c5ba2306-04f0-4d89-8c0c-a894d385e102",
    "servico_codigo":"SES04",
    "evento":{"tipo":"ORIENTAR"}
  }'
```

O evento aceita `servico_codigo` de SES01 a SES10, `texto` sintético opcional e `municipio` opcional para selecionar orientações locais. CPF, CNS, telefone, mídia e payload bruto da Meta ficam fora do contrato. Campos desconhecidos são recusados. Em uma sessão anônima, envie `anonymous: true` em todos os turnos e use eventos estruturados sem `texto` ou `municipio`.

| Teste | Sequência de `evento.tipo` | Resultado esperado |
| --- | --- | --- |
| Orientação | `ORIENTAR` com SES04 | Busca trecho homologado vigente. Com a base vazia, retorna `ORIENTACAO_SEM_TRECHO_HOMOLOGADO`. |
| Escolha do assunto | `ORIENTAR` com texto "Olá", seguido de outro `ORIENTAR` com texto "2" na mesma sessão | Lista os serviços e depois seleciona Regulação de consultas. |
| Regulação, transplantes e TFD | `INICIAR_SOLICITACAO` com SES04, SES05, SES06, SES07 ou SES08 | Encaminha para Orientações. |
| CEAF | `INICIAR_SOLICITACAO` com SES01 ou SES03, `DADOS_CEAF`, `CONFIRMAR` com `aceite: true` e `ciencia_lgpd: true` | Solicita campos faltantes, mostra resumo e grava uma `minuta_id` interna de teste. |
| Ouvidoria | `INICIAR_MANIFESTACAO`, `MODALIDADE`, `DADOS_MANIFESTACAO`, `CONFIRMAR` com `aceite: true` | Grava pré-registro local. Para a modalidade anônima, usa sessão nova e independente, não devolve ID de acompanhamento e expurga o estado conversacional local. |
| Acompanhamento | `CONSULTAR_STATUS` | Orienta a consulta no Fale Cidadão. |
| Urgência | `URGENCIA_MEDICA` ou `URGENCIA_POLICIAL` | Orienta ligar para 192 ou 190, respectivamente. |
| Concorrência e repetição | Reenvie o mesmo evento identificado, ou envie dois turnos simultâneos da mesma sessão | Devolve o resultado já gravado com `reentrega: true`. Quando outro turno atualiza a sessão durante o processamento, pode retornar HTTP 409 para reenvio. |

Para `DADOS_CEAF`, envie `tipo_solicitacao` (`CEAF_INICIAL` ou `CEAF_RENOVACAO`), `cadastro_ref`, `lme_ref`, `receita_ref`, `exames_ref` (UUIDs sintéticos), `lme_data_emissao` (YYYY-MM-DD), `medicamentos_qtd`, `mesmo_cid`, `assinatura_carimbo` e `legibilidade` (`ALTA`, `MEDIA` ou `BAIXA`). As regras de 90 dias, até seis medicamentos, CID, assinatura e legibilidade produzem alertas para o revisor. A segunda captura de baixa legibilidade permite seguir à revisão com alerta. Use somente metadados simulados até homologar o extrator e as regras.

Em `MODALIDADE`, informe `tipologia` e `modalidade` (`IDENTIFICADA`, `SIGILOSA` ou `ANONIMA`). Para `DADOS_MANIFESTACAO` use `relato_ref`, a referência `identidade_cofre_ref` quando aplicável e, em denúncia, os indicadores `materialidade`, `autoria`, `temporalidade` e `localizacao`. O campo opcional `evidencias` aceita até dez objetos com `ref` (UUID), `mime_type`, `tamanho_bytes` e `sha256` (64 dígitos hexadecimais). O teto por objeto é de 30 MB neste ambiente de teste. O workflow valida o formato do hash recebido. A conferência criptográfica contra o arquivo cabe ao futuro adaptador de custódia.

Insira trechos em `chatbot_hml.orientacoes` com termos de busca, texto aprovado, título, URL oficial, vigência e município opcional. Marque `homologado` após revisão. A pesquisa textual usa o dicionário português do PostgreSQL e recupera no máximo dois trechos. A base vem vazia para que a equipe homologue o material por serviço e município. A equipe administradora pode inspecionar os registros em `chatbot_hml.atendimentos`, `chatbot_hml.minutas` e `chatbot_hml.manifestacoes`.

## Fachada de API e WhatsApp

Siga o [roteiro de homologação e conexão com o Biano](whatsapp-biano.md). O WF-05 usa a URL HTTP interna `backend-node:3000` e uma fila PostgreSQL com reenvio. O transporte de homologação aceita referências opacas em vez de mídia ou identificação bruta.

## Busca no acervo (RAG)

O n8n não consulta o pgvector. A recuperação semântica fica no NestJS, na rota `POST /chatbot/ferramentas/buscar-trechos`, com a mesma credencial `Authorization: Bearer <CHATBOT_API_TOKEN>` das outras ferramentas. No Compose, a fachada responde em `http://backend-node:3000`. Pelo host, com o frontend no ar, use `http://localhost:3000/api/node`.

```http
POST /chatbot/ferramentas/buscar-trechos
Authorization: Bearer <CHATBOT_API_TOKEN>
Content-Type: application/json

{ "pergunta": "Quais documentos preciso para pedir insulina?", "servicoCodigo": "SES04", "limite": 4 }
```

`limite` é opcional, de 1 a 8, e o padrão é 4. A pergunta aceita até 1000 caracteres.

```json
{
  "trechos": [
    {
      "texto": "Para solicitar o medicamento, apresente a receita.",
      "titulo": "Nota técnica de insulinas",
      "documentoId": "6f1c2b3a-1111-4222-8333-444455556666",
      "nomeArquivo": "nota-tecnica.md",
      "indice": 0,
      "distancia": 0.21
    }
  ]
}
```

- 200 com `trechos: []` quando nenhum trecho passa do corte de distância (`RAG_DISTANCIA_MAXIMA`, padrão 0,6). Isso não é erro: responda que não há fonte oficial.
- 400 para pergunta vazia, pergunta acima de 1000 caracteres ou limite fora de 1 a 8.
- 403 sem o token ou com token errado.
- 404 para código de serviço inexistente ou inativo.
- 503 se a chave da OpenAI não estiver configurada ou se a consulta ao acervo falhar.

A busca só considera trechos indexados com `text-embedding-3-small`, de documento ativo, do serviço informado e dentro da vigência (fuso `America/Cuiaba`), tanto no trecho quanto no documento. Documentos indexados com `text-embedding-3-large` ficam de fora. Não há URL pública da fonte: mostre o `titulo`.

No WF-02, troque o nó **Buscar trechos homologados** por um HTTP Request para essa rota. Envie o `servico_codigo` já classificado e o texto da pergunta. Se `trechos` vier vazio, mantenha o desfecho de orientação sem fonte. O JSON atual do workflow continua na busca textual de `chatbot_hml.orientacoes` até essa troca.

### Conferir localmente, com a OpenAI

1. Preencha `OPENAI_API_KEY` e `CHATBOT_API_TOKEN` no `.env` e suba a stack: `docker compose -f compose.yaml -f compose.dev.yaml up -d --build`.
2. Entre como gestor e envie um Markdown curto do serviço SES04 com modelo `text-embedding-3-small` em `POST /acervo/documentos` (pelo host, `http://localhost:3000/api/node/acervo/documentos`). O campo `servico` é o UUID; a lista está em `GET /acervo/servicos`.
3. Espere `GET /acervo/documentos/:id/trechos` listar trechos. O worker Python consome a fila `ingestao:documentos`.
4. Chame a busca com uma pergunta parafraseada e confira o trecho. Repita com um assunto ausente do arquivo e confira `trechos: []`.

```sh
curl -fsS http://localhost:3000/api/node/chatbot/ferramentas/buscar-trechos \
  -H "Authorization: Bearer $CHATBOT_API_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"pergunta":"Quais documentos preciso para pedir insulina?","servicoCodigo":"SES04"}'
```

Para calibrar o corte e o fatiamento, monte um JSON com a pergunta, o código do serviço e o `documentoId` esperado. O script imprime o recall@k e as distâncias:

```sh
CHATBOT_API_TOKEN=... RAG_URL=http://localhost:3000/api/node/chatbot/ferramentas/buscar-trechos \
  node backend/scripts/avaliar-rag.mjs casos.json
```

Os testes sem a OpenAI real estão em `backend/src/infra/openai/embedding.service.spec.ts`, `backend/src/modules/rag/rag.service.spec.ts`, `backend/test/ferramentas.e2e-spec.ts` e `backend/test/rag.integration.ts`. A integração sobe uma OpenAI falsa e um Postgres descartável com os mesmos `TEST_POSTGRES_*_URL` da suíte de operação.

## Integrações para a próxima etapa de homologação

- **Entrada e memória.** Estender o adaptador de homologação para mídia, agrupamento de turnos e transferência humana. O adaptador atual valida a assinatura do Biano e deduplica textos de telefones de teste no Redis 1. O WF-01 atual trabalha com um evento por requisição. O Redis 2 da stack segue disponível ao agente. A partir do momento em que o cidadão escolher anonimato, o adaptador deve gerar identificadores independentes e tratar o expurgo de referências e metadados do canal.
- **IA e base de conhecimento.** A recuperação semântica está em `POST /chatbot/ferramentas/buscar-trechos`, com pgvector, `text-embedding-3-small` e filtros de serviço, vigência e documento ativo. O WF-02 ainda usa a busca textual até o nó **Buscar trechos homologados** apontar para essa rota. Falta homologar provedor, retenção e publicação do acervo. Os testes de urgência são limitados aos eventos e sinais implementados.
- **Documentos e evidências.** Implementar download autenticado de mídia, armazenamento restrito, integridade SHA-256, OCR ou visão, transcrição e política de retenção. A Ouvidoria deverá revisar pseudonimização de texto e mídias antes do trâmite. A SES-MT deverá homologar formulários e processo do TFD antes de ativar coleta.
- **Integração institucional.** Confirmar os endpoints, autenticação e idempotência da fachada para `POST /v1/atendimentos`, `POST /v1/solicitacoes/minutas`, `POST /v1/ouvidoria/manifestacoes` e consulta autenticada de protocolo. O WF-05 entrega a uma fachada interna com recibos de homologação e encaminhamento para revisão. Formalização, deferimento, regulação e protocolo oficial seguem com as equipes competentes.
- **Operação.** Definir retenção e expurgo programado das sessões e reentregas, canal de transbordo humano, observabilidade sem payload sensível e workflow operacional de erros. O Compose atual roda em modo regular. Alterar para filas e workers requer dimensionamento e armazenamento compatível com a edição do n8n. Usar dados sintéticos até a aprovação institucional de segurança e privacidade.

Fonte dos canais públicos usados nos fluxos. [Fale Cidadão de Mato Grosso](https://ouvidoria.cge.mt.gov.br/), [SAMU 192](https://www.gov.br/saude/pt-br/composicao/saes/samu-192/) e [Polícia Militar 190](https://www.pm.mt.gov.br/en/contatos-pmp). Referência de importação e encadeamento. [Importar e exportar workflows do n8n](https://docs.n8n.io/workflows/export-import/), [Execute Sub-workflow](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.executeworkflow/).

## Atendimento pelo portal

A rota `/atendimento` usa os mesmos seis workflows com `canal: WEB`. No Compose, o servidor Next.js recebe a URL interna do WF-01 e usa a mesma credencial `WA_N8N_HEADER_KEY`. Ao rodar o frontend fora do Compose, configure `WEB_ATENDIMENTO_N8N_URL` (por exemplo, `http://127.0.0.1:5678/webhook/saude-mt-homologacao`) e `WEB_ATENDIMENTO_N8N_KEY` no ambiente do servidor Next.js.

Em uma instância já configurada, atualize e publique o WF-01, reaplique `n8n/schema.sql` e atualize a fachada NestJS para registrar o canal WEB. O portal oferece orientação, consulta pelo canal oficial, minuta CEAF e manifestações com referências fictícias. O histórico fica na memória da aba. O envio de laudos e mídias depende da implementação de armazenamento e custódia.
