# QA ciclo 4 da Parte 11 (CPF v5: reconferência final)

Branch `integracao/cpf-v5`, commit `6faabdf`. Worktree `.claude/worktrees/qa-cpf4`. Data: 18/12/2026. Infraestrutura descartável `qacpf4-pg` (PG17 com pgvector e as roles do projeto), `qacpf4-redis`, `qacpf4-mailpit`, `qacpf4-n8n` (n8n 3.5.6 real, mesma imagem do Compose) e rede `qacpf4-net`, todos removidos ao fim. Só dados e CPF fictícios.

## Parecer: APROVADO

Nenhum problema Crítico ou Alto aberto. Os achados do ciclo anterior (QA-CPF3-01, 02, 04, 05, 06, 07) estão corrigidos e verificados em execução. QA-CPF3-03 segue como limitação aceita (Médio, depende do proxy na VPS).

## Comandos executados

| Comando | Resultado |
| --- | --- |
| backend `npx prisma generate` + `npx tsc --noEmit` | 0 erros |
| backend `npm run lint` (oxlint type-aware, src e test) | saída vazia, código 0 |
| backend `npm test` | 67 arquivos, 1048 passaram, 5 `it.fails` esperados (limitações aceitas) |
| backend `npm run test:e2e` | 4 arquivos, 70 passaram |
| backend `npm run test:integracao -- --no-file-parallelism` (Postgres, Redis, Mailpit) | 14 arquivos, 216 passaram + 1 `it.fails` esperado (QA-CPF3-03) |
| `node --test n8n/testes/*.mjs` | 36 de 36 |
| chat-streamlit, venv limpo, `unittest discover -s tests -t tests` | 44 OK |
| `python3 -m unittest docker/test_deploy_master.py` | 20 OK (inclui geração idempotente de `CPF_CHAVE` e `CPF_HMAC_CHAVE`) |
| `jq empty` nos workflows e catálogo; `bash -n docker/deploy-vps.sh` | OK |
| `node /setup/setup.cjs verificar` com n8n 3.5.6 real, Postgres real, `WA_N8N_HEADER_KEY` de teste | "Webhooks de orientação e conversa responderam." (código 0). Os 6 workflows (WF-01 a WF-06) importados e publicados, conta owner criada |
| POST real em `/webhook/atendimento-mt` com "oi" | resposta de transparência com "sem e-mails, números longos nem CPF" (WF-06 real) |

Observação sobre o `setup.cjs`: o `montar` falha na primeira tentativa em banco novo (chave de criptografia ainda inexistente) e o `entrypoint.sh` o repete depois de subir o servidor; é o comportamento previsto e funcionou.

## Matriz dos achados anteriores

| Achado | Verificação | Resultado |
| --- | --- | --- |
| QA-CPF3-01 veredito confirmado recusa no passo do CPF | meu teste: `confirmarVeredito(VIAVEL)` e depois `complementar` + CPF | Passou: "Este pedido já foi analisado e não recebe mais documentos...", sem coleta (`sem_coleta`) |
| QA-CPF3-01 ENCERRADO, RESPONDIDO, APROVADO recusam | meu teste | Passou |
| QA-CPF3-01 TOCTOU entre CPF e imagem (confirmação e encerramento) | 3 testes: confirmação sequencial; encerramento commitado enquanto a imagem espera o `FOR UPDATE` do processo (transação aberta por mim); confirmação em paralelo com a imagem, 12 rodadas | Passou: 0 anexos ligados, 0 anexo solto, 0 auditoria `DOCUMENTO_DE_APOIO_ANEXADO`, pré-veredito intacto, mensagem clara, etapa encerrada. Nas rodadas concorrentes nunca houve anexo depois da confirmação (a ordem da trava decide e o evento sempre precede a confirmação quando o anexo entra) |
| QA-CPF3-02 AGUARDANDO_COMPLEMENTO e ERRO_PROCESSAMENTO aceitam | meu teste | Passou: pedem a imagem ("só imagem") |
| QA-CPF3-04 só a imagem do complemento é ligada | meu teste (foto solta da coleta SES04 anterior, depois complemento de outro processo) | Passou: 1 anexo ligado, a solta fica de fora (`recebidoEm >= complementoDesde`) |
| QA-CPF3-05 CPF com pontuação final | meu teste (`529.982.247-25.`) e `cpf.spec.ts`; `529.982.247-2.` continua inválido | Passou |
| QA-CPF3-06 exemplo de protocolo | `EXEMPLO_PROTOCOLO = MT-7K2M9QX4R8TA`, teste confere o regex real (`MT-` + 12 do alfabeto) | Passou |
| QA-CPF3-07 aviso "sem e-mails, números longos nem CPF" | `chat-streamlit/app.py:11` e WF-06 (arquivo e resposta do n8n real) | Passou |

## Regressão ampla

| Área | Verificação | Resultado |
| --- | --- | --- |
| Documento de apoio nos 5 serviços e 2 canais, SES04 retida e 422, pré-veredito refeito | `complemento-documento.integration` (10 combinações), `ses04`, `minuta-preveredito` | Passou |
| Mascaramento sem tocar telefone, MT- e data | `mascarar.*.spec`, `cpf-casos.json`, `wf06.cpf.test.mjs` (22), Streamlit | Passou |
| Consulta por protocolo + CPF, resposta genérica e bloqueio de 5 erros | `qa-cpf*.integration` e meu teste (CPF de outra pessoa, variações) | Passou |
| Denúncia sem CPF e sem IA; anônima nunca abre complemento | testes existentes e meu teste | Passou |
| Textos de produção | `respostas.producao.test.mjs` (7), grep em backend, Streamlit, frontend e workflows: só nomes internos (webhook `saude-mt-homologacao`, canal `HOMOLOGACAO`, `ENCAMINHAMENTO_SIMULADO`, código `ORIENTACAO_SEM_TRECHO_HOMOLOGADO`), nada exibido ao cidadão | Passou |
| Transparência (assistente virtual, OpenAI, denúncia fora da IA, 192/190) | resposta real do WF-06 e `app.py` | Passou |
| CPF nunca em claro (banco, Redis, logs, trilha, OpenAI) | meu teste despeja banco e Redis e varre as respostas e a saída do console no fim; `cpf-openai.spec.ts`; complemento não chama n8n nem IA | Passou |
| Chaves do deploy | `test_deploy_master.py` (idempotência, valores distintos, não sobrescreve) e `bash -n` | Passou |
| Imagem de vídeo, áudio, HTML e vazio declarados como imagem | meu teste | Passou (recusados, 0 anexos) |
| Duas imagens simultâneas | meu teste | Passou (0 soltas, 1 auditoria) |

## Problemas abertos

### QA-CPF3-03 (Médio, limitação aceita): trocar de sessão zera o bloqueio de 5 erros
Reproduzir: 4 sessões novas, 5 CPFs errados cada, mesmo protocolo: nenhuma recebe "Muitas tentativas" (`it.fails` em `qa-cpf4.integration.ts`). Mitigação: 150 mensagens por IP, que só vale com o proxy repassando `X-Cidadao-IP` (VPS). Sugestão futura: contador por protocolo. Não bloqueia.

### QA-CPF4-01 (Baixo): sem teste de unidade para o relógio entre Node e banco
`complementoDesde` vem do relógio do Node e `recebidoEm` do `now()` do banco. No mesmo host (Compose) é irrelevante; com desvio de relógio grande entre contêineres e banco externo, uma imagem recém-enviada poderia ficar de fora (o cidadão receberia "Ainda não recebi a imagem" e reenviaria). Sem falha observada; só registro.

### Observações sem classificação
- Áudio ditado dentro de `complemento_cpf`: não verificado em execução (QA-CPF-06 aceito).
- Aviso de depreciação do `pg` ("client.query() ... already executing") vem do meu uso do cliente administrativo no teste concorrente, não do código de produção.

## Só vale na VPS (não verificado)
`deploy-vps.sh` real (SSH, `compose exec`); proxy e `X-Cidadao-IP` (QA-CPF3-03); WhatsApp Meta real (download de mídia, tipo `document`); OpenAI real; n8n com Redis e execuções salvas do Compose completo (usei Postgres mais n8n, sem Redis e sem backend ligados ao webhook); Streamlit em navegador real.

## Arquivo de teste
`backend/test/qa-cpf4.integration.ts` (substitui `qa-cpf3.integration.ts`: os `it.fails` corrigidos viraram `it`, ajustadas as mensagens, e acrescentados os testes de TOCTOU concorrente). 18 passam, 1 `it.fails` (QA-CPF3-03).
