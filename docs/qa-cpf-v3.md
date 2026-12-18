# QA ciclo 2 da Parte 11 (CPF v3 e documento de apoio)

Branch: `integracao/cpf-v3`, commit `c75fdea`. Worktree: `.claude/worktrees/qa-cpf2`. Data: 18/12/2026. Infraestrutura descartável `qacpf2-pg` (pgvector/PG17), `qacpf2-redis`, `qacpf2-mailpit`, removida ao fim. Só dados e CPF fictícios (`529.982.247-25`, `111.444.777-35`).

## Parecer: REPROVADO

Um problema Alto aberto (QA-CPF2-01: WF-06 ainda diz "Este não é um protocolo oficial da SES"). Um Alto de funcionalidade (QA-CPF2-02: o texto promete enviar o documento depois pelo complemento, o que não existe). Os quatro achados Altos/Baixo do ciclo 1 (QA-CPF-01, 02, 03, 08) estão corrigidos.

## Comandos executados

| Comando | Resultado |
| --- | --- |
| backend `npx prisma generate` + `npx tsc --noEmit` | 0 erros |
| backend `npm run lint` | 0 avisos (depois de limpar meu teste) |
| backend `npm test` | 65 arquivos, 972 passaram, 2 falhas esperadas |
| backend `npm run test:e2e` | 4 arquivos, 70 passaram |
| backend `npm run test:integracao -- --no-file-parallelism` | 11 arquivos, 134 passaram (inclui `recuperacao-senha` com Mailpit) |
| `n8n/testes/*.mjs` | wf06.cpf 22/22, wf06.ses04 7/7 |
| chat-streamlit (venv limpo, `unittest discover -s tests -t tests`) | 44 OK (o `discover` na raiz não acha os testes: cada arquivo importa `test_app` pelo nome) |
| `python3 -m unittest docker/test_deploy_master.py` | 20 OK |
| `jq empty` nos 6 workflows e no catálogo | OK |
| Meus testes novos (`backend/test/qa-cpf2.integration.ts`, `backend/src/modules/ia/mascarar.qa-cpf2.spec.ts`) | 39 passam + 10 `it.fails` (lacunas abertas), 11 + 5 no spec |

Não verificado: subida do backend compilado com chamadas HTTP (subi o processo e o banco, mas não executei as chamadas; os cenários foram exercidos pelo `ConversaService`, que os dois controllers usam); n8n real; OpenAI real; WhatsApp real.

## Matriz

| Critério | Verificação | Resultado |
| --- | --- | --- |
| QA-CPF-01: as 10 variações do ciclo 1 mais 13 da tabela e 30 minhas, em backend, Streamlit e WF-06 (mesma lista nos 3 motores) | scripts + spec | Passou. Telefone `(65) 99999-1234`, `+55 65 99999-1234`, `65 99999-1234`, protocolo `MT-...`, data e CPF com dígito errado não são mascarados. Lacunas em QA-CPF2-05 e QA-CPF2-06 |
| QA-CPF-02: protocolo + CPF, resposta genérica idêntica (CPF errado, "não tenho", protocolo inexistente, formato inválido), bloqueio após 5 erros por sessão+protocolo mesmo com CPF certo, antigos só por protocolo | integração, web e WhatsApp | Passou. Divergência web x WhatsApp em processo antigo (QA-CPF2-07). Bloqueio zera com nova sessão (QA-CPF2-04) |
| CPF digitado no lugar do protocolo não vai ao Redis nem ao estado | integração, 4 formas | Passou |
| QA-CPF-03: telefone de 11 dígitos no CHECK; CPF formatado e chave `cpf` bloqueados | `chatbot-schema.integration.ts` | Passou |
| QA-CPF-08: "Prefiro não informar." | `wf06.cpf` e unit | Passou na etapa do CPF. Mesma falha vive na etapa do documento (QA-CPF2-03) |
| Documento de apoio SES01/04/05/06/08, web e WhatsApp: pergunta traz "decisão judicial", "pular" e "não tenho" | integração (10 combinações) | Passou |
| Texto "tenho", "sim", "enviei", "anexei", "1" não vale; só imagem vale | integração | Passou. Vídeo, PDF e imagem de outra sessão não valem |
| "pular", "não tenho", "não", "sem documento", "depois" com maiúsculas e sem acento | integração | Passou |
| SES04 sem anexo: pré-veredito retido (motivo g), 422 ao confirmar aptidão | integração | Passou |
| Demais cenários sem documento: pré-veredito gerado, motivo h, `informacoesIncompletas`, gestor confirma | integração | Passou |
| "Documento de apoio: anexado/pendente" na ficha e na minuta | integração | Passou |
| Complemento depois com o documento | integração (`situacaoParaAnexo` = `sem_coleta`) | FALHOU (QA-CPF2-02) |
| Urgência dentro da etapa do documento (192 e 190) | integração | Passou |
| Textos de produção | varredura de código, 6 workflows e respostas reais | 1 sobra (QA-CPF2-01) |
| Transparência (assistente virtual, OpenAI, denúncia fora da IA, CPF cifrado e mascarado, 15 min, 192/190) | leitura de `chat-streamlit/app.py`, WF-01, `conversa.ts` | Mantida |
| CPF nunca em claro no banco e no Redis | despejo completo no fim da suíte | Passou |
| Regressão geral (menu, urgência, complemento, consulta, limites, denúncia, anônima, minuta, aviso WhatsApp, Replay, chaves do deploy) | suítes automáticas acima | Passou |

## Problemas

### QA-CPF2-01 (Alto): WF-06 mantém "Este não é um protocolo oficial da SES."
Onde: `n8n/workflows/WF-06.json`, nó "Compor resposta" (`jsCode`, linha 14 do código): `'Registrado. Protocolo: ' + saida.protocolo + '\nUm servidor vai analisar. Este não é um protocolo oficial da SES.'`.
Reproduzir: `jq -r '.nodes[]|select(.name=="Compor resposta")|.parameters.jsCode' n8n/workflows/WF-06.json | grep "protocolo oficial"`. Com o n8n ativo, toda solicitação ou manifestação registrada mostra a frase ao cidadão. O backend (`mensagemDeRegistro`) já está certo; só o caminho do n8n sobrou, e nenhum teste de n8n cobre.
Esperado: nenhuma ocorrência (decisão "Textos como produção"). Obtido: 1 ocorrência. Só se vê com n8n real, mas é verificável no JSON.

### QA-CPF2-02 (Alto): "enviar depois pelo complemento, com o protocolo e o CPF" não existe
Onde: `conversa.ts:118` e `:121` (frases `SEM_DOCUMENTO_DE_APOIO` e `SEM_ENCAMINHAMENTO`).
Reproduzir: responder "pular" no documento, registrar, enviar uma imagem. `situacaoParaAnexo` devolve `sem_coleta` e o chat responde "Só recebo arquivos durante uma solicitação ou manifestação". O comando `complementar` é só texto, amarrado à sessão, sem CPF.
Efeito: na SES04 o pré-veredito fica retido sem caminho do cidadão para liberar; nos outros serviços o motivo h não sai. O contrato já listava como pendência, mas o texto ao cidadão afirma o contrário.
Esperado: implementar o anexo no complemento, ou trocar o texto para não prometer.

### QA-CPF2-03 (Baixo): etapa do documento não tolera pontuação final
"pular.", "não tenho.", "Não tenho!" voltam "Ainda não recebi o arquivo" (`conversa.ts:123`, regex sem tirar pontuação). Mesmo problema do QA-CPF-08. Teste `it.fails` em `qa-cpf2.integration.ts`.

### QA-CPF2-04 (Médio): bloqueio de consulta zera trocando de sessão
`chaveDaConsulta(sessaoRef, protocolo)`. No web a sessão é um UUID escolhido pelo cliente. Três sessões novas dão 15 tentativas no mesmo protocolo. Mitigação: limite de 150 mensagens por IP (cada tentativa gasta 4). Esperado: contador também por protocolo (global) ou por IP.

### QA-CPF2-05 (Baixo): separadores e formas não cobertos pelo mascaramento
Vazam em `mascararCpf` (backend, Streamlit e WF-06 iguais): `529;982;247;25`, `529|982|247|25`, `529+982+247+25`, zero-width entre os grupos, dígitos de largura total, intervalo de mais de 4 caracteres entre grupos (`529  .  982 ...`), grupos 2+4+5 ou 2+5+4 (parecem telefone, `52 9982 24725`). O filtro de 7 dígitos de `mascarar()` ainda apanha os que só têm espaço, ponto ou hífen, mas não `;`, `|`, `+`, zero-width nem largura total. Spec `mascarar.qa-cpf2.spec.ts` (`it.fails`).

### QA-CPF2-06 (Baixo): telefone de 11 dígitos soltos vira `[CPF]` (1 em 100)
Limite aceito na decisão do ciclo 1. Também `65 9 9999-1234` (grupos 2+1+4+4). No web o cidadão precisa digitar de novo com formato.

### QA-CPF2-07 (Baixo): consulta de processo antigo difere entre canais
Web abre por protocolo; WhatsApp só da própria conversa (`prisma-item.repository.ts:403`). O pedido era "web e WhatsApp iguais". É herança da M1.

### QA-CPF2-08 (Baixo): PDF recusado sem dizer "PDF"
WhatsApp: documento PDF cai em "Por enquanto só aceito mensagens de texto." mais a pergunta do documento (`SOMENTE_TEXTO`), mensagem confusa. Streamlit: o seletor não oferece PDF; a recusa é "Envie uma imagem, um áudio ou um vídeo." Esperado: dizer que PDF não é aceito e pedir foto.

### Seguem do ciclo 1 (sem mudança)
QA-CPF-05 (titular órfão), QA-CPF-06 (CPF ditado em áudio), QA-CPF-07 (CHECK NOT VALID), QA-CPF-04 (PDF, limitação aceita).

## Só vale na VPS (não verificado)
n8n real (texto de QA-CPF2-01 em produção, execuções salvas, log do contêiner); proxy e `X-Cidadao-IP` (QA-CPF2-04 depende dele); WhatsApp Meta; OpenAI real; `deploy-vps.sh` real (chaves do CPF; só `test_deploy_master.py`).

## Arquivos de teste adicionados
- `backend/test/qa-cpf2.integration.ts`
- `backend/src/modules/ia/mascarar.qa-cpf2.spec.ts`

## Para o dev
1. Remover a frase de QA-CPF2-01 do WF-06 e adicionar teste em `n8n/testes` que varre os 6 workflows.
2. Decidir QA-CPF2-02 (implementar ou mudar texto).
3. Opcional: QA-CPF2-03, 04, 05, 08.
