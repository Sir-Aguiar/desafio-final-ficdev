# Homologação da fachada e do WhatsApp

Use esta sequência na branch `Feat/Modelagem_Banco`, com dados e um número de teste. O modelo operacional Prisma e o estado dos workflows ficam em schemas distintos no mesmo banco `ficdev_app`.

## Preparação local

1. Suba o PostgreSQL via Compose. Execute as migrations Prisma da branch e o seed de demonstração seguindo [Operação no backend](../backend/docs/arquitetura/operacao.md). Em seguida, aplique [schema.sql](schema.sql) como administrador do banco de homologação, inclusive quando já houver uma instalação do WF-05.
2. Configure `CHATBOT_API_TOKEN` com um segredo de pelo menos 32 caracteres e associe ao nó de HTTP do WF-05. Publique os cinco workflows conforme o [guia de importação](README.md).
3. Teste uma orientação SES04, uma minuta SES01 com aceite e ciência de uso dos dados, e uma manifestação SES09. O WF-05 enfileira as entregas no PostgreSQL no mesmo commit do turno, tenta uma entrega por minuto e usa o ID da fila no cabeçalho `Idempotency-Key`. A consulta abaixo mostra as pendências sem exibir os corpos dos registros.

   ```sql
   SELECT path, count(*) AS pendentes, count(*) FILTER (WHERE attempts >= 10) AS esgotados
   FROM chatbot_hml.api_outbox
   WHERE delivered_at IS NULL
   GROUP BY path;

   SELECT tipo, count(*) FROM operacao."RecebimentoChatbot" GROUP BY tipo;
   ```

As rotas `POST /v1/atendimentos`, `POST /v1/solicitacoes/minutas` e `POST /v1/ouvidoria/manifestacoes` exigem o token interno e um UUID em `Idempotency-Key`. A fachada valida o vínculo entre serviço e categoria no catálogo e mantém um recibo com metadados mínimos no modelo operacional. Os DTOs validam o formato completo ou o formato de referências de homologação, conforme a rota. Identificação, relato, laudos e dados clínicos brutos ficam fora do recibo. A identificação de uma manifestação sigilosa deve ficar no cofre da Ouvidoria. Os IDs retornados são recibos internos. Minutas e manifestações ficam pendentes de revisão humana.

## Contrato do Biano

O padrão vem de `delivery-caristeo/supabase/functions/_shared/bianoRoute.mjs` e `whatsappMeta.mjs`. O cadastro chama `POST /integrations/webhook-routes/connect` com `phoneNumberId`, `targetUrl`, `label` e `source`. A assinatura administrativa é HMAC-SHA256 do texto `timestamp.corpoBruto`, nos cabeçalhos `X-Route-Timestamp` e `X-Route-Signature`. O destino do Biano recebe o envelope Meta e valida `X-WA-Proxy-Timestamp` e `X-WA-Proxy-Signature` no corpo bruto, com tolerância de cinco minutos.

- O backend recebe `POST /webhooks/whatsapp`. Eventos de status e mensagens que não sejam texto são ignorados nesta etapa. A passagem ao WF-01 exige que o ID do número e o remetente constem na configuração de homologação.
- O backend responde ao callback com `{"success":true}` depois de processar os textos elegíveis. A API de mensagens da Meta recebe o mesmo corpo de texto do Delivery, com `messaging_product`, `recipient_type`, `to`, `type` e `text` com `preview_url` e `body`. O texto inclui links de fontes homologadas quando disponíveis. O resultado de um envio que perde a resposta por timeout fica indeterminado para evitar repetir a mensagem em uma reentrega automática.
- A rota GET confirma `hub.challenge` quando o token da Meta está configurado. A rota POST implementa a assinatura do proxy Biano. O modo de assinatura direta da Meta depende de implementação adicional.
- O piloto envia texto para Orientações. Use o webhook de homologação com eventos estruturados para exercitar minutas, modalidade anônima e anexos por referência. A coleta sensível e o roteamento transacional por WhatsApp dependem de controles de armazenamento, revisão e anonimato do canal.

## Expor e cadastrar um número de teste

1. Configure uma URL HTTPS estável, aprovada na allowlist do Biano, para encaminhar somente o callback ao backend. Se reaproveitar o proxy Next.js, teste a rota externa `/api/node/webhooks/whatsapp` e confirme a preservação dos bytes e cabeçalhos da requisição. O editor e o webhook de testes do n8n podem continuar no túnel SSH.
2. Configure na VPS as variáveis `WA_*` do [exemplo de ambiente](../.env.example). Use uma chave de sessão própria, o segredo do proxy do Biano, os dados do número de teste e o token de envio da Meta. A credencial Header Auth do WF-01 deve usar a mesma `WA_N8N_HEADER_KEY`. As chaves ficam nas configurações da VPS.
3. No ambiente que administrará a integração, configure `WA_PUBLIC_WEBHOOK_URL`, `WA_PHONE_NUMBER_ID`, `BIANO_ROUTE_ADMIN_URL` e `BIANO_ROUTE_ADMIN_SECRET`. A partir de `backend/`, confira o corpo e aplique o cadastro uma vez autorizado o número.

   ```sh
   node scripts/biano-connect.mjs
   node scripts/biano-connect.mjs --apply
   ```

Valide primeiro a assinatura e o retorno do callback com dados sintéticos. Só depois confirme a entrada e a saída no mesmo número de teste.

## Configuração pelo GitHub Actions

No repositório, quem administra a configuração do ambiente pode usar **Settings → Secrets and variables → Actions**. Preencha as entradas do ambiente de desenvolvimento nas abas correspondentes.

| Variables | Valor |
| --- | --- |
| `DEV_WA_PHONE_NUMBER_ID` | Phone Number ID da Meta |
| `DEV_WA_GRAPH_VERSION` | Versão da Graph API em uso |
| `DEV_WA_PUBLIC_WEBHOOK_URL` | `https://169.58.251.187/webhooks/whatsapp` |
| `DEV_BIANO_ROUTE_ADMIN_URL` | `https://apibiano-production.up.railway.app` |

| Secrets | Valor |
| --- | --- |
| `DEV_WA_META_ACCESS_TOKEN` | Token de envio da Meta |
| `DEV_WA_TEST_NUMBERS` | Remetentes de teste, com DDI e DDD, separados por vírgula |
| `DEV_WA_PROXY_SHARED_SECRET` | Segredo de assinatura dos callbacks do Biano |
| `DEV_BIANO_ROUTE_ADMIN_SECRET` | Segredo da API administrativa do Biano |

O deploy de `develop` transfere essas entradas por SSH a partir do runner e aplica um arquivo `.env.whatsapp` restrito na VPS. O `.env` base continua fornecendo PostgreSQL, Redis e as chaves internas já provisionadas. Se o deploy falhar, a versão anterior sobe com o arquivo anterior. Valores gerenciados pelo Actions têm prioridade sobre o `.env` base. A remoção de uma entrada no GitHub restaura o valor base, quando houver um.

Use `DEV_WA_VERIFY_TOKEN`, `DEV_WA_SESSION_SECRET` e `DEV_WA_N8N_HEADER_KEY` como Secrets opcionais para alterar as chaves já existentes. Ao trocar a chave do n8n, atualize a credencial Header Auth do WF-01 com o mesmo valor. Ao trocar o segredo de sessão, o WhatsApp começa com novas referências de conversa. A Variable opcional `DEV_WA_N8N_WEBHOOK_URL` substitui a URL interna padrão.

Salvar Secrets ou Variables não dispara o deploy por si só. Os dados são sincronizados no próximo push para `develop` ou em **Actions → Validar e implantar develop → Run workflow**, selecionando `develop`. O GitHub exige que o arquivo do workflow também exista no branch padrão para disponibilizar essa execução manual. Neste repositório o branch padrão é `master`. Proteja alterações a `.github/workflows/` e ao script de deploy com as permissões e revisão usadas pela equipe.

## Tela do gestor

Em `/gestor/whatsapp`, a tela mostra o Phone Number ID, o callback, as pendências e a última sincronização confirmada. O botão **Conectar WhatsApp** solicita o cadastro ao Biano usando os valores do servidor. Uma rota já sincronizada pode ser reenviada pelo botão **Sincronizar rota**.

A API exige a sessão autenticada do gestor para consultar o canal ou alterar o roteamento. Enquanto o login real estiver em desenvolvimento, a operação permanece bloqueada.

### Cadastro Integrado da Meta

No app da Meta, configure o Facebook Login for Business para WhatsApp Embedded Signup. Autorize a origem HTTPS do portal, `https://169.58.251.187`, caso a Meta aceite o IP nas configurações do app. Se ela exigir um hostname, cadastre um domínio HTTPS do portal. Consulte a [implementação do Cadastro Integrado](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/implementation/).

Adicione as seguintes entradas em **Settings → Secrets and variables → Actions**, junto às configurações do Biano e dos remetentes de teste descritas acima.

| Aba | Nome | Valor |
| --- | --- | --- |
| Variables | `DEV_WA_META_APP_ID` | ID do app da Meta |
| Variables | `DEV_WA_META_CONFIG_ID` | ID da configuração do Cadastro Integrado |
| Secrets | `DEV_WA_META_APP_SECRET` | Segredo do app da Meta |
| Secrets | `DEV_WA_META_STORAGE_KEY` | Chave de 32 bytes em hexadecimal, gerada uma vez com `openssl rand -hex 32` |
| Secrets | `DEV_WA_META_REGISTRATION_PIN` | PIN de seis dígitos para registrar um número na Cloud API, necessário no cadastro de número novo |

Após o deploy, **Conectar com a Meta** abre o popup no painel do gestor. O backend troca o código pelo token, registra o número quando necessário, inscreve o app na conta do WhatsApp Business e sincroniza o callback com o Biano. O token fica cifrado no Redis. Mantenha a chave de armazenamento para que o backend consiga recuperar o canal nos próximos deploys.

Se a sincronização falhar após a autorização, use **Retomar cadastro** em até 24 horas. O painel administra um número ativo. Para a conexão manual, o ambiente ainda aceita `DEV_WA_PHONE_NUMBER_ID` e `DEV_WA_META_ACCESS_TOKEN`.
