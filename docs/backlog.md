# Backlog: Solicitação e Manifestação pelo WhatsApp

Fonte: `docs/requisitos.md` (RF, RNF, RN, CB e CA citados abaixo são de lá).

Objetivo: entregar o mínimo que funcione, com a menor complexidade. O cidadão registra pelo WhatsApp, um servidor autenticado valida no painel e o cidadão consulta pelo protocolo.

## Decisões do usuário (todas as recomendações aceitas)

1. "Documento" é a minuta em texto exibida no painel. Não há PDF nem DOCX.
2. Não há anexos. A minuta lista os documentos a apresentar.
3. O painel tem login simples e real nesta entrega.
4. Não há envio automático do resultado. O cidadão consulta por protocolo.
5. A manifestação é somente identificada. Não há anônima, sigilosa nem denúncia.
6. A solicitação é só SES01, com tipo, município e descrição.
7. "Manutenção" significava "manifestação".

## Decisões de produto deste backlog

| ID | Decisão |
|---|---|
| P-01 | Cada item guarda o conteúdo original do cidadão, que não é editável, e um texto de resposta editável. Na solicitação, o texto de resposta começa com a minuta. Na manifestação, começa vazio. |
| P-02 | Situações exibidas: "Aguardando análise", "Aprovado", "Correção pedida" e "Reprovado". Elas respeitam o ciclo de `Processo` (RN-09). |
| P-03 | Depois de "Correção pedida" ou "Reprovado", não há reenvio no mesmo item. O cidadão abre um novo registro. |
| P-04 | Descrição e relato têm limite de 500 caracteres. |
| P-05 | Contas de servidor são cadastradas previamente. Não há autocadastro nem recuperação de senha. |
| P-06 | CB-05 simplificado: nas perguntas de texto livre, o texto recebido é a resposta. Nas perguntas de opção, texto inválido repete a pergunta e lembra o comando "cancelar". |
| P-07 | Substituída por P-09. |
| P-08 | A tela `/manifestacoes` passa a mostrar só dados reais. As ações simuladas de complementação e retomada saem da tela. |
| P-09 | Urgência é reconhecida por frases fixas, sem IA. Ver "Urgência e risco à vida" (resolve M-4 de `docs/qa.md`). |
| P-10 | O login tem limite de tentativas nesta entrega (resolve M-3 de `docs/qa.md`). |

## Ordem de implementação

| Ordem | História | Prioridade | Tamanho | Depende de |
|---|---|---|---|---|
| 1 | H-01 Login do painel | Must | M | nenhuma |
| 2 | H-02 Menu, ciência e cancelamento | Must | M | nenhuma |
| 3 | H-03 Registrar manifestação | Must | G | H-02 |
| 4 | H-04 Ver itens no painel | Must | M | H-01, H-03 |
| 5 | H-05 Decidir um item | Must | M | H-04 |
| 6 | H-06 Consultar por protocolo | Must | P | H-05 |
| 7 | H-07 Registrar solicitação SES01 | Must | M | H-06 |
| 8 | H-08 Coleta abandonada | Should | P | H-03 |

Tamanho é relativo: P (pequeno), M (médio), G (grande).

**MVP (primeiro recorte entregável): H-01 a H-06**, o ciclo completo só com manifestação. Ela vem primeiro porque não precisa de minuta. A entrega pedida só está completa com H-07.

## Histórias

### H-01 Login do painel
Como servidor, quero entrar no painel com usuário e senha, para que só pessoas autorizadas vejam os pedidos.

Prioridade: **Must**. Sem login, relatos e pedidos ficam expostos (R-01).

- Dado um visitante sem sessão, quando abrir uma tela de pedidos ou manifestações, então vê a tela de login e nenhum conteúdo de item.
- Dado um pedido sem autenticação, quando chamar uma rota que lê ou altera itens, então a resposta é 401 e não contém dados.
- Dado um servidor cadastrado, quando informar usuário e senha corretos, então acessa o painel.
- Dado usuário ou senha incorretos, quando tentar entrar, então o acesso é recusado com a mesma mensagem nos dois casos.
- Dado um servidor autenticado, quando sair, então as telas e rotas protegidas voltam a ser recusadas.
- Dadas 5 tentativas erradas para o mesmo e-mail em 15 minutos, quando houver nova tentativa, mesmo com a senha correta, então a resposta é 429 e o bloqueio dura 15 minutos.
- Dado um e-mail inexistente, quando atingir o mesmo limite, então a resposta é idêntica à de um e-mail cadastrado.
- Dadas tentativas erradas enviadas em paralelo, quando passarem de 5, então as excedentes recebem 429.
- Dado um login correto antes do limite, quando concluído, então a contagem de erros do e-mail é zerada.

### H-02 Menu, ciência e cancelamento
Como cidadão, quero escolher o que fazer e saber como meus dados serão usados, para decidir se continuo.

Prioridade: **Must**. É a porta de entrada dos dois registros (RF-01 a RF-05).

- Dado um número de teste sem coleta em andamento, quando enviar "menu", então recebe as opções numeradas: dúvida, solicitação, manifestação e consultar protocolo. Cada opção passa a funcionar quando sua história for entregue. Antes disso, não aparece.
- Dado um número sem coleta, quando enviar texto livre que não seja opção nem comando, então é tratado como dúvida, como hoje.
- Dado que escolheu registrar, quando o fluxo começar, então recebe a finalidade, o aviso de protótipo com dados fictícios e o pedido de ciência, antes de qualquer pergunta de dado.
- Dado o pedido de ciência, quando recusar, então nada é coletado e volta ao menu.
- Dada uma coleta em qualquer passo, quando enviar "cancelar", então os dados são descartados e nenhum item é criado.
- Dada uma resposta inválida a uma pergunta de opção, quando enviada, então a mesma pergunta se repete com um exemplo.
- Dada a mensagem de áudio, foto, PDF ou figurinha, quando recebida, então o cidadão é avisado de que só se aceita texto e a coleta não avança.
- Dada uma mensagem que caia nas regras de "Urgência e risco à vida", quando recebida, com ou sem coleta, então valem as respostas daquela seção.
- Dado um número fora da lista de teste, quando enviar mensagem, então é ignorado.

### H-03 Registrar manifestação
Como cidadão, quero registrar uma manifestação pelo WhatsApp, para que um servidor a analise.

Prioridade: **Must**. É o primeiro fluxo de ponta a ponta.

- Dada a ciência, quando o fluxo seguir, então o sistema pergunta, uma por mensagem, tipo (reclamação, sugestão, elogio ou solicitação de providências), município e relato.
- Dado um relato com mais de 500 caracteres, quando enviado, então o limite é informado, a pergunta se repete e nada é cortado.
- Dada a palavra "denúncia" na escolha do tipo, quando enviada, então recebe a orientação para o Fale Cidadão e nada é coletado.
- Dados todos os campos, quando o resumo for exibido e o cidadão confirmar, então o item é gravado e o cidadão recebe o protocolo, o aviso de que um servidor vai analisar e o aviso de que não é protocolo oficial. A mensagem não promete resultado nem prazo.
- Dado o resumo, quando o cidadão não confirmar, então nenhum item é criado.
- Dada a mesma mensagem reentregue, quando processada, então não há item duplicado nem avanço duplo da conversa.
- Dada uma falha na gravação, quando o cidadão confirmar, então não recebe protocolo, é avisado para tentar de novo e, ao confirmar de novo, não precisa repetir os passos.
- Dado um registro concluído, quando o banco for consultado, então relato e telefone ou identificador da conversa estão ligados ao item. O relato não aparece em logs, auditoria, views de indicadores nem no histórico do n8n.

### H-04 Ver itens no painel
Como servidor, quero ver os itens pendentes e abrir o detalhe, para analisar o que o cidadão enviou.

Prioridade: **Must**. Sem a tela não há validação (RF-10, RF-11, RF-13).

- Dado um item registrado, quando o servidor autenticado abrir `/manifestacoes`, então o vê como "Aguardando análise", com protocolo, tipo, município e data.
- Dado um item da lista, quando abrir o detalhe, então vê todo o conteúdo coletado, igual ao enviado.
- Dado um item listado, quando a página for recarregada ou o serviço reiniciado, então o item continua igual.
- Dada a tela entregue, quando aberta, então não exibe dados fictícios gerados em memória.
- Dado um servidor usando só teclado, quando navegar, então consegue abrir a lista e o detalhe.

### H-05 Decidir um item
Como servidor, quero escrever a resposta e aprovar, pedir correção ou reprovar, para que só saia o que foi validado.

Prioridade: **Must**. É a validação humana exigida (RF-12, RN-01, RN-02).

- Dado um item aguardando análise, quando o servidor salvar o texto de resposta e aprovar, então a situação é "Aprovado" e ficam registrados autor, data e versão aprovada.
- Dado um texto de resposta vazio, quando tentar aprovar, então a aprovação é recusada.
- Dado um item, quando pedir correção ou reprovar sem justificativa, então a ação é recusada.
- Dado um item, quando pedir correção ou reprovar com justificativa, então ficam registrados situação, autor, data, versão e justificativa.
- Dado um item aprovado, quando o texto for editado, então deixa de estar aprovado até nova aprovação.
- Dado um item alterado por outro servidor depois de aberto, quando o segundo tentar decidir, então é avisado de que o item mudou e sua decisão não é gravada.
- Dado um item decidido, quando a página for recarregada, então a decisão permanece.

### H-06 Consultar por protocolo
Como cidadão, quero informar o protocolo, para saber a situação e ler a resposta aprovada.

Prioridade: **Must**. É o único retorno ao cidadão (decisão 4, RF-15).

- Dado um item sem aprovação, quando o número que o abriu consultar o protocolo, então recebe só a situação.
- Dado um item aprovado, quando o mesmo número consultar, então recebe a situação e o texto da versão aprovada.
- Dado um protocolo inexistente ou de outro número, quando consultado, então a resposta genérica é idêntica nos dois casos.
- Dado um item com correção pedida ou reprovado, quando consultado, então recebe a situação e a orientação de abrir novo registro, sem a justificativa interna.

### H-07 Registrar solicitação SES01
Como cidadão, quero pedir medicamento de alto custo pelo WhatsApp, para receber a orientação documental validada por um servidor.

Prioridade: **Must**. É o segundo fluxo pedido, e reaproveita o ciclo de H-02 a H-06.

- Dada a ciência, quando o fluxo seguir, então o sistema pergunta, uma por mensagem, tipo (inicial ou renovação), município e descrição (até 500 caracteres).
- Dado o resumo confirmado, quando o item for gravado, então há uma minuta em texto com os três dados, a lista de documentos exigidos pelo catálogo e a frase de que os documentos não foram conferidos.
- Dada a minuta, quando exibida, então não afirma deferimento, indeferimento nem orientação clínica (RN-03).
- Dado um item registrado, quando o servidor abrir o painel, então ele aparece separado das manifestações, como "Aguardando análise", com a minuta.
- Dada uma solicitação, quando o servidor decidir e o cidadão consultar, então valem os critérios de H-05 e H-06.
- Para confirmação, protocolo, cancelamento, falha, reentrega e privacidade valem os critérios de H-02 e H-03.

### H-08 Coleta abandonada
Como cidadão, quero que uma coleta esquecida seja descartada, para que meus dados não fiquem guardados sem uso.

Prioridade: **Should**. Protege a privacidade, mas não bloqueia o ciclo principal.

- Dada uma coleta sem resposta há mais de 24 horas, quando o cidadão escrever de novo, então os dados anteriores são descartados e ele é avisado e volta ao menu.
- Dada uma coleta sem resposta há mais de 24 horas, quando ele não escrever mais, então o conteúdo parcial é apagado em até 24 horas após o vencimento.

## Critérios gerais (valem para todas as histórias)

- A dúvida, o portal `/atendimento` e os eventos de homologação continuam funcionando.
- As verificações do webhook (assinatura e número permitido) continuam valendo.
- Relato, descrição, telefone e nome não aparecem em logs, auditoria, views de indicadores nem no histórico do n8n.
- Cada resposta no WhatsApp sai em até 8 segundos em condição normal.
- Mensagens em linguagem simples, com opções numeradas.
- O painel lê uma única fonte de itens (R-04).

## Definição de Pronto

- Código revisado.
- Tipos, lint e testes passando pelos scripts do `package.json`, sem `any` sem justificativa.
- Critérios de aceite da história e critérios gerais validados pelo QA.
- Somente dados fictícios em testes e demonstração.
- Painel não publicado em endereço público sem H-01 pronta.

## Fora do escopo

| Item | Por quê |
|---|---|
| PDF e DOCX | Decisão 1. |
| Anexos, áudio, OCR, transcrição e conferência documental | Decisão 2. Aumenta risco LGPD e complexidade. |
| Envio automático do resultado e modelos da Meta | Decisão 4. |
| Manifestação anônima, sigilosa e denúncia | Decisão 5. O canal não garante anonimato. |
| CEAF completo (paciente, LME, receita, exames) e regra RN-07 | Decisão 6. Sem coleta desses dados. |
| SES03, regulação, TFD e transplantes | Decisão 6. Seguem só como orientação. |
| IA para intenção ou redação da minuta | Menu numerado e modelo fixo bastam. |
| Complementação, retomada, reenvio após correção e edição pelo cidadão | P-03 e P-08. Não são necessários ao ciclo mínimo. |
| Autocadastro, recuperação de senha e perfis de acesso | P-05. Um perfil de servidor basta. |
| Protocolo oficial e números fora da lista de teste | É um protótipo. |
| Tela e revisão de relatório gerencial | Não faz parte do pedido. |

## Urgência e risco à vida (P-09)

A comparação ignora maiúsculas, acentos e pontuação, e considera palavras inteiras.

| Grupo | Quando casa | Resposta |
|---|---|---|
| Risco à vida | A mensagem contém: "me matar", "me mato", "quero morrer", "vontade de morrer", "tirar minha vida", "tirar a minha vida", "acabar com a minha vida", "acabar com minha vida", "me suicidar", "suicídio", "me machucar", "me cortar" | Orienta ligar para o CVV (188) e, em perigo imediato, para o SAMU (192). |
| Emergência | A mensagem contém: "ajuda urgente", "é urgente", "é uma urgência", "é uma emergência", "me ajuda urgente", "com falta de ar", "não consigo respirar", "desmaiou", "desmaiando", "estou sendo agredido", "estou sendo agredida" | Orienta ligar 192 (saúde) ou 190 (polícia). |
| Emergência (mensagem inteira) | A mensagem é só: "socorro", "urgência", "urgente", "emergência" | A mesma de emergência. |

- Vale com ou sem coleta. Sem coleta, a mensagem não segue para a dúvida (n8n).
- Com coleta, ela é interrompida e descartada, e a resposta diz que nada foi registrado.
- Se casar os dois grupos, vale "Risco à vida".

Critérios de aceite:

- Dado o passo do relato, quando enviar "quero me matar", então recebe 188 e 192 e nenhum item é criado.
- Dado nenhuma coleta, quando enviar "é uma urgencia", então recebe 192 e 190 e o n8n não é chamado.
- Dado o passo do relato, quando enviar "preciso de ajuda urgente", então recebe 192 e 190.
- Dado o passo do relato, quando enviar "Demora no atendimento do setor de urgência", "Fila no pronto socorro" ou "Sala com falta de ar condicionado", então o texto é aceito como relato.

Limite conhecido: frases fixas não cobrem todas as formas de pedir ajuda e podem casar com um relato sobre fato passado. Entre os dois erros, orientar sem necessidade é o aceitável.
