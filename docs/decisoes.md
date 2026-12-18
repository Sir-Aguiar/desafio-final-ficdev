# Decisões de escopo

## 16/12/2026: KEV-05 e KEV-06, contas e acesso ao painel

Decisão: todos os operadores autenticados podem executar todas as funções do painel e consultar todos os pedidos e manifestações. Usuários têm uma tela somente para consulta, sem criação, edição, exclusão, ativação ou desativação de contas. A ausência de desativação fica documentada; o suporte interno preexistente é preservado. Aprovação humana identificada basta, sem revisão obrigatória por terceiros.

O botão Sair é compartilhado e faz logout somente local, removendo o token salvo e abrindo o login com navegação completa. Tokens não são revogados no servidor. Também entram agora as proteções de sessão das áreas internas ainda abertas, inclusive a configuração do WhatsApp. Detalhes e contrato em [kev-05-06.md](kev-05-06.md).

## 15/12/2026: M-4, urgência e risco à vida

Decisão: entra agora. A lista P-07 é substituída por frases fixas, com resposta própria para risco à vida (CVV 188 e SAMU 192). "urgência" solta deixa de interromper a coleta. Detalhe em `docs/backlog.md`, P-09.

Motivo: há risco à vida sem orientação e descarte de manifestação legítima.

## 15/12/2026: M-3, limite de tentativas de login

Decisão: entra agora. São 5 erros por e-mail em 15 minutos, com bloqueio de 15 minutos. Detalhe em `docs/backlog.md`, H-01 e P-10.

Motivo: o painel expõe dado de saúde, o código pode ir ao ar por push em `develop` e a mudança é pequena.

Risco aceito: alguém pode bloquear de propósito a conta de um servidor por 15 minutos.

## 16/12/2026: decisões do usuário sobre a Parte 2

Onde conflitarem com `docs/requisitos.md`, valem estas.

1. Toda a gestão agêntica e os workflows ficam no n8n, não no NestJS, apesar da recomendação dos requisitos. Ferramentas como a geração de minuta em PDF personalizada por cenário são microsserviços Python.
2. Denúncia é, em geral, sigilosa.
3. O máximo de validações usa IA local, evitando IA externa.
4. O gestor recebe análise e veredito sugerido, confere se está tudo conforme e informa se a solicitação está apta, se a denúncia é verídica etc. A decisão é humana.
5. O usuário envia depois as bases de consulta (RAG) e os documentos. Nenhuma regra é inventada; o backlog só prevê o encaixe.
6. Ao enviar a minuta, o sistema pergunta se a pessoa deseja algo mais. Se não, finaliza. Sem resposta em 10 minutos, em qualquer cenário, finaliza automaticamente.
7. Conversa natural, sem menu. Mídia (imagem, áudio, vídeo) faz parte do alvo.

Sem resposta nova do usuário:

- Robô aberto a qualquer número: o usuário pediu antes que sim. Mantido, com limite por número.
- Transplante sem fonte: só orientação até haver.
- Capacidade da VPS: desconhecida. O usuário vai informar.

As premissas adotadas pelo Product Owner estão em `docs/backlog.md`, P-11 a P-18.

## Fontes do acervo: precedência estadual e nacional (16/12/2026, decisão do usuário)

- A fonte estadual (SES-MT, CIB/MT) tem prioridade.
- Sem fonte estadual sobre o assunto, pode ser usada a fonte nacional (Ministério da Saúde).
- Proposta de aplicação: a minuta e a análise ao gestor indicam se a fonte citada é estadual ou nacional.

## Escopo da solicitação: só triagem de viabilidade (16/12/2026, decisão do usuário)

- Transplante, medicamento e demais solicitações não percorrem o processo completo.
- O sistema coleta apenas as informações iniciais necessárias para analisar a viabilidade.
- O gestor avalia e marca como viável ou não viável.
- Após a validação do gestor, o caso segue para outras áreas da secretaria, fora deste sistema. O nosso fluxo termina aí.

## Contato na triagem (16/12/2026, decisão do usuário)

- Na solicitação, o sistema pede também o nome e um telefone de contato, para a área da secretaria que receber o caso viável.

## OpenAI no WF-06 reverte "IA local" para texto mascarado (17/12/2026, decisão do usuário)

- Antes (Parte 2): "IA local, evitar IA externa". Agora a OpenAI entra no WF-06 (WhatsApp e web) e no WF-02, **só com texto já mascarado** (e-mails e números de 7 dígitos ou mais saem antes do envio).
- Continua local: mídia (OCR, fala, quadros de vídeo). Nenhuma imagem, áudio, vídeo ou texto extraído vai à OpenAI.
- Regras fixas (urgência, confirmação, registro, limites) seguem fora da IA. O menu numerado é a contingência.
- Relato de denúncia nunca vai à OpenAI. Nome e telefone nunca vão.
- Todo uso é registrado em `operacao."UsoOpenAi"` (sem conteúdo, telefone, protocolo ou sessão), sem limite nem teto de gasto, para análise de uso e custo.

## Chat web em Streamlit (17/12/2026, decisões do usuário e do dev-senior)

Decisões do usuário (Parte 7): Streamlit só no chat do front (o resto segue Next.js); o chat web tem anexos com o mesmo fluxo do WhatsApp; a única diferença entre os dois canais é o meio de contato; histórico no navegador por 15 minutos com a aba fechada; inferência de serviço vale para os dois canais.

Escolhas técnicas (dev-senior, sempre pelo menor custo):

- **Caminho no mesmo host, não porta.** O Streamlit atende em `/chat/` (`server.baseUrlPath = "chat"`). O Next.js repassa `/chat/` ao serviço pelo `rewrites()` do `next.config.ts` (variável `CHAT_API_URL`, definida no build e no ambiente). Motivo: o proxy HTTPS da VPS fica fora do repositório e já aponta tudo para o Next; assim ele só precisa deixar o websocket passar no host inteiro, sem regra nova para o chat. Mesma origem também dá cookies e `localStorage` sem terceiros.
- **Websocket pelo Next.** Testado: o `next start` repassa o upgrade de `/chat/_stcore/stream` (conexão ociosa e navegador real). A barra final de `/chat/` precisou de `skipTrailingSlashRedirect: true` (o Next a tirava com 308 e o Streamlit a exige com 301) e de uma regra para `/chat/` e outra para `/chat/:path+`. Consequência: o Next deixou de redirecionar `/rota/` para `/rota` (a rota com barra responde 200).
- **`frame-ancestors` no próprio Streamlit.** O `headers()` do Next não é aplicado às respostas repassadas por rewrite, e o proxy da VPS é desconhecido. `chat-streamlit/servidor.py` acrescenta `Content-Security-Policy: frame-ancestors 'self'` a toda resposta do Tornado antes de subir o Streamlit. A página `/atendimento/conversa` declara `frame-src 'self'` (só nesta rota). Testado: página de outra origem não consegue embutir o chat.
- **Dono do `localStorage`: um componente dentro do iframe, não a página Next.** A alternativa recomendada pelo PO (Next dono do armazenamento e `postMessage`) exigiria que a página e o Python trocassem dados nos dois sentidos. Como o iframe tem a mesma origem, um componente de 80 linhas (`chat-streamlit/componente/index.html`, HTML e JS puros, sem npm) lê e grava a mesma chave que a página poderia ler. Guarda só `{sid, mensagens (30, só texto), ultimaEm, vistoEm}`; batida de 30 s enquanto a aba vive; passado 15 min sem batida, o registro é descartado ao abrir. Custo: o componente customizado do Streamlit exige `pyarrow` (uns 170 MB na imagem).
- **IP real.** O proxy da VPS deve mandar `X-Real-IP` (sobrescrevendo); o Next repassa o cabeçalho; o Streamlit o lê em `st.context.headers`, valida como IP e o envia ao backend como `X-Cidadao-IP`. O backend (`ip-cidadao.ts`) só o aceita se a conexão vier de faixa privada (10/8, 172.16/12, 192.168/16, 127/8, ::1, fc00::/7) e, além disso, o `ChatbotGuard` já exigiu o token.
- **Limite por IP no chat web (150 mensagens em 10 min).** A decisão 5 da Parte 5 dizia "sem limite por IP em mensagem". A F-46 e o CA-ST-17 exigem que duas pessoas em IPs diferentes não se bloqueiem, o que só faz sentido com algum limite por IP. Foi implementado um teto folgado, com hash do IP no Redis, que nunca barra urgência. Sinalizado ao PO para confirmar ou remover.
- **Anexo web.** `POST /chatbot/web/anexo?sessao&mensagem&tipo` recebe o arquivo cru (octet-stream), com teto de 50 MB lido aos poucos (e conferido antes pelo `Content-Length`), e usa o mesmo `situacaoParaAnexo`, `guardar` (tipo real, nome gerado, fila) e `conciliarAnexo` do WhatsApp. Os textos de recusa estão em `anexo-avisos.ts`, compartilhados.
- **Inferência no WF-06 (regras, não OpenAI nova).** A lista de serviços não era a única saída por falta de modelo: frases com mais de duas palavras que não estavam no vocabulário administrativo caíam direto no menu. Foram ampliadas as regras (especialidades, exames, desempate entre até três serviços, município dito na frase). O vocabulário administrativo que protege o envio à OpenAI não foi ampliado. Vale igual para WhatsApp e web (paridade testada).

## Áudio no chatbot (17/12/2026, decisão do usuário)

- Denúncia e contexto incerto: transcrição local (Whisper do backend-python); o áudio fica na infraestrutura e, em denúncia, é evidência. Nada vai à OpenAI.
- Só o passo de dúvida (QA-P8-01; menu, protocolo e coleta ficam locais): transcrição pela OpenAI (`OPENAI_TRANSCRICAO_*`), registrada em `UsoOpenAi` sem conteúdo; o áudio é apagado depois.
- Triagem local primeiro (usuário, 17/12): todo áudio é lido pelo Whisper local; relato de denúncia fica local em qualquer passo; pedido curto de denúncia segue com o texto local; só no passo de dúvida, e fora de denúncia, a OpenAI refaz a transcrição. Fecha o resíduo da denúncia falada na dúvida.
- Duração desconhecida é recusada (falha fechada).
- Limites: 5 minutos, 50 MB (25 MB no caminho da OpenAI); ogg/opus, mp3, m4a, webm, wav. Duração conferida na entrada nos dois canais.
- Aviso de privacidade atualizado (ciência, denúncia, tela do chat). Detalhes em `docs/audio.md`.

## Trilha B (Parte 9): minuta com versões e confirmação do veredito (17/12/2026)

- P-GP-01, decisão provisória: o servidor aceita as frases "confirmo aptidão" (Viável) e "confirmo inaptidão" (Não viável) também para manifestações. Pendente de confirmação do usuário.
- A flag de informações incompletas e os motivos (a a f) ficam no JSONB do dicionário (`pre_veredito`), sem coluna própria. A migration `20261223010000_preveredito_confirmacao` guarda só o controle de tentativas e a confirmação humana.
- Para o veredito, "sem evidência vai para um servidor" deixa de valer (RN-GP-08): sem conclusão, o pré-veredito é `NAO_VIAVEL` com "informações insuficientes" e a flag. A regra continua para a dúvida do cidadão.
- Versão original da IA: a de menor número com `origem = IA` e texto. "Voltar ao original" cria versão nova com origem `GESTOR` (a ação é do gestor) e não altera as anteriores.

## Correções do QA da integração gestor-v1, ciclo 1 (18/12/2026)

- A1: a consulta ao acervo do pré-veredito de solicitação é montada de dados estruturados (cenário e dado que decide), mascarada, sem o vocabulário fixo do chat (`RagService.buscar(..., { estruturado: true })`). Denúncia continua sem busca e sem IA. A pergunta em texto livre do cidadão segue com o filtro.
- B3: o texto da minuta tem as entidades HTML decodificadas (`&#64;`, `&#x40;`, `&#32;`) antes da validação do RF10, na edição e na aprovação.
- B4: só a versão vigente de um processo `RESPONDIDO` recebe aviso do WhatsApp, e no máximo uma por processo.
- B5: confirmar o veredito enquanto o pré-veredito ainda está sendo gerado (com tentativas restantes) dá 422 com mensagem clara. Com a IA esgotada ou item sem dicionário, o gestor decide manualmente.
- B6: a justificativa de `NAO_VIAVEL` dada na confirmação vale na aprovação; o servidor não pede de novo. Nota para a trilha C (frontend): não pedir a justificativa duas vezes; na aprovação pode enviar vazia se já confirmou.
- B8, P-GP-01 (aceita, provisória): aprovar manifestação sem veredito confirmado continua permitido; a confirmação por frase é obrigatória só para solicitação (RF-GP-33).
- M3, por design: editar item já publicado o reabre (volta a "Em análise") e a consulta deixa de mostrar o texto até nova aprovação (`docs/dicionario-resposta.md`, RF10 do Kevin, e F-57). Nada mudou. Sugestão para a tela do gestor: avisar antes de salvar.
- M1 (RESOLVIDO em 18/12/2026: situação e texto aprovado; ver seção "M1" abaixo). Pergunta original: a consulta por protocolo devolve só a situação (RF-ST-13, CA-ST-15, D-4) ou situação e texto aprovado (CA-04, C01-03, F-24). O código hoje mostra o texto aprovado. Não alterado.
- M2: já documentado (`X-Cidadao-IP`); nada a fazer aqui.
## Replay do atendimento no gestor (Parte 10), decisões de 18/12/2026

- Qualquer servidor logado como gestor vê a aba; não há papel novo.
- Conteúdo de denúncia é sempre oculto e denúncia não gera trilha de passos: a aba mostra só "sem trilha por sigilo".
- A trilha guarda só o caminho (nós, etapas, decisões em código). Texto do cidadão e do bot não é guardado nem exibido.
- Retenção da trilha: 12 meses.
- Tokens, modelo e custo por atendimento ficam no evento do passo que chamou a OpenAI (números, sem conteúdo). A tabela `UsoOpenAi` continua sem ligação com a sessão.
- Atendimentos antigos mostram só o aviso "sem trilha".
- "Emulação" é só visual do que já ocorreu: esqueleto completo do fluxo, nós usados acendem por etapa, play/pausa/velocidade/loop, mais mapa acumulado sem dados pessoais.

### Confirmações do usuário sobre a Parte 10 (18/12/2026)
- Atendimento que vira denúncia no meio: os passos já gravados NÃO são apagados; o atendimento é marcado como SIGILO (a aba mostra só "sem trilha por sigilo" e nenhum passo é exibido nem entra no mapa acumulado). A partir do momento da denúncia, nenhum passo novo é gravado. Isto substitui a regra "apagar" do backlog (F-82).
- O mapa acumulado fica como Should na primeira entrega.
- O mínimo de 5 atendimentos para exibir contagem no mapa foi aceito.

### M1: consulta por protocolo (decisão do usuário, 18/12/2026)
A consulta por número de protocolo devolve a situação MAIS o texto da resposta aprovada (versão publicada vigente), e só por número de protocolo. Isso prevalece sobre RF-ST-13 e CA-ST-15 (que diziam só a situação) e confirma CA-04, C01-03 e F-24. O código já se comporta assim. Editar uma resposta já publicada suspende a consulta do texto até nova aprovação (M3, por design). Sem a versão aprovada, a consulta devolve só a situação.

## CPF nos fluxos e aba LGPD (Parte 11), decisões de 18/12/2026
- Todos os fluxos não anônimos (solicitação, manifestação identificada, consulta e complemento, WhatsApp e chat web) pedem o CPF depois do consentimento, com validação dos dígitos. Se o cidadão recusar, o atendimento segue como anônimo, só informativo.
- O CPF é guardado cifrado em repouso, com hash para busca; nunca em log, nunca na OpenAI, nunca na trilha do replay; mascarado na tela.
- A aba LGPD fica no painel do gestor, para qualquer gestor logado. O apagamento exige confirmação digitada e registro em auditoria sem o CPF em claro.
- O que não puder ser apagado fica anonimizado: mantêm-se protocolo, datas, serviço, município, situação e decisão; nome, telefone, CPF, e-mail, texto livre, relato e anexos são apagados ou substituídos.
- O titular pede ao gestor (canal oficial) e o gestor executa na aba; o sistema não verifica a identidade do titular e não há fluxo de autoatendimento no chat.
- Atendimentos antigos sem CPF não podem ser buscados por CPF; a aba avisa isso.
- Tudo fica na branch develop; "perfumarias" (deploy da master etc.) saem depois que o sistema estiver funcional.

### Reversão da decisão "sem CPF" (Parte 11, 18/12/2026)
As decisões antigas "sem CPF" (Parte 2, seção 6 e P-21 do backlog) ficam revertidas apenas para o identificador do titular, que passa a ser o CPF (cifrado, com hash HMAC para busca). Atendimento anônimo continua sem CPF. docs/ficha-contexto.md deve ser atualizada quando a fatia 1 da Parte 11 for implementada.


## Parte 11 retomada (decisões do usuário, 18/12/2026)


- A Parte 11 voltou ao escopo. Vale o que está em "CPF nos fluxos e aba LGPD (Parte 11)" mais as decisões abaixo.
- CPF em todas as solicitações (SES01, SES04, SES05, SES06, SES08) e nas manifestações identificadas, além de consulta e complemento. Denúncia nunca pede CPF, nem a identificada.
- O CPF nunca vai à IA. A coleta e a validação são por regra fixa (n8n e backend). O texto do cidadão é mascarado (`[CPF]`, formatado ou só dígitos) antes de qualquer chamada à OpenAI, por extensão do filtro que já mascara e-mails e números longos. O CPF fica fora de log, da trilha do Replay e de prompts.
- Um teste automatizado prova que nenhuma chamada à OpenAI leva o CPF.
- CPF cifrado em repouso, com hash HMAC para busca.
- SES04 (consulta especializada): nome, CPF, encaminhamento ANEXADO (de generalista ou de outro médico), depois a verificação de viabilidade. O encaminhamento passa a ser exigido antes do pré-veredito; a pergunta sim/não/não sei sai da SES04 e permanece em SES05, SES06 e SES08.
- Decisão do PO sobre conflito: na SES04, sem anexo o pré-veredito fica RETIDO ("aguardando documento de encaminhamento") e o item não é aprovável como Viável. Isto especializa a regra "pré-veredito sempre gerado" (Parte 9, F-59), que continua valendo nos demais cenários.
- Decisão do PO sobre conflito: consulta e complemento de processos novos passam a exigir protocolo + CPF; resposta idêntica para protocolo inexistente e CPF diferente. Isto ALTERA a decisão M1 ("só por protocolo") apenas para processos identificados novos. Processos antigos sem CPF continuam só por protocolo.
- Decisão do PO sobre conflito: recusa do CPF mantém o fluxo anônimo e só informativo (D2); na SES04 isto significa orientação sem solicitação registrada.
- Decisão do PO sobre conflito: o `api_outbox.payload` do WF-05 não guarda CPF em claro.
- Aba LGPD: valem os padrões já registrados (qualquer gestor logado, confirmação digitada, auditoria sem CPF, o titular pede ao gestor, antigos sem CPF não são achados).
- Ordem: fatia 1A (CPF, mascaramento, teste da OpenAI), 1B (SES04 com anexo, consulta com CPF), depois a aba LGPD. Tudo em `develop`; `master` fora.

## SES04 com encaminhamento anexado: onde o anexo entra (Parte 11, fatia 1B, T7, 18/12/2026)
- Anexo na própria conversa, antes do registro. O backend já aceita imagem durante uma coleta ativa e a guarda por `sessaoRef`, sem processo (F-09, `Anexo.processoId` nulo); ao registrar, `AnexoService.vincular` liga os arquivos soltos ao processo. Nada novo de schema. O encaminhamento reaproveita esse caminho; a ordem registrar -> anexar -> liberar pré-veredito (RG-CR-07) não é necessária.
- Ordem da SES04 no backend: ciência, CPF, tipo, município, especialidade, motivo, nome, telefone, ENCAMINHAMENTO, resumo, registro. O CPF vem antes de qualquer pedido de anexo (CA-CR-07) e o anexo é pedido depois de todos os dados, imediatamente antes da verificação de viabilidade. O backend também recusa arquivo enquanto a coleta está em `cpf` (antes só `cenario`, `ciencia` e `tipo`).
- O que vale como "encaminhamento anexado": pelo menos 1 anexo do tipo `IMAGEM`, não apagado, na coleta (antes do registro) ou no processo (depois). O conteúdo e a especialidade do emissor não são validados (RF-CR-10); o OCR só alimenta a análise. "Tenho encaminhamento" digitado nunca vale: a etapa só avança pelo arquivo recebido ou por "não tenho".
- PDF: o canal de anexos só aceita imagem, áudio e vídeo (`tipo-real.ts`). O requisito diz "imagem ou PDF". Aceitar PDF exige mudar o módulo de anexos (tipo real, limites, OCR/leitura) e os canais; ficou como pendência para o PO (não foi ampliado o escopo).
- Sem o documento: o cidadão responde "não tenho"; o bot explica que o encaminhamento é necessário e que pode enviá-lo depois pelo complemento com protocolo e CPF (RF-CR-13), e o registro segue com a ficha "Encaminhamento anexado: pendente". O pré-veredito nasce RETIDO.
- Pré-veredito retido: novo motivo `g` ("Encaminhamento ausente: aguardando documento de encaminhamento anexado"), `sugestao = null`, `informacoes_incompletas = true`, sem busca no acervo nem IA. Retido não é falha: não gasta tentativa nem entra de novo na fila enquanto não houver anexo. Quando o anexo existir (ex.: ligado depois), a fila refaz e gera o pré-veredito normal. Com anexo, a pergunta de indicação deixa de decidir o veredito e a IA recebe só o fato "Encaminhamento médico anexado".
- Item sem anexo nunca é Viável: `confirmarVeredito` com `VIAVEL` na SES04 sem imagem não apagada devolve `422` ("Sem documento de encaminhamento anexado: o item não pode ser confirmado nem aprovado como Viável."), e `decidir` (aprovar como Viável) repete a checagem se o anexo foi apagado depois da confirmação. Não viável com justificativa continua possível. A regra do `422` da frase "confirmo aptidão" não mudou.
- Detalhe do item (aviso "sem encaminhamento", RF-CR-15): `GET` do detalhe passa a trazer `encaminhamentoAnexado` (`true`/`false`; `null` fora da SES04) e `avisoSemEncaminhamento` (texto, ou `null`). O painel (T5) só precisa exibir o campo.
- Minuta e ficha: a SES04 deixa de mostrar "Tem encaminhamento médico". O texto da ficha (`montarMinuta`) e o resumo da conversa mostram "Encaminhamento anexado: sim" ou "pendente", derivado do anexo. O PDF da minuta usa o contrato atual do backend-python: rótulo "Tipo; encaminhamento anexado", valor "Inicial; sim" ou "Inicial; pendente" (sem mudar o Python).
- SES05, SES06 e SES08 ficam como estão (pergunta sim/não/não sei e pré-veredito).

## Correções do QA da integração CPF, ciclo 1 (Parte 11, fatias 1A e 1B, 18/12/2026)
- QA-CPF-01 (Alto, corrigido): `mascararCpf` aceita qualquer combinação razoável de separadores entre os dígitos (algoritmo em `docs/contrato-cpf.md`), com a mesma regra no backend, no Streamlit e no WF-06 e uma tabela comum (`cpf-casos.json`). Telefone com forma DDD + 9 dígitos e protocolo `MT-` não são tocados. Limite aceito: 11 dígitos soltos sem separador que sejam um telefone válido como CPF (1 em 100) continuam sendo mascarados como CPF, como já era.
- QA-CPF-02 (Alto, corrigido): consulta por protocolo exige protocolo + CPF em processo identificado novo (regra da M1 alterada só para eles), com resposta genérica, bloqueio de 5 tentativas por sessão e protocolo (15 min) e processos sem titular só por protocolo. Detalhes em `docs/contrato-cpf.md`. O complemento por CPF segue pendente (só protocolo e sessão).
- QA-CPF-03 (Alto, corrigido): `chatbot_hml.contem_cpf` recusa só a chave `cpf` e a string `ddd.ddd.ddd-dd` com verificadores certos; telefone de 11 dígitos passa. CPF solto em texto livre fica a cargo do mascaramento do backend.
- QA-CPF-08 (Baixo, corrigido): "Prefiro não informar." com pontuação final é recusa (backend e WF-06).
- QA-CPF-04 (Médio, limitação aceita): PDF como encaminhamento fica fora por enquanto; só imagem. Decisão do usuário. Voltar quando o módulo de anexos aceitar PDF.
- QA-CPF-05 (Médio, pendente): o titular é gravado antes da confirmação "termina em NN" (CB-CP-10); digitar o CPF errado e cancelar deixa um `Titular` órfão com CPF cifrado de terceiro. A limpeza e a confirmação ficam para a fatia da aba LGPD. Sem implementação agora.
- QA-CPF-06 (Médio, limitação aceita): CPF ditado em áudio chega à transcrição da OpenAI antes de haver texto para mascarar; só a transcrição é mascarada. Regra de texto não resolve; precisa de aviso ao cidadão ou política de áudio. Fora da etapa do CPF (que recusa mídia), quem dita o número o expõe ao provedor. Sem implementação agora.
- QA-CPF-07 (Médio, pendente de operação): as CHECK `*_sem_cpf` do `chatbot_hml` são `NOT VALID`: linhas antigas não são relidas e podem conter CPF em claro de testes. Rodar varredura antes de `VALIDATE CONSTRAINT` em produção (fatia 3, limpeza). Sem implementação agora.

## Documento de apoio em todas as solicitações e textos como produção (integração CPF v3, 18/12/2026)
Duas decisões do usuário.

### A. Documento de apoio em todos os serviços de solicitação
- SES01 (receita, laudo ou LME), SES04 (encaminhamento médico), SES05 (pedido médico), SES06 (indicação médica) e SES08 (indicação médica ou laudo): depois dos dados (nome e telefone) e antes do resumo, o chat pergunta se o cidadão tem o documento de apoio, que pode ser também uma decisão judicial, se existir. Com o documento, ele envia a imagem; sem ele, responde "pular" ou "não tenho" e segue, sem bloqueio.
- Regra fixa no backend (e espelhada no WF-06): a mensagem do passo nunca vai a n8n, OpenAI nem RAG. O texto digitado nunca vale como prova; só imagem recebida vale (PDF continua fora, QA-CPF-04). O nome do passo segue `encaminhamento` (menor mudança: o nó `CS.PASSO.ENCAMINHAMENTO` do Replay fica e só o rótulo mudou para "Passo: Documento de apoio (regra fixa, sem IA)"). O rótulo e a pergunta vêm do cenário (`documentoApoio` em `item.ts`).
- A porta do backend (`portaDoEncaminhamento`) vale para todos os cenários: se o WF-06 pular direto ao resumo, a conversa volta ao passo do documento.
- Pré-veredito: SES04 sem anexo continua RETIDO (motivo `g`, 422 ao confirmar aptidão e ao aprovar como Viável, como na T7). Nos demais cenários, sem documento o pré-veredito sai normalmente (busca, IA e motor local), com `informacoes_incompletas = true` e o novo motivo `h` ("Documento de apoio não anexado."), sem reter e sem bloquear a confirmação do gestor. Com documento, o `h` não aparece. O `h` não altera o veredito sugerido nem impede o uso da IA. Só na SES04 o anexo substitui a pergunta de indicação; nos outros cenários a resposta continua decidindo.
- Ficha e resumo: "Documento de apoio: anexado|pendente" (SES04 mantém "Encaminhamento anexado: sim|pendente"). PDF da minuta: rótulo "<indicação>; documento de apoio" e valor "<tipo>; anexado|pendente" (SES04 mantém o texto da T7). O detalhe do item ganha `documentoApoioAnexado` (`encaminhamentoAnexado` e `avisoSemEncaminhamento` continuam só na SES04).
- Chat web: o botão de anexo já ficava habilitado em todas as etapas (`accept_file=True`); agora há teste. Sem migration: o motivo `h` é valor do JSON do dicionário (`zod`).
- Limite conhecido: anexar o documento depois (complemento) não refaz o pré-veredito dos cenários que não são SES04; o motivo `h` fica no registro até o gestor decidir.

### B. Textos como produção
- Saem de toda mensagem visível ao cidadão as expressões "protótipo", "dados fictícios", "CPF fictício", "homologação", "dados de teste", "fila local" e semelhantes, e o aviso "Este não é um protocolo oficial da SES". "O ambiente de homologação está indisponível" virou "O serviço está temporariamente indisponível. Tente novamente em instantes ou procure o canal oficial."
- Ficam o aviso de transparência (assistente virtual; serviço externo de IA, OpenAI, que recebe só texto sem e-mails, números longos nem CPF; perguntas sobre serviços usam trechos de documentos públicos; denúncia não vai à IA), o aviso do CPF (cifrado, mascarado, exclusão), o histórico de 15 minutos e a orientação 192/190. Arquivos tocados: `backend/src/modules/chatbot/conversa.ts`, `conversa.service.ts`, `whatsapp.controller.ts`, `chat-streamlit/app.py`, `frontend/app/(acesso_cidadao)/atendimento/{chat,etapas}.tsx` e `n8n/workflows/WF-01` a `WF-04` e `WF-06`. Ficam de propósito: nomes de nós e caminho do webhook do n8n (`homologação`, `saude-mt-homologacao`, `Hml`), o valor interno de canal `HOMOLOGACAO`, os painéis do Superset (visão do gestor), o modo simulado do Replay (`NEXT_PUBLIC_REPLAY_SIMULADO`), os rótulos "simulado" do encaminhamento de manifestação do gestor, comentários, testes e documentos de QA.

## Correções do QA da integração CPF, ciclo 2 (integração CPF v4, 18/12/2026)
- QA-CPF2-01 (Alto, corrigido): WF-06, nó "Compor resposta", não diz mais "Este não é um protocolo oficial da SES". Varredura nos 6 workflows (texto de resposta, nós de erro e vocabulário) sem "protótipo", "fictício", "homologação", "dado de teste" ou "simulado"; ficam nomes internos (nós, caminho do webhook `saude-mt-homologacao`, canal `HOMOLOGACAO`). Teste novo: `n8n/testes/respostas.producao.test.mjs`.
- QA-CPF2-02 (Alto, corrigido): complemento com documento de apoio depois do registro, por protocolo + CPF do titular (mesma conferência e bloqueio da consulta), só imagem, web e WhatsApp iguais; vincula ao processo (`AnexoService`), refaz o pré-veredito (SES04 sai de retido; nos demais some o motivo `h`), audita e responde. Nada vai à IA nem ao n8n. Sem migration. Texto "pode enviar depois" aponta o comando real (`complementar MT-...`). Detalhes em `docs/contrato-cpf.md`. Fica sem efeito o "Limite conhecido" da seção A acima (complemento não refazia o pré-veredito).
- QA-CPF2-03 (Baixo, corrigido): "pular.", "não tenho!", "pular..." valem na etapa do documento (backend; o WF-06 não lê essa etapa, o backend a responde).
- QA-CPF2-04 (Médio, limitação aceita): o bloqueio de 5 erros da consulta e do complemento é por sessão + protocolo; no web a sessão é um identificador escolhido pelo cliente, então trocar de sessão zera a contagem. Mitigação existente: limite de 150 mensagens por IP (cada tentativa gasta 4 mensagens, cerca de 37 tentativas por IP em uma janela). Contador por protocolo (global) ou por IP não foi implementado; avaliar se houver abuso real.
- QA-CPF2-05 (Baixo, corrigido em parte): o mascaramento normaliza para ASCII antes de validar (dígitos e pontuação de largura total viram ASCII; caracteres de largura zero viram espaço, mesmo tamanho) e aceita `;`, `|` e `+` como separadores, no backend (`mascarar.ts`), em `chat-streamlit/logica.py` e no WF-06, com a tabela `cpf-casos.json` estendida (casos novos em `mascaramento` e `preservar`). Telefone, protocolo `MT-` e data seguem preservados. Limitação aceita e documentada: grupos 2+4+5 e 2+5+4 (parecem telefone, por exemplo `52 9982 24725`) e mais de 4 caracteres separadores entre dois grupos de dígitos não são mascarados (teste `it.fails` em `mascarar.qa-cpf2.spec.ts`).
- QA-CPF2-06 (Baixo, limitação aceita): telefone de 11 dígitos soltos, ou em grupos 2+1+4+4 como `65 9 9999-1234`, vira `[CPF]` quando os dígitos fecham os verificadores (cerca de 1 em 100); no web o cidadão digita de novo com o formato usual. Aceito no ciclo 1.
- QA-CPF2-07 (Baixo, limitação aceita): a consulta de processo antigo (sem titular) difere entre canais: web abre por protocolo; WhatsApp só da própria conversa (herança da M1). Vale também para o complemento com documento.
- QA-CPF2-08 (Baixo, corrigido): PDF (e outro `document`) no WhatsApp recebe "Só aceito imagem como documento. Não consigo ler PDF nem outros arquivos: envie uma foto do documento." mais a pergunta atual, sem baixar nem passar pelo workflow. O Streamlit já não oferece PDF no seletor.
- Seguem como estavam: QA-CPF-04 (PDF fora), QA-CPF-05 (titular órfão), QA-CPF-06 (CPF ditado em áudio), QA-CPF-07 (CHECK `NOT VALID`).


## Correções do QA da integração CPF, ciclo 3 (integração CPF v5, 18/12/2026)
- QA-CPF3-01 (Alto, corrigido): pedido com veredito confirmado (`vereditoConfirmado`) ou fechado não recebe documento pelo complemento. A checagem roda no passo do CPF e de novo dentro da transação de `documentoDeApoioRecebido` (já com `FOR UPDATE`), no momento de ligar a imagem; se o pedido fechou entre o CPF e a imagem, nada é ligado, a imagem solta é descartada, não há auditoria de anexo e o cidadão recebe "Este pedido já foi analisado e não recebe mais documentos. Procure o canal oficial ou consulte o protocolo."
- QA-CPF3-02 (Médio, corrigido): `AGUARDANDO_COMPLEMENTO` e `ERRO_PROCESSAMENTO` contam como abertos (`SITUACOES_ABERTAS`); o texto de pedido fechado só aparece para pedido realmente fechado.
- QA-CPF3-03 (Médio, limitação aceita): trocar de sessão zera o bloqueio de 5 erros do complemento (e da consulta); depende do cabeçalho `X-Cidadao-IP` e do limite de 150 mensagens por IP, como em QA-CPF2-04.
- QA-CPF3-04 (Baixo, corrigido): só a imagem recebida depois da abertura da etapa do complemento (`complementoDesde`) é ligada ao processo; a imagem solta de coleta anterior da mesma sessão fica de fora.
- QA-CPF3-05 (Baixo, corrigido): CPF com pontuação final ("529.982.247-25.") é aceito (`normalizarCpf`), no complemento e na consulta.
- QA-CPF3-06 (Baixo, corrigido): o exemplo do comando usa o formato real do protocolo (`EXEMPLO_PROTOCOLO`, MT- mais 12 caracteres sem hífen).
- QA-CPF3-07 (Baixo, corrigido): o aviso de transparência (Streamlit e WF-06/WhatsApp) diz "sem e-mails, números longos nem CPF".
