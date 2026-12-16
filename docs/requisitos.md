# Requisitos: Solicitação e Manifestação pelo WhatsApp

Feature: levar Solicitação (gera minuta, validada por um servidor no painel) e Manifestação (registro validado por um servidor no painel) para o WhatsApp do portal Saúde Integrada MT. Dúvida já funciona e só gera registro.

Situação deste documento: proposta. Os requisitos abaixo assumem as recomendações da seção 10. Se o usuário decidir diferente, eles mudam.

## 1. O que já existe

| Item | Situação encontrada |
|---|---|
| Entrada do WhatsApp (`backend/src/modules/chatbot/whatsapp.controller.ts`) | Aceita só texto, só de números em `WA_TEST_NUMBERS`. Envia sempre o evento `ORIENTAR`. Corta o texto em 500 caracteres. |
| Dúvida | Funciona. Responde com trechos homologados do acervo e registra o atendimento. |
| Fluxo de solicitação (n8n WF-03) | Existe para CEAF (SES01 e SES03), por eventos estruturados. Recebe referências fictícias (UUID), não dados nem documentos. O WhatsApp não consegue acioná-lo, porque exige `INICIAR_SOLICITACAO`. |
| Fluxo de manifestação (n8n WF-04) | Existe, também por eventos estruturados. O relato é só uma referência (`relato_ref`). **O texto do relato não é guardado em lugar nenhum.** Por texto, o WhatsApp não o aciona. |
| Registro no backend (`/v1/solicitacoes/minutas`, `/v1/ouvidoria/manifestacoes`) | Guarda só um recibo com metadados (`RecebimentoChatbot`). Não cria `Processo`. |
| Filas do n8n (`chatbot_hml.minutas` e `manifestacoes`) | Guardam um JSON com referências e alertas. Nenhuma tela as lê. |
| Modelo `operacao` | Já tem `Processo`, movimentações, pendências e versões de resposta com decisão e publicação. Há o repositório (`ProcessoRepository`), mas nenhuma rota HTTP o expõe. Não há campo para relato, minuta de pedido ou anexos. |
| Painel: manifestações (`/manifestacoes`) | A tela existe, mas é **simulada em memória**: dados fictícios que se perdem ao recarregar. Tem triagem, complementação e retomada. Não recebe nada do chatbot. |
| Painel: minuta de solicitação | **Não existe tela.** A tela `/painel/relatorios` revisa a minuta do relatório gerencial, que é outra coisa, e também é simulada. |
| Documento gerado | **Nenhum arquivo é gerado** (nem PDF nem DOCX). "Minuta" hoje é um registro JSON. O módulo `documento` e a ingestão em Python tratam do acervo de orientações. |
| Login do painel | Simulado. O backend não tem proteção de autenticação ativa, apesar de `backend/docs/arquitetura/http.md` descrever uma. |

Conclusão: não basta "ligar o WhatsApp". Faltam a conversa guiada no canal, a guarda do conteúdo, a ligação com o painel e a tela de validação.

## 2. Lacunas

- L-01: o WhatsApp não distingue dúvida, solicitação e manifestação.
- L-02: não há conversa que transforme respostas em texto livre nos campos que os fluxos esperam.
- L-03: relato, resumo do pedido e minuta não são armazenados.
- L-04: nada do que o chatbot registra vira item no painel.
- L-05: não há tela nem rota para validar minuta de solicitação, e a de manifestação não usa dados reais.
- L-06: não há autenticação para proteger o painel.
- L-07: o cidadão não recebe o resultado da validação.
- L-08: o envio de anexos (laudos, fotos, áudio) não existe.

## 3. Requisitos funcionais (primeiro recorte)

**Entrada e conversa**

- RF-01: no WhatsApp, o cidadão deve poder escolher entre tirar uma dúvida, fazer uma solicitação ou registrar uma manifestação, por menu numerado. Texto livre sem escolha continua sendo tratado como dúvida.
- RF-02: o cidadão deve poder cancelar a coleta em qualquer passo (comando "cancelar"). O que foi coletado é descartado.
- RF-03: o sistema deve fazer uma pergunta por mensagem e repetir a pergunta, com exemplo, quando a resposta for inválida.
- RF-04: antes de coletar dados, o sistema deve informar a finalidade, avisar que é um protótipo que só aceita dados fictícios e pedir a ciência do cidadão. Sem ciência, nada é coletado.
- RF-05: antes de registrar, o sistema deve mostrar um resumo e pedir confirmação. Sem confirmação, nada é registrado.

**Solicitação**

- RF-06: o sistema deve coletar, para medicamento de alto custo (SES01): tipo (inicial ou renovação), município, e uma descrição curta do pedido.
- RF-07: após a confirmação, o sistema deve montar uma minuta em texto com os dados coletados, a lista de documentos exigidos pelo catálogo e a indicação de que os documentos ainda não foram conferidos.
- RF-08: a minuta deve virar um item de solicitação "aguardando revisão", visível no painel.

**Manifestação**

- RF-09: o sistema deve coletar tipo (reclamação, sugestão, elogio ou solicitação de providências), município e relato.
- RF-10: após a confirmação, a manifestação deve aparecer na tela `/manifestacoes` em triagem, com o relato.

**Validação no painel**

- RF-11: o servidor deve ver uma lista dos itens pendentes, separando solicitação e manifestação, e abrir o detalhe com todo o conteúdo coletado.
- RF-12: o servidor deve poder editar o texto, aprovar, pedir correção ou reprovar. Pedir correção e reprovar exigem justificativa.
- RF-13: os dados do painel devem persistir: continuam iguais após recarregar a página ou reiniciar o serviço.

**Retorno ao cidadão**

- RF-14: ao registrar, o cidadão recebe o protocolo e o aviso de que um servidor vai analisar. A mensagem não promete deferimento nem prazo.
- RF-15: o cidadão deve poder consultar a situação informando o protocolo, a partir do mesmo número que abriu o pedido. A resposta só mostra o texto aprovado.

## 4. Requisitos não funcionais

- RNF-01 (segurança): nenhuma tela ou rota que mostre conteúdo de pedido pode ser acessada sem usuário autenticado. Um acesso anônimo deve ser recusado.
- RNF-02 (segurança): as verificações atuais do webhook (assinatura, número permitido) continuam valendo.
- RNF-03 (privacidade): relato, descrição, telefone e nome não podem aparecer em logs, auditoria, views do painel de indicadores nem no histórico de execuções do n8n.
- RNF-04 (confiabilidade): a mesma mensagem reentregue não cria item duplicado nem avança a conversa duas vezes.
- RNF-05 (confiabilidade): o cidadão só recebe o protocolo se o item já estiver gravado e visível no painel. Em caso de falha, recebe aviso para tentar de novo, sem perder os passos anteriores.
- RNF-06 (desempenho): cada resposta no WhatsApp sai em até 8 segundos em condição normal.
- RNF-07 (compatibilidade): os fluxos de dúvida, o portal `/atendimento` e os eventos de homologação continuam funcionando.
- RNF-08 (acessibilidade): mensagens em linguagem simples, com opções numeradas. As telas novas do painel funcionam por teclado.

## 5. Regras de negócio

- RN-01: nenhuma resposta individual chega ao cidadão sem aprovação de um servidor sobre a versão exata. Editar depois exige nova aprovação.
- RN-02: toda decisão registra quem, quando, sobre qual versão e com qual justificativa.
- RN-03: o sistema não defere nem indefere medicamento e não faz orientação clínica. O resultado trata só de documentação.
- RN-04: urgência médica ou policial interrompe a coleta e orienta ligar 192 ou 190.
- RN-05: manifestação anônima não recebe protocolo, resposta nem pedido de complementação.
- RN-06: solicitação de providências exige identificação (regra do contrato atual: não aceita sigilo nem anonimato).
- RN-07: a data do LME vale por até 90 dias e o limite é de 6 medicamentos do mesmo CID. Fora disso, gera alerta ao revisor, sem bloquear. Aplica-se quando houver coleta desses dados (não no primeiro recorte).
- RN-08: o protocolo do protótipo não equivale a registro oficial, e a mensagem diz isso.
- RN-09: as mudanças de situação seguem o ciclo já definido no modelo (`Processo`), sem atalhos criados pelo canal.

## 6. LGPD e dados sensíveis

- Solicitação de medicamento e relato de ouvidoria podem conter dado de saúde (dado sensível) e nomes de terceiros.
- O texto do WhatsApp passa por Biano (intermediário), backend, n8n e banco, além da própria Meta. Cada ponto que guarda conteúdo precisa ser conhecido.
- O mascaramento do WF-01 cobre só números longos e e-mails. Não remove nomes, diagnósticos nem endereços.
- Anonimato não é garantido neste canal: o identificador da conversa é calculado a partir do telefone, e a Meta e o Biano conhecem o número. Por isso a opção anônima não deve ser oferecida no WhatsApp.
- O projeto prevê apenas dados fictícios (`docs/ficha-contexto.md`). Não coletar CPF, CNS, laudos ou receitas no primeiro recorte.
- Definir prazo de descarte das coletas abandonadas. Proposta: 24 horas.

## 7. Casos de borda e erros

| ID | Situação | Comportamento esperado |
|---|---|---|
| CB-01 | Áudio, foto, PDF ou figurinha | Responder que só aceita texto. Hoje a mensagem é ignorada em silêncio. |
| CB-02 | Relato maior que o limite | Avisar o limite e pedir para resumir. Nunca cortar sem avisar. |
| CB-03 | Várias mensagens seguidas | Não misturar campos nem criar itens duplicados. |
| CB-04 | Coleta abandonada e retomada depois do prazo | Descartar e voltar ao menu, avisando. |
| CB-05 | Dúvida no meio da coleta | Responder que há coleta em andamento e oferecer continuar ou cancelar. |
| CB-06 | Painel ou backend fora do ar na confirmação | Conforme RNF-05. |
| CB-07 | Falha no envio da resposta após o registro | O item fica no painel. A consulta por protocolo ou a repetição da confirmação não duplicam. |
| CB-08 | Dois servidores decidem o mesmo item | O segundo recebe aviso de que o item mudou. |
| CB-09 | Protocolo inexistente ou de outro número | Mesma resposta genérica nos dois casos. |
| CB-10 | Denúncia | Orientar o canal oficial (Fale Cidadão), sem coletar. |
| CB-11 | Número fora da lista de teste | Ignorado, como hoje. |

## 8. Fora de escopo agora

- Anexos, áudio, OCR, transcrição e conferência documental real.
- Geração de arquivo PDF ou DOCX.
- Manifestação anônima, sigilosa e denúncia pelo WhatsApp.
- Coleta completa do CEAF (dados do paciente, LME, receita, exames).
- Solicitações de outros serviços (regulação, TFD, transplantes: só orientação).
- Envio automático do resultado ao cidadão fora da conversa (modelos de mensagem da Meta).
- Interpretação por IA da intenção ou redação da minuta por modelo de linguagem.
- Protocolo em sistema oficial e uso por números fora da lista de teste.
- Tela e revisão reais de relatório gerencial.

## 9. Suposições, riscos e aceite

**Suposições**

- S-01: é um protótipo acadêmico, com dados fictícios e números de teste.
- S-02: "manutenção", citada no pedido, significa "manifestação".
- S-03: "documento" significa a minuta em texto vista no painel.

**Riscos**

- R-01 (alto): o painel sem autenticação, em VPS pública, exporia relatos e pedidos. O `n8n/whatsapp-biano.md` já registra telas do gestor abertas sem login.
- R-02 (alto): o volume é maior do que parece. Conversa, armazenamento, rotas, telas e login são partes novas.
- R-03 (médio): o cidadão pode digitar dado real apesar do aviso.
- R-04 (médio): manter duas filas (`chatbot_hml` e `operacao`) pode gerar divergência. A fonte do painel deve ser uma só.
- R-05 (médio): a tela simulada usa tipos diferentes do contrato do chatbot (5 contra 7 tipos de manifestação, e situações que o recibo atual não tem).
- R-06 (baixo): recibo atual recusa campos fora do formato previsto. Incluir conteúdo exige mudar o contrato.
- R-07 (baixo): o WF-05 rotula como SES01 também as minutas originadas em SES03.

**Critérios de aceite do primeiro recorte**

- CA-01: de um número de teste, registrar uma solicitação SES01 até receber protocolo, e vê-la no painel com o mesmo conteúdo.
- CA-02: o mesmo para uma reclamação.
- CA-03: um servidor autenticado aprova um item e pede correção em outro. Após recarregar, as decisões permanecem, com autor e data.
- CA-04: consultar o protocolo antes da aprovação mostra só a situação. Depois, mostra o texto aprovado.
- CA-05: acessar o painel ou suas rotas sem login é recusado.
- CA-06: cancelar ou não confirmar não cria item.
- CA-07: reentregar a mesma mensagem não duplica.
- CA-08: uma dúvida continua sendo respondida como antes.

## 10. Perguntas em aberto (em ordem de impacto)

1. O que é o "documento" que a solicitação e a manifestação geram: a minuta em texto na tela do painel, ou um arquivo (PDF/DOCX) para baixar ou enviar ao cidadão? **Recomendação:** só o texto no painel.
2. A solicitação precisa receber documentos do cidadão (laudo, receita, LME) já nesta entrega? **Recomendação:** não. Só texto, e a minuta lista os documentos a apresentar.
3. O painel precisa de login de verdade nesta entrega? Sem ele, qualquer pessoa com o endereço vê os pedidos. **Recomendação:** sim, login simples para servidor. Se ficar de fora, rodar só em ambiente sem acesso público.
4. Depois da validação, o cidadão precisa receber o resultado automaticamente? Fora de 24 horas da última mensagem, a Meta exige modelo de mensagem aprovado. **Recomendação:** não. O cidadão consulta pelo protocolo.
5. A manifestação pode começar só identificada pelo número do WhatsApp, sem anônima, sigilosa e denúncia? **Recomendação:** sim.
6. A solicitação pode ficar só em medicamento de alto custo (SES01), com três dados (tipo, município, descrição)? **Recomendação:** sim.
7. "Manutenção", no pedido, era "manifestação"? Ou existe um quarto fluxo de manutenção de um pedido já feito (complementar, renovar, cancelar)? **Recomendação:** tratar como "manifestação".
