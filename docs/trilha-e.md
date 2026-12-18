# Trilha E: aviso de resposta publicada pelo WhatsApp (etapa 6)

Branch `feat/entrega-whatsapp-resposta`, a partir de `feat/chat-streamlit` (3251d22).

## Comportamento

Quando uma versão de resposta é publicada (aprovação que leva a `RESPONDIDO`), o cidadão recebe um aviso pelo WhatsApp se a conversa de origem foi pelo WhatsApp e a janela de 24 h da Meta ainda estiver aberta.

- Mensagem (só aviso, protocolo e como consultar): `Há uma atualização na sua solicitação, protocolo MT-.... Para ver, envie uma mensagem aqui, escolha "Consultar um protocolo" e informe o número do protocolo.` Sem situação, texto da resposta, justificativa ou dado pessoal.
- Fora da janela: não envia, grava `FORA_DA_JANELA`. O caminho é a consulta por protocolo (decisão de 17/12/2026, sem modelo de mensagem).
- Conversa que não veio do WhatsApp (chat web, portal): `SEM_CANAL`. Manifestação anônima e processo sem protocolo nem entram.
- Idempotência: tabela `EntregaWhatsapp`, única por (processo, versão). Reentrega do evento ou reinício não reenvia.
- Falha: registra `codigoErro` (`HTTP_<status>`, `REDE`, `CANAL_NAO_CONFIGURADO`, sem texto livre), repete com espera crescente (2 min x tentativas) e para em 3 tentativas (`FALHOU`). A publicação não depende do envio.
- Só versões publicadas nos últimos 7 dias entram, para não avisar histórico ao ligar o recurso.

## Como funciona (sem fila nova, sem serviço novo)

1. `whatsapp.controller.ts`: a cada mensagem recebida grava no Redis `chatbot:wa:janela:<sessaoRef>` = `{de, em}` (TTL 30 dias). A presença da chave identifica o canal WhatsApp; `em` + 24 h define a janela. O número só vive no Redis, nunca no banco da entrega.
2. `InatividadeService.verificar` (relógio de 30 s que já existia) chama `entregarRespostas`: lista versões publicadas sem aviso concluído, reserva a linha, decide (sem canal, fora da janela, enviar), reivindica a tentativa de forma otimista (`updateMany` por contagem de tentativas, seguro com mais de uma instância) e envia com `enviarTexto` e as credenciais de `WhatsappCanalService`.
3. Regras puras em `entrega-whatsapp.ts`.

## Arquivos

- `backend/prisma/schema.prisma` (modelo `EntregaWhatsapp`, relação com `VersaoRespostaProcesso`)
- `backend/prisma/migrations/20261224000000_entrega_whatsapp/migration.sql`
- `docker/deploy-vps.sh` (uma linha `aplicar_migracao`)
- `backend/src/modules/chatbot/entrega-whatsapp.ts` e `.spec.ts`
- `backend/src/modules/chatbot/inatividade.service.ts`
- `backend/src/modules/chatbot/whatsapp.controller.ts`
- `backend/src/modules/chatbot/repositories/chatbot.repository.ts` e `prisma-chatbot.repository.ts`
- `backend/test/entrega-whatsapp.integration.ts`; `backend/test/operacao.integration.ts` (lista de tabelas)
- `backend/src/generated/prisma/*` (cliente regenerado, versionado no repositório)

## Verificação

- `npx tsc --noEmit`: ok. `npm run lint`: ok. `npm test`: 34 arquivos, 342 testes ok (2 expected fail pré-existentes). `npm run test:e2e`: 3 arquivos, 58 testes ok.
- Integração com PostgreSQL 17 e Redis descartáveis (portas 58110 e 58111, projeto `entrega-wa-tmp`, removidos com `down -v`): `entrega-whatsapp`, `operacao`, `rag`, `seed` passam. A suíte de recuperação de senha exige Mailpit e não foi rodada.
- Casos cobertos: envio único e sem repetição; sem conteúdo da resposta; fora da janela; sem canal; falha com espera, limite de 3 e publicação intacta; unicidade por versão no banco.

## Depende da homologação real com Meta

- Entrega de fato ao número de teste (token, `WA_GRAPH_VERSION` e número ativos na VPS).
- Confirmar que a janela medida pela última mensagem recebida coincide com a da Meta (borda de 24 h).
- Confirmar o texto e que escolher "Consultar um protocolo" abre o fluxo esperado no n8n (o fluxo de consulta pertence à trilha C).

## Pendências e limites

- Aprovação de uma nova versão (reabertura) gera novo aviso, por versão.
- O cidadão que escreveu pelo WhatsApp mas informou outro telefone de contato recebe no número de origem (decisão do plano: número de origem).
- Sem registro em `EventoAuditoria`: a própria tabela `EntregaWhatsapp` é o registro de tentativa, estado e erro. Se a auditoria central for exigida, é um acréscimo pequeno.
- Atraso de até 30 s entre publicar e avisar (relógio existente).

## Extensão: aviso de manifestação (branch `feat/aviso-manifestacao`, base integracao/v2 7bc04db)

Decisão do usuário: o envio automático ao aprovar, reprovar ou atualizar é nosso, não do Kevin.

### Eventos que geram aviso

A tabela `EntregaWhatsapp` ganhou a coluna `evento` e a unicidade passou a ser (processo, versão, evento). Migration `20261228000000_entrega_manifestacao`, com a linha em `docker/deploy-vps.sh`.

- `PUBLICADA`: a versão vigente foi aprovada e publicada (processo `RESPONDIDO`). Vale para solicitação e manifestação. Já cobria a manifestação aprovada; agora também usa texto próprio.
- `REPROVADA`: a decisão do gestor sobre a versão vigente foi `REPROVADA` ou `CORRECAO_SOLICITADA`, sem publicação.
- "Atualizada" significa nova versão vigente com decisão do gestor: uma nova versão publicada depois de uma reprovação ou de uma reabertura gera novo aviso `PUBLICADA` (outro número de versão), e uma nova reprovação gera novo aviso `REPROVADA`. Só a versão vigente do processo é avisada, no máximo um aviso por processo a cada varredura.
- Não geram aviso: classificação, encaminhamento simulado e demais mudanças internas do gestor em `alterarManifestacao`, pois o cidadão não vê esses dados na consulta por protocolo. Encerramento e reabertura sem nova decisão também não. Se o PO quiser avisar essas mudanças, é um novo evento na mesma tabela.

### Regras (as mesmas da solicitação)

- Só se a conversa veio pelo WhatsApp e a janela de 24 h estiver aberta. Fora da janela: `FORA_DA_JANELA`. Sem canal: `SEM_CANAL`.
- Idempotente por (processo, versão, evento). Até 3 tentativas com espera crescente. A publicação e a decisão não dependem do envio.
- Texto: `Há uma atualização na sua manifestação, protocolo X. Para ver, envie uma mensagem aqui, escolha "Consultar um protocolo" e informe o número do protocolo.` Sem situação nem texto da resposta.
- Denúncia (tipo `Denúncia`) e manifestação de modalidade `SIGILOSA`: nunca recebem aviso, mesmo com janela aberta. Registra `SEM_CANAL` com `codigoErro = SIGILO`. Anônima continua fora da varredura.
- Correção: antes, uma denúncia aprovada pelo WhatsApp recebia aviso. Agora não.

### Verificação

`tsc` e lint ok. Unit: 54 arquivos, 663 testes ok (2 expected fail). E2E: 4 arquivos, 70 testes ok. Integração (Postgres 17 e Redis descartáveis em 58210 e 58211, removidos): `entrega-whatsapp`, `operacao`, `rag`, `seed` ok, 60 testes. A suíte de recuperação de senha (Mailpit) não foi rodada: não é afetada por esta mudança.

### Pendências

- O PO confirma a definição de "atualizada" acima.
- Entrega real e texto em homologação com a Meta, como na primeira etapa.
