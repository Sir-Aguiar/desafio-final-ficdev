# Backlog: Solicitação e Manifestação pelo WhatsApp

Fonte: `docs/requisitos.md` (RF, RNF, RN, CB e CA citados abaixo são de lá).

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
| P-19 | U-10 cita transplante e é posterior a U-09. A triagem de transplante passa a ser coletada, sem afirmar regra alguma. **Confirmar.** |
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

Fora nome e telefone na solicitação (U-12), nenhuma exigência abaixo tem fonte homologada. **Os conjuntos são premissas** para o usuário confirmar. Nenhum dado é requisito de elegibilidade. Exceto em nome e telefone, a resposta "não sei" é aceita.

| Cenário | Coletar | Origem |
|---|---|---|
| Medicamento de alto custo | tipo (inicial ou renovação), município, nome do medicamento, motivo nas palavras do cidadão, nome e telefone de contato | Premissa, seção 14 dos requisitos. Contato: U-12 |
| Transplante | o que procura (órgão ou tecido, ou "não sei"), município, se já tem acompanhamento ou indicação médica (sim, não, não sei), situação em poucas palavras, nome e telefone de contato | Premissa sem fonte. Contato: U-12 |
| TFD | tratamento procurado, município, se tem indicação médica (sim, não, não sei), situação em poucas palavras, nome e telefone de contato | Premissa. Há manual estadual citado no inventário, ainda não obtido. Contato: U-12 |
| Consultas e exames | nada. Só orientação | Premissa. O inventário indica entrada pela UBS |
| Manifestações | tipo, município, relato | Já implementado |
| Denúncia | o que aconteceu, onde, quando, quem se envolveu, se presenciou | Premissa, seção 14 dos requisitos |

Manifestação e denúncia não pedem nome nem telefone de contato.

## Fatias de entrega

| Ordem | Entrega | Prioridade | Tamanho | Depende de |
|---|---|---|---|---|
| E1 | Conversa sem menu no n8n, com regras fixas (implementada) | Must | G | nada do usuário |
| E1.1 | Ajuste da E1 à triagem e ao contato | Must | P | nada do usuário |
| E3 | Veredito do gestor e ficha de triagem em PDF | Must | M | E1.1 |
| E9 | Triagem de transplante | Must | P | E3 e confirmação de P-19 |
| E2 | IA local entende texto livre | Must | M | capacidade da VPS |
| E4 | Denúncia sigilosa | Must | M | E1 |
| E5 | Imagem e PDF anexados | Should | M | E1 e disco da VPS |
| E6 | Áudio com transcrição local | Should | M | E5 e capacidade da VPS |
| E7 | Vídeo | Should | P | E5 e disco da VPS |
| E8 | Sugestão de viabilidade com fontes | Should | M | E2, E3 e fontes homologadas |
| E10 | Triagem de TFD | Could | P | E3 e confirmação do usuário |

A tabela está na ordem de implementação. E3 e E9 sobem porque não dependem da VPS. E5 e E8 caem para Should porque a triagem funciona sem elas. A numeração anterior foi mantida.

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

Hoje a solicitação coleta tipo, município e descrição, não pede nome nem telefone de contato, a minuta lista os documentos do catálogo e transplante recebe só orientação.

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

Transplante continua só com orientação até E9.

### E3. Veredito do gestor e ficha de triagem
Como gestor, quero marcar a solicitação como viável ou não viável, para liberar o caso para a área responsável.

- Dada uma solicitação, quando aberta, então há uma ficha de triagem em PDF com os dados do cidadão, incluindo nome e telefone, o que não foi informado e o veredito sugerido. Sem fonte, aparece "sem base para sugerir".
- Dado um visitante sem sessão, quando tentar obter a ficha em PDF, então é recusado.
- Dada uma solicitação aguardando análise, quando o gestor decidir, então escolhe viável ou não viável. Nada vem preenchido como decisão.
- Dado "não viável" sem justificativa, quando tentar salvar, então é recusado.
- Dada uma decisão sem texto de resposta aprovado, quando o cidadão consultar, então não vê o resultado.
- Dado um resultado liberado, quando o cidadão consultar, então vê "Viável" ou "Não viável" e o texto aprovado. Nunca vê a justificativa interna nem a sugestão.
- Dado um resultado "Viável", quando consultado, então a resposta diz que o caso segue para outra área da secretaria, fora deste atendimento, sem prometer prazo nem concessão.
- Dada uma solicitação decidida, quando consultada depois, então o sistema não mostra etapas posteriores.
- Dada uma falha na geração do PDF, quando o item for registrado, então ele aparece no painel mesmo assim, com aviso.

Para denúncia, o gestor marca procede, não procede ou inconclusiva (vale com E4). Manifestações seguem como hoje (H-05). O PDF é só das solicitações nesta entrega.

### E9. Triagem de transplante
Como cidadão, quero informar o que procuro sobre transplante, para que o gestor avalie a viabilidade.

- Dado um pedido sobre transplante, quando o assunto for confirmado, então o sistema coleta os dados iniciais da tabela, com os avisos e as regras de contato de E1.1.
- Dado o resumo confirmado, quando registrado, então valem os critérios de E3.
- Dada qualquer mensagem ao cidadão, quando enviada, então não afirma elegibilidade, posição em lista nem prazo.

### E10. Triagem de TFD
Mesmos critérios de E9, com os dados de TFD. Só entra se o usuário confirmar.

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

Se a VPS não comportar IA local, E1, E1.1, E3, E4, E5 e E9 continuam entregáveis. E2, E6 e E8 voltam para decisão do usuário.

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
8. Confirmar P-19 (transplante) e se TFD também terá triagem.

## Riscos

- Robô aberto a qualquer número: dado real de saúde, abuso e disco cheio. O limite por número não protege contra muitos números.
- Com nome e telefone, o item passa a identificar a pessoa junto do dado de saúde. Um vazamento fica mais grave. O aviso de dados fictícios não impede dado real.
- O telefone informado não é conferido e pode ser de outra pessoa.
- O cidadão pode entender "Viável" como concessão. O texto de E3 mitiga.
- O histórico do n8n pode guardar conteúdo sensível.
