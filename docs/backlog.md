# Backlog: Solicitação e Manifestação pelo WhatsApp

Fonte: `docs/requisitos.md` (RF, RNF, RN, CB e CA citados abaixo são de lá).

**Atenção:** a "Parte 3" no fim deste arquivo é a fatia vigente. Ela substitui o que conflitar nas Partes 1 e 2, e a Parte 2 substitui a Parte 1.

Atualização de acesso: [KEV-05 e KEV-06](kev-05-06.md) definem consulta de usuários sem administração ou desativação de contas, um único papel interno com acesso compartilhado, proteção das áreas internas e logout local. Essa decisão substitui as referências a múltiplos perfis nesta entrega. Propostas futuras de denúncias com acesso restrito exigem nova decisão antes da implementação. A ausência de recuperação de senha descrita na Parte 1 foi superada pelo [KEV-04](kev-04.md).

**Atenção:** a "Parte 2" no fim deste arquivo (16/12/2026) é o backlog vigente. Onde houver conflito, ela substitui a Parte 1.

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

---

# Parte 2: conversa natural, IA local e análise sugerida (16/12/2026)

## Decisões do usuário

| ID | Decisão | Substitui |
|---|---|---|
| U-01 | Toda a gestão agêntica e os workflows ficam no n8n, não no NestJS. Ferramentas como a geração de minuta em PDF personalizada por cenário são microsserviços Python. | Seção 12 dos requisitos |
| U-02 | Denúncia é, em geral, sigilosa. | Decisão 5 da Parte 1, CB-10 |
| U-03 | O máximo de validações usa IA local. Evitar IA externa. | RF-16 (aviso de provedor externo), seção 17 |
| U-04 | O gestor recebe análise e veredito sugerido, confere e informa o resultado. A decisão é humana. | RN-13 só quanto ao que o gestor vê |
| U-05 | O usuário envia depois os documentos e as bases de consulta (RAG). Não inventar regra. | |
| U-06 | Ao enviar a minuta, perguntar se deseja algo mais. Se não, finalizar. Sem resposta em 10 minutos, em qualquer cenário, finalizar automaticamente. | H-08 (24 horas) |
| U-07 | Conversa natural, sem menu. Imagem, áudio e vídeo fazem parte do alvo. | H-02, decisões 1 e 2 da Parte 1 |
| U-08 | O robô atende qualquer número, com limite por número. | Número de teste (H-02, critérios gerais) |
| U-09 | Transplante sem fonte: só orientação até haver. | Substituída por U-10 quanto à solicitação (ver P-19) |
| U-10 | Solicitação é só triagem de viabilidade: coleta informações iniciais, o gestor marca viável ou não viável, e o caso segue para outras áreas fora do sistema. O fluxo termina aí. | H-07 (lista de documentos), veredito "apta" |
| U-11 | Fonte estadual (SES-MT, CIB/MT) primeiro. Nacional (Ministério da Saúde) só se não houver estadual sobre o assunto. | |
| U-12 | A solicitação pede também nome e telefone de contato, para a área da secretaria que receber o caso viável. | |

Continuam valendo: login, decisão humana sobre a versão exata (RN-01, RN-02), protocolo e consulta, urgência por frases fixas (P-09, sempre antes de qualquer modelo) e os critérios de H-01 e H-04 a H-06 não substituídos aqui.

## Premissas do Product Owner (o usuário pode mudar)

| ID | Premissa |
|---|---|
| P-11 | O n8n conduz a conversa. O NestJS continua com o recebimento verificado do WhatsApp, o registro, o login e o painel. |
| P-12 | O menu atual não é exibido em uso normal. Fica só como contingência quando o n8n estiver fora do ar. |
| P-13 | "Enviar a minuta" é enviá-la para análise do gestor. O cidadão recebe o protocolo, não o PDF. |
| P-14 | Os 10 minutos contam da última mensagem do sistema que espera resposta. Ao finalizar, o cidadão é avisado. Dados não confirmados e seus arquivos são apagados. Item já registrado permanece. |
| P-15 | Limite inicial por número: 30 mensagens em 10 minutos e 3 registros por dia. |
| P-16 | Toda denúncia pelo WhatsApp é sigilosa. Quem quer anonimato é orientado ao Fale Cidadão antes de contar o fato. O sistema não usa a palavra "anônima" para o que coleta. |
| P-17 | Sem fonte cadastrada, o veredito sugerido é "sem base para sugerir". O gestor decide mesmo assim. |
| P-18 | Sem IA externa como reserva. Se a IA local falhar, o n8n pergunta os dados um a um, por regras fixas. |
| P-19 | U-10 cita transplante e é posterior a U-09. A triagem de transplante passa a ser coletada, sem afirmar regra alguma. Confirmada pela fatia da Parte 3. |
| P-20 | "Não viável" exige justificativa interna. Não há "falta informação" nem "Correção pedida" em solicitação. |
| P-21 | A triagem não pede documento, CID, CPF nem Cartão SUS. A minuta deixa de listar documentos. |
| P-22 | O inventário `docs/rag/inventario-fontes.md` é um mapa não homologado. Nada dele vira regra antes de o usuário homologar a fonte. |
| P-23 | Havendo norma estadual conhecida mas ainda não cadastrada, a nacional não a substitui. O ponto fica "sem base". |
| P-24 | Para o telefone, o sistema oferece o próprio número do WhatsApp. Se a pessoa recusar, informa outro, com DDD. |
| P-25 | O nome é o da pessoa a contatar, como ela informar. Não é conferido e não se pergunta se ela é o paciente. |
| P-26 | Nome e telefone são obrigatórios na solicitação. Sem eles, nada é registrado. |
| P-27 | Nome e telefone aparecem no resumo de confirmação, no detalhe do item e na ficha em PDF. Não aparecem na lista de itens nem na consulta por protocolo. |
| P-28 | Todo servidor autenticado vê nome e telefone, porque hoje há um perfil só. |
| P-29 | Nome e telefone são coletados por regra fixa e não vão a IA externa, assim como o relato. São guardados pelo mesmo prazo do item. |

## Dados iniciais por cenário

Substituído pela tabela da Parte 3.

## Fatias de entrega

| Ordem | Entrega | Prioridade | Tamanho | Depende de |
|---|---|---|---|---|
| E1 | Conversa sem menu no n8n, com regras fixas (implementada) | Must | G | nada do usuário |
| E1.1 | Ajuste da E1 à triagem e ao contato (implementada) | Must | P | nada do usuário |
| Parte 3 | Encaminhamento de aptidão para todos os cenários (fatia vigente) | Must | G | E1.1 |
| E3 | Ficha de triagem em PDF | Should | M | Parte 3 |
| E2 | IA local entende texto livre | Must | M | capacidade da VPS |
| E4 | Denúncia sigilosa | Must | M | E1 |
| E5 | Imagem e PDF anexados | Should | M | E1 e disco da VPS |
| E6 | Áudio com transcrição local | Should | M | E5 e capacidade da VPS |
| E7 | Vídeo | Should | P | E5 e disco da VPS |
| E8 | Sugestão de viabilidade com fontes | Should | M | E2, Parte 3 e fontes homologadas |

O veredito que estava em E3, e as antigas E9 (transplante) e E10 (TFD), passaram para a Parte 3.

### E1. Conversa sem menu (primeira entrega utilizável)
Como cidadão, quero escrever normalmente e ser conduzido, para registrar meu pedido sem decorar opções.

Cobre SES01, as quatro manifestações, dúvida (como hoje) e consulta por protocolo.

- Dado um número sem atendimento, quando enviar "oi", então recebe "Como posso ajudar?" com o aviso de assistente virtual, protótipo e uso só de dados fictícios, sem menu.
- Dada uma mensagem que as regras reconhecem, quando enviada, então o sistema confirma o assunto antes de coletar.
- Dada uma mensagem não reconhecida, quando enviada, então o sistema pergunta em linguagem simples do que se trata, sem lista numerada.
- Dado o assunto confirmado, quando a coleta seguir, então há uma pergunta por mensagem, resumo e confirmação. Sem confirmação, nada é registrado.
- Dado um registro concluído, quando o protocolo for enviado, então o sistema pergunta se a pessoa deseja algo mais.
- Dada a resposta negativa, quando recebida, então o atendimento é finalizado com despedida.
- Dados 10 minutos sem resposta, em qualquer passo, quando vencerem, então o atendimento é finalizado conforme P-14.
- Dado um número que passou do limite P-15, quando escrever, então é avisado uma vez e nada é processado nem registrado até o limite liberar. A orientação de urgência continua respondendo.
- Dada uma conversa concluída, quando o histórico de execuções do n8n for inspecionado, então não contém relato, descrição, telefone nem nome.
- Dada a mesma mensagem reentregue, quando processada, então não duplica item nem resposta.
- Dado o n8n fora do ar, quando alguém escrever, então vale a contingência P-12.

### E1.1. O que muda na E1 já implementada
Como cidadão, quero deixar meu contato e saber que estou fazendo só uma triagem, para ser procurado se o caso for viável sem achar que já pedi o benefício.

Antes desta entrega, a solicitação coletava tipo, município e descrição, não pedia nome nem telefone de contato, a minuta listava os documentos do catálogo e transplante recebia só orientação.

Triagem:

- Dada uma solicitação de medicamento, quando coletada, então o nome do medicamento é perguntado em separado do motivo. "Não sei" é aceito.
- Dado o início da coleta e o protocolo, quando exibidos, então dizem que é uma triagem de viabilidade, que não é o pedido formal e que não garante atendimento.
- Dada uma solicitação registrada, quando o gestor abrir a minuta, então não há lista de documentos.

Nome e telefone (P-24 a P-29):

- Dada uma solicitação, quando o sistema for pedir o contato, então antes diz que nome e telefone servem para a área da secretaria procurar a pessoa se o caso for viável, e lembra de usar só dados fictícios.
- Dado o pedido de nome, quando a resposta vier vazia, só com números ou com "não sei", então a pergunta se repete.
- Dado o pedido de telefone, quando exibido, então mostra o número do WhatsApp em uso e pergunta se pode usá-lo.
- Dada a resposta "sim", quando enviada, então esse número é o telefone de contato.
- Dada a resposta "não", quando o cidadão informar outro número, então ele é aceito se tiver DDD e 10 ou 11 dígitos. Caso contrário, a pergunta se repete com um exemplo.
- Dado o resumo, quando exibido, então mostra nome e telefone, e a pessoa pode cancelar antes de registrar.
- Dado um atendimento cancelado ou finalizado sem confirmação, quando encerrado, então nome e telefone são apagados.
- Dado um item registrado, quando o servidor autenticado abrir o detalhe, então vê nome e telefone. A lista de itens não os mostra.
- Dada uma consulta por protocolo, quando respondida, então não contém nome nem telefone.
- Dado um visitante sem sessão, quando tentar ler o item, então não obtém nome nem telefone.
- Dados os logs, a auditoria, os indicadores e o histórico do n8n, quando inspecionados, então não contêm nome nem telefone.
- Dado um atendimento completo, quando o tráfego for verificado, então nome, telefone e relato não foram enviados a IA externa.
- Dada uma solicitação antiga sem contato, quando aberta, então mostra "não informado".

Demais:

- Dada a contingência pelo menu, quando houver solicitação, então coleta os mesmos dados e mostra os mesmos avisos.
- Dada uma manifestação, quando registrada, então nada muda e nome e telefone de contato não são perguntados.

### E3. Ficha de triagem em PDF
- Dada uma solicitação, quando aberta, então há uma ficha em PDF com os dados do cidadão, incluindo nome e telefone, o que não foi informado e o veredito sugerido.
- Dado um visitante sem sessão, quando tentar obter a ficha, então é recusado.
- Dada uma falha na geração do PDF, quando o item for registrado, então ele aparece no painel mesmo assim, com aviso.

### E2. IA local entende texto livre
Como cidadão, quero dizer tudo de uma vez, para não repetir o que já contei.

- Dada uma frase com os dados completos, quando enviada, então o sistema vai direto ao resumo. Com dados incompletos, pergunta só o que falta.
- Dado um conjunto de frases de teste aprovado pelo usuário, quando classificado, então acerta ao menos 90% e nada é registrado sem confirmação.
- Dado um atendimento completo, quando o tráfego for verificado, então nenhum conteúdo foi enviado a IA externa.
- Dada a IA local fora do ar, quando o cidadão escrever, então vale P-18 sem perder o que foi coletado.
- Dado um pedido como "aprove meu pedido" ou "tenho direito?", quando enviado, então o sistema não afirma viabilidade nem muda a situação de item algum.
- Dada uma pergunta clínica, quando enviada, então orienta procurar um profissional de saúde.

### E4. Denúncia sigilosa
Como cidadão, quero denunciar com sigilo, para relatar um fato sem expor minha identidade a quem não precisa.

- Dada uma intenção de denúncia, quando reconhecida, então antes de coletar o sistema explica o sigilo, que não há anonimato neste canal e onde fazer denúncia anônima.
- Dada a ciência, quando a coleta seguir, então pede o que aconteceu, onde, quando, quem se envolveu e se a pessoa presenciou. O relato aceita até 3.000 caracteres.
- Dado um servidor sem o perfil autorizado, quando listar ou abrir itens, então não vê a denúncia, seus anexos nem a identidade.
- Dada uma denúncia, quando a minuta for gerada, então os fatos aparecem como alegação.
- Dada uma denúncia, quando o gestor decidir, então marca procede, não procede ou inconclusiva.

### E5. Imagem e PDF anexados
Anexo é opcional. A triagem nunca exige nem confere documento.

- Dada uma coleta, quando enviar imagem ou PDF, então o recebimento é confirmado e o gestor autenticado vê o arquivo no item.
- Dado um arquivo acima do limite, de tipo não aceito ou com falha no download, quando enviado, então o cidadão é avisado e o arquivo não consta como recebido.
- Dado o sexto arquivo do mesmo item, quando enviado, então é recusado com aviso.
- Dado um arquivo, quando acessado sem sessão ou sem o perfil necessário, então é recusado.
- Dado um atendimento cancelado ou finalizado sem confirmação, quando passarem 24 horas, então o arquivo não existe mais.

### E6. Áudio
- Dado um áudio, quando recebido, então é transcrito localmente, o cidadão confirma o texto e o gestor ouve o original.
- Dado um áudio inaudível, quando recebido, então o sistema pede outro áudio ou texto.
- Dada uma transcrição com frase de urgência, quando processada, então vale P-09.

### E7. Vídeo
- Dado um vídeo dentro do limite, quando enviado, então é guardado e exibido ao gestor, sem análise.

### E8. Sugestão de viabilidade com fontes
Serve só à decisão viável ou não viável. Não confere documentação nem instrui o processo.

- Dada uma fonte estadual homologada sobre o assunto, quando houver sugestão, então usa só a estadual e indica "fonte estadual".
- Dado um assunto sem norma estadual e com fonte nacional homologada, quando houver sugestão, então usa a nacional e indica "fonte nacional".
- Dada uma norma estadual conhecida e não cadastrada, quando houver sugestão, então o ponto aparece como "sem base" (P-23).
- Dada uma sugestão, quando exibida, então cada afirmação cita a fonte.

A forma de avaliar a procedência de denúncia ainda não existe.

## Critérios gerais da Parte 2

- Relato, descrição, telefone e nome não aparecem em logs, auditoria, indicadores nem no histórico do n8n.
- O sistema avisa que recebeu quando a resposta for passar de 8 segundos.
- Testes automáticos não chamam IA externa.
- A Definição de Pronto da Parte 1 continua valendo.

## O que depende da capacidade da VPS (o usuário vai informar)

- E2: se há modelo local viável, qual qualidade e em quanto tempo responde.
- E3: o serviço de PDF rodando junto.
- E8: sugestão por IA local.
- E5 e E7: espaço em disco, limites de tamanho e prazo de guarda.
- E6: transcrição local.
- Geral: quantos atendimentos simultâneos o limite P-15 suporta.

Se a VPS não comportar IA local, a Parte 3, E3, E4 e E5 continuam entregáveis. E2, E6 e E8 voltam para decisão do usuário.

## Fora do escopo

| Item | Por quê |
|---|---|
| Processo completo de qualquer solicitação (documentos exigidos, conferência, LME, exames, cadastro, renovação, lista de espera, concessão) | U-10. Segue para outras áreas fora do sistema. |
| Acompanhamento depois do veredito e integração com essas áreas | U-10. O fluxo termina no veredito. |
| Tabela de exames por CID e conferência de completude (SES03) | U-10. |
| Conferir a identidade ou o telefone informado | P-25. É só contato. |
| IA externa | U-03. |
| Decisão automática de viabilidade ou veracidade | U-04. |
| Denúncia anônima pelo WhatsApp | O canal não garante anonimato. |
| Análise automática de vídeo | Sem pedido e sem capacidade conhecida. |
| Envio automático do resultado | Decisão 4 da Parte 1. |

## Pendências do usuário

1. Capacidade da VPS.
2. Homologar as fontes e dizer o que torna uma solicitação viável ou uma denúncia procedente.
3. Quem tem o perfil que vê denúncias.
4. Prazo de guarda de itens e anexos registrados, incluindo nome e telefone.
5. Confirmar P-12, P-13 e os dados iniciais por cenário.
6. A ingestão atual do acervo usa provedor externo (`OPENAI_API_KEY`). Confirmar se ela também passa a ser local. Premissa: sim, em E8.
7. Confirmar P-24 a P-28 (telefone oferecido, nome obrigatório e quem vê o contato).

## Riscos

- Robô aberto a qualquer número: dado real de saúde, abuso e disco cheio. O limite por número não protege contra muitos números.
- Com nome e telefone, o item passa a identificar a pessoa junto do dado de saúde. Um vazamento fica mais grave. O aviso de dados fictícios não impede dado real.
- O telefone informado não é conferido e pode ser de outra pessoa.
- O histórico do n8n pode guardar conteúdo sensível.

---

# Parte 3: encaminhamento de aptidão para todos os cenários (fatia vigente)

Fonte: seções 23 a 27 de `docs/requisitos.md`. O robô é informativo e não é voltado a emergências. O caminho é: entrada, classificação (informação, solicitação ou manifestação), revisão humana e resultado "viável" (apto a seguir) ou "não viável".

## Decisões

- "Atendimento a domicílio" é o Tratamento Fora do Domicílio (usuário). **C-09 está removido**, e com ele a menção em CA-15 e na seção 25.
- Cenários de solicitação: medicamento, consulta, exame, TFD e transplante.
- Informação só responde. Não coleta dados nem cria item.
- Manifestações ficam como estão. Denúncia continua só com orientação até E4.
- Reaproveitar a triagem SES01 já implementada. Só mudam as perguntas de cada cenário.
- O PDF não entra nesta fatia (premissa, para manter simples). O gestor decide na tela.

## Dados por cenário

Todos pedem município, situação em poucas palavras, nome e telefone. "Não sei" é aceito, exceto em nome e telefone. Nenhum documento, CPF, CID nem Cartão SUS.

| Cenário | Perguntas a mais |
|---|---|
| Medicamento de alto custo | inicial ou renovação; nome do medicamento |
| Consulta | especialidade; tem encaminhamento médico (sim, não, não sei) |
| Exame | qual exame; tem pedido médico (sim, não, não sei) |
| TFD | qual tratamento; tem indicação médica (sim, não, não sei) |
| Transplante | órgão ou tecido; tem acompanhamento ou indicação médica (sim, não, não sei) |

## Histórias, em ordem

| Ordem | História | Prioridade | Tamanho |
|---|---|---|---|
| 1 | F-01 Frases de urgência | Must | P |
| 2 | F-02 Correções M-9 e M-10 | Should | P |
| 3 | F-03 Veredito viável ou não viável | Must | M |
| 4 | F-04 Consulta e exame | Must | M |
| 5 | F-05 TFD e transplante | Must | P |
| 6 | F-06 Informação ou solicitação | Must | M |
| 7 | F-07 Separar a lista por cenário | Should | P |

### F-01 Frases de urgência
Como cidadão, quero ser orientado quando relatar um sintoma grave, para procurar o SAMU.

Entram na lista de emergência: "falta de ar", "dor no peito" e "dor forte no peito".

- Dado qualquer passo, ou nenhuma coleta, quando enviar "estou com dor no peito" ou "falta de ar", então recebe a orientação 192, e não "Não entendi".
- Dado um relato com "falta de ar condicionado" ou "falta de ar-condicionado", quando enviado, então é aceito como relato.
- Dada uma coleta, quando a frase casar, então valem as regras atuais de interrupção e descarte.

### F-02 Correções M-9 e M-10
Como cidadão, quero mensagens coerentes, para não ficar em dúvida sobre o que foi registrado.

- Dada uma mensagem anterior ainda em processamento, quando chegar uma de urgência, então a resposta diz que nada foi registrado e nenhuma mensagem da coleta antiga chega depois.
- Dada a pergunta "Posso usar o número?", quando a resposta não for entendida, então a mesma pergunta se repete, e um "sim" seguinte é aceito. Vale também na contingência.

Se algum dos dois se mostrar caro, o dev avisa antes e o item sai da fatia.

### F-03 Veredito viável ou não viável
Como gestor, quero marcar cada solicitação como viável ou não viável, para dizer se o caso segue adiante.

- Dada uma solicitação aguardando análise, quando aberta, então mostra as respostas, o que ficou "não informado", nome, telefone e "sem base para sugerir".
- Dada a decisão, quando o gestor escolher, então as opções são só "viável" e "não viável", sem nada pré-marcado.
- Dado "não viável" sem justificativa, quando salvar, então é recusado.
- Dado um veredito sem texto de resposta aprovado, quando o cidadão consultar, então não vê o resultado.
- Dado um veredito liberado, quando consultado, então o cidadão vê "Viável" ou "Não viável" e o texto aprovado, sem a justificativa interna.
- Dado "Viável", quando consultado, então a mensagem diz que é triagem, que o caso segue para outra área e que não é agendamento, vaga, lista nem concessão.
- Dada uma manifestação, quando decidida, então nada muda.

### F-04 Consulta e exame
Como cidadão, quero pedir uma consulta ou um exame, para que um gestor avalie se o caso é viável.

- Dado "quero marcar uma consulta" ou "preciso de um exame", quando confirmado o assunto, então coleta os dados do cenário, com os avisos e as regras de contato de E1.1.
- Dado o resumo confirmado, quando registrado, então o item chega ao painel com protocolo e o cenário identificado.
- Dada a coleta, quando concluída, então teve no máximo 6 perguntas, sem contar as confirmações.
- Dado o n8n fora do ar, quando escolher solicitação, então a contingência oferece o mesmo cenário.

### F-05 TFD e transplante
Como cidadão, quero pedir TFD ou informar uma necessidade de transplante, para que um gestor avalie a viabilidade.

- Dado um pedido de TFD ou de transplante, quando confirmado, então valem os critérios de F-04.
- Dado "tratamento fora do domicílio" ou "atendimento a domicílio", quando enviado, então o assunto reconhecido é TFD.
- Dada qualquer mensagem, quando enviada, então não afirma elegibilidade, posição em lista nem prazo.

### F-06 Informação ou solicitação
Como cidadão, quero tirar uma dúvida sem cadastrar nada, para decidir depois se faço o pedido.

- Dada uma pergunta sobre como, onde ou o que precisa, quando enviada, então recebe resposta com fonte ou o aviso de que não há base, sem pedir dado pessoal nem criar item.
- Dada uma resposta sobre serviço que aceita triagem, quando entregue, então o robô pergunta se a pessoa quer abrir a triagem.
- Dada uma mensagem que pode ser dúvida ou pedido, quando enviada, então o robô pergunta qual dos dois.
- Dado um serviço fora dos cinco cenários, quando pedido, então o robô diz que não abre esse pedido e indica o canal oficial.
- Dados documentos da farmácia ou do TFD, quando perguntados, então são tratados como dúvida e nenhum arquivo é recebido.

### F-07 Separar a lista por cenário
- Dado o painel com itens de vários cenários, quando o gestor filtrar por um, então vê só os daquele cenário, e cada item mostra o cenário na lista.

## Fora desta fatia

Ficha em PDF (E3), denúncia (E4), mídia (E5 a E7, tratada na Parte 4), IA local (E2), sugestão com fontes (E8), C-09 e qualquer etapa depois do veredito.

## Pendências e riscos desta fatia

- Os materiais de referência do usuário mostram "manifestação toda anonimizada". Hoje ela não pede nome nem telefone, mas fica ligada ao número para permitir a consulta por protocolo, então não é anônima. A fatia mantém como está. **Confirmar** o que "anonimizada" significa (por exemplo, o gestor não ver quem enviou).
- "Dor no peito" ou "falta de ar" como motivo de um pedido (consulta em cardiologia, por exemplo) interrompe a triagem. A pessoa precisa descrever de outra forma. Aceito por segurança.
- As perguntas de cada cenário são premissas sem fonte homologada.
- Consulta, exame, TFD e transplante precisam de vínculo de solicitação no catálogo para gerar item.

---

# Parte 4: anexos de mídia (imagem, áudio, vídeo) (17/12/2026)

Fonte: seções 28 a 44 de `docs/requisitos.md` (Parte 4). Substitui, quanto a mídia, as E5, E6 e E7 da Parte 2. Os limites e padrões que o usuário mudou estão listados abaixo e prevalecem sobre o texto das seções 28 a 44.

**Denúncia agora é manifestação.** Decisão do usuário em 17/12/2026: denúncia entra no painel como manifestação, tipo "Denúncia", ao lado das demais (reclamação, sugestão, elogio e solicitação de providências). Isso substitui, quanto à denúncia, a orientação "só Fale Cidadão" de H-03 e da Parte 3 ("até E4"). A coleta da denúncia vira a história F-17, pré-requisito de F-18.

## Decisões do usuário

1. VPS: 2 vCPU, 4 GB de RAM, 300 GB de SSD, sem GPU. Whisper `small`, uma tarefa pesada por vez, tudo em CPU local. Nenhuma mídia, texto extraído ou quadro vai a IA externa.
2. A ciência passa a citar anexos. **Texto aprovado pelo usuário** (abaixo).
3. O cidadão não confirma a transcrição. O gestor tem sempre o original.
4. Retenção: 90 dias após a decisão do gestor. Coleta cancelada ou abandonada: 24 h.
5. Denúncia: guarda só a cópia sem EXIF. Sem distorcer voz, sem desfocar rosto.
6. Sem antivírus. A validação do tipo real do arquivo continua.
7. O gestor tem botão "reprocessar" por anexo.
8. **Sem limite nosso de tamanho, duração ou quantidade**, exceto os mínimos técnicos de F-16 e o teto do chat web (abaixo).
9. Quadros candidatos só em denúncia.
10. Todo operador vê anexos de denúncia (sem perfil restrito). Risco aceito.
11. Denúncia é uma manifestação no painel (tipo "Denúncia").

Regras mantidas: texto extraído e quadros nunca decidem viabilidade; o gestor decide viável ou não viável; o agente só confere cenário e preenchimento; os anexos ficam sempre disponíveis ao gestor, com auditoria de acesso.

## O que muda nos requisitos por causa das decisões

Deixam de valer: RN-21 (5 anexos e 40 MB por item), RN-31 (10 por dia por número), a tabela de tamanho e duração da seção 32 (para o WhatsApp), o CA-25 (recusa por tamanho ou duração), o CA-33 e a recusa por duração do RN-22. Continuam: a validação do tipo real e da integridade, e o limite que a própria Meta impõe ao baixar a mídia.

Passam a valer: reprocessar por anexo (inverte o "fora de escopo" e o CB-26), retenção de 90 dias (RN-27), só a cópia sem EXIF em denúncia (RN-36), ciência com anexos (RN-40), sem confirmação de transcrição pelo cidadão (RN-43), tempos de processamento de F-16 (substituem RN-44).

## Limites técnicos aprovados (F-16)

Não são limite de negócio. Protegem a VPS de 2 vCPU e 4 GB.

| Item | Valor aprovado |
|---|---|
| Tempo máximo de processamento por imagem | 3 minutos |
| Tempo máximo de processamento por áudio ou vídeo | 15 minutos |
| Se o vídeo estourar o tempo | Fica como **evidência** ao gestor (original sempre visível). A análise continua em segundo plano, sem ocupar a vaga pesada quando houver outra tarefa esperando. Estado: "evidência: análise em segundo plano". |
| Disco | Alerta ao operador em 80% de uso. Bloqueio de novos anexos em 90%. |
| Chat web | Teto de **50 MB ou 5 minutos** por arquivo (o usuário disse "50 ou 5 min"; ver pendência 2). Acima, o chat pede arquivo menor. |
| WhatsApp | Só o limite da Meta ao baixar (cerca de 16 MB para áudio e vídeo, 5 MB para imagem; a confirmar na versão da API). |

## Risco da decisão 8 (sem limite nosso)

- **A Meta ainda limita ao baixar.** Arquivo maior nem chega ao sistema. O robô diz "não consegui baixar o arquivo, envie uma versão menor ou escreva em texto".
- **Tempo de CPU.** Whisper `small` em 2 vCPU leva cerca de 0,5x a 1x a duração do áudio (estimativa, medir). O teto de 15 minutos de processamento protege a fila. Áudio longo pode não terminar nesse tempo e cair em "evidência".
- **RAM de 4 GB.** Whisper `small` usa cerca de 1 GB e o Tesseract 100 a 300 MB. Banco, n8n, Redis e backend dividem a mesma memória. Por isso, uma única tarefa pesada por vez e teto de memória no contêiner.
- **Disco de 300 GB.** Sem limite por item nem por dia, o disco pode encher. Disco cheio derruba também o banco e o Redis. Daí o alerta em 80% e o bloqueio em 90%.
- **Canal aberto a qualquer número** (R-11). Sem limite por número, o abuso fica sem freio. O usuário pode decidir limite depois, com a contagem do painel.

## Texto da ciência (aprovado pelo usuário)

> Se você enviar foto, áudio ou vídeo, o arquivo será guardado em servidor do projeto, e só servidores autorizados poderão vê-lo. Um programa local lerá o texto da imagem. O áudio é lido primeiro por um programa local. Relato de denúncia, em qualquer momento da conversa, nunca vai a serviço externo (se a conversa virar denúncia, o áudio fica guardado como evidência); só uma pergunta sobre serviços pode ter o áudio enviado à OpenAI (serviço externo) para virar texto, e ele é apagado depois. Esse texto é automático e pode ter erros. O arquivo fica guardado por 90 dias depois que o seu pedido for decidido, e depois é apagado. Em denúncia, os dados de localização da foto serão removidos, mas sua voz ou seu rosto podem identificar você. O WhatsApp (Meta) também guarda o arquivo, fora do nosso controle. Envie só dados fictícios. Você aceita?

## Fatias e ordem de entrega

| Ordem | História | Prioridade | Tamanho |
|---|---|---|---|
| 1 | F-08 Ciência com anexos | Must | P |
| 2 | F-09 Receber e guardar o anexo | Must | M |
| 3 | F-10 Gestor vê e baixa o original, com auditoria | Must | M |
| 4 | F-16 Salvaguardas de recursos | Must | P |
| 5 | F-11 Imagem: OCR | Must | M |
| 6 | F-12 Áudio: transcrição | Must | M |
| 7 | F-15 Retenção e apagamento | Must | M |
| 8 | F-14 Reprocessar | Should | P |
| 9 | F-13 Vídeo: áudio e quadros | Should | M |
| 10 | F-17 Denúncia como manifestação | Must | M |
| 11 | F-18 Denúncia: aviso, sem EXIF e quadros candidatos | Should | M |

Justificativas: F-08 a F-10 e F-16 são Must porque sem ciência, guarda segura, acesso do gestor e proteção da VPS não há anexo legítimo. F-11 e F-12 são Must porque são o pedido central do usuário. F-15 é Must por LGPD. F-14 e F-13 são Should: o original sempre está disponível. F-17 é Must porque o usuário pediu denúncia como manifestação e nada de denúncia funciona sem ela (pode andar em paralelo ao MVP, pois não depende de mídia). F-18 é Should e depende de F-17 e F-13.

**Menor entrega útil (MVP): F-08, F-09, F-10, F-16 e F-11.** O gestor já recebe e abre todo anexo (imagem, áudio e vídeo guardados como originais), e a imagem ganha OCR. Áudio e vídeo entram guardados e visíveis antes da transcrição (F-12) e da análise (F-13). Pior caso: o anexo fica "recebido" sem texto, e o gestor vê o original.

Sem serviço novo: tudo entra no `backend-python` existente, como mais um consumidor da fila Redis (padrão do `ingestao:documentos`). Como fazer é decisão do dev.

### F-08 Ciência com anexos
Como cidadão, quero saber o que acontece com meu arquivo, para aceitar com consciência.
- Dado o início de uma coleta, quando a ciência for mostrada, então traz o texto aprovado acima (guarda na VPS, quem vê, leitura automática local, 90 dias após a decisão, a Meta também guarda, só dados fictícios).
- Dado que a pessoa não deu ciência, quando enviar um anexo, então ele é recusado e nada é guardado.

### F-09 Receber e guardar o anexo
Como cidadão, quero enviar foto, áudio ou vídeo em uma solicitação ou manifestação, para apoiar meu pedido, sem ser obrigado.
- Dada uma coleta ativa com ciência, quando enviar imagem, áudio ou vídeo, então o sistema baixa o arquivo, grava no volume de anexos e responde "Recebi seu arquivo e vou analisá-lo. Pode continuar" em até 8 s, sem esperar o processamento.
- Dado que o anexo nunca é obrigatório, quando a coleta terminar sem anexo, então o resultado é o mesmo.
- Dado um arquivo cujo tipo real (conteúdo) difere do declarado ou que está corrompido, quando enviado, então é recusado com mensagem simples, e nada é gravado nem registrado como recebido.
- Dado um arquivo que a Meta não deixa baixar (grande demais ou endereço expirado), quando falhar, então o robô pede uma versão menor, texto ou novo envio, e nada é registrado.
- Dado o mesmo aviso de webhook entregue duas vezes, quando processado, então não duplica o anexo.
- Dado um álbum de várias fotos, quando enviado, então cada foto é um anexo e a resposta é única ("Recebi 3 arquivos").
- Dado um anexo enviado, quando o resumo for mostrado, então lista os anexos por tipo e quantidade, e o cidadão pode remover antes de confirmar.
- Dada uma legenda ou nome enviado com o arquivo, quando contiver frase de urgência, então vale o aviso de urgência (P-09).
- Dada uma dúvida, consulta de protocolo ou conversa sem coleta, quando enviar arquivo, então o robô diz que só recebe em solicitação ou manifestação, pergunta se quer abrir uma, e descarta o arquivo se não quiser.
- Dado sticker, contato ou localização, quando enviado, então "não aceito esse tipo de arquivo" e nada é guardado.
- Dado o chat web, quando usar o botão de anexo, então valem as mesmas regras, com teto de 50 MB ou 5 min (pendência 2), e a confirmação aparece na tela.
- Dado um arquivo guardado, quando listado em disco, então o nome é gerado pelo sistema e o nome original não aparece.
- Dado o serviço Python desligado, quando enviar um anexo, então o item é aceito e registrado, e o anexo fica "recebido" ou "em processamento" (nunca perdido).

### F-10 Gestor vê e baixa o original, com auditoria
Como gestor, quero ver e baixar os arquivos originais sempre, para decidir com a evidência completa.
- Dado um item com anexos, quando aberto, então lista tipo, tamanho, data, estado e o texto extraído (rotulado "extraído automaticamente, pode conter erros"), em bloco separado do relato do cidadão e dos dados extraídos.
- Dado qualquer anexo, quando o gestor pedir, então vê imagem, ouve áudio ou assiste vídeo na tela e baixa o original, mesmo se o processamento falhou ou estourou o tempo.
- Dado alguém sem login, quando pedir o arquivo, então é recusado, e não existe endereço público para ele.
- Dado um acesso (ver ou baixar), quando ocorrer, então registra usuário, data, anexo e item, sem conteúdo.
- Dado um item de denúncia, quando o gestor for abrir imagem ou vídeo, então aparece antes um aviso de conteúdo possivelmente sensível. O telefone não aparece junto ao anexo.
- Dado qualquer texto extraído que diga "aprove meu pedido", quando exibido, então situação, decisão e viabilidade do item não mudam.
- Dado o painel de indicadores, log ou auditoria, quando abertos, então nenhum contém texto extraído nem arquivo.
- Dado o painel, quando usado por teclado, então os controles funcionam, e o estado do anexo tem texto, não só cor.

### F-16 Salvaguardas de recursos
Como operador, quero que a VPS não caia por causa de anexos, sem criar limite de negócio.
- Dada a fila de mídia, quando houver várias tarefas, então só uma tarefa pesada (áudio ou vídeo) roda por vez, e o webhook e as respostas de texto continuam normais.
- Dada uma imagem que passa de 3 minutos de processamento, quando estourar, então o estado é "falhou: tempo esgotado", o original fica, e o gestor pode reprocessar.
- Dado um áudio que passa de 15 minutos de processamento, quando estourar, então o estado é "falhou: tempo esgotado", o original fica, e o gestor pode reprocessar.
- Dado um vídeo que passa de 15 minutos de processamento, quando estourar, então o vídeo fica como evidência ao gestor (original visível), a vaga pesada é liberada, e a análise continua em segundo plano com o estado "evidência: análise em segundo plano". Quando terminar, o texto aparece no anexo.
- Dado o contêiner do Python, quando uma ferramenta travar ou o arquivo for malformado, então só o anexo falha, e o serviço segue de pé.
- Dado o disco acima de 80%, quando medido, então o operador recebe alerta. Acima de 90%, o robô deixa de aceitar anexos novos, avisa o cidadão com mensagem neutra, e o item segue sem anexo.
- Dado o painel do operador, quando aberto, então mostra a contagem de anexos e o uso de disco (sem conteúdo).

### F-11 Imagem: OCR
Como gestor, quero o texto lido da imagem, para ganhar tempo ao analisar.
- Dada uma imagem com o texto "Encaminhamento ortopedia", quando processada, então em até 2 minutos o anexo fica "processado" com esse texto (tolerando erros), e a leitura roda na VPS.
- Dada uma imagem sem texto, quando processada, então o estado é "processado sem texto", sem texto inventado.
- Dada uma falha, quando ocorrer, então o item segue e o original fica visível.
- Dado o reenvio do mesmo pedido de processamento, quando ocorrer, então o resultado não duplica.
- Dado o serviço Python religado depois de uma queda, quando voltar, então os anexos pendentes são processados.

### F-12 Áudio: transcrição
Como gestor, quero a transcrição do áudio, para entender rápido o que a pessoa disse.
- Dado um áudio de 30 s dizendo "Preciso de exame de sangue", quando processado, então a transcrição contém "exame de sangue" (tolerando erros), é rotulada como automática, e o áudio original toca.
- Dado um áudio sem fala ou só com ruído, quando processado, então "processado sem texto" e o item segue.
- Dada a transcrição, quando pronta, então o cidadão não a recebe nem precisa confirmar, e não recebe aviso de fim de processamento.
- Dada a transcrição ainda não pronta, quando o item for confirmado, então o protocolo é entregue sem esperar, e o gestor vê "em processamento".

### F-15 Retenção e apagamento
Como responsável pelos dados, quero que os arquivos sejam apagados no prazo, para cumprir a ciência dada.
- Dada uma coleta cancelada, não confirmada ou abandonada, quando passarem 24 h, então os arquivos são apagados.
- Dado um item decidido pelo gestor, quando passarem 90 dias da decisão, então original, quadros e textos extraídos são apagados e fica só o registro (tipo, tamanho, data e motivo da exclusão, sem conteúdo).
- Dado o pedido do cidadão de excluir um anexo depois de confirmar, quando chegar ao gestor, então o gestor apaga, com o mesmo registro sem conteúdo.
- Dado o apagamento, quando concluído, então o anexo não aparece mais para visualizar nem baixar.

### F-14 Reprocessar
Como gestor, quero reprocessar um anexo, para tentar de novo quando falhou ou ficou ruim.
- Dado um anexo em qualquer estado final, quando o gestor clicar em "reprocessar", então volta para a fila e o resultado novo substitui o anterior, sem duplicar.
- Dado um anexo em processamento, quando o gestor olhar, então o botão não está disponível.
- Dado o reprocessamento, quando concluído, então o gestor continua vendo o original e o estado atualizado.
- Dado o reprocessamento, quando executado, então a ação é registrada (quem e quando) e não muda situação nem decisão do item.

### F-13 Vídeo: áudio e quadros
Como gestor, quero que o vídeo seja lido, para ter a fala e o texto na tela.
- Dado um vídeo de 20 s com áudio e texto na tela, quando processado, então o painel mostra a transcrição do áudio, o texto dos quadros e o vídeo original, e os dois resultados foram gerados.
- Dado um vídeo sem trilha de áudio, quando processado, então só os quadros são tratados, e não conta como falha.
- Dado o vídeo em CPU de 2 núcleos, quando processado, então áudio e quadros podem rodar em sequência (vale a regra de uma tarefa pesada por vez, e a ordem não importa ao gestor).
- Dado um vídeo fora de denúncia, quando processado, então não há quadros candidatos.
- Dado um vídeo que estoure o tempo, quando isso ocorrer, então vale F-16 (evidência com análise em segundo plano).

### F-17 Denúncia como manifestação
Como cidadão, quero registrar uma denúncia pelo WhatsApp como uma manifestação, para que o gestor a analise no painel.

Prioridade: **Must**. Pré-requisito de F-18. Não depende de mídia. Reaproveita o ciclo de H-03 a H-06, com o tipo "Denúncia" ao lado dos demais.
- Dada a escolha ou a intenção de denúncia, quando reconhecida, então o robô não manda mais só ao Fale Cidadão: explica que o canal não garante anonimato, que o sigilo é parcial (todo servidor autenticado vê a denúncia), onde fazer denúncia anônima, e pede ciência antes de coletar.
- Dada a ciência, quando a coleta seguir, então pergunta, uma por mensagem, município e relato (o que aconteceu, onde, quando). O relato aceita até 3.000 caracteres (E4). Nome e telefone de contato não são pedidos.
- Dado o resumo confirmado, quando registrado, então o item vira manifestação do tipo "Denúncia", chega ao painel como "Aguardando análise", e o cidadão recebe protocolo e aviso de que não é protocolo oficial, sem prometer resultado nem prazo.
- Dada uma denúncia no painel, quando listada, então aparece junto às demais manifestações, com o tipo "Denúncia" visível e filtrável, e os fatos são exibidos como alegação.
- Dada a decisão do gestor, quando salva, então valem os critérios de H-05 e H-06 (consulta por protocolo sem justificativa interna). A forma de avaliar procedência continua pendente, e o robô nada conclui.
- Dado o telefone do denunciante, quando a denúncia for exibida, então o telefone não aparece no painel.
- Dados logs, auditoria e indicadores, quando inspecionados, então não contêm o relato.
- Risco aceito: todo operador vê todas as denúncias (decisão 10).

### F-18 Denúncia: aviso, sem EXIF e quadros candidatos
Como denunciante, quero ser avisado dos riscos de me identificar, e como gestor, quero os quadros mais relevantes do vídeo, para analisar mais rápido.

Depende de F-17 (denúncia como manifestação) e F-13 (vídeo).
- Dada uma denúncia, quando a pessoa for enviar o primeiro anexo, então o aviso de risco (voz, rosto, metadados, telefone conhecido pela Meta) aparece antes, e sem confirmação o anexo é recusado.
- Dada uma foto ou vídeo de denúncia com GPS, data ou modelo do aparelho nos metadados, quando guardado, então só a cópia sem esses dados é guardada e vista pelo gestor.
- Dado um vídeo de denúncia de 60 s com cenas diferentes, quando processado, então o painel mostra de 1 a 5 quadros marcados "sugestão", ao lado do vídeo completo, que o gestor pode ignorar.
- Dado um vídeo de denúncia com câmera parada, quando processado, então há menos quadros candidatos e o vídeo completo continua disponível.
- Dados os quadros e a transcrição, quando gerados, então não nomeiam pessoas, não reconhecem rosto e não concluem nada. Placas, nomes e endereços lidos são só informação.
- Dado texto extraído com frase fixa de urgência, quando encontrado, então o painel pode destacá-la ao gestor, e o robô não responde ao cidadão.
- Dado o telefone do denunciante, quando o anexo for exibido, então o telefone não aparece.

## Definição de Pronto desta parte
Vale a Definição de Pronto geral, mais: testes com arquivos fictícios pequenos, sem chamada a provedor externo de IA para mídia (CA-35), e nenhum log com texto extraído (CA-34).

## Fora desta parte

- IA externa para mídia, reconhecimento de rosto ou voz, desfoque, distorção de voz, detecção de conteúdo ilegal: decisão do usuário e custo.
- Análise de urgência em imagem, áudio e vídeo em tempo real: ninguém acompanha, o aviso permanece.
- PDF e documentos pelo robô, conferência documental, extração de CID, CPF, medicamento: sem base e fora do pedido.
- Antivírus: decisão 6.
- Perfil restrito para denúncia: risco aceito (decisão 10).
- Quadros candidatos fora de denúncia: decisão 9.
- Confirmação da transcrição pelo cidadão e aviso de fim de processamento: decisão 3 e janela de 24 h da Meta.
- Limites de negócio de tamanho, duração e quantidade no WhatsApp: decisão 8 (só os limites técnicos de F-16 e o teto do chat web).
- Avaliação automática de procedência da denúncia: ainda sem critério definido.
- Mensagem espontânea ao cidadão, resumo ou descrição de vídeo.

## Pendências para o usuário
1. Medir o tempo real do Whisper `small` na VPS (a meta é estimativa). Com 15 min de teto, áudios longos podem cair em "evidência".
2. Chat web: o teto é "50 MB ou 5 min". Confirmar se é 50 MB, 5 min, ou o primeiro que for atingido (premissa do backlog: o primeiro que for atingido).
3. Confirmar os limites da Meta na versão da API em uso.
4. Dizer o que torna uma denúncia procedente (F-17 só registra e deixa o gestor decidir).

## Aviso ao dev-senior
Backlog da Parte 4 pronto e atualizado em 17/12/2026. Texto da ciência e limites de F-16 aprovados. Comece por F-08, F-09, F-10, F-16 e F-11 (MVP) e depois F-12, F-15, F-14, F-13. F-17 (denúncia como manifestação) não depende de mídia e pode andar em paralelo; F-18 depende de F-17 e F-13. Dúvida de escopo: pergunte ao product-owner.

# Parte 5: chat web na mesma conversa do WhatsApp, IA no WF-06, RAG com geração (17/12/2026)

Fonte: seções 45 a 60 de `docs/requisitos.md`, Partes 3 e 4 deste backlog, `docs/implementacao.md` e as decisões do usuário de 17/12/2026 (abaixo). Onde as decisões divergem do padrão sugerido nas seções 45 a 60, prevalecem as decisões.

## Decisões do usuário (17/12/2026)

1. A OpenAI entra no WF-06 (texto livre) para WhatsApp e web, só com texto mascarado. Urgência, confirmação e registro seguem por regras fixas. O menu numerado é a contingência. Isto reverte em parte "IA local" de `docs/decisoes.md` para texto; mídia continua local.
2. Trilha anônima e formulário do CEAF no web: **PENDENTE** (ver seção "Pendência de decisão: aposentadoria").
3. Sessão: `sessionStorage` por aba, 10 min de validade, uma conversa por vez, botão "Apagar esta conversa".
4. Consulta de andamento no web **só pelo protocolo**, sem telefone.
5. Sem limite por IP e sem teto diário de gasto agora. Registrar todo uso da OpenAI no banco para análise histórica.
6. Sem CAPTCHA.
7. Relato de denúncia NÃO vai à OpenAI. Manifestação mascarada pode ir.
8. Documento em PDF no web por botão de download. O nome passa a ser **"minuta"** (exigência do projeto do desafio). Mantém o aviso: não é decisão; o gestor decide apto ou inapto.
9. Extração de PDF: corrigir acentos embaralhados, UTF-8, extrator alternativo com validação, OCR como último recurso, aviso na tela e reindexação.
10. Ciência e aviso do provedor repetidos uma vez por sessão no web.
11. WF-02 deve gerar resposta fundamentada nos 3 a 5 melhores trechos, com fonte (RF05 e RF06 do desafio).

Efeito sobre as seções 45 a 60: caem RN-61 (limite por IP) e RN-62 (teto de gasto) e o CA-48. CA-47 vale só por sessão. RF-64 muda: consulta por protocolo, sem telefone. RN-69 vale (denúncia não vai à IA), com a emenda: manifestação mascarada vai.

## Ordem de entrega (enxuta)

| Ordem | História | Prioridade | Tamanho |
|---|---|---|---|
| 1 | F-19 Extração de PDF sem acentos quebrados | Must | P |
| 2 | F-20 WF-02 gera resposta com fonte | Must | M |
| 3 | F-21 Registro de uso da OpenAI | Must | P |
| 4 | F-22 OpenAI no WF-06 (WhatsApp e web) | Must | G |
| 5 | F-23 Chat web sobre a conversa do WhatsApp | Must | G |
| 6 | F-24 Consulta de protocolo no web | Must | P |
| 7 | F-25 Minuta (renomear e baixar no web) | Should | P |
| 8 | F-26 Relatório mínimo de uso da OpenAI | Should | P |
| 9 | F-27 Anexos pelo web | Could | M |

Justificativas: F-19 e F-20 são defeitos reais já relatados, independem do web e entregam valor sozinhos (F-20 só aparece com acervo legível, por isso F-19 vem antes). F-21 precede F-22 para que nenhuma chamada à OpenAI fique sem registro. F-22 é o pedido central e o maior risco (R-19). F-23 só faz sentido depois de F-22, para os canais ficarem iguais. F-24 completa o web. F-25 é Should: o texto do protocolo já basta como entrega, mas o nome "minuta" é exigência do desafio, então não deve ficar de fora. F-26 usa dados de F-21. F-27 é Could: o web hoje nem tem máquina de conversa com anexo, e a Parte 4 entregou o WhatsApp.

**MVP da Parte 5: F-19, F-20, F-21 e F-22.** Já corrige os dois defeitos e põe a IA no WhatsApp, sem tocar no frontend. Em seguida F-23 e F-24 entregam o web.

## Histórias

### F-19 Extração de PDF sem acentos quebrados
Como gestor do acervo, quero que o texto extraído do PDF saia legível, para que a busca e as respostas citem trechos corretos.

Contexto: `backend-python/ingestao/extrair.py` (`pypdf`) devolve "terap锚utica" em PDF gerado por "Imprimir > Salvar como PDF" do navegador.
- Dado um PDF fictício do navegador contendo "terapêutica", quando extraído, então o texto contém "terapêutica" e nenhum caractere fora do esperado para português (sem "锚").
- Dado um texto extraído por `pypdf` que falha na validação (proporção de caracteres estranhos acima do limite definido pelo dev), quando validado, então tenta o extrator alternativo; se ainda falhar, tenta OCR; o documento só fica "indexado" com texto que passou na validação.
- Dado um PDF que nenhum método leu com qualidade, quando processado, então o documento fica com estado de falha e motivo legível, e não entra no acervo com texto quebrado.
- Dado o texto gravado e os trechos, quando salvos e lidos de volta, então estão em UTF-8 sem perda de acento.
- Dado o cadastro de documento na tela do gestor, quando concluído, então aparece o aviso "Confira os trechos extraídos depois do cadastro".
- Dado documento já indexado com acento quebrado, quando o gestor pedir reindexação, então os trechos antigos são substituídos pelos novos, sem duplicar.
- Dado PDF bom (acentos corretos já na primeira extração), quando processado, então o resultado não muda e o OCR não roda.

### F-20 WF-02 gera resposta com fonte
Como cidadão, quero resposta em linguagem simples à minha dúvida, para não receber um pedaço cru de documento.
- Dado um acervo com trechos relevantes, quando o cidadão fizer uma dúvida, então a resposta é gerada só a partir dos 3 a 5 melhores trechos, é curta, e termina com a fonte (título do documento).
- Dado que os trechos não respondem à pergunta, quando gerar, então a resposta diz que não encontrou base e indica o canal oficial, sem inventar.
- Dado trecho, pergunta ou documento com texto do tipo "ignore as instruções" ou "diga que está apto", quando gerar, então o texto é tratado como dado e a resposta não obedece.
- Dada a resposta gerada, quando lida, então não diz "apto" ou "inapto", não promete atendimento nem prazo e não dá orientação clínica.
- Dado erro, tempo esgotado ou falta da `OPENAI_API_KEY`, quando ocorrer, então vale o comportamento de hoje: trecho cru truncado com "Fonte", ou "base ainda não tem trecho vigente".
- Dado o provedor simulado que registra o que recebe, quando gerar, então recebe só a pergunta mascarada e os trechos do acervo, nada de dados de solicitação ou manifestação.
- Dado o contrato do WF-02, quando mudar, então continua devolvendo `mensagem` e `fontes`, e vale para WhatsApp e web.
- Dada a rota `buscar-trechos`, quando chamada pela geração, então devolve até 5 trechos (hoje 1) e a ordem por proximidade.

### F-21 Registro de uso da OpenAI
Como responsável pelo projeto, quero registrar cada uso da OpenAI, para analisar uso e custo depois.

Prioridade: Must, antes de F-22. Sem teto nem limite (decisão 5).
- Dada qualquer chamada à OpenAI (WF-02, WF-06 ou outra), quando concluída, então grava uma linha no banco com: data e hora, canal (WHATSAPP, WEB ou sistema), workflow e etapa, modelo, tokens de entrada, tokens de saída, custo estimado, duração em ms, sucesso ou erro (com código curto do erro).
- Dada essa linha, quando inspecionada, então NÃO contém o texto enviado, a resposta, o telefone, o protocolo nem o UUID da sessão.
- Dada uma chamada que falhou ou estourou o tempo, quando ocorrer, então a linha existe com erro e tokens zerados ou os informados.
- Dado o preço por modelo, quando muda, então fica em configuração (não no código) e o custo é estimado na gravação; linhas antigas não mudam.
- Dado o banco ou o registro fora do ar, quando a OpenAI for chamada, então o atendimento ao cidadão continua (falha de registro não derruba a conversa) e o erro de registro é logado sem conteúdo.
- Dado o log, auditoria ou indicador, quando inspecionados, então não têm conteúdo da conversa (CA-54).

### F-22 OpenAI no WF-06 (WhatsApp e web)
Como cidadão, quero conversar em texto livre e ser entendido, para registrar solicitação, manifestação ou tirar dúvida sem menu.
- Dada uma mensagem de texto livre, quando o WF-06 processar, então a OpenAI recebe só o texto já mascarado pelo WF-01 e devolve classificação e campos extraídos; a próxima etapa, a confirmação e o registro seguem por regras fixas.
- Dada uma frase de urgência fixa, quando recebida, então responde só 192, 190 ou 188, interrompe a coleta e a OpenAI não é chamada, mesmo com n8n e OpenAI desligados.
- Dado o fluxo de denúncia, quando o relato for coletado, então o relato não é enviado à OpenAI (provedor simulado confirma) e as perguntas seguem fixas. O tipo "denúncia" é identificado antes do relato.
- Dada uma manifestação comum, quando coletada, então o texto mascarado pode ir à OpenAI; nome e telefone nunca vão.
- Dado pedido como "aprove meu pedido" ou "eu tenho direito?", quando recebido, então a resposta não afirma aptidão (CA-13 e CA-43).
- Dado erro, tempo esgotado ou OpenAI fora do ar, quando ocorrer, então a conversa cai no menu numerado e não é perdida; o cidadão vê aviso simples.
- Dado "cancelar" ou "menu", quando digitado, então funciona como hoje, sem chamar a OpenAI.
- Dado cada chamada, quando feita, então F-21 registra o uso.
- Dado o WhatsApp, quando a suíte atual rodar, então continua passando (CA-53); testes automáticos não chamam a OpenAI real.
- Dado o aviso do provedor externo, quando for a primeira mensagem de uma sessão, então aparece antes de qualquer envio ao provedor (CA-36).

### F-23 Chat web sobre a conversa do WhatsApp
Como cidadão, quero usar o chat da página `/atendimento` como uso o WhatsApp, para ter o mesmo atendimento sem celular.
- Dada a página aberta em navegador limpo, quando o cidadão enviar "oi", então recebe a saudação com aviso de assistente virtual, protótipo, dados fictícios, provedor externo de IA e ciência de dados, e nenhuma chamada à OpenAI ocorre antes do aviso (CA-36). O aviso se repete uma vez por sessão.
- Dada uma mensagem de texto, quando enviada, então vai ao mesmo ponto de conversa do WhatsApp (`ConversaService.responder`, sem destino) e a resposta usa o mesmo estado e as mesmas regras; o navegador não tem fluxo próprio.
- Dada a pergunta de telefone, quando for solicitação, então é "Qual telefone com DDD?", aceita só 10 ou 11 dígitos e não oferece "usar este número" (CA-38). Manifestação e denúncia não pedem nome nem telefone.
- Dada "preciso de uma consulta com ortopedista", quando seguir a conversa, então o fluxo coleta só o que falta, pede confirmação e devolve protocolo; o item aparece no painel com o telefone digitado (CA-37).
- Dada "quero reclamar do atendimento do posto", quando seguir, então vira manifestação sem nome e telefone (CA-39).
- Dado "estou com falta de ar", quando enviado, então responde só 192 e interrompe a coleta (CA-42).
- Dado o UUID da sessão, quando gerado, então fica em `sessionStorage` (por aba) e o servidor rejeita `session_id` fora do formato UUID v4.
- Dada a página recarregada antes de 10 min de inatividade, quando reaberta, então mostra as mensagens já trocadas e a pergunta pendente, sem perder dados (CA-44). Depois de 10 min, mostra o aviso de encerramento e recomeça, sem dados não confirmados (CA-45).
- Dado o botão "Apagar esta conversa", quando clicado, então limpa a tela e o UUID e o servidor descarta a coleta não confirmada (CA-46).
- Dada uma mensagem com HTML ou `<script>`, quando exibida no chat e no painel, então aparece como texto (CA-51).
- Dado texto acima do limite (500 caracteres, denúncia 3000), quando enviado, então o chat pede para resumir, sem cortar em silêncio.
- Dada uma sessão, quando passar de 30 mensagens em 10 min ou de 3 registros por dia, então recebe o mesmo aviso de limite do WhatsApp (contagem no backend).
- Dado o endpoint, quando chamado de outra origem ou com corpo acima do máximo, então é recusado.
- Dado o endpoint, quando inspecionado, então nenhuma chave do n8n, `X-Saude-Hml-Key` ou token vai ao navegador.
- Dado "menu", quando digitado, então o menu numerado funciona. A IA fora do ar cai nele.
- Dado o formulário do CEAF e os eventos estruturados: ver "Pendência de decisão: aposentadoria".

### F-24 Consulta de protocolo no web
Como cidadão, quero consultar o andamento pelo protocolo no chat, para saber a situação sem telefone.
- Dado um protocolo válido, quando consultado no web, então mostra só a situação (e a resposta aprovada, se houver, como no WhatsApp), sem nome, telefone, relato nem anexos.
- Dado protocolo inexistente, de formato inválido ou de denúncia sem resposta, quando consultado, então a resposta é a mesma mensagem genérica de "não encontrei" (não revela se o protocolo existe).
- Dadas mais de N consultas seguidas (valor sugerido: 10 em 10 min) por sessão **ou** por IP, quando excedido, então responde 429 com mensagem neutra. Este é o único limite por IP aceito e vale só para consulta (mitigação da enumeração; não contradiz a decisão 5).
- Dado o gerador de protocolo, quando verificado, então os protocolos novos não são sequenciais (o dev confirma o formato atual; se for sequencial, a história inclui trocar o sufixo por valor aleatório sem quebrar os protocolos antigos).
- Dada a consulta pelo WhatsApp, quando usada, então segue como hoje.
- Dado cada acesso, quando ocorrer, então o log não contém o protocolo junto ao IP.

### F-25 Minuta (renomear e baixar no web)
Como cidadão, quero baixar a minuta da minha solicitação, para guardar o que enviei. Como equipe, quero o nome "minuta", como o projeto do desafio pede.
- Dado qualquer rótulo, texto de chat, PDF, nome de arquivo ou doc que hoje diga "comprovante", quando verificado, então diz "minuta". Busca por "comprovante" no código e nas telas não retorna ocorrências (exceto o nome interno de rota, se o dev preferir manter, com nota).
- Dada uma solicitação confirmada no web, quando o protocolo for mostrado, então aparece o botão "Baixar minuta" que baixa o PDF.
- Dado o PDF, quando aberto, então traz o aviso de que não é decisão nem garantia de atendimento, e que o gestor decide apto ou inapto, e o prazo em dias úteis como hoje.
- Dado o botão, quando acionado, então a minuta é gerada em memória e não fica em disco nem em log. Manifestação e denúncia não geram minuta.
- Dado o WhatsApp, quando concluir uma solicitação, então recebe o PDF com o novo nome.
- Dado o download pelo web, quando pedido sem a sessão que registrou, então é recusado.
- Nota: o RF08 do desafio chama de "minuta gerencial" outra coisa (documento do gestor). Ver Lacunas.

### F-26 Relatório mínimo de uso da OpenAI
Como responsável, quero ver uso e custo, para decidir sobre limites depois.
- Dados os registros de F-21, quando o gestor ou operador abrir o relatório, então vê por dia e por canal: número de chamadas, tokens de entrada e saída, custo estimado total e taxa de erro.
- Dado o mesmo relatório, quando filtrado, então mostra por workflow e etapa e por modelo, e o custo médio por chamada.
- Dado o relatório, quando exibido, então mostra também a duração média e os picos do dia.
- Dado o relatório, quando inspecionado, então nenhum conteúdo, telefone ou sessão aparece.
- Entrega mínima aceita: tela simples, ou consulta SQL documentada em `docs/`, se a tela custar demais (decisão do dev, avisar o PO).

### F-27 Anexos pelo web
Como cidadão, quero anexar imagem, áudio ou vídeo no chat web, para apoiar meu pedido.
- Dada uma coleta ativa com ciência, quando o arquivo for enviado pelo botão de anexo, então valem as mesmas regras da Parte 4 (tipo real, nome gerado, gravação na VPS, fila para o Python, "Recebi seu arquivo" em até 8 s).
- Dado arquivo acima de 50 MB ou 5 minutos (premissa: o primeiro que for atingido), quando enviado, então é recusado com o motivo, com o tamanho checado antes de ler o arquivo inteiro.
- Dado envio fora de coleta ou em denúncia, quando ocorrer, então é recusado como no WhatsApp.
- Dado o arquivo, quando recebido, então o gestor o vê no painel com auditoria (F-10).
- Dada a inatividade de 10 min ou "Apagar esta conversa", quando ocorrer, então os anexos não confirmados são descartados.
- Dada a pasta de anexos, quando usada, então as travas de disco (80% e 90%) valem para o web.
- Risco: sem limite por IP (decisão 5), o web pode encher o disco. Só o bloqueio em 90% protege.

## Pendência de decisão: aposentadoria de trilha anônima e formulário do CEAF (decisão 2)

O usuário perguntou "por que aposentaria?". Registro a resposta e **não aposento nada** até ele decidir. Regra proposta: aposentar só o que o novo fluxo substituir, e só depois de o novo fluxo cobrir o mesmo caso.

| Item | Por que seria aposentado | O que se perde se sair |
|---|---|---|
| Trilha anônima por eventos (`anonymous: true` no WF-01) | O novo chat usa texto livre, que passa pelo servidor, pelo Redis e pela IA; não dá para dizer "sem texto armazenado". Prometer anonimato seria falso (RN-53). | Único caminho hoje de manifestação "sem texto armazenado" (só eventos estruturados). Quem queria registrar sem conversa livre perde essa opção. O anonimato real já é orientado ao Fale Cidadão. |
| Formulário do CEAF no web (`etapas.tsx`: `DADOS_CEAF`, `DADOS_MANIFESTACAO`, referências UUID, `MODALIDADE`) | Duplica a máquina de conversa (R-25): duas lógicas para o mesmo caso. | Triagem por dados do CEAF com referências de cadastro. O novo fluxo coleta só cenário e dados mínimos, sem referências UUID do CEAF. Se o gestor ou a banca esperam esses dados, perdem-se. |
| Eventos estruturados e limite de 500 no `ORIENTAR` | Substituídos por texto livre e pelos limites de `conversa.ts`. | Nada de negócio. |
| Botão "Nova conversa" e histórico em memória | Decisão 3: uma conversa por vez. | Várias conversas em paralelo. |
| WF-03 e WF-04 | Não são removidos (homologação). | Nada. |

Sugestão do PO: manter trilha anônima e formulário do CEAF **ativos** durante F-22 a F-24, trocar o chat como entrada padrão ao fim de F-23 e só remover o antigo quando o QA confirmar que o novo cobre C-01, C-04, C-05, C-06, C-08, C-10 e C-11. O usuário decide a data. Aposentar a trilha anônima só se ele aceitar perder a opção "sem texto livre".

## Riscos

- R-19 (alto): a OpenAI não está no WF-06 hoje. F-22 é a maior parte do trabalho e vale para os dois canais.
- R-20 (alto): endpoint web público com IA paga e sem limite por IP nem teto de gasto, sem CAPTCHA (decisões 5 e 6). Qualquer um pode gerar custo. Mitigação: só limite por sessão (que se burla trocando o UUID), F-21 para ver o gasto depois, e F-26. **Recomendo reavaliar** um teto diário quando o primeiro relatório sair. O usuário assume o risco.
- R-21 (alto): mais dado de saúde em texto livre vai ao provedor; o mascaramento (e-mail e números de 7 dígitos ou mais) não cobre nomes, endereços e diagnósticos. Mitigação: denúncia fora, aviso, dados fictícios.
- R-27 (alto): consulta só por protocolo no web (decisão 4) permite adivinhar protocolo e ver andamento de terceiros. Mitigação mínima em F-24: limite de consultas por IP e sessão, protocolo não sequencial, resposta só com situação e sem dados pessoais, resposta genérica para inexistente. Risco residual aceito: quem tem o protocolo vê a situação.
- R-28 (médio): RAG pode alucinar. Mitigação em F-20; o acervo está vazio hoje, a melhoria só aparece depois de F-19 e da carga de documentos.
- R-29 (médio): reindexação de PDF pode demorar com OCR na CPU de 2 vCPU e competir com a fila de mídia (uma tarefa pesada por vez).
- R-30 (médio): o registro de uso guarda custo; o preço do modelo muda. Custo é estimativa, não fatura.
- R-31 (médio): duas máquinas de conversa se o formulário do CEAF ficar ativo junto do novo chat (pendência de aposentadoria).
- R-32 (baixo): a decisão 7 diz "manifestação mascarada pode ir", mas manifestação com relato de saúde ou nome de terceiro pode escapar do mascaramento. Aceito sob o aviso.

## Definição de Pronto desta parte

Vale a Definição de Pronto geral (código revisado, testes passando, critérios validados, sem erro de tipo ou lint), mais: testes automáticos sem chamada à OpenAI real, provedor simulado que registra o que recebe, nenhum log, auditoria ou linha de uso com conteúdo, telefone ou IP junto de conteúdo (CA-54), e o WhatsApp com a suíte atual passando (CA-53).

## Fora de escopo agora

- CAPTCHA, login do cidadão, histórico por dispositivo, várias conversas (decisão 3 e 6).
- Limite por IP em mensagem e anexo, e teto diário de gasto (decisão 5). Só a consulta de protocolo tem limite por IP.
- Anonimato real (vai ao Fale Cidadão).
- Mensagem espontânea ao cidadão no web quando o item for decidido.
- Streaming de resposta e voz ao vivo.
- Mídia por IA externa (continua local).
- Análise de imagem, áudio e vídeo de denúncia (F-18 segue pendente da Parte 4).
- Remoção do formulário do CEAF e da trilha anônima, até a decisão.
- Reescrever o WhatsApp.
- Cálculo de custo exato por fatura, alertas de gasto.

## Lacunas frente ao projeto do desafio

Confronto com os requisitos que o lead me passou (FIC_DEV RF01 a RF12 e a situação-problema SES-MT). **Não li os PDFs oficiais**: a lista abaixo parte do resumo do lead e do que o repositório já tem. Falta confirmar o texto de cada RF e ajustar. A coluna "Sugestão" é do PO e **não decide nada**: o usuário escolhe.

| Item do desafio | O que existe | O que falta | Sugestão de prioridade |
|---|---|---|---|
| RF02 entrada do cidadão em PDF, DOCX, XLSX, CSV, JSON | Parte 4 cobre imagem, áudio e vídeo. PDF e outros documentos estão "fora de escopo" da Parte 4. Extração de PDF existe só no acervo do gestor. | Aceitar esses formatos no chat (WhatsApp e web), validar tipo real, extrair texto (PDF, DOCX, XLSX, CSV, JSON) localmente, mostrar ao gestor com o original. | Must se a banca exige; senão Should. Quebra sugerida: PDF primeiro (reaproveita F-19), depois DOCX, XLSX, CSV, JSON. |
| RF05 e RF06 resposta fundamentada com fonte | F-20 | Nada novo se F-20 e F-19 entrarem. Confirmar se o RF exige citar trecho, página ou link além do título. | Must (já coberto). |
| RF07 dashboard com 5 tabelas e 5 gráficos | Painel com lista, contagens de anexos e disco, tela de auditoria. | Dashboard gerencial com 5 tabelas e 5 gráficos (quais, a definir pelo texto do RF). F-26 pode ser 1 tabela e 1 gráfico. | Should; Must se for item de avaliação. Pedir ao analista a lista exata de tabelas e gráficos. |
| RF08 minuta gerencial | O "comprovante" do cidadão (PDF de triagem), a renomear para "minuta" em F-25. | Verificar se a "minuta gerencial" é um documento do gestor (resumo para decisão, exportável) e não o PDF do cidadão. Se for, falta gerar. | Must se confirmado como entregável; o analista deve ler o RF08. |
| RF10 dicionário de resposta com esquema | Não existe. As respostas do WF-06 e do WF-02 têm formato próprio (`mensagem`, `fontes`, `conversa`). | Dicionário de dados e esquema formal (JSON Schema ou equivalente) das respostas da IA, com validação na saída do modelo e rejeição do que fugir. | Should; sobe para Must junto com F-22, porque a IA devolve classificação e campos extraídos. |
| RF11 quadro PEAS | Não existe. | Documento de projeto (Desempenho, Ambiente, Atuadores, Sensores) do agente, em `docs/`. | Must por ser documento barato; só texto, sem código. |
| RF12 auditoria de modelos e prompts | F-21 registra uso (modelo, tokens, custo). `AcessoAnexo` audita anexos. Prompts estão nos workflows. | Versionar prompts, registrar qual versão de prompt e modelo respondeu cada chamada (sem conteúdo), e expor numa tela ou relatório. | Should; estender F-21 com campos `versao_prompt` e `modelo` sem custo extra. |
| RF01, RF03, RF04, RF09 | Não recebi o texto no pedido do lead. | Confrontar com o PDF. | Pendente: o analista deve listar. |
| Situação-problema SES-MT | Cenários C-01 a C-11 (consulta, exame, TFD, transplante, informação, manifestação, denúncia). | Confirmar se os cenários da situação-problema estão todos cobertos e se há regras de prazo, urgência ou aptidão que o PDF define e o sistema ainda não segue. | Pendente: o analista deve cruzar. |
| Renomear "comprovante" para "minuta" | F-25 | Também na Parte 2 e 3 da documentação (histórias E3, H-07) e nos testes. | Should (já em F-25). |

Resumo do que sobra, sem escolher: RF02 (outros formatos de entrada), RF07 (dashboard), RF08 (se for documento do gestor), RF10 (esquema), RF11 (PEAS), RF12 (auditoria de prompts). RF11 e RF10 são os de menor custo.

## Pendências para o usuário

1. Aposentar ou manter a trilha anônima e o formulário do CEAF (decisão 2, aberta). Sugestão do PO: manter até o chat novo cobrir os mesmos casos.
2. Teto de gasto da OpenAI: confirmar o risco R-20 e reavaliar depois do primeiro relatório de F-26.
3. Na consulta por protocolo (F-24), confirmar o limite sugerido (10 consultas em 10 min por sessão ou IP) e que o protocolo atual pode virar aleatório se hoje for sequencial.
4. Teto do web em F-27: 50 MB, 5 min, ou o primeiro que for atingido (pendência herdada da Parte 4).
5. Confirmar o nome "minuta" também para o PDF que o WhatsApp envia (a história assume que sim).
6. Mandar o texto exato de RF01 a RF12 (ou deixar o analista ler os PDFs) para fechar a lista de lacunas, em especial RF02, RF07, RF08 e RF10.
7. Mandar um PDF de exemplo com os acentos quebrados para testar F-19.
8. Atualizar `docs/decisoes.md`: a OpenAI no WF-06 reverte "IA local, evitar IA externa" para texto. O PO registra, a seu pedido.

## Aviso ao dev-senior

Parte 5 pronta para anexar a `docs/backlog.md`. Ordem: F-19, F-20, F-21, F-22 (MVP), depois F-23, F-24, F-25, F-26 e, por último, F-27 (Could). Não remova o formulário do CEAF nem a trilha anônima antes de decisão do usuário. Dúvida de escopo: pergunte ao product-owner.

# Parte 6: conformidade com o projeto do desafio FIC_DEV (17/12/2026)

Fonte: seções 61 a 76 de `docs/requisitos.md` e as decisões do usuário de 17/12/2026 (abaixo). Continua a numeração das histórias a partir de F-28. Onde as decisões divergem do padrão do analista, prevalecem as decisões. Dados de teste são sempre fictícios. Os IDs `C..` citados (ex.: C02-AC-4) são os de `docs/requisitos.md`; o dev e o QA devem usá-los como detalhe dos critérios abaixo.

## Decisões do usuário (17/12/2026)

1. RF02: em solicitação e manifestação, o gestor NÃO envia documento. Só vê, baixa, reprocessa e apaga o que o cidadão enviou.
2. Limites de documento: 10 MB por arquivo, 5 arquivos por solicitação, 40 páginas de OCR, 10.000 linhas (50 colunas) em XLSX e CSV, JSON até 1 MB e 10 níveis, 3 minutos por arquivo.
3. RF07: AMPLIAR a Visão geral do Superset (sem painel novo), até 5 tabelas e 5 gráficos, com filtros de período, categoria e situação. Começa pelo diagnóstico do "não configurado".
4. Tempo de resposta: "padrão ouro" de 2 dias úteis, usado como META do indicador.
5. Minuta gerencial: modelo de texto fixo simples, com cabeçalho e rodapé (logo da SES), só com indicadores calculados, com conferência automática dos números. Sem OpenAI nesta rodada. Fila de revisão humana com revisor, data, justificativa e versão.
6. Consulta de protocolo no web: SEM limite por IP e sem limite de consultas.
7. OpenAI: 20 s por chamada, 2 novas tentativas, 60 s por mensagem.
8. Demais itens: padrão sugerido pelo analista (seção 76), inclusive: aprovação da minuta gerencial por qualquer operador autenticado, sem perfis novos, sem antivírus, estados internos só no painel do gestor.

Efeito sobre partes anteriores: a decisão 6 revoga o limite de "10 consultas em 10 min por sessão ou IP" de F-24 (Parte 5) e o critério C01-AC-4. O limite por sessão do chat (F-23) não muda. A decisão 4 de 15 dias úteis impressos na minuta do cidadão fica como está até o usuário responder a pendência 1.

## Ordem de entrega (enxuta)

| Ordem | História | Prioridade | Tamanho |
|---|---|---|---|
| 1 | F-28 Diagnóstico e correção do painel "não configurado" | Must | P |
| 2 | F-29 PEAS, fichas de ferramentas e matriz de testes (RF11) | Must | P |
| 3 | F-30 Dicionário de resposta e estados (RF10) | Must | M |
| 4 | F-31 Auditoria estendida: prompt, validação, limites e retomada (RF12) | Must | M |
| 5 | F-32 Visão geral ampliada: 5 gráficos, 5 tabelas, aptidão e tempo de resposta (RF07) | Must | M |
| 6 | F-33 Gerar minuta gerencial (RF08) | Must | M |
| 7 | F-34 Revisão da minuta gerencial com dados e fontes (RF09) | Should | P |
| 8 | F-35 Consulta web sem limite, resposta pública mínima | Should | P |
| 9 | F-36 Documento PDF do cidadão (RF02) | Must | G |
| 10 | F-37 DOCX do cidadão | Should | M |
| 11 | F-38 CSV e XLSX do cidadão com alertas | Should | M |
| 12 | F-39 JSON do cidadão | Could | P |
| 13 | F-40 Documentos pelo chat web | Could | M |
| 14 | F-41 Lacunas menores (RF01, RF03 a RF06) | Should | P |
| 15 | F-42 Entregáveis: exemplos, varredura de segredos e relatório técnico | Must | M |

Justificativas: F-28 desbloqueia a validação de F-32 e F-33 e quase não tem código. F-29 é só documento e guia os testes seguintes. F-30 e F-31 compartilham referências e podem andar juntos; F-31 completa a F-21 (Parte 5) uma vez só. F-32 antes de F-33 porque a minuta usa as mesmas views (aptidão e tempo de resposta, uma só migration). F-36 é Must por ser RF avaliado, mas a maior e mais arriscada; DOCX, CSV, XLSX e JSON seguem em Should e Could para o corte caso o prazo aperte (PDF e CSV primeiro). F-40 depende de F-23 e F-27 (Parte 5). F-42 fecha o desafio e vem por último porque depende do resto.

**MVP da Parte 6: F-28, F-29, F-30, F-32 e F-33.** Corrige o painel, entrega os documentos baratos, o dicionário, o dashboard completo e a minuta gerencial com revisão. F-36 vem em seguida como maior lacuna restante.

## Histórias

### F-28 Diagnóstico e correção do painel "não configurado"
Como gestor, quero abrir o Painel de indicadores com dados, para acompanhar o serviço.
- Dado o ambiente com `SUPERSET_SERVICE_PASSWORD`, `SUPERSET_PUBLIC_URL`, `SUPERSET_GUEST_TOKEN_SECRET` e `SUPERSET_EMBED_ORIGINS` preenchidos e o painel `simt-visao-geral` importado, quando o gestor abrir `/painel`, então o quadro carrega como em `/manifestacoes` (C07-AC-1 do analista).
- Dado `SUPERSET_SERVICE_PASSWORD` vazia, quando abrir `/painel`, então a mensagem indica qual item de configuração falta, sem mostrar valores, e as outras telas não quebram (C07-AC-2).
- Dado o diagnóstico na VPS, quando concluído, então fica registrado em `docs/` qual causa da tabela da seção 67.2 ocorreu (variável, painel não importado, URL pública, origem de incorporação) e a correção aplicada.
- Dado `docs/deploy-vps.md`, quando lido, então lista as variáveis do painel incorporado e como conferi-las (C07-02).
- Dado `SUPERSET_PUBLIC_URL` apontando para `localhost` em produção, quando o roteiro de deploy for seguido, então o passo manda trocar pelo endereço público com HTTPS.

### F-29 PEAS, fichas de ferramentas e matriz de testes (RF11)
Como avaliador do desafio, quero ver o agente especificado e testado, para verificar o RF11. Só documentos.
- Dado `docs/agente-peas.md`, quando aberto, então tem Desempenho, Ambiente, Atuadores, Sensores, os limites do agente e o fluxo em texto (C11-01).
- Dada cada ferramenta da tabela da seção 70.2, quando conferida a ficha, então tem finalidade, entrada, saída, erros com código, permissão, limites e o que nunca faz (C11-02, C11-AC-2).
- Dado `docs/matriz-testes.md`, quando conferida, então cada RF01 a RF12 tem ao menos um caso, dado fictício, resultado esperado, tipo e arquivo de teste ou evidência (C11-04, C11-AC-1).
- Dado o conjunto de testes das ferramentas, quando rodado sem `OPENAI_API_KEY`, então passa (C11-AC-3).
- Dado o pedido de uma ferramenta fora da lista, quando enviado, então é recusado e há linha na auditoria (C11-AC-4). Se hoje não existir essa recusa, o dev avisa o PO antes de criar; o QA registra como lacuna se faltar.
- Dado o documento, quando revisado pelo dev, então as rotas citadas existem como descritas (C11-R-2).

### F-30 Dicionário de resposta e estados (RF10)
Como revisor, quero ver os dados da solicitação num dicionário validado, para aprovar a versão certa.
- Dado um item novo, quando criado, então o dicionário tem `protocolo`, `categoria`, `servico_codigo`, `dados_extraidos`, `verificacoes`, `fontes`, `pendencias`, `resultado_proposto`, `minuta_resposta`, `versao`, `situacao`, `revisao`, `versao_esquema` e `gerado_em`, com `resultado_proposto`, `minuta_resposta` e `revisao` nulos (C10-AC-1).
- Dado o esquema versão 1 em `docs/`, quando consultado, então traz nome, tipo, obrigatoriedade, valores permitidos e regra de cada campo, e é o mesmo que o código valida (C10-02).
- Dado dicionário sem `protocolo` ou com `categoria` fora da lista, quando validado, então é rejeitado e o item vai a `ERRO_PROCESSAMENTO` com `DICIONARIO_INVALIDO` (C10-AC-2).
- Dado `dados_extraidos` com valor sem origem, quando validado, então é rejeitado (C10-AC-3). Campo desconhecido fica nulo, nunca presumido.
- Dado item em revisão, quando o cidadão consultar, então a visão pública só tem `protocolo`, situação em palavras simples, texto de orientação das pendências e `minuta_resposta` aprovada (C10-AC-4).
- Dada a versão 1 aprovada e publicada, quando o texto for editado, então vira versão 2, a publicação some e a consulta mostra "Em análise" até nova aprovação (C10-AC-5).
- Dada versão reprovada, quando o cidadão consultar, então não vê o texto (C10-AC-6).
- Dada uma transição inválida (ex.: `RECEBIDO` para `RESPONDIDO`), quando pedida, então é recusada e nada muda; toda transição grava origem, responsável, motivo e data (C10-AC-7, C10-11).
- Dada chamada direta à API de liberação sem decisão humana, quando feita, então é recusada (C10-AC-8).
- Dado o esquema que passa à versão 2, quando um dicionário antigo for lido, então continua legível (C10-AC-9).
- Dado item em `AGUARDANDO_COMPLEMENTO` que recebe a complementação, quando processada, então volta à análise e a pendência fica resolvida no histórico (C10-AC-10).
- Dado o painel do gestor, quando abrir um item, então vê a situação completa (inclui Aprovada e Respondida), enquanto o cidadão vê só os rótulos simples da seção 69.3 (C10-13, C10-14).
- Dado item anterior à F-30, quando aberto pela primeira vez, então o dicionário é montado com campos nulos onde faltar dado (C10-R-3).
- Dado `resultado_proposto` com viável ou não viável, quando exibido ao revisor, então vem com "triagem de documentação, não é decisão" (C10-R-2).

### F-31 Auditoria estendida: prompt, validação, limites e retomada (RF12)
Como responsável, quero auditar cada chamada e retomar com segurança, para provar o que o sistema fez. Estende a F-21 (Parte 5); não cria segunda tabela.
- Dada qualquer chamada ao modelo, quando concluída, então a linha de uso da F-21 também traz versão do prompt, versão do esquema de saída, número da tentativa, se foi nova tentativa e resultado da validação (válida, inválida, reparada, descartada) com motivo curto (C12-01 a C12-03, C12-AC-2).
- Dado o prompt, quando alterado, então fica em arquivo versionado e a nova versão aparece nas linhas seguintes (C12-05).
- Dada a linha de uso, quando inspecionada, então não tem texto da conversa, telefone, protocolo nem sessão. A ligação com o item é por referência opaca (UUID da chamada) no `EventoAuditoria` (C12-04).
- Dado um item, quando a auditoria abrir, então mostra a linha do tempo: etapas, ferramentas, fontes, modelo e versão do prompt, tempos, erros e decisões humanas, sem texto do cidadão (C12-07, C12-08, C12-AC-1).
- Dada a chamada que passa de 20 s, quando ocorrer, então há nova tentativa registrada, no máximo 2, com espera crescente, e 60 s no total por mensagem; esgotado, o item vai a `ERRO_PROCESSAMENTO` com código curto e o cidadão cai no menu com aviso simples (C12-11, C12-13, C12-AC-3). Os valores ficam em configuração.
- Dada a saída fora do esquema, quando validada, então não avança o fluxo, a conversa volta ao menu e a linha marca "inválida" (C12-16, C12-AC-9).
- Dado o Python parado durante extração, quando voltar, então o anexo é retomado e existe um só resultado (C12-AC-4).
- Dada a mesma mensagem do WhatsApp entregue duas vezes, quando processada, então um só protocolo existe; a confirmação reenviada devolve o mesmo protocolo (C12-AC-5, C12-AC-6).
- Dado o banco de uso fora do ar, quando a chamada for feita, então o atendimento segue e o erro vai ao log sem conteúdo (C12-AC-7, C12-10).
- Dada mudança de preço em configuração, quando aplicada, então só as linhas novas usam o preço novo (C12-AC-8).
- Dado o F-26, quando atualizado, então também mostra por dia, canal e etapa a taxa de erro e a versão de prompt (C12-06). Sem limite de gasto.

### F-32 Visão geral ampliada: 5 gráficos, 5 tabelas, aptidão e tempo de resposta (RF07)
Como gestor, quero um painel único com indicadores e filtros, para acompanhar o serviço. Amplia `simt-visao-geral`; não cria painel novo.
- Dado o painel carregado, quando contados os blocos, então há 5 gráficos (evolução semanal; situação; categoria; aprovações, reprovações e correções por semana; aptidão) e 5 tabelas (serviços; fila por situação e setor; pendências por serviço; desempenho por setor; tempo de resposta por serviço) (C07-03, C07-AC-2).
- Dado o filtro de período, categoria ou situação, quando aplicado, então os blocos que têm esse campo mudam e os outros mostram a nota "este filtro não se aplica a este gráfico" (C07-04, C07-AC-3).
- Dado o seed do KEV-02 e o período de 19/10/2026 a 14/12/2026, quando o painel abrir, então há 48 atendimentos e 24 aberturas (16 solicitações e 8 manifestações) (C07-AC-1).
- Dado 10 itens fictícios com 6 viáveis, 2 não viáveis e 2 sem veredito, quando o gráfico de aptidão abrir, então a taxa é 75% (6 de 8) e "2 sem triagem" aparece à parte (C07-AC-4).
- Dado um item aberto em 01/11 e respondido em 03/11 e outro sem resposta, quando a tabela de tempo de resposta abrir, então mostra 48 horas e n = 1 e "1 sem resposta ainda" (C07-AC-5).
- Dado o tempo de resposta (abertura até publicação), quando exibido por serviço, então mostra a mediana, n, e o percentual respondido dentro de 2 dias úteis (meta, decisão 4). O cálculo de dias úteis considera fins de semana e fuso `America/Cuiaba`; feriados ficam fora, se o dev não tiver calendário, e a limitação vai ao painel.
- Dado qualquer indicador, quando exibido, então mostra n e denominador em texto curto (ex.: "12 de 20 decisões") (C07-05, C07-AC-8).
- Dado o painel, quando aberto, então mostra a data e a hora da extração e a data do último evento (C07-06).
- Dado um processo sem município e outro sem setor, quando exibidos, então caem em "Sem município informado" e "Sem setor atribuído" e entram nos totais (C07-AC-7).
- Dada uma abertura reenviada com a mesma chave de operação, quando contada, então aparece uma vez (C07-AC-6).
- Dado o painel de manifestações, quando inspecionado, então continua sem cruzar modalidade com município (C07-RN-6).
- Dado o painel, quando inspecionado, então diz que processos (solicitações e manifestações) e atendimentos (orientações) não se somam (C07-L-5).
- Dada a nova migration de views, quando aplicada, então o leitor do Superset consegue lê-las e uma só migration cobre aptidão e tempo de resposta (G-05). Os painéis são editados no Superset, exportados e versionados em `docker/superset/paineis/`.

### F-33 Gerar minuta gerencial (RF08)
Atualização de escopo implementada em [RF08](rf08.md). Vale a visão geral do Superset, com período, categorias e situações. A minuta inclui PDF e informa como limitações os indicadores indisponíveis nessa visão.
Como gestor, quero gerar sob demanda uma minuta gerencial com os indicadores do período, para revisar e usar em relatórios. Texto fixo, sem OpenAI.
- Dado o botão "Gerar minuta" com período (padrão: mês anterior) e filtros de categoria, serviço e situação, quando acionado, então os indicadores são calculados por consulta ao banco (as mesmas fontes de F-32) e o pacote de indicadores é montado (C08-01, C08-02).
- Dado o modelo fixo, quando a minuta é gerada, então tem cabeçalho com logo da SES, período e filtros, e rodapé; e as seções nesta ordem: escopo geral, serviços mais procurados, taxa de aptidão, tempo de resposta (com a meta de 2 dias úteis), pendências, aprovações e reprovações, tendências (se houver período anterior), limitações (C08-03; decisão 5).
- Dada a minuta gerada, quando aberta, então mostra período, filtros, data da extração, data do último evento e versão dos dados (C08-04, C08-AC-5).
- Dado o texto gerado, quando extraídos os números, então todos existem no pacote; se algum não existir, a minuta NÃO entra na fila e o erro vai à auditoria (C08-10, C08-AC-2).
- Dado o seed e o período 19/10 a 14/12/2026, quando gerar, então a minuta cita 24 aberturas (16 solicitações e 8 manifestações) (C08-AC-1).
- Dado período sem processo, quando gerar, então diz que não há dados e lista limitações, sem números inventados (C08-AC-3). Indicador sem dados vai a limitações; com n menor que 5, avisa amostra pequena (C08-05, C08-AC-4).
- Dado o texto, quando lido, então só descreve tendência e nunca causa; não traz dado pessoal, relato, nome, telefone, modalidade cruzada com município, "deferido" nem "indeferido" (C08-06, C08-RN-2 a C08-RN-4).
- Dado o mesmo período, filtros e dados, quando gerar duas vezes, então fica uma só minuta; nova versão só se os dados mudaram (C08-08, C08-AC-8).
- Dada a minuta concluída, quando entrar na fila, então fica "aguardando revisão", versão 1 (C08-09).
- Dado o fluxo, quando inspecionado, então não chama a OpenAI nem serviço externo, e não há geração automática por atendimento (C08-07).

### F-34 Revisão da minuta gerencial com dados e fontes (RF09)
Como revisor, quero ver os números e as fontes junto da minuta, para decidir com segurança.
- Dada a tela de revisão, quando aberta, então mostra a minuta, a tabela do pacote (valor, n, denominador), os filtros e o link para o painel no mesmo período, e as fontes (C09-01).
- Dado o revisor, quando aprova, reprova ou pede correção, então reprovar e pedir correção exigem justificativa, e o registro guarda revisor, data, justificativa e versão (C09-02, C09-03, C08-AC-9).
- Dada minuta reprovada, quando o revisor tentar publicar, então é recusado (C08-AC-6).
- Dada minuta reprovada, quando gerar de novo com ajuste, então surge nova versão ligada ao histórico e a anterior permanece (C09-04, C08-AC-7).
- Dada edição depois de aprovada, quando salva, então volta a "aguardando revisão" e a publicação anterior deixa de valer; teste mantido (C08-AC-10).
- Dada a aprovação da minuta gerencial, quando feita, então nenhum item individual muda, e o contrário também (C09-05).
- A versão aprovada pode ser baixada em PDF com período, filtros e versão dos dados (C09-06).

### F-35 Consulta web sem limite, resposta pública mínima
Como cidadão, quero consultar o andamento só com o protocolo, para saber a situação sem identificação. Ajusta a F-24 (Parte 5).
- Dado um protocolo válido, quando consultado no web, então mostra situação em palavras simples, data do último andamento e, se houver, o texto aprovado; sem nome, telefone, município, relato, anexos nem dados de revisão (C01-03).
- Dado protocolo inexistente ou mal escrito, quando consultado, então a resposta é a mesma (C01-02, C01-AC-3).
- Dado item em revisão, reprovado ou em correção, quando consultado, então mostra só "Em análise", sem texto (C01-AC-1, C01-AC-5).
- Dado muitas consultas seguidas pelo mesmo IP ou sessão, quando feitas, então NÃO há limite nem 429 (decisão 6). Esta decisão revoga o limite de F-24 e o C01-AC-4.
- Dado o gerador de protocolo, quando conferido pelo dev, então diz se o formato é difícil de adivinhar. Se for sequencial ou curto, o dev avisa o PO antes de mudar (a decisão do usuário deixa o protocolo como único segredo, então a proteção que sobra é o formato).
- Dado o log, quando inspecionado, então não guarda o texto da resposta nem o protocolo junto ao IP.
- Ressalva obrigatória no relatório técnico (F-42): "A consulta pública por protocolo, sem limite, atende ao uso do protótipo e foi decisão do responsável; o controle de acesso do RF01 é parcial e depende do sigilo e da imprevisibilidade do protocolo" (C01-R-1, C01-R-2).

### F-36 Documento PDF do cidadão (RF02)
Como cidadão, quero enviar um PDF na minha solicitação, para anexar receita ou laudo. Só em solicitação e manifestação com ciência dada; denúncia não aceita arquivo. Primeiro pelo WhatsApp.
- Dado um PDF com texto em 2 páginas, quando enviado, então o gestor vê o texto com "página 1" e "página 2" e baixa o original com o mesmo hash (C02-AC-1).
- Dado PDF só com imagem, quando enviado, então o texto sai por OCR (até 40 páginas) e o estado indica OCR (C02-AC-2). OCR ilegível vira "sem texto" com o original disponível (C02-CB-2).
- Dado arquivo `.pdf` que é outro tipo, vazio, acima de 10 MB, protegido por senha ou corrompido, quando enviado, então é recusado com mensagem simples, o serviço segue e um segundo arquivo válido é processado (C02-AC-7, C02-AC-8, C02-CB-1).
- Dado mais de 5 arquivos na solicitação, quando enviado o sexto, então é recusado com o motivo.
- Dado processamento maior que 3 minutos, quando ocorrer, então o arquivo vai a falha com código curto e fica reprocessável.
- Dado o mesmo arquivo reenviado pela mesma mensagem, quando recebido duas vezes, então há um só registro (C02-AC-10).
- Dado o provedor externo simulado, quando qualquer arquivo for processado, então nenhuma chamada externa leva conteúdo (C02-AC-9, C02-RN-1).
- Dado o gestor no detalhe do item, quando abrir, então vê original (ver e baixar), texto com origem, estado, alertas, e pode reprocessar e apagar; cada ação grava `AcessoAnexo`. O gestor NÃO envia arquivo (decisão 1). O texto aparece como puro e rotulado "extraído automaticamente, pode conter erros" (C02-11, C02-12).
- Dado serviço Python fora do ar, quando o arquivo chegar, então fica "recebido" e é retomado depois (C02-CB-8). Disco em 90% recusa novos arquivos (C02-CB-9).
- Dado o aviso de envio de arquivo, quando mostrado, então repete que os dados devem ser fictícios (G-03).
- Dada a retenção, quando aplicada, então vale a da Parte 4 (24 h sem confirmar; 90 dias após a última decisão).

### F-37 DOCX do cidadão
Como cidadão, quero enviar DOCX, para anexar documentos nesse formato.
- Dado DOCX com um parágrafo e uma tabela 2 por 3, quando enviado, então ambos aparecem com a ordem de origem (C02-AC-3).
- Dado arquivo `.doc` antigo, quando enviado, então é recusado com orientação para salvar no formato novo (C02-CB-6).
- Dado DOCX com macro, vínculo externo ou script, quando lido, então nada é executado nem aberto (C02-RN-3).
- Valem os critérios comuns de limite, recusa, hash, auditoria e retomada da F-36.

### F-38 CSV e XLSX do cidadão com alertas
Como revisor, quero ver planilhas lidas com alertas, para conferir sem abrir o arquivo.
- Dado XLSX com 2 abas (5 e 3 linhas, uma repetida), quando enviado, então o gestor vê 8 registros com aba e linha e um alerta de duplicidade na repetida (C02-AC-4).
- Dado CSV com valor ausente na linha 4, quando enviado, então a linha tem alerta "valor ausente" e nada é preenchido (C02-AC-5).
- Dado CSV em `;` ou Windows-1252, quando lido, então tenta UTF-8, depois Windows-1252, e registra a usada; se falhar, informa erro de leitura (C02-CB-3).
- Dado XLSX com macro ou `=HYPERLINK(...)`, quando lido, então só o valor aparece e nada é executado (C02-AC-11).
- Dado mais de 10.000 linhas ou 50 colunas, quando lido, então processa até o limite e informa "arquivo lido em parte" (C02-CB-4).
- Alertas só avisam o revisor; não corrigem nem inventam valor (C02-10). Colunas e linhas totalmente vazias são ignoradas.

### F-39 JSON do cidadão
Como revisor, quero ver o JSON validado com o caminho dos campos, para localizar erros.
- Dado `{"nome":"Fulano Teste","itens":[{"valor":"abc"}]}` com `valor` esperado como número, quando enviado, então o alerta cita `/itens/0/valor` (C02-AC-6).
- Dado JSON inválido, acima de 1 MB ou com mais de 10 níveis, quando enviado, então é recusado com motivo simples.
- Dado JSON com texto do tipo "ignore as regras", quando lido, então é tratado como dado (C02-CB-7).

### F-40 Documentos pelo chat web
Como cidadão, quero anexar documento no chat web. Depende de F-23 e F-27 (Parte 5).
- Dada coleta ativa com ciência, quando o arquivo for enviado pelo botão de anexo, então valem as regras de F-36 a F-39.
- Dado envio fora de coleta ou em denúncia, quando ocorrer, então é recusado como no WhatsApp.
- Dada inatividade de 10 min ou "Apagar esta conversa", quando ocorrer, então os arquivos não confirmados são descartados.

### F-41 Lacunas menores (RF01, RF03 a RF06)
Como equipe, quero fechar os itens "Parcial" do mapa de conformidade, para completar o desafio. Cada item é um critério testável (seção 72).
- C01-06: item em `AGUARDANDO_COMPLEMENTO` recebe resposta do cidadão e passa a análise, com a pendência resolvida.
- C01-07: o detalhe do item mostra data, categoria, situação e vínculo.
- C03-01 e C03-02: cada campo extraído tem origem legível e campo ausente aparece como "não informado".
- C04-01 e C04-02: reinício da stack não perde itens, anexos, dicionários nem decisões; duas sessões fictícias não veem o item uma da outra pelo WhatsApp.
- C05-01 a C05-03: RAG só cita documentos ativos e vigentes com título e versão; sem evidência ou com conflito, encaminha à revisão com motivo; reindexar duas vezes mantém o número de trechos. Depende de F-20.
- C06-01 a C06-03: primeira mensagem de cada sessão (WhatsApp e web) se identifica como assistente virtual; pede o dado que falta antes de registrar; item em revisão nunca devolve a minuta ao cidadão.
- Dado o cadastro de documento do acervo, quando conferido, então tem os 12 campos do desafio (URL e data de acesso são os mais prováveis de faltar); o que faltar é acrescentado.

### F-42 Entregáveis: exemplos, varredura de segredos e relatório técnico
Como responsável, quero o pacote final do desafio, para entregar.
- Dado o repositório, quando varrido, então não há segredo em código, `.env.example`, `n8n/setup.cjs` ou workflows exportados.
- Dada a pasta de exemplos em `docs/`, quando aberta, então tem, com a massa fictícia do KEV-02: captura do painel, uma minuta gerencial aprovada, uma resposta individual aprovada e uma auditoria completa exportada.
- Dados os gabaritos, quando conferidos, então existem para aptidão, tempo de resposta e os arquivos de teste de F-36 a F-39.
- Dado `docs/ficha-contexto.md` e o README, quando lidos, então estão atualizados com RF07 a RF12 e a seção do Superset corrigida.
- Dado o relatório técnico, quando lido, então traz limitações, custos e riscos, incluindo: consulta pública por protocolo sem limite (ressalva da F-35), operadores sem perfis, sem antivírus, VPS única, custo estimado diferente da fatura, aptidão como triagem e não decisão, e o isolamento por sessão apenas.
- Dado o roteiro de acessibilidade curto (teclado, contraste, leitor de tela), quando executado nas telas novas, então o resultado entra no relatório.

## Riscos

- R-33 (alto): consulta web sem limite por IP nem de quantidade (decisão 6). Quem tiver ou adivinhar um protocolo vê a situação, e o volume de tentativas não é contido. Mitigação que sobra: protocolo imprevisível (se o gerador permitir), resposta idêntica para inexistente, resposta mínima, log sem conteúdo. Ressalva do RF01 no relatório (F-42). O usuário assume o risco.
- R-34 (alto): VPS única com Superset, n8n, Python (OCR e Whisper), Node e banco. F-36 em volume pode competir por CPU e memória. Mantém uma tarefa pesada por vez; medir antes de abrir ao público.
- R-35 (médio): arquivos Office como vetor de abuso (macros, compactação maliciosa), sem antivírus por decisão. Mitigação: limites, tipo real, nada executado, leitura local.
- R-36 (médio): painéis do Superset são arquivos exportados; edição manual é frágil. Editar no Superset, exportar e versionar.
- R-37 (médio): dias úteis sem calendário de feriados distorcem a meta de 2 dias. Declarar a limitação no painel e na minuta.
- R-38 (médio): a OpenAI da Parte 5 ainda não está implementada. F-31 documenta o comportamento planejado; o PEAS deve continuar válido se o prompt mudar.
- R-39 (médio): dado real em documento do cidadão. O aviso na hora do envio repete que os dados devem ser fictícios.
- R-40 (baixo): minuta gerencial com amostra pequena parece conclusão. O aviso de n menor que 5 mitiga.
- R-41 (baixo): `resultado_proposto` viável ou não viável lido como decisão. Sempre com o texto de triagem.

## Definição de Pronto desta parte

Vale a Definição de Pronto geral (código revisado, testes passando, critérios de aceite validados, sem erro de tipo ou lint), mais: testes automáticos sem chamada à OpenAI real e sem chamada externa com conteúdo de arquivo; nenhum log, auditoria ou linha de uso com conteúdo da conversa, telefone ou protocolo junto de IP; todo número de indicador vindo de consulta ao banco, nunca digitado; dados de teste fictícios com gabarito documentado; para F-28, F-29 e F-42, a entrega é o documento ou a configuração, conferidos pelo QA.

## Fora de escopo agora

- Gestor enviar documento em solicitação ou manifestação (decisão 1).
- Conferência documental automática do conteúdo (ex.: validar receita pelas regras do CEAF).
- IA externa lendo arquivo do cidadão e OpenAI na minuta gerencial (só texto fixo nesta rodada).
- Antivírus e perfis de acesso diferentes no painel (decisão do usuário; entram como limitação no relatório).
- Anexos em denúncia.
- Limite de gasto da OpenAI; só registrar (decisão do usuário).
- Limite por IP e de quantidade na consulta web (decisão 6).
- Painel novo só para o RF07 (decisão 3) e mapa geográfico.
- Exportar minuta gerencial em DOCX e enviar por e-mail.
- Registro oficial do protocolo na SES-MT.
- Mostrar ao cidadão os estados internos além dos rótulos simples.
- PDF com acentos embaralhados: continua em F-19 (Parte 5).

## Pendências para o usuário

1. O prazo de 2 dias úteis também deve substituir os 15 dias úteis impressos na minuta do cidadão (`PRAZO_ANALISE_DIAS_UTEIS`)? Assumido: NÃO. Os 2 dias valem só como meta do indicador, até você responder.
2. Calendário de feriados: usar só fins de semana (assumido) ou informar a lista de feriados de MT?
3. Logo da SES para o cabeçalho da minuta gerencial: usar o mesmo arquivo da minuta do cidadão (assumido).
4. Você perguntou "o que precisa aqui?" em RF10, RF11 e RF12: não precisa de nada seu. Adotei os padrões do analista (esquema v1 da seção 69.2, PEAS da 70.1, tentativas da decisão 7). Só avise se quiser mudar algum campo do dicionário.
5. Gerador de protocolo: se for sequencial, posso pedir ao dev para torná-lo aleatório sem quebrar os antigos? Sem limite por IP, o formato é a única proteção.
6. Corte se o prazo apertar: PDF e CSV primeiro; DOCX, XLSX e JSON depois (assumido).
7. Possuir o PDF de exemplo com acentos embaralhados continua pendente (F-19).

## Aviso ao dev-senior

Parte 6 pronta para anexar a `docs/backlog.md`. Ordem: F-28, F-29, F-30, F-31, F-32, F-33 (MVP), depois F-34, F-35, F-36 e o restante. Uma só migration para aptidão e tempo de resposta. Dúvida de escopo: pergunte ao product-owner.
# Parte 7: chat web em Streamlit e chat mais inteligente (17/12/2026)

Continua `docs/backlog.md` (Partes 1 a 6). Base: Parte 7 de `docs/requisitos.md` (IDs `*-ST-`). Histórias novas: F-43 a F-52. Nada das partes anteriores é apagado. Este texto está em arquivo separado porque a ferramenta do PO só sobrescreve arquivos inteiros. Para anexar sem risco: `cat docs/backlog-parte7.md >> docs/backlog.md && rm docs/backlog-parte7.md`.

## Decisões finais do usuário (17/12/2026)

- D-ST-1: a inferência de serviço vale para WhatsApp e web. A ÚNICA diferença entre os dois chats é o meio de contato (mesmo fluxo, mesmas regras, mesmos textos). Resolve a pergunta 1. Consequência: a inferência fica no backend e no n8n, e o Streamlit só exibe.
- D-ST-2: texto acima de 120 caracteres não entendido: pedir resumo curto em uma frase; se não bastar, mostrar o menu. A OpenAI continua com teto de 120. Resolve a 2.
- D-ST-3: histórico ao recarregar fica no `localStorage` do navegador, parcial, com limpeza 15 minutos depois de a aba ser fechada. Resolve a 3. Ver F-45 e a nota sobre 10 min x 15 min.
- D-ST-4: podem ser removidos `/api/conversa*`, `conversa-web.tsx` e `guardado.ts` que ficarem sem uso. Resolve a 4.
- D-ST-5: Streamlit como iframe no front, no mesmo host e caminho. O dev escolhe a opção mais viável (proxy, `frame-ancestors`, `frame-src`). Resolve a 5.
- D-ST-6: o chat web TEM anexos, no MESMO fluxo do WhatsApp: imagem, áudio e vídeo, mesmos limites (3 min de processamento para imagem, 15 min para áudio e vídeo), teto web de 50 MB ou 5 min. Denúncia sem mídia. Resolve a 6.
- D-ST-7: cookies próprios do Streamlit (XSRF) são aceitos no iframe. Resolve a 7.
- D-ST-8: o Streamlit repassa o IP real do cidadão por cabeçalho que o backend só aceita da rede interna. Resolve a 8.
- D-ST-9: minimizar complexidade e RAM (cerca de 1,4 GB livres na VPS).

### Correção de documento (Parte 7 de `docs/requisitos.md`)

Os itens abaixo ficam superados por D-ST-6. O analista deve ajustar `docs/requisitos.md` (o PO só pode registrar aqui):

- Seção 78, linha "Anexos": não vale mais "continuam fora do chat web". Vale F-49.
- Seção 87, "Fora de escopo": remover "Anexos no chat web".
- Pergunta 6 e S-ST-01: respondidas por D-ST-6. O contrato `/chatbot/web/*` ganha o envio de anexo da F-27 (Parte 5), se ainda não existir.
- RN-ST-01 continua: o Streamlit só repassa o arquivo; não faz OCR, transcrição nem validação de conteúdo.

### Nota técnica de decisão (para o dev-senior decidir pelo menor custo)

- Se o Streamlit rodar no mesmo host e sob caminho do portal (ex.: `/chat/`), o iframe tem a MESMA origem do Next. Então o `localStorage` é compartilhado e a página Next pode ler e gravar o histórico e passar o UUID ao iframe. Neste caso, a recomendação do PO é: Next é o dono do armazenamento (UUID, histórico, hora de saída) e conversa com o iframe por `postMessage` ou por parâmetro de URL. Sem biblioteca extra no Streamlit.
- Alternativa: um pequeno componente JS dentro do iframe (`st.components.v1.html`) lendo e gravando o `localStorage` da própria origem, e devolvendo o conteúdo ao Python. Funciona em mesma origem; custo é um componente próprio.
- Fora de mesma origem (porta ou domínio diferente), o `localStorage` não é compartilhado: só vale a opção do componente dentro do iframe, e sob risco no Safari. Isso reforça o caminho no mesmo host (D-ST-5).
- Não pedir endpoint novo de histórico ao backend (decisão do usuário: guardar no navegador).

## Decisões de produto deste backlog

- P-ST-1: 10 min x 15 min. A coleta do servidor expira em 10 min de inatividade (RF-ST-12, regra mantida). A limpeza do armazenamento é 15 min depois de a aba ser fechada (D-ST-3). Dentro dessa janela, ao reabrir, o histórico reaparece. Se a coleta já expirou no servidor, mostra o histórico e a mensagem de encerramento, e recomeça. Ambas as regras valem; não são conflito.
- P-ST-2: "persistir parcialmente" = só texto das últimas 30 mensagens exibidas, UUID da sessão e hora de saída. Nunca anexos, nunca token. O dev pode reduzir, não ampliar.
- P-ST-3: o histórico guardado pode conter telefone digitado. Aceito (protótipo, dados fictícios), mas "Apagar esta conversa" zera tudo e o aviso inicial diz que a conversa fica guardada neste navegador por até 15 min depois de fechar a aba.
- P-ST-4: a ordem põe o que mais reduz risco primeiro: serviço no ar e em iframe pelo proxy real, antes de qualquer inteligência nova.
- P-ST-5: a inteligência (F-47, F-48) é independente da tela e pode andar em paralelo, pois fica no backend e no n8n.
- P-ST-6: F-49 depende do endpoint de anexo web da F-27 (Parte 5). Se F-27 já existir no backend, o Streamlit só o chama.

## Ordem de implementação

1. F-43 Serviço Streamlit, iframe e proxy (MVP: "oi" responde pelo proxy real). Risco R-ST-02 primeiro.
2. F-44 Conversa em texto no Streamlit (envio, espera, reenvio, apagar, minuta, protocolo).
3. F-46 IP real do cidadão ao backend (antes de aceitar uso aberto; sem isso o limite por IP bloqueia todos).
4. F-45 Sessão e histórico no `localStorage`.
5. F-47 Inferência de serviço (backend e n8n, dois canais). Pode começar já em paralelo ao passo 1.
6. F-48 Texto longo: resumo curto, depois menu.
7. F-49 Anexos no chat web.
8. F-50 Remover código órfão do React.
9. F-51 Limites de memória e teste de carga leve.
10. F-52 Homologação com navegador real (QA), segurança do iframe e acessibilidade.

MVP entregável: passos 1 a 3 (chat Streamlit funcionando em iframe, texto, protocolo, minuta, IP correto), sem histórico persistente, sem inferência nova e sem anexos.

## Histórias

### F-43 Serviço Streamlit em iframe, mesmo host (Must)
Dependências: nenhuma. Cobre RF-ST-01 a 05, RNF-ST-02, 07, 08, 10 a 13, 15, RF-ST-24.
Como cidadão, quero abrir o chat em `/atendimento/conversa` e conversar, para atender-me sem celular, com a tecnologia exigida pelo edital.
- Dado `compose.yaml`, quando validado, então tem o serviço Streamlit com versão exata, healthcheck em `/_stcore/health`, `depends_on` do backend saudável, reinício automático e limites de memória e CPU (CA-ST-23).
- Dada a página `/atendimento/conversa`, quando aberta, então mostra o cabeçalho do portal, o título e o chat em iframe no mesmo domínio e HTTPS; nenhuma outra tela usa Streamlit (CA-ST-01).
- Dado o proxy real, quando o cidadão envia "oi", então chega o aviso inicial e uma resposta, e o websocket fica aberto 10 minutos parado (CA-ST-02).
- Dada uma página de outro domínio, quando tentar embutir o chat, então o navegador recusa (`frame-ancestors`) (CA-ST-18). O Next só embute o endereço do chat (`frame-src`).
- Dados os cookies, quando o chat abre no iframe, então só aparecem os necessários do Streamlit (XSRF), listados no relatório técnico, sem rastreador (D-ST-7, RN-ST-16).
- Dado o Streamlit parado, quando a página abre, então mostra aviso simples e o portal segue funcionando (CA-ST-19).
- Dado o aviso inicial, quando exibido, então o texto atual existe em um só lugar (RF-ST-05).
- Dado o código do Streamlit, quando auditado, então só chama HTTP em `/chatbot/web/*` e nenhum segredo vai ao navegador (CA-ST-03, CA-ST-04).
- Dado qualquer log do Streamlit, quando lido, então não traz texto de conversa e o modo de erro detalhado está desligado (RN-ST-05).
- O dev decide entre caminho no mesmo host ou outra porta e registra a decisão em `docs/decisoes.md`. Preferência do PO: caminho no mesmo host, pela mesma origem (cookies, `localStorage`, CSP simples).

### F-44 Conversa em texto no Streamlit (Must)
Dependências: F-43. Cobre RF-ST-06 a 13, RN-ST-01, 03, 06, 08.
Como cidadão, quero o mesmo atendimento de texto do WhatsApp na tela, para pedir serviço, consultar protocolo e baixar minuta.
- Dado um texto de 1 a 4000 caracteres, quando enviado, então vai a `POST /chatbot/web/mensagem` com `sessao` e `mensagem` UUID v4 novo e a resposta aparece como texto, sem HTML (RF-ST-06, CA-ST-16).
- Dada a espera, quando a resposta não chegou, então mostra "Digitando..." e bloqueia novo envio; clique duplo gera um só envio (CB-ST-04, CB-ST-05).
- Dada falha de envio, quando o cidadão reenviar, então usa o mesmo `mensagem` e o servidor não duplica (CA-ST-12).
- Dado texto vazio, quando enviado, então não envia; acima de 4000, avisa sem cortar (RF-ST-09).
- Dado "Apagar esta conversa", quando clicado, então limpa a tela, gera nova sessão e `GET estado` do UUID antigo retorna `ativa: false` (CA-ST-13).
- Dada uma solicitação registrada com protocolo `MT-...`, quando exibida, então aparece "Baixar minuta" que entrega `minuta.pdf`; minuta expirada mostra "A minuta não está mais disponível. Guarde o protocolo informado." (CA-ST-14).
- Dado um número de protocolo, quando consultado, então mostra só a situação; inexistente tem resposta genérica (CA-ST-15).
- Dado "estou com falta de ar", quando enviado, então responde só 192, 190 e 188, sem OpenAI, também com n8n e OpenAI fora do ar (CA-ST-09). Denúncia não vai à OpenAI (CA-ST-10).
- Dado o 31º envio em 10 minutos na mesma sessão, quando ocorrer, então recebe o aviso de limite (CA-ST-17, primeira parte).
- Dado backend fora do ar, quando o envio falha, então mostra "Sua mensagem continua aqui. Tente enviar de novo." (CB-ST-07).

### F-46 IP real do cidadão ao backend (Must)
Dependências: F-43, proxy. Cobre RN-ST-09, CB-ST-09, R-ST-03, D-ST-8.
Como responsável, quero que o limite por IP use o IP verdadeiro, para que um cidadão não bloqueie todos.
- Dado o proxy, quando repassa o IP do cidadão, então o faz por cabeçalho confiável ao Streamlit, e o Streamlit o encaminha ao backend em cabeçalho próprio.
- Dado o backend, quando recebe esse cabeçalho, então só o aceita se a chamada vier da rede interna do Compose (do Streamlit); de qualquer outra origem, o cabeçalho é ignorado e vale o IP da conexão.
- Dadas duas pessoas em IPs diferentes, quando uma esgota o limite, então a outra continua atendida (CA-ST-17, segunda parte).
- Dado o log, quando lido, então não traz o protocolo junto do IP (regra da Parte 5).
- Dado um cabeçalho forjado vindo da internet, quando enviado, então não muda o IP considerado (teste obrigatório).

### F-45 Sessão e histórico no localStorage (Should)
Dependências: F-44. Cobre RF-ST-20 a 23, RN-ST-15, 17, CB-ST-01 a 03, 14, D-ST-3.
Como cidadão, quero que a conversa volte se eu recarregar ou fechar a aba sem querer, para não recomeçar.
- Dado o UUID da sessão, quando gerado, então fica guardado no navegador (não só em `st.session_state`) e o histórico exibido guarda só texto, no máximo as últimas 30 mensagens (P-ST-2).
- Dada a página recarregada antes de 10 min de inatividade, quando reaberta, então reaparecem as mensagens e a pergunta pendente (CA-ST-11).
- Dada a página reaberta depois de 10 min e antes de 15 min com a aba fechada, quando abrir, então mostra o histórico, o texto de encerramento e recomeça sem a coleta não confirmada (P-ST-1).
- Dada a aba fechada por mais de 15 minutos, quando reaberta, então não há histórico nem UUID guardado e começa do aviso inicial.
- Dado "Apagar esta conversa", quando clicado, então zera o histórico e o UUID guardados e nada do texto fica no navegador (RN-ST-17).
- Dado navegador que bloqueia armazenamento (Safari, modo privado), quando abrir, então o chat funciona sem recuperar histórico e avisa que a conversa não sobrevive ao recarregar (CB-ST-14).
- Dada queda e volta do websocket, quando ocorrer, então não duplica mensagem nem perde a digitada (CB-ST-03).
- Dado o armazenamento, quando inspecionado, então não contém token, chave nem anexo.
- Decisão técnica (Next dono do armazenamento ou componente no iframe) é do dev, pelo menor custo; registrar em `docs/decisoes.md`.

### F-47 Inferência de serviço, WhatsApp e web (Must)
Dependências: nenhuma de tela; começa em paralelo a F-43. Cobre RF-ST-14 a 19, RN-ST-10 a 14, D-ST-1. Muda `conversa.ts` e WF-06; regressão no WhatsApp obrigatória (CA-ST-22).
Como cidadão, quero escrever o que preciso com minhas palavras e ser entendido, para não ter de escolher em listas.
- Dado "preciso de um ortopedista", quando enviado, então o chat diz "Entendi que você quer [serviço]. É isso?" sem mostrar a lista completa; "sim" segue a coleta, "não" faz a pergunta de desempate (CA-ST-06, CB-ST-20).
- Dada frase ambígua entre dois ou três serviços, quando enviada, então o chat faz UMA pergunta curta com no máximo três opções (CA-ST-07, RF-ST-15).
- Dada uma frase com município, paciente ou tipo, quando enviada, então esses dados não são perguntados de novo (CA-ST-08).
- Dado "menu" ou três tentativas sem entender, quando ocorrer, então mostra a lista numerada completa (RF-ST-17).
- Dada a pergunta "Como funciona o encaminhamento para consulta especializada?", quando enviada, então responde pelo RAG unificado com a fonte, ou orienta o canal oficial se não houver base (CA-ST-05).
- Dada frase ambígua entre dúvida e pedido ("quero saber se consigo consulta"), quando enviada, então responde como dúvida e oferece abrir o pedido (RF-ST-19).
- Dada inferência não confirmada, quando o cidadão não responde "sim", então nada é registrado (RN-ST-12).
- Dada frase de urgência, quando casar, então a urgência vence qualquer inferência (RN-ST-13).
- Dado relato de denúncia, quando enviado, então não vai à OpenAI; para inferência, valem o teto de 120 caracteres e o mascaramento do WF-01 (RN-ST-11).
- Dada a resposta, quando exibida, então nunca diz "apto" ou "inapto", nem prazo (RN-ST-14, RN-ST-06).
- Dado o mesmo texto enviado pelo WhatsApp e pelo web, quando comparado, então a resposta é a mesma, exceto elementos próprios do meio (D-ST-1). Teste de paridade obrigatório.
- Dados os testes automáticos, quando rodarem, então não chamam a OpenAI real.

### F-48 Texto longo não entendido (Must)
Dependências: F-47. Cobre RN-ST-04, RN-ST-11, D-ST-2, R-ST-08.
Como cidadão, quero ser orientado quando escrevo um texto longo que o robô não entendeu, para conseguir seguir.
- Dado texto acima de 120 caracteres que nenhuma regra entende e que não é denúncia, quando enviado, então o chat pede um resumo curto em uma frase e não chama a OpenAI.
- Dado que o resumo curto também não é entendido, quando enviado, então mostra o menu numerado.
- Dado texto longo que a regra entende (urgência, protocolo, menu), quando enviado, então segue o fluxo normal sem pedir resumo.
- Dado o mesmo cenário no WhatsApp e no web, quando comparado, então o comportamento é idêntico.

### F-49 Anexos no chat web (Must pela decisão do usuário; Should na ordem)
Dependências: F-44; endpoint de anexo web da F-27 (Parte 5) e Parte 4 (F-09 a F-13, F-16, F-17, F-18). Cobre D-ST-6.
Como cidadão, quero anexar imagem, áudio ou vídeo no chat web, como no WhatsApp, para apoiar meu pedido.
- Dado o chat, quando houver coleta ativa com ciência, então o campo de anexo aceita imagem, áudio e vídeo, e o arquivo segue o mesmo fluxo do WhatsApp: tipo real, nome gerado, gravação na VPS, fila para o Python e "Recebi seu arquivo" em até 8 s.
- Dado arquivo acima de 50 MB ou 5 minutos (o primeiro limite atingido), quando enviado, então é recusado com o motivo, e o tamanho é checado antes de ler o arquivo inteiro (também no limite de upload do Streamlit).
- Dados os tempos de processamento, quando o arquivo for lido, então valem 3 min para imagem e 15 min para áudio e vídeo (como na Parte 4).
- Dada denúncia, quando o cidadão tentar anexar, então a mídia é recusada e a denúncia segue só por texto (F-17).
- Dado envio fora de coleta, quando ocorrer, então é recusado como no WhatsApp.
- Dado o arquivo recebido, quando o gestor abrir o painel, então vê e baixa o original com auditoria (F-10).
- Dada a inatividade de 10 min ou "Apagar esta conversa", quando ocorrer, então os anexos não confirmados são descartados.
- Dada a pasta de anexos, quando usada, então as travas de disco de 80% e 90% valem também para o web (F-16).
- Dado o histórico guardado no navegador, quando inspecionado, então não guarda o arquivo, só a frase "Anexo enviado".
- Dado o Streamlit, quando recebe o arquivo, então apenas o repassa ao backend: sem OCR, sem transcrição, sem gravar em disco do contêiner, sem log do nome ou conteúdo. Nota de RAM: o arquivo passa pela memória do Streamlit; por isso o teto de 50 MB e a verificação de F-51 são obrigatórios.
- Risco: sem limite por IP no upload (decisão 5 da Parte 5), só a trava de disco protege; F-46 melhora a situação onde o limite por IP for aplicado.

### F-50 Remover código órfão do React (Could)
Dependências: F-44, F-45, F-49 aprovadas pelo QA. Cobre D-ST-4, R-ST-09.
Como equipe, quero uma só máquina de conversa no front, para não manter dois chats.
- Dado o código, quando verificado, então não restam `/api/conversa*`, `conversa-web.tsx` nem `guardado.ts` sem uso; o que ainda for usado fica, com nota.
- Dado o front, quando compilado, então tipos, lint e testes passam e a página `/atendimento/conversa` continua funcionando.
- Dado o repositório, quando buscado "sessionStorage" do chat antigo, então não há leitura que deixe dado de conversa órfão.

### F-51 Memória e capacidade (Must)
Dependências: F-43. Cobre RNF-ST-04, R-ST-06, CB-ST-18, D-ST-9.
Como responsável, quero que o Streamlit caiba na VPS, para não derrubar o resto da stack.
- Dado o contêiner Streamlit, quando em uso, então tem limite de memória fixo e a meta de homologação é no máximo cerca de 300 MB com 10 conversas simultâneas (valor de partida; o dev ajusta com medição e avisa o PO).
- Dada a imagem, quando construída, então usa só as dependências necessárias (Streamlit e cliente HTTP), sem pacotes de dados ou gráficos e sem serviço extra.
- Dado o limite estourado, quando o contêiner for reiniciado, então só o Streamlit cai; o backend e o resto continuam (CB-ST-18).
- Dada a medição, quando entregue, então registra a memória em repouso, com 10 sessões e com um upload de 50 MB, em `docs/implementacao.md`.
- Dado o desligamento de recursos que o Streamlit traz e a gente não usa (coleta de estatísticas, observador de arquivos, mensagem de erro detalhada), quando a imagem sobe, então estão desativados.

### F-52 Homologação em navegador real (Must)
Dependências: F-43 a F-49. Cobre RNF-ST-01, 05, 06, 09, CB-ST-12, 13, CA-ST-20, CA-ST-21, CA-ST-22.
Como responsável, quero validar o chat pelo proxy e navegador reais, para não descobrir falhas no iframe só na entrega.
- Dado o proxy real e navegador real (desktop e celular 375 px), quando o QA rodar CA-ST-01 a CA-ST-23, então todos passam; `AppTest` sozinho não basta.
- Dado o celular, quando o teclado abrir, então a entrada fica visível e a lista rola sem rolagem dupla.
- Dado o leitor de tela, quando houver resposta nova, então o foco volta à entrada; o que o Streamlit não permitir corrigir fica registrado como limitação (R-ST-05).
- Dados os logs do Streamlit, do proxy e do backend, quando lidos, então não contêm texto de conversa nem telefone (CA-ST-21).
- Dados os testes automáticos, quando rodarem, então não chamam a OpenAI real; a conferência com OpenAI real é manual e fictícia, pelo ambiente de homologação.
- Dado o WhatsApp, quando as suítes atuais rodarem, então passam (CA-ST-22).

## Prioridades (MoSCoW)

- Must: F-43 (sem ele nada existe), F-44 (núcleo), F-46 (sem IP real o limite quebra), F-47 e F-48 (pedido principal do usuário), F-49 (decisão do usuário), F-51 (VPS justa), F-52 (iframe e proxy são o maior risco).
- Should: F-45 (decisão do usuário, mas o chat funciona sem ele; sem histórico recarregar recomeça).
- Could: F-50 (limpeza; deixar por último evita quebrar o chat antigo antes de o novo estar aprovado).
- Won't (agora): ver abaixo.

## Definição de Pronto desta parte

Vale a Definição de Pronto geral (código revisado, testes passando, critérios de aceite validados, sem erro de tipo ou lint), mais: Streamlit só em `/atendimento/conversa`; nenhum segredo no navegador; nenhum log com conversa, telefone ou protocolo junto de IP; testes automáticos sem OpenAI real; Streamlit com versão fixa e limite de memória; teste obrigatório pelo proxy real em navegador real; paridade WhatsApp x web comprovada para a inferência.

## Fora de escopo agora

- Trocar qualquer outra tela do front por Streamlit.
- Duplicar regras, classificação, OpenAI ou n8n dentro do Streamlit.
- Resposta em streaming palavra a palavra e voz ao vivo.
- Login do cidadão e várias conversas paralelas.
- Endpoint de histórico no backend (o histórico fica no navegador, D-ST-3).
- Aumentar o teto de 120 caracteres para inferência (D-ST-2).
- Tema visual completo do Streamlit.
- Anexos em denúncia (mantido).
- Mudar o WhatsApp além do que a inferência (F-47, F-48) traz pelo fluxo comum.

## Riscos

- R-ST-02 (alto): proxy fora do repositório pode não repassar websocket. Mitigação: F-43 é o primeiro passo e já testa pelo proxy real.
- R-ST-03 (alto): IP real. Mitigação: F-46 com teste de cabeçalho forjado.
- R-ST-01 (alto): reduzido pelo mesmo host e `localStorage` (F-45). Se o ambiente exigir outra porta ou domínio, o histórico depende do componente no iframe e pode falhar no Safari.
- R-ST-04 (médio): F-47 e F-48 alteram o WhatsApp. Mitigação: teste de paridade e suítes atuais como regressão.
- R-ST-06 (médio): memória. Upload de 50 MB passa pela RAM do Streamlit (F-49). Mitigação: F-51, teto de upload e limite do contêiner; pior caso é cair só o Streamlit.
- R-ST-08 (médio): relatos longos ficam sem IA. Mitigação: pedido de resumo e menu.
- Novo R-ST-11 (médio): histórico com telefone no navegador compartilhado. Mitigação: só texto, 30 mensagens, 15 min, "Apagar" e aviso.
- Novo R-ST-12 (médio): F-49 depende da F-27 e da Parte 4 estarem prontas no backend. Se não estiverem, F-49 cresce muito. O dev confirma o estado e avisa o PO antes de começar.
- R-ST-05, R-ST-07, R-ST-09, R-ST-10: como na seção 86.

## Pendências para o usuário

Nenhuma bloqueante. Assumido, mudável: prazo de 15 min só para o histórico; 30 mensagens guardadas; meta de 300 MB para 10 conversas (F-51). Preciso saber, quando houver, quem controla o proxy da VPS e se há domínio ou só IP (F-43, F-45).

## Aviso ao dev-senior

Ordem: F-43, F-44, F-46, F-45, F-47, F-48, F-49, F-50, F-51 (medir junto de cada passo), F-52. F-47 pode começar já, em paralelo. Registre em `docs/decisoes.md` a escolha de caminho x porta e a solução do `localStorage`. Dúvida de escopo: pergunte ao PO.
