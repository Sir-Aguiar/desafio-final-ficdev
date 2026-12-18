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
# Backlog da Parte 9 (17/12/2026)

Arquivo separado. O lead concatena em `docs/backlog.md` (última história lá: F-52). Cobre os IDs `-GP` de `docs/requisitos.md` (Parte 9) e as etapas 6, 7, 8 e 9 de `docs/plano-daniel.md`. Dados fictícios em todos os exemplos. Este documento diz O QUE e em que ordem; o COMO é do dev sênior.

Fontes: Parte 9 de `docs/requisitos.md`, `docs/inventario-pos-merge.md`, `docs/plano-daniel.md`, `docs/rf08.md`, `docs/matriz-testes.md`, `docs/relatorio-tecnico.md`.

## Mapa de temas e histórias

| Tema | Histórias | Prioridade |
|---|---|---|
| T-A Tabelas com status coloridos | F-53, F-54 | Must |
| T-B Editor de minuta com versões | F-55, F-56, F-57, F-58 | Must (F-58 Should) |
| T-C Pré-veredito sempre gerado e confirmação | F-59, F-60, F-61, F-62 | Must |
| T-D Seed e deploy da master | F-63, F-64, F-65 | Must (F-65 depende do usuário) |
| T-E Aviso pelo WhatsApp (etapa 6) | F-66, F-67 | Should |
| T-F Complemento em linguagem natural (etapa 7) | F-68 | Should |
| T-G Agente e dicionário (etapa 8) | F-69, F-70 | Must |
| T-H Evidências e relatório (etapa 9) | F-71, F-72, F-73 | Must |

## Decisões de escopo tomadas aqui (registrar em `docs/decisoes.md` pelo lead)

1. Valem os padrões sugeridos das perguntas P-GP-02, P-GP-03, P-GP-06 e P-GP-07: sem status "urgente"; pré-veredito prudente é `NAO_VIAVEL` com justificativa "informações insuficientes" e flag; a versão original da IA é sempre guardada; limite de 20.000 caracteres. O usuário pode contestar, mas o dev não espera resposta.
2. P-GP-01 (manifestações): nesta rodada, solicitações usam as frases "confirmo aptidão" e "confirmo inaptidão". Manifestações (C-10 e C-11) recebem pré-veredito e flag, mas a confirmação com frase de procedência fica fora até o usuário responder. Decisão provisória: o servidor aceita o mesmo par de frases para manifestações, mapeando Viável/Não viável, para não bloquear o fluxo. Pendente de confirmação do usuário.
3. A regra "sem evidência vai para um servidor" (etapa 4 do plano) fica substituída para o veredito (RN-GP-08). Ela continua valendo para a dúvida do cidadão. O texto "sem base para sugerir" do RF-36 deixa de valer para o veredito.
4. Etapa 3 (prompt injection): os testes automáticos já existem (`rag/resposta.service.spec.ts`, T-RAG-04). Fica só F-73 item de registro: verificação com modelo real como pendente de homologação.
5. Fora desta rodada, por já estarem com outras pessoas: entrega da resposta pelo WhatsApp em canal humano, quadro PEAS (Beatriz), minuta gerencial RF08 (Kevin).

## Tema T-A: tabelas com status coloridos

### F-53 Selo de situação com cor, texto e ícone (Must)
Dependências: nenhuma. Cobre RF-GP-01, 02, 03, 05, RN-GP-06, RNF-GP-01, 02, 05, CB-GP-12, 13, CA-GP-01, 02.
Como gestor, quero ver a situação de cada item como selo colorido com texto e ícone, para achar rápido o que precisa de ação.
- Dado um item `EM_ANALISE`, quando a lista abrir, então mostra selo amarelo com o texto "Em análise" e um ícone. Para `APROVADO`: verde "Aprovada". Para `ENCERRADO`: cinza "Encerrada". Os demais estados seguem o mapa do RF-GP-02.
- Dado um item cuja última decisão foi `REPROVADA`, quando a lista abrir, então o selo é vermelho com o texto "Reprovada" (RF-GP-03).
- Dado um estado desconhecido vindo do backend, quando a lista abrir, então mostra selo cinza neutro com o texto do estado e a tabela não quebra.
- Dadas as duas tabelas (manifestações e solicitações) e a tela de detalhe, quando comparadas, então a mesma situação tem a mesma cor, texto e ícone (um só componente).
- Dado cada selo, quando medido, então o contraste do texto é de pelo menos 4,5:1 e o do ícone e da borda de pelo menos 3:1. O resultado da medição entra em `docs/qa.md`.
- Dado leitor de tela, quando o selo é lido, então o texto aparece e o ícone é `aria-hidden` ou tem alternativa.
- Dada a lista, quando carrega, então a cor vem do estado já retornado, sem chamada extra e sem campo novo gravado.
- Dada a legenda, quando a tela abre, então fica visível (ou em botão "Legenda") com todas as cores e textos.
Prioridade: Must. É pedido direto do usuário e não depende de dado novo.

### F-54 Selo de resultado da triagem, flag e filtro por estado (Should)
Dependências: F-53; F-59 para o selo de flag (sem F-59, entrega só Viável e Não viável). Cobre RF-GP-04, 06, 21, CA-GP-03.
Como gestor, quero ver o resultado da triagem e o aviso de pré-veredito incompleto na lista, para saber onde há menos base.
- Dado um item "Viável", quando a lista abrir, então há segundo selo verde com ícone de confere. Para "Não viável": selo vermelho com ícone diferente (por exemplo "x").
- Dado um item com a flag de incompleto, quando a lista abrir, então mostra o selo neutro "Pré-veredito incompleto" além do resultado.
- Dado o filtro "Situação", quando o gestor escolhe um estado na lista, então só itens desse estado aparecem. O filtro por texto continua funcionando.
- Dada a coluna do resultado, quando exibida, então o texto "apto" ou "inapto" não aparece em nenhuma tela do cidadão (só no painel, só como frase de confirmação).
Prioridade: Should. Filtro por lista e selo da flag melhoram o uso, mas o selo de situação já entrega o valor.

## Tema T-B: editor de minuta com versões

### F-55 Gravar versão da minuta com autor, origem e limite (Must)
Dependências: nenhuma de história; exige migration M1 (ver ordem). Cobre RF-GP-09, 10, 15, 16, RN-GP-05, 07, RNF-GP-03, 04, 06, R-GP-05, CB-GP-02, 03, CA-GP-07, 08.
Como gestor, quero que cada edição da minuta vire uma versão com meu nome, data e origem, para ter histórico sem perder o texto da IA.
- Dado um texto diferente do atual, quando o gestor salva, então nasce uma `VersaoRespostaProcesso` nova com número seguinte, autor (usuário autenticado), data e hora e origem "gestor". Texto igual não cria versão.
- Dada a versão gerada pela IA, quando criada, então grava origem "IA" e nunca é alterada depois.
- Dado texto acima de 20.000 caracteres, quando o gestor salva, então o servidor recusa com mensagem clara e nada é gravado.
- Dado texto com HTML ou script, quando o gestor salva, então o servidor aceita só os marcadores permitidos (negrito, itálico, dois níveis de título, lista com marcadores, lista numerada, parágrafo) e descarta o resto.
- Dado texto com e-mail, telefone, promessa de atendimento ou orientação clínica, quando salva, então a validação do RF10 recusa com o motivo, e o texto do gestor é devolvido para o editor sem perda.
- Dadas duas pessoas com a mesma minuta aberta, quando a segunda salva, então recebe conflito (versão do item) e nada é sobrescrito; escolhe recarregar ou salvar como nova versão.
- Dada a edição, quando gravada, então `EventoAuditoria` registra usuário, data, número da versão e nenhum conteúdo.
- Dado item encerrado, quando o gestor tenta editar, então o servidor recusa.
Prioridade: Must. Sem versão com autor e origem não há RF-GP-10 nem histórico seguro.

### F-56 Editor rico simples no detalhe do item (Must)
Dependências: F-55. Cobre RF-GP-08, RNF-GP-02, 07, CB-GP-04, CA-GP-04.
Como gestor, quero editar a minuta como em um e-mail, para ajustar o texto sem sair do painel.
- Dado o detalhe do item, quando abre a minuta, então há editor com negrito, itálico, dois níveis de título, lista com marcadores, lista numerada, parágrafos, desfazer e refazer. Não há tabela, imagem, cor nem fonte.
- Dado o gestor que aplica negrito e uma lista e salva, quando a tela recarrega, então a versão 2 aparece com o nome do gestor, a data e a origem "gestor".
- Dado texto colado de Word ou e-mail, quando colado, então ficam só os marcadores permitidos e o texto não quebra.
- Dado o uso por teclado, quando o gestor navega, então todos os botões têm rótulo anunciado e a ação funciona sem mouse.
- Dada a biblioteca escolhida, quando entregue, então roda no Next.js do projeto, com licença compatível, sem serviço externo e sem enviar texto a terceiros. A escolha é do dev e é registrada em `docs/implementacao.md`.
- Dada a recusa do servidor (F-55), quando acontece, então o editor mostra o motivo e mantém o texto digitado.
Prioridade: Must. É o pedido central do tema.

### F-57 Histórico, voltar ao original da IA e uso do texto editado (Must)
Dependências: F-55, F-56. Cobre RF-GP-11 (lista), 12, 13, 14, CB-GP-05, 06, CA-GP-05, 06.
Como gestor, quero ver as versões, voltar ao texto da IA e ter o texto editado no PDF e na entrega, para que o cidadão receba o que aprovei.
- Dado o histórico, quando aberto, então lista número, autor, data, origem e permite ver cada versão.
- Dada a ação "Voltar ao original da IA", quando usada, então cria versão nova com o texto da primeira versão de origem IA, e as anteriores continuam visíveis e intactas.
- Dado item sem versão de origem IA (item antigo do seed), quando o gestor abre a ação, então fica desabilitada com explicação.
- Dada uma edição aprovada, quando o PDF é gerado, então contém o texto editado da última versão aprovada e nunca o original da IA.
- Dada a consulta pública, quando o item tem edição, então devolve a última versão aprovada e vigente; editar uma resposta já publicada suspende a consulta até nova aprovação e mantém a data de publicação da versão publicada.
- Dado texto editado com título ou lista, quando vai ao WhatsApp, então título vira linha em negrito e listas viram listas simples, com o sentido preservado. No PDF os marcadores permitidos aparecem.
Prioridade: Must. Sem isso a edição não chega ao cidadão.

### F-58 Comparar duas versões (Should)
Dependências: F-57. Cobre RF-GP-11 (comparação).
Como gestor, quero comparar duas versões da minuta, para ver o que mudou.
- Dadas duas versões escolhidas, quando comparadas, então as diferenças aparecem destacadas.
- Dada uma só versão, quando o gestor abre a comparação, então a ação fica desabilitada.
Prioridade: Should. Desejável pela Parte 9; não bloqueia nada.

## Tema T-C: pré-veredito sempre gerado e confirmação humana

### F-59 Pré-veredito sempre gerado com flag e motivos (Must)
Dependências: nenhuma de história; exige M2 (ver ordem) se o dev gravar fora do JSONB. Cobre RF-GP-17, 18, 19, 20, 23, 24, RN-GP-03, 04, 08, RNF-GP-08, CB-GP-01, 14, CA-GP-09, 10, 11, 19, R-GP-01.
Como gestor, quero que toda solicitação chegue com um pré-veredito e, se faltar base, com um aviso e os motivos, para eu sempre ter ponto de partida.
- Dada uma solicitação (C-01, C-04, C-05, C-06, C-08; C-09 se confirmado), quando registrada, então a IA grava pré-veredito `VIAVEL` ou `NAO_VIAVEL` com análise e fontes (indicando se estaduais ou nacionais), de forma assíncrona. O item aparece no painel antes.
- Dado C-01 com medicamento da RENAME e documentos no acervo, quando processado, então o pré-veredito sai sem a flag. Com medicamento "não sei", sai com a flag e o motivo (c).
- Dado C-06 sem o Manual de TFD de MT no acervo, quando processado, então sai com a flag e o motivo (a).
- Dada falha simulada da IA, quando processado, então o item aparece com a flag e o motivo (e), veredito em branco só nesse caso, e novas tentativas automáticas com limite. O gestor decide manualmente.
- Dada a impossibilidade de concluir por outro motivo, quando processado, então grava `NAO_VIAVEL` com justificativa "informações insuficientes", a flag "Informações incompletas para pré-veredito automático" e a lista de motivos (a) a (f).
- Dada uma denúncia (ou qualquer relato de denúncia), quando processada, então o relato não vai à OpenAI (nenhuma linha em `UsoOpenAi` para ele) e o pré-veredito usa o motor local com a flag e o motivo (f).
- Dado um complemento recebido, quando chega, então o pré-veredito é refeito, a versão anterior fica no histórico e um veredito já confirmado perde a validade.
- Dadas as manifestações C-10 e C-11, quando processadas, então também recebem pré-veredito com flag (decisão provisória 2 acima).
- Dado o cidadão, quando recebe qualquer mensagem, PDF ou consulta, então nenhum texto contém "apto" ou "inapto" (teste de `conversa.n8n.spec.ts` continua passando).
Prioridade: Must. É a mudança de regra pedida pelo usuário.

### F-60 Flag e motivos visíveis no detalhe (Must)
Dependências: F-59. Cobre RF-GP-21.
Como gestor, quero ver o aviso e os motivos no detalhe do item, para decidir com a base correta.
- Dado item com a flag, quando abre o detalhe, então o aviso aparece em destaque, antes do campo de confirmação, com os motivos em texto legível.
- Dado item sem a flag, quando abre o detalhe, então não há aviso.
- Dado o detalhe, quando mostra o pré-veredito, então indica se as fontes são estaduais ou nacionais.
Prioridade: Must. Sem isso a flag não cumpre o papel de alerta.

### F-61 Edição sempre permitida e confirmação digitada (Must)
Dependências: F-59, F-60. Cobre RF-GP-25 a 30, 33, RN-GP-01, 02, CB-GP-07, 08, 09, CA-GP-12, 13, 14, 16.
Como gestor, quero editar veredito e análise e confirmar digitando a frase, para que a decisão seja minha e consciente.
- Dado qualquer item de solicitação, quando o gestor abre o detalhe, então pode editar veredito (Viável ou Não viável) e análise, com ou sem a flag.
- Dado veredito Viável, quando o campo está vazio ou com outro texto, então o botão "Confirmar" fica desabilitado. Ao digitar "confirmo aptidão" (ou "Confirmo APTIDAO " com acento e caixa trocados e espaços extras), habilita. "confirmo inaptidão" não habilita.
- Dado veredito Não viável, quando digita "confirmo inaptidão", então habilita. A justificativa é obrigatória (RN-18).
- Dadas as frases "Confirmo a aptidão", "confirmo apto" e "confirmo", quando digitadas, então são recusadas.
- Dado o gestor que troca o veredito depois de digitar, quando troca, então o campo é limpo e a confirmação reinicia.
- Dada uma chamada direta à API sem a frase, ou com a frase do veredito oposto, quando enviada, então o servidor responde 4xx com mensagem clara e não altera o item.
- Dado o servidor, quando compara a frase, então ignora caixa, acentos e espaços repetidos ou nas pontas, igual à tela.
- Dada solicitação sem veredito confirmado, quando o gestor tenta aprovar a resposta, então o servidor recusa.
- Dado ao lado do campo, quando a tela mostra, então há um resumo do que está sendo confirmado (veredito e análise).
- Dado o campo, quando lido por leitor de tela, então tem rótulo e a mensagem de erro está associada.
Prioridade: Must. É a regra de decisão humana.

### F-62 Auditoria da confirmação (Must)
Dependências: F-61. Cobre RF-GP-31, 32, RNF-GP-06, CB-GP-10, 11, CA-GP-15, 17.
Como responsável, quero registrar quem confirmou o quê, para poder auditar a decisão.
- Dada uma confirmação, quando gravada, então `EventoAuditoria` tem usuário, data e hora, item, veredito sugerido pela IA, veredito confirmado, se houve alteração do veredito ou da análise, se a flag estava ativa e a frase normalizada aceita.
- Dada confirmação com a flag ativa, quando gravada, então a auditoria marca "confirmado com informação incompleta".
- Dado o evento, quando lido, então não contém relato, nome, telefone nem conteúdo da minuta.
- Dado complemento recebido depois da confirmação, quando chega, então exige nova confirmação.
- Dado item já aprovado ou respondido, quando o gestor edita veredito ou análise, então só vale pela regra de reabertura ou correção do RF10.
Prioridade: Must. Pedido do usuário e base de LGPD.

## Tema T-D: seed e deploy da master

### F-63 Seed da master com gestor dos segredos (Must)
Dependências: nenhuma. Cobre RF-GP-36, 37, CB-GP-15, 16, CA-GP-20, R-GP-08. Não inclui deploy.
Como responsável, quero que o seed da master crie o gestor com a senha dos segredos e nunca a senha padrão, para não expor o painel público.
- Dado banco novo, quando o seed roda, então cria o catálogo, os 24 processos fictícios e o gestor com e-mail, nome e senha vindos de `GESTOR_EMAIL`, `GESTOR_NOME`, `GESTOR_SENHA`.
- Dado banco já semeado, quando o seed roda de novo, então não duplica nada e não troca a senha do gestor existente.
- Dado o deploy da master sem `GESTOR_SENHA` e sem gestor existente, quando executa, então falha antes do seed com mensagem clara. Com gestor já existente, não exige a senha.
- Dado o seed, quando roda, então é o mesmo seed atual, sem documentos nem trechos do RAG.
- Dados os valores dos segredos, quando o deploy roda, então não aparecem em log, documento nem commit.
Prioridade: Must. Risco de segurança em IP público.

### F-64 Workflow de deploy da master (Must, sem execução automática)
Dependências: F-63. Cobre RF-GP-34, 35, 38, R-GP-10.
Como responsável, quero um workflow de deploy da master como única stack da VPS, para publicar o que foi aprovado.
- Dado o repositório, quando entregue, então existe workflow da master (arquivo novo) com projeto Compose, diretório e `.env` próprios, e o gatilho em push na `master`.
- Dado o entregue, quando revisado, então não houve push, deploy nem execução do workflow pelo dev. Gatilho e execução só depois de pedido do usuário.
- Dado o `deploy-develop.yml`, quando a stack da master existir, então ele deixa de ser gatilho ou aponta para a master (decisão do usuário em F-65).
- Dada a lista do RF-GP-38, quando o dev entrega, então `docs/deploy-vps.md` lista o que o seed não cobre (acervo, chaves OpenAI, workflows n8n e credenciais com a chave de criptografia, WhatsApp, dashboards do Superset).
- Dada a VPS com cerca de 1,4 GB livres, quando só a master roda, então a memória é medida e registrada.
Prioridade: Must. Sem ele não há master no ar.

### F-65 Renomear o projeto Compose mantendo volumes (Must, depende do usuário)
Dependências: F-64 e decisão P-GP-04. Cobre RF-GP-35, R-GP-07.
Como responsável, quero que a master use o banco da develop sem perder dados, para não recomeçar a base.
- Dado o aval do usuário, quando executado, então o projeto é renomeado para master mantendo os mesmos volumes (nome, `external` ou migração conferida). Nunca se apaga volume.
- Dado um nome de projeto diferente, quando sobe, então o dev confere antes que os volumes antigos serão usados e não volumes novos e vazios (`docs/deploy-vps.md`, passo 3).
- Dado o antes e o depois, quando concluído, então um backup do banco existe e a contagem de linhas das tabelas principais é igual.
- Dado o usuário que não confirmou, quando chega a hora, então o dev não executa, apenas deixa o roteiro pronto e pergunta.
Precisa do usuário: aval do nome do projeto, acesso SSH, estado da master na VPS e backup. Prioridade: Must, porém só executa com confirmação.

## Tema T-E: aviso pelo WhatsApp ao publicar (etapa 6)

### F-66 Enviar aviso ao publicar a resposta aprovada (Should)
Dependências: F-57 (publicação vigente) e M3. Cobre etapa 6 itens 1 a 4. Reuso: `enviarTexto`, `CanalDeEnvio`, `whatsapp-canal.service.ts`, auditoria.
Como cidadão, quero ser avisado no WhatsApp quando minha resposta for publicada, para não ter de voltar para consultar.
- Dada uma resposta aprovada e publicada, quando a janela de 24 h da Meta está aberta, então o cidadão recebe uma mensagem curta com o protocolo: "A resposta ao seu protocolo MT-... foi publicada. Responda 'consultar' para ver." Sem justificativa, sem veredito, sem dados pessoais e sem "apto" ou "inapto".
- Dada a janela fechada, quando a publicação ocorre, então nenhum texto livre é enviado, o aviso fica registrado como "fora da janela" e a consulta pelo protocolo continua valendo. Envio por modelo aprovado fica fora até o usuário decidir.
- Dado o mesmo evento reentregue, quando processado, então não duplica o envio (chave: item + número da versão publicada).
- Dada nova versão publicada depois de edição e reaprovação, quando ocorre, então novo aviso é permitido, uma vez por versão.
- Dado o canal web (sem WhatsApp), quando a resposta é publicada, então não envia aviso.
- Dado o envio, quando feito, então fica na auditoria sem telefone nem conteúdo.
Prioridade: Should. Melhora o atendimento, mas o cidadão já consulta o protocolo.

### F-67 Falha de envio sem bloquear a publicação (Should)
Dependências: F-66. Cobre etapa 6 item 5.
Como responsável, quero que falha no envio não trave a publicação, para a resposta sair mesmo com o WhatsApp fora.
- Dada falha do canal, quando ocorre, então a publicação continua concluída e o erro é registrado (código, tentativa, sem texto da mensagem).
- Dada falha, quando ocorre, então há novas tentativas com limite fixo e espaçamento; ao fim do limite o estado fica "falhou" visível ao gestor.
- Dado o teste de aceite, quando aprova uma resposta de teste, então o aviso vai ao número de teste uma única vez, e a falha simulada fica registrada.
Prioridade: Should.

## Tema T-F: complemento em linguagem natural (etapa 7 restante)

### F-68 Reconhecer pedido de complemento e coletar anexos (Should)
Dependências: nenhuma de história (o Kevin já fez o comando `complementar MT-... N texto`). Cobre etapa 7 itens 1 e 2.
Como cidadão, quero dizer "quero complementar meu pedido" com minhas palavras, para não precisar decorar o comando.
- Dada a frase em linguagem natural ("quero enviar mais um documento no meu pedido"), quando recebida, então o agente reconhece a intenção e pede o protocolo se faltar.
- Dado protocolo em `AGUARDANDO_COMPLEMENTO` ou `EM_CORRECAO` e da mesma origem, quando informado, então coleta só o que falta e os anexos pela regra da Parte 4, e conclui por `POST /painel/itens/:id/complemento` ou pelo caminho já existente do Kevin.
- Dado protocolo em outro estado ou de outra origem, quando informado, então explica que não é possível e não revela dados do item.
- Dado o complemento recebido, quando concluído, então o item volta a análise com histórico preservado e o gestor vê a movimentação. Repetir o mesmo complemento não duplica (idempotência do Kevin).
- Dado o comando explícito existente, quando usado, então continua funcionando sem mudança.
- Dadas as respostas ao cidadão, quando enviadas, então não há "apto" nem "inapto".
Prioridade: Should. Se o tempo apertar, registrar como limitação no relatório (plano-daniel, etapa 7).

## Tema T-G: agente e dicionário (etapa 8)

### F-69 Ferramentas do agente produzem os campos do dicionário (Must)
Dependências: F-59 (campo da flag no dicionário). Cobre etapa 8 itens 1 e 3, RF10.
Como equipe, quero que o agente grave os campos do dicionário v1, para que o painel e a revisão recebam dados completos.
- Dada uma solicitação, quando o agente conclui, então as ferramentas produzem os campos: informações verificadas, fontes, pendências, resultado proposto (`resultado_proposto`), minuta (`minuta_resposta`) e a flag de incompleto com motivos, validados pelo esquema Zod do dicionário.
- Dado saída que não passa no esquema, quando ocorre, então não é gravada como válida e o erro é registrado.
- Dada a documentação do agente (etapa 2) e `docs/relatorio-tecnico.md`, quando entregues, então descrevem o esquema e a relação com o agente.
Prioridade: Must.

### F-70 Teste de paridade dicionário x enum Situacao (Must)
Dependências: nenhuma. Cobre etapa 8 item 2.
Como equipe, quero um teste que compare os estados do dicionário com o enum, para que não divirjam em silêncio.
- Dado o teste, quando roda, então compara os valores de `situacao` do dicionário com `enum Situacao` do Prisma e falha com a diferença exata se divergirem.
- Dado um estado novo no enum sem equivalente no dicionário, quando o teste roda, então falha.
- Dado o mapa de cores de F-53, quando o teste roda, então cobre todos os estados do enum (ou usa o fallback do CB-GP-12) e isso é verificado.
Prioridade: Must. Barato e protege três lugares.

## Tema T-H: evidências e relatório (etapa 9)

### F-71 Completar `docs/matriz-testes.md` (Must)
Dependências: histórias de código estáveis para executar; pode começar já. Cobre etapa 9 item 2.
Como avaliador, quero a matriz completa, para ver o que foi testado e com que resultado.
- Dada a matriz, quando preenchida, então as seções Daniel, Felipe e Kevin deixam de ter "(a preencher)" e as linhas sem evidência (23 hoje) ganham resultado, data e referência real, ou "não verificado" com o motivo.
- Dados os casos novos, quando adicionados, então cobrem áudio, Streamlit, RF10, RF08, dicionário, entrega, pré-veredito, edição da minuta, confirmação e deploy.
- Dado o texto da Beatriz e do Kevin, quando a matriz é editada, então o texto deles não é reescrito: só se preenchem campos vazios.
- Dado o resultado citado, quando vem de execução, então aponta para arquivo em `docs/evidencias/`.
Prioridade: Must.

### F-72 Atualizar `docs/relatorio-tecnico.md` (Must)
Dependências: F-69; F-71 para links. Cobre etapa 9 item 3.
Como avaliador, quero o relatório sem lacunas nem informação desatualizada, para confiar no que lê.
- Dado o relatório, quando atualizado, então as linhas `(a preencher)` (arquitetura, entregas Daniel, Felipe e Kevin, custos, riscos) são preenchidas, com custos da OpenAI vindos de `UsoOpenAi` (consultas de `docs/uso-openai.md`).
- Dado o RF08 já entregue, quando o relatório é lido, então não diz mais que a minuta gerencial está pendente nem que o botão está desativado.
- Dado o relatório, quando concluído, então cita áudio, Streamlit, dicionário de resposta, entrega pública, edição da minuta e pré-veredito com flag.
- Dado o texto da Beatriz (PEAS) e do Kevin, quando atualizado, então não é reescrito, só completado onde estava vazio.
- Dadas as limitações restantes (ex.: complemento em linguagem natural, se não feito), quando existirem, então estão listadas.
Prioridade: Must.

### F-73 Pasta `docs/evidencias/` com saídas reais e registro da etapa 3 (Must)
Dependências: execuções reais; roda por último. Cobre etapa 9 itens 1 e 4, etapa 3.
Como avaliador, quero evidências reais e sem dados pessoais, para comprovar o que o relatório afirma.
- Dado `docs/evidencias/`, quando criada, então contém logs e saídas reais de: tsc, lint, testes unitários, e2e, integração, pytest, build do front, e uma amostra de log de conversa de teste sem telefone, nome nem relato.
- Dadas capturas de tela, quando incluídas, então usam só dados fictícios e têm nome que diz o que mostram.
- Dada a matriz, quando cita `docs/evidencias/ana/...png`, então o caminho existe ou a matriz é corrigida.
- Dada a etapa 3 (prompt injection), quando registrada, então a evidência automatizada existente é citada (`rag/resposta.service.spec.ts`, T-RAG-04) e a verificação com modelo real da OpenAI aparece como pendente de homologação, sem marcar como feita.
- Dado qualquer arquivo de evidência, quando revisado, então não contém chave, senha, token nem dado pessoal.
Prioridade: Must.

## Priorização (MoSCoW) com justificativa

- Must: F-53 (pedido direto, sem dado novo); F-55, F-56, F-57 (edição chegar ao cidadão); F-59, F-60, F-61, F-62 (regra de decisão nova e auditável); F-63, F-64, F-65 (master no ar com segurança); F-69, F-70 (RF10 incompleto sem eles); F-71, F-72, F-73 (entrega do trabalho).
- Should: F-54 (melhora de uso); F-58 (desejável); F-66, F-67 (aviso é conforto, consulta já existe); F-68 (pode virar limitação).
- Could: aviso de "dados de demonstração" no painel (RF-GP-39).
- Won't (agora): ver o fim do documento.

## MVP desta parte (menor recorte entregável primeiro)

1. F-53 e F-70 (visual e proteção, sem migration).
2. M1 + F-55 + F-56 + F-57 (minuta editável e entregue).
3. M2 + F-59 + F-60 + F-61 + F-62 (pré-veredito e confirmação).
4. F-63 e F-64 (seed e workflow prontos, sem executar).
5. F-69, F-71, F-72, F-73.
Depois: F-54, F-58, F-66, F-67, F-68. F-65 só quando o usuário confirmar.

## Trilhas paralelas (um dev-senior por trilha, em git worktree próprio, arquivos disjuntos)

Cada trilha tem sua branch a partir de `feat/chat-streamlit` (3251d22). Nenhuma trilha toca arquivo de outra. Se precisar, pede à dona.

| Trilha | Histórias | Dona de (arquivos) | Não toca |
|---|---|---|---|
| A. Dados e fluxos | M1, M2, M3 (migrations); ajustes de WF n8n se F-68/F-66 pedirem | `backend/prisma/schema.prisma`, `backend/prisma/migrations/**`, `n8n/workflows/*.json` (única dona dos JSON) | código de módulos |
| B. Backend gestor | F-55, F-57 (lado servidor), F-59, F-61, F-62, F-69 (servidor) | `backend/src/modules/item/**`, `backend/src/modules/ia/**` (pré-veredito), `dto/dicionario.ts` e `dicionario*.ts`, microsserviço Python do PDF da minuta | schema, migrations, frontend, conversa, notificação |
| C. Frontend gestor | F-53, F-54, F-56, F-57 (tela), F-58, F-60, F-61 (tela) | `frontend/**` (principalmente `app/(acesso_gestor)/**`) | backend |
| D. Deploy e seed | F-63, F-64, F-65 | `backend/prisma/seed.ts`, `demo.ts`, `.github/workflows/**`, `docker/**`, `docs/deploy-vps.md` | schema e migrations (só consome) |
| E. Canal e conversa | F-66, F-67, F-68 | `backend/src/modules/conversa/**`, `whatsapp-canal.service.ts`, novo módulo de notificação (pasta nova), `enviar-texto.ts` | `item/**`, schema |
| F. Agente e testes de paridade | F-69 (ferramentas do agente), F-70 | pasta do agente (ferramentas) e novo arquivo de teste de paridade | `dicionario.ts` (só lê; mudanças pedem à B) |
| G. Documentação e evidências | F-71, F-72, F-73 | `docs/matriz-testes.md`, `docs/relatorio-tecnico.md`, `docs/evidencias/**`; roda por último | código |

Notas de fronteira:
- A flag de incompleto vive no JSONB do dicionário (campo novo em `dicionario.ts`, dona B). Se o dev optar por colunas, a trilha A cria em M2 a pedido da B.
- Gravação de evento de auditoria usa a tabela existente; sem migration.
- F-69 depende do campo de flag da B. F escreve contra o contrato abaixo e integra depois.
- `docs/deploy-vps.md` é da D; G só lê. `docs/implementacao.md` e `docs/qa.md` recebem seção própria por trilha (cada uma só sua seção) para evitar conflito no merge.

## Ordem das migrations (trilha A)

Todas aditivas e idempotentes (o `docker/deploy-vps.sh` as aplica em ordem). Timestamps depois de `20261222000000_complemento_rf10`:

1. `20261223000000_minuta_autor_origem` (M1): em `VersaoRespostaProcesso`, autor (usuário), origem (IA ou GESTOR), coluna de texto editado se o dev precisar. Linhas antigas ficam com origem nula (CB-GP-06). Sai primeiro: B e C dependem.
2. `20261223010000_preveredito_confirmacao` (M2): campos de confirmação do veredito (quem, quando, frase normalizada, versão do pré-veredito) e controle de tentativas do pré-veredito, se não couber no JSONB.
3. `20261223020000_aviso_publicacao` (M3): registro do aviso de publicação (item, número da versão, estado, tentativas, data), com chave única item + versão para idempotência.

A trilha A entrega M1 em um primeiro PR curto antes de B e C integrarem. M2 e M3 podem sair em paralelo depois. Nenhuma outra trilha cria migration.

## Contratos de API entre trilhas (nomes de partida; a trilha B define o definitivo e avisa C, E)

- Salvar minuta: `PUT /painel/itens/:id/minuta` com texto rico (marcadores permitidos), versão esperada do item. Resposta: nova versão (número, autor, origem, data). Erros: 409 conflito, 422 validação do RF10 com motivo, 413 ou 422 acima de 20.000 caracteres.
- Histórico: `GET /painel/itens/:id/minuta/versoes` e `GET .../versoes/:n`. Cada item traz número, autor, data, origem.
- Voltar ao original da IA: `POST /painel/itens/:id/minuta/restaurar-original`. 409 ou 422 se não houver versão de origem IA.
- Pré-veredito no detalhe: campos `preVeredito` (VIAVEL ou NAO_VIAVEL ou nulo), `analise`, `fontes[]` (com tipo estadual ou nacional), `informacoesIncompletas` (booleano) e `motivosIncompletos[]` (códigos a a f).
- Confirmar: `POST /painel/itens/:id/veredito/confirmar` com veredito, análise, justificativa e `frase`. 4xx se a frase não corresponder. A lista devolve `situacao`, `resultadoTriagem` e `informacoesIncompletas` sem chamada extra.
- Aviso de publicação (E): consome o evento de publicação do item (B). Contrato: B expõe um ponto de extensão ou evento "resposta publicada" com item, número da versão e origem do protocolo; E assina e não altera `item.service.ts`.
- Complemento (E): reaproveita `POST /painel/itens/:id/complemento` do Kevin sem mudar contrato.

## Dependências e ordem de execução

1. Rodada 1 (paralelo): A (M1), C (F-53), D (F-63, F-64 sem executar), F (F-70), G (F-71, F-72 já preenchendo o que existe).
2. Rodada 2 (depois de M1): B (F-55, F-57), C (F-56); depois M2 em A, B (F-59, F-61, F-62), C (F-60, F-61 tela, F-54).
3. Rodada 3: M3 em A, E (F-66, F-67, F-68), F (F-69 com o campo de flag da B).
4. Rodada 4: merge das trilhas na ordem A, B, D, F, E, C; execução de tipos, lint e testes; G fecha F-72 e F-73 com saídas reais.
5. F-65 só após confirmação do usuário.

## Depende de decisão do usuário

- F-65: nome do projeto Compose da master, acesso SSH, estado da master na VPS, backup. Padrão: renomear mantendo volumes.
- P-GP-01: frases de confirmação para manifestações (padrão provisório descrito acima).
- Execução de deploy, push e commit: nunca automática.
- Aviso fora da janela de 24 h por modelo aprovado da Meta: fora até decisão.
- P-GP-05: reenvio do `Catalogo_documentos_SES-MT.md` para conferir a tabela 9.6.
- Aceite com OpenAI real (etapa 3 e pré-veredito): só em homologação, com chave e autorização.

## Definição de Pronto desta parte

Vale a Definição de Pronto geral (código revisado, testes passando, critérios de aceite validados, sem erro de tipo ou lint), mais:
- Testes automáticos não chamam a OpenAI nem o WhatsApp reais.
- Texto rico sanitizado no servidor, com teste de HTML malicioso.
- Nenhum log, auditoria ou documento com relato, nome, telefone, segredo ou conteúdo da minuta.
- Contraste AA medido e registrado para os selos.
- Cada migration é aditiva, aplicada em banco novo e em banco semeado sem perda.
- Nenhum push, commit ou deploy feito pelos devs sem pedido do usuário.
- `docs/implementacao.md` e `docs/qa.md` com a seção da trilha.

## Riscos

| ID | Risco | Mitigação |
|---|---|---|
| R-P9-01 | Trilhas B, C e E dependem de M1 e de contratos de API; atraso da A trava todos. | A entrega M1 primeiro, em PR curto. Contratos acima congelados antes da rodada 2. |
| R-P9-02 | Conflito de merge em `item.service.ts`, `dicionario.ts` e docs compartilhados. | Dono único por arquivo; seções separadas em `implementacao.md` e `qa.md`. |
| R-P9-03 | Renomear Compose cria volumes vazios. | F-65 só com aval; backup e contagem antes e depois. |
| R-P9-04 | Quase todo pré-veredito sai com a flag por falta de norma estadual no RAG (R-GP-01). | Mostrar motivos; carga de documentos fica fora (Ana e Felipe). |
| R-P9-05 | Texto rico: XSS e perda de formatação no PDF e no WhatsApp. | Sanitização no servidor, testes nos dois destinos. |
| R-P9-06 | Conflito com `fix/urgencia-chat-web` e `origin/feat/embedding-pyton` (inventário, item d). | Conferir antes de tocar chat ou ingestão; não duplicar. |
| R-P9-07 | Regra nova (sempre pré-veredito) contradiz textos antigos (ficha-contexto, RF-36, etapa 4). | Decisão registrada acima; G atualiza os textos de relatório sem reescrever os de terceiros. |
| R-P9-08 | VPS com pouca memória com só a master ainda justa. | Medir em F-64. |
| R-P9-09 | Frase "confirmo aptidão" vira rotina. | Resumo ao lado do campo e auditoria da divergência. |

## Fora de escopo agora e por quê

- Entrega ativa da resposta pelo WhatsApp em canal humano e quadro PEAS: com a Beatriz.
- Minuta gerencial (RF08): com o Kevin, já entregue.
- Edição simultânea em tempo real, tabelas e imagens na minuta, perfis de permissão: decisão da Parte 9.
- Status "urgente": não existe campo (P-GP-02).
- Carga de documentos no RAG, ambiente develop na porta 81, notificar o cidadão do veredito, mensagem de modelo da Meta fora da janela: fora do pedido ou dependem de decisão.
- Confirmação com frases próprias para manifestações: aguarda P-GP-01.
- Verificação da prompt injection com modelo real: pendente de homologação (F-73).
# Backlog da Parte 10 (17/12/2026): Replay do atendimento no painel do gestor

Base: Parte 10 de `docs/requisitos.md` (IDs -RP). Numeração desta parte: F-80 em diante (a Parte 9 usa F-53 a F-73). Arquivo para o lead concatenar ao backlog.

## Decisões finais do usuário (P-RP) e efeito no escopo

Estas decisões prevalecem sobre os "padrões sugeridos" de 10.12 e sobre os itens de 10.4 a 10.9 que as contradizem. Registrar em `docs/decisoes.md` (pelo lead).

1. Quem vê: qualquer servidor logado como gestor. Nenhum papel novo. Conteúdo de denúncia sempre oculto. Substitui P-RP-01 e P-RP-02. Mantém RF-RP-17 (registro de quem abriu).
2. Denúncia: sem histórico e sem trilha. Atendimento de denúncia não gera passos. A aba mostra apenas "sem trilha por sigilo". Substitui RN-RP-02 (que mostrava a estrutura), CB-RP-06 e CB-RP-07 (ver F-82).
3. Não exibir texto do cidadão nem do bot. Só o caminho: nós, etapas e decisões em código. Revoga RF-RP-13 e RN-RP-05. Não há botão "mostrar conteúdo".
4. Retenção de 12 meses. Substitui P-RP-04 (sem regra dos 90 dias após decisão; vale 12 meses desde o passo).
5. Mostrar tokens e custo por atendimento. Revoga o item "Métricas de custo por atendimento" de 10.9. Grava modelo, tokens e custo (números, sem conteúdo) no evento do passo que chamou a OpenAI. `UsoOpenAi` continua sem ligação a sessão; não alterar.
6. Atendimentos antigos: só aviso "sem trilha". Sem reconstrução. Revoga a parte de reconstrução de RF-RP-14 e a linha de esforço opcional.
7. "Emulação" é só visual do que já ocorreu. O esqueleto completo do fluxo (todos os nós dos workflows n8n e passos do `ConversaService`) é desenhado. A cada etapa executada, os nós usados "acendem" como fluxo de energia (animação com play, pausa, velocidade e loop). Há também um mapa acumulado de todos os atendimentos, filtrável, sem dados pessoais. Web e WhatsApp com a mesma visualização. Não há simulação "e se".

Consequências diretas:
- A trilha guarda só códigos, ids e números. Nunca texto livre. Isso simplifica a privacidade: não existe campo de conteúdo para vazar.
- Reduz esforço: sem reconstrução, sem texto da conversa, sem papel novo.
- Aumenta esforço: esqueleto completo, animação e mapa acumulado.

## Mapa de temas e histórias

| Tema | Histórias | Fase | Prioridade |
|---|---|---|---|
| T-A Trilha no backend | F-80, F-81, F-82, F-83, F-84 | 1 | Must |
| T-B Instrumentação do fluxo | F-85, F-86 | 1 | Must |
| T-C Privacidade, acesso e retenção | F-87, F-88 | 1 | Must |
| T-D API do gestor | F-89, F-90 | 1 e 2 | Must |
| T-E Aba, lista e linha do tempo | F-91, F-92, F-93 | 2 | Must |
| T-F Esqueleto do fluxo | F-94 | 2 | Must |
| T-G Animação em loop | F-95, F-96 | 3 | Must e Should |
| T-H Mapa acumulado | F-97, F-98 | 3 | Should |
| T-I Testes e documentação | F-99 | 1 a 3 | Must |

## Tema T-A: trilha no backend

### F-80 Tabela de eventos de passo e gravação idempotente (Must)
Como gestor, quero que cada passo do atendimento fique gravado em ordem, para poder rever o caminho depois.
Justificativa: sem trilha não há replay; hoje `Conversa.passo` só guarda o estado atual e expira.
Critérios de aceite:
- Dado que o chat executa um passo, quando o backend recebe o evento, então grava uma linha com `atendimentoRef`, `sequencia`, `ocorridoEm`, `duracaoMs`, `canal`, `origem`, `no`, `macroetapa`, `passoConversa` (antes e depois), `decisao`, `ferramenta`, `motor`, `resultado`, `tentativa`, `codigoErro`, `fontes`, `referencias`, `versaoFluxo`.
- Dado o mesmo evento enviado duas vezes com a mesma `chave`, quando chega o segundo, então não cria linha nova e responde sucesso (CA-RP-08).
- Dado eventos fora de ordem, quando o gestor consulta, então a ordem vem de `sequencia`, não do horário (CB-RP-04, CB-RP-17).
- Dado que o corpo traz campo fora do esquema, quando o backend valida, então rejeita com 400 (esquema estrito, como `EventoDto`).
- A tabela não tem coluna de texto livre, telefone ou nome. `atendimentoRef` é hash ou UUID de `sessaoRef`, nunca o telefone.
Dependências: migration M1 (trilha A).

### F-81 Endpoint de gravação para o n8n e para o backend (Must)
Como sistema, quero um ponto único de gravação da trilha, para que workflows e contingência usem o mesmo contrato.
Critérios de aceite:
- Dado `POST` de passo sem o `ChatbotGuard` válido, quando chega, então responde 401/403 e não grava (RNF-RP-05).
- Dado `POST` válido, quando grava, então responde em até 50 ms (p95) no caminho do turno, sem esperar a leitura de nada (RNF-RP-02).
- Dado que o backend grava por si (contingência sem n8n), quando passa pelo mesmo serviço, então a linha sai com `origem=BACKEND`.
- Nenhuma rota pública lê a trilha.
Dependências: F-80.

### F-82 Denúncia não gera trilha (Must)
Como cidadão que denuncia, quero que meu atendimento não deixe histórico de passos, para preservar o sigilo.
Justificativa: decisão 2 do usuário; evita qualquer exposição por construção.
Critérios de aceite:
- Dado atendimento que entra no fluxo de denúncia (menu, texto livre ou virada no meio, CB-RP-07), quando o backend recebe passo de denúncia, então não grava nenhuma linha.
- Dado atendimento que virou denúncia depois de passos anteriores, quando a virada é detectada, então o backend marca o atendimento como `SIGILO` e apaga os passos já gravados dele; a partir daí não grava mais.
- Dado atendimento marcado `SIGILO`, quando o gestor abre na aba, então vê só "sem trilha por sigilo", sem nós, sem tempos, sem contagem de passos.
- Dado que a marca `SIGILO` é gravada, então só guarda `atendimentoRef`, canal e data (nenhum conteúdo).
- Teste: sequência com denúncia resulta em zero linhas de passo para o atendimento e nenhuma linha em nenhuma contagem do mapa acumulado.
Dependências: F-80. Decisão registrada: a virada apaga os passos anteriores (ver riscos).

### F-83 Tokens, custo e modelo no evento do passo (Must)
Como gestor, quero ver tokens e custo por atendimento, para entender o gasto.
Critérios de aceite:
- Dado passo que chamou a OpenAI, quando o evento é gravado, então traz `modelo`, `tokensEntrada`, `tokensSaida` e `custo` (números).
- Dado passo sem OpenAI, quando grava, então esses campos ficam nulos e `motor` é `REGRA` ou `LOCAL`.
- `UsoOpenAi` não ganha coluna de sessão, protocolo ou atendimento. Teste confirma que o schema de `UsoOpenAi` não mudou.
- Dado atendimento aberto, quando o gestor vê o resumo, então o total de tokens e custo é a soma dos passos (e confere com os passos na tela).
- Nenhum prompt, resposta da OpenAI ou cabeçalho é gravado.
Dependências: F-80, F-86 (fonte dos números no fluxo).

### F-84 Retenção de 12 meses (Must)
Como responsável pelos dados, quero que a trilha seja apagada após 12 meses, para limitar o armazenamento.
Critérios de aceite:
- Dado passo com mais de 12 meses, quando a rotina de retenção roda, então a linha é apagada. Passo mais novo permanece.
- Dado atendimento apagado, quando a rotina roda, então a trilha dele é apagada (RN-RP-09).
- A trilha é imutável pelo painel: não há rota de edição nem exclusão (RN-RP-10).
- A rotina é idempotente, em lotes (sem bloquear o banco), e registra só contagens.
Dependências: F-80.

## Tema T-B: instrumentação do fluxo

### F-85 Instrumentar o ConversaService e a contingência (Must)
Como gestor, quero que o fluxo do backend (passos da conversa) emita eventos, para o replay cobrir os caminhos sem n8n.
Critérios de aceite:
- Dado cada transição de `Conversa.passo`, quando ocorre, então um evento sai com passo antes e depois, nó, decisão em código e macroetapa.
- Dado falha ao gravar o evento, quando o turno segue, então a resposta ao cidadão sai igual e sem atraso perceptível; a falha vira log técnico e alerta, sem texto do cidadão (RF-RP-16, CA-RP-06).
- Dado ciência "Não concordo", quando o fluxo segue, então grava só passos técnicos mínimos, sem dados coletados (RN-RP-14).
- Teste por fluxo (dúvida, solicitação, manifestação, consulta, contingência) confere a sequência esperada de eventos e a ausência de dados pessoais (RNF-RP-07).
- Teste confirma que a resposta ao cidadão é idêntica com a trilha ligada e desligada.
Dependências: F-81.

### F-86 Instrumentar os workflows WF-01 a WF-06 (Must)
Como gestor, quero que cada nó relevante dos workflows emita um evento, para o caminho do n8n aparecer.
Critérios de aceite:
- Dado cada workflow, quando um nó mapeado executa, então envia o passo ao endpoint de F-81 com `no` estável (código, não rótulo), `origem` com o código do workflow, `sequencia`, `versaoFluxo` e `chave` única.
- Dado que o envio falha ou demora, quando o nó segue, então o workflow continua (sem erro, sem espera longa, falha ignorada de forma segura).
- Dado que os JSON mudam, então continuam válidos, importáveis no n8n e sem segredo, token, URL interna ou chave (verificação automática).
- Nenhum payload bruto, texto de mensagem ou cabeçalho é enviado na trilha.
- Dado passo com OpenAI, quando o workflow envia, então inclui modelo, tokens e custo (F-83).
- Dado passo de denúncia, então o workflow não envia (F-82).
Dependências: F-81. Só a trilha A edita os JSON.

## Tema T-C: privacidade, acesso e retenção

### F-87 Regras de conteúdo e máscara na resposta da API (Must)
Como gestor, quero ver só o caminho, para o replay não expor dados do cidadão.
Critérios de aceite:
- Dado qualquer resposta da API de replay, então não contém texto do cidadão, texto do bot, nome, telefone (nem mascarado), relato, transcrição, prompt, resposta da OpenAI, segredo, `Idempotency-Key`, URL interna ou cabeçalho (CA-RP-04).
- Dado mensagem de erro de passo, quando exibida, então é `codigoErro` mais descrição genérica, nunca a exceção bruta (RN-RP-07).
- Dado anexo na trilha, então só aparece o evento "anexo recebido" com tipo e estado, sem arquivo (RN-RP-04). Anexo apagado mostra "arquivo excluído" (CB-RP-12).
- Teste automático varre todas as respostas da API com atendimentos de teste contendo telefone, nome e relato e prova que nenhum aparece.
- Respostas com `Cache-Control: no-store`.
Dependências: F-89.

### F-88 Registro de acesso ao replay (Must)
Como responsável pelos dados, quero saber quem abriu cada atendimento, para auditar o acesso.
Critérios de aceite:
- Dado servidor que abre o detalhe, quando a API responde, então grava servidor e data (padrão `AcessoAnexo`), sem conteúdo (CA-RP-05).
- Dado só a lista ou o mapa acumulado, então não grava acesso por atendimento.
- Dado atendimento marcado `SIGILO`, quando aberto, então o acesso também é registrado.
- Servidor sem login recebe 401. Não há papel novo.
Dependências: F-80, migration M2.

## Tema T-D: API do gestor

### F-89 Lista e detalhe de atendimentos (Must)
Como gestor, quero listar atendimentos e abrir um, para escolher o que rever.
Critérios de aceite:
- Dado `GET` da lista, então devolve até 50 itens por página com: `atendimentoRef` curto, canal, fluxo, desfecho, início, nº de passos, indicador de falha, protocolo (se houver). Filtros: período, canal, fluxo, desfecho, com falha, protocolo (RF-RP-02).
- Dado atendimento de denúncia, então a lista mostra apenas canal, data e "sem trilha por sigilo"; não mostra fluxo, desfecho nem protocolo.
- Dado atendimento anterior à entrega, então a lista indica "sem trilha"; o detalhe responde 200 com esse aviso e sem erro (CA-RP-07, decisão 6).
- Dado id inexistente ou já apagado, então 404 genérico (CB-RP-14).
- Dado mesmo telefone em várias conversas, então cada conversa é um item (CB-RP-13). A lista não agrupa por telefone.
- Resposta da lista em até 1,5 s (p95) com 1 milhão de eventos (RNF-RP-01).
Dependências: F-80, F-87, F-88.

### F-90 Passos, resumo geral e custo do atendimento (Must)
Como gestor, quero os passos, o resumo por macroetapa e o custo, para montar a linha do tempo e os passos gerais.
Critérios de aceite:
- Dado atendimento com trilha, quando o gestor abre, então a API devolve passos por `sequencia`, em páginas ou trechos quando passar de 500 (CB-RP-11), em até 2 s (p95) para 200 passos.
- Dado macroetapa, então o resumo traz status, nº de passos, tempo total e nº de falhas e novas tentativas, e a soma confere com os passos (CA-RP-09).
- Dado lacuna na sequência, então a API devolve um item "passo não registrado" no lugar, sem inventar (CB-RP-05).
- Dado atendimento em andamento, então devolve até o último passo com marca "em andamento" (CB-RP-01). Coleta expirada ou abandonada termina com "expirada" ou "abandonada" (CB-RP-02).
- Dado passo com `no` que não existe na versão atual do fluxo, então vem marcado "nó removido" e a API não falha (RN-RP-13).
- Dado `ocorridoEm`, então o horário vem do backend, exibido em America/Cuiaba.
- O resumo traz total de tokens e custo (F-83).
Dependências: F-89, F-94 (catálogo de nós).

## Tema T-E: aba, lista e linha do tempo

### F-91 Aba "Replay de atendimento" com lista e filtros (Must)
Como gestor, quero uma aba nova no painel, para achar o atendimento a rever.
Critérios de aceite:
- Dado servidor logado, quando abre o menu do gestor, então vê a aba "Replay de atendimento" (RF-RP-01). Sem login vai para o login.
- Dado a lista, então mostra os filtros de F-89, paginação e rótulo do canal (WEB ou WhatsApp).
- Dado atendimento de denúncia ou antigo, então a linha mostra "sem trilha por sigilo" ou "sem trilha" e o clique abre só o aviso.
- Reaproveita componentes de filtros e paginação da tela de auditoria.
Dependências: F-89.

### F-92 Linha do tempo clicável (Must)
Como gestor, quero a linha do tempo de todos os passos, para saltar a qualquer ponto.
Critérios de aceite:
- Dado atendimento com trilha, quando abre, então lista todos os passos com horário (America/Cuiaba), nó, macroetapa, decisão, motor e resultado (RF-RP-07).
- Dado clique em um passo, então o replay salta para ele.
- Dado falha, nova tentativa, contingência ou bloqueio, então há marca visual e texto, não só cor (RF-RP-10). Cada tentativa é um passo "tentativa N de M" (CB-RP-10).
- Dado painel de detalhe do passo, então mostra nó, macroetapa, decisão, ferramenta, motor, resultado, duração, tentativa, `codigoErro`, fontes (documento e versão), e tokens e custo quando houver (RF-RP-06).
- Em tela abaixo de 1280 px, a linha do tempo substitui o diagrama (RNF-RP-06).
- Não aparece nenhum texto da conversa.
Dependências: F-90, F-91.

### F-93 Passos gerais por macroetapa (Must)
Como gestor, quero o resumo por macroetapa, para entender o atendimento de relance.
Critérios de aceite:
- Dado atendimento, então a visão geral mostra, na ordem: Entrada e consentimento; Roteamento; Coleta de dados; Consulta ao acervo/ferramentas; Resposta; Registro e protocolo; Revisão humana (quando houver) (RF-RP-08).
- Dado cada macroetapa, então mostra status, nº de passos, tempo total e falhas. Expandir mostra os passos internos.
- Dado alternância entre visão geral e passo a passo, então não recarrega e mantém a posição do replay (RF-RP-09).
- Os números conferem com a linha do tempo (CA-RP-09).
- Links para o protocolo (`/manifestacoes/[id]`) e para a auditoria do mesmo atendimento, sem repetir o conteúdo (RF-RP-11).
Dependências: F-90, F-92.

## Tema T-F: esqueleto do fluxo

### F-94 Catálogo versionado de nós e esqueleto completo (Must)
Como gestor, quero ver o esqueleto completo do fluxo, para saber onde o atendimento passou e onde não.
Critérios de aceite:
- Dado o catálogo, então lista todos os nós dos workflows WF-01 a WF-06 e todos os passos do `ConversaService`, com `no` estável, macroetapa, workflow, canal (nó exclusivo de um canal só aparece nele, RF-RP-12) e ligações entre nós.
- O catálogo é versionado; cada evento guarda a `versaoFluxo` e o replay usa a versão gravada (RN-RP-13, CB-RP-16).
- Teste compara os nós dos JSON em `n8n/workflows/` com o catálogo e falha se um nó mapeado sumir ou se um nó novo não estiver catalogado (R-RP-03).
- Dado atendimento web e outro WhatsApp, então usam o mesmo diagrama e o caminho de cada um fica destacado (CA-RP-01).
- Dado nó não percorrido, então aparece esmaecido, com contorno ou ícone diferente (não só cor).
- O catálogo não contém texto de mensagem nem segredo.
Dependências: F-86 (nomes dos nós). Dona do catálogo: ver trilhas.

## Tema T-G: animação em loop

### F-95 Player: energia percorrendo o fluxo (Must)
Como gestor, quero ver o atendimento "acendendo" os nós em sequência, para entender o caminho como numa gravação.
Critérios de aceite:
- Dado atendimento com trilha, quando o gestor aperta reproduzir, então o esqueleto completo é desenhado e, a cada passo na ordem de `sequencia`, os nós e ligações usados acendem com animação de fluxo de energia; os já percorridos ficam marcados (decisão 7, RF-RP-03, RF-RP-04).
- Controles: reproduzir, pausar, passo anterior, próximo, reiniciar, velocidade 0,5x, 1x, 2x, 4x, loop ligado ou desligado.
- Dado velocidade 1x, então o intervalo por passo é fixo; a duração real aparece como dado, não como espera (RF-RP-05).
- Dado loop ligado, quando chega ao último passo, então volta ao início; desligado, então para no fim (CA-RP-02).
- Dado "reduzir movimento" ativo, então o replay inicia pausado e a animação usa troca de estado sem movimento (CA-RP-10).
- Todos os controles operam por teclado, com foco visível e rótulos para leitor de tela; a linha do tempo é a alternativa textual (RNF-RP-04).
- Dado sessão expirada durante o replay, então para e pede login, sem manter dados na tela (CB-RP-15).
- O replay não reenvia mensagem, não chama ferramenta, OpenAI nem n8n (RN-RP-12).
Dependências: F-92, F-94.

### F-96 Histórico de todas as etapas reunidas do atendimento (Should)
Como gestor, quero ver, no mesmo desenho, todas as etapas do atendimento acumuladas, para ter o caminho completo de uma vez.
Critérios de aceite:
- Dado atendimento, quando o gestor escolhe "caminho completo", então o diagrama mostra todos os nós e ligações usados, com a ordem numerada e o nº de vezes de cada um (laços e novas tentativas).
- Dado alternância com o player, então a posição do replay se mantém.
Dependências: F-95.

## Tema T-H: mapa acumulado

### F-97 Mapa acumulado dos atendimentos (Should)
Como gestor, quero ver quais nós e caminhos são mais usados, para entender o uso do fluxo.
Critérios de aceite:
- Dado a aba, quando abre "Mapa acumulado", então o mesmo esqueleto mostra espessura ou intensidade por nº de passagens em cada nó e ligação, com número exibido (não só cor).
- Filtros: período (até 12 meses), canal, resultado (e fluxo). Mudar o filtro recalcula.
- Dado contagem, então só números por nó e ligação, sem `atendimentoRef`, sem lista de atendimentos por nó, sem dados pessoais.
- Dado atendimento de denúncia ou `SIGILO`, então não entra na contagem (F-82).
- Dado grupo pequeno (menos de 5 atendimentos), então mostra a contagem sem permitir inferir um atendimento: exibe "poucos dados" (evita reidentificação).
- Dado volume de 1 milhão de eventos, então responde em até 3 s com agregado pré-calculado ou índice (ver riscos).
- Mostra também tokens e custo agregados por período e canal (números).
Dependências: F-94, F-90.

### F-98 Animar o mapa acumulado (Could)
Como gestor, quero uma animação do mapa por período, para ver a evolução do uso.
Critérios de aceite:
- Dado o mapa, quando reproduzir por semana ou mês, então o desenho muda a intensidade ao longo do tempo com os mesmos controles de F-95.
Dependências: F-97. Fica para depois se a fase 3 apertar.

## Tema T-I: testes e documentação

### F-99 Testes de privacidade, fluxo e acessibilidade, e documentos (Must)
Como time, quero provas automáticas de privacidade e de fluxo, para entregar com segurança.
Critérios de aceite:
- Testes: sequência por fluxo (dúvida, solicitação, manifestação, consulta, contingência); denúncia sem linhas; idempotência; falha de gravação não afeta a resposta; resposta da API sem dado pessoal; retenção; catálogo x JSON dos workflows; JSON dos workflows sem segredo.
- Testes de front: controles por teclado, início pausado com "reduzir movimento", alternativa textual.
- Nenhum teste chama OpenAI ou WhatsApp reais.
- `docs/implementacao.md` e `docs/qa.md` recebem seção própria por trilha.
- Nenhum log, trilha ou documento contém relato, nome, telefone ou segredo.
Dependências: todas, fecha por último.

## Priorização (MoSCoW) com justificativa

- Must: F-80 a F-95 e F-99. Sem trilha, privacidade e visualização básica não há entrega; a decisão 7 pede esqueleto e animação, então F-94 e F-95 são Must.
- Should: F-96 e F-97. Pedido do usuário (mapa acumulado), mas dependem da fase 2 pronta; F-97 sobe a Must se o usuário exigir na primeira entrega.
- Could: F-98. Animação do mapa por período não foi pedida com esse detalhe.
- Won't (agora): ver "Fora de escopo".

## Fases e MVP

Fase 1: trilha, privacidade e testes (F-80 a F-88, F-89 sem tela, parte de F-90, F-99 do back). Entregável: eventos gravados nos dois caminhos, denúncia sem trilha, API protegida e testada. Já dá valor de auditoria via API.
Fase 2: aba, linha do tempo, passos gerais, esqueleto (F-91, F-92, F-93, F-94, resto de F-90). MVP visível: o gestor escolhe um atendimento e vê o caminho em lista e esqueleto estático com nós usados destacados.
Fase 3: animação em loop e mapa acumulado (F-95, F-96, F-97, F-98 se sobrar tempo).

Estimativa (ordem de grandeza, 1 dev por trilha): fase 1 de 6 a 9 dias úteis; fase 2 de 5 a 7; fase 3 de 4 a 6. Com trilhas paralelas, 3 a 4 semanas corridas.

## Trilhas paralelas (um dev-senior por trilha, em git worktree próprio, arquivos disjuntos)

Cada trilha tem branch própria a partir de `feat/chat-streamlit`. Nenhuma toca arquivo de outra; se precisar, pede à dona.

| Trilha | Histórias | Dona de (arquivos) | Não toca |
|---|---|---|---|
| A. Dados e workflows | schema e migrations de F-80, F-82 (marca), F-84, F-88; instrumentação dos JSON de F-86; catálogo de nós de F-94 (arquivo de dados versionado, ex. `n8n/catalogo-nos.json`) | `backend/prisma/schema.prisma`, `backend/prisma/migrations/**`, `n8n/workflows/*.json`, `n8n/catalogo-nos.json` (única dona dos JSON e do schema) | código de módulos, frontend |
| B. Módulo de trilha (backend) | F-80 (serviço e DTO), F-81, F-82 (lógica), F-83, F-84 (rotina), F-87, F-88, F-89, F-90, F-97 (agregação) | pasta nova `backend/src/modules/trilha/**` | schema, `conversa/**`, frontend |
| C. Instrumentação do chat | F-85 e a emissão de F-83 no backend | `backend/src/modules/conversa/**`, `backend/src/modules/chatbot/**` (só chamada ao serviço da B), testes do fluxo | schema, `trilha/**` (só consome a interface) |
| D. Frontend gestor | F-91, F-92, F-93, F-95, F-96, F-97 (tela), F-98 | `frontend/app/(acesso_gestor)/replay/**`, componentes novos em `frontend/components/replay/**` | backend, `auditoria/**` (só reaproveita componentes) |
| E. Testes e documentação | F-99, matriz de testes | arquivos de teste novos (privacidade, catálogo x JSON, varredura da API), `docs/qa.md`, `docs/implementacao.md` (só a seção), `docs/evidencias/**` | código de produção |

Notas de fronteira:
- A é a única dona do schema, das migrations e dos JSON dos workflows n8n. B, C, D e E pedem mudanças à A.
- C consome uma interface mínima da B (registrar passo), definida em F-81 antes da rodada 2. Até lá, usar um dublê.
- O catálogo de nós (dados) fica com a A porque nasce dos JSON; B e D só leem.

## Ordem das migrations (trilha A)

Aditivas e idempotentes, aplicadas em ordem pelo `docker/deploy-vps.sh`. Timestamps depois de `20261223020000_aviso_publicacao` (Parte 9):

1. `20261227000000_trilha_atendimento` (M1): tabela de passos com índices (`atendimentoRef`+`sequencia`, data) e chave única; tabela mínima de marca `SIGILO` por atendimento.
2. `20261227010000_acesso_replay` (M2): registro de acesso ao replay (servidor, atendimento, data).
3. `20261227020000_trilha_agregado` (M3, só se a medição exigir): agregado diário por nó, ligação, canal e resultado para o mapa acumulado (F-97).

A trilha A entrega M1 em PR curto primeiro; B depende. Nenhuma outra trilha cria migration.

## Contratos entre trilhas (nomes de partida; a trilha B define o definitivo)

- Gravar passo (n8n e backend): `POST /v1/trilha/passos` com `ChatbotGuard`, corpo estrito por esquema, `chave` idempotente.
- Lista: `GET /painel/replay/atendimentos` com os filtros de F-89.
- Detalhe: `GET /painel/replay/atendimentos/:ref` (passos, resumo por macroetapa, custo, estado: COM_TRILHA, SEM_TRILHA ou SIGILO).
- Catálogo: `GET /painel/replay/catalogo` (nós e ligações, versão).
- Mapa acumulado: `GET /painel/replay/mapa` com período, canal, resultado.
- Interface interna da B para a C: `registrarPasso(passo)`, que nunca lança erro ao chamador e nunca bloqueia.

## Dependências e ordem de execução

1. Rodada 1 (paralelo): A (M1, catálogo de nós, desenho dos nós dos JSON), B (serviço e DTO contra o esquema), E (plano de testes de privacidade), D (esqueleto de tela com dados de exemplo).
2. Rodada 2 (depois de M1): B (F-81, F-82, F-83, F-84, F-87, F-88, F-89, F-90); C (F-85); A (F-86 instrumenta os JSON e M2).
3. Rodada 3 (fase 2): D liga a tela à API (F-91, F-92, F-93, F-94 visual); E roda testes por fluxo.
4. Rodada 4 (fase 3): D (F-95, F-96, F-97); A (M3 se preciso); B (agregação).
5. Rodada 5: merge na ordem A, B, C, E, D; tipos, lint e testes; E fecha a documentação.

## Depende de decisão do usuário

- Apagar os passos já gravados quando o atendimento vira denúncia no meio (padrão adotado em F-82). Confirmar se prefere apagar ou só marcar sigilo.
- F-97 como Must na primeira entrega ou como Should (padrão: Should).
- Limite mínimo de 5 atendimentos para exibir contagem no mapa (padrão: 5).
- Execução de deploy, commit e push: nunca automática.

## Definição de Pronto desta parte

Vale a Definição de Pronto geral (código revisado, testes passando, critérios de aceite validados, sem erro de tipo ou lint), mais:
- Testes automáticos não chamam OpenAI nem WhatsApp reais.
- Teste de varredura prova que a API e a trilha não têm texto do cidadão, texto do bot, nome, telefone ou segredo.
- Denúncia comprovadamente sem linhas de trilha e fora de qualquer contagem.
- Falha da gravação comprovadamente não altera a resposta ao cidadão.
- JSON dos workflows válidos, importáveis e sem segredo; catálogo confere com eles.
- Cada migration aditiva, aplicada em banco novo e em banco semeado sem perda.
- Contraste AA, teclado e "reduzir movimento" verificados no player.
- Nenhum push, commit ou deploy sem pedido do usuário.
- `docs/implementacao.md` e `docs/qa.md` com a seção da trilha.

## Riscos

| ID | Risco | Mitigação |
|---|---|---|
| R-P10-01 | Instrumentar os JSON e o `ConversaService` quebra o fluxo do cidadão. | Envio da trilha sem esperar nem falhar o nó; `registrarPasso` nunca lança; teste de resposta idêntica com trilha ligada e desligada; um workflow por vez; reimportação de JSON validada. |
| R-P10-02 | Volume: 25 mil linhas por dia, cerca de 9 milhões por ano, e 12 meses de retenção. | Índices por atendimento+sequência e por data; retenção em lotes; agregado diário (M3) para o mapa; lista paginada. Medir com carga antes de liberar. |
| R-P10-03 | Segredos ou dados pessoais nos JSON dos workflows ou na trilha. | Esquema estrito só com códigos; revisão e teste automático dos JSON; nenhum payload bruto enviado. |
| R-P10-04 | Denúncia vaza por pistas indiretas (contagem, tempo, existência de linha). | Zero linhas de denúncia; lista mostra só "sem trilha por sigilo"; exclusão da contagem; limite mínimo no mapa. |
| R-P10-05 | Virada para denúncia no meio deixa passos anteriores. | Apagar os passos gravados na virada (F-82); teste cobre. |
| R-P10-06 | Nós do diagrama divergem dos workflows depois de uma mudança. | Catálogo versionado e teste catálogo x JSON; "nó removido" sem quebrar a tela. |
| R-P10-07 | Passo OpenAI de denúncia passa despercebido, já que não há trilha. | Manter a regra atual de que o relato nunca vai à OpenAI e os testes existentes dela; sem trilha, não há alerta pelo replay. |
| R-P10-08 | Expectativa de "emulação" maior que a entrega. | Alinhar: é visual do que já ocorreu (decisão 7). |
| R-P10-09 | Duplicidade com `EventoAuditoria`. | Auditoria fica como macroetapa; trilha só passos finos; catálogo único de vocabulário (RN-RP-11). |
| R-P10-10 | Animação pesada ou inacessível. | Poucos nós por vez, "reduzir movimento", teste de teclado, alternativa em linha do tempo. |
| R-P10-11 | Custo exibido diverge de `UsoOpenAi`. | O custo do passo vem da mesma fonte de cálculo; teste de soma por atendimento. |
| R-P10-12 | Conflito com outras branches mais recentes (chat, urgência, embeddings). | Conferir antes de tocar `conversa/**` e os JSON; não duplicar. |

## Fora de escopo agora e por quê

- Reconstrução de atendimentos antigos: decisão 6 (só aviso).
- Texto do cidadão e do bot, botão "mostrar conteúdo": decisão 3.
- Papel novo ou permissão por perfil: decisão 1.
- Qualquer histórico, estrutura ou contagem de denúncia: decisão 2.
- Ligar `UsoOpenAi` à sessão: regra de privacidade mantida (decisão 5 usa o evento da trilha).
- Reexecutar, simular "e se", editar o fluxo, ler execuções internas do n8n: decisão 7 e RN-RP-12.
- Exportar replay (PDF, JSON, vídeo) e link externo: RF-RP-18.
- Replay ao vivo de atendimento em curso: só atualizar manualmente.
- Alertas em tempo real: fora do pedido.
- Animação do mapa acumulado por período (F-98): Could, só se sobrar tempo.

> **Correção (decisão do usuário, 18/12/2026):** em F-82, atendimento que vira denúncia no meio NÃO tem os passos apagados: recebe a marca SIGILO (nada é exibido nem agregado), e nenhum passo novo é gravado. Mapa acumulado = Should; mínimo de 5 atendimentos aceito.
# Backlog Parte 11: CPF nos fluxos identificados e aba LGPD (18/12/2026)

Rascunho para o lead concatenar a `docs/backlog.md`. Histórias F-100 em diante. Fonte: Parte 11 de `docs/requisitos.md` (IDs -CP), com a decisão final do usuário. Só O QUE e em que ordem; o COMO fica com o dev sênior.

## 1. Decisões que prevalecem (usuário, 18/12/2026)

- D1 Todos os fluxos NÃO anônimos pedem CPF depois do consentimento: WhatsApp e chat web Streamlit; solicitação, manifestação identificada, consulta e complemento. Validação dos dígitos.
- D2 Recusa do CPF = o fluxo segue como ANÔNIMO, só informativo (sem registro identificado). Isto substitui o padrão "opcional na manifestação identificada" da pergunta 2.
- D3 CPF cifrado + hash HMAC com pepper para busca. Nunca em log, OpenAI, replay, auditoria ou URL. Mascarado na UI (`***.456.789-**`).
- D4 Aba LGPD para QUALQUER gestor logado. Sem papel novo, sem flag `encarregado`, sem dupla conferência, sem exibir CPF completo (não existe "ação explícita de mostrar"; RF-CP-24 fica só com máscara).
- D5 Apagar tudo de um CPF, com pré-visualização apagar x anonimizar por entidade, confirmação digitada e auditoria sem CPF em claro.
- D6 O que não puder ser apagado fica anonimizado: mantém protocolo, datas, serviço, município, situação, decisão, canal, desfecho. Apaga ou substitui nome, telefone, CPF, e-mail, texto livre, relato, minutas, anexos, estados de sessão no Redis e no schema `chatbot_hml` do n8n.
- D7 O titular pede ao gestor. Sem autoatendimento no chat; o bot só orienta como pedir.
- D8 Atendimentos antigos sem CPF não são achados. A aba avisa isso. Sem apagamento por protocolo neste recorte (CB-CP-06 sai; ver seção 9).
- D9 Padrões das perguntas 1 e 4 a 10 valem: DPO valida depois; protocolo mantido; município mantido (supressão N=5 só se já existir no Superset, senão Could); sem mensagem automática ao titular; lápide com hash em pepper distinto; prazo 15 dias, backup até 30 dias; varredura de CPF em texto livre como melhor esforço.
- D10 Sistema FUNCIONAL primeiro: sem perfumaria. Tudo em `develop`; sem mudar deploy para master.

Reversão registrada: Parte 2, seção 6 e P-21 ("não coletar CPF") ficam substituídas SÓ para o CPF do titular. Documentos e Cartão SUS continuam não coletados. Lead registra em `docs/decisoes.md`.

## 2. Fatias entregáveis

| Fatia | Conteúdo | Histórias | Entrega de valor |
| --- | --- | --- | --- |
| 1 (MVP de coleta) | Titular + CPF nos fluxos + mascaramento | F-100 a F-105 | CPF coletado, cifrado, validado, consulta com CPF, nada vaza |
| 2 (MVP de apagamento) | Aba LGPD + apagar/anonimizar tabelas `operacao` | F-106 a F-110 | Gestor apaga um CPF no Postgres, com prévia, confirmação, auditoria |
| 3 (completude) | Redis, `chatbot_hml`, anexos/arquivos, lápide, relatório, repetição | F-111 a F-115 | Apagamento total e comprovado, com relatório |

MVP geral = fatias 1 e 2 com o que a 3 pede de mais crítico antes de chamar de "funcional": F-111 (Redis) e F-112 (`chatbot_hml`) porque são a maior fonte de PII. Ordem de corte se faltar tempo: F-115 (relatório PDF) e F-114 (lápide de restauração) saem primeiro.

## 3. Histórias

### F-100 Entidade Titular com CPF cifrado e hash de busca (Must)
Como sistema, quero guardar o CPF em tabela própria, cifrado, com hash HMAC para busca, para que o processo guarde só uma referência e o CPF nunca fique em claro.
Prioridade: Must, é a base de tudo.
- Dado um CPF válido, quando gravado, então existe 1 linha em `Titular` com valor cifrado, versão da chave e hash HMAC-SHA-256 do CPF normalizado, com índice único no hash.
- Dado o mesmo CPF gravado duas vezes (com e sem pontuação), então existe 1 só titular.
- Dado `Processo` e `ConteudoProcesso`, então não há coluna com CPF; só `titularRef` anulável em `Processo`.
- Dadas as variáveis de chave de cifra e pepper ausentes ou iguais entre si, então o backend não sobe (validação em `env.schema.ts`).
- Dado um processo antigo, então continua válido sem `titularRef` (RNF-CP-08).
Dependências: nenhuma.

### F-101 Validação de CPF compartilhada (Must)
Como cidadão, quero que o sistema confira meu CPF, para evitar erro de digitação.
- Dado CPF com 11 dígitos e verificadores certos, com ou sem pontos e traço, então é aceito e normalizado para só dígitos.
- Dado dígito errado, tamanho diferente ou sequência repetida (000...0 a 999...9), então é rejeitado.
- A mesma regra existe no backend (TypeScript) e é espelhada no n8n e no Streamlit, com a mesma tabela de casos de teste.
Dependências: nenhuma.

### F-102 Contrato do chatbot com campo CPF e estado "informado/recusado" (Must)
Como backend, quero receber o CPF em campo próprio, para que nunca passe por `relato` nem texto livre.
- Dado o webhook de solicitação ou manifestação, quando traz `cpf` válido, então o backend cria ou acha o `Titular`, liga `titularRef` e grava `cpfStatus = informado`.
- Dado `cpf` ausente em fluxo identificado, então o backend recusa o registro identificado (a decisão de seguir anônimo é do fluxo, D2).
- Dado fluxo anônimo, então `cpf` enviado é rejeitado (não grava).
- Dada a resposta do backend, então nunca ecoa o CPF completo; devolve só máscara.
- Cada pedido grava `cpfStatus` (`informado`, `recusado`, `nao_se_aplica`) sem o número (RF-CP-12).
Dependências: F-100, F-101.

### F-103 Pedir CPF no WhatsApp e no Streamlit depois do consentimento (Must)
Como cidadão em fluxo identificado, quero informar meu CPF com a finalidade explicada, para que meu pedido possa ser consultado depois.
- Dado fluxo identificado (solicitação, manifestação identificada, consulta, complemento) depois do consentimento, então o bot pede o CPF com a finalidade em uma frase, avisa que pode pedir exclusão e oferece "prefiro não informar".
- Dado fluxo anônimo, então nenhum passo pede CPF (CA-CP-02).
- Dado CPF inválido, então o bot diz que não conferiu e pede de novo; na 3ª tentativa oferece seguir como anônimo ou voltar ao menu.
- Dado "prefiro não informar", então o fluxo segue como ANÔNIMO e informativo, sem registrar manifestação identificada (D2); o bot avisa isso antes de seguir.
- Dado CPF válido, então o bot confirma só mascarado ("termina em 89") antes de gravar (CB-CP-10).
- Dado "o pedido é para você?" = não, então pede o CPF do atendido (RF-CP-07).
- Dado CPF já informado na sessão, então não pede de novo (RF-CP-11).
- Dado o CPF enviado ao backend, então é descartado do estado da sessão (Redis e `chatbot_hml`) logo depois; a sessão guarda no máximo `titularRef` ou máscara.
- WhatsApp e Streamlit têm o mesmo comportamento (paridade).
Dependências: F-101, F-102.

### F-104 Consulta e complemento por protocolo + CPF (Must)
Como cidadão, quero consultar e complementar com protocolo e CPF, para que só eu veja meu pedido.
- Dado protocolo e CPF que batem, então mostra o andamento.
- Dado protocolo inexistente OU CPF diferente, então a resposta é idêntica (CA-CP-06).
- Dado processo antigo sem CPF, então continua consultável só por protocolo (RN-CP-06).
- Dado recusa do CPF na consulta, então não mostra andamento e explica como falar com o órgão.
- Dado 5 tentativas erradas seguidas na mesma sessão, então bloqueia a sessão por tempo curto (anti-enumeração).
Dependências: F-100 a F-103.

### F-105 Mascaramento de CPF e nunca em log/OpenAI/replay/auditoria/URL (Must)
Como encarregado de segurança, quero que o CPF nunca vaze, para reduzir o risco da reversão "sem CPF".
- Dado texto livre com CPF (11 dígitos, com ou sem pontuação), quando segue à OpenAI simulada, então chega mascarado (CA-CP-19); o relato gravado também.
- Dado o painel, então CPF aparece só como `***.456.789-**` (CA-CP-05); nenhum endpoint devolve CPF completo.
- Dado teste de varredura com CPF fictício válido, então não existe o número de 11 dígitos em logs do backend, n8n e proxy, `EventoAuditoria`, replay, `UsoOpenAi`, `RelatorioGerencial`, exportações, URLs e `chatbot_hml` fora dos campos previstos (CA-CP-04). O teste falha se achar.
- Dado o replay, então registra "CPF informado: sim/recusado" sem valor (CA-CP-18).
Dependências: F-100; varredura final depende também de F-103.

### F-106 Aba LGPD: busca por CPF (Must)
Como gestor logado, quero buscar um titular por CPF, para atender um pedido de apagamento.
- Dado qualquer gestor autenticado, então a aba "LGPD" aparece; usuário não autenticado recebe 401 (D4; sem papel novo).
- Dado CPF inválido, então erro de validação sem detalhe técnico.
- Dado CPF achado, então mostra titular mascarado, lista de processos (protocolo, situação, serviço, data) e aviso se houver processo em análise ou em complementação (CB-CP-03).
- Dado CPF não achado, então mostra "nenhum dado encontrado" e AVISA que atendimentos anteriores a esta função não têm CPF e não são localizáveis (D8). Registra a consulta sem CPF.
- O CPF vai no corpo de POST, nunca em URL ou query string.
Dependências: F-100, F-101.

### F-107 Pré-visualização apagar x anonimizar por entidade (Must)
Como gestor, quero ver o efeito antes de executar, para não apagar por engano.
- Dado titular achado, então a prévia lista por entidade (`ConteudoProcesso`, `VersaoRespostaProcesso`, `PendenciaProcesso`, `Anexo`, `Atendimento`/`MovimentacaoProcesso`, `RecebimentoChatbot`, Redis, `chatbot_hml`, arquivos): quantidade, o que será APAGADO, o que será ANONIMIZADO e a base legal da retenção, sem mostrar texto (CA-CP-07).
- Dado processo em análise, então a prévia exige marcar "ciente: o processo segue com identificação removida e o servidor não contata mais o cidadão" (CB-CP-03).
- Dado titular com mais de 50 processos, então a lista é paginada (CB-CP-16).
Dependências: F-106; o mapa de entidades vem de F-108.

### F-108 Motor de apagamento/anonimização do Postgres, schema `operacao` (Must)
Como gestor, quero executar o apagamento das tabelas do Postgres, para deixar o titular sem dado pessoal.
- Dado execução confirmada, então numa única transação: `titularRef` removido dos processos, linha `Titular` apagada, `contatoNome`, `contatoTelefone`, `relato`, `medicamento`, `resultadoTriagem`, justificativas, `textoResposta`, `conteudo` e `dicionario` das minutas, `complemento` e `orientacao` das pendências, `textoExtraido`, `detalhe` de anexo e `motivo` livre de movimentação viram "[removido a pedido do titular]" (CA-CP-09).
- Permanecem: protocolo, datas, situação, setor, serviço, município IBGE, canal, desfecho, decisão do revisor, eventos de auditoria, `UsoOpenAi`, `EntregaWhatsapp` (sem vínculo).
- Dado falha no meio, então nada muda (tudo ou nada).
- Dado o mesmo CPF repetido, então devolve o resultado anterior ou "nada a apagar", sem erro (CA-CP-11).
- Dado novo registro com o CPF durante o apagamento, então é recusado ou espera (RN-CP-16).
- Dada nova busca depois, então "sem dados" (CA-CP-10).
- Dado texto livre com padrão de CPF de outro processo do mesmo titular, então a varredura por padrão no texto do titular roda como melhor esforço e o resultado avisa (pergunta 10).
- Dado o Superset, então os totais não mudam (CA-CP-17).
Dependências: F-100, F-102.

### F-109 Confirmação forte e execução na aba (Must)
Como gestor, quero confirmar digitando, para evitar apagamento acidental.
- Dado a confirmação (digitar o CPF de novo ou "APAGAR" mais os 4 últimos dígitos) e o campo obrigatório "origem do pedido" (ofício, e-mail, balcão, número do pedido) mais "data do pedido", quando algo falta ou erra, então o botão fica desabilitado (CA-CP-08).
- Dado tudo certo, então executa e mostra o resultado por entidade.
- Dado clique duplo ou dois gestores no mesmo CPF, então o segundo vê "pedido em andamento" ou o resultado pronto (CB-CP-09).
- Teclado, foco e leitor de tela funcionam (RNF-CP-04). Padrão visual do painel.
Dependências: F-106, F-107, F-108.

### F-110 Auditoria e lista de pedidos de apagamento (Must)
Como gestor, quero registro de cada apagamento, para prestar contas.
- Dado a execução, então grava `PedidoApagamento` com identificador, executor (servidor), data, data do pedido, origem, referência não reversível, quantidades por entidade e resultado. Sem CPF, nome nem telefone, nem hash completo (CA-CP-14).
- Dada a lista, então mostra pedidos (data, executor, status, quantidades) sem CPF; destaca atraso após 15 dias da data do pedido (RF-CP-39).
Dependências: F-108.

### F-111 Apagar sessões do Redis do titular (Must da fatia 3)
Como gestor, quero que as sessões do Redis do titular sumam, para não sobrar telefone ou passo de conversa.
- Dado a execução, então somem `chatbot:wa:conversa:<sessaoRef>`, `chatbot:wa:trava:*`, `chatbot:wa:registrado:*` e a janela de 24 h dos `sessaoRef` dos processos do titular.
- Dado mesmo telefone ligado a outro titular ativo, então a chave compartilhada é limpa só da parte do titular; se não separável, apaga a sessão inteira (CB-CP-02, CA-CP-15).
- Dado Redis fora do ar, então o pedido fica "parcial", mostra o passo pendente e a repetição conclui sem efeito colateral (CA-CP-12).
Dependências: F-108 (lista de `sessaoRef`).

### F-112 Apagar estado no schema `chatbot_hml` do n8n (Must da fatia 3)
Como gestor, quero limpar o schema do n8n, porque é a maior fonte de PII.
- Dado a execução, então removidos ou esvaziados `chat_sessions.state`, `processed_messages.response`, `atendimentos.envelope`, `minutas.dossie`, `manifestacoes.dossie`, `api_outbox.payload` das sessões/protocolos do titular. Linha pode ficar com marcador, sem texto, telefone ou CPF.
- Dado falha de conexão, então "parcial" e repetível.
- Dado o backend, então a limpeza passa por interface definida em F-117 (contrato), sem o backend escrever em tabelas do n8n por fora do contrato.
Dependências: F-108; contrato com trilha de workflows.

### F-113 Apagar anexos e arquivos do volume (Must da fatia 3)
Como gestor, quero que os arquivos sumam, para não restar documento do titular.
- Dado anexo do titular, então arquivo do volume `anexos_data` removido, `chaveArquivo` limpo, `textoExtraido` limpo, `excluidoEm` e `motivoExclusao` preenchidos; linha fica com tipo e tamanho (CB-CP-07).
- Dado arquivo ausente ou falha de remoção, então etapa "pendente" e repetível; pedido não vira "concluído" sem isso.
Dependências: F-108.

### F-114 Lápide anti-restauração (Should)
Como operador, quero uma lápide, para reaplicar o apagamento se restaurar backup.
- Dado o apagamento concluído, então grava `LapideApagamento` com identificador do pedido, data e HMAC do CPF com pepper DISTINTO (D9), sem o CPF.
- Dado procedimento de restauração, então existe comando documentado que reaplica as lápides antes de liberar o sistema (CB-CP-15, RN-CP-14).
Dependências: F-108.

### F-115 Relatório de conclusão exportável e status por sistema (Should)
Como gestor, quero um relatório sem PII, para entregar ao titular fora do sistema (sem mensagem automática, D9).
- Dado pedido concluído, então CSV ou PDF com identificador, data, executor, quantidades apagadas e anonimizadas por entidade, bases legais, status de cada sistema (Postgres, Redis, `chatbot_hml`, arquivos, n8n execuções, backup com prazo de até 30 dias), aviso de minuta já recebida pelo cidadão (RN-CP-11) (CA-CP-13).
- Dado pedido parcial, então mostra o que falta e permite repetir; só marca "concluído" quando tudo fecha (CB-CP-13).
- Dado o relatório, então não contém CPF, nome, telefone nem texto do cidadão.
Dependências: F-110 a F-113.

### F-116 Poda de execuções do n8n e revisão de logs (Could)
Como operador, quero reduzir PII em execuções e logs, para fechar R-CP-10.
- Dado n8n, então `EXECUTIONS_DATA_PRUNE` ativo com retenção curta documentada e workflows sem salvar dados de execução de sucesso nos nós que tocam CPF/telefone.
- Dado revisão, então lista de logs que gravam telefone ou trecho de mensagem, com correção dos que gravam CPF.
Dependências: F-112.

### F-117 Contrato entre backend e n8n para CPF e para limpeza (Must, técnica de apoio)
Como time, quero o contrato escrito, para as trilhas paralelas não se bloquearem.
- Documento `docs/contrato-cpf.md` (dono: trilha T1) com: campos do webhook (`cpf`, `cpfStatus`, `titularRef`), códigos de erro, endpoint de limpeza do `chatbot_hml` (ex.: POST de limpeza por lista de `sessaoRef`/protocolo, executado por workflow ou rota do backend), chaves Redis e formato da máscara.
- Prazo: antes de qualquer trilha começar a codar contra ele.
Dependências: nenhuma.

## 4. Trilhas paralelas (um dev-sênior por worktree, arquivos disjuntos)

Caminhos exatos de módulo o dev confirma; a regra é DONO ÚNICO por arquivo. Qualquer arquivo fora da lista da sua trilha: pedir à trilha dona.

| Trilha | Dono de | Histórias | Depende de |
| --- | --- | --- | --- |
| T0 Fundação de dados | `backend/prisma/schema.prisma` e `backend/prisma/migrations/*` (timestamps 20261229000000 em diante, 1 migração por fatia, em ordem), `backend/prisma/fixtures/*` novos, tipos gerados | modelos de F-100, `PedidoApagamento` (F-110), `LapideApagamento` (F-114), `cpfStatus`, `titularRef` | nada. Primeira a mergear. |
| T1 Backend núcleo CPF | novo módulo `backend/src/modulos/titular/*` (cifra, HMAC, validação CPF, serviço `Titular`), `backend/src/config/env.*` (variáveis de chave e pepper), contrato webhook do chatbot e DTO/zod do recebimento, `docs/contrato-cpf.md`, máscara em `mascarar.ts` | F-100, F-101, F-102, F-105 (parte backend) | T0 (modelos) |
| T2 Workflows n8n | TODOS os `n8n/workflows/WF-01.json` a `WF-06.json` e `n8n/schema.sql` (dono único dos JSON de workflow) e a doc dos fluxos | F-103 (WhatsApp), F-104, parte n8n de F-105, F-112 (workflow ou SQL de limpeza), F-116 | contrato F-117 de T1; schema só quando T0 liberar |
| T3 Streamlit | pasta do app Streamlit (chat web) e testes dele | F-103 (web), F-104 (web) | contrato F-117 |
| T4 Motor de apagamento | novo módulo `backend/src/modulos/lgpd/*` (serviço, controller, repositório, DTOs, auditoria), integração com Redis e arquivo via serviços existentes de `infra/redis` e `infra/arquivos` (só consome) | F-106 (API), F-107 (API), F-108, F-110, F-111, F-113, F-114, F-115 (geração) | T0, T1 (Titular), F-117 |
| T5 Painel LGPD | `frontend/src/**/lgpd/*` e entrada de menu da aba | F-106 a F-110 (UI), F-115 (download) | contrato da API de T4 (OpenAPI/zod) |
| T6 Qualidade e testes transversais | testes de varredura de PII (backend e2e), testes de regressão dos fluxos, `docs/decisoes.md` e docs de padrões. QA também escreve só em testes e `docs/` | F-105 varredura, CA-CP-04, 17, 18 | T1 a T4 |

Regras de coordenação:
1. T0 mergeia primeiro cada migração da fatia; as demais rebaseiam. Ninguém além de T0 toca em `schema.prisma` ou migrações. Pedido de campo novo: mensagem a T0.
2. Só T2 edita JSON de workflow n8n. Conflito de merge em JSON de workflow é impossível por construção.
3. Pontos de integração fixados em F-117 ANTES de codar: webhook (T1<->T2/T3), API da aba (T4<->T5), limpeza do `chatbot_hml` (T4<->T2).
4. Arquivos compartilhados fora de trilha (ex.: `app.module.ts`, `package.json`): editados só pelo dono da trilha T1 (módulo raiz) via pedidos curtos; evitar tocar.
5. Padrões do projeto: TypeScript estrito, sem `any` sem justificativa, tipos, lint e testes pelos scripts do `package.json`, tudo em `develop`.

## 5. Ordem

1. F-117 (contrato) e T0 (migração fatia 1) primeiro, em paralelo.
2. Fatia 1: T1 (F-100, F-101, F-102) -> T2 e T3 em paralelo (F-103, F-104) -> F-105 e varredura. Release de fatia 1 só com a regressão dos fluxos verde.
3. Fatia 2: T4 (F-106 API a F-110) e T5 em paralelo contra o contrato da API; migração T0 da fatia 2.
4. Fatia 3: F-111, F-112 (T2+T4), F-113 em paralelo; depois F-114, F-115; F-116 se sobrar tempo.
5. QA valida por fatia contra os CA-CP-xx.

## 6. Mapa de critérios CA-CP x histórias

CA-CP-01 F-103; 02 F-103; 03 F-103; 04 F-100, F-105; 05 F-105; 06 F-104; 07 F-107; 08 F-109; 09 F-108, F-111, F-112, F-113; 10 F-108; 11 F-108; 12 F-111; 13 F-115; 14 F-110; 15 F-111; 16 F-107; 17 F-108; 18 F-105; 19 F-105; 20 FORA (decisão D4: qualquer gestor logado; trocar por "sem login recebe 401", em F-106).

## 7. Riscos

- R1 (alto) Reversão da decisão "sem CPF" (Parte 2, seção 6, P-21): vira identificador forte. Mitigação: cifra, HMAC, máscara, varredura de PII (F-105), só dado fictício até o DPO validar. Registrar em `docs/decisoes.md` e atualizar `docs/ficha-contexto.md`.
- R2 (alto) O schema `chatbot_hml` e o Redis são as maiores fontes de PII; esquecer um bloqueia o "apagar tudo". Mitigação: F-111 e F-112 na lista do MVP funcional; teste de varredura E2E que falha com CPF ou telefone do titular após apagar.
- R3 (alto) Mudança toca contrato, 6 workflows, Streamlit, banco e painel: regressão. Mitigação: fatias, dono único de n8n e schema, regressão obrigatória no fim de cada fatia.
- R4 (médio) Decisão D2 (recusa vira anônimo) pode frustrar o cidadão que quer atendimento identificado sem CPF. Registrada como escolha do usuário; revisitar só se houver reclamação.
- R5 (médio) Aba aberta a qualquer gestor aumenta o risco de apagamento indevido (R-CP-08). Mitigação: confirmação digitada, auditoria com executor, origem do pedido obrigatória; dupla conferência fica fora (D4).
- R6 (médio) `sessaoRef` possivelmente derivada do telefone (R-CP-06): T4 confirma antes de F-111.
- R7 (médio) Colunas JSON (`RecebimentoChatbot.resumo`, `EventoAuditoria.detalhe`, `RelatorioGerencial.pacote`) podem ter texto ou protocolo; T4 varre antes de fechar o mapa de F-107.
- R8 (médio) Titulares com CPF digitado errado ou de terceiro (CB-CP-10, 11); mitigação: confirmação mascarada e aviso.
- R9 (baixo) Anonimização sem validação do DPO pode não ser anonimização (LGPD art. 12); a UI usa o termo "desidentificação" até validar.

## 8. Definição de Pronto desta parte

Vale a Definição de Pronto geral (código revisado, testes passando, critérios de aceite validados, sem erro de tipo ou lint), mais: CPFs de teste fictícios e válidos; teste de varredura sem CPF em claro (logs, auditoria, replay, `chatbot_hml`, Redis, URLs); regressão dos fluxos WhatsApp e Streamlit passando; migração aplicável sobre dados antigos sem CPF; documentação atualizada (`docs/contrato-cpf.md`, `docs/decisoes.md`); tudo em `develop`, sem mudar o deploy para master.

## 9. O que ficou de fora e por quê

- Papel "encarregado", dupla conferência e exibição do CPF completo (RF-CP-24 parte "mostrar", RN-CP-17): decisão do usuário (D4); qualquer gestor, só máscara.
- Apagamento por protocolo para pedidos sem CPF (CB-CP-06): D8; atendimentos antigos sem CPF não são achados, a aba avisa. Reabrir se o usuário quiser.
- Autoatendimento do titular no chat (RN-CP-18): D7.
- Mensagem automática de conclusão ao titular (RF-CP-41): pergunta 6, padrão: sem envio.
- Verificação de identidade do titular, portabilidade, correção, apagamento por telefone ou nome, backups já feitos, recolher minuta recebida, consulta à Receita, CNS e laudos: fora da Parte 11 (11.13).
- Supressão de célula pequena no Superset (N=5): Could, só se houver tempo; hoje os dados são fictícios.
- Retenção agendada de processo até data (RN-CP-12) e retenção diferenciada de denúncia sigilosa (RN-CP-10): ficam no padrão "anonimizar agora" até o DPO decidir; revisitar com ele.
- Perfumarias de interface (D10): foco em funcionar primeiro.
- Dúvida pendente única: nenhuma bloqueante. Ponto a confirmar quando o dev abrir F-117: se a limpeza do `chatbot_hml` é feita por rota do backend com conexão ao schema do n8n ou por workflow n8n; decisão técnica do dev, não de escopo.


# Backlog Parte 11 RETOMADA (18/12/2026)


## Revisão das decisões (prevalece)

- D1 revisada: CPF em todas as solicitações, manifestações identificadas, consulta e complemento. Denúncia (anônima ou identificada) NUNCA pede CPF.
- D2 mantida: recusa do CPF segue como anônimo, só informativo (dúvida 1 do requisito).
- Novo D11: CPF por regra fixa, sem IA; mascarado como `[CPF]` antes de qualquer OpenAI; teste automatizado prova a ausência.
- Novo D12: SES04 exige encaminhamento ANEXADO antes do pré-veredito. Ordem: nome, CPF, anexo, viabilidade.
- D4, D5 a D10 valem como estão.

## Revisão das histórias existentes

| Hist. | Mudança | Prioridade |
| --- | --- | --- |
| F-100, F-101 | Sem mudança. | Must |
| F-102 | Acrescenta: `cpf` rejeitado também em denúncia identificada. Backend nunca ecoa CPF. | Must |
| F-103 | Estado determinístico (F-120). Denúncia nunca entra. Comportamento igual em WhatsApp e Streamlit. Pede CPF em SES01, SES04, SES05, SES06, SES08 e manifestação identificada. | Must |
| F-104 | Mantida; altera a decisão M1 (registrar em `decisoes.md`). | Must |
| F-105 | Dividida: mascaramento passa para F-118; teste da OpenAI para F-119. F-105 fica com "fora de log, replay, auditoria, URL, exportação e máscara na UI". | Must |
| F-106 a F-110 | Sem mudança (fatia 3 do desenho, aba LGPD). F-107 inclui o anexo de encaminhamento na prévia. | Must |
| F-111 a F-113 | Sem mudança. | Must |
| F-114, F-115 | Sem mudança. | Should |
| F-116 | Sobe para Must e passa para a fatia 1B: salvar dados de execução do n8n desligado nos nós com CPF. Poda e revisão completa de logs seguem Could. | Must (parte) |
| F-117 | Contrato inclui: nome do campo, código de erro, estado "aguardando CPF", e a regra de que `api_outbox.payload` carrega só `titularRef`/máscara. | Must |

## Histórias novas

### F-118 Mascaramento de CPF antes de qualquer OpenAI (Must)
Como encarregado de segurança, quero que todo texto seja mascarado antes de ir à OpenAI, para que o CPF nunca chegue ao provedor.
- Dado texto com CPF formatado, só dígitos ou com espaços/hífen, então vira `[CPF]` (CA-CR-01).
- Vale no backend (`modules/ia/mascarar.ts`) e no nó equivalente do n8n (WF-01, WF-02, WF-06). Mesma tabela de casos nos dois.
- E-mails e números de 7 dígitos ou mais continuam mascarados como hoje (sem regressão).
- Falso positivo: número de protocolo e telefone de 11 dígitos com DDD não podem virar `[CPF]` se não passarem na validação dos dígitos; o telefone já é mascarado pela regra de números longos.
- O texto gravado (relato) também sai mascarado.
Dependências: F-101.

### F-119 Teste automatizado: nenhuma chamada à OpenAI leva o CPF (Must)
Como time, quero prova automática, para que ninguém reintroduza o vazamento.
- Dado CPF fictício válido digitado na etapa e em texto livre, em todos os fluxos, então o teste intercepta cada chamada de saída à OpenAI (backend e workflows com a OpenAI simulada) e falha se achar os 11 dígitos em qualquer formato (CA-CR-02).
- O teste falha se existir ponto de chamada à OpenAI fora da lista interceptada (detecção por varredura do código e dos JSON de workflow).
- Roda no `package.json` de teste padrão, sem OpenAI real.
Dependências: F-118, F-120, F-103.

### F-120 Etapa "pedir CPF" por regra fixa, sem IA (Must)
Como sistema, quero ler o CPF só por regra, para que nenhum modelo veja o número.
- Dado o estado "aguardando CPF", então a mensagem é validada por código e não passa por OpenAI, agente nem RAG (CA-CR-03).
- Dado CPF inválido, 3 tentativas e saída (seguir anônimo ou voltar) conforme F-103.
- O CPF é descartado do estado da sessão depois de enviado ao backend; fica só `titularRef`/máscara.
- Sessão aberta antes da mudança cai em estado válido (RG-CR-05).
Dependências: F-101, F-102, F-117.

### F-121 SES04: encaminhamento anexado antes do pré-veredito (Must)
Como cidadão, quero enviar meu encaminhamento médico em arquivo, para que a viabilidade seja verificada com o documento.
- Dado SES04, então a ordem é nome, CPF, dados, anexo, viabilidade (CA-CR-07).
- Dada a ausência de anexo, então pré-veredito RETIDO com motivo "aguardando documento de encaminhamento" e item não aprovável como Viável (CA-CR-05).
- Dado PDF ou imagem enviado (de generalista ou de outro médico), então o pré-veredito é gerado e a ficha mostra "Encaminhamento anexado: sim" (CA-CR-06).
- A pergunta sim/não/não sei sai da SES04; SES05, SES06 e SES08 intactas (CA-CR-08).
- Cidadão sem o documento recebe a explicação e o caminho do complemento por protocolo + CPF.
- Gestor vê aviso "sem encaminhamento" no detalhe.
Dependências: F-100, F-102, F-103, F-09, F-49 (anexos). Conflita com F-59 (resolvido: retido na SES04).

### F-122 Denúncia sem CPF em qualquer caminho (Must)
Como cidadão denunciante, quero nunca ser perguntado pelo CPF, para preservar meu sigilo.
- Dada denúncia anônima ou identificada, então nenhum passo pede CPF (CA-CR-04).
- Dada manifestação identificada que vira denúncia, então o CPF informado antes não é ligado ao processo da denúncia (RF-CR-07).
Dependências: F-103.

### F-123 CPF fora de execuções do n8n e do histórico do Streamlit (Must)
Como encarregado, quero fechar os dois lugares fáceis de esquecer, para o CPF não ficar em execução salva nem no navegador.
- Dado fluxo completo, então a varredura de execuções salvas do n8n, `api_outbox`, `chat_sessions`, `processed_messages` e `localStorage` do Streamlit não acha os 11 dígitos (CA-CR-09).
Dependências: F-103, F-116 (parte Must).

## Fatias (revisadas)

| Fatia | Conteúdo | Histórias | Entrega |
| --- | --- | --- | --- |
| 1A | CPF, validação, coleta sem IA, mascaramento e teste da OpenAI | F-117, F-100, F-101, F-102, F-118, F-120, F-103, F-122, F-119, F-105 | Cidadão informa CPF, nada vai à IA, teste prova |
| 1B | SES04 com anexo exigido, consulta com CPF, execução do n8n e Streamlit limpos | F-121, F-104, F-123, F-116 (parte) | Consulta especializada completa e consulta protegida |
| 2 | Aba LGPD e apagamento do Postgres | F-106 a F-110 | Apagar CPF no Postgres com prévia e auditoria |
| 3 | Redis, `chatbot_hml`, arquivos, lápide, relatório | F-111 a F-115 | Apagamento total e comprovado |

MVP desta retomada = fatias 1A e 1B. A aba LGPD (2 e 3) só começa com 1A e 1B mescladas na `develop` e a regressão dos fluxos verde.

## Priorização MoSCoW

- Must: F-100 a F-110, F-111 a F-113, F-117 a F-123. Justificativa: CPF sem mascaramento nem prova é risco maior que o ganho.
- Should: F-114, F-115. Justificativa: conforto de restauração e relatório; saem primeiro se faltar tempo.
- Could: F-116 (poda completa, revisão total de logs), supressão de célula pequena no Superset.
- Won't: ver "Fora".

## Trilhas paralelas (um dev-sênior por worktree, arquivos disjuntos, dono único por arquivo)

| Trilha | Dono de | Histórias | Depende de |
| --- | --- | --- | --- |
| T0 Dados | `backend/prisma/schema.prisma`, `backend/prisma/migrations/*`, fixtures novos | modelos de F-100, `cpfStatus`, `titularRef`, `PedidoApagamento`, `LapideApagamento` | nada, mergeia primeiro |
| T1 Núcleo CPF | `backend/src/modules/titular/*`, `backend/src/modules/ia/mascarar.ts`, `env.*`, DTO e `ferramentas.controller` do recebimento, `docs/contrato-cpf.md` | F-100, F-101, F-102, F-118, F-105 (backend) | T0 |
| T2 n8n | `n8n/workflows/WF-01..06.json`, `n8n/schema.sql` | F-103 (WhatsApp), F-120 (n8n), F-121 (n8n), F-104, F-123, F-116, F-112 | contrato F-117 |
| T3 Streamlit | pasta do app Streamlit e seus testes | F-103 (web), F-120 (web), F-121 (web), F-104 (web), F-123 (localStorage) | contrato F-117 |
| T4 Apagamento | `backend/src/modules/lgpd/*` | F-106 a F-111, F-113 a F-115 | T0, T1, fatia 1 |
| T5 Painel | `frontend/src/**/lgpd/*` e menu; detalhe do item para o aviso de F-121 só com pedido a T7 | F-106 a F-110 (UI), F-115 | contrato de T4 |
| T6 QA | testes transversais de varredura e de OpenAI (F-119), regressão, `docs/` | F-119, F-105 (varredura), F-123 | T1 a T3 |
| T7 SES04 e conversa | `backend/src/modules/item/*` (inclui `item.ts`), `backend/src/modules/conversa/*`, regra de retenção do pré-veredito, aviso no detalhe | F-121 (backend), F-120 (máquina de estados no backend), F-122 | T1 (serviço Titular), T0 |

Pontos de contato a fixar em F-117 antes de codar: webhook (T1 com T2/T3/T7), estado "aguardando CPF" e "aguardando encaminhamento" (T7 com T2/T3), API da aba (T4 com T5). T1 e T7 não editam o mesmo arquivo: T7 só consome `TitularService`; T1 só expõe o DTO.

Ordem: F-117 e T0 em paralelo; depois T1; depois T2, T3, T7 em paralelo; T6 fecha; fatia 2 só então.

## Riscos e regressão

- Os do requisito, 11.24 (RG-CR-01 a 08).
- Paralelismo: `item.ts` e `ferramentas.controller` são vizinhos de T1 e T7; contrato F-117 evita colisão.
- n8n guarda dados de execução: F-123 é bloqueio para encerrar a fatia 1B.

## Definição de Pronto desta retomada

Definição de Pronto geral mais: teste F-119 verde; varredura CA-CR-09 verde; regressão WhatsApp e Streamlit verde; SES05, SES06 e SES08 sem mudança de comportamento; CPFs de teste fictícios; migração sobre dados antigos sem CPF; tudo em `develop`.

## Fora e por quê

- Denúncia com CPF: decisão do usuário.
- Validação do conteúdo do encaminhamento (especialidade, assinatura, CRM): sem requisito e fora do escopo de triagem.
- Pedido "tenho o encaminhamento" digitado como prova: não aceito.
- Apagamento por protocolo para pedidos sem CPF: continua fora (D8).
- Verificação de identidade do titular, autoatendimento, papel de encarregado: continuam fora (D4, D7).
- Controle do histórico do WhatsApp e da Meta: fora do alcance do sistema.
