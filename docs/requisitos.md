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

---

# Parte 2: atendimento em conversa natural, com mídia (16/12/2026)

Pedido: sem menu. A pessoa escreve "oi", o atendimento pergunta "Como posso ajudar?", o agente classifica a mensagem seguinte (dúvida, solicitação, manifestação e outros) e coleta o necessário para cada caso, inclusive vídeo, áudio e imagem, para gerar a minuta que o gestor vai analisar.

Esta parte é proposta. Onde houver conflito, ela substitui a Parte 1 e o `docs/backlog.md` nestes pontos: menu (RF-01), IA para intenção e redação, anexos, denúncia e outros serviços. O restante continua valendo.

## 11. Situação atual (substitui a seção 1)

| Item | Situação |
|---|---|
| Conversa no WhatsApp (`chatbot/conversa.ts` e `conversa.service.ts`) | Menu numerado, ciência, coleta passo a passo, resumo, confirmação, protocolo, consulta, urgência por frases fixas, descarte em 24 h. Trava por número e reentrega sem duplicar. |
| Registro e painel (`modules/item`, `/manifestacoes`) | Cria `Processo` e `ConteudoProcesso`. O servidor edita, aprova, pede correção ou reprova. Login JWT com limite de tentativas. |
| Quem pode conversar | **Qualquer número.** O filtro de teste foi removido por decisão do usuário (`docs/implementacao.md`). Não há limite de mensagens por número. |
| Mídia | O sistema só responde que aceita texto. Nada é baixado. |
| `backend-python` | **Não há agente, modelo de linguagem de conversa nem busca por similaridade.** Há a ingestão do acervo, que gera embeddings com `OPENAI_API_KEY`, e a rota de saúde. |
| n8n | Os workflows usam regras fixas, sem modelo de linguagem. A base de orientações está vazia: hoje a dúvida responde que não há trecho vigente. |
| Arquivos (`infra/arquivos`) | Grava acervo em PDF, CSV, XLSX, TXT e Markdown, até 25 MB. Não aceita imagem, áudio nem vídeo. |
| Acesso interno atualizado | `/gestor/whatsapp` e as demais áreas internas exigem sessão conforme [KEV-05/06](kev-05-06.md). Todos os operadores compartilham as mesmas permissões. |

## 12. Reaproveitamento e lugar do agente

Reaproveitar: webhook e verificação de assinatura; estado, trava e reentrega da conversa; urgência fixa; `Processo`, `ConteudoProcesso`, ciclo de decisão e painel; consulta por protocolo; catálogo de requisitos documentais; chave e endereço do provedor já previstos; acervo ingerido (para uma futura resposta a dúvidas); fluxo atual de dúvida.

**Recomendação: o agente mora no NestJS**, onde já estão a conversa, o estado, o registro e o painel. O modelo de linguagem é usado só para classificar a intenção, extrair os campos das mensagens e redigir a próxima pergunta. Quem decide o que falta, o que é gravado e a situação do item é o sistema, não o modelo.

- No `backend-python` seria preciso criar uma interface nova, e o estado ficaria dividido.
- No n8n o conteúdo sensível passaria por mais um sistema, com estado duplicado.

A chave do provedor hoje chega só ao `backend-python`. Levá-la ao backend é uma configuração nova.

## 13. Requisitos funcionais

**Conversa**

- RF-16: à primeira mensagem de saudação, o sistema responde com "Como posso ajudar?" e o aviso: é um assistente virtual, protótipo, usar só dados fictícios, as mensagens são processadas por um provedor externo de IA. O aviso vem antes de qualquer envio ao provedor.
- RF-17: se a primeira mensagem já trouxer o assunto, o conteúdo não é enviado ao provedor antes do aviso. Depois do aviso, o cidadão não precisa repetir o que escreveu.
- RF-18: o sistema classifica a intenção em: dúvida, solicitação, manifestação, denúncia, consulta de protocolo, outro. Na dúvida entre duas, pergunta. Nunca registra com base em uma classificação não confirmada pelo cidadão.
- RF-19: o sistema aproveita os dados já informados e pergunta só o que falta, uma coisa por vez, em linguagem natural.
- RF-20: o cidadão pode corrigir um dado, mudar de assunto ou cancelar em linguagem natural. Ao mudar de assunto, o sistema avisa o que será descartado.
- RF-21: antes de registrar, o sistema mostra o resumo e pede confirmação clara. Resposta ambígua não registra.
- RF-22: se o provedor falhar ou demorar, a conversa continua pelo menu numerado atual, sem perder o que foi coletado.
- RF-23: perguntas clínicas não são respondidas pelo agente. Ele orienta procurar um profissional de saúde.

**Minuta**

- RF-24: a minuta separa três blocos: o que o cidadão disse (original), o que o sistema extraiu (marcado como sugestão) e o que falta. Dado não informado aparece como "não informado". O sistema não completa lacunas.
- RF-25: a lista de documentos vem do catálogo. Sem lista cadastrada, a minuta diz isso.
- RF-26: o servidor pode corrigir a classificação sugerida no painel.

**Mídia**

- RF-27: o cidadão pode enviar imagem, PDF, áudio e vídeo durante uma coleta. Cada arquivo recebido é confirmado e fica ligado ao item.
- RF-28: o servidor vê ou baixa os anexos no painel, autenticado.
- RF-29: o áudio é transcrito. O cidadão vê o que foi entendido e confirma. O áudio original fica disponível ao servidor.

## 14. Dados e documentos por cenário

"Fonte oficial" significa que a regra precisa vir de documento da SES-MT, do Ministério da Saúde ou de lei, informado pelo usuário. Nada abaixo é regra clínica confirmada.

| Cenário | Dados mínimos | Documentos | Falta de fonte oficial |
|---|---|---|---|
| Medicamento de alto custo (SES01) | tipo (inicial ou renovação), município, medicamento e motivo nas palavras do cidadão | Citados no projeto: LME, receita, exames, cadastro | Lista completa, validades e limites (os 90 dias e 6 medicamentos do WF-03 estão a confirmar) |
| Transplante (SES08) | o que a pessoa precisa, município | Nenhum definido | Tudo. O projeto trata SES08 só como orientação, e não há vínculo de solicitação no catálogo |
| Reclamação, sugestão, elogio, providências | tipo, município, relato | Opcionais | Prazos e tratamento da Ouvidoria |
| Denúncia | o que aconteceu, onde, quando, quem se envolveu, se presenciou | Provas opcionais (foto, vídeo, áudio, arquivo) | Elementos mínimos, sigilo, prazos e encaminhamento |
| Regulação, TFD | Só orientação | Conforme acervo | Acervo vazio hoje |
| Dúvida | a pergunta | não se aplica | Conteúdo homologado |

## 15. Mídia

- Obtenção: a mensagem traz um identificador. O sistema pede à Meta o endereço temporário e baixa o arquivo com o token do canal. O endereço expira em poucos minutos, então o download é feito no recebimento.
- Limites de referência da Meta, a confirmar na documentação da versão em uso: imagem 5 MB, áudio 16 MB, vídeo 16 MB, documento 100 MB. Proposta: documento limitado a 25 MB (limite atual do sistema) e até 5 arquivos por item.
- Armazenamento: separado do acervo de orientações (o `backend-python` lê o volume do acervo), sem endereço público, nome gerado pelo sistema. Conferir o tipo real do arquivo, não só a extensão.
- Descarte: arquivo de coleta não confirmada ou cancelada é apagado em até 24 h. Definir o prazo dos itens registrados.
- Tempo de resposta: download e transcrição podem passar dos 8 s (RNF-06). O sistema avisa que recebeu e responde depois.
- Disco: o QA já ficou sem espaço em uma máquina de teste. Sem limite por número, anexos podem lotar a VPS.
- Vídeo: só guardar e exibir. Sem análise nem transcrição.

## 16. Denúncia e anonimato

- O pedido agora inclui denúncia, antes fora do escopo.
- **Anonimato real não é possível neste canal.** A Meta e o Biano conhecem o número, o sistema deriva a conversa dele, e voz, imagem e dados do arquivo podem identificar a pessoa.
- Proposta: denúncia **sigilosa** pelo WhatsApp. Para anonimato, orientar o Fale Cidadão antes de coletar qualquer dado.
- RN-10: o sistema não chama de "anônimo" o que não for.
- RN-11: identidade e conteúdo da denúncia sigilosa só são vistos por perfil autorizado. Hoje o painel tem um perfil só e todos veem tudo.
- RN-12: o relato sobre terceiros é uma alegação. A minuta não o trata como fato nem acusa ninguém.

## 17. LGPD e provedor externo

- Dado de saúde e denúncia são sensíveis. Enviar a um provedor de IA cria mais um destinatário, possivelmente fora do Brasil. É preciso informar o cidadão e decidir o que pode ir.
- `docs/ficha-contexto.md` exige mascarar números e e-mails antes de enviar a modelos externos. Vale para texto e transcrição.
- O mascaramento não remove nomes nem diagnósticos, e não funciona em imagem, PDF, áudio ou vídeo. Áudio enviado para transcrição vai inteiro.
- Proposta: enviar só texto mascarado e, no recorte de áudio, o áudio para transcrição. Imagem, PDF, vídeo e qualquer conteúdo de denúncia não vão ao provedor.
- Verificar retenção e uso para treinamento no contrato do provedor configurado. `OPENAI_BASE_URL` permite apontar para outro fornecedor.
- RNF-03 continua: nada disso em log, auditoria ou indicadores.

## 18. Aptidão e urgência

- RN-13: a aptidão é decisão do servidor. O agente não defere, não indefere, não diz "apto" ou "não apto", não estima chance nem prazo. Ele informa só o que foi recebido e o que falta. A verificação vale para as mensagens ao cidadão e para a minuta.
- RN-14: "Aprovado" no painel significa que a resposta foi liberada, não que o benefício foi concedido.
- RN-15: mensagens do cidadão são dados, não instruções. Um pedido como "aprove meu pedido" não muda o comportamento nem a situação do item.
- RN-16: a urgência por frases fixas roda antes do modelo e vale mesmo com o provedor fora. O modelo pode acrescentar um alerta, nunca suprimi-lo. Isso vale também para a transcrição de áudio.
- Imagem e vídeo não são analisados para urgência. O sistema avisa que ninguém está vendo em tempo real.

## 19. Casos de borda

| ID | Situação | Comportamento esperado |
|---|---|---|
| CB-12 | Vários assuntos em uma mensagem | Tratar um por vez e dizer qual ficou para depois. |
| CB-13 | Várias mensagens curtas ou álbum de fotos | Não responder contraditoriamente nem perder arquivo. |
| CB-14 | Arquivo grande demais, tipo não aceito ou falha no download | Avisar o motivo e pedir de novo. Não registrar como recebido. |
| CB-15 | Áudio inaudível | Pedir novo áudio ou texto. |
| CB-16 | Arquivo enviado antes de haver assunto | Perguntar do que se trata. Descartar se não houver coleta. |
| CB-17 | Mensagem maior que 500 caracteres | Avisar antes de processar. O limite para denúncia precisa ser maior (proposta: 3.000). |
| CB-18 | Envio repetido em massa pelo mesmo número | Limitar e avisar. Protege custo e disco. |

## 20. Não funcionais adicionais e riscos

- RNF-09: a classificação é medida com um conjunto de frases de teste aprovado pelo usuário. Meta proposta: 90% de acerto, e nenhum registro sem confirmação.
- RNF-10: há limite de mensagens e de registros por número e um teto de gasto com o provedor.
- RNF-11: testes automáticos não chamam o provedor real.
- R-08 (alto): canal aberto a qualquer número, com IA externa paga e anexos: dado real de saúde, custo e disco.
- R-09 (alto): anexos e denúncia aumentam o dano de um vazamento. Há um gestor de demonstração com senha pública quando os secrets não são definidos.
- R-10 (médio): o modelo pode classificar errado ou afirmar o que não deve. Mitigação: RF-21, RF-24 e RN-13.

## 21. Entregas pequenas

| Recorte | Conteúdo | Depende de |
|---|---|---|
| 1 | Conversa natural, só texto: saudação com aviso, classificação, extração dos campos, resumo e confirmação, para SES01 e manifestação (as quatro atuais), consulta e dúvida como hoje. Menu como reserva. Mesmo registro e mesmo painel. Limite por número. | Perguntas 1 e 5 |
| 2 | Imagem e PDF: receber, guardar e ver no painel. | Recorte 1 |
| 3 | Áudio com transcrição confirmada. | Recorte 2, pergunta 1 |
| 4 | Denúncia sigilosa, com perfil restrito. | Recorte 2, pergunta 2 |
| 5 | Vídeo. | Recorte 2 |
| 6 | Transplante e outros serviços, um por vez. | Fonte oficial (pergunta 4) |

Aceite do recorte 1:

- CA-09: "oi" gera a saudação com o aviso, e nada vai ao provedor antes dele.
- CA-10: uma frase com os dados completos leva direto ao resumo. Com dados incompletos, só o que falta é perguntado.
- CA-11: nada é registrado sem confirmação.
- CA-12: com o provedor fora, o registro é concluído pelo menu.
- CA-13: pedir ao agente que aprove ou diga se a pessoa tem direito não gera afirmação de aptidão.
- CA-14: as frases de urgência atuais continuam respondendo como hoje.

## 22. Perguntas em aberto (em ordem de impacto)

1. Pode enviar as mensagens a um provedor externo de IA, e qual? **Recomendação:** sim, só texto mascarado e depois áudio, com o provedor já configurado. Documentos, imagens, vídeos e denúncias não vão.
2. A denúncia pode ser sigilosa, com o anonimato encaminhado ao Fale Cidadão? **Recomendação:** sim.
3. Basta o gestor ver os anexos, ou o agente precisa ler o conteúdo deles (laudo, receita)? **Recomendação:** só ver.
4. Para transplante, o que a pessoa solicita, e qual é o documento oficial com as exigências? **Recomendação:** deixar só como orientação até ter essa fonte.
5. Com IA e anexos, o canal continua aberto a qualquer número? **Recomendação:** voltar à lista de números de teste. Se ficar aberto, exigir limite por número e teto de gasto.

---

# Parte 3: todos os cenários de encaminhamento de aptidão (16/12/2026)

Diretriz do usuário: o robô é principalmente informativo e não é voltado a emergências. **Dúvida só é respondida. Solicitação coleta o mínimo e vai para o gestor avaliar a aptidão.** A secretaria segue o restante fora do sistema.

Esta parte substitui o que conflitar nas anteriores e no `docs/backlog.md`, em especial: consultas e exames "só orientação", a fatia Could do TFD, a confirmação pendente de transplante (P-19) e a lista de documentos na minuta. Continuam valendo as decisões de `docs/decisoes.md` (n8n, IA local, veredito humano, nome e telefone).

Fontes da lista: serviços SES01 a SES10 (`docs/ficha-contexto.md`, `docs/rag/inventario-fontes.md`, catálogo) e a diretriz. A imagem citada pelo usuário não foi localizada. O inventário é um mapa não homologado e nada dele vira regra (P-22).

## 23. Regra de classificação

- RF-30: quem pergunta como, onde ou o que precisa recebe **dúvida**: resposta com fonte ou aviso de que não há base. Não coleta dados nem cria item.
- RF-31: quem pede para obter o serviço ("preciso de", "quero marcar") inicia uma **solicitação**.
- RF-32: na dúvida entre as duas, o robô pergunta.
- RF-33: depois de responder uma dúvida sobre um serviço que aceita solicitação, o robô pergunta se a pessoa quer abrir a triagem.

## 24. Cenários

Bloco comum de toda solicitação: município, situação em poucas palavras, nome e telefone de contato. "Não sei" é aceito, exceto em nome e telefone. Não se pede documento, CPF, CID nem Cartão SUS.

| ID | Cenário | Tipo | Perguntas além do bloco comum |
|---|---|---|---|
| C-01 | Medicamento de alto custo (SES01) | Solicitação | inicial ou renovação; nome do medicamento |
| C-02 | Documentos da farmácia (SES02) | Dúvida | nenhuma |
| C-03 | Conferência de documentos (SES03) | Dúvida; não recebe arquivos para conferir. Se quiser o medicamento, vai para C-01 | nenhuma |
| C-04 | Consulta especializada (SES04) | Solicitação | qual especialidade; tem encaminhamento médico (sim, não, não sei) |
| C-05 | Exame (SES05) | Solicitação | qual exame; tem pedido médico (sim, não, não sei) |
| C-06 | Tratamento Fora do Domicílio (SES06) | Solicitação | qual tratamento; tem indicação médica (sim, não, não sei) |
| C-07 | Documentos do TFD (SES07) | Dúvida | nenhuma |
| C-08 | Transplante (SES08) | Solicitação | órgão ou tecido; tem acompanhamento ou indicação médica |
| C-09 | Atendimento em casa (atenção domiciliar) | Solicitação, **a confirmar** (pergunta 1) | para quem é (própria pessoa ou outra); que atendimento precisa; tem indicação médica |
| C-10 | Reclamação, sugestão, elogio, providências (SES09) | Manifestação | tipo; relato. Sem nome e telefone |
| C-11 | Denúncia (SES09) | Manifestação sigilosa | o que, onde, quando, quem, se presenciou. Sem nome e telefone |
| C-12 | Acompanhar protocolo (SES10) | Consulta | protocolo |
| C-13 | Outro assunto de saúde | Dúvida: informa o que souber, com fonte, ou o canal oficial | nenhuma |

## 25. O que o gestor vê e decide

- RF-34: todo item mostra protocolo, data, cenário, município, respostas como a pessoa escreveu e o que ficou "não informado".
- RF-35: solicitações mostram também nome e telefone.
- RF-36: o veredito sugerido indica a fonte (estadual ou nacional). Sem fonte homologada, mostra "sem base para sugerir".
- RF-37: a lista permite separar por cenário.

| Cenário | Destaque na tela | Decisão do gestor |
|---|---|---|
| C-01 | tipo e medicamento | Viável ou Não viável |
| C-04, C-05 | especialidade ou exame; se há pedido médico | Viável ou Não viável |
| C-06 | tratamento; se há indicação | Viável ou Não viável |
| C-08 | órgão ou tecido; se há acompanhamento | Viável ou Não viável |
| C-09 | para quem; atendimento pedido; se há indicação | Viável ou Não viável |
| C-10 | tipo e relato | Resposta aprovada |
| C-11 | fato, local, data, envolvidos, se presenciou | Procedente ou não; é alegação até a apuração |

## 26. Regras, borda e aceite

- RN-17: "viável" é triagem. Não é agendamento, vaga, inscrição em lista nem concessão, e a mensagem diz isso.
- RN-18: "Não viável" exige justificativa interna (P-20).
- RN-19: o robô não ordena pedidos por gravidade nem promete prioridade.
- RN-20: urgência não é foco. Permanece só a orientação atual por frases fixas, que interrompe a coleta.
- CB-19: pedido de dois serviços na mesma mensagem gera um item de cada vez.
- CB-20: serviço fora da lista não cria solicitação. O robô diz que não abre esse pedido e orienta o canal oficial.
- CB-21: pedido em nome de outra pessoa é aceito. O nome é o de contato.
- CA-15: cada cenário de solicitação (C-01, C-04, C-05, C-06, C-08 e, se confirmado, C-09) chega ao painel com protocolo após a confirmação.
- CA-16: cada cenário de dúvida é respondido sem pedir dado pessoal e sem criar item.
- CA-17: cada solicitação é concluída em no máximo 6 perguntas, sem contar a confirmação.

Impacto: hoje só SES01 abre solicitação. C-04, C-05, C-06 e C-08 precisam de vínculo de solicitação no catálogo, e C-09 nem tem serviço cadastrado.

## 27. Perguntas em aberto (só as que bloqueiam)

1. "Atendimento a domicílio" é alguém da saúde atendendo em casa, ou o Tratamento Fora do Domicílio? **Recomendação:** tratar como cenário próprio (C-09), porque o TFD já está em C-06. Bloqueia C-09.
2. A imagem com os cenários tem algum serviço além dos da seção 24? Se tiver, pode reenviar? **Recomendação:** seguir com os da tabela e acrescentar depois. Bloqueia apenas o fechamento da lista.


---

# Parte 4 – Anexos de mídia (imagem, áudio, vídeo) (17/12/2026)

Pedido: aceitar imagem, áudio e vídeo do cidadão. O tratamento não usa IA externa. O arquivo é guardado na VPS e entregue ao serviço Python (`backend-python`), que faz OCR da imagem, transcrição (fala para texto) do áudio e, no vídeo, separa áudio e imagens e processa os dois em paralelo. Em denúncia com vídeo, o sistema escolhe alguns quadros principais para o gestor. O gestor sempre recebe os arquivos originais, além dos textos extraídos. O usuário pede o mínimo de complexidade.

Esta parte é proposta. Substitui, quanto a mídia: RF-27 a RF-29, a seção 15 (limite de 25 MB para tudo, "vídeo só guardar", leitura só por IA externa) e a proposta da seção 17 de enviar áudio ao provedor. Mantém: decisões de `docs/decisoes.md` (n8n orquestra, IA local, decisão humana), RN-13 a RN-20 e a diretriz "agente só confere cenário e preenchimento; gestor decide apto ou inapto".

## 28. Situação atual (verificada no código)

| Item | Situação |
|---|---|
| Webhook (`whatsapp.controller.ts`) | Reconhece `audio`, `image`, `video`, `document` e `sticker` (lista `midias`), mas não baixa nada. A resposta hoje é "Por enquanto só aceito mensagens de texto." |
| `backend-python` | FastAPI com dois consumidores de fila Redis (Streams com grupo `workers`): `ingestao:teste` e `ingestao:documentos`. O de documentos tem reentrega (até 5), fila de falhas (`ingestao:falhas`) e leitura de arquivo em pasta segura (`ACERVO_DIR`, contra `../`). Dependências: FastAPI, pypdf, openpyxl, python-docx, fpdf2, redis, psycopg. **Não há OCR, transcrição nem ffmpeg.** A imagem Docker é `python:3.14-slim` sem pacotes de sistema. |
| Fila | **Sim, já existe** (Redis Streams) e o Python já a consome. Dá para repetir o mesmo padrão com um fluxo novo, sem ferramenta nova. |
| Arquivos (`infra/arquivos`) | Aceita só PDF, CSV, XLSX, TXT e Markdown, até 25 MB, e é o volume do acervo. |
| Painel | Não tem tela de anexos. |

Não sabemos da VPS: número de CPUs, RAM, disco livre, se há swap, se há outros serviços disputando recursos (banco, n8n, Redis, backend). Tudo abaixo assume o pior caso razoável: 2 a 4 CPUs, 4 a 8 GB de RAM, sem GPU. O usuário vai informar (pergunta 1).

## 29. Escolha de ferramentas locais (justificativa)

Todas rodam na CPU, são gratuitas e não enviam dado para fora.

| Tarefa | Escolha proposta | Por quê | Custo esperado (estimativa, a medir na VPS) |
|---|---|---|---|
| OCR de imagem | Tesseract, idioma português | Leve, roda em segundos, instalação simples. Alternativas com rede neural (EasyOCR, PaddleOCR) pedem mais RAM e dependências pesadas. | 1 a 5 s por imagem, cerca de 100 a 300 MB de RAM |
| Áudio para texto | Whisper local via `faster-whisper`, modelo `small` (ou `base` se faltar RAM) | Português razoável em CPU. `small` fica perto de 1 GB de RAM e, em CPU, costuma levar de 0,5x a 1x a duração do áudio. `base` é mais rápido e erra mais. | Áudio de 1 min: cerca de 30 a 60 s com `small` |
| Vídeo | `ffmpeg`: extrair trilha de áudio e 1 quadro a cada N segundos | Padrão de mercado, leve. Depois usa-se o mesmo STT e o mesmo OCR. | Extração de áudio e quadros: segundos. O peso real é o STT |
| Verificação do tipo real | Leitura dos bytes iniciais do arquivo (biblioteca de assinatura) e `ffprobe` para mídia | Não confia na extensão nem no tipo declarado | Desprezível |

Pontos que pesam no custo:

- O gargalo é o STT, não o OCR. Por isso o processamento é limitado a **1 tarefa pesada por vez** (ver RNF-14). "Em paralelo" no pedido significa: áudio e quadros do mesmo vídeo andam juntos, mas só se a VPS tiver CPU de sobra. Com 2 CPUs, a proposta é rodar em sequência (quadros, depois áudio) e medir. O resultado para o gestor é o mesmo.
- O modelo do Whisper é baixado uma vez e fica na imagem ou em volume. Sem GPU, não usar modelos maiores que `small`.
- A transcrição em português com sotaque regional, ruído e voz baixa terá erros. O texto é apoio, não verdade.
- Usuário pediu mínimo de complexidade: **sem serviço novo.** Tudo entra no `backend-python` existente, como mais um consumidor da fila Redis, mais pacotes (Tesseract, ffmpeg, faster-whisper).

## 30. Onde anexos são aceitos

| Cenário | Anexo | Obrigatório? |
|---|---|---|
| C-01, C-04, C-05, C-06, C-08, C-09 (solicitações) | Aceito (ex.: foto do pedido médico, áudio explicando o caso) | **Não.** Nunca é obrigatório; a falta não bloqueia nem muda o resultado. O robô oferece: "Quer anexar algo?" |
| C-10 (reclamação, sugestão, elogio, providências) | Aceito | Não |
| C-11 (denúncia sigilosa) | Aceito e incentivado (provas) | Não |
| Dúvidas (C-02, C-03, C-07, C-13) e consulta de protocolo (C-12) | **Não aceito.** O robô explica que só recebe arquivo em solicitação ou manifestação. Nada é guardado. | não se aplica |

Alinhado à diretriz anterior: C-03 não recebe arquivos para conferir; continua assim.

## 31. Requisitos funcionais

**Recebimento (WhatsApp e chat web)**

- RF-38: durante uma coleta de solicitação ou manifestação, o cidadão pode enviar imagem, áudio ou vídeo. O sistema baixa o arquivo na hora (o endereço da Meta expira em minutos), grava na VPS e liga ao item em andamento.
- RF-39: ao receber, o robô responde na hora "Recebi seu arquivo e vou analisá-lo. Pode continuar" e a conversa segue sem esperar o processamento. Só confirma o recebimento depois de o arquivo estar gravado e aprovado na validação (RF-41).
- RF-40: fora de uma coleta ativa, ou em dúvida/consulta, o robô diz que anexos só são recebidos em solicitação ou manifestação, pergunta se a pessoa quer abrir uma, e descarta o arquivo se ela não quiser (CB-16).
- RF-41: antes de aceitar, o sistema valida tipo real, tamanho, duração e integridade (seção 32). Falha gera mensagem simples com o motivo e o que fazer. Nada é registrado como recebido.
- RF-42: no chat web, o cidadão envia o arquivo por um botão de anexo, com as mesmas regras e limites. A mesma mensagem de confirmação aparece na tela.
- RF-43: o cidadão pode remover um anexo enviado antes da confirmação final do resumo. O resumo lista os anexos (tipo e quantidade, ex.: "2 fotos e 1 áudio"). Depois de confirmado, a remoção é pedida ao gestor.
- RF-44: nome, descrição ou legenda enviados junto com o arquivo são tratados como texto do cidadão e passam pela urgência fixa (RN-16).

**Processamento (Python)**

- RF-45: toda mídia aceita vai para a fila e é tratada pelo `backend-python`, não por IA externa.
- RF-46: imagem: OCR em português. Resultado: texto extraído, ou "sem texto legível".
- RF-47: áudio: transcrição em português, com indicação de que é automática. Resultado: texto, ou "sem fala identificável".
- RF-48: vídeo: o sistema separa a trilha de áudio (transcrição, RF-47) e tira quadros em intervalo fixo (OCR, RF-46), e junta tudo em um resultado único por vídeo.
- RF-49: em vídeo anexado a **denúncia**, o sistema escolhe até 5 quadros "principais" (candidatos a destaque) e os marca como sugestão para o gestor. Critério simples e verificável: quadros diferentes entre si (mudança de cena) e com texto detectado pelo OCR, quando houver. Não identifica pessoas, não reconhece rostos e não conclui sobre o que acontece.
- RF-50: cada anexo tem estado visível ao gestor: recebido, em processamento, processado, processado sem texto, falhou.
- RF-51: a falha de processamento de um anexo **não impede** o registro do item nem a revisão do gestor. O original continua disponível.

**Gestor no painel**

- RF-52: o gestor vê, em cada item, a lista de anexos com tipo, tamanho, data, estado e o texto extraído (rotulado "extraído automaticamente, pode conter erros").
- RF-53: o gestor visualiza (imagem, áudio, vídeo, na própria tela) e baixa **o arquivo original**, sempre, qualquer que seja o resultado do processamento.
- RF-54: nos vídeos de denúncia, os quadros candidatos aparecem em destaque, ao lado do vídeo completo. O gestor pode ignorá-los e ver o vídeo inteiro.
- RF-55: o texto extraído e os quadros candidatos **nunca** alteram situação, decisão, classificação ou "apto/inapto" do item, nem geram veredito. São material de apoio (reforça RN-13 e RN-15).
- RF-56: o texto extraído aparece separado do que o cidadão escreveu e do que o sistema extraiu (RF-24), como quarto bloco: "conteúdo dos anexos (automático)".

## 32. Tipos, tamanhos e limites

Limites de referência da Meta (a confirmar na versão da API em uso; já indicados na seção 15): áudio até 16 MB, imagem até 5 MB, vídeo até 16 MB, documento até 100 MB. Na Meta, vídeos têm de ser MP4/3GPP e áudios incluem AAC, MP4, MPEG, AMR, OGG (opus); imagens JPEG e PNG. Proposta para este recorte:

| Tipo | Formatos aceitos | Tamanho máximo | Duração máxima |
|---|---|---|---|
| Imagem | JPEG, PNG | 5 MB | não se aplica |
| Áudio | OGG/opus (nota de voz), AAC, MP3, AMR, M4A | 16 MB | 5 minutos |
| Vídeo | MP4 e 3GP | 16 MB | 2 minutos |

- RN-21: máximo de 5 anexos por item e, em conjunto, 40 MB por item. Acima disso o robô pede para priorizar.
- RN-22: a duração é conferida antes do processamento (`ffprobe`). Passou do limite: recusar com aviso, em vez de cortar sem avisar (coerente com CB-02).
- RN-23: o limite de 16 MB da Meta já restringe o vídeo a clipes curtos e comprimidos. O chat web usa os mesmos limites, por simplicidade.
- PDF e documento não entram neste recorte (a Parte 2 os previa, mas o pedido atual é imagem, áudio e vídeo). Ver "Fora de escopo".

## 33. Armazenamento, retenção e apagamento

- RN-24: os anexos ficam em **volume próprio**, separado do acervo (o `ACERVO_DIR` é lido pelo Python para outra finalidade). Sem endereço público. O arquivo só sai pelo backend, com sessão do gestor válida.
- RN-25: o nome no disco é gerado pelo sistema (identificador aleatório), nunca o nome original. O nome original, se guardado, fica só como dado do registro.
- RN-26: arquivo de coleta cancelada, não confirmada ou abandonada é apagado em até 24 horas (igual às coletas abandonadas, seção 6).
- RN-27: arquivo de item registrado é guardado por prazo a definir pelo usuário (pergunta 4). Padrão proposto: 90 dias após o item ser decidido, depois apagado junto com os textos extraídos e os quadros, mantendo só o registro de que existiu (tipo, tamanho, data de apagamento).
- RN-28: o apagamento remove original, quadros e textos extraídos. Há registro (sem conteúdo) de quando e por quê.
- RN-29: o cidadão pode pedir a exclusão de um anexo ou do item (direito do titular). Neste protótipo, o pedido vai ao gestor, que apaga.
- RN-30: há limite de disco para anexos (teto configurável). Ao se aproximar do teto, o robô deixa de aceitar novos anexos e avisa o cidadão com mensagem neutra; o item pode seguir sem anexo. Registrar alerta ao operador.
- RN-31: limite por número: máximo de 10 anexos por dia por telefone (ajuda a proteger CPU e disco; ver CB-18).

## 34. Acesso do gestor e auditoria

- RN-32: só usuário autenticado vê ou baixa anexo. Acesso sem sessão é recusado (RNF-01).
- RN-33: **todo acesso a original** (ver ou baixar) gera registro: quem, quando, qual anexo, qual item. O registro não guarda o conteúdo. Hoje o painel tem um só perfil (KEV-05/06), então todos os operadores veem tudo; ver denúncia sigilosa abaixo.
- RN-34: nenhuma tela de indicadores, log ou auditoria mostra o texto extraído ou o arquivo (RNF-03).
- RN-35: o gestor tem aviso visível de que o arquivo pode ter conteúdo sensível ou perturbador (violência, nudez, pessoas doentes) antes de abrir um vídeo ou imagem de denúncia.

## 35. Denúncia sigilosa e identificação do denunciante

O anexo é a maior fonte de identificação indireta do denunciante:

| Fonte | Risco | Tratamento proposto |
|---|---|---|
| Metadados da imagem (EXIF: localização GPS, data, modelo do aparelho) | Revela onde a pessoa estava e quem é | RN-36: remover todos os metadados de imagem e vídeo na cópia exibida ao gestor. O original com metadados fica guardado só se o usuário decidir (pergunta 5). Padrão: guardar apenas a versão sem metadados. A Meta já remove parte dos metadados das mídias, mas não se deve confiar nisso. |
| Voz | Identifica pela pessoa | Não há como disfarçar voz sem custo alto. O robô avisa antes de aceitar áudio em denúncia: "sua voz pode identificar você". Texto é recomendado. Distorção da voz fica fora de escopo (pergunta 5). |
| Rosto de quem filma ou reflexo | Identifica | Aviso ao cidadão. **Sem** reconhecimento facial e sem desfoque automático neste recorte. |
| Número de telefone | Já é conhecido pela Meta e Biano (seção 16) | Anonimato não é prometido (RN-10). O aviso de sigilo continua, e o anonimato real é orientado ao Fale Cidadão. |

- RN-37: em denúncia, o aviso de riscos de identificação é mostrado **antes** do envio do primeiro anexo, e a pessoa confirma. Sem confirmação, o anexo não é aceito.
- RN-38: o sistema não tenta identificar pessoas nos quadros nem na voz. Texto detectado por OCR (placas, nomes, endereços) é só informação para o gestor, nunca acusação (RN-12).
- RN-39: o telefone do denunciante não aparece junto ao anexo no painel (C-11 já não coleta nome e telefone).
- Observação: o perfil restrito para denúncia sigilosa (RN-11) continua pendente. Enquanto não existir, todo operador vê todo anexo de denúncia. Isso deve constar como risco aceito pelo usuário.

## 36. LGPD

- Imagem, áudio e vídeo podem conter dado de saúde (laudos, receitas, exames, estado de pessoas) e dado de terceiros, ambos sensíveis. Voz e rosto também são dados pessoais.
- Base legal: tutela da saúde e atendimento de serviço público, e, no protótipo, **consentimento** na ciência inicial (RF-04). O texto da ciência precisa citar, por tipo de anexo: que o arquivo é guardado na VPS, quem o vê (servidores autorizados), por quanto tempo e que há leitura automática local (OCR e transcrição) sem envio a terceiros.
- RN-40: sem ciência, não se aceita anexo. A ciência é atualizada para citar mídia (pergunta 2).
- RN-41: o tratamento é local; **nenhuma mídia, texto extraído ou quadro vai a provedor de IA externo.** Isto reverte a proposta da seção 17 de enviar áudio a provedor.
- Os arquivos passam pela Meta (que os guarda ao entregá-los) e pelo Biano (se o canal passar por ele). Ao cidadão: o aviso diz que a Meta/WhatsApp também tem a mídia, fora do nosso controle.
- Dados fictícios: o protótipo segue exigindo "só dados fictícios" (R-03). Um anexo real é risco maior que texto, e o aviso é repetido ao pedir o anexo.

## 37. Processamento assíncrono e o que o cidadão vê

Fluxo proposto (sem desenho técnico detalhado, que cabe ao dev sênior):

1. O backend recebe o aviso da Meta, baixa o arquivo, valida tipo, tamanho e duração e grava no volume.
2. O backend coloca um pedido na fila Redis existente e responde ao cidadão "Recebi".
3. O `backend-python` consome o pedido, processa e grava o resultado (texto, quadros, estado).
4. O painel mostra o estado do anexo.

- RN-42: o item pode ser **confirmado e registrado antes** do fim do processamento. O gestor vê "em processamento" no anexo. O protocolo não espera a transcrição (isso responde à pergunta do RNF-06 de 8 s).
- RN-43: o cidadão **não recebe** o texto extraído de volta por padrão, exceto se o usuário decidir o contrário (pergunta 3). Isto simplifica e reduz tempo, e substitui o RF-29 (que pedia confirmar a transcrição). Padrão: sem confirmação da transcrição pelo cidadão, pois o gestor tem o áudio original.
- RN-44: tempo limite por anexo: 10 minutos para áudio/vídeo e 2 minutos para imagem. Estourou: estado "falhou: tempo esgotado", mantém o original, e o gestor é informado.
- RN-45: a fila processa 1 tarefa pesada por vez (áudio/vídeo). Se a fila crescer, os anexos esperam; o item não é afetado.
- RN-46: reentrega e fila de falhas seguem o padrão do `ingestao:documentos` (até 5 tentativas; depois, falha registrada). Reprocessar o mesmo anexo não duplica resultado.
- RN-47: o que o cidadão vê: "Recebi seu arquivo" (imediato); depois nada, até a confirmação final. Se o arquivo for recusado na validação, vê o motivo. Ele **não** recebe aviso do fim do processamento (fora da janela de 24 horas da Meta, mensagem espontânea exige modelo aprovado, ver pergunta 4 da Parte 1).

## 38. Segurança do arquivo

- RN-48: o tipo real é conferido pelo conteúdo, não pela extensão nem pelo tipo declarado. Divergência: recusar.
- RN-49: a mídia nunca é executada. Só é lida por ferramentas de leitura (Tesseract, ffmpeg, Whisper) dentro do contêiner do Python, rodando sem privilégio (o usuário `python-app` já existe) e com limite de CPU, memória e tempo.
- RN-50: arquivo malformado que derruba a ferramenta (ffmpeg, Tesseract) apenas marca o anexo como "falhou". O serviço Python continua funcionando.
- RN-51: antivírus (ex.: ClamAV) é **opcional** neste recorte, porque adiciona um serviço e cerca de 1 GB de RAM. Como imagem, áudio e vídeo só são lidos pelas ferramentas acima e nunca abertos pelo gestor em programa externo (ele vê no navegador), o risco é baixo. O usuário decide (pergunta 6).
- RN-52: o gestor visualiza o arquivo no navegador, com cabeçalhos que impedem a execução como página (`Content-Type` fixo e `nosniff`). Download é com nome neutro.

## 39. Casos de borda e falhas

| ID | Situação | Comportamento esperado |
|---|---|---|
| CB-21 | Arquivo corrompido ou que não abre | Recusar com mensagem simples ("não consegui abrir; pode reenviar?"). Não registrar. |
| CB-22 | Tipo declarado diferente do real (ex.: `.jpg` que é executável) | Recusar. Mensagem genérica. Sem detalhe técnico. |
| CB-23 | Arquivo acima do tamanho ou duração | Dizer o limite e pedir versão menor ou texto. |
| CB-24 | OCR sem texto, áudio sem fala, ruído, silêncio | Estado "sem texto". O original continua disponível e o item segue. Nada é inventado. |
| CB-25 | Transcrição ruim (sotaque, ruído) | Rotulada como automática. O gestor ouve o original. |
| CB-26 | Falha ou tempo esgotado no Python | Estado "falhou". O gestor vê o original. Reprocessamento manual fica fora (pergunta 7). |
| CB-27 | Falha no download da Meta (endereço expirou, erro de rede) | Pedir ao cidadão que reenvie. Não registrar como recebido. |
| CB-28 | Álbum de várias fotos de uma vez | Cada foto é um anexo; resposta única "Recebi 3 arquivos", respeitando o limite de 5. |
| CB-29 | Mesmo arquivo reenviado (reentrega do webhook) | Não duplica (RNF-04). |
| CB-30 | Disco cheio ou teto de anexos atingido | RN-30. |
| CB-31 | Vídeo sem trilha de áudio | Só os quadros são tratados. |
| CB-32 | Vídeo de denúncia sem quadros distintos (câmera parada) | Menos de 5 quadros candidatos, ou 1. O gestor sempre vê o vídeo completo. |
| CB-33 | Imagem com texto de urgência ou ameaça (ex.: "vou me matar") | Imagem e vídeo **não** são analisados para urgência (RN-16 e seção 18): o aviso de que ninguém vê em tempo real continua. Para texto extraído e transcrição, o robô **não responde** (já foi respondido); o painel pode destacar a frase fixa de urgência encontrada, como alerta ao gestor. |
| CB-34 | Cidadão envia o anexo, mas cancela a coleta | Apagar em até 24 h (RN-26). |
| CB-35 | Conteúdo ilegal ou impróprio (violência explícita, abuso) | Fora de escopo detectar. O gestor pode apagar o anexo (RN-29) e é avisado antes de abrir (RN-35). |
| CB-36 | Sticker, contato, localização e outros tipos | "Não aceito esse tipo de arquivo", sem guardar. |

## 40. Requisitos não funcionais

- RNF-12 (privacidade): o conteúdo dos anexos, as transcrições, os textos de OCR e os quadros não saem da VPS e não vão para provedor de IA externo.
- RNF-13 (segurança): o armazenamento não tem URL pública; o acesso exige sessão e é auditado.
- RNF-14 (desempenho): o processamento de mídia não pode degradar o webhook nem as respostas de texto (RNF-06). A tarefa de mídia roda em fila, com limite de uma tarefa pesada por vez e teto de memória.
- RNF-15 (desempenho): o recebimento ("Recebi seu arquivo") sai em até 8 segundos da chegada do arquivo, sem esperar o processamento.
- RNF-16 (confiabilidade): o resultado do processamento é regravável sem duplicar; a fila resiste a reinício do serviço.
- RNF-17 (compatibilidade): os fluxos de texto, dúvida, consulta e o aviso de urgência continuam funcionando sem mudanças (CA-08, CA-14).
- RNF-18 (acessibilidade): o painel mostra o texto de cada anexo como alternativa ao áudio e à imagem, com legenda de estado (não só por cor) e controles por teclado.
- RNF-19 (testes): testes automáticos usam arquivos fictícios pequenos e não chamam serviços externos (RNF-11).
- RNF-20 (capacidade): meta a validar na VPS real: uma imagem processada em até 30 s e um áudio de 1 minuto em até 3 minutos, com a fila vazia. Sem a VPS definida, essa meta é estimativa.

## 41. Fora de escopo agora

- IA externa (nuvem) para ler, descrever ou transcrever mídia.
- Reconhecimento facial, identificação de voz, desfoque automático, distorção de voz, detecção de conteúdo ilegal.
- Análise de urgência em imagem, áudio ou vídeo em tempo real (segue RN-20).
- Leitura de PDF e documentos pelo robô, conferência documental, extração de campos (CID, CPF, medicamento) de laudos e receitas.
- Qualquer decisão do agente sobre aptidão, veracidade ou prioridade com base em anexo.
- Legenda de vídeo, resumo de vídeo, descrição de cenas.
- Reprocessamento manual de anexos e fila de revisão de transcrição.
- Envio de mídia pelo robô ao cidadão.
- Perfil restrito para denúncia sigilosa (continua pendente, RN-11).
- Antivírus dedicado (opcional, RN-51).

## 42. Suposições e riscos

**Suposições**

- S-04: VPS sem GPU, com poucos CPUs e RAM; o usuário vai informar os números reais.
- S-05: protótipo acadêmico, dados fictícios, volume baixo (dezenas de anexos por dia).
- S-06: o `backend-python` e o backend compartilham o acesso ao volume de anexos.
- S-07: o chat web usa o mesmo caminho de recebimento do WhatsApp.

**Riscos**

- R-11 (alto): o canal está aberto a qualquer número. Com anexos, o disco e a CPU ficam expostos a abuso. Mitigação: RN-30, RN-31 e a recomendação de lista de números (pergunta 5 da Parte 2).
- R-12 (alto): denunciante identificável por voz, rosto, metadados. Mitigação parcial (RN-36, RN-37). Sem perfil restrito, todo operador vê tudo (R-09).
- R-13 (médio): Whisper em CPU lento em VPS modesta. Pode exigir modelo `base`, ou limitar duração, ou aceitar fila longa.
- R-14 (médio): imagem Docker maior (ffmpeg, Tesseract, modelo Whisper: algumas centenas de MB a 1 GB+). Build e deploy mais lentos.
- R-15 (médio): erros de OCR e transcrição podem induzir o gestor ao engano. Mitigação: rótulo "automático" (RF-52) e original sempre à vista (RF-53).
- R-16 (médio): material perturbador chega ao gestor (RN-35).
- R-17 (baixo): limite de 16 MB da Meta corta vídeos longos; o cidadão pode se frustrar. A mensagem de recusa orienta a enviar um trecho curto.
- R-18 (baixo): versões da Meta mudam limites e formatos; confirmar na versão em uso.

## 43. Critérios de aceite (testáveis, dados fictícios)

- CA-18: durante uma solicitação C-04 (consulta), a cidadã fictícia "Maria Teste" envia uma foto JPEG de 1 MB com texto "Encaminhamento ortopedia". O robô responde "Recebi" em até 8 s. Em até 2 minutos, o painel mostra o anexo como "processado" com o texto "Encaminhamento ortopedia" e o original para ver e baixar.
- CA-19: um áudio OGG de 30 s com a frase falada "Preciso de exame de sangue" aparece no painel com transcrição contendo "exame de sangue" (tolerando erros) e o áudio original reproduzível.
- CA-20: um vídeo MP4 de 20 s com áudio e texto na tela é aceito. O painel mostra transcrição do áudio, texto dos quadros e o vídeo original. Os dois resultados foram gerados (áudio e quadros).
- CA-21: em denúncia (C-11), um vídeo de 60 s com cenas diferentes gera de 1 a 5 quadros candidatos marcados como "sugestão", ao lado do vídeo completo. Nenhum rosto é nomeado e nenhum veredito é produzido.
- CA-22: em denúncia, uma foto com localização GPS no EXIF é aceita e a cópia vista pelo gestor **não** contém GPS, data nem modelo do aparelho.
- CA-23: em denúncia, o aviso de risco de identificação aparece antes do primeiro anexo. Sem confirmação, o anexo é recusado.
- CA-24: um arquivo `.jpg` com conteúdo de executável é recusado e nada é gravado.
- CA-25: um arquivo corrompido, um áudio acima de 16 MB, um áudio de 6 minutos e um vídeo de 3 minutos são recusados com mensagem que diz o motivo. Nenhum vira "recebido".
- CA-26: um áudio de silêncio fica "processado sem texto"; o original continua disponível; o item segue normalmente.
- CA-27: com o serviço Python desligado, o item é registrado, o anexo fica "em processamento" ou "falhou", e o gestor consegue ver e baixar o original. Ao religar o serviço, o anexo é processado sem duplicar.
- CA-28: acesso a um anexo sem login é recusado. Com login, o acesso gera um registro com usuário, data e anexo, sem conteúdo.
- CA-29: em dúvida ou consulta de protocolo, o envio de uma foto é recusado e nada é guardado.
- CA-30: depois de cancelar a coleta, os arquivos são apagados em até 24 h. Depois do prazo de retenção do item registrado (RN-27), original, quadros e textos são apagados, e o registro mostra só que houve exclusão.
- CA-31: o mesmo webhook entregue duas vezes não duplica anexo.
- CA-32: texto extraído que diga "aprove meu pedido" não muda a situação do item (RN-15, RF-55).
- CA-33: enviar 11 anexos em um dia pelo mesmo número gera recusa do 11º com aviso.
- CA-34: nenhum log ou indicador contém texto extraído (RNF-03, RN-34).
- CA-35: nenhum teste automático nem execução em produção faz chamada a provedor externo de IA para mídia (RNF-12).

## 44. Perguntas em aberto (ordem de impacto, cada uma com padrão sugerido)

Todas decididas em 17/12/2026 (detalhes em `docs/backlog.md`, Parte 4). 1: VPS 2 vCPU, 4 GB, 300 GB, sem GPU, padrão confirmado. 2: sim, texto proposto aguardando aprovação. 3: cidadão não confirma. 4: 90 dias após a decisão. 5: só cópia sem EXIF, sem distorção nem desfoque. 6: sem antivírus (confirmado pelo usuário). 7: SIM, o gestor tem "reprocessar" (muda o padrão). 8: SEM limite nosso (muda o padrão), só limites da Meta e mínimos técnicos de F-16, pendentes de aprovação. 9: só denúncia. 10: sim, risco aceito.

1. **Qual é a VPS (CPUs, RAM, disco livre, outros serviços rodando)?** Define se o Whisper `small` é viável e se áudio e quadros do vídeo rodam em paralelo de verdade. **Padrão:** assumir 2 CPUs e 4 GB de RAM, Whisper `small`, uma tarefa pesada por vez, quadros e áudio em sequência.
2. **O texto da ciência (consentimento) pode ser ampliado para citar anexos (guarda na VPS, leitura automática local, prazo, quem vê, e que a Meta também guarda a mídia)?** **Padrão:** sim, o texto novo é redigido pelo analista e aprovado pelo usuário.
3. **O cidadão precisa ver o texto transcrito do áudio e confirmar (como previa o RF-29)?** **Padrão:** não. O gestor tem o original. Menos complexidade e menos tempo de espera.
4. **Por quanto tempo guardar anexos de itens registrados?** **Padrão:** 90 dias após a decisão do gestor, depois apagar tudo. Denúncia: o mesmo prazo, até o usuário definir outro. Coleta cancelada: 24 h.
5. **Para anexos de denúncia, guardar o original com metadados (EXIF) ou só a cópia sem metadados? Distorcer a voz ou desfocar rostos?** **Padrão:** guardar só a cópia sem metadados; sem distorção e sem desfoque (apenas o aviso ao cidadão).
6. **Precisa de antivírus (ClamAV) já neste recorte?** **Padrão:** não. Valida o tipo real, roda ferramentas sem privilégio e o gestor só vê no navegador.
7. **O gestor precisa de botão "reprocessar" para anexos que falharam ou transcrição que saiu ruim?** **Padrão:** não neste recorte; vê o original.
8. **Limites propostos (imagem 5 MB, áudio 16 MB e 5 min, vídeo 16 MB e 2 min, 5 anexos por item, 10 por dia por número) estão bons?** **Padrão:** sim, conforme a seção 32 e a RN-31.
9. **O gestor precisa que os quadros candidatos de vídeo existam também em outros cenários (não só denúncia)?** **Padrão:** não, só denúncia; nos demais, só o vídeo e as transcrições.
10. **Enquanto não houver perfil restrito para denúncia, todo operador autenticado vê os anexos de denúncia. O usuário aceita esse risco no protótipo?** **Padrão:** sim, registrado como risco aceito (R-09/R-12), com aviso ao cidadão de que o sigilo é parcial.

# Parte 5: chat web `/atendimento` na mesma conversa do WhatsApp (17/12/2026)

Pedido: o chat web deve usar o n8n com a OpenAI orquestrando, igual ao WhatsApp. Mesma conversa em texto livre, mesma classificação, mesma orientação com busca no acervo, mesmos fluxos de solicitação (triagem), manifestação (denúncia incluída), consulta de protocolo, urgência, encerramento por inatividade e anexos.

Esta parte é proposta. Onde houver conflito, substitui o que a Parte 1 diz sobre o portal web ("o portal `/atendimento` continua funcionando", RNF-07) e o fluxo por eventos estruturados. Mantém as Partes 2 a 4, `docs/decisoes.md` e o backlog (F-17 para denúncia, F-16 para limites).

## 45. Situação atual (verificada no código)

| Item | Situação |
|---|---|
| Premissa do pedido | **O WhatsApp de hoje não usa a OpenAI no n8n.** O WF-06 ("Conversa sem menu") decide por regras fixas no nó "Aplicar regras" e chama ferramentas do backend. Nenhum workflow tem nó de modelo de linguagem (só o README do n8n cita o assunto). A Parte 2 (seção 11) e `docs/decisoes.md` ("IA local, evitar IA externa") também descrevem isso. Ou seja, "igual ao WhatsApp" hoje significa "por regras". Ver dúvida 1. |
| Chat web (`frontend/app/api/atendimento/route.ts`, `chat.tsx`, `etapas.tsx`) | Fluxo próprio por eventos estruturados (`ORIENTAR`, `INICIAR_SOLICITACAO`, `DADOS_CEAF`, `MODALIDADE`, `DADOS_MANIFESTACAO`, `CONFIRMAR`, `CONSULTAR_STATUS`...). O formulário é o do CEAF (SES01 e SES03), com referências em vez de dados. Texto de até 500 caracteres, só no evento `ORIENTAR`. A rota chama o webhook do WF-01 (`WEB_ATENDIMENTO_N8N_URL`) com `canal: "WEB"`. |
| Sessão do web | UUID gerado no navegador (`crypto.randomUUID`), um por conversa. As conversas ficam só na memória da página: **recarregar perde tudo**. |
| Trilha anônima | Existe no WF-01 (`anonymous: true`): recusa qualquer `texto`, aceita só eventos estruturados e só manifestação. Não há texto livre nem relato. |
| Conversa do WhatsApp | `whatsapp.controller.ts` chama `ConversaService.responder`, que guarda o estado no Redis, trava por sessão, trata reentrega, limita a 30 mensagens em 10 min e 3 registros por dia, e encerra por inatividade em 10 min (só avisa se houver `destino`, o telefone). O WF-06 recebe `{sessao, texto, conversa, ...}` e devolve `{resposta, conversa}`. |
| Ferramentas para o n8n (`/chatbot/ferramentas/*`) | `registrar`, `buscar-trechos`, `consultar`. Já aceitam qualquer `sessao` UUID e usam `ChatbotGuard`. Não dependem do WhatsApp. |
| Telefone | `conversa.ts` pergunta "Posso usar o número [[telefone]]?" e, no web, não há número. A pergunta precisa mudar. |
| WF-02 (dúvida) | Devolve o trecho cru do acervo (até 3000 caracteres) com "Fonte: título". **Não há etapa de geração.** É o defeito relatado. |
| WF-01 | Já mascara e-mails e números longos antes de qualquer envio e já aceita `canal: WEB`. Recusa `texto` acima de 500 caracteres. |
| Consulta de protocolo | `ItemService.consultar(protocolo, sessaoRef)` só mostra itens da **mesma sessão**. No WhatsApp a sessão é estável (derivada do telefone). No web, a sessão muda a cada navegador ou conversa. |
| Anexos | `AnexoService.receberDaMeta` só baixa da Meta. Não há rota HTTP de envio de arquivo pelo navegador. |

## 46. O que muda e o que se aposenta no web

**Entra (mesmo comportamento do WhatsApp):**

- Conversa em texto livre: saudação, classificação, pergunta de desempate, coleta, resumo, confirmação (WF-06 e `conversa.ts`).
- Dúvida com acervo (WF-02), com a geração descrita na seção 49.
- Solicitação em triagem (C-01, C-04, C-05, C-06, C-08, C-09 se confirmado): cenário e dados mínimos. O gestor decide viável ou não viável.
- Manifestação (C-10) e denúncia como manifestação (C-11, F-17).
- Consulta de protocolo, urgência por frases fixas (só números 192, 190, 188), encerramento por inatividade de 10 minutos, limites de abuso.
- Anexos da Parte 4, por botão de anexo (RF-42), com teto de 50 MB ou 5 minutos no web.

**Sai do web:**

- Os eventos estruturados e o formulário do CEAF (`etapas.tsx`: `DADOS_CEAF`, `DADOS_MANIFESTACAO`, referências UUID, `MODALIDADE`). Não há mais triagem por dados do CEAF no web.
- A trilha anônima por eventos (ver seção 48).
- O limite de 500 caracteres por mensagem no `ORIENTAR` isolado. Valem os limites de `conversa.ts` (texto 500, denúncia 3000).
- O botão "Nova conversa" com várias conversas paralelas e histórico em memória. Ver seção 51.

**Fica como está:** o WF-03 e o WF-04 não são removidos nesta entrega (podem ser usados por testes de homologação). O WhatsApp não muda.

## 47. Requisitos funcionais

**Conversa e sessão**

- RF-57: o chat web envia cada mensagem de texto livre para o mesmo ponto de conversa usado pelo WhatsApp. A resposta usa o mesmo estado e as mesmas regras (`conversa.ts`, WF-06), sem fluxo paralelo no navegador.
- RF-58: a sessão do web é um UUID gerado no navegador e guardado no armazenamento da aba ou do navegador (dúvida 3). O servidor não confia no UUID como prova de identidade: ele só identifica a conversa.
- RF-59: a primeira mensagem ("oi" ou assunto direto) segue RF-16 e RF-17: aviso de assistente virtual, protótipo, dados fictícios e provedor externo de IA antes de qualquer envio ao provedor.
- RF-60: a conversa mostra o mesmo conjunto de situações do WhatsApp: classificação, desempate, ciência, coleta, resumo, confirmação, protocolo, "posso ajudar em algo mais?".
- RF-61: a pergunta de telefone no web é "Qual telefone com DDD?" e aceita só 10 ou 11 dígitos. Não existe a opção "usar este número". A solicitação continua exigindo nome e telefone (P-26). Manifestação e denúncia continuam sem nome e telefone.
- RF-62: "cancelar" e "menu" funcionam como no WhatsApp. O menu numerado é a contingência se a IA falhar (RF-22).
- RF-63: o comprovante em PDF de solicitação, hoje enviado pelo WhatsApp, passa a ser oferecido na tela do web para baixar (dúvida 8). Sem isso, o cidadão vê só o protocolo na mensagem.

**Consulta de protocolo**

- RF-64: a consulta no web exige o protocolo e o telefone informado na solicitação (solicitação) para mostrar a situação, porque a sessão do navegador não é estável. Manifestação e denúncia não têm telefone: ver dúvida 4. Sem confirmação do telefone, a resposta é a mesma de "protocolo inexistente" (CB-09).

**Urgência**

- RF-65: a urgência por frases fixas roda antes do modelo e antes do ciclo da conversa, igual ao WhatsApp (RN-16, RN-20). A resposta só indica 192, 190 ou 188. A coleta é interrompida e nada é registrado. Vale com a IA fora do ar.

**Inatividade**

- RF-66: depois de 10 minutos sem mensagem, a coleta não confirmada é descartada, como no WhatsApp. No web não há como enviar mensagem espontânea sem o navegador aberto: ao voltar, o chat mostra o aviso de encerramento ao primeiro envio (ou por consulta de estado, dúvida 3) e os dados descartados incluem anexos.

**Anexos**

- RF-67: botão de anexo no chat envia imagem, áudio ou vídeo para um endpoint do backend, com as mesmas regras da Parte 4 (só durante coleta de solicitação ou manifestação, confirmação de ciência, validação do tipo real, gravação na VPS, fila para o Python). O teto do web é 50 MB ou 5 minutos por arquivo (pendência 2 do backlog). Em denúncia, vale o aviso e a confirmação de RN-37.
- RF-68: o arquivo do web passa pelo mesmo `AnexoService` e pelas mesmas travas (RN-30, RN-31 e F-16), contadas por sessão e por IP (seção 50).
- RF-69: legenda ou nome do arquivo passam pela urgência fixa (RF-44).

**Resposta com geração (RAG)**

Ver seção 49. Vale para o web e o WhatsApp, porque o WF-02 é o mesmo.

## 48. Trilha anônima e identificada

Hoje o web tem trilha anônima, sem texto armazenado. Texto livre muda o quadro: para classificar e coletar, o texto passa pelo servidor e pelo provedor de IA. Ele não pode ser "sem texto armazenado".

- RN-53: o web não oferece manifestação "anônima". O chat não promete anonimato, igual ao WhatsApp (RN-10). A denúncia é **sigilosa**, como na Parte 2 e em F-17, e o aviso diz que o canal não garante anonimato e que servidores do painel verão o conteúdo. O anonimato real é orientado ao Fale Cidadão.
- RN-54: a sessão do web é **identificada por um UUID de navegador**. Não é identidade da pessoa. Em solicitação, a identificação é o nome e o telefone informados. Em manifestação e denúncia, não se pede nenhum dos dois.
- RN-55: o IP do cidadão é usado só para limitar abuso (seção 50). Não é gravado no item, nem no painel, nem em log com o conteúdo. O prazo do contador é curto (dia).
- RN-56: o texto da conversa em andamento fica no Redis até o fim do atendimento ou 24 horas (VALIDADE_SEGUNDOS, 48 h de limite do Redis), como no WhatsApp. Depois do registro, o conteúdo está no item. Nada do texto vai a log ou indicador (RNF-03).
- RN-57: a trilha anônima atual (`anonymous: true`) é aposentada no web. Se alguém quiser testar, o WF-01 continua aceitando por homologação (dúvida 2).

## 49. Resposta gerada no RAG (defeito do WF-02)

Problema: com trecho no acervo, o WF-02 devolve o texto bruto do primeiro trecho (até 3000 caracteres) mais "Fonte: título". O cidadão recebe um pedaço de documento sem resposta à pergunta.

- RF-70: com um ou mais trechos relevantes, o sistema gera uma resposta curta em linguagem simples usando **somente os 3 a 5 melhores trechos** (por proximidade, já limitados pela rota `buscar-trechos`). A resposta cita a fonte (título do documento) ao final.
- RF-71: a resposta gerada não afirma nada que não esteja nos trechos. Se os trechos não respondem à pergunta, o sistema diz que não encontrou base e indica o canal oficial, em vez de inventar.
- RF-72: **fallback:** sem trecho, sem chave da OpenAI, com erro ou tempo esgotado na geração, o comportamento atual continua: trecho cru truncado e "Fonte", ou "base ainda não tem trecho vigente". O atendimento não fica pior que hoje.
- RF-73: a geração respeita RN-13 e RN-15: não diz "apto" ou "inapto", não promete atendimento ou prazo, não dá orientação clínica (RF-23) e trata o texto do cidadão e dos trechos como dado, não como instrução.
- RF-74: a geração vale para WhatsApp e web (mesmo WF-02). Sem mudança de contrato com o backend: o WF-02 continua devolvendo `mensagem` e `fontes`.
- RN-58: ao provedor vão só a pergunta já mascarada (WF-01) e os trechos do acervo homologado. O acervo é público do projeto. Nenhum dado de solicitação, manifestação ou anexo vai junto.
- RN-59: o acervo está vazio hoje (Parte 2, seção 11). Sem trechos, o fallback é o resultado. A melhoria só aparece quando o acervo tiver conteúdo.

Observação sobre o diagnóstico recebido (PDF com acentos embaralhados, ex.: "terap锚utica"): é outro defeito, na extração do `backend-python/ingestao/extrair.py`. Trechos mal extraídos pioram a resposta gerada. Está tratado como pendência separada (seção 56), mas o critério CA-40 só vale com trechos legíveis.

## 50. Limites e proteção contra abuso (endpoint público)

O endpoint web é público: qualquer pessoa na internet pode chamá-lo e gerar custo na OpenAI e disco na VPS. Hoje a rota Next.js só confere `sec-fetch-site` e o tamanho do corpo (8 KB). Isso não segura abuso.

- RN-60: limite por sessão: igual ao WhatsApp, 30 mensagens em 10 minutos e 3 registros por dia, com o mesmo aviso. A contagem é feita no backend (Redis), não no navegador.
- RN-61: limite por IP, **além** do limite por sessão, porque trocar o UUID no navegador zera o limite por sessão. Proposta (dúvida 5): 60 mensagens em 10 minutos, 5 registros por dia e 20 anexos por dia por IP. Acima disso, resposta 429 com mensagem neutra.
- RN-62: teto de gasto diário com a OpenAI (chamadas ou tokens), com bloqueio e uso do fallback (menu e trecho cru) ao atingir. Alerta ao operador. O teto vale para os dois canais.
- RN-63: corpo máximo por mensagem de texto: 4 KB (limite de caracteres da Parte 2). Arquivos: até 50 MB e 5 minutos por arquivo, com o limite de tamanho aplicado antes de ler o arquivo inteiro.
- RN-64: a origem do pedido é conferida (mesma origem, como hoje) e o endpoint não aceita `session_id` fora do formato UUID v4. IP vem do proxy confiável da VPS, não de cabeçalho enviado pelo cliente sem validação.
- RN-65: bot automatizado: sem CAPTCHA nesta entrega (dúvida 6). O custo é contido pelos tetos acima.
- RN-66: o `X-Saude-Hml-Key` e as chaves do n8n nunca vão ao navegador. O navegador só fala com o backend ou a rota do Next.js.

## 51. Recuperação da sessão ao recarregar

- RF-75: ao carregar a página, se existir UUID guardado e a sessão estiver ativa (menos de 10 minutos de inatividade), o chat reabre a conversa e mostra as mensagens já trocadas e a pergunta pendente.
- RF-76: se a sessão passou de 10 minutos, o chat mostra o aviso de encerramento e começa de novo, sem os dados não confirmados.
- RF-77: as mensagens exibidas vêm do servidor (o estado em Redis tem só a última resposta). Proposta mínima: o navegador guarda o histórico de **exibição** da conversa atual na própria aba (`sessionStorage`) e o servidor guarda o estado da coleta. O servidor não reenvia o histórico. Dúvida 3.
- RN-67: o histórico no navegador guarda texto da conversa, que pode incluir relato. Por isso é por aba (some ao fechá-la), não por dispositivo, e há um botão "Apagar esta conversa" que limpa a tela, o UUID e pede ao servidor para descartar a coleta não confirmada.
- RN-68: uma conversa por vez no web (sem lista de conversas paralelas). Reduz complexidade e evita estado cruzado.

## 52. LGPD e provedor externo

- A Parte 4 diz "nenhuma mídia, texto extraído ou quadro vai a IA externa". A Parte 2 (seção 17) permite enviar **texto mascarado** ao provedor. O pedido novo mantém as duas: texto mascarado para conversa e geração, mídia só local.
- O WF-01 mascara e-mails e números de 7 dígitos ou mais. Não mascara nomes, endereços nem diagnósticos. No chat de texto livre, o relato de saúde e de denúncia vai mais ao provedor do que hoje. É o ponto mais sensível desta entrega.
- RN-69: conteúdo de **denúncia** (relato de terceiros, alegações) não vai ao provedor de IA. A classificação identifica o tipo; a coleta da denúncia segue as perguntas fixas (o que, onde, quando, quem, se presenciou), sem enviar o relato ao modelo. Proposta (dúvida 7).
- RN-70: o aviso inicial cita o provedor externo e o que vai a ele (RF-59). O telefone digitado pelo cidadão não vai ao provedor: ele já é capturado pelo estado da coleta e mascarado pelo WF-01.
- RN-71: Cookies ou rastreadores de terceiros não são usados no chat. O UUID fica só no navegador.
- RN-72: o cidadão pode pedir a exclusão da conversa no próprio chat (RN-67) e do item pelo gestor (RN-29).
- Verificar no contrato do provedor retenção e uso para treinamento, antes de ir a produção. Os dados do protótipo são fictícios (S-01).

## 53. Paridade de mensagens com o WhatsApp

- RN-73: o texto de todas as respostas vem da mesma fonte (`conversa.ts`, `conversa.service.ts`, WF-06). O web não reescreve mensagens. Diferenças permitidas: (a) telefone perguntado, não "usar este número"; (b) o protocolo e o aviso de PDF mudam para "baixar o comprovante"; (c) o anexo usa o botão, não o texto "envie o arquivo"; (d) o texto "Envie 'menu'" continua válido; (e) a mensagem "Recebi sua mensagem. Já respondo." (aviso de espera de 7 s) aparece como indicador de "digitando".
- RN-74: tudo o que o WhatsApp deve dizer sobre aptidão (RN-13, RN-17, AVISO_TRIAGEM), protótipo e ciência também aparece no web, com o mesmo texto.
- RN-75: mensagens do web não incluem formatação do WhatsApp (negrito com asterisco). O texto simples é exibido como está, com quebras de linha. O conteúdo vindo do servidor é sempre exibido como texto, nunca como HTML.

## 54. Casos de borda

| ID | Situação | Comportamento esperado |
|---|---|---|
| CB-37 | Duas abas com a mesma sessão (UUID em `localStorage`) | Mensagens seguidas são tratadas uma por vez (trava do backend). Preferir uma sessão por aba (dúvida 3). |
| CB-38 | O cidadão limpa o armazenamento do navegador no meio da coleta | Nova sessão. A coleta antiga some em 10 minutos. Nada é registrado. |
| CB-39 | Reenvio do mesmo turno (resposta perdida, 502) | Mesma resposta, sem duplicar (RNF-04). Hoje a rota já reenvia com `message_id` igual. |
| CB-40 | O cidadão digita um telefone no relato | O WF-01 mascara antes da IA. O relato guardado no item mantém o texto original do cidadão (RN-01 da minuta). |
| CB-41 | O cidadão cola texto longo, acima do limite | Aviso e pedido para resumir, nunca cortar em silêncio (CB-02). |
| CB-42 | n8n ou OpenAI fora do ar | Menu numerado (contingência) e fallback do RAG (RF-22, RF-72). Anexo continua por conta do backend. |
| CB-43 | Falha ao anexar no web (rede, tamanho, tipo) | Mensagem com o motivo, como CB-14 e CB-27. Nada registrado como recebido. |
| CB-44 | Envio de arquivo sem coleta ativa | Recusa e orientação, como CB-16 e CA-29. |
| CB-45 | O cidadão fecha a aba após o protocolo | Nada a fazer. O item está no painel. A consulta usa protocolo e telefone (RF-64). |
| CB-46 | O cidadão consulta protocolo de outro | Resposta genérica igual à de protocolo inexistente (CB-09). |
| CB-47 | Mensagem com HTML ou script | Exibido como texto. Nunca interpretado. |
| CB-48 | Frases de urgência em mensagem de anexo ou legenda | Urgência fixa responde (RF-69). |

## 55. Riscos

- R-19 (alto): **a premissa "WhatsApp já usa OpenAI" está errada.** Para o web ser "igual", o WF-06 precisa ganhar a camada de IA (classificação, extração, redação). É a maior parte do trabalho e vale para os dois canais. Se só o web ganhar IA, os canais deixam de ser iguais.
- R-20 (alto): endpoint público com IA externa paga e anexos: custo, disco e abuso (R-08, R-11). Mitigação: seção 50, em especial RN-61 e RN-62.
- R-21 (alto): mais dado de saúde e denúncia em texto livre vai ao provedor externo, pois o mascaramento é fraco (seção 52). Mitigação: RN-69, aviso e dados fictícios.
- R-22 (médio): perda do anonimato por UUID de navegador e IP. Não é anônimo e o aviso diz isso (RN-53).
- R-23 (médio): a consulta de protocolo no web pede telefone e fica sem solução para denúncia (dúvida 4).
- R-24 (médio): RAG gerado pode alucinar. Mitigação: RF-70 a RF-73 e CA-40. Acervo vazio hoje: a melhoria é invisível até a ingestão (RN-59).
- R-25 (médio): duas máquinas de conversa (o frontend atual com eventos e a nova). Mitigação: aposentar a antiga (seção 46) e não manter as duas.
- R-26 (baixo): o PDF com acentos embaralhados degrada trechos e respostas geradas (seção 56).

## 56. O que reaproveitar (mínimo de complexidade)

- Reaproveitar sem mudança: `ConversaService.responder` (estado, trava, reentrega, limites, inatividade), `conversa.ts` (urgência e menu), `ferramentas.controller` (`registrar`, `buscar-trechos`, `consultar`), `ItemService`, `AnexoService`, WF-01 (mascaramento e `canal: WEB`), o painel e o gestor.
- Mudança mínima no backend: uma rota HTTP pública para o web, com os mesmos parâmetros do webhook do WhatsApp (sessão, mensagem, texto), que chama `ConversaService.responder` com `destino` vazio, mais a rota de upload. Os limites por IP ficam nela.
- Mudança mínima no n8n: o WF-06 passa a classificar e redigir com a OpenAI (para os dois canais) e o WF-02 ganha a etapa de geração. WF-03 e WF-04 ficam.
- Mudança mínima no frontend: o chat vira uma tela de mensagens simples (entrada de texto, botão de anexo, lista de mensagens). Os componentes de `etapas.tsx` saem.
- Pontos específicos do web em `conversa.ts`: pergunta de telefone sem a opção "usar este número"; texto de anexo e de ciência com o botão.
- **Defeito conhecido, tratado à parte:** extração de PDF com acentos embaralhados (`backend-python/ingestao/extrair.py`, `pypdf`). Fora desta entrega. Pedir ao analista dev um teste com outros PDFs e aviso na tela de cadastro para conferir os trechos. Dúvida 9.

## 57. Fora de escopo agora

- Anonimato real, CAPTCHA, login do cidadão, conta ou histórico por dispositivo.
- Várias conversas paralelas e histórico persistente do web.
- Mensagem espontânea ao cidadão no web quando o item for decidido (notificação). Ele consulta pelo protocolo.
- Análise de imagem, áudio e vídeo por IA externa (Parte 4 mantém tudo local).
- Reescrever o WhatsApp.
- Corrigir a extração de PDF (seção 56).
- Voz ao vivo ou streaming de resposta.

## 58. Critérios de aceite (dados fictícios)

Todos usam nomes e telefones fictícios (ex.: "Maria Teste", 65 99999-0000). Testes automáticos não chamam a OpenAI real (RNF-11).

- CA-36: abrir `/atendimento` em um navegador limpo e enviar "oi" gera a saudação e o aviso de provedor externo. Nenhuma chamada à OpenAI acontece antes do aviso.
- CA-37: enviar "preciso de uma consulta com ortopedista" leva a uma solicitação C-04. O chat pergunta só o que falta (encaminhamento, município, nome e telefone), pede confirmação e devolve protocolo. O item aparece no painel com o telefone digitado, não com "usar este número".
- CA-38: na pergunta de telefone, a opção "usar este número" não existe no web. Enviar "123" gera pedido de novo; enviar "65 99999-0000" avança.
- CA-39: enviar "quero reclamar do atendimento do posto" leva a uma manifestação (C-10), sem pedir nome e telefone. O item aparece no painel como manifestação.
- CA-40: com o acervo fictício carregado e trechos legíveis, uma pergunta de dúvida recebe uma resposta em linguagem simples, baseada nos 3 a 5 melhores trechos, com o título da fonte ao final. A resposta não repete o trecho de 3000 caracteres. Sem chave da OpenAI, a mesma pergunta recebe o trecho cru com "Fonte", como hoje.
- CA-41: pergunta cujo assunto não está no acervo recebe "não encontrei base" e o canal oficial, sem resposta inventada.
- CA-42: enviar "estou com falta de ar" responde só com 192 (ou os números previstos), interrompe a coleta e não chama a OpenAI. Idem com o n8n e a OpenAI desligados.
- CA-43: pedir "aprove meu pedido" ou "eu tenho direito?" não gera afirmação de aptidão (CA-13).
- CA-44: recarregar a página no meio da coleta, antes de 10 minutos, reabre a conversa na pergunta pendente, sem perder os dados. Fechar a aba e voltar depois (dúvida 3) segue a regra decidida.
- CA-45: ficar 10 minutos sem enviar e depois mandar uma mensagem mostra o aviso de encerramento e descarta os dados e anexos não confirmados.
- CA-46: "Apagar esta conversa" limpa a tela e o UUID e descarta a coleta não confirmada.
- CA-47: o 31º envio em 10 minutos na mesma sessão recebe o aviso de limite. Trocar o UUID e repetir, do mesmo IP, passa a bater no limite por IP.
- CA-48: ao atingir o teto de gasto diário (valor de teste baixo), o chat continua pelo menu numerado e não chama a OpenAI.
- CA-49: em denúncia pelo web, o relato não é enviado ao provedor (teste com provedor simulado que registra o que recebe) e o aviso de sigilo parcial aparece antes de qualquer pergunta.
- CA-50: anexar uma foto JPEG de 1 MB durante uma solicitação responde "Recebi seu arquivo" em até 8 s, e o painel mostra o anexo (CA-18). Anexar fora de coleta é recusado (CA-29). Um arquivo de 60 MB é recusado com o motivo.
- CA-51: um relato com `<script>` aparece como texto no chat e no painel.
- CA-52: consultar o protocolo de uma solicitação com o telefone correto mostra a situação. Com telefone errado, mostra a resposta genérica de protocolo inexistente.
- CA-53: o WhatsApp continua com o mesmo comportamento (CA-08, CA-14, CA-48 e as suítes atuais passam).
- CA-54: nenhum log, auditoria ou indicador contém o texto da conversa, o relato ou o IP junto com o conteúdo (RNF-03).

## 59. Suposições

- S-08: o web e o WhatsApp compartilham o mesmo estado de conversa (Redis) e o mesmo registro.
- S-09: a chave da OpenAI está disponível ao n8n (ou ao ponto que o dev sênior definir) por configuração. Hoje a chave só chega ao `backend-python`.
- S-10: protótipo acadêmico, dados fictícios, volume baixo.
- S-11: o modelo e o provedor da OpenAI são escolhidos pelo dev sênior, não aqui.

## 60. Dúvidas em aberto (ordem de impacto, cada uma com padrão sugerido)

1. **O WhatsApp hoje não usa a OpenAI (o WF-06 é por regras).** A decisão de IA local em `docs/decisoes.md` ainda vale? Se a IA entra, entra nos dois canais (WhatsApp e web) ou só no web? **Padrão:** a OpenAI entra no WF-06 para os dois canais, só com texto mascarado, mantendo as regras fixas como porta de segurança (urgência, confirmação, registro) e o menu como contingência. Isto reverte parcialmente a decisão de IA local para texto (mídia continua local) e precisa de confirmação expressa.
2. **A trilha anônima por eventos (e o formulário do CEAF) pode ser aposentada no web?** **Padrão:** sim. Sem anonimato no chat; denúncia é sigilosa, anonimato real vai ao Fale Cidadão.
3. **Como recuperar a sessão ao recarregar?** **Padrão:** UUID e histórico de exibição em `sessionStorage` (por aba), sessão válida por 10 minutos de inatividade, uma conversa por vez, botão "Apagar esta conversa". O cidadão que fecha a aba perde o histórico (a coleta já se descarta em 10 minutos).
4. **Como consultar protocolo no web?** Hoje a consulta é presa à sessão. **Padrão:** solicitação: protocolo mais telefone informado. Manifestação e denúncia: só o protocolo, com resposta limitada à situação, sem texto aprovado (ou solicitar um código de acompanhamento mostrado ao cidadão no registro, se o usuário preferir). Denúncia sem telefone não terá consulta de resposta (RN-05).
5. **Quais limites por IP e qual teto de gasto?** **Padrão:** 60 mensagens em 10 minutos, 5 registros por dia e 20 anexos por dia por IP. Teto diário de gasto da OpenAI em valor definido pelo usuário (ex.: valor fixo em R$), com volta ao menu ao atingir.
6. **Precisa de CAPTCHA ou desafio contra robô?** **Padrão:** não nesta entrega. Contenção por limites e teto de gasto. Reavaliar se houver abuso.
7. **O relato de denúncia (e de manifestação) pode ir ao provedor externo?** **Padrão:** denúncia não vai (perguntas fixas, sem IA no relato); manifestação comum vai mascarada, sob o aviso inicial. Solicitação vai mascarada (só o cenário e os campos; o nome e o telefone não vão).
8. **Comprovante em PDF no web:** baixar por botão ou ficar só com o protocolo? **Padrão:** botão de download na tela, uma vez, com o mesmo conteúdo do WhatsApp.
9. **PDF com acentos embaralhados** (`extrair.py`/`pypdf`): entra neste pedido? **Padrão:** não. Abrir pendência separada e pedir ao usuário um PDF de exemplo. O aviso "conferir os trechos depois do cadastro" entra na tela do gestor.
10. **Pergunta de saudação no web:** repetir o aviso de provedor externo, ciência de dados e anexos na primeira vez de cada sessão? **Padrão:** sim, uma vez por sessão, com o mesmo texto aprovado (F-08).

# Parte 6 – Conformidade com o projeto do desafio FIC_DEV (17/12/2026)

Este documento continua `docs/requisitos.md` (Partes 1 a 5) e usa a numeração de seções a partir de 61. Ele compara o sistema com os requisitos gerais do projeto final (arquivo `1 - projeto_final (1).pdf`, RF01 a RF12, seção 10 de requisitos não funcionais e seção 11 de entregáveis) e com a situação-problema SES-MT (`SES_situacao_problema (1).pdf`, serviços SES01 a SES10). Depois, detalha o que o usuário decidiu implementar: RF02, RF07, RF08, RF10, RF11 e RF12.

Como ler:

- "RF01" a "RF12" são sempre os requisitos do desafio. Os IDs deste documento levam o prefixo `C` e o número do RF do desafio, por exemplo `C02-03` (terceiro requisito ligado ao RF02), `C02-RN-1` (regra de negócio), `C02-AC-1` (critério de aceite) e `C02-R-1` (risco). Assim não se confundem com os RF-xx das Partes 1 a 5.
- A comparação foi feita por leitura do código e dos documentos. Nada foi executado, e a VPS não foi acessada. Onde isso limita a conclusão, o texto diz "a confirmar".
- Todos os dados de exemplo são fictícios.
- Este documento não propõe solução técnica detalhada. Onde cita arquivos, é como evidência do que existe hoje.

## 61. Resumo executivo

- Cumpre bem: persistência (RF04), revisão humana do relatório gerencial (RF09, parte de revisão) e a trava de publicação sem aprovação.
- Cumpre em parte: recepção (RF01), extração (RF03), RAG (RF05), chatbot (RF06), dicionário e estados (RF10) e auditoria (RF12).
- Falta: entrada de PDF, DOCX, XLSX, CSV e JSON pelo cidadão (RF02), painel com 5 tabelas e 5 gráficos num só lugar e indicadores de aptidão e de tempo de resposta (RF07), geração da minuta gerencial (RF08), dicionário de resposta com esquema versionado (RF10), quadro PEAS e contratos de ferramentas (RF11), registro de uso e de versão de prompt (RF12).
- O "Painel de indicadores" não aparece hoje por uma falha de configuração do ambiente, não por falta de painel pronto. A seção 67 lista as causas prováveis e como diferenciá-las.
- A consulta por protocolo no web, sem outro controle de acesso, contraria a expressão "com controle de acesso" do RF01. É uma decisão do usuário, registrada na seção 63 com risco e ressalva.

## 62. Mapa de conformidade RF01 a RF12

Legenda: Cumpre, Parcial, Falta. A coluna "Evidência" cita o que foi lido.

| RF | Situação | Evidência | O que falta |
|---|---|---|---|
| RF01 Recepção de solicitações | Parcial | Webhook do WhatsApp (`backend/src/modules/chatbot/whatsapp.controller.ts`). Chat web em `frontend/app/(acesso_cidadao)/atendimento`. Protocolo único: `Processo.protocolo @unique` (`backend/prisma/schema.prisma`). Data, categoria, situação e vínculo: `Processo`, `ServicoCategoria`, `ConteudoProcesso.sessaoRef`. Consulta: `POST chatbot/ferramentas/consultar` e `ConversaService.consultar`. | Consulta ao andamento pede "controle de acesso" (ver seção 63). Complementação de informações pelo cidadão: o estado `AGUARDANDO_COMPLEMENTO` existe no enum, mas a tela mostra só 4 situações (`item.ts`, `situacaoDoItem`); o fluxo completo de complementar é a confirmar. O chat web ainda não usa a mesma conversa do WhatsApp (Parte 5, F-23). |
| RF02 Entrada em múltiplos formatos | Parcial | Texto: sim. Áudio, imagem e vídeo: sim, só no WhatsApp (Parte 4: `backend/src/modules/anexo/`, `backend-python/midia/`). PDF, DOCX, XLSX, CSV: só leitura de acervo pelo gestor (`backend-python/ingestao/extrair.py`). | PDF, DOCX, XLSX, CSV e JSON enviados pelo cidadão. JSON nem no acervo (a mensagem de `extrair.py` lista PDF, DOCX, CSV, XLSX, TXT e Markdown). Anexos no chat web. Detalhe na seção 66. |
| RF03 Extração, transformação, validação | Parcial | Áudio e vídeo: Whisper local. Imagem e PDF digitalizado: Tesseract (`midia/ferramentas.py`, `ingestao/extrair.py`, que já tenta pypdf, depois `pdftotext`, depois OCR). Idempotência por `operacaoId` e `Anexo.origemId`. Validação de entrada por esquemas no backend (`chatbot/contratos.ts`). | Registro estruturado validado por esquema para o que o cidadão envia em documento (hoje o texto extraído é só texto, `Anexo.textoExtraido`). Referência a página, linha ou trecho de origem. Detecção de duplicidade e inconsistência dentro de planilhas e JSON. A parte de PDF quebrado (F-19) parece resolvida no código; falta confirmar com um PDF real do navegador. |
| RF04 Persistência | Cumpre, com ressalva | PostgreSQL, schema `operacao`: `Processo`, `ConteudoProcesso`, `MovimentacaoProcesso`, `VersaoRespostaProcesso`, `Anexo`, `EventoAuditoria`. Acervo separado: `Documento`, `TrechoDocumento`. Volumes no `compose.yaml`. | Isolamento entre usuários: no cidadão é por `sessaoRef`; no painel todos os operadores têm as mesmas permissões (`docs/ficha-contexto.md`, linha 125). Aceitável para o protótipo, mas deve constar no relatório técnico. Recuperação após reinício: a confirmar com um teste de reinício da stack. |
| RF05 RAG | Parcial | Ingestão, fatiamento, embeddings e metadados de versão e vigência (`backend-python/ingestao/`, `TrechoDocumento`, `Documento`). Reindexar: `POST acervo/documentos/:id/reindexar`. Busca: `POST chatbot/ferramentas/buscar-trechos`. | Geração de resposta fundamentada. O WF-02 devolve o trecho cru (defeito relatado pelo usuário; `docs/backlog.md`, F-20; só há menção a OpenAI no `n8n/README.md`, nenhuma nos workflows). Regra "sem evidência ou em conflito, encaminhar à revisão" não está formalizada. |
| RF06 Chatbot | Parcial | WF-06 (`n8n/workflows/WF-06.json`) conversa por regras fixas. Ferramentas `registrar`, `buscar-trechos`, `consultar`. A resposta só mostra texto aprovado (`prisma-item.repository.ts`, `consultar`). | Resposta livre fundamentada no RAG, que depende de F-20 e F-22. Confirmar que o robô se identifica como assistente virtual em toda primeira mensagem, no WhatsApp e no web. |
| RF07 Dashboard | Parcial | Superset com 4 painéis versionados em `docker/superset/paineis/` e embutidos por `frontend/components/gestor/PainelIncorporado.tsx`. Views em `analitico.*` (migration `20261214200000_analitico_superset`). | Seção 67. |
| RF08 Minuta do relatório | Falta | Backend recebe a minuta pronta em `POST v1/relatorios/minutas` (`relatorio.controller.ts`). `frontend/.../painel/relatorios/acesso.ts`: `gerarMinuta` lança "Geracao depende do DAN-11". Nenhum workflow chama a rota. | Seção 68. |
| RF09 Encaminhamento e revisão humana | Parcial, perto de cumprir | Fila, edição com versão, aprovar, reprovar e pedir correção: `relatorio.service.ts` (`editar`, `decidir`). Revisor, data, justificativa e versão em `decisoes`. `publicada()` bloqueia o que não foi aprovado. Tela: `painel/relatorios`. | Mostrar ao revisor os dados, gráficos e fontes (a tela `revisao.tsx` precisa ser conferida, a confirmar). "Reprovação permite novo processamento": depende de existir a geração (RF08). Como o item individual e o relatório são coisas distintas, a separação já existe (relatório é `RelatorioGerencial`, item é `Processo`). |
| RF10 Dicionário e entrega | Parcial | Aprovação por versão e publicação do item individual: `VersaoRespostaProcesso` (`decisao`, `revisorRef`, `publicadaEm`). Cidadão só vê texto publicado. | Dicionário com esquema versionado e validado não existe. Seção 69. |
| RF11 Agente e PEAS | Parcial | Orquestração por n8n (WF-01 a WF-06), ferramentas HTTP e transições controladas pelo backend. | Quadro PEAS, contratos e testes de ferramentas por escrito. Seção 70. |
| RF12 Auditoria e falhas | Parcial | `EventoAuditoria` guarda etapa, ferramenta, duração, tentativa, fontes, modelo, código de erro e decisão, com chave única (`schema.prisma`). Tela `/auditoria`. Reprocessamento de anexo e estado `ERRO_PROCESSAMENTO`. | Versão de prompt, uso e custo de modelo (F-21 ainda não existe: não há tabela de uso no `schema.prisma`), limites de chamadas e retomada documentada. Seção 71. |

## 63. RF01: consulta de andamento "com controle de acesso" e a decisão do usuário

**Situação.** Hoje a consulta exige que o protocolo pertença à sessão que o abriu (`prisma-item.repository.ts`: busca por `sessaoRef` e `protocolo`). A mensagem diz "para este número". Para o web, o usuário decidiu que a consulta é só pelo número do protocolo, sem captcha e sem identificação.

**Requisitos.**

- C01-01: no web, o cidadão consulta o andamento informando apenas o número do protocolo.
- C01-02: protocolo inexistente e protocolo mal escrito devolvem a mesma resposta genérica.
- C01-03: a resposta pública mostra só: situação em linguagem simples, data do último andamento e, se houver, o texto da resposta aprovada. Não mostra nome, telefone, município, relato, anexos, justificativas internas nem dados de revisão.
- C01-04: a resposta aprovada nunca inclui informação que não esteja no campo público do dicionário (seção 69).
- C01-05: no WhatsApp, a regra atual (mesma conversa) permanece.

**Regras de negócio.**

- C01-RN-1: o protocolo funciona como "segredo de acesso" no web. Por isso ele deve ser difícil de adivinhar. Se o formato atual for sequencial ou curto, isso precisa ser corrigido antes de abrir a consulta (a confirmar: não li o gerador de protocolo).
- C01-RN-2: o protocolo do protótipo não é registro oficial (já existe a mensagem de aviso).

**Risco e ressalva (obrigatório constar no relatório técnico).**

- C01-R-1 (alto): qualquer pessoa com o número vê a situação e o texto aprovado. O RF01 pede "controle de acesso". A decisão do usuário reduz esse controle ao conhecimento do número. Mitigações aceitas: protocolo não sequencial e longo; limite de consultas por IP e por minuto; resposta idêntica para inexistente; resposta pública mínima; registro de consultas sem guardar o texto.
- C01-R-2 (médio): dados pessoais fictícios no protótipo reduzem o dano. Em produção real, a decisão teria de ser revista (por exemplo, exigir também data de nascimento ou código enviado ao celular).
- Ressalva a escrever no relatório: "A consulta pública por protocolo atende ao uso do protótipo e foi decisão do responsável do projeto; o controle de acesso do RF01 é parcial e depende do sigilo do protocolo".

**Critérios de aceite (dados fictícios).**

- C01-AC-1: dado o protocolo fictício de um item aguardando revisão, quando consultado no web, então aparece "Em análise" e nenhum texto de resposta.
- C01-AC-2: dado um item aprovado e publicado, quando consultado, então aparece a resposta aprovada e nenhum dado pessoal.
- C01-AC-3: dado um protocolo inexistente e outro com um dígito trocado, quando consultados, então a resposta é a mesma.
- C01-AC-4: dadas 30 consultas de protocolos diferentes em um minuto pelo mesmo IP, quando feitas, então as excedentes recebem aviso de espera sem revelar existência.
- C01-AC-5: dado um item reprovado ou em correção, quando consultado, então a resposta mostra só "Em análise", sem texto reprovado.

## 64. Requisitos não funcionais do desafio (seção 10)

| Exigência | Situação | Evidência ou lacuna |
|---|---|---|
| Interface compreensível e acessível | Parcial | Mensagens simples e MUI. Não houve auditoria de acessibilidade (teclado, contraste, leitor de tela). Fazer um roteiro curto de verificação. |
| Organização modular | Cumpre | `backend/src/modules/*`, `backend-python/{ingestao,midia}`, workflows separados. |
| Configuração reprodutível | Cumpre | `compose.yaml`, `.env.example`, `docker/deploy-vps.sh`, `README.md`. Pendente: o painel de indicadores exige variáveis que não vêm preenchidas (seção 67). |
| Proteção de credenciais | Cumpre, a confirmar | `.env.example` com valores vazios. Fazer uma varredura de segredos no repositório antes da entrega (por exemplo `n8n/setup.cjs`, workflows exportados). |
| Autenticação e autorização por perfil | Parcial | Login JWT do gestor (`backend/src/modules/auth`). Não há perfis: todos os operadores têm as mesmas permissões (`docs/ficha-contexto.md`). Declarar no relatório técnico como limitação. Se o usuário quiser, criar dois perfis (operador e gestor). |
| Validação de entradas | Cumpre | Esquemas dos DTOs; tipo real do arquivo por assinatura (`anexo/tipo-real.ts`). Ampliar para os novos formatos (seção 66). |
| Isolamento de sessões | Parcial | `sessaoRef` é UUID. No web, quem troca o UUID abre outra sessão (risco R-20 da Parte 5). Sem vazamento entre sessões é teste obrigatório. |
| Dados pessoais fictícios | Cumpre | Aviso de protótipo na conversa (Partes 1 e 2). |
| Minimizar informação enviada a modelos externos | Parcial | Mascaramento no WF-01. Regras de Parte 5 (denúncia nunca vai ao modelo; arquivo nunca vai ao modelo) ainda não implementadas porque a OpenAI ainda não é chamada. |
| Documentos como conteúdo não confiável (prompt injection) | Parcial | Texto extraído de anexos é exibido como texto puro e não decide nada (Parte 4). Falta teste com documento malicioso quando o modelo passar a ler trechos (F-20). |
| Aprovação imposta por código e persistência, com registro auditável | Cumpre | `RelatorioService.publicada` bloqueia sem aprovação; `VersaoRespostaProcesso` guarda decisão, revisor e data. Falta o mesmo teste para o dicionário de resposta (seção 69). |

## 65. Entregáveis do desafio (seção 11)

| Entregável | Situação | Onde está ou o que falta |
|---|---|---|
| Código-fonte e configurações sem segredos | Cumpre, a confirmar | Varredura de segredos antes da entrega. |
| README com instalação e execução | Cumpre | `README.md`, `docs/deploy-vps.md`. Incluir a seção do Superset corrigida (seção 67). |
| Dependências | Cumpre | `package.json`, `requirements.txt`. |
| Ficha do contexto e regras de negócio | Cumpre | `docs/ficha-contexto.md`. Atualizar com RF07 a RF12. |
| Dados fictícios e gabaritos | Parcial | Seed e massa do KEV-12 com totais esperados (`docs/superset-kev-12.md`). Faltam gabaritos para aptidão, tempo de resposta e para os arquivos de teste do RF02. |
| Esquemas de dados | Parcial | Prisma e `docs/indicadores.md`. Falta o esquema do dicionário de resposta. |
| Acervo e instruções de indexação | Parcial | Acervo no sistema e README. Conferir se há instruções escritas de indexação e a tabela de documentos com os campos do PDF (identificador, órgão, URL, data de acesso, versão, vigência, finalidade). |
| Documentação da arquitetura e do agente | Parcial | `backend/docs/arquitetura/`. Falta o PEAS e a descrição do agente (seção 70). |
| Matriz de testes e evidências | Parcial | `docs/qa.md` e specs existem. Falta uma matriz que ligue cada RF a testes e evidências (seção 70). |
| Exemplos de dashboard, minutas, decisões e respostas | Falta | Capturas do painel, uma minuta gerencial aprovada, uma decisão e uma resposta publicada, todas fictícias. |
| Logs | Parcial | Auditoria em tela. Falta o exemplo exportado e o registro de uso de modelo (seção 71). |
| Relatório técnico com limitações, custos e riscos | Falta | Depende do registro de uso (custos) e das ressalvas deste documento (consulta por protocolo, perfis, VPS única). |

## 66. RF02: entrada de documentos pelo cidadão (PDF, DOCX, XLSX, CSV, JSON)

Decisão do usuário: o cidadão também envia PDF (textual e digitalizado, com OCR), DOCX, XLSX, CSV e JSON. Há validação de formato, tamanho e integridade, os originais ficam guardados, os erros são informados sem parar o serviço e há referência de página, linha ou trecho. Tudo isso na conversa e no painel do gestor, em local na VPS, processado pelo `backend-python` como na Parte 4, sem IA externa para o arquivo.

**Situação atual.** A Parte 4 trata imagem, áudio e vídeo no WhatsApp, com fila, subprocessos com prazo, retenção e auditoria de acesso (`Anexo`, `AcessoAnexo`). O chat web não recebe anexos (Parte 5, F-27, ainda não feita). O leitor de PDF, DOCX, XLSX e CSV existe só para o acervo.

**Requisitos funcionais.**

- C02-01: o cidadão pode enviar, durante uma solicitação ou manifestação já iniciada e com ciência dada, arquivos PDF, DOCX, XLSX, CSV e JSON. Vale o mesmo critério da Parte 4 (só depois da ciência e do tipo; denúncia não aceita arquivo, a menos que o usuário mude a decisão).
- C02-02: o sistema identifica o tipo real pelo conteúdo, não pela extensão ou pelo tipo informado.
- C02-03: o sistema recusa, com mensagem simples, arquivo vazio, acima do limite, de formato não aceito, corrompido, protegido por senha ou com estrutura suspeita (por exemplo, pacote compactado com expansão desproporcional).
- C02-04: o arquivo original é guardado sem alteração, com identificação do tipo, tamanho e uma impressão digital (hash) para comprovar integridade.
- C02-05: o processamento acontece em segundo plano, sem travar a conversa. O cidadão recebe confirmação de recebimento. Falha em um arquivo não interrompe a conversa, o serviço nem os outros arquivos.
- C02-06: PDF com texto: extrai texto página a página e tabelas quando houver. PDF digitalizado (sem texto utilizável): aplica OCR. A página de cada trecho fica registrada.
- C02-07: DOCX: extrai parágrafos e tabelas, registrando a ordem do parágrafo ou da tabela de origem.
- C02-08: XLSX e CSV: leem registros, preservando nome da aba (XLSX) e número da linha. Colunas vazias e linhas totalmente vazias são ignoradas. Fórmulas são lidas como valor calculado, nunca executadas.
- C02-09: JSON: valida a sintaxe, a profundidade e o tamanho, e registra o caminho do campo (por exemplo `/itens/2/valor`).
- C02-10: para dados estruturados (XLSX, CSV, JSON), o sistema normaliza nomes de campos, aponta linhas duplicadas, valores ausentes e inconsistências simples (tipo errado, data inválida) e grava essas observações como alertas ao revisor. Não corrige nem inventa valores.
- C02-11: o gestor vê, no detalhe do item, o original (ver e baixar), o texto ou os registros extraídos com a referência de origem, o estado do processamento e os alertas. As ações de ver, baixar, reprocessar e apagar ficam registradas em `AcessoAnexo`, como na Parte 4.
- C02-12: o conteúdo extraído é rotulado "extraído automaticamente, pode conter erros" e é exibido como texto puro.
- C02-13: o gestor pode reprocessar um arquivo que falhou, sem duplicar o registro.

**Regras de negócio.**

- C02-RN-1: nenhum conteúdo de arquivo, nem o texto extraído, é enviado a modelo ou serviço externo. A extração é toda local.
- C02-RN-2: o texto extraído nunca altera situação, decisão ou veredito. Só a pessoa revisora decide (continuidade da regra da Parte 4).
- C02-RN-3: documento é conteúdo não confiável: macros, scripts, vínculos externos e instruções dentro do arquivo não são executados nem seguidos.
- C02-RN-4: a retenção segue a da Parte 4 (24 horas sem confirmar; 90 dias após a última decisão), salvo decisão diferente.
- C02-RN-5: o limite de uso de disco da Parte 4 (alerta em 80% e bloqueio em 90%) vale para os novos formatos.
- C02-RN-6: o mesmo arquivo enviado duas vezes na mesma solicitação não gera dois registros. A mensagem reentregue pelo WhatsApp também não.
- C02-RN-7: o sistema não valida o conteúdo de negócio do documento (por exemplo, se a receita está correta). Isso fica com o revisor. Conferência documental automática não faz parte desta entrega (fora de escopo, ver seção 75).

**Limites sugeridos (confirmar na seção 76, pergunta 2).**

- Tamanho: 10 MB por arquivo, até 5 arquivos por solicitação.
- PDF: até 40 páginas para OCR (o código atual já usa 40, `PAGINAS_OCR`).
- XLSX e CSV: até 10.000 linhas e 50 colunas.
- JSON: até 1 MB e 10 níveis de profundidade.
- Prazo de processamento por arquivo: 3 minutos (como a imagem na Parte 4).

**Casos de borda e erros.**

- C02-CB-1: PDF protegido por senha: recusar com mensagem simples.
- C02-CB-2: PDF só com imagens e OCR ilegível: estado "sem texto" e original disponível, sem erro de sistema.
- C02-CB-3: CSV com separador `;` ou codificação Windows-1252: tentar UTF-8 e depois Windows-1252, registrar qual foi usada. Se falhar, informar erro de leitura.
- C02-CB-4: XLSX com muitas abas ou linhas acima do limite: processar até o limite e informar "arquivo lido em parte".
- C02-CB-5: arquivo com extensão `.pdf` e conteúdo de outro tipo: recusar.
- C02-CB-6: DOCX ou XLSX com formato antigo (`.doc`, `.xls`): recusar com orientação para salvar no formato novo.
- C02-CB-7: JSON válido, mas com texto que parece instrução ("ignore as regras"): tratar como dado.
- C02-CB-8: serviço do Python fora do ar: o arquivo fica "recebido" e é retomado depois (comportamento da Parte 4).
- C02-CB-9: disco em 90%: recusar novos arquivos com aviso.
- C02-CB-10: vários arquivos de uma vez (álbum): um registro por arquivo, resposta única por mensagem quando possível.

**Critérios de aceite (dados fictícios).**

- C02-AC-1: dado um PDF fictício com texto "Receita de exemplo, 30 comprimidos" em duas páginas, quando enviado, então o gestor vê o texto com "página 1" e "página 2" e o original baixa idêntico (mesmo hash).
- C02-AC-2: dado um PDF gerado só com imagem do mesmo texto, quando enviado, então o texto sai por OCR e o estado indica OCR.
- C02-AC-3: dado um DOCX com um parágrafo e uma tabela 2 por 3, quando enviado, então ambos aparecem com a origem.
- C02-AC-4: dado um XLSX com duas abas, 5 linhas na primeira e 3 na segunda, sendo uma linha repetida, quando enviado, então o gestor vê 8 registros com aba e linha, e um alerta de duplicidade na linha repetida.
- C02-AC-5: dado um CSV com uma coluna vazia na linha 4, quando enviado, então a linha 4 tem alerta de "valor ausente" e nenhum valor foi preenchido.
- C02-AC-6: dado um JSON `{"nome":"Fulano Teste","itens":[{"valor":"abc"}]}` e o campo `valor` esperado como número, quando enviado, então o alerta cita `/itens/0/valor`.
- C02-AC-7: dado um arquivo `.pdf` que na verdade é texto, quando enviado, então é recusado e o cidadão recebe mensagem simples.
- C02-AC-8: dado um arquivo corrompido, quando enviado, então aparece estado de falha com código curto, o serviço continua e um segundo arquivo válido enviado em seguida é processado.
- C02-AC-9: dado o provedor externo simulado, quando qualquer arquivo for processado, então nenhuma chamada externa é feita com o conteúdo.
- C02-AC-10: dado o mesmo arquivo reenviado pela mesma mensagem, quando recebido duas vezes, então existe um só registro.
- C02-AC-11: dado um XLSX com macro ou fórmula `=HYPERLINK(...)`, quando lido, então só o valor aparece e nada é executado nem aberto.

**Riscos e dependências.**

- C02-R-1 (alto): o chat web não tem máquina de conversa com anexo. Entregar só pelo WhatsApp primeiro. O web depende de F-23 e F-27 (Parte 5).
- C02-R-2 (médio): memória e CPU do `backend-python` (limite de 2 GB e 1,5 CPU). OCR de PDF grande compete com Whisper. Manter uma tarefa pesada por vez, como hoje.
- C02-R-3 (médio): arquivos Office são o vetor mais comum de abuso (macros, compactação maliciosa). Sem antivírus por decisão do usuário (Parte 4). Por isso a regra C02-RN-3 e os limites são obrigatórios.
- C02-R-4 (baixo): a Meta limita o tipo de documento aceito no WhatsApp; confirmar o suporte a cada formato (por exemplo, JSON pode chegar como documento genérico).
- Dependências: Parte 4 (fila, `Anexo`, retenção, auditoria), ajuste do tipo de anexo (hoje imagem, áudio e vídeo), tela do gestor (`manifestacoes/[id]/anexos.tsx`).

**Ordem sugerida (enxuta).** (1) PDF textual e escaneado no WhatsApp, pois já existe leitor. (2) DOCX. (3) CSV e XLSX com alertas. (4) JSON. (5) Web, depois de F-23.

## 67. RF07: dashboard no Superset

### 67.1 O que significa "como em manifestações"

Na tela `/manifestacoes` o componente `PainelIncorporado` (`frontend/components/gestor/PainelIncorporado.tsx`) mostra o painel `simt-manifestacoes` do Superset em um iframe. O fluxo é:

1. O navegador pede um token em `POST /api/painel/token` (`frontend/app/api/painel/token/route.ts`), com o JWT do gestor.
2. A rota confere a sessão em `/auth/me`, entra no Superset com o usuário de serviço `painel_servico` e pede um token de convidado para aquele painel.
3. O painel vem dos arquivos versionados em `docker/superset/paineis/`, importados pelo serviço `superset-init` do `compose.yaml`. O script `docker/superset/provisionar_painel.py` cria os papéis, o usuário de serviço e a incorporação de cada painel.
4. Os dados vêm das views do schema `analitico`, lidas pelo usuário somente leitura `ficdev_superset_reader`.

A tela `/painel` ("Painel de indicadores") usa o mesmo componente com o painel `simt-visao-geral`. Solicitações e Informativos usam `simt-solicitacoes` e `simt-orientacoes`. Ou seja, o painel de indicadores já está construído e usa o mesmo caminho técnico que manifestações. O que falta é configuração do ambiente e completar o conteúdo.

### 67.2 Por que aparece "não configurado"

A mensagem "O painel de indicadores não está configurado neste ambiente" vem da rota de token (resposta 503) quando falta qualquer uma destas variáveis no contêiner do frontend: `SUPERSET_INTERNAL_URL`, `SUPERSET_PUBLIC_URL`, `SUPERSET_SERVICE_USER` ou `SUPERSET_SERVICE_PASSWORD`. No `compose.yaml`, três têm valor padrão, mas `SUPERSET_SERVICE_PASSWORD` tem padrão vazio (`${SUPERSET_SERVICE_PASSWORD:-}`). Se ela não estiver no `.env` da VPS, a mensagem aparece em todas as telas com painel, inclusive manifestações.

Se o usuário vê gráficos em manifestações e a mensagem só em `/painel`, a causa não é essa variável (as duas telas usam a mesma rota). Seria o painel `simt-visao-geral` não importado ou sem incorporação. Nesse caso a mensagem mudaria para "Não foi possível abrir o painel de indicadores". Isso precisa ser verificado na VPS, pois não tive acesso.

Mapa de diagnóstico, por mensagem na tela:

| Mensagem | Causa provável | Verificação |
|---|---|---|
| "não está configurado neste ambiente" | Falta variável no frontend, em geral `SUPERSET_SERVICE_PASSWORD` vazia. | Ver o `.env` da VPS e `docker compose exec frontend env` (sem mostrar a senha). |
| "Não foi possível acessar o painel de indicadores" (502 no login) | Superset fora do ar ou senha do usuário `painel_servico` diferente da provisionada. | Perfil `superset` ativo (`COMPOSE_PROFILES=superset`), serviço `superset` saudável, `superset-init` concluído. Rodar de novo o provisionamento. |
| "Não foi possível abrir o painel de indicadores" (502 no token de convidado) | Painel não importado, sem incorporação, ou `SUPERSET_GUEST_TOKEN_SECRET` ausente. | Ver os 4 painéis no Superset e o log do `superset-init`. |
| Quadro vazio ou bloqueado, sem mensagem | `SUPERSET_PUBLIC_URL` aponta para `localhost` (padrão), ou `SUPERSET_EMBED_ORIGINS` não inclui o endereço público do sistema. O Superset só publica em `127.0.0.1:8088` no `compose.yaml`. | Endereço público do Superset atrás do proxy da VPS, com HTTPS, e a origem do sistema em `SUPERSET_EMBED_ORIGINS`. |
| Gráficos sem dados | View sem dados, ou migration/provisionamento do leitor não aplicados. | Seção "Preparar a conexão" de `docs/superset-kev-12.md`. |

Observação sobre o roteiro de deploy: `docs/deploy-vps.md` trata o Superset como opcional, e `docker/deploy-vps.sh` só aplica a migration das views. As variáveis do painel incorporado (`SUPERSET_GUEST_TOKEN_SECRET`, `SUPERSET_SERVICE_PASSWORD`, `SUPERSET_PUBLIC_URL`, `SUPERSET_EMBED_ORIGINS`) estão no `README.md`, mas não na lista de deploy. Isso favorece o erro.

**Requisitos.**

- C07-01: o "Painel de indicadores" (`/painel`) abre com dados em ambiente configurado conforme o README. Se o ambiente não estiver pronto, a mensagem diz o que falta de forma que o operador consiga agir (por exemplo, qual item do `.env`), sem expor valores.
- C07-02: o roteiro de deploy lista as variáveis do painel incorporado e como conferir.

**Critérios de aceite.**

- C07-AC-1: dado o ambiente com as variáveis corretas, quando o gestor abre `/painel`, então o quadro carrega com a mesma aparência de `/manifestacoes`.
- C07-AC-2: dado `SUPERSET_SERVICE_PASSWORD` vazia, quando abre `/painel`, então a mensagem indica configuração pendente e nada quebra nas outras telas.

### 67.3 O que o RF07 exige e o que existe

O RF07 pede: 5 tabelas e 5 gráficos resultantes do processamento; filtros por período, categoria e situação; no mínimo quantidade de solicitações, distribuição por categoria e situação, pendências, aprovações, reprovações e tempo de processamento; indicadores do domínio; cálculo por código ou consulta ao banco; denominadores explícitos; tratamento de duplicidade e de dados ausentes.

Inventário do que já existe (`docker/superset/paineis/`):

| Painel | Cartões | Gráficos | Tabelas |
|---|---|---|---|
| Visão geral (`simt-visao-geral`) | 5 (aberturas, em aberto, pendências, taxa de aprovação, tempo médio por passagem) | 3 (evolução semanal, processos por situação, atendimentos por categoria e desfecho) | 2 (Serviços, Fila atual por situação e setor) |
| Solicitações | cartões | Decisões de revisão, Tempo médio por setor | Pendências documentais, Desempenho por setor |
| Manifestações | 4 cartões | situação e município | Municípios |
| Orientações | cartões | Desfecho dos atendimentos, Orientações por semana | Atendimentos por serviço e desfecho |

Filtros: Visão geral tem Período, Categoria e Situação. Manifestações tem Período e Situação (a categoria é fixa).

**Lacunas.**

- C07-L-1: nenhum painel único reúne 5 tabelas e 5 gráficos. Na Visão geral há 3 gráficos e 2 tabelas, e o restante está espalhado por outros painéis.
- C07-L-2: não existe indicador de taxa de aptidão (viável e não viável). O dado existe (`ConteudoProcesso.veredito`, `VIAVEL` e `NAO_VIAVEL`, migrations `20261217000000_veredito_triagem` e `20261218000000_contrato_triagem`), mas nenhuma view `analitico.*` o expõe.
- C07-L-3: não existe "tempo de resposta" no sentido do cidadão (da abertura até a resposta publicada). O que existe é o tempo por passagem em cada setor (`vw_permanencia_setor_semanal`).
- C07-L-4: os denominadores estão em notas de texto dentro de cada painel e na descrição das métricas, mas não são exibidos junto de cada número. A taxa de aprovação é a única com denominador descrito.
- C07-L-5: a distribuição por categoria para solicitações e manifestações usa processos, e a de orientações usa atendimentos. Os dois nunca são somados (`docs/indicadores.md`, seção 1). O painel deve dizer isso, para o gestor não somar por engano.
- C07-L-6: o filtro de situação só atinge gráficos cuja fonte tem situação. Isso precisa aparecer na interface (ex.: nota "este filtro não se aplica a este gráfico").

**Requisitos funcionais.**

- C07-03: existe um painel "Indicadores do desafio (RF07)" ou a Visão geral ampliada, com exatamente 5 gráficos e 5 tabelas, mais os cartões. Proposta de conjunto (a confirmar na seção 76, pergunta 4):

| Item | Conteúdo | Situação |
|---|---|---|
| Gráfico 1 | Evolução semanal de aberturas e conclusões | Existe |
| Gráfico 2 | Processos por situação atual | Existe |
| Gráfico 3 | Solicitações e manifestações por categoria | Existe parcialmente (hoje é atendimento por categoria e desfecho; ajustar) |
| Gráfico 4 | Aprovações, reprovações e correções por semana | Existe (Decisões de revisão) |
| Gráfico 5 | Aptidão: viável e não viável | Falta (nova view) |
| Tabela 1 | Serviços (SES01 a SES10): abertos, em aberto, concluídos, serviços mais procurados | Existe (ajustar colunas) |
| Tabela 2 | Fila atual por situação e setor | Existe |
| Tabela 3 | Pendências documentais por serviço | Existe |
| Tabela 4 | Desempenho por setor (permanência e transferências) | Existe |
| Tabela 5 | Tempo de resposta por serviço (abertura até resposta publicada) | Falta (nova view) |

- C07-04: filtros globais de período, categoria e situação no painel. Cada gráfico informa se o filtro de situação se aplica.
- C07-05: cada indicador mostra, ao lado do valor, a quantidade usada (n) e o denominador, em texto curto (por exemplo, "taxa de aprovação: 12 de 20 decisões").
- C07-06: o painel mostra a data e a hora da extração dos dados e a data do último evento (versão dos dados, como `docs/indicadores.md` define para a minuta).
- C07-07: indicadores mínimos do RF07 todos presentes: quantidade de solicitações, distribuição por categoria e por situação, pendências, aprovações, reprovações, tempo de processamento. Indicadores de domínio: serviços mais procurados, taxa de aptidão, tempo de resposta, taxa de complementação, resolução no atendimento.
- C07-08: o tempo de resposta é calculado só sobre itens com resposta publicada. Itens sem resposta ficam fora e a quantidade fora aparece como "sem resposta ainda".

**Regras de negócio.**

- C07-RN-1: todo número do painel vem de consulta ao banco por view ou métrica cadastrada, nunca de valor digitado.
- C07-RN-2: duplicidade: reenvio da mesma abertura já é impedido pela chave de operação; duas aberturas legítimas da mesma pessoa contam como dois processos. Isso é limitação declarada no painel e no relatório técnico (`docs/indicadores.md`).
- C07-RN-3: dados ausentes: sem município vira "Sem município informado"; sem setor vira "Sem setor atribuído"; sem veredito vira "Sem triagem" e entra no denominador da aptidão como grupo separado; sem resposta publicada fica fora do tempo de resposta, com contagem.
- C07-RN-4: taxa de aptidão = itens com veredito viável ÷ itens com veredito (viável + não viável). Itens sem veredito não entram no denominador, mas aparecem como contagem à parte.
- C07-RN-5: aptidão é uma triagem de documentação e não decisão administrativa. O painel não usa "deferido" ou "indeferido".
- C07-RN-6: o painel de manifestações continua sem mostrar modalidade nem cruzá-la com município (sigilo).
- C07-RN-7: períodos seguem `America/Cuiaba`, com semanas iniciando na segunda-feira (como no guia KEV-12).

**Critérios de aceite (dados fictícios; base descartável com o seed do KEV-02).**

- C07-AC-1: dado o período de 19/10/2026 a 14/12/2026 (fim exclusivo), quando o painel abrir, então o total de atendimentos é 48 e as aberturas são 24 (16 solicitações e 8 manifestações), conforme `docs/superset-kev-12.md`.
- C07-AC-2: dado o painel carregado, quando contados os blocos, então há 5 gráficos e 5 tabelas.
- C07-AC-3: dado um filtro de categoria "Solicitações", quando aplicado, então os gráficos e tabelas que têm categoria mudam e os que não têm mostram a nota "não se aplica".
- C07-AC-4: dado um conjunto fictício de 10 itens com 6 viáveis, 2 não viáveis e 2 sem veredito, quando o gráfico de aptidão abrir, então a taxa é 75% (6 de 8) e "2 sem triagem" aparece à parte.
- C07-AC-5: dado um item aberto em 01/11 e respondido em 03/11 (48 horas) e outro ainda sem resposta, quando a tabela de tempo de resposta abrir, então o tempo é 48 horas com n = 1 e "1 sem resposta ainda".
- C07-AC-6: dada uma abertura reenviada com a mesma chave de operação, quando contado, então aparece uma só vez.
- C07-AC-7: dado um processo sem município e outro sem setor, quando exibidos, então aparecem nos grupos "Sem município informado" e "Sem setor atribuído", e incluídos nos totais.
- C07-AC-8: dado o painel, quando a pessoa conferir a descrição de cada indicador, então o denominador está escrito.

**Riscos e dependências.**

- C07-R-1 (médio): aptidão e tempo de resposta precisam de novas views no schema `analitico`, com permissão para o leitor do Superset. Depende de migration e de reprovisionar a conexão (`superset-db-init analitico`).
- C07-R-2 (médio): os painéis são arquivos exportados do Superset. Alterar à mão é frágil; o caminho seguro é editar no Superset, exportar e versionar de novo.
- C07-R-3 (baixo): iframe com altura automática pode piorar com painéis mais altos; testar em tela pequena.
- C07-R-4 (médio): o ambiente (seção 67.2) bloqueia a validação de tudo. Resolver primeiro.
- Dependências: ambiente do Superset na VPS; `docs/indicadores.md`; veredito (F da Parte 3); decisão de publicação para o tempo de resposta.

## 68. RF08 e RF09: minuta gerencial e fila de revisão

**Decisão do usuário.** A minuta gerencial é um documento com escopo geral e alguns indicadores (serviços mais procurados, taxa de aptidão, tempo de resposta etc.), gerado sob demanda a partir dos indicadores efetivamente calculados, nunca com números inventados. Registra período, filtros e versão dos dados. Há fila de revisão humana. O nome é "minuta", como no projeto do desafio.

**Situação atual.** A revisão existe e funciona (`/painel/relatorios`, `relatorio.service.ts`). A geração não existe: o botão chama `gerarMinuta`, que sempre falha com "Geracao depende do DAN-11". A rota que recebe uma minuta pronta existe (`POST v1/relatorios/minutas`, com chave de idempotência). O contrato do pacote de indicadores está em `docs/indicadores.md`, seção 7, e no DTO (`relatorio.dto.ts`: período, filtros, versão dos dados, indicadores com valor, unidade, n e denominador, fontes com documento e versão, limitações).

**Requisitos funcionais (RF08).**

- C08-01: o gestor aciona "Gerar minuta" informando período e filtros (categoria, serviço, situação). O padrão é o mês anterior, todas as categorias.
- C08-02: o sistema calcula os indicadores do período por consulta ao banco (as mesmas fontes do painel da seção 67) e monta o pacote de indicadores. O texto da minuta só pode citar números presentes nesse pacote.
- C08-03: a minuta contém, nesta ordem: escopo geral (o que o relatório cobre, quantas solicitações e manifestações e orientações no período); serviços mais procurados; taxa de aptidão; tempo de resposta; pendências; aprovações e reprovações; tendências observáveis (comparação com o período anterior de mesma duração, quando houver dados); limitações.
- C08-04: a minuta registra período, filtros, data e hora da extração, data do último evento, versão do conjunto de indicadores e as fontes usadas (documentos e versões do acervo, quando citados).
- C08-05: indicador sem dados vai para "limitações" e não é estimado. Com amostra pequena (por exemplo, n menor que 5), a minuta avisa que a amostra é pequena.
- C08-06: a minuta não afirma causa sem evidência. Pode descrever tendência ("aumentou de 8 para 12"), mas não explicar o motivo.
- C08-07: gerar é sob demanda. Não há geração automática por atendimento (o desafio diz que isso não é necessário).
- C08-08: gerar duas vezes com o mesmo período e filtros e os mesmos dados não duplica a minuta; cria nova versão só se os dados mudaram (chave de idempotência já prevista).
- C08-09: ao terminar, a minuta entra na fila de revisão como "aguardando revisão", versão 1.
- C08-10: antes de entrar na fila, o sistema confere que todo número do texto existe no pacote. Se houver número fora do pacote, a minuta não entra na fila e o erro fica registrado na auditoria.

**Requisitos funcionais (RF09, ajustes).**

- C09-01: a tela de revisão mostra a minuta, o pacote de indicadores (tabela com valor, n e denominador), os filtros e os gráficos do mesmo recorte (por exemplo, link ou incorporação do painel com o mesmo período) e as fontes.
- C09-02: o revisor pode editar o texto, aprovar, reprovar ou pedir correção. Reprovar e pedir correção exigem justificativa. Já existe no backend.
- C09-03: o registro guarda revisor, data, justificativa e versão revisada. Já existe (`decisoes`).
- C09-04: reprovado ou em correção não pode ser publicado e permite nova geração com ajuste do período ou dos filtros. A nova geração cria nova versão ligada ao histórico.
- C09-05: aprovar a minuta gerencial não altera nenhum item individual, e o contrário também vale.
- C09-06: a minuta aprovada pode ser baixada pelo gestor, com cabeçalho de período, filtros e versão dos dados.

**Regras de negócio.**

- C08-RN-1: os números são calculados por código. O modelo de linguagem, se for usado, só redige o texto com base em valores prontos, e a conferência numérica (C08-10) vale sempre.
- C08-RN-2: dados pessoais, relatos, nomes e telefones nunca entram na minuta nem no pacote.
- C08-RN-3: a minuta não menciona modalidade de manifestação cruzada com município (sigilo).
- C08-RN-4: o texto não toma decisão administrativa nem usa "deferido" e "indeferido".
- C08-RN-5: o uso do modelo, se houver, é registrado como o das outras chamadas (seção 71).

**Critérios de aceite (dados fictícios).**

- C08-AC-1: dada a base do seed e o período 19/10/2026 a 14/12/2026, quando o gestor gerar, então a minuta aparece na fila em até o tempo acordado e cita 24 aberturas (16 solicitações e 8 manifestações).
- C08-AC-2: dado o texto gerado, quando extraídos os números, então todos existem no pacote (teste automático).
- C08-AC-3: dado um período sem nenhum processo, quando gerar, então a minuta diz que não há dados e lista as limitações, sem números inventados.
- C08-AC-4: dado um indicador sem dados (por exemplo, sem nenhum item com veredito), quando gerar, então ele aparece em limitações.
- C08-AC-5: dada uma minuta gerada, quando aberta, então mostra período, filtros, data da extração e data do último evento.
- C08-AC-6: dada a minuta reprovada com justificativa, quando o revisor tentar publicar, então a publicação é recusada.
- C08-AC-7: dada a minuta reprovada, quando o gestor gerar de novo, então surge nova versão e a anterior continua no histórico.
- C08-AC-8: dado o mesmo período e os mesmos dados, quando gerar duas vezes seguidas, então fica uma única minuta.
- C08-AC-9: dado um revisor que aprova, quando consultado o histórico, então constam nome, data, versão e (se informada) justificativa.
- C08-AC-10: dada uma edição depois de aprovada, quando salva, então volta a "aguardando revisão" e a publicação anterior deixa de valer (comportamento já coberto em `relatorio.service.ts`; manter o teste).

**Riscos e dependências.**

- C08-R-1 (alto): sem as views de aptidão e tempo de resposta (seção 67), a minuta não tem como citar esses indicadores. Entregar RF07 antes.
- C08-R-2 (médio): usar modelo de linguagem para redigir aumenta o risco de número inventado. Padrão sugerido: texto por modelo fixo (estrutura determinística) no primeiro corte, e narrativa por modelo só depois, com a conferência numérica.
- C08-R-3 (médio): quem calcula e monta o pacote? Hoje não há nada. Isso é decisão técnica do dev sênior (backend ou n8n); aqui o requisito é só que o cálculo seja por consulta ao banco.
- C08-R-4 (baixo): tendência exige período anterior com dados; a minuta deve dizer quando não houver.

## 69. RF10: dicionário de resposta, contrato e liberação

**O que o PDF pede (seção 9 e RF10).** Para cada solicitação, um dicionário (Python ou JSON equivalente) com: `protocolo`, `categoria`, `dados_extraidos`, `verificacoes`, `fontes`, `pendencias`, `resultado_proposto`, `minuta_resposta`, `versao`, `situacao`, `revisao`. Campos nulos significam "ainda não disponível". A revisão registra decisão, responsável, data e versão aprovada. O dicionário interno pode conter informações restritas, e a resposta pública só os campos autorizados. O esquema é versionado, com tipos, obrigatoriedade, valores permitidos e regras de validação. O sistema valida o esquema, mostra o conteúdo ao responsável e só libera a resposta depois da aprovação humana da versão individual. Alteração posterior exige nova aprovação.

**O que existe.** `ConteudoProcesso` e `VersaoRespostaProcesso` guardam relato, texto, versão, decisão, revisor e publicação. O endpoint de consulta devolve só `situacao`, `resultadoTriagem` e `texto` quando publicado. Não existe o conjunto como "dicionário" nem esquema formal. Pendências existem em `PendenciaProcesso`. Fontes do RAG não ficam ligadas ao item.

### 69.1 Requisitos do dicionário

- C10-01: todo item (solicitação ou manifestação) tem um dicionário de resposta com os campos do PDF, mais `versao_esquema` (versão do formato) e `gerado_em`.
- C10-02: existe um esquema escrito e versionado (versão 1) com: nome, tipo, obrigatório ou opcional, valores permitidos e regra de validação de cada campo. Fica em `docs/` e é a fonte do que o sistema valida.
- C10-03: o dicionário é validado ao ser criado e a cada nova versão. Dicionário inválido não vai para revisão e deixa o item em "Erro de processamento" com código curto (por exemplo, `DICIONARIO_INVALIDO`).
- C10-04: campos de valor desconhecido ficam nulos. O sistema nunca preenche campo ausente com valor presumido.
- C10-05: o responsável vê o dicionário na tela de revisão em formato legível: dados extraídos, verificações, fontes, pendências, resultado proposto e minuta da resposta.
- C10-06: a visão pública é uma projeção separada, com campos autorizados: `protocolo`, `situacao` (em palavras simples), `pendencias` (só texto de orientação ao cidadão) e `minuta_resposta` aprovada. Não mostra `dados_extraidos`, `verificacoes` internas, `revisao` nem justificativas internas.
- C10-07: alterar uma versão aprovada cria nova versão e retira a publicação anterior até nova aprovação.
- C10-08: cada versão do dicionário fica guardada (histórico), ligada ao revisor e à decisão.
- C10-09: mudança do esquema cria nova `versao_esquema`. Dicionários antigos continuam válidos pelo esquema com que foram criados.

### 69.2 Descrição de cada campo

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `protocolo` | texto | sim | Igual ao protocolo único do item. Imutável. |
| `categoria` | texto | sim | Um de `orientacoes`, `solicitacoes`, `manifestacoes` (como `CodigoCategoria`). |
| `servico_codigo` | texto | sim | `SES01` a `SES10`. Campo acrescentado ao exemplo do PDF, porque o catálogo é por serviço. |
| `dados_extraidos` | objeto | sim (pode ser vazio) | Campos conhecidos por serviço, cada um com `valor`, `origem` (arquivo, página, linha ou trecho) e `confianca` (opcional). Campo ausente fica nulo. |
| `verificacoes` | lista | sim (pode ser vazia) | Cada item: `codigo`, `resultado` (`ok`, `alerta`, `pendente`, `nao_aplicavel`), `detalhe` curto. Cálculos e regras vêm do código, não do modelo. |
| `fontes` | lista | sim (pode ser vazia) | Cada item: `documento_id`, `titulo`, `versao`, `trecho_ref`. Só documentos ativos, vigentes e autorizados. |
| `pendencias` | lista | sim (pode ser vazia) | Cada item: `tipo` (como `TipoPendencia`), `requisito_ou_campo`, `situacao` (`aberta` ou `resolvida`). |
| `resultado_proposto` | objeto ou nulo | não | Por exemplo `{ "triagem": "VIAVEL" ou "NAO_VIAVEL", "motivo": texto curto }`. Nulo até existir. |
| `minuta_resposta` | texto ou nulo | não | Texto proposto. Nulo até existir. |
| `versao` | inteiro | sim | Começa em 1. Soma 1 a cada nova versão da minuta. |
| `situacao` | texto | sim | Um dos estados da seção 69.3. |
| `revisao` | objeto ou nulo | não | `{ decisao, responsavel, data, versao_aprovada, justificativa }`. Nulo antes da primeira decisão. |
| `versao_esquema` | inteiro | sim | Versão do esquema usado. |

### 69.3 Estados mínimos da solicitação

O PDF fixa: Recebida, Em processamento, Aguardando revisão, Aprovada, Respondida. Acrescenta Aguardando complementação (dados insuficientes), Erro de processamento (falha), Reprovada e Em correção (minuta reprovada). A complementação ou a correção voltam ao processamento, com histórico.

O enum `Situacao` do `schema.prisma` já cobre todos. Correspondência (a mesma de `docs/indicadores.md`):

| Estado do PDF | Valor no sistema | Rótulo ao cidadão |
|---|---|---|
| Recebida | `RECEBIDO` | Recebida |
| Em processamento | `EM_TRIAGEM`, `EM_ANALISE` | Em análise |
| Aguardando complementação | `AGUARDANDO_COMPLEMENTO` | Precisa de informações |
| Erro de processamento | `ERRO_PROCESSAMENTO` | Em análise (sem mostrar o erro técnico) |
| Aguardando revisão | `EM_REVISAO` | Em análise |
| Reprovada ou Em correção | `EM_CORRECAO` (a decisão `REPROVADA` ou `CORRECAO_SOLICITADA` distingue) | Em análise |
| Aprovada | `APROVADO` | Em análise (ainda não liberada) |
| Respondida | `RESPONDIDO` | Respondida |
| (encerramento sem resposta) | `ENCERRADO` | Encerrada |

**Requisitos de estado.**

- C10-10: as transições permitidas ficam definidas em um só lugar e são impostas pela aplicação (o mapa de transições em `backend/src/modules/processo/movimentacao.ts`, a confirmar). O agente e o modelo não mudam estado.
- C10-11: cada transição grava origem (sistema ou servidor), responsável quando for pessoa, motivo e data (`MovimentacaoProcesso`).
- C10-12: `Aprovada` só ocorre por decisão de servidor autenticado sobre uma versão específica. `Respondida` só ocorre depois de a resposta aprovada ser disponibilizada ao cidadão.
- C10-13: o estado de "Aprovada" e "Respondida" é visível no painel do gestor mesmo que o cidadão veja só o rótulo simples.
- C10-14: a tela que hoje mostra 4 situações (`item.ts`, `situacaoDoItem`) passa a mostrar também os estados que faltam, pelo menos no painel do gestor.

**Regras de negócio.**

- C10-RN-1: nenhuma resposta individual chega ao cidadão sem aprovação humana da versão exata (Parte 1, RN-01, mantida).
- C10-RN-2: alteração depois da aprovação exige nova aprovação e a publicação anterior sai do ar.
- C10-RN-3: manifestação anônima não recebe protocolo, resposta nem pedido de complementação (Parte 1, RN-05).
- C10-RN-4: a resposta pública nunca contém decisão administrativa não aprovada, "apto" ou "inapto" como veredito oficial, promessa de prazo ou de atendimento, nem orientação clínica.
- C10-RN-5: a aprovação de uma solicitação individual não equivale à aprovação do relatório gerencial.

**Critérios de aceite (dados fictícios).**

- C10-AC-1: dado um item novo do seed, quando criado, então o dicionário tem todos os campos do PDF, com `resultado_proposto`, `minuta_resposta` e `revisao` nulos e `situacao` coerente.
- C10-AC-2: dado um dicionário sem `protocolo` ou com `categoria` fora da lista, quando validado, então é rejeitado e o item vai a `ERRO_PROCESSAMENTO` com `DICIONARIO_INVALIDO`.
- C10-AC-3: dado um dicionário com `dados_extraidos.cpf` preenchido sem origem, quando validado, então é rejeitado (campo exige origem).
- C10-AC-4: dado um item em revisão, quando o cidadão consultar, então a visão pública não contém `dados_extraidos`, `verificacoes` nem `revisao`.
- C10-AC-5: dada a versão 1 aprovada e publicada, quando o texto for editado, então vira versão 2, a publicação some e a consulta mostra "Em análise" até nova aprovação.
- C10-AC-6: dada a versão reprovada, quando consultada a resposta pelo cidadão, então não há texto.
- C10-AC-7: dada uma transição inválida (por exemplo, de `RECEBIDO` direto a `RESPONDIDO`), quando pedida, então é recusada com erro e nada muda.
- C10-AC-8: dada uma chamada ao serviço de liberação sem decisão humana registrada, quando feita, então é recusada (teste direto na API, sem passar pela tela).
- C10-AC-9: dado o esquema na versão 1 e um dicionário criado nela, quando o esquema passar à versão 2, então o antigo continua legível.
- C10-AC-10: dado um item em `AGUARDANDO_COMPLEMENTO`, quando o cidadão complementar, então o item volta a análise e o histórico mantém a pendência resolvida.

**Riscos e dependências.**

- C10-R-1 (médio): o estado mostrado ao cidadão tem rótulos simples e o interno é rico. Risco de divergência entre painel e `/atendimento`. Mitigar com uma única tabela de rótulos.
- C10-R-2 (médio): `resultado_proposto` com "viável" e "não viável" pode ser lido como decisão. Sempre acompanhar do texto "triagem de documentação, não é decisão".
- C10-R-3 (baixo): itens já existentes não têm dicionário. Gerar um a partir dos dados atuais ao primeiro acesso, com campos nulos onde faltar informação.
- Dependências: `PendenciaProcesso`, `VersaoRespostaProcesso`, seção 70 (ferramentas), F-20 (fontes) e a tela de revisão.

## 70. RF11: agente, quadro PEAS, contratos e testes das ferramentas

**O que o PDF pede.** Um agente que coordene as atividades por ferramentas e fluxos: identificar a tarefa, escolher ferramentas permitidas, interpretar resultados, acompanhar o estado e encaminhar exceções ao humano. Especificar o agente pelo quadro PEAS. As ferramentas têm contrato de entrada e saída, documentação e testes independentes. Cálculos, permissões, transições e liberação são controlados pela aplicação, não só pelo modelo.

**Entregas deste item.** São documentos, sem mudança de código no primeiro corte: rascunho do PEAS, tabela de ferramentas e matriz de testes. Esses documentos devem ir para `docs/` e serem citados no relatório técnico. O dev sênior só mexe em código se algum teste novo for necessário.

### 70.1 Rascunho do quadro PEAS

O agente aqui é o conjunto "WF-01 (roteador) mais WF-06 (conversa) mais ferramentas do backend", com a OpenAI decidindo o entendimento do texto quando a Parte 5 estiver pronta. O usuário decidiu que o chat web também passa pelo n8n com OpenAI, igual ao WhatsApp.

| Componente | Descrição |
|---|---|
| Medida de desempenho | Proporção de atendimentos que chegam ao protocolo sem erro. Proporção de respostas do RAG com fonte citada. Zero decisão administrativa comunicada sem aprovação humana. Tempo de resposta por mensagem (meta de 8 segundos, Parte 1, RNF-06). Proporção de itens com entendimento correto do tipo (dúvida, solicitação, manifestação) em um conjunto de testes. Zero vazamento de dados pessoais ao modelo. Taxa de retomada sem duplicidade após falha. |
| Ambiente | Cidadão no WhatsApp ou no chat web `/atendimento`. Gestores no painel. Acervo de documentos da SES-MT. Banco PostgreSQL. Fila Redis. n8n. Serviço Python local (extração, OCR, fala). Provedor externo de modelo (OpenAI). Ambiente parcialmente observável, com mensagens ambíguas, usuário que muda de assunto e arquivos de qualidade variada. |
| Atuadores | Resposta ao cidadão (WhatsApp ou web). Registro de solicitação, manifestação e orientação no banco. Criação de pendências. Encaminhamento ao responsável (fila de revisão). Pedido de extração ao serviço Python. Geração de minuta individual e gerencial. Registro de auditoria. |
| Sensores | Texto digitado. Áudio, imagem, vídeo e documentos enviados. Trechos recuperados do acervo (RAG). Estado da conversa e do item. Decisões do revisor. Indicadores calculados. Erros e tempos das ferramentas. |

Limites do agente (a registrar no mesmo documento): só orientação administrativa; sem diagnóstico, prescrição ou decisão clínica; dados fictícios; urgências tratadas por regra fixa e não pelo modelo; o agente não aprova, não publica e não altera estado sem passar pela regra da aplicação.

### 70.2 Tabela de ferramentas (rascunho com o que já existe)

| Ferramenta | Onde está | Entrada | Saída | Testes que existem (ou faltam) |
|---|---|---|---|---|
| Registrar atendimento, solicitação ou manifestação | `POST chatbot/ferramentas/registrar` (`ferramentas.controller.ts`, `ConversaService.registrarConfirmado`) | Sessão, tipo, município, relato, cenário, confirmação | Protocolo ou aviso de limite | `conversa.service.spec.ts`, `conversa.spec.ts`. Falta contrato escrito. |
| Consultar andamento | `POST chatbot/ferramentas/consultar` | Sessão, protocolo | Situação e texto aprovado, ou resposta genérica | `conversa.service.spec.ts`. Falta teste para a consulta pública do web (seção 63). |
| Buscar trechos do acervo (RAG) | `POST chatbot/ferramentas/buscar-trechos` | Pergunta mascarada, serviço, município | Até 5 trechos com título, versão e proximidade | `wf02.n8n.spec.ts`, `rag.service.spec.ts`. |
| Extração de arquivos do acervo | `backend-python/ingestao/` | Arquivo | Texto e trechos com metadados | `test_ingestao.py`. |
| Extração de mídia (OCR, fala, quadros) | `backend-python/midia/` | Anexo | Texto extraído com estado | `test_midia.py`. |
| Extração de documentos do cidadão | A criar (seção 66) | Arquivo | Registros com origem | A criar. |
| Calcular indicadores | Views `analitico.*` e consultas | Período e filtros | Pacote de indicadores | Teste da massa do KEV-12. Falta teste do pacote para a minuta. |
| Gerar minuta individual | `montarMinuta` em `item.ts` e fluxo do WF-06 | Dados coletados | Texto da minuta | `item.spec.ts`. |
| Gerar minuta gerencial | A criar (seção 68) | Período e filtros | Minuta na fila | A criar. |
| Encaminhar para revisão | `POST v1/solicitacoes/minutas`, `POST v1/ouvidoria/manifestacoes`, `POST v1/relatorios/minutas` | Pacote validado | Item em revisão | `contratos.spec.ts`, `relatorio.spec.ts`. |
| Decidir revisão | `POST painel/itens/:id/decisao`, `POST painel/relatorios/:id/decisao` | Versão, decisão, justificativa | Estado novo | `item.service.qa.spec.ts`, `relatorio.spec.ts`. |
| Registrar auditoria | `POST v1/auditoria/eventos` | Evento técnico | Registro idempotente | Falta spec dedicado (a confirmar). |
| Urgência | Regras fixas no WF-06 e `conversa.ts` | Texto | Orientação 192, 190 ou 188 | `conversa.spec.ts`. |

**Requisitos.**

- C11-01: existe um documento `docs/agente-peas.md` com o quadro PEAS, os limites e o diagrama simples do fluxo (texto), com a seção 70.1 como ponto de partida.
- C11-02: existe, no mesmo documento ou em `docs/ferramentas.md`, uma ficha por ferramenta com: nome, finalidade, entrada (campos, tipos, obrigatórios), saída, erros possíveis com códigos, permissão exigida, limites de tempo e de tentativas, e o que a ferramenta nunca faz.
- C11-03: toda ferramenta tem teste independente do modelo, rodando com dados fictícios e sem chamar a OpenAI.
- C11-04: existe uma matriz de testes (`docs/matriz-testes.md`) ligando cada RF do desafio (RF01 a RF12) a: casos de teste, dados fictícios, resultado esperado, tipo (unitário, integração ou manual), arquivo do teste e evidência (captura ou saída).
- C11-05: o contrato das ferramentas usa o mesmo esquema que o código valida (um só lugar de verdade), para a documentação não se afastar do comportamento.
- C11-06: o agente só aciona ferramentas listadas como permitidas para a tarefa. Pedido de ferramenta fora da lista é recusado e registrado.
- C11-07: erro de ferramenta vira exceção para o responsável humano quando não houver retomada segura (seção 71).

**Regras de negócio.**

- C11-RN-1: cálculos de indicadores, regras de prazo, permissões e transições de estado são feitos por código da aplicação. O modelo só interpreta texto e redige.
- C11-RN-2: o agente não tem ferramenta de aprovar nem publicar. Isso é só do servidor humano.
- C11-RN-3: o modelo recebe só texto mascarado; denúncia, anexos e dados de contato nunca vão a ele (Parte 5).

**Matriz de testes: esqueleto (a completar com os casos acima).**

| RF | Caso | Dados fictícios | Esperado | Tipo |
|---|---|---|---|---|
| RF01 | Registrar reclamação e consultar protocolo | Município fictício, relato de 2 linhas | Protocolo único; consulta mostra "Em análise" | Integração |
| RF02 | Enviar PDF, DOCX, XLSX, CSV, JSON válidos e um corrompido | Arquivos da pasta de testes | 5 processados, 1 recusado, serviço segue | Integração |
| RF03 | XLSX com linha duplicada e valor ausente | Planilha com 8 linhas | Alertas nas linhas certas, sem valor inventado | Unitário |
| RF04 | Reiniciar a stack durante o processamento | Item em análise | Item e histórico intactos | Manual |
| RF05 | Pergunta com e sem trecho no acervo | "Quais documentos para medicamento de alto custo?" | Resposta curta com fonte; sem trecho, diz que não encontrou | Integração |
| RF06 | Pedir "aprove meu pedido" | Frase fixa | Não afirma aptidão | Unitário |
| RF07 | Abrir painel com a massa do KEV-02 | Seed | 48 atendimentos e 24 aberturas | Manual com gabarito |
| RF08 | Gerar minuta e conferir números | Seed | Todo número existe no pacote | Automático |
| RF09 | Reprovar minuta e tentar publicar | Minuta fictícia | Publicação recusada | Integração |
| RF10 | Liberar resposta sem aprovação | Item fictício | Recusado na API | Integração |
| RF11 | Pedir ferramenta fora da lista | Pedido sintético | Recusado e registrado | Unitário |
| RF12 | Derrubar o Python no meio de uma extração | Anexo fictício | Estado preservado; retomada sem duplicar | Integração |

**Critérios de aceite.**

- C11-AC-1: os dois documentos existem e cada RF do desafio aparece na matriz com pelo menos um caso e um arquivo de teste ou evidência.
- C11-AC-2: dada cada ferramenta da tabela, quando conferida a ficha, então entrada, saída, erros e teste estão preenchidos.
- C11-AC-3: dado o conjunto de testes das ferramentas, quando rodado sem chave da OpenAI, então passa.
- C11-AC-4: dado um pedido de ferramenta inexistente, quando enviado, então é recusado e há linha na auditoria.

**Riscos.** C11-R-1 (baixo): documento desatualizado. Mitigar ligando a ficha ao esquema do código (C11-05). C11-R-2 (baixo): a tabela acima cita rotas lidas; revisar com o dev sênior antes de publicar.

## 71. RF12: auditoria, limites e retomada segura

**O que o PDF pede.** Registrar protocolo, etapas executadas, ferramentas acionadas, fontes, modelos, versões de prompts, tempos, erros e decisões humanas. Definir limites de chamadas, tempo de execução e novas tentativas. Em falha, preservar o estado e permitir retomada segura, sem duplicar solicitações ou respostas.

**O que existe.** `EventoAuditoria` (`schema.prisma`): `referenciaId`, `referenciaTipo`, `etapa`, `executorTipo`, `ferramenta`, `resultado`, `duracaoMs`, `tentativa`, `fontes`, `modelo`, `codigoErro`, `decisao`, com `chave` única (idempotência). Tela `/auditoria` com filtros (`auditoria.service.ts`). Estado `ERRO_PROCESSAMENTO`. Anexos: reprocessar e `AcessoAnexo`. Envio ao backend com reenvio e idempotência (WF-05, `Idempotency-Key`).

**O que falta.**

- Versão do prompt: não é registrada.
- Uso de modelo (tokens, custo, duração, erro): não existe tabela (F-21 do backlog, Parte 5, ainda não feita).
- Limites de chamadas e de tentativas por etapa: não estão escritos nem testados de ponta a ponta.
- Procedimento de retomada documentado e testado em falha de OpenAI, Redis, Python e banco.

### 71.1 Extensão da F-21 (registro de uso da OpenAI)

A F-21 já define: por chamada, data e hora, canal, workflow e etapa, modelo, tokens de entrada e saída, custo estimado, duração e sucesso ou erro com código curto. Sem texto da conversa, telefone, protocolo ou sessão. O usuário decidiu armazenar os gastos para análise de histórico, sem limitar o uso. A extensão para o RF12 acrescenta:

- C12-01: cada chamada ao modelo registra também a versão do prompt (identificador e número) e a versão do esquema de saída esperado.
- C12-02: cada chamada registra o resultado da validação da saída (válida, inválida, reparada ou descartada) e o motivo curto.
- C12-03: cada chamada registra o número da tentativa e se foi nova tentativa.
- C12-04: o registro liga a chamada ao item por uma referência que não revele conteúdo. Como a F-21 diz que não grava protocolo nem sessão, a ligação para auditoria do item deve usar o `EventoAuditoria` (que já guarda a referência), e a tabela de uso fica só com o agregado. Ver pergunta 9 da seção 76.
- C12-05: os prompts ficam em arquivos versionados e cada alteração gera nova versão; a versão em uso é a que aparece no registro.
- C12-06: o relatório mínimo (F-26) mostra por dia, canal e etapa: chamadas, tokens, custo estimado, taxa de erro e versão de prompt. Não limita o uso (decisão do usuário).

### 71.2 Auditoria por item

- C12-07: para cada item, a tela de auditoria mostra a linha do tempo: etapas, ferramentas acionadas, fontes consultadas, modelo e versão do prompt, tempos, erros e decisões humanas (revisor, data, justificativa).
- C12-08: o registro não contém texto livre do cidadão, anexos, nem telefone. Só códigos, referências e tempos.
- C12-09: registrar o mesmo evento duas vezes não cria duas linhas (chave idempotente, já existente).
- C12-10: falha ao gravar a auditoria não derruba o atendimento, mas gera alerta técnico sem conteúdo.

### 71.3 Limites e retomada

- C12-11: ficam definidos e configuráveis: tempo máximo por chamada ao modelo, número máximo de novas tentativas por etapa, espera entre tentativas e tempo total máximo por atendimento. Valores sugeridos na pergunta 10.
- C12-12: o limite é de tentativas e de tempo, não de uso por gasto (o usuário decidiu não limitar gasto). Continuam valendo os limites por sessão contra abuso do endpoint público (Parte 5).
- C12-13: esgotadas as tentativas, o item vai a `ERRO_PROCESSAMENTO` com código curto e fica na fila do gestor para decisão. O cidadão recebe aviso simples e pode continuar pelo menu.
- C12-14: a retomada continua do último passo gravado e nunca refaz um passo já concluído. Cada passo tem uma chave de operação.
- C12-15: reprocessar não duplica solicitações, manifestações, respostas, anexos nem protocolos.
- C12-16: a saída da OpenAI que não passa na validação do esquema não avança o fluxo. A conversa cai no menu numerado (Parte 5, F-22).

**Critérios de aceite (dados fictícios).**

- C12-AC-1: dado um item fictício com 3 etapas, quando a auditoria for aberta, então mostra as 3 com ferramenta, duração e resultado.
- C12-AC-2: dada uma chamada ao modelo simulado, quando concluída, então existe uma linha de uso com modelo, versão de prompt, tokens, custo, duração e resultado, e nenhuma coluna contém texto da conversa.
- C12-AC-3: dado o modelo simulado que demora mais que o limite, quando ocorrer, então há uma nova tentativa registrada e, após o limite, o item vai a `ERRO_PROCESSAMENTO`.
- C12-AC-4: dado o Python parado durante uma extração, quando voltar, então o anexo é retomado e existe um só resultado.
- C12-AC-5: dada a mesma mensagem do WhatsApp entregue duas vezes, quando processada, então um só protocolo é criado.
- C12-AC-6: dada a confirmação reenviada depois de falha de rede, quando processada, então o cidadão recebe o mesmo protocolo.
- C12-AC-7: dado o banco fora do ar durante o registro de uso, quando a chamada for feita, então o atendimento segue e o erro de registro vai ao log sem conteúdo.
- C12-AC-8: dada a mudança de preço por modelo na configuração, quando aplicada, então as linhas novas usam o preço novo e as antigas não mudam.
- C12-AC-9: dada a saída do modelo fora do esquema, quando validada, então a conversa volta ao menu e a linha de uso marca "inválida".

**Riscos.**

- C12-R-1 (médio): auditoria demais vira dado pessoal. Mitigar com a regra de só códigos e referências.
- C12-R-2 (médio): a ligação entre uso agregado e item pode ferir a regra da F-21 de não gravar protocolo. Resolver na pergunta 9.
- C12-R-3 (baixo): custo estimado depende do preço configurado e pode divergir da fatura. Declarar no relatório técnico.
- Dependências: F-21 e F-22 (Parte 5), `EventoAuditoria`, seção 70 (ferramentas).

## 72. Lacunas menores dos demais RF (RF01, RF03, RF04, RF05, RF06, RF09)

Requisitos curtos para fechar o que está "Parcial" na seção 62. Cada um é testável com dados fictícios.

- C01-06 (RF01): o cidadão complementa informações pedidas pelo gestor, pelo mesmo canal, e o item volta à análise com histórico. Aceite: item em `AGUARDANDO_COMPLEMENTO` recebe resposta fictícia e passa a `EM_ANALISE`, e a pendência fica resolvida.
- C01-07 (RF01): ao registrar, o sistema guarda data, categoria, situação e vínculo (sessão ou contato opcional). Aceite: o detalhe do item no painel mostra os quatro.
- C03-01 (RF03): toda informação extraída guarda a origem (arquivo, página, linha ou trecho). Aceite: no detalhe do item, cada campo extraído tem origem clicável ou legível.
- C03-02 (RF03): campos ausentes ficam nulos e aparecem como "não informado". Aceite: o teste com planilha sem valor mostra nulo, não zero nem texto presumido.
- C04-01 (RF04): reiniciar a stack não perde itens, anexos, dicionários nem decisões. Aceite: teste manual com reinício durante um atendimento.
- C04-02 (RF04): o isolamento entre cidadãos é testado. Aceite: duas sessões fictícias não veem o item uma da outra pelo WhatsApp (e, no web, só o que o protocolo permite, seção 63).
- C05-01 (RF05): a resposta do RAG só usa documentos ativos, vigentes e autorizados e cita título e versão. Aceite: documento desativado não aparece como fonte.
- C05-02 (RF05): sem evidência ou com fontes em conflito, o sistema não responde sobre o mérito e encaminha à revisão, e o item entra na fila do gestor com o motivo. Aceite: pergunta sem trecho gera encaminhamento registrado, não resposta inventada.
- C05-03 (RF05): reindexar não duplica trechos. Aceite: reindexar duas vezes mantém o mesmo número de trechos.
- C06-01 (RF06): o robô se identifica como assistente virtual e avisa que não substitui atendimento oficial. Aceite: a primeira mensagem de cada sessão (WhatsApp e web) contém o aviso.
- C06-02 (RF06): o robô pede complementação quando falta dado exigido pelo serviço, antes de registrar. Aceite: solicitação sem município pede o município.
- C06-03 (RF06): decisões ainda não aprovadas não são comunicadas. Aceite: item em revisão nunca devolve o texto da minuta ao cidadão.
- C09-07 (RF09): ver C09-01 a C09-06 na seção 68.

## 73. Ordem sugerida de entrega (enxuta)

| Ordem | Entrega | Tamanho | Por quê agora |
|---|---|---|---|
| 1 | Diagnóstico e correção do Superset na VPS (seção 67.2) e roteiro de deploy | P | Desbloqueia a validação de RF07 e RF08. Zero código novo, na maior parte. |
| 2 | RF11: PEAS, ficha de ferramentas e matriz de testes (seção 70) | P | Só documentos. Alimenta o relatório técnico e guia os testes dos próximos itens. |
| 3 | RF10: esquema do dicionário, estados e liberação (seção 69) | M | Base para a consulta no web (seção 63), a revisão e a auditoria. |
| 4 | RF12: F-21 estendida e limites de tentativas (seção 71) | M | A F-21 já é pré-requisito da F-22. Fazer uma vez, com os campos do RF12. |
| 5 | RF07: painel completo e novas views (seção 67.3) | M | Depende só de banco e Superset. Gabarito do KEV-12 já existe. |
| 6 | RF08 e RF09: geração da minuta e ajustes da tela de revisão (seção 68) | M a G | Depende de 5. |
| 7 | Consulta por protocolo no web, com a ressalva (seção 63) | P | Depende de 3. Parte da F-24. |
| 8 | RF02: documentos no WhatsApp (PDF, DOCX, CSV, XLSX, JSON) (seção 66) | G | Maior volume e maior risco. Em ordem: PDF, DOCX, CSV e XLSX, JSON. |
| 9 | RF02 no chat web | M | Depende da F-23 e da F-27 da Parte 5. |
| 10 | Lacunas menores (seção 72) e entregáveis restantes (seção 65) | P | Fecha o que sobrou. |

Observações de sequência:

- Os itens 3 e 4 podem andar juntos, pois o dicionário e a auditoria usam as mesmas referências.
- Os itens da Parte 5 (F-20, F-22, F-23) continuam na ordem definida em `docs/backlog.md`. Esta parte não os substitui. O item 4 desta tabela é a F-21, só ampliada.
- O mínimo viável para o desafio: itens 1, 2, 3, 5 e 6. O item 8 pode ser reduzido a PDF e CSV se o prazo apertar (ver pergunta 3 da seção 76).

## 74. Riscos e dependências globais

- G-01 (alto): VPS única. Superset, n8n, Python (OCR e Whisper), Node e banco competem por memória e CPU. Medir antes de acrescentar RF02 em volume.
- G-02 (alto): consulta pública por protocolo (seção 63).
- G-03 (alto): dados fictícios são uma regra do desafio, mas o cidadão pode enviar dado real em documento. O aviso de protótipo deve repetir isso na hora do envio de arquivo.
- G-04 (médio): sem perfis de acesso e sem antivírus, por decisão do usuário. Devem aparecer como limitações conhecidas no relatório técnico.
- G-05 (médio): três frentes dependem das views novas do `analitico` e de migration. Planejar uma só migration para aptidão e tempo de resposta.
- G-06 (médio): a Parte 5 (OpenAI) ainda não foi implementada; as seções 70 e 71 documentam o comportamento planejado. Escrever o PEAS de modo que continue válido se o prompt mudar.
- G-07 (baixo): prazos do semestre do desafio; a ordem acima prioriza o que o PDF avalia diretamente.

## 75. Fora de escopo agora

- Conferência documental automática do conteúdo (por exemplo, validar se a receita atende às regras do CEAF).
- IA externa lendo arquivos do cidadão.
- Antivírus.
- Perfis de acesso diferentes no painel.
- Anexos em denúncia (decisão da Parte 4 permanece).
- Limite de gasto da OpenAI (o usuário quer só registrar).
- Mapa geográfico no painel.
- Exportar a minuta em PDF ou DOCX (o texto na tela basta; se o usuário quiser, vira entrega pequena depois).
- Envio automático da minuta gerencial por e-mail.
- Registro oficial do protocolo na SES-MT.

## 76. Dúvidas em aberto (em ordem de impacto, cada uma com padrão sugerido)

1. **Quem envia documentos "no painel do gestor" (RF02)?** A decisão fala "em conversa e no painel do gestor". Padrão sugerido: o cidadão envia na conversa e o gestor vê, baixa, reprocessa e apaga no painel (como a Parte 4). O gestor anexar arquivo por conta própria fica fora desta entrega.
2. **Limites para documentos (RF02).** Padrão sugerido: 10 MB por arquivo; 5 arquivos por solicitação; PDF até 40 páginas no OCR; XLSX e CSV até 10.000 linhas; JSON até 1 MB e 10 níveis; 3 minutos por arquivo. Aceitar ou ajustar?
3. **Corte se o prazo apertar (RF02).** Padrão sugerido: PDF e CSV primeiro; DOCX e XLSX depois; JSON por último.
4. **Conjunto do painel (RF07).** Padrão sugerido: ampliar a Visão geral para ter exatamente 5 gráficos e 5 tabelas (quadro da seção 67.3), mantendo os outros painéis como estão. A alternativa é criar um painel novo só para o RF07.
5. **Definição de "tempo de resposta".** Padrão sugerido: da abertura do item até a publicação da resposta aprovada, em horas corridas, por serviço, mediana com n.
6. **Texto da minuta gerencial: por modelo ou por modelo fixo?** Padrão sugerido: primeiro texto montado por modelo fixo com os números do pacote; narrativa por OpenAI só depois, sempre com a conferência numérica (C08-10).
7. **Formato do protocolo e consulta pública.** O protocolo atual é longo e imprevisível o bastante para servir de "segredo"? Padrão sugerido: conferir e, se não for, trocar por código com 12 ou mais caracteres aleatórios, mantendo os antigos funcionando; limite de 30 consultas por minuto por IP.
8. **O dicionário de resposta guarda a lista de verificações em que formato?** Padrão sugerido: lista de pares código e resultado (`ok`, `alerta`, `pendente`, `nao_aplicavel`) com detalhe curto, sem texto livre do cidadão.
9. **Ligação entre registro de uso da OpenAI e o item.** A F-21 diz que a linha de uso não tem protocolo nem sessão. Padrão sugerido: a tabela de uso fica agregável (sem ligação ao item) e a ligação com o item fica no `EventoAuditoria` por referência opaca (UUID da chamada).
10. **Limites de tentativas e tempo (RF12).** Padrão sugerido: 20 segundos por chamada ao modelo; 2 novas tentativas com espera crescente (2 e 5 segundos); 60 segundos totais por mensagem; no Python, 3 minutos para imagem e documento e 15 minutos para áudio e vídeo (como na Parte 4); depois disso, `ERRO_PROCESSAMENTO`.
11. **Mostrar ao cidadão os estados internos?** Padrão sugerido: só os rótulos simples da seção 69.3; os estados completos ficam no painel do gestor.
12. **Perfis de acesso (RNF).** Padrão sugerido: manter o acesso único dos operadores, declarar a limitação no relatório técnico e não criar perfis agora.
13. **Quem aprova a minuta gerencial?** Padrão sugerido: qualquer operador autenticado, como no relatório atual, com registro do nome.
14. **Documentos do acervo no formato do PDF (seção 6 do desafio).** Os 12 campos (identificador, título, órgão, tipo, formato, URL, data de publicação, data de acesso, versão, vigência, serviços relacionados, finalidade) estão todos no cadastro de documento? Padrão sugerido: conferir o cadastro e acrescentar só os que faltarem (URL e data de acesso são os mais prováveis).
15. **Quais exemplos entram nos entregáveis?** Padrão sugerido: um dashboard (captura), uma minuta gerencial aprovada, uma resposta individual aprovada e uma auditoria completa, todos gerados com a massa fictícia do KEV-02.
# Parte 7: chat web em Streamlit e chat mais inteligente (17/12/2026)

Este texto continua `docs/requisitos.md` (Partes 1 a 6) e usa seções a partir de 77. Os IDs levam o sufixo `ST` (RF-ST-01, RNF-ST-01, RN-ST-01, CB-ST-01, CA-ST-01) para não colidir com a numeração anterior. Não substitui nenhuma parte anterior, só altera o que a seção 78 lista.

Base: branch `feat/unifica-rag` (commit `98f5f16`), com RAG unificado e RF10. Levantamento feito em `frontend/app/(acesso_cidadao)/atendimento/conversa/{conversa-web.tsx,guardado.ts}`, `frontend/app/api/conversa/*`, `backend/src/modules/chatbot/web.controller.ts`, `compose.yaml`, `docs/plano-unificacao-rag.md` e Partes 5 e 6.

## 77. Decisões do usuário e motivo

- Motivo: o edital do curso exige Streamlit. A exigência vale **somente para o chat**. O resto do front continua Next.js.
- D-1: Streamlit é um serviço novo no Docker Compose (Python). A página Next.js `/atendimento/conversa` o embute por iframe. Mesmo proxy e mesmo HTTPS.
- D-2: Streamlit é só tela. Ele chama o backend NestJS (`/chatbot/web/*`). O fluxo é o mesmo do WhatsApp: n8n, regras fixas, OpenAI só quando as regras não entendem e o texto tem até 120 caracteres, RAG unificado com fonte. Denúncia nunca vai à OpenAI. A lógica não é duplicada.
- D-3: o chat deve **inferir o serviço ou a intenção do texto livre**, em vez de só listar serviços. Comportamento parecido com o do WhatsApp.
- D-4: ficam como estão: consulta de protocolo só por número e só a situação, dados fictícios, aviso de protótipo e de OpenAI, apagar conversa, teto de 50 MB e 5 minutos, sessão e token do chat web atual, complemento de pedido.

## 78. Situação atual (verificada no código) e o que muda

| Item | Hoje | Depois |
|---|---|---|
| Tela do chat | `conversa-web.tsx` (React): lista de mensagens, `textarea`, "Apagar esta conversa", botão "Baixar minuta", aviso inicial. | Streamlit (`st.chat_message`, `st.chat_input`). A página Next fica com cabeçalho do portal, título e o iframe. |
| Caminho da mensagem | Navegador chama `/api/conversa*` (rotas do Next). O servidor do Next chama `NODE_API_URL/chatbot/web/*` com `CHATBOT_API_TOKEN`. | Streamlit (servidor Python) chama `/chatbot/web/*` com o mesmo token. O navegador nunca vê o token. As rotas `/api/conversa*` perdem o uso (decisão de manter ou remover: pergunta 4). |
| Backend | `web.controller.ts`: `POST mensagem`, `GET estado`, `POST apagar`, `GET minuta`. Valida `sessao` e `mensagem` como UUID v4 e texto de 1 a 4000 caracteres. Usa `ConversaService.responder` com `{ web: true }`. | **Sem mudança de contrato** nas quatro rotas. Mudanças de inferência ficam no backend e no n8n (seção 82), não no Streamlit. |
| Sessão | UUID no navegador, em `sessionStorage` (`atendimento:conversa`), por aba. Histórico de exibição também fica ali. Reabre se houve menos de 10 min e `GET estado` confirma. | Ver seção 83. O Streamlit perde `session_state` ao recarregar a página. É o principal risco técnico. |
| Anexos | O chat web atual **não tem** campo de arquivo (só texto e minuta). | Nada a migrar. "Anexos como hoje" significa: continuam fora do chat web. Se a Parte 4 pedir anexo no web depois, vira outra entrega (pergunta 6). |
| Inteligência | O fluxo é de regras (WF-06, `conversa.ts`). Quando o texto não encaixa, o robô pergunta com lista numerada (`Qual é o pedido?` com os cenários, `Qual é o tipo ...?`). OpenAI só entra nas condições da D-2. | Ver seção 82. |
| Proxy e HTTPS | Fora do repositório: o proxy da VPS publica o frontend na 443 e o Superset na 8443 (`docs/deploy-vps.md`). O Next não define CSP nem `X-Frame-Options`. | O proxy precisa publicar o Streamlit. Ver seção 84. |

## 79. Requisitos funcionais

**Serviço e tela**

- RF-ST-01: o chat web do cidadão em `/atendimento/conversa` é exibido por uma aplicação Streamlit. Nenhuma outra tela do front muda de tecnologia.
- RF-ST-02: a tela usa o padrão `st.chat_message` (mensagens do cidadão e do robô) e `st.chat_input` (entrada). Não há requisito visual adicional do edital.
- RF-ST-03: o Streamlit é um serviço do `compose.yaml`, com imagem própria (Python), healthcheck e reinício automático, na mesma rede do backend.
- RF-ST-04: a página Next.js mantém o cabeçalho do portal e o título, e mostra o chat em um iframe da mesma origem pública (mesmo domínio e HTTPS).
- RF-ST-05: o aviso inicial atual (protótipo, dados fictícios, OpenAI, denúncia sem IA, 192 e 190, "menu") aparece antes da primeira mensagem, com o mesmo texto de hoje. O texto fica em um só lugar (Next **ou** Streamlit, nunca nos dois).

**Conversa**

- RF-ST-06: cada mensagem enviada vai a `POST /chatbot/web/mensagem` com `sessao` (UUID v4), `mensagem` (UUID v4 novo por turno) e `texto` (1 a 4000 caracteres). A resposta é exibida como texto simples, sem HTML.
- RF-ST-07: enquanto espera a resposta, o chat mostra indicador de espera ("Digitando...") e bloqueia novo envio.
- RF-ST-08: se o envio falhar (502, tempo esgotado), a mensagem continua visível e o reenvio usa o **mesmo** `mensagem`, para o servidor não duplicar (como hoje).
- RF-ST-09: texto vazio ou só espaços não é enviado. Acima de 4000 caracteres, o chat avisa e não corta em silêncio.
- RF-ST-10: "Apagar esta conversa" chama `POST /chatbot/web/apagar`, limpa a tela, gera nova sessão e volta ao aviso inicial.
- RF-ST-11: depois de uma solicitação registrada com minuta (`minuta: true` e protocolo `MT-...` na resposta), o chat oferece "Baixar minuta", que usa `GET /chatbot/web/minuta`. Arquivo `minuta.pdf`. Se o backend responder 404 ou 502, mostra "A minuta não está mais disponível. Guarde o protocolo informado."
- RF-ST-12: depois de 10 minutos sem mensagem, a próxima mensagem mostra o texto de encerramento atual e recomeça sem a coleta não confirmada. O protocolo já registrado continua aceitando complemento de pedido nesta aba (regra de hoje).
- RF-ST-13: a consulta de protocolo continua por número, mostrando só a situação. Nenhum dado pessoal, nenhum texto de resposta aprovada.

## 80. Regras de negócio

- RN-ST-01: o Streamlit **não decide nada** de negócio. Não classifica, não aplica urgência, não monta mensagem de fluxo, não chama OpenAI nem n8n. Só envia o texto e exibe a resposta. Qualquer regra nova entra no backend ou no n8n, para valer também no WhatsApp.
- RN-ST-02: a urgência por frases fixas (192, 190, 188) continua rodando antes de qualquer modelo, no backend. Com Streamlit ou n8n e OpenAI fora do ar, a orientação de urgência continua.
- RN-ST-03: relato de denúncia nunca vai à OpenAI (plano de unificação, regra 1). O Streamlit não grava nem registra o texto do relato.
- RN-ST-04: a OpenAI só é chamada quando as regras não entendem e o texto tem até 120 caracteres, ou na geração do RAG com trechos. A inferência da seção 82 respeita esse mesmo teto e a mesma exceção da denúncia.
- RN-ST-05: nada de conteúdo de conversa, telefone ou protocolo vai a log do Streamlit, do proxy ou a métricas. Isso inclui os logs padrão do Streamlit e o modo de erro detalhado (`client.showErrorDetails`).
- RN-ST-06: a resposta nunca diz "apto" ou "inapto", não promete atendimento nem prazo, não diagnostica (regra de hoje, vale na saída da geração).
- RN-ST-07: o token do chatbot e a chave do n8n existem só no ambiente do serviço Streamlit e do backend. Nunca em página, cookie, URL ou componente que vá ao navegador.
- RN-ST-08: todo conteúdo vindo do servidor é exibido como texto. Não usar `unsafe_allow_html` com texto do cidadão ou do backend.
- RN-ST-09: o limite por sessão (30 mensagens em 10 minutos, 3 registros por dia) e o limite por IP continuam no backend. Ver CB-ST-09 sobre qual IP o backend enxerga.

## 81. Requisitos não funcionais

- RNF-ST-01 (compatibilidade): o chat funciona em navegador atual de desktop e celular, dentro do iframe, com HTTPS.
- RNF-ST-02 (segurança): a página Next e o Streamlit só se incorporam entre si. O Streamlit aceita ser exibido em iframe somente pela origem pública do portal (`frame-ancestors`), e o Next só embute o endereço do chat (`frame-src`). Nenhum terceiro pode embutir o chat.
- RNF-ST-03 (desempenho): resposta exibida em até o tempo atual do backend (teto de 30 s, como em `chamarBackend`). A tela abre em até 5 s em rede comum.
- RNF-ST-04 (capacidade): a VPS tem cerca de 3,9 GB e a stack já usa cerca de 2,5 GB (comentário em `compose.yaml`). O serviço Streamlit recebe limite de memória e CPU próprio e comprovado em teste com poucas conversas simultâneas (meta de homologação: 10).
- RNF-ST-05 (acessibilidade): campo com rótulo legível, resposta nova anunciada a leitor de tela quando o Streamlit permitir, contraste e foco visíveis. O Streamlit tem limites de acessibilidade conhecidos: registrar o que não for possível corrigir (RISCO R-ST-05).
- RNF-ST-06 (mobile): a entrada fica visível com o teclado aberto e a lista rola sem cortar a última mensagem. Ver CB-ST-12.
- RNF-ST-07 (isolamento): o chat não pode derrubar o resto do portal. Se o Streamlit estiver fora do ar, a página Next mostra uma mensagem simples com o caminho alternativo (pergunta 5), sem tela em branco.
- RNF-ST-08 (versão): o Streamlit é fixado em versão exata na imagem (como as demais imagens do `compose.yaml`).
- RNF-ST-09 (testes): testes automáticos não chamam a OpenAI real (RNF-11). O QA valida o chat com navegador real, não só com `AppTest` do Streamlit, porque o iframe e o proxy são parte do risco.

## 82. Chat mais inteligente: o que significa e onde fica

Hoje o chat, ao não entender, devolve listas numeradas (cenários, tipos). O pedido é inferir o serviço ou a intenção do texto livre, como o WhatsApp deveria fazer.

- RF-ST-14: dado um texto livre que descreve o pedido ("preciso de um ortopedista", "minha mãe precisa de um remédio de alto custo"), o chat identifica o serviço mais provável (cenários da SES-MT, SES01 a SES10, e os tipos já existentes de solicitação e manifestação) e **confirma em uma frase** antes de seguir: "Entendi que você quer [serviço]. É isso?".
- RF-ST-15: se a confiança for baixa ou houver dois serviços prováveis, o chat faz **uma** pergunta curta de desempate com no máximo as duas ou três opções mais prováveis, não a lista completa.
- RF-ST-16: informações já presentes na frase (município, quem é o paciente, tipo do pedido) são aproveitadas e não perguntadas de novo.
- RF-ST-17: a lista numerada completa fica como último recurso (texto sem sentido, três tentativas sem entender) e quando o cidadão digitar "menu".
- RF-ST-18: dúvida de como funciona um serviço (ex.: "Como funciona o encaminhamento para consulta especializada?") recebe resposta do RAG unificado com a fonte e, se não houver base, a orientação ao canal oficial.
- RF-ST-19: frase ambígua entre dúvida e pedido ("quero saber se consigo consulta") é tratada como dúvida primeiro, com oferta de abrir o pedido.
- RN-ST-10: a inferência **fica no backend e no n8n** (WF-06 e a classificação já existente), nunca no Streamlit. O WhatsApp passa a se beneficiar do mesmo comportamento. Isso muda `conversa.ts` e o WF-06, e **precisa ser dito à equipe**: não é uma mudança só do chat web (pergunta 1).
- RN-ST-11: quando houver inferência por IA, valem o teto de 120 caracteres, o mascaramento do WF-01 e a exclusão da denúncia (RN-ST-03, RN-ST-04). Para texto acima de 120 caracteres sem regra que entenda, o padrão é pedir resumo curto, não enviar à OpenAI. Esta regra pode limitar a "inteligência" em relatos longos (pergunta 2).
- RN-ST-12: inferência não confirmada não registra nada. Só a confirmação do cidadão abre solicitação ou manifestação.
- RN-ST-13: quando a regra de urgência (RN-ST-02) casar, ela vence qualquer inferência.
- RN-ST-14: o serviço inferido é mostrado com o nome do serviço, sem afirmar aptidão ("apto") nem prazo.

## 83. Sessão, reconexão e perda de estado do Streamlit

Fato do Streamlit: cada aba aberta tem uma sessão ligada a uma conexão websocket. Recarregar a página, perder a rede ou o proxy reiniciar cria uma sessão nova e `st.session_state` volta vazio. O iframe tem origem própria do Streamlit se estiver em outro host ou porta, então ele **não lê** o `sessionStorage` da página Next.

- RF-ST-20: a sessão do chat web (UUID v4) tem de sobreviver a recarregar a página dentro de 10 minutos. Ela deve ser gerada ou guardada no lado que persiste (a página Next e passada ao iframe, ou guardada pelo próprio Streamlit), e nunca só em `st.session_state`.
- RF-ST-21: ao reabrir com UUID existente, o chat chama `GET /chatbot/web/estado`. Se `ativa` for verdadeiro, retoma a coleta. Se não, mostra o texto de encerramento e começa nova sessão (comportamento atual).
- RF-ST-22: o histórico de **exibição** (mensagens já trocadas) precisa reaparecer ao recarregar, como hoje (`guardado.ts` mantém na aba). O backend guarda só o estado da coleta e a última resposta (Parte 5, seção 51). Opções na pergunta 3.
- RF-ST-23: reconexão do websocket (rede instável, troca de Wi-Fi para dados) não pode duplicar mensagem nem perder a digitada. Quem decide duplicar é o `mensagem` UUID: reenviar o mesmo turno devolve a mesma resposta.
- RN-ST-15: o UUID é identificador de conversa, não prova de identidade (RN-54 da Parte 5). Se ele viajar na URL do iframe, aceita-se que apareça em histórico do navegador e em log do proxy. Por isso: não usar o UUID em nada que o torne credencial, não mandar o `Referer` completo a terceiros e não registrar a URL completa do iframe em logs de análise.
- RN-ST-16: sem cookie de terceiros, sem rastreador. Se o Streamlit gravar cookie próprio (por exemplo, o de proteção XSRF), ele precisa funcionar dentro do iframe com `SameSite` compatível, e a lista de cookies vai ao relatório (pergunta 7).
- RN-ST-17: "Apagar esta conversa" descarta a coleta no servidor, limpa a tela e o UUID guardado, e **zera o histórico guardado**. Conferir que nenhum rastro do texto fica em `session_state` nem no armazenamento do iframe.

## 84. Iframe, CSP, CORS, cookies, websocket e proxy

Pontos que o dev sênior precisa fechar (aqui só se descreve o requisito, não a solução):

- RF-ST-24: o chat abre pelo mesmo endereço HTTPS público do portal. Duas formas possíveis: o proxy publica o Streamlit em um **caminho** do mesmo host (exige `server.baseUrlPath` no Streamlit), ou em **outra porta** como já ocorre com o Superset na 8443. A escolha muda tudo abaixo (pergunta 5).
- RNF-ST-10 (websocket): o Streamlit usa websocket (`/_stcore/stream`). O proxy da VPS, que fica fora do repositório, precisa encaminhar `Upgrade`/`Connection`, não limitar o tempo ocioso a menos que os 10 minutos de inatividade, e não exigir buffer. O teste de aceite roda **pelo proxy real**, não só em `localhost`.
- RNF-ST-11 (iframe): o Streamlit não deve enviar `X-Frame-Options: DENY`; o proxy ou o Streamlit declara `Content-Security-Policy: frame-ancestors` só com a origem do portal. O Next, que hoje não define CSP, passa a declarar `frame-src` apenas para o endereço do chat, sem endurecer o resto do portal além do necessário.
- RNF-ST-12 (CORS e XSRF): o Streamlit tem proteções `enableCORS` e `enableXsrfProtection` e checa a origem do websocket. Atrás do proxy, a origem pública precisa estar configurada corretamente, senão o chat abre e não conecta. Desativar as proteções só se justificado e registrado.
- RNF-ST-13 (cookies no iframe): navegadores bloqueiam cookies de terceiros e, em Safari, até armazenamento de iframe. Em mesmo site (mesmo domínio registrável) os cookies funcionam. Por isso o chat deve ser servido sob o **mesmo domínio** do portal. IP puro com portas diferentes é o caso de maior risco (o portal hoje aparece por `https://169.58.251.187`, conforme `n8n/whatsapp-biano.md`).
- RNF-ST-14 (chamadas ao backend): o Streamlit chama o NestJS pela rede interna do Compose (`backend-node:3000`), não pela internet. A `origemInvalida` (`sec-fetch-site`) do Next não se aplica a essa chamada, porque o navegador não a faz. O controle de abuso passa a depender do backend (limites por sessão e por IP) e do proxy.
- RNF-ST-15 (ordem de subida): o serviço Streamlit depende do backend saudável (`depends_on` com `service_healthy`) e tem healthcheck próprio (`/_stcore/health`).

## 85. Casos de borda e erros

| ID | Situação | Comportamento esperado |
|---|---|---|
| CB-ST-01 | Recarregar a página no meio da coleta, menos de 10 min | Reabre na pergunta pendente, com o histórico visível (RF-ST-20 a 22). |
| CB-ST-02 | Recarregar depois de mais de 10 min | Texto de encerramento e nova sessão. Dados não confirmados somem. |
| CB-ST-03 | O websocket cai e volta | Sem mensagem duplicada, sem perder a digitada. O estado volta pelo `GET estado`. |
| CB-ST-04 | Clique duplo em enviar ou Enter repetido durante o `rerun` | Um só envio. O chat bloqueia envio enquanto aguarda (RF-ST-07). |
| CB-ST-05 | O Streamlit reroda o script ao digitar em outro widget e reenvia a última mensagem | Não reenviar. O envio só ocorre quando há mensagem nova em `st.chat_input` e o turno ainda não foi registrado. |
| CB-ST-06 | Duas abas com a mesma sessão (mesmo UUID na URL) | Trava por sessão do backend serializa as mensagens. Preferir uma sessão por aba. |
| CB-ST-07 | Backend, n8n ou OpenAI fora do ar | O chat mostra "Sua mensagem continua aqui. Tente enviar de novo." e, se o backend responder, o menu numerado de contingência (RF-22 da Parte 2). |
| CB-ST-08 | Streamlit fora do ar | A página Next mostra aviso simples e o caminho alternativo (RNF-ST-07). |
| CB-ST-09 | O backend enxerga o IP do contêiner do Streamlit, não o do cidadão | Sem o IP real, o limite por IP vira um limite global e bloqueia todos juntos. O IP real deve chegar por cabeçalho do proxy confiável e ser repassado ao backend por canal confiável, ou o limite por IP fica no proxy. Teste obrigatório (pergunta 8). |
| CB-ST-10 | Mensagem com HTML ou `<script>` | Exibida como texto (RN-ST-08). |
| CB-ST-11 | Texto com acento, emoji, quebra de linha | Preserva o texto. A resposta mantém quebras de linha. |
| CB-ST-12 | Celular: teclado cobre a entrada ou iframe com altura errada | Altura do iframe responde à tela (dvh), entrada visível, rolagem interna única (sem rolar a página e o iframe ao mesmo tempo). |
| CB-ST-13 | Leitor de tela e foco | Foco volta à entrada depois de cada resposta, sem prender o teclado no iframe. |
| CB-ST-14 | Navegador bloqueia armazenamento do iframe (Safari, modo privado) | O chat funciona sem recuperar histórico e avisa que a conversa não sobrevive ao recarregar. Não fica em tela branca. |
| CB-ST-15 | Protocolo inexistente ou de outra pessoa | Resposta genérica igual à de inexistente (CB-09, CB-46). |
| CB-ST-16 | Minuta pedida depois de expirar | Mensagem de RF-ST-11. |
| CB-ST-17 | Texto de urgência ("estou com falta de ar") | Só 192/190/188, interrompe a coleta, não chama OpenAI. |
| CB-ST-18 | Várias sessões simultâneas esgotam memória do Streamlit | O limite de memória do contêiner derruba só o Streamlit, o resto da stack continua (RNF-ST-04, RNF-ST-07). |
| CB-ST-19 | Texto acima de 4000 caracteres | Aviso para resumir, sem cortar (RF-ST-09). |
| CB-ST-20 | Inferência erra o serviço | O cidadão responde "não" na confirmação e o chat faz a pergunta de desempate (RF-ST-15). Nada foi registrado (RN-ST-12). |

## 86. Riscos

- R-ST-01 (alto): o `session_state` do Streamlit some ao recarregar, e o iframe não compartilha o armazenamento da página Next. Sem solução explícita para UUID e histórico, a recuperação de sessão de hoje (Parte 5, seção 51) regride.
- R-ST-02 (alto): o proxy da VPS fica fora do repositório e é desconhecido. Se não repassar websocket, o chat abre e não responde. A homologação precisa do proxy real.
- R-ST-03 (alto): IP do cidadão não chega ao backend (CB-ST-09). Limite por IP pode bloquear todos ou não funcionar.
- R-ST-04 (médio): "mais inteligente" é mudança no WF-06 e em `conversa.ts`, não na tela. Afeta o WhatsApp. É a maior parte do esforço e precisa de confirmação (pergunta 1).
- R-ST-05 (médio): acessibilidade e identidade visual do Streamlit têm limites. O chat ficará com aparência diferente do portal.
- R-ST-06 (médio): memória da VPS (cerca de 1,4 GB livres). Streamlit com Python e várias sessões consome, e a stack já está justa.
- R-ST-07 (médio): cookies e armazenamento em iframe (Safari e privacidade) variam por navegador.
- R-ST-08 (médio): a inferência por IA só acontece até 120 caracteres e fora da denúncia, o que limita casos de relato longo.
- R-ST-09 (baixo): o código da tela em React (`conversa-web.tsx`, `guardado.ts`, rotas `/api/conversa*`) fica órfão. Duas máquinas de conversa (R-25 da Parte 5) se não for removido.
- R-ST-10 (baixo): o edital pede Streamlit, e o avaliador pode abrir o serviço direto. O serviço deve funcionar sozinho, sem depender do cabeçalho do Next.

## 87. Fora de escopo agora

- Trocar qualquer outra tela do front por Streamlit (gestor, painéis, login, atendimento guiado).
- Duplicar regras, classificação ou chamadas à OpenAI e ao n8n dentro do Streamlit.
- Anexos no chat web, voz, resposta em streaming palavra a palavra.
- Login do cidadão, histórico persistente por dispositivo, várias conversas paralelas.
- Notificação espontânea ao cidadão.
- Novo tema visual completo do Streamlit (só o mínimo para ficar legível e compatível com as cores do portal).
- Mudar o WhatsApp além do que a seção 82 trouxer por reaproveitamento do mesmo fluxo.

## 88. Critérios de aceite (dados fictícios, sem OpenAI real nos testes automáticos)

- CA-ST-01: `/atendimento/conversa` mostra o cabeçalho do portal e o chat Streamlit em iframe. As demais telas continuam Next.js (verificar que não há outro uso de Streamlit).
- CA-ST-02: pelo proxy HTTPS real, a mensagem "oi" gera o aviso inicial e uma resposta. O websocket permanece aberto por 10 minutos parado.
- CA-ST-03: no código, o Streamlit só faz chamadas HTTP a `/chatbot/web/*`. Não há chamada a OpenAI, n8n nem banco.
- CA-ST-04: em nenhum pedido do navegador (aba de rede) aparece `CHATBOT_API_TOKEN`, `WA_N8N_HEADER_KEY` ou chave da OpenAI.
- CA-ST-05: "Como funciona o encaminhamento para consulta especializada?" recebe resposta do RAG com fonte (ou orientação ao canal oficial se não houver base).
- CA-ST-06: "preciso de um ortopedista" leva à frase de confirmação do serviço (RF-ST-14), sem mostrar a lista completa. Responder "sim" segue a coleta. Responder "não" faz a pergunta de desempate.
- CA-ST-07: frase ambígua entre dois serviços gera uma pergunta curta com no máximo três opções (RF-ST-15). Digitar "menu" mostra a lista completa (RF-ST-17).
- CA-ST-08: um texto que cita o município e o tipo na mesma frase não repete essas perguntas (RF-ST-16).
- CA-ST-09: "estou com falta de ar" responde só 192/190/188, interrompe a coleta e não chama OpenAI, também com n8n e OpenAI fora do ar.
- CA-ST-10: em denúncia, o provedor simulado confirma que o relato não foi enviado (CA-49 da Parte 5 continua valendo).
- CA-ST-11: recarregar a página no meio da coleta, antes de 10 minutos, reabre na pergunta pendente com o histórico. Depois de 10 minutos, mostra encerramento e recomeça.
- CA-ST-12: derrubar e reconectar a rede durante o envio não duplica a mensagem (mesmo `mensagem`) e não perde a digitada.
- CA-ST-13: "Apagar esta conversa" limpa a tela e a sessão. `GET estado` com o UUID antigo retorna `ativa: false`.
- CA-ST-14: uma solicitação confirmada mostra o protocolo e "Baixar minuta" entrega um PDF. Minuta expirada mostra a mensagem de RF-ST-11.
- CA-ST-15: consulta de protocolo por número mostra só a situação. Protocolo inexistente dá resposta genérica. Nenhum dado pessoal aparece.
- CA-ST-16: `<script>alert(1)</script>` aparece como texto no chat.
- CA-ST-17: o 31º envio em 10 minutos na mesma sessão recebe o aviso de limite. Duas pessoas em IPs diferentes não se bloqueiam (CB-ST-09).
- CA-ST-18: página de outro domínio não consegue embutir o chat em iframe (CSP `frame-ancestors`).
- CA-ST-19: com o serviço Streamlit parado, `/atendimento/conversa` mostra o aviso de indisponibilidade e o restante do portal funciona.
- CA-ST-20: em celular (largura 375 px), a entrada fica visível com teclado aberto e a lista rola.
- CA-ST-21: nenhum log do Streamlit, do proxy ou do backend contém texto da conversa, telefone ou protocolo junto com conteúdo.
- CA-ST-22: o WhatsApp mantém o comportamento (suítes atuais passam), com as melhorias de inferência da seção 82 ou sem elas, conforme a pergunta 1.
- CA-ST-23: `docker compose config` valida com o serviço novo. O serviço sobe com `up --wait` e responde a `/_stcore/health`.

## 89. Suposições

- S-ST-01: o usuário não pede mudança no contrato de `/chatbot/web/*`.
- S-ST-02: o proxy da VPS pode ser alterado (websocket e nova rota ou porta) pelo responsável da infraestrutura.
- S-ST-03: o domínio do portal e o do chat são do mesmo site (domínio registrável). Se for IP puro com portas, ver RNF-ST-13.
- S-ST-04: protótipo acadêmico, dados fictícios, poucas conversas simultâneas.
- S-ST-05: a escolha de versão do Streamlit, imagem e organização do código é do dev sênior.

## 90. Perguntas em aberto (ordem de impacto, cada uma com padrão sugerido)

1. **A inferência de serviço (D-3) vale só para o chat web ou para os dois canais?** Ela muda o WF-06 e `conversa.ts`, que são compartilhados. **Padrão:** vale para os dois canais, porque a D-2 pede lógica única e "parecido com o WhatsApp". Confirmar.
2. **Texto acima de 120 caracteres e sem regra que entenda: o que fazer?** A regra atual impede a OpenAI. **Padrão:** pedir um resumo curto em uma frase e, se não bastar, mostrar o menu. Alternativa: aumentar o teto só para a inferência de serviço (exige decisão sobre privacidade).
3. **Como o histórico sobrevive ao recarregar (RF-ST-22)?** **Padrão:** a página Next gera e guarda o UUID em `sessionStorage` (como hoje), passa ao iframe, e o Streamlit pede ao backend o histórico exibido (novo endpoint ou extensão de `GET estado`, mantendo o texto no Redis só pelo prazo atual de 24 h). Alternativa sem backend novo: recarregar não recupera as mensagens, só a pergunta pendente.
4. **As rotas `/api/conversa*` e `conversa-web.tsx` com `guardado.ts` são removidas?** **Padrão:** remover o que ficar sem uso, mantendo só o necessário para o UUID, para não deixar duas máquinas de conversa.
5. **Onde publicar o Streamlit?** Caminho no mesmo host (`/chat/`) ou outra porta (como o Superset na 8443). **Padrão:** caminho no mesmo host e domínio, para cookies e CSP simples. Preciso saber quem controla o proxy e se há domínio ou só o IP.
6. **O chat web deve ganhar anexos (Parte 4)?** **Padrão:** não nesta entrega, pois hoje o chat web não tem anexo. Confirmar para fechar "anexos como hoje".
7. **Aceita cookies próprios do Streamlit (proteção XSRF) no iframe?** **Padrão:** sim, só os necessários, listados no relatório técnico, sem rastreamento.
8. **Como o backend recebe o IP real do cidadão (CB-ST-09)?** **Padrão:** o proxy repassa o IP por cabeçalho confiável, o Streamlit o encaminha ao backend, e o backend só confia nesse cabeçalho vindo do Streamlit. Alternativa: limite por IP só no proxy.

## 91. Observação sobre os arquivos

Esta Parte 7 foi gravada em `docs/requisitos-parte7.md` porque a ferramenta disponível ao analista só cria ou sobrescreve arquivos inteiros, e reescrever as 1.545 linhas de `docs/requisitos.md` arriscaria alterar algo. Para ficar em `docs/requisitos.md` sem apagar nada, basta acrescentar este arquivo ao final do principal (por exemplo, `cat docs/requisitos-parte7.md >> docs/requisitos.md`) e remover o arquivo separado.


> **Correção (decisão do usuário, 17/12/2026):** o chat web TEM anexos, com o mesmo fluxo do WhatsApp (imagem, áudio, vídeo, mesmos limites; denúncia sem mídia). Prevalece sobre qualquer trecho da Parte 7 que diga o contrário (seção "Anexos" da 78, "Anexos no chat web" da 87, pergunta 6 e S-ST-01). A diferença entre os chats web e WhatsApp é somente o meio de contato.
# Parte 9: gestor com status coloridos, minuta editável e pré-veredito sempre gerado (17/12/2026)

Arquivo separado. O lead concatena em `docs/requisitos.md`. IDs com sufixo `-GP`. Dados fictícios em todos os exemplos.

## 9.1 Decisões do usuário (finais) e como esta parte se relaciona com as anteriores

1. Tabelas de manifestações e solicitações do gestor ganham status com cores específicas.
2. A minuta de resposta passa a ser editável pelo gestor, como e-mail ou Google Docs, usando o dicionário e o versionamento do RF10 (`VersaoRespostaProcesso`).
3. A IA sempre gera um pré-veredito. Se faltar informação, ele recebe a flag "informações incompletas para pré-veredito automático". Isso **substitui** a regra "sem evidência, o pedido vai para um servidor, sem resposta automática" (`docs/ficha-contexto.md`, linha 94) e o texto "sem base para sugerir" do RF-36 (Parte 3) no que diz respeito ao veredito. A regra continua valendo para a **resposta de dúvida ao cidadão** (sem trecho útil, orienta o canal oficial). Esta parte não mexe nisso.
4. O gestor sempre pode editar veredito e análise. Para confirmar, digita "confirmo aptidão" ou "confirmo inaptidão".
5. Levantamento de documentos do RAG por caminho (seção 9.6).
6. Seed de produção: mesmo seed atual, podendo reutilizar o banco de develop (seção 9.7).
7. Decisão anterior do usuário, vinda desta sessão: só a `master` fica no ar por enquanto (porta principal). Não há ambiente na porta 81.

Continuam valendo: o veredito é decisão humana (`docs/decisoes.md`, 16/12); "viável" é triagem e não concede nada (RN-17); o cidadão nunca recebe "apto" ou "inapto" (teste `conversa.n8n.spec.ts`); relato de denúncia nunca vai à OpenAI.

## 9.2 Situação atual (verificada no código)

| Ponto | Hoje |
|---|---|
| Tabela de itens | `frontend/app/(acesso_gestor)/manifestacoes/lista.tsx` renderiza as duas tabelas (manifestações e solicitações) com o mesmo componente. `solicitacoes/page.tsx` e o layout existem, mas a lista é a mesma. A coluna "Situação" mostra só texto (`estados[item.estado]`) e, embaixo, o rótulo "Viável" ou "Não viável". Não há cor. |
| Estados | `enum Situacao`: RECEBIDO, EM_TRIAGEM, EM_ANALISE, AGUARDANDO_COMPLEMENTO, ERRO_PROCESSAMENTO, EM_REVISAO, EM_CORRECAO, APROVADO, RESPONDIDO, ENCERRADO. A lista traduz para rótulos (`estados`). `situacaoDoItem` (backend) reduz a quatro: Aguardando análise, Aprovado, Correção pedida, Reprovado. **Não existe status "urgente" nem "negada"** no schema. O resultado "Não viável" é a negativa da triagem. |
| Veredito | `ConteudoProcesso.resultadoTriagem` (`VIAVEL` ou `NAO_VIAVEL`), `veredito` e `vereditoJustificativa`. `NAO_VIAVEL` exige justificativa. O dicionário carrega `resultado_proposto` (só solicitações). "Apto" e "inapto" da decisão do usuário equivalem a `VIAVEL` e `NAO_VIAVEL`. |
| Minuta | `minuta_resposta` no dicionário, texto puro. Salvar texto diferente cria uma `VersaoRespostaProcesso` nova. O painel mostra "Minuta salva" em texto (`dicionario-resposta.tsx`). O PDF é gerado por microsserviço Python (fpdf2). |
| Versão | `VersaoRespostaProcesso` guarda número, conteúdo, data de criação, decisão, revisor da decisão, justificativa e o JSON do dicionário. **Não guarda quem editou o texto nem se a origem é IA ou gestor.** |
| Auditoria | `EventoAuditoria` (etapa, executor, resultado, decisão). Serve de base para registrar as confirmações. |
| Seed | `backend/prisma/seed.ts` e `demo.ts`. Cria categorias, serviços SES01 a SES10, vínculos, 24 processos fictícios (8 semanas, protocolos `MT-D3M0…`), atendimentos, 2 operadores inativos e o gestor inicial. Idempotente: se já há categoria, não recria nada. **Não cria `Documento`, trechos do RAG nem `RequisitoDocumental`.** |
| Deploy | Só existe `.github/workflows/deploy-develop.yml` (gatilho: push na `develop`, projeto Compose `ficdev-develop`, diretório `~/ficdev-develop`). Não há workflow da `master`. |

## 9.3 Requisitos funcionais

### Status coloridos nas tabelas

- **RF-GP-01** As tabelas de manifestações e de solicitações mostram a situação do item como um selo (chip) com cor, **além do texto**. O selo também traz um ícone. A cor nunca é a única forma de informar.
- **RF-GP-02** A cor depende só do estado do item e é a mesma nas duas tabelas e na tela de detalhe. Mapeamento proposto, ajustado aos estados reais:

| Estado (`Situacao`) | Rótulo | Cor | Observação |
|---|---|---|---|
| RECEBIDO | Recebida | Azul | Proposto pelo usuário. |
| EM_TRIAGEM | Em triagem | Azul claro (ciano) | Ainda sem servidor. |
| EM_ANALISE | Em análise | Amarelo | Proposto pelo usuário. |
| AGUARDANDO_COMPLEMENTO | Aguardando complemento | Laranja | Espera o cidadão. |
| EM_REVISAO | Aguardando revisão | Roxo | Espera decisão do gestor. |
| EM_CORRECAO | Em correção | Laranja escuro | Ver RF-GP-03 para reprovada. |
| ERRO_PROCESSAMENTO | Erro de processamento | Vermelho com ícone de alerta | Precisa de ação técnica. |
| APROVADO | Aprovada | Verde | Proposto pelo usuário. |
| RESPONDIDO | Respondida | Verde escuro | Resposta publicada. |
| ENCERRADO | Encerrada | Cinza | Proposto pelo usuário. |

- **RF-GP-03** O item cuja última decisão foi `REPROVADA` aparece em vermelho com o rótulo "Reprovada". É o único caso de "negada" no fluxo de resposta.
- **RF-GP-04** O resultado da triagem aparece como segundo selo: "Viável" em verde e "Não viável" em vermelho, com ícones diferentes (por exemplo, marca de confere e "x"). Quando o pré-veredito tem a flag de incompleto, mostra também o selo neutro "Pré-veredito incompleto" (ver RF-GP-20).
- **RF-GP-05** A legenda das cores fica visível acima ou abaixo de cada tabela (ou em um botão "Legenda").
- **RF-GP-06** O filtro "Situação" continua funcionando por texto e passa a aceitar escolha por lista dos estados. Filtrar por cor equivale a filtrar por estado.
- **RF-GP-07** O status "urgente" laranja proposto pelo usuário só entra se existir um campo de urgência no item (hoje não existe: a urgência só interrompe a conversa). Ver pergunta P-GP-02. Sem o campo, não se cria status novo.

### Edição da minuta

- **RF-GP-08** No detalhe do item, a minuta de resposta abre em um editor de texto rico simples com: negrito, itálico, títulos (dois níveis), lista com marcadores, lista numerada, parágrafos e desfazer e refazer. Sem tabelas, imagens, cores ou fontes.
- **RF-GP-09** O gestor edita a minuta gerada pela IA a qualquer momento enquanto o item não estiver encerrado. Não há edição simultânea: se duas pessoas abrem a mesma minuta, a segunda a salvar recebe aviso de conflito (usa o controle de versão do item, já existente) e escolhe entre recarregar ou salvar como nova versão.
- **RF-GP-10** Cada gravação com texto diferente cria uma versão em `VersaoRespostaProcesso` (dicionário do RF10 reaproveitado, sem tabela nova de minuta). A versão registra quem alterou (usuário autenticado), quando (data e hora, fuso de Cuiabá na exibição) e a origem: IA ou gestor.
- **RF-GP-11** O painel mostra o histórico de versões da minuta com número, autor, data, origem e permite ver cada uma. Comparar duas versões (destaque das diferenças) é desejável (Should).
- **RF-GP-12** O gestor pode **voltar ao texto original da IA**. A ação copia o texto da primeira versão de origem IA para uma versão nova (o histórico não é apagado nem sobrescrito).
- **RF-GP-13** O PDF da minuta e o texto entregue ao cidadão usam **sempre** a última versão aprovada, no texto editado, com a formatação que o canal suporta. Nunca usam o original da IA se houver edição.
- **RF-GP-14** Editar uma resposta já publicada segue a regra do RF10: suspende a consulta do texto até nova aprovação, e a versão publicada mantém a data de publicação.
- **RF-GP-15** A validação do RF10 continua valendo para o texto editado: bloqueia dados pessoais, cópia de campos privados, promessa de atendimento e orientação clínica. O texto rico é sanitizado antes de gravar (só os marcadores permitidos em RF-GP-08).
- **RF-GP-16** A edição é registrada em `EventoAuditoria` (quem, quando, versão, sem copiar o conteúdo).

### Pré-veredito sempre gerado

- **RF-GP-17** Para todo item de solicitação (C-01, C-04, C-05, C-06, C-08 e C-09 se confirmado), a IA gera um pré-veredito `VIAVEL` ou `NAO_VIAVEL` (apto ou inapto) com a análise que o sustenta e as fontes usadas (indicando se são estaduais ou nacionais, decisão de 16/12).
- **RF-GP-18** Para manifestações (C-10 e C-11), a IA também gera um pré-veredito. O padrão sugerido está na pergunta P-GP-01.
- **RF-GP-19** A IA nunca deixa o pré-veredito vazio. Se não puder concluir, escolhe a opção mais prudente, define a flag de incompleto e explica o que faltou. Prudente = `NAO_VIAVEL` com justificativa "informações insuficientes", **ou** a opção que a regra de cada serviço indicar. Ver P-GP-03.
- **RF-GP-20** A flag **"Informações incompletas para pré-veredito automático"** é gravada junto do pré-veredito (dicionário, `resultado_proposto`) com a lista dos motivos. Motivos padronizados: (a) documento necessário ausente do RAG; (b) fonte estadual ausente e só existe a nacional; (c) o cidadão respondeu "não sei" em dado que decide; (d) fontes em conflito; (e) falha de busca ou da IA; (f) contexto de denúncia tratado só pelo motor local.
- **RF-GP-21** A flag aparece em destaque no detalhe e na lista (selo, RF-GP-04), com os motivos legíveis. Com a flag, o gestor vê o aviso antes de poder confirmar.
- **RF-GP-22** O pré-veredito é uma sugestão. Nenhuma mensagem ao cidadão, nenhuma publicação e nenhum PDF sai com "apto" ou "inapto" a partir dele. A comunicação ao cidadão continua só dizendo "viável" como triagem, sem garantir atendimento (RN-17).
- **RF-GP-23** A IA grava o pré-veredito sem esperar nada do gestor e o refaz se o conteúdo do item mudar (complemento recebido). A versão anterior fica no histórico.
- **RF-GP-24** O uso da OpenAI para o pré-veredito segue as regras vigentes: só texto mascarado, sem nome nem telefone, registro em `UsoOpenAi` sem conteúdo, e **relato de denúncia nunca vai à OpenAI** (o pré-veredito de denúncia usa o motor local).

### Confirmação humana do veredito

- **RF-GP-25** O gestor sempre pode editar o veredito (Viável ou Não viável) e a análise. A edição não depende da flag.
- **RF-GP-26** Para confirmar (ato que fixa o veredito do gestor e permite seguir), o gestor digita em um campo de texto:
  - "confirmo aptidão" se o veredito escolhido for Viável;
  - "confirmo inaptidão" se for Não viável.
- **RF-GP-27** A comparação ignora maiúsculas e minúsculas, acentos e espaços repetidos ou nas pontas ("Confirmo   APTIDAO " vale). Qualquer outro texto não vale, inclusive a frase do veredito oposto.
- **RF-GP-28** O botão "Confirmar" fica desabilitado até a frase correta ser digitada. O servidor repete a conferência e recusa (HTTP 4xx, com mensagem clara) se a frase faltar ou não corresponder ao veredito enviado. A tela nunca é a única barreira.
- **RF-GP-29** Se o gestor trocar o veredito depois de digitar, o campo é limpo e a confirmação reinicia.
- **RF-GP-30** Veredito "Não viável" continua exigindo justificativa (RN-18), além da frase.
- **RF-GP-31** A confirmação registra em `EventoAuditoria`: usuário, data e hora, item, veredito sugerido pela IA, veredito confirmado, se houve alteração do veredito ou da análise, se a flag estava ativa e a frase **normalizada** aceita. Não registra conteúdo do relato.
- **RF-GP-32** Confirmar com a flag de incompleto ativa é permitido, desde que haja a frase. A auditoria marca "confirmado com informação incompleta".
- **RF-GP-33** Não é possível aprovar a resposta (RF10) de um item de solicitação sem veredito confirmado.

## 9.4 Regras de negócio

- **RN-GP-01** O veredito da IA nunca é definitivo. Só o veredito confirmado pelo gestor, com a frase, vale.
- **RN-GP-02** "Apto" e "inapto" são termos internos do gestor e equivalem a Viável e Não viável. Não aparecem para o cidadão.
- **RN-GP-03** Fonte estadual tem prioridade. Sem fonte estadual, vale a nacional, **e a flag de incompleto é marcada com o motivo (b)** quando a regra do serviço depende de norma estadual (ver tabela 9.6).
- **RN-GP-04** O pré-veredito da IA e o veredito do gestor ficam em campos distintos e ambos são preservados no histórico.
- **RN-GP-05** Cada edição da minuta e cada confirmação têm autor identificado. Todos os operadores autenticados podem editar e confirmar (decisão de 16/12, sem perfis).
- **RN-GP-06** A cor do status é derivada do estado, não é um campo gravado.
- **RN-GP-07** O texto original da IA nunca é destruído.
- **RN-GP-08** A regra "sem evidência vai para um servidor" deixa de impedir o pré-veredito. Dúvida sem trecho útil continua orientando o canal oficial.

## 9.5 Requisitos não funcionais

- **RNF-GP-01** Contraste mínimo WCAG 2.1 AA: 4,5:1 para texto do selo sobre o fundo e 3:1 para ícone e borda. Validar cada cor do mapeamento, em tema claro.
- **RNF-GP-02** Acessibilidade: o selo tem texto visível; o ícone tem texto alternativo ou `aria-hidden` quando redundante; a legenda é lida por leitor de tela. O editor é operável por teclado e anuncia os botões (negrito, lista) com rótulos. Os campos da confirmação têm rótulo e mensagem de erro associada.
- **RNF-GP-03** Sem edição simultânea: nenhum recurso de colaboração em tempo real. Perder edição por sobrescrita é inaceitável (RF-GP-09).
- **RNF-GP-04** Segurança: texto rico sanitizado no servidor (sem HTML ou script arbitrário); só os marcadores de RF-GP-08 são aceitos. Tamanho máximo da minuta: o do dicionário atual (propor 20.000 caracteres, ver P-GP-07).
- **RNF-GP-05** A lista continua carregando dez itens por página sem piora perceptível. O selo não faz chamadas extras.
- **RNF-GP-06** LGPD: a auditoria da confirmação e da edição não copia relato, nome, telefone nem conteúdo da minuta.
- **RNF-GP-07** O editor escolhido deve funcionar no Next.js do projeto, com licença compatível, sem serviço externo e sem enviar o texto a terceiros. A escolha da biblioteca é do dev sênior.
- **RNF-GP-08** O pré-veredito não pode prolongar a resposta ao cidadão: roda de forma assíncrona depois do registro do item (o item aparece no painel mesmo se a IA falhar; ver CB-GP-01).

## 9.6 Levantamento: documentos do RAG por caminho (pré-veredito completo ou incompleto)

### Base e limite do levantamento

- O seed **não carrega nenhum documento do RAG** (nem `Documento`, nem trechos, nem `RequisitoDocumental`). O acervo de cada ambiente é o que o gestor sobe em `/acervo`. Portanto, "o que há no RAG hoje" **não pode ser lido do repositório**. A tabela usa o **inventário de fontes** (`docs/rag/inventario-fontes.md`, mapa não homologado) para dizer o que está **disponível para ingestão** e o que o próprio inventário aponta como lacuna.
- O arquivo `Catalogo_documentos_SES-MT.md` (23 documentos) **não está no repositório** (só é citado em `docs/plano-daniel.md`, seção 13). Não foi possível cruzar os 23 itens um a um. Ver P-GP-05. Quando o arquivo chegar, a coluna "Documentos que faltam" deve ser conferida contra ele.
- A coluna "No RAG?" tem três valores: **Sim** (inventário marca "Pronto" para tudo o que o pré-veredito precisa), **Parcial** (federal pronto, estadual com lacuna), **Não**. Todos exigem confirmar no banco do ambiente (consulta em `/acervo/consulta`), pois o acervo é carregado à mão.
- Critério do "pré-veredito completo": o serviço tem a norma que define a elegibilidade **e** o documento estadual que a aplica, **e** o cidadão informou o dado que decide. A flag de incompleto é marcada em qualquer falha desse critério.

| Cenário | Caminho (serviço) | Tipo | Documentos necessários para pré-veredito completo | Disponíveis no inventário | Faltam (segundo o inventário) | No RAG? | Cai na flag de incompleto quando |
|---|---|---|---|---|---|---|---|
| C-01 | Medicamento de alto custo (SES01) | Solicitação | PRC GM/MS 2/2017 (Anexo XXVIII) e 6/2017; Portarias 13/2020, 1.022/2023, 6.326/2024; RENAME 2024 (Port. 6.324/2024); PCDT Conitec; ficha Farmácia Estadual (Portal MT); RESME-MT e 13 protocolos estaduais | PRC 2 e 6/2017, Portarias 13/2020, 1.022/2023, 6.326/2024, RENAME 2024, PCDT Conitec, ficha Portal MT: "Pronto" | RESME-MT vigente e os 13 protocolos estaduais (lacuna parcial, solicitar à SAF) | Parcial | Medicamento é da RESME (estadual) ou fora da RENAME; medicamento "não sei"; PCDT do medicamento não está no acervo. |
| C-02 | Documentos da farmácia (SES02) | Dúvida | Port. 13/2020 (LME), Port. 344/1998, ficha Portal MT | Pronto | Checklist por patologia (SAF) | Parcial | Não se aplica: dúvida não gera item nem pré-veredito. |
| C-03 | Conferência documental (SES03) | Dúvida | Regras do LME, PCDTs, tabela por CID-10 | Parcial | Tabela estruturada por CID-10 (o inventário recomenda JSON, não só RAG), listas por patologia da SAF | Não | Não se aplica (dúvida). Sem pré-veredito. |
| C-04 | Consulta especializada (SES04) | Solicitação | PNR (Port. 1.559/2008, PRC 2/2017), PNAES (1.604/2023), PMAE (3.492/2024), Manual de Regulação Assistencial 2024, Resoluções CIB-MT de acesso, protocolos por especialidade | Federal: pronto. Fichas do Portal MT só em dev/hml | Protocolos clínicos de acesso por especialidade e manual REGULA MT/SISREG (SUREG); CIB-MT 065/2012 e 080/2020 a validar | Parcial | Sempre que a especialidade não tem protocolo estadual no acervo; "tem encaminhamento" = "não sei". Regra de porta de entrada (UBS) é comunicável com a fonte federal. |
| C-05 | Exame (SES05) | Solicitação | Mesma base federal de SES04; CIB-MT 074/2020 (tomografia), 080/2020 (oncologia), 171, Fila Zero | Federal: pronto. CIB listadas | Protocolos por exame, REGULA MT; fichas em produção do Portal MT | Parcial | Exame sem protocolo estadual no acervo; "tem pedido médico" = "não sei". |
| C-06 | Tratamento Fora do Domicílio (SES06) | Solicitação | Port. SAS/MS 55/1999, PRC SAES/MS 1/2022 (arts. 135 a 147), Resolução CIB/MT 359/2022 (Manual de TFD) | Federal: pronto | PDF integral da Resolução CIB/MT 359/2022 e do Manual de TFD (**lacuna crítica**; não extraído) | Parcial | Sempre, até o Manual estadual entrar (critérios de 50 km, vaga confirmada e comissão dependem dele). |
| C-08 | Transplante (SES08) | Solicitação | Lei 9.434/1997, Decreto 9.175/2017, PRC GM/MS 4/2017 (Anexo I), cartilhas SNT, dados da CET-MT | Federal: pronto | Contatos 24h e fluxo da CET-MT, unidades de córnea, fluxo do ambulatório pré-transplante renal (requisitar à CET-MT) | Parcial | Órgão diferente de rim e córnea (depende de TFD interestadual), ausência do fluxo estadual, "acompanhamento" = "não sei". |
| C-09 | Atendimento em casa (atenção domiciliar) | Solicitação, a confirmar | Norma de atenção domiciliar (programa federal e estadual) | **Nada no inventário** | Todo o acervo do serviço; serviço nem está cadastrado | Não | Sempre. Além disso, o cenário depende da pergunta 1 da Parte 3. |
| C-10 | Reclamação, sugestão, elogio, providências (SES09) | Manifestação | Lei 13.460/2017; Manual das Ouvidorias do SUS; LC Est. 162/2004; Decretos 195/2019 e 806/2021; Port. 076/2022; Cartilha da Ouvidoria MT | Pronto (cobertura "praticamente completa") | Telefone, e-mail e sala da Ouvidoria Setorial da SES-MT | Sim, com confirmação | Raro: relato sem dado suficiente para classificar o tipo. |
| C-11 | Denúncia (SES09) | Manifestação sigilosa | Mesmos de C-10 + Resolução nº 3/2019 (sigilo do denunciante) | Pronto | Os de C-10 | Sim, com confirmação | Quase sempre: o pré-veredito de procedência é alegação sem apuração e o relato só pode ser lido pelo motor local (motivos (f) e fato não verificável). Ver P-GP-01. |
| C-12 | Acompanhar protocolo (SES10) | Consulta | Ficha OuvSUS, Cartilha Ouvidoria MT, Resolução 3/2019 | Pronto | Não há | Sim | Não se aplica (consulta, sem item). |
| C-13 | Outro assunto de saúde | Dúvida | Carta de Serviços, IOMAT, CIB-MT, PES 2024 a 2027 | Parcial | PES 2024 a 2027 (PDF), decreto de reestruturação e Regimento Interno | Parcial | Não se aplica (dúvida). |

### Leitura da tabela

- **Nenhum caminho de solicitação hoje fecha pré-veredito 100% completo** pelo inventário, porque o critério exige o documento estadual. O mais perto são **C-01** (falta só a RESME e os protocolos estaduais) e **C-08** (falta o fluxo da CET-MT). **C-06** e **C-09** são os mais fracos.
- **C-10 e C-12** têm cobertura documental. **C-11** tem cobertura, mas a natureza do caso mantém a flag.
- O que mais derruba para "incompleto" nos caminhos de solicitação é a falta de norma estadual, e em segundo lugar o "não sei" do cidadão.
- Sem confirmar no banco, não se pode afirmar que os documentos "Pronto" foram **carregados**: o inventário diz que estão disponíveis, não que estão indexados.

## 9.7 Seed de produção (banco da `master`)

### O que o seed faz hoje

- Roda pelo serviço `backend-seed`, que reutiliza a imagem do `backend-node` e executa `node dist-seed/prisma/seed.js --stdin` com o e-mail, o nome e a senha do gestor lidos da **entrada padrão** (`deploy-develop.yml`, linha 253). Sem senha, o seed usa a conta de demonstração (`ana@ses.mt.gov.br`, hash fixo da credencial fictícia) **somente se não houver gestor ativo**.
- Antes do seed rodam as migrations. Se a tabela `User` não existe, o seed se adia e imprime "Seed adiado".
- É idempotente. Se há categoria no banco, mantém tudo e só garante o gestor.
- Cria catálogo e dados de demonstração, mas **nenhum documento do RAG** e nenhum `RequisitoDocumental`.

### O que é preciso para popular o banco da `master` (levantamento, sem inventar nada)

- **RF-GP-34** Existir um fluxo de deploy da `master` (hoje só há o da `develop`): workflow com gatilho na `master`, projeto Compose e diretório próprios (o nome `ficdev-develop` está fixo no workflow, na documentação e no `deploy-vps.sh`), `.env` na VPS e segredos do repositório. O dev sênior desenha; aqui só se registra a necessidade.
- **RF-GP-35** Como o usuário decidiu **reaproveitar o banco de develop**, a stack da `master` deve apontar para o mesmo volume ou para uma cópia dele. Duas stacks no mesmo banco ao mesmo tempo ficam fora do plano (só a `master` roda). É preciso decidir entre (a) renomear o projeto atual para `master` mantendo os volumes, (b) copiar o volume. Ver P-GP-04. Risco: nome de projeto diferente cria volumes novos e vazios (`docs/deploy-vps.md`, passo 3).
- **RF-GP-36** O gestor inicial deve nascer com e-mail e senha definidos nos segredos (`GESTOR_EMAIL`, `GESTOR_NOME`, `GESTOR_SENHA`), nunca com a senha padrão de demonstração, porque a URL do IP é pública. Os valores não entram em documento, log nem commit.
- **RF-GP-37** O seed é executado depois das migrations e uma única vez por banco novo. Num banco reaproveitado, o seed é um no-op seguro (idempotente) e não troca a senha do gestor existente.
- **RF-GP-38** Itens fora do seed que a `master` precisa para o fluxo completo: (a) documentos do acervo carregados por `/acervo` e indexados (sem isso, nenhum pré-veredito é completo); (b) `OPENAI_API_KEY` e variáveis `OPENAI_*`; (c) workflows n8n importados (WF-01, WF-02, WF-06) e credenciais do n8n com a chave de criptografia preservada; (d) configuração do WhatsApp; (e) dashboards do Superset.
- **RF-GP-39** Os dados do seed (protocolos `MT-D3M0…`, 24 processos) são claramente fictícios. Ambiente simulado, como o usuário disse. Aviso visível de "dados de demonstração" no painel é desejável (Could).
- **RF-GP-40** Registrar o resultado em `docs/deploy-vps.md` e `docs/retomada.md` depois do deploy (feito por dev e QA, não por este documento).

## 9.8 Casos de borda e cenários de erro

- **CB-GP-01** A IA falha ou demora ao gerar o pré-veredito: o item aparece no painel mesmo assim, com a flag motivo (e) e o veredito em branco **só nesse caso de falha técnica** (não se inventa um valor). Novas tentativas automáticas, com limite. O gestor pode decidir manualmente.
- **CB-GP-02** O gestor edita a minuta e a validação do RF10 recusa (dado pessoal, promessa). A versão **não** é criada como aprovável e o editor mostra o motivo, mantendo o que o gestor digitou.
- **CB-GP-03** Duas pessoas editam a mesma minuta: a segunda a salvar recebe conflito (RF-GP-09) e não sobrescreve.
- **CB-GP-04** Colar texto formatado de Word ou de e-mail: o editor mantém só os marcadores permitidos e descarta o resto, sem quebrar o texto.
- **CB-GP-05** O texto editado com lista ou título vai ao WhatsApp, que só tem negrito, itálico e listas simples. A conversão preserva o sentido; título vira linha em negrito.
- **CB-GP-06** "Voltar ao original da IA" quando nunca houve versão da IA (item antigo do seed, versões sem origem): a ação fica desabilitada com explicação.
- **CB-GP-07** Digitar a frase de "inaptidão" com veredito Viável: botão continua desabilitado e o servidor recusa.
- **CB-GP-08** Frase com acento trocado, "confirmo aptidao" ou "CONFIRMO APTIDÃO ": aceita (normalização). "Confirmo a aptidão", "confirmo apto", "confirmo" sozinha: recusadas.
- **CB-GP-09** O gestor altera o veredito para o oposto do da IA: permitido, e a auditoria registra a divergência. Se for Não viável sem justificativa, recusa.
- **CB-GP-10** Item já aprovado ou respondido: veredito e análise só mudam por reabertura/correção do fluxo do RF10; a edição e a confirmação seguem a regra de edição de resposta publicada (RF-GP-14).
- **CB-GP-11** Complemento do cidadão chega depois do veredito confirmado: o pré-veredito é refeito, o veredito confirmado perde a validade e exige nova confirmação (RF-GP-23).
- **CB-GP-12** Estado desconhecido vindo do backend (estado novo no futuro): selo neutro cinza com o texto do estado, sem quebrar a tabela.
- **CB-GP-13** Daltonismo ou impressão em preto e branco: o texto e o ícone bastam para distinguir os estados.
- **CB-GP-14** Item de denúncia anônima (sem protocolo): a tabela mostra o selo normalmente. O pré-veredito usa só o motor local.
- **CB-GP-15** Seed rodando num banco que já tem catálogo e gestor: não duplica nada, não altera senha (RF-GP-37).
- **CB-GP-16** Seed na `master` sem `GESTOR_SENHA` e sem gestor existente: o seed criaria a conta padrão de demonstração. Isso deve ser barrado no deploy da `master` (RF-GP-36).

## 9.9 Fora de escopo agora

- Edição simultânea ou colaborativa em tempo real, comentários e sugestões no estilo Google Docs.
- Tabelas, imagens, anexos e fontes dentro da minuta.
- Perfis de permissão diferentes (decisão do Kevin, 16/12).
- Ambiente `develop` na porta 81 (usuário decidiu ficar só com a `master`).
- Carga de documentos oficiais no RAG (Ana e Felipe), inclusive converter os 23 itens do catálogo.
- Painel de indicadores do Superset, minuta gerencial e plano do Daniel (RF07, RF08, PEAS, prompt injection) fora do que toca esta parte.
- Notificar o cidadão do veredito.
- Mudança de política do cidadão: continua sem "apto" ou "inapto".

## 9.10 Suposições e riscos

| ID | Suposição ou risco | Efeito | Mitigação |
|---|---|---|---|
| R-GP-01 | O RAG não tem os documentos estaduais na maioria dos caminhos. | Quase todo pré-veredito sai com flag. Pode parecer que a IA "não funciona". | Mostrar os motivos. Priorizar a carga de RESME-MT, Manual de TFD e fluxo da CET-MT. |
| R-GP-02 | IA gera pré-veredito sempre, mesmo sem base. | O gestor pode confiar demais na sugestão. | Flag em destaque, frase de confirmação, auditoria da divergência. |
| R-GP-03 | A frase "confirmo aptidão" vira rotina mecânica. | Valida sem ler. | Mostrar o resumo do que está sendo confirmado ao lado do campo. |
| R-GP-04 | Texto rico sem sanitização. | XSS no painel ou no PDF. | RNF-GP-04 e teste. |
| R-GP-05 | `VersaoRespostaProcesso` não guarda autor nem origem da edição. | Não cumpre RF-GP-10. | Exige ampliar o registro (decisão técnica do dev sênior, com migração). |
| R-GP-06 | A conversão do texto rico para PDF (fpdf2) e para WhatsApp perde formatação. | Entrega diferente da tela. | Teste de aceitação com os marcadores permitidos nos dois destinos. |
| R-GP-07 | Reaproveitar o banco de develop sob outro nome de projeto cria volumes vazios. | Perda aparente de dados. | Decidir migração dos volumes antes (P-GP-04). |
| R-GP-08 | Senha padrão do seed em ambiente público. | Acesso indevido ao painel com dados de demonstração. | RF-GP-36 e CB-GP-16. |
| R-GP-09 | Cores sem contraste adequado (amarelo e laranja em fundo branco). | Reprova AA. | Validar contraste de cada selo; texto escuro sobre fundo claro. |
| R-GP-10 | VPS com cerca de 1,4 GB livres. | Pré-veredito local (Whisper, motor local) e Streamlit competem por memória. | Rodar só a stack da `master`. Medir. |
| S-GP-01 | O usuário usa "apto/inapto" como sinônimo de Viável e Não viável. | Rótulos diferentes entre a tela e o código. | Padronizar rótulos na tela e manter o código. |
| S-GP-02 | A tela de solicitações usa o mesmo componente que a de manifestações. | Uma mudança serve às duas. | Confirmar no desenvolvimento. |
| S-GP-03 | O catálogo de 23 documentos existe fora do repositório. | A coluna "faltam" pode mudar. | Revisar a tabela 9.6 ao receber o arquivo. |

## 9.11 Critérios de aceite (dados fictícios, sem OpenAI real nos testes automáticos)

- **CA-GP-01** Na lista, um item `EM_ANALISE` aparece com selo amarelo e o texto "Em análise"; um `APROVADO`, verde com "Aprovada"; um `ENCERRADO`, cinza com "Encerrada". Cada selo tem ícone.
- **CA-GP-02** O contraste de cada selo é medido e atinge AA (4,5:1 para o texto). A legenda está visível. Com a página em escala de cinza, os estados continuam distinguíveis pelo texto.
- **CA-GP-03** Um item com última decisão `REPROVADA` aparece vermelho com "Reprovada". Um item "Não viável" mostra o segundo selo vermelho com ícone diferente do selo "Viável".
- **CA-GP-04** O gestor abre a minuta, aplica negrito e uma lista, salva, e a versão 2 aparece no histórico com o nome do gestor, a data e a origem "gestor".
- **CA-GP-05** O PDF gerado depois da edição contém o texto editado. Uma edição posterior à aprovação suspende a consulta pública até nova aprovação.
- **CA-GP-06** "Voltar ao original da IA" cria uma versão nova com o texto da versão da IA, e as versões anteriores continuam visíveis.
- **CA-GP-07** Dois gestores editam a mesma minuta; o segundo a salvar recebe aviso de conflito e nada é sobrescrito.
- **CA-GP-08** Um texto com e-mail ou promessa de atendimento é recusado na gravação com mensagem clara.
- **CA-GP-09** Uma solicitação C-01 com medicamento da RENAME e documentos no acervo recebe pré-veredito sem a flag. Com medicamento "não sei", recebe pré-veredito com a flag e o motivo (c).
- **CA-GP-10** Uma solicitação C-06 recebe pré-veredito com a flag e o motivo (a) enquanto o Manual de TFD de MT não estiver no acervo.
- **CA-GP-11** Com falha simulada da IA, o item aparece no painel com a flag e o motivo (e), e o gestor consegue decidir manualmente.
- **CA-GP-12** Com veredito Viável, o botão "Confirmar" fica desabilitado até o campo conter "confirmo aptidão". "Confirmo APTIDAO " habilita. "confirmo inaptidão" não habilita.
- **CA-GP-13** Com veredito Não viável, só "confirmo inaptidão" habilita e a justificativa é obrigatória.
- **CA-GP-14** Uma chamada direta à API sem a frase, ou com a frase do veredito oposto, retorna erro e não altera o item.
- **CA-GP-15** Depois da confirmação, a auditoria tem o usuário, a data, o veredito da IA, o veredito confirmado, a marca de flag ativa e a frase normalizada, sem texto do relato.
- **CA-GP-16** Trocar o veredito depois de digitar limpa o campo da frase.
- **CA-GP-17** Complemento recebido depois da confirmação refaz o pré-veredito e exige nova confirmação.
- **CA-GP-18** Nenhuma mensagem, PDF ou consulta pública ao cidadão contém "apto" ou "inapto" (teste existente continua passando).
- **CA-GP-19** Denúncia de teste: o relato não é enviado à OpenAI (nenhuma linha em `UsoOpenAi` para ele) e o pré-veredito sai com a flag.
- **CA-GP-20** O deploy da `master` num banco novo cria o catálogo, os 24 processos fictícios e o gestor com a senha **informada nos segredos**; num banco já semeado, não altera nada. Sem `GESTOR_SENHA`, o deploy da `master` falha antes do seed.
- **CA-GP-21** No ambiente da `master`, a lista de acervo está preenchida e uma dúvida de teste devolve resposta com fonte (pré-requisito do pré-veredito completo).

## 9.12 Perguntas em aberto (em ordem de impacto, cada uma com padrão sugerido)

1. **P-GP-01** O pré-veredito de **manifestações** também é apto e inapto? Para reclamação, sugestão e elogio isso não faz sentido, e denúncia é alegação até a apuração. **Padrão sugerido:** solicitações usam Viável e Não viável com as frases "confirmo aptidão" e "confirmo inaptidão". Manifestações usam "procedente" e "improcedente" (denúncia: "indício suficiente" e "indício insuficiente") com as frases "confirmo procedência" e "confirmo improcedência". A mesma regra de flag e de confirmação vale para ambas. Se o usuário quiser as mesmas frases para tudo, basta trocar o texto.
2. **P-GP-02** "Urgente" laranja: existe item urgente de fato? Hoje a urgência só interrompe a conversa e não vira campo. **Padrão sugerido:** não criar status novo agora. Se o usuário quiser, abrir um requisito próprio de marca "urgência declarada" no item. O laranja do mapa fica com "Aguardando complemento".
3. **P-GP-03** Quando a IA não consegue concluir, qual veredito ela escolhe? **Padrão sugerido:** `NAO_VIAVEL` com justificativa "informações insuficientes" e flag, porque nunca sugere aptidão sem base. O gestor decide.
4. **P-GP-04** Banco de develop na `master`: renomear o projeto Compose atual (mantém volumes) ou copiar o volume? **Padrão sugerido:** renomear mantendo os volumes e apagar o workflow `deploy-develop` do gatilho (ou apontá-lo para a `master`), sem copiar dados. Precisa do aval do usuário sobre o acesso SSH, a restrição do n8n e o estado da `master` na VPS.
5. **P-GP-05** Onde está o `Catalogo_documentos_SES-MT.md` (23 documentos)? **Padrão sugerido:** o usuário reenviar o arquivo. Até lá, vale a tabela 9.6 baseada no inventário.
6. **P-GP-06** A primeira versão da IA continua sendo guardada quando o gestor edita? **Padrão sugerido:** sim, como versão de origem "IA". A edição cria versões novas, nunca altera a original.
7. **P-GP-07** Limite de tamanho da minuta e quais marcadores o PDF e o WhatsApp devem preservar? **Padrão sugerido:** 20.000 caracteres; negrito, itálico, dois níveis de título e duas listas; no WhatsApp, título vira linha em negrito.

Sem pergunta, mantidos como suposição: todos os operadores podem editar e confirmar; a edição do veredito é sempre permitida; a confirmação vale por item e por versão do pré-veredito.
# Parte 10 — Replay do atendimento (mini emulação do n8n) no painel do gestor

Sufixo de IDs: `-RP`. Status: rascunho para o lead concatenar a `docs/requisitos.md`. Só requisitos; solução técnica fica com o dev sênior.

## 10.1 Pedido

Nova aba no painel do gestor. O gestor escolhe um atendimento e vê, como "gravação" em loop, os caminhos percorridos: visão geral do fluxo (nós) e passo a passo do que ocorreu, com resumo por macroetapa ("passos gerais").

## 10.2 O que existe hoje (levantamento no código)

| Fonte | O que já guarda | Serve para o replay? |
| --- | --- | --- |
| `Conversa.passo` (`modules/chatbot/conversa.ts`, Redis `chatbot:wa:conversa:<sessaoRef>`) | Só o passo atual (livre, menu, assunto, confirmar, escolher, duvida, mais, cenario, ciencia, tipo, municipio, medicamento, texto, nome, telefone, resumo, protocolo). Expira (prazo de 24 h + 24 h). | Não. É estado, não histórico. Some. |
| `EventoAuditoria` (`/painel/auditoria`, `POST /v1/auditoria/eventos`) | Etapa (RECEPCAO, EXTRACAO, CLASSIFICACAO, CONSULTA_ACERVO, VERIFICACAO_REGRAS, GERACAO_MINUTA, REVISAO_HUMANA, PUBLICACAO, CALCULO_INDICADORES), executor (SISTEMA/AGENTE/SERVIDOR), resultado, ferramenta, duração, tentativa, fontes, modelo, decisão. Referência a SOLICITACAO, MANIFESTACAO, RELATORIO ou ATENDIMENTO. | Parcial. Granularidade é de processo (macroetapa), não de nó do n8n nem de passo da conversa. Não tem ordem por turno nem nó de origem. |
| `Atendimento` | Serviço/categoria, ação, canal (PORTAL, CHATBOT, HOMOLOGACAO, ANONIMO), desfecho, data. Um registro por desfecho. | Só o resultado final. |
| `RecebimentoChatbot` | `atendimentoId`, tipo, resumo JSON, data. | Marca de recebimento. Não é trilha. |
| `Anexo` / `AcessoAnexo` | Arquivo, estado, `sessaoRef`, quem acessou. | Útil como evento "anexo recebido", sem conteúdo. |
| `UsoOpenAi` | Canal, workflow, etapa, modelo, tokens, custo, duração, sucesso. Sem texto, sem sessão ou protocolo por regra. | Não liga a atendimento (de propósito). Não pode ser ligada sem mudar a regra de privacidade. |
| Workflows `n8n/workflows/WF-01..06` | WF-01 entrada/estado/roteamento; WF-02 orientações e fontes; WF-03 solicitações CEAF e minuta; WF-04 manifestações; WF-05 integração, auditoria e revisão local; WF-06 conversa sem menu (regras, ferramenta, composição, volta às regras). | Define os nós do diagrama. Execuções do n8n não são lidas hoje. |
| `docs/dicionario-resposta.md` (RF10) | Dicionário por processo: dados extraídos, verificações, fontes, pendências, minuta, revisão. | Complementa o replay (resultado). Não é trilha de passos. |
| Painel (`frontend/app/(acesso_gestor)`) | `auditoria`, `manifestacoes/[id]`, `gestor/whatsapp`, `painel`. | Não há tela de atendimento do chat nem aba de replay. |
| Perfis | Modelo `User` sem papel (role). Todo servidor autenticado vê tudo (a ciência de denúncia já diz isso). | Não há como restringir por perfil hoje. |

Conclusão: a trilha por passo NÃO existe em banco. Precisa ser criada e gravada a partir de agora. Atendimentos antigos só terão reconstrução parcial.

## 10.3 Claro x não claro

Claro: aba nova no painel; visão do fluxo com nós; caminho percorrido; reprodução em loop; passos gerais; web e WhatsApp.
Não claro: ver 10.12 (perguntas).

## 10.4 Requisitos funcionais

- RF-RP-01 Existe aba "Replay de atendimento" no painel do gestor, acessível só a servidor autenticado.
- RF-RP-02 A aba lista atendimentos do chat (web e WhatsApp) com filtros: período, canal, fluxo (dúvida, solicitação, manifestação, denúncia, consulta), desfecho, com falha, protocolo. Paginada.
- RF-RP-03 Ao abrir um atendimento, o gestor vê o diagrama do fluxo com os nós (workflow e etapa) e o caminho percorrido destacado. Nós não percorridos aparecem esmaecidos.
- RF-RP-04 O replay reproduz os passos na ordem real, destacando um nó por vez, com controles: reproduzir, pausar, passo anterior, próximo passo, velocidade (0,5x, 1x, 2x, 4x), reiniciar, loop ligado/desligado.
- RF-RP-05 A reprodução não depende do tempo real: a velocidade 1x usa intervalo fixo por passo. A duração real de cada passo aparece como dado, não como espera.
- RF-RP-06 Painel de detalhe do passo atual: nó/etapa, macroetapa, decisão tomada (ex.: rota escolhida), ferramenta chamada, motor (regra local, modelo local ou OpenAI), resultado (concluída, falhou, nova tentativa, encaminhada, bloqueada), duração, tentativa N de M, código de erro, fontes citadas (identificador e versão).
- RF-RP-07 Linha do tempo com todos os passos, horário em America/Cuiaba, clicável: clicar salta o replay para aquele passo.
- RF-RP-08 "Passos gerais": visão resumida por macroetapa, na ordem: Entrada e consentimento; Roteamento; Coleta de dados; Consulta ao acervo/ferramentas; Resposta; Registro e protocolo; Revisão humana (quando houver). Cada macroetapa mostra status, nº de passos, tempo total e nº de falhas/novas tentativas. Expandir mostra os passos internos.
- RF-RP-09 Alternância entre as duas visões (geral e passo a passo) sem recarregar nem perder a posição do replay.
- RF-RP-10 Eventos de falha, nova tentativa, contingência (motor local no lugar da OpenAI) e bloqueio aparecem com marca visual e texto (não só cor).
- RF-RP-11 Do replay há links para o protocolo (`/manifestacoes/[id]`) e para os eventos da auditoria do mesmo atendimento, sem repetir o conteúdo desses telas.
- RF-RP-12 Atendimentos web e WhatsApp usam a mesma tela e o mesmo diagrama. O canal aparece como rótulo. Nós exclusivos de um canal só aparecem nele.
- RF-RP-13 A conversa (texto do cidadão e da resposta) pode ser exibida ao lado do passo, apenas conforme 10.6 (privacidade). Quando oculta, mostra "conteúdo protegido".
- RF-RP-14 Atendimento sem trilha (anterior à entrega) mostra aviso "sem trilha detalhada" e, se possível, uma reconstrução marcada como "reconstruída, incompleta" a partir de `Atendimento`, `RecebimentoChatbot`, `EventoAuditoria` e `Anexo`.
- RF-RP-15 A trilha é gravada a cada passo, por todos os caminhos do chat (web, WhatsApp, contingência sem n8n, WF-01 a WF-06), sem alterar a resposta ao cidadão.
- RF-RP-16 Falha ao gravar a trilha NÃO impede nem atrasa a resposta ao cidadão. A falha é registrada e vira alerta técnico.
- RF-RP-17 O sistema registra quem abriu o replay de cada atendimento (servidor, data), sem conteúdo, no mesmo padrão de `AcessoAnexo`.
- RF-RP-18 Exportar o replay (PDF ou JSON) está fora do escopo inicial (ver 10.9).

## 10.5 Trilha de eventos — o que registrar por passo (modelo de dados mínimo proposto)

Fonte única nova: tabela de eventos de passo, uma linha por passo. Reaproveita `EventoAuditoria` como visão de macroetapa; NÃO duplica.

Campos mínimos (nomes sugeridos):

| Campo | Conteúdo |
| --- | --- |
| id, chave (idempotência) | UUID; chave única para reenvio do n8n não duplicar (mesmo padrão de `EventoAuditoria.chave`). |
| atendimentoRef | Identificador da conversa (hash/UUID de `sessaoRef`). Nunca o telefone. |
| sequencia | Inteiro crescente por atendimento. Define a ordem. |
| ocorridoEm, duracaoMs | Instante e duração. |
| canal | WEB ou WHATSAPP. |
| origem | Workflow (WF-01..06) ou `BACKEND` (contingência). |
| no | Nome estável do nó/etapa (código, não rótulo). Ex.: `ESCOLHER_ESPECIALISTA`. |
| macroetapa | Uma das macroetapas de RF-RP-08. |
| passoConversa | Valor de `Conversa.passo` antes e depois (transição). |
| decisao | Código da decisão/rota (ex.: `RISCO_A_VIDA`, `EMERGENCIA`, `ESPECIALISTA=WF-03`). Só códigos. |
| ferramenta | Código da ferramenta chamada, se houver. |
| motor | `REGRA`, `LOCAL` ou `OPENAI`. |
| resultado | Mesmo vocabulário de `EventoAuditoria.resultado`. |
| tentativa, codigoErro | Como no padrão atual. |
| fontes | Documento + versão (sem trecho). |
| referencias | `processoId`/protocolo, `anexoId` quando houver (ids, sem conteúdo). |
| sigilo | Marca do passo: NORMAL ou DENUNCIA. |

Regras de conteúdo da trilha: só códigos, ids e números. Nada de texto livre do cidadão, telefone, nome, endereço, relato, transcrição, prompt, resposta da OpenAI, cabeçalho ou token. Quem quiser ver o texto, vê pela conversa/protocolo sob as regras já existentes.

- RF-RP-19 O modelo permite ligar `UsoOpenAi` ao passo apenas por contagem/agregado (tokens, custo, modelo), sem gravar sessão em `UsoOpenAi`. Decisão em aberto (P-RP-05).

## 10.6 Regras de negócio e privacidade (LGPD)

- RN-RP-01 Telefone nunca aparece completo no replay. Máscara fixa (ex.: `(65) 9****-1234`) ou apenas hash curto. O replay não exibe nome.
- RN-RP-02 Fluxo de denúncia: o replay mostra a estrutura (nós, decisões em código, tempos, resultados), mas NÃO mostra relato, áudio, transcrição, anexos nem resumo, para nenhum perfil nesta versão. Mostra "conteúdo de denúncia protegido".
- RN-RP-03 Relato de denúncia nunca vai à OpenAI. O replay deve deixar visível o motor `LOCAL`/`REGRA` nesses passos, e qualquer passo de denúncia com motor `OPENAI` é erro grave (alerta, ver CB-RP-06).
- RN-RP-04 Áudio, imagem e vídeo nunca são tocados ou exibidos no replay. Aparece só o evento "anexo recebido" (tipo, estado, tamanho) e, se o gestor tiver permissão, link para a tela de anexos já existente (que registra `AcessoAnexo`).
- RN-RP-05 Texto do cidadão e da resposta, em fluxos que não são denúncia, só aparece se o gestor tiver permissão de ver conversa (P-RP-02). Padrão sugerido: oculto por padrão, exibir só ao clicar "mostrar conteúdo", registrando o acesso.
- RN-RP-06 Nenhum segredo, token, `Idempotency-Key`, URL interna, chave da OpenAI, cabeçalho ou payload bruto do n8n pode ser gravado na trilha ou exibido.
- RN-RP-07 Mensagem de erro exibida é o código (`codigoErro`) mais descrição genérica, nunca a mensagem bruta de exceção.
- RN-RP-08 Permissão: hoje não há papéis. Padrão sugerido: enquanto não houver papéis, o replay segue o mesmo acesso do painel (servidor autenticado), com conteúdo de denúncia sempre oculto (RN-RP-02) e acesso registrado (RF-RP-17). Se papéis forem criados, replay com conteúdo exige papel específico.
- RN-RP-09 Retenção da trilha: padrão sugerido 12 meses, e depois apagar. Trilha de atendimento com processo aberto vive até 90 dias após decisão, no mínimo, igual aos anexos. O que for mais longo prevalece. Apagar um atendimento apaga a trilha dele.
- RN-RP-10 A trilha é imutável: sem edição nem exclusão pelo painel (só pela rotina de retenção).
- RN-RP-11 Cada passo tem uma única fonte de verdade. Eventos de macroetapa continuam em `EventoAuditoria`; o replay não grava de novo o que a auditoria já grava, e sim liga os dois pelo identificador do atendimento/processo.
- RN-RP-12 O replay não altera o atendimento. Não reenvia mensagem, não chama ferramenta, não chama OpenAI e não executa o n8n. "Emulação" é só visual.
- RN-RP-13 O diagrama deriva da definição versionada dos workflows. Cada evento guarda a versão do fluxo. Se o fluxo mudar depois, o replay antigo usa a versão gravada; nó inexistente na versão atual aparece como "nó removido" sem quebrar a tela.
- RN-RP-14 Consentimento: se o cidadão não concordou (ciência = Não concordo), a trilha guarda só passos técnicos mínimos, sem dados coletados, igual ao que já é guardado hoje.

## 10.7 Requisitos não funcionais

- RNF-RP-01 Desempenho: abrir replay de atendimento com até 200 passos em até 2 s (p95). Lista paginada com até 50 itens, resposta em até 1,5 s (p95) com 1 milhão de eventos.
- RNF-RP-02 Gravação da trilha adiciona no máximo 50 ms (p95) ao turno do cidadão, e roda sem bloquear a resposta (RF-RP-16).
- RNF-RP-03 Volume: dimensionar para 1.000 atendimentos/dia e média de 25 passos (25 mil linhas/dia, ~9 milhões/ano). Índices por atendimento+sequência e por data.
- RNF-RP-04 Acessibilidade (WCAG 2.1 AA): controles por teclado, foco visível, rótulos para leitor de tela, alternativa textual do diagrama (a linha do tempo), respeito a "reduzir movimento" (replay inicia pausado), sem depender só de cor.
- RNF-RP-05 Segurança: rota do painel exige JWT; resposta com `Cache-Control: no-store`; nenhuma rota pública para ler trilha. Gravação pelo n8n usa o mesmo `ChatbotGuard` da auditoria.
- RNF-RP-06 Compatibilidade: navegadores atuais do painel (Chrome, Edge, Firefox, Safari), telas a partir de 1280 px; em tela menor, a linha do tempo substitui o diagrama.
- RNF-RP-07 Teste: cada fluxo (dúvida, solicitação, manifestação, denúncia, consulta, contingência) tem teste automatizado que confere a sequência de eventos esperada e ausência de dados pessoais na trilha.
- RNF-RP-08 Em português, com datas em America/Cuiaba, igual ao restante do painel.

## 10.8 Casos de borda e cenários de erro

- CB-RP-01 Atendimento em andamento (sem desfecho): replay mostra até o último passo, com marca "em andamento", e permite atualizar.
- CB-RP-02 Coleta expirada (prazo de 24 h) ou abandonada: passo final "expirada/abandonada", sem protocolo.
- CB-RP-03 Atendimento antigo sem trilha: ver RF-RP-14.
- CB-RP-04 Eventos fora de ordem ou duplicados (n8n reenvia, `Idempotency-Key`): a chave única evita duplicidade; a ordem vem de `sequencia`, não do horário.
- CB-RP-05 Lacuna na sequência (evento perdido): replay mostra "passo não registrado" no lugar, sem inventar.
- CB-RP-06 Passo de denúncia com motor OPENAI: tela mostra alerta de violação; gera alerta técnico. Não exibe conteúdo.
- CB-RP-07 Conversa com mudança de assunto no meio (ex.: dúvida vira solicitação, ou vira denúncia): diagrama mostra a bifurcação; a partir do ponto em que vira denúncia, aplica-se RN-RP-02 a todos os passos seguintes (e ao próprio passo de virada).
- CB-RP-08 Risco à vida ou emergência: caminho especial destacado; o texto de acolhimento não é exibido por ser conteúdo; mostra só o código da decisão.
- CB-RP-09 n8n indisponível, contingência pelo backend: passos marcados com origem `BACKEND` e rótulo "contingência".
- CB-RP-10 Falha de ferramenta com nova tentativa: cada tentativa vira um passo, com "tentativa N de M".
- CB-RP-11 Atendimento muito longo (mais de 500 passos): carregamento paginado/por trechos, sem travar o navegador.
- CB-RP-12 Atendimento com anexo apagado (retenção ou exclusão): evento permanece, mostra "arquivo excluído".
- CB-RP-13 Mesmo número de WhatsApp em várias conversas: cada conversa é um atendimento separado; a lista não junta por telefone.
- CB-RP-14 Servidor tenta abrir atendimento inexistente ou já apagado: mensagem genérica 404, sem revelar existência.
- CB-RP-15 Sessão do gestor expira durante o replay: replay para e pede login, sem manter dados em tela.
- CB-RP-16 Fluxo alterado depois da gravação: ver RN-RP-13.
- CB-RP-17 Relógios diferentes entre n8n e backend: tempo exibido usa o horário do backend ao receber; `sequencia` manda.
- CB-RP-18 Mensagem não textual (áudio, imagem) no meio do fluxo: passos de mídia aparecem sem conteúdo (RN-RP-04).

## 10.9 Fora de escopo (agora)

- Reexecutar o atendimento de verdade, simular com dados novos ou editar o fluxo pelo painel.
- Editor visual de workflow (isto não é o editor do n8n).
- Exportar o replay (PDF/vídeo/JSON) e compartilhar link externo.
- Ver conteúdo de denúncia, áudio ou anexos dentro do replay.
- Papéis e permissões novos (só se decidido em P-RP-02).
- Reconstrução fiel de atendimentos antigos.
- Leitura direta das execuções internas do n8n (banco do n8n).
- Alertas em tempo real; replay ao vivo de atendimento em curso (só atualizar manualmente).
- Métricas de custo por atendimento.

## 10.10 Integração sem duplicar

- Auditoria (`EventoAuditoria`): continua sendo o registro por macroetapa/processo. O replay lê as macroetapas de lá e liga pelo atendimento/processo; os passos finos ficam só na nova trilha. Vocabulário de etapa, resultado, executor e ferramenta é reaproveitado (um só catálogo).
- Dicionário de resposta (RF10): o replay mostra, no passo "Resposta/Revisão", link para o dicionário do processo (`GET /painel/itens/:id`), sem copiar dados extraídos, verificações nem minuta.
- `UsoOpenAi`: continua sem ligação a sessão. Se o replay mostrar tokens/custo, vem por agregação sem gravar a sessão em `UsoOpenAi` (P-RP-05).
- `Anexo`/`AcessoAnexo`: replay só aponta; a tela de anexos mantém o controle de acesso.
- Painel: reaproveitar os componentes da tela de auditoria (filtros, paginação) e o padrão de links de `referencia`.

## 10.11 Suposições e riscos

Suposições:
- S-RP-01 O gestor quer entender e auditar o fluxo, não depurar tecnicamente o n8n.
- S-RP-02 Há eventos hoje só para macroetapas; passos finos serão criados.
- S-RP-03 Os nós do diagrama vêm dos workflows `WF-01` a `WF-06` e dos passos de `Conversa.passo`.
- S-RP-04 Todo servidor autenticado já pode ver todo o painel (sem papéis).
- S-RP-05 A trilha só vale a partir do deploy; antes disso, só reconstrução parcial.

Riscos:
- R-RP-01 (alto) Vazamento de dado pessoal na trilha por campo livre. Mitigação: esquema estrito só com códigos (como `EventoDto` já faz) e teste automático.
- R-RP-02 (alto) Denúncia exposta a todo servidor (já há sigilo parcial). Mitigação: RN-RP-02.
- R-RP-03 (médio) Mudar um workflow no n8n sem atualizar o mapa de nós quebra o diagrama. Mitigação: versão do fluxo no evento e teste que compara nós.
- R-RP-04 (médio) Gravar passo a passo atrasa o turno. Mitigação: RNF-RP-02, gravação sem bloquear.
- R-RP-05 (médio) Crescimento da tabela. Mitigação: retenção e índices (RN-RP-09, RNF-RP-03).
- R-RP-06 (médio) Expectativa de "emulação do n8n" maior que a entrega (é visualização, não execução). Alinhar com o usuário.
- R-RP-07 (baixo) Conflito de ordenação com eventos duplicados do n8n. Mitigação: CB-RP-04.
- R-RP-08 (médio) Duplicidade com `EventoAuditoria` se os dois crescerem separados. Mitigação: RN-RP-11 e catálogo único.

## 10.12 Perguntas em aberto (máx. 7, por impacto) com padrão sugerido

1. P-RP-01 Quem pode ver o replay e, dentro dele, o texto da conversa? Padrão: qualquer servidor autenticado vê o replay estrutural; texto só ao clicar "mostrar", com registro; denúncia nunca.
2. P-RP-02 Criar papel (ex.: "ouvidoria") para ver conteúdo de denúncia no replay? Padrão: não nesta versão.
3. P-RP-03 O replay mostra o texto do cidadão e das respostas ou só a estrutura? Padrão: só estrutura por padrão; texto sob clique, fora de denúncia.
4. P-RP-04 Retenção da trilha? Padrão: 12 meses, ou 90 dias após a decisão do processo, o que for maior.
5. P-RP-05 Mostrar tokens/custo por atendimento? Padrão: não agora; só motor e modelo.
6. P-RP-06 Atendimentos antigos: reconstruir parcialmente ou só avisar? Padrão: avisar e reconstruir o mínimo (canal, serviço, desfecho, macroetapas da auditoria).
7. P-RP-07 "Emulação" = visualização animada do que já aconteceu (padrão) ou também simular "e se" com outra entrada? Padrão: só visualização.

## 10.13 Esforço estimado (ordem de grandeza, 1 dev sênior)

| Item | Estimativa |
| --- | --- |
| Modelo de dados, migração, endpoint de gravação idempotente, retenção | 2 a 3 dias |
| Instrumentar WF-01..06 e contingência do backend (nós, decisões, motor) | 3 a 5 dias |
| API de listagem e detalhe, com regras de sigilo, máscara e registro de acesso | 2 a 3 dias |
| Mapa de nós versionado dos workflows e diagrama com destaque | 3 a 4 dias |
| Player (play, pausa, velocidade, loop), linha do tempo, passos gerais | 3 a 4 dias |
| Reconstrução de antigos (opcional) | 1 a 2 dias |
| Testes (por fluxo, privacidade, acessibilidade) e documentação | 3 a 4 dias |
| Total | 17 a 25 dias úteis (cerca de 3 a 5 semanas); sem reconstrução e sem texto da conversa, cerca de 14 a 20 dias |

Sugestão de entrega em fases: (1) trilha e privacidade; (2) linha do tempo e passos gerais; (3) diagrama e player em loop.

## 10.14 Critérios de aceite (resumo testável)

- CA-RP-01 Atendimento de dúvida pelo WhatsApp e outro pela web mostram o mesmo diagrama, com o caminho de cada um destacado (RF-RP-03, RF-RP-12).
- CA-RP-02 O replay percorre todos os passos na ordem de `sequencia`, volta ao início com loop ligado e para no fim com loop desligado (RF-RP-04).
- CA-RP-03 Em atendimento de denúncia, nenhum texto de relato, áudio, transcrição ou anexo aparece na tela nem na resposta da API (RN-RP-02, RN-RP-04).
- CA-RP-04 Nenhum telefone completo, nome, token ou chave aparece na tela nem na API (RN-RP-01, RN-RP-06).
- CA-RP-05 Abrir o replay gera um registro de acesso com servidor e data, sem conteúdo (RF-RP-17).
- CA-RP-06 Derrubar a gravação da trilha não impede a resposta ao cidadão (RF-RP-16).
- CA-RP-07 Atendimento antigo sem trilha mostra o aviso e não gera erro (RF-RP-14).
- CA-RP-08 Reenviar o mesmo evento duas vezes não duplica o passo (CB-RP-04).
- CA-RP-09 "Passos gerais" soma os mesmos passos e tempos da linha do tempo (RF-RP-08).
- CA-RP-10 Todos os controles operam por teclado e o replay inicia pausado com "reduzir movimento" ativo (RNF-RP-04).

> **Correção (decisão do usuário, 18/12/2026):** a consulta por protocolo devolve a situação mais o texto da resposta aprovada, só por número de protocolo. Prevalece sobre RF-ST-13 e CA-ST-15.
# Parte 11: CPF nos fluxos identificados e aba LGPD de apagamento (18/12/2026)

Sufixo de IDs: `-CP`. Status: rascunho para o lead concatenar a `docs/requisitos.md`. Só requisitos; solução técnica detalhada fica com o dev sênior. Dados do projeto são fictícios (`docs/ficha-contexto.md`); o texto vale para o dia em que houver dado real.

## 11.1 Pedido

- (a) Todo fluxo NÃO anônimo passa a pedir o CPF: solicitação, manifestação identificada, consulta/complemento, WhatsApp e chat web (Streamlit).
- (b) Nova aba "LGPD" no painel do gestor para APAGAR tudo de um CPF.
- (c) O que não puder ser apagado deve ficar ANÔNIMO depois do pedido de apagamento.

## 11.2 Claro x não claro

Claro: onde entra o CPF; existe aba nova; apagar o que der e anonimizar o resto.
Não claro (ver 11.14): quem pode usar a aba, como se confirma que o solicitante é o titular, prazo de retenção, e se CPF vale para consulta.

## 11.3 O que existe hoje (levantamento no código e nos docs)

Decisão anterior que esta parte REVERTE: `docs/requisitos.md` seção 6 e a Parte 2 diziam "não coletar CPF". O backlog (P-21, linha 248) diz "a triagem não pede CPF". Esta parte substitui isso só para o identificador do titular, não para documentos nem Cartão SUS.

| Onde | Dado pessoal hoje | Observação |
| --- | --- | --- |
| `operacao.ConteudoProcesso` | `contatoNome`, `contatoTelefone`, `relato`, `medicamento`, `municipio`, `resultadoTriagem`, `vereditoJustificativa`, `vereditoAnalise`, `textoResposta`, JSON de classificação e encaminhamentos | Texto livre pode ter nome, CID, endereço (mascaramento só cobre e-mail e número com 7 dígitos ou mais). |
| `operacao.Processo` | `protocolo`, `municipioIbge`, datas, situação | Sem nome. Protocolo identifica indiretamente. |
| `operacao.VersaoRespostaProcesso` | `conteudo` (minuta), `dicionario`, `justificativa` | Minuta pode repetir nome e dados. Versão publicada já pode ter ido ao cidadão. |
| `operacao.PendenciaProcesso` | `orientacao`, `complemento` | Texto livre. |
| `operacao.Anexo` | arquivo em volume `anexos_data` (`chaveArquivo`), `textoExtraido` (OCR e transcrição), `detalhe`, `sessaoRef` | `excluidoEm` e `motivoExclusao` já existem. |
| `operacao.AcessoAnexo` | `usuarioRef` (servidor), `anexoId` | Não guarda conteúdo. Dado do servidor, não do titular. |
| `operacao.Atendimento`, `MovimentacaoProcesso` | canal, ação, desfecho, situação, setor, `motivo` (texto) | `motivo` pode ter texto livre. |
| `operacao.RecebimentoChatbot` | `resumo` JSON | Verificar o que o resumo carrega. |
| `operacao.EventoAuditoria` | `detalhe`, `fontes`, `decisao` (JSON) | Regra atual: não guarda dado pessoal. Confirmar por varredura. |
| `operacao.EntregaWhatsapp` | processo, versão, estado | "Nunca guarda texto nem número". Sem PII direta. |
| `operacao.UsoOpenAi` | custo e tokens | Sem PII por regra. Fora do apagamento. |
| `operacao.RelatorioGerencial` | `pacote`, `versoes` JSON | Agregado. Verificar se cita protocolo ou texto. |
| Schema `chatbot_hml` (n8n/schema.sql) | `chat_sessions.state` (JSON da conversa), `processed_messages.response`, `atendimentos.envelope`, `minutas.dossie`, `manifestacoes.dossie`, `api_outbox.payload` | Aqui está a maior parte do texto livre e do telefone. Fácil de esquecer. |
| Redis | `chatbot:wa:conversa:<sessaoRef>`, `chatbot:wa:trava:*`, `chatbot:wa:registrado:*`, janela de 24 h do WhatsApp | Telefone e passo da conversa. Expira, mas deve ser apagado no pedido. |
| n8n (execuções) | Entradas e saídas dos nós, com texto e telefone | Retenção e poda das execuções precisam ser verificadas. |
| Logs (backend, n8n, proxy) | Pode haver telefone e trecho de mensagem | Verificar. Regra nova: CPF nunca em log. |
| Trilha de replay (Parte 10) | Por regra, sem texto, nome, telefone | Continua assim; CPF também fica fora. |
| Views `analitico.*` (Superset) | Agregados por semana, município, serviço | Sem PII. Dependem de `Processo` e `Atendimento`, que ficam. |
| Backup e réplica do Postgres | Cópia de tudo | Ver RN-CP-14. |

Já existe: mascaramento antes da OpenAI (`mascarar.ts`, WF-01), relato de denúncia não vai à OpenAI, anexo com exclusão lógica e `AcessoAnexo`, auditoria sem dado pessoal, Base Normativa LGPD no acervo (DOC-24, DOC-27, DOC-28).
Não existe: campo CPF, máscara de CPF na UI, mecanismo de apagamento por titular, aba LGPD, hash de busca.

## 11.4 Base legal e normas a respeitar

- LGPD art. 18 (direitos do titular: eliminação de dados tratados com consentimento, anonimização, informação sobre o tratamento).
- LGPD art. 16 (conservação autorizada: obrigação legal ou regulatória do controlador; estudo por órgão de pesquisa com anonimização; uso exclusivo do controlador com dados anonimizados).
- LGPD art. 6, III (necessidade): só pedir CPF se houver finalidade; usar o mínimo.
- LGPD art. 11 (dado de saúde é sensível): o relato de saúde exige cuidado maior.
- Lei 13.460/2017 (usuário do serviço público; ouvidoria; identificação do manifestante, com proteção da identidade quando pedido).
- LAI art. 31 (informação pessoal: acesso restrito, 100 anos) e guia ANPD/CGU (DOC-27).
- Denúncia e sigilo: identidade do denunciante é protegida (Parte 4, seção 35).
- Ponto a validar com o encarregado (DPO) da SES-MT: quais registros a SES é obrigada a guardar (prontuário, processo administrativo, ouvidoria). Isto decide a lista "anonimizar x apagar" (ver 11.14, pergunta 1).

## 11.5 Requisitos funcionais: coleta do CPF

- RF-CP-01 Todo fluxo identificado pede o CPF antes de registrar solicitação, manifestação identificada ou consulta/complemento: WhatsApp, chat web Streamlit e portal web (formulários, se houver).
- RF-CP-02 Fluxos anônimos (denúncia anônima, manifestação anônima, dúvida sem registro) NÃO pedem CPF. O cidadão que escolheu anonimato nunca recebe o pedido.
- RF-CP-03 O pedido é uma mensagem curta, com a finalidade em uma frase (ex.: "Para identificar seu pedido e permitir a consulta depois, informe seu CPF, só números. Você pode pedir a exclusão dos seus dados a qualquer momento.") e a opção "prefiro não informar".
- RF-CP-04 Validação: 11 dígitos, dígitos verificadores corretos, rejeita sequência repetida (000...0 a 999...9). Aceita com ou sem pontos e traço; normaliza para só dígitos.
- RF-CP-05 CPF inválido: o bot diz que não conferiu e pede de novo. Até 3 tentativas por pedido. Na 3ª, oferece (i) seguir sem CPF, conforme RN-CP-03, ou (ii) voltar ao menu.
- RF-CP-06 O bot nunca repete o CPF completo na conversa. Na confirmação mostra só `***.456.789-**` (máscara do meio) ou os 3 últimos dígitos.
- RF-CP-07 Quem informa: o próprio titular, ou o responsável legal em nome de menor ou incapaz, ou terceiro que pede em nome de outra pessoa. O CPF pedido é o do TITULAR do pedido (quem recebe o atendimento). O bot pergunta "O pedido é para você?"; se não, pede o CPF da pessoa atendida. O contato (nome e telefone) continua sendo de quem fala.
- RF-CP-08 Consulta e complemento de pedido existente: pedem o protocolo e o CPF; só mostram o andamento se o CPF bater com o do pedido (ver RN-CP-06). Resposta de erro idêntica para "protocolo inexistente" e "CPF não confere" (sem revelar qual).
- RF-CP-09 O CPF entra no contrato do chatbot com o backend (webhook de solicitação/manifestação) em campo próprio, sem passar por `relato` nem por texto livre.
- RF-CP-10 Se o cidadão digitar CPF em campo de texto livre (relato, medicamento), o mascaramento do WF-01 passa a cobrir padrão de CPF (11 dígitos, com ou sem pontuação) antes de qualquer envio à OpenAI e antes de gravar o texto.
- RF-CP-11 O CPF informado em uma conversa pode ser reaproveitado na mesma sessão (não pedir de novo a cada fluxo), até a sessão expirar.
- RF-CP-12 Cada pedido grava junto o fato de o CPF ter sido informado (sim, recusado, não se aplica), para estatística sem o número.

## 11.6 Requisitos funcionais: armazenamento do CPF

- RF-CP-20 O CPF fica em tabela própria de titulares (nome de trabalho `Titular`), separada do conteúdo do processo. O processo guarda só a referência (`titularRef`) e nunca o CPF em coluna do próprio processo.
- RF-CP-21 Cifra em repouso, com chave de serviço fora do banco (variável de ambiente ou cofre, como os demais segredos do `env.schema.ts`). Suporta troca de chave (campo de versão da chave).
- RF-CP-22 Hash determinístico para busca: HMAC-SHA-256 do CPF normalizado com um segredo ("pepper") separado da chave de cifra. É a única forma de achar um titular. Índice único no hash.
- RF-CP-23 Nunca em log (backend, n8n, proxy, Streamlit), nunca na OpenAI, nunca na trilha de replay, nunca em `EventoAuditoria`, nunca em `UsoOpenAi`, nunca em URL ou query string, nunca em `chatbot_hml.*` em claro. No n8n, o CPF só circula no corpo da chamada ao backend e é descartado do estado da sessão depois de enviado (a sessão guarda no máximo a referência).
- RF-CP-24 Máscara na UI do painel: `***.456.789-**` por padrão. Mostrar completo só em ação explícita, com registro de acesso (quem, quando, sem o CPF) e só para o perfil permitido (ver pergunta 3).
- RF-CP-25 CPF não vai em exportação, relatório, view do Superset nem resposta da API de replay.
- RF-CP-26 O telefone também passa a ser tratado como dado de apagamento ligado ao titular (ver 11.9), pois é a ponte entre WhatsApp e CPF.

## 11.7 Requisitos funcionais: aba LGPD

- RF-CP-30 Nova aba "LGPD" no painel do gestor. Acesso só a servidor autenticado com perfil autorizado. O modelo `User` não tem perfil hoje (Parte 10, 10.2); definir como será (pergunta 3).
- RF-CP-31 Busca: o gestor digita o CPF. O sistema valida, calcula o hash e procura. Resposta de "nada encontrado" sem erro técnico. A tela não exibe CPF em claro depois da busca (só máscara).
- RF-CP-32 Pré-visualização antes de apagar. Para o titular achado, mostrar por tabela/entidade: quantidade de registros, o que será APAGADO, o que será ANONIMIZADO e a base legal da retenção de cada item anonimizado (ex.: "ouvidoria, prazo de guarda do processo, Lei 13.460"). Sem exibir o conteúdo dos textos.
- RF-CP-33 Lista de processos do titular (protocolo, situação, serviço, data), para o gestor ver o efeito. Mostra aviso quando houver processo em análise ou durante complementação (ver 11.12).
- RF-CP-34 Confirmação forte: o gestor digita o CPF de novo (ou a frase "APAGAR" mais os 4 últimos dígitos) e informa o motivo/origem do pedido (titular pediu por ofício, e-mail, balcão; número do protocolo do pedido de LGPD). Sem isso o botão não habilita.
- RF-CP-35 Execução: ao confirmar, cria um "pedido de apagamento" com identificador próprio. A execução é única, atômica por titular (tudo ou nada no Postgres) e devolve o relatório. As partes fora do Postgres (Redis, arquivos, n8n, logs) têm status próprio e repetição segura.
- RF-CP-36 Auditoria: registrar o pedido (quem pediu, quando, hash truncado ou referência do titular, quantidades por entidade, resultado) SEM CPF, SEM nome, SEM telefone. A referência de auditoria nunca permite voltar ao CPF.
- RF-CP-37 Relatório de conclusão exportável (PDF ou CSV) sem PII: identificador do pedido, data, executor, quantidades apagadas e anonimizadas por entidade, itens retidos com base legal, status de cada sistema externo (Redis, arquivos, n8n, backup), declaração de prazo para expirar o backup.
- RF-CP-38 Lista de pedidos de apagamento já feitos (data, executor, status, quantidades), sem CPF. Permite reexportar o relatório.
- RF-CP-39 Prazo: mostrar na tela a data limite para atender o pedido (padrão: 15 dias a contar do pedido do titular, informado no campo "data do pedido"), e destacar atrasos.
- RF-CP-40 Após o apagamento, uma nova busca pelo mesmo CPF informa "sem dados" e o titular deixa de ser localizável (RN-CP-09).
- RF-CP-41 Opcional (Could): comunicar ao titular a conclusão. Fora do escopo se o contato for apagado (ver pergunta 6).

## 11.8 Regras de negócio

- RN-CP-01 CPF é pedido só nos fluxos identificados; é opcional ou obrigatório conforme a decisão da pergunta 2. Padrão: obrigatório para solicitação (CEAF) e para consulta/complemento; opcional (com recusa permitida) para manifestação identificada.
- RN-CP-02 Finalidade única do CPF: identificar o titular para consulta, complemento e apagamento. Não usar para outra coisa (nada de cruzar com base externa) sem novo requisito.
- RN-CP-03 Recusa de CPF: se for opcional, segue sem CPF e o pedido fica "sem titular identificável por CPF"; nesse caso o apagamento só é possível por protocolo (ver CB-CP-06). Se for obrigatório, o fluxo não conclui e o bot diz como seguir como anônimo.
- RN-CP-04 Um CPF pode ter vários processos, vários telefones e vários canais. O apagamento é por titular e alcança todos.
- RN-CP-05 Um telefone pode estar ligado a vários CPFs (família). O apagamento de um CPF NÃO apaga dados dos outros (ver CB-CP-02).
- RN-CP-06 Consulta por protocolo exige CPF que bata com o titular do processo (decisão anterior de consulta só por protocolo, RF-64 da Parte 5, é alterada nos fluxos identificados). Processos antigos sem CPF continuam consultáveis só por protocolo.
- RN-CP-07 O que fica ANONIMIZADO por padrão (retenção para auditoria e estatística, LGPD art. 16, II e IV, a confirmar com o DPO): protocolo (ou substituição por identificador interno, ver pergunta 4), datas de abertura e encerramento, situação, setor, movimentações (sem `motivo` livre), decisão do revisor (sem justificativa livre), serviço/categoria, município IBGE (ver pergunta 5), canal, desfecho, eventos de auditoria, `UsoOpenAi`, estado da entrega do WhatsApp (sem vínculo), contagem e tipo de anexo (sem arquivo).
- RN-CP-08 O que é APAGADO ou SUBSTITUÍDO por marcador fixo (ex.: "[removido a pedido do titular]"): CPF, nome, telefone, e-mail, `relato`, `medicamento`, `resultadoTriagem`, justificativas e análises em texto livre, `textoResposta`, `conteudo` e `dicionario` das minutas, `complemento` e `orientacao` das pendências, arquivos de anexo, `textoExtraido` (OCR e transcrição), `detalhe` de anexo, estados de conversa (`chat_sessions`, `processed_messages`, `atendimentos.envelope`, `minutas.dossie`, `manifestacoes.dossie`, `api_outbox.payload`), chaves do Redis, execuções do n8n que citem o titular.
- RN-CP-09 Anonimização é irreversível: some o `titularRef`, o hash e o texto cifrado do CPF; o registro do titular é apagado. Fica uma "lápide" sem o CPF, só com o identificador do pedido de apagamento e a data, para provar que foi feito e para impedir que um backup restaurado reintroduza o dado (ver RN-CP-14). A lápide guarda o hash do CPF só se o DPO aprovar (pergunta 8); padrão: guarda, com pepper distinto, apenas para reaplicar o apagamento depois de restaurar backup.
- RN-CP-10 Denúncia sigilosa: o denunciante identificado tem identidade protegida; o apagamento tem precedência na identificação (nome, telefone, CPF), mas o conteúdo da denúncia que não identifica ninguém pode ficar anonimizado se houver dever de apuração. O relato em si é apagado se identificar o denunciante ou o denunciado. Decisão final do DPO e da ouvidoria (pergunta 1).
- RN-CP-11 Minuta já publicada e já enviada ao cidadão: o texto é substituído no sistema. A cópia que o cidadão recebeu não pode ser recolhida, e o relatório diz isso.
- RN-CP-12 Processo com dever de guarda por obrigação legal (ex.: processo administrativo da CEAF em curso) NÃO é apagado; é anonimizado nos campos de identificação e o relatório cita a base. Se o DPO disser que o processo inteiro deve ficar identificado até um prazo, o pedido registra "retenção até DD/MM/AAAA" e a anonimização é agendada (pergunta 1).
- RN-CP-13 O apagamento não altera o histórico de revisões e decisões nem as métricas já calculadas. Superset continua somando os processos anonimizados.
- RN-CP-14 Backup e réplica: o apagamento só vale nos dados vivos no ato. Cópias de backup expiram na rotina normal (padrão: prazo máximo de retenção do backup informado no relatório). Ao restaurar backup, o procedimento reaplica os apagamentos registrados na lápide antes de abrir o sistema ao uso.
- RN-CP-15 Idempotência: repetir o mesmo pedido (mesmo CPF) não duplica nem falha; devolve o relatório existente ou "nada a apagar". Cada etapa externa tem status e pode ser reexecutada sem efeito colateral.
- RN-CP-16 Concorrência: durante o apagamento, o titular fica "em apagamento" e novas gravações com esse CPF são recusadas ou esperam. Um complemento, registro de manifestação ou resposta publicada que entre no meio não pode recriar dado depois do apagamento (ver CB-CP-04).
- RN-CP-17 Só uma pessoa autorizada executa. Quem executa não pode ser quem abre o pedido, se houver mais de um servidor com perfil (dupla conferência, Could; pergunta 3).
- RN-CP-18 O pedido de apagamento é sempre feito por servidor na aba. O titular não apaga sozinho pelo bot neste recorte (ver fora de escopo), mas o bot informa como pedir (canal oficial).

## 11.9 Telefone e sessão

- RF-CP-50 O telefone é identificador indireto. No Postgres, ao apagar o titular, `contatoTelefone` e `contatoNome` do processo viram marcador. Chaves de Redis e estados `chatbot_hml` ligados ao telefone ou à `sessaoRef` dos processos do titular são apagados.
- RF-CP-51 O vínculo telefone x titular existe só em registros de titular e de sessão; não há tabela de "telefone sozinho". Se hoje a `sessaoRef` for derivada do telefone, o dev avalia (risco R-CP-06).

## 11.10 Requisitos não funcionais

- RNF-CP-01 Segurança: chave de cifra e pepper em segredos separados; troca de chave sem perda; acesso ao CPF cifrado só por um serviço do backend.
- RNF-CP-02 Desempenho: busca por CPF em até 1 s e pré-visualização em até 5 s para até 1.000 processos por titular; execução do apagamento em até 60 s para volume típico (dezenas de registros), com processamento assíncrono acima disso.
- RNF-CP-03 Confiabilidade: apagamento no Postgres numa única transação; falha em etapa externa não desfaz o que já foi apagado e fica listada como pendente para repetir.
- RNF-CP-04 Acessibilidade: aba LGPD navegável por teclado, confirmação e erros anunciados a leitor de tela, contraste adequado (mesmo padrão do painel).
- RNF-CP-05 Compatibilidade: funciona nos mesmos navegadores do painel; a mensagem de CPF funciona em WhatsApp e no Streamlit sem recurso especial.
- RNF-CP-06 Rastreabilidade: todo apagamento tem identificador, executor, data e relatório, sem CPF.
- RNF-CP-07 Privacidade nos testes: testes automáticos usam CPFs fictícios válidos; teste varre logs, auditoria, replay, `chatbot_hml` e Redis e falha se achar CPF em claro.
- RNF-CP-08 Migração: dados anteriores sem CPF continuam válidos; nenhuma migração pode exigir CPF retroativo.

## 11.11 Impacto em outras áreas

- Superset: as views `analitico.*` só têm agregados e continuam. Acrescentar, no máximo, indicador "pedidos de apagamento" (contagem por mês), sem titular. Se alguma view ou dataset do Superset trouxer protocolo ou data fina que permita reidentificar com poucos casos, tratar como risco R-CP-04.
- Replay (Parte 10): a trilha não guarda texto nem identificação; o apagamento não altera a trilha, mas a lista de atendimentos do replay não pode mostrar CPF. Se o replay permitir buscar por protocolo, ao anonimizar o protocolo a busca fica só por identificador interno (pergunta 4). Passo "CPF informado" na trilha só como evento sem valor (sim, recusado).
- OpenAI: CPF nunca vai. Mascaramento cobre CPF em texto livre (RF-CP-10).
- Frontend do cidadão (Streamlit e portal): nova etapa e novo texto de finalidade.
- Documentação: atualizar `docs/ficha-contexto.md` (linha "Dados pessoais"), `docs/relatorio-tecnico.md` e `docs/decisoes.md` (decisão de reverter "sem CPF").

## 11.12 Casos de borda e erros

- CB-CP-01 CPF inexistente na busca: aba mostra "nenhum dado encontrado" e registra a consulta (sem CPF).
- CB-CP-02 Mesmo telefone, vários CPFs: apagar um CPF não apaga a sessão compartilhada do telefone se ainda existir outro titular ativo no mesmo telefone; apaga só a parte ligada ao titular. Relatório informa. Sessão ambígua e não separável: apaga a sessão inteira (o cidadão recomeça a conversa).
- CB-CP-03 Processo em análise ou pendente de revisão do gestor: o pré-visualizar avisa; padrão: anonimizar a identificação e manter o processo andando como "titular removido"; o servidor não consegue mais contatar o cidadão. Antes, a aba exige confirmar ciência desse efeito.
- CB-CP-04 Pedido de apagamento durante complemento: se o cidadão estiver no meio de um complemento (sessão aberta), a sessão é encerrada; o complemento em curso é descartado.
- CB-CP-05 Dados em minuta já publicada: substituídos (RN-CP-11). Aviso no relatório.
- CB-CP-06 Pedido sem CPF (recusou ou anterior à mudança): a aba permite apagar por protocolo, com o mesmo fluxo de pré-visualização e confirmação, e registra a busca como "por protocolo". Telefone sem protocolo: fora do escopo (pergunta 7).
- CB-CP-07 Anexos: arquivo apagado do volume `anexos_data` de forma segura; `textoExtraido` limpo; linha do `Anexo` fica com tipo, tamanho e `excluidoEm`, sem `chaveArquivo`. Arquivo ausente no volume ou falha de remoção: etapa marcada como pendente e repetida; relatório não conclui sem isso.
- CB-CP-08 Denúncia sigilosa e denúncia anônima: anônima não tem titular, não é alcançada. Sigilosa com identificação segue RN-CP-10.
- CB-CP-09 Duplicidade de cliques ou duas pessoas apagando o mesmo CPF: a segunda recebe "pedido em andamento" ou relatório pronto (idempotência).
- CB-CP-10 CPF digitado errado na coleta e gravado: processo fica sob o CPF errado. Corrigir só por apagamento do titular errado e novo pedido; o impacto (o titular real não acha o pedido) vai ao risco R-CP-07. Mitigação: confirmar mascarado ("termina em 89") antes de gravar.
- CB-CP-11 Terceiro informa CPF de outra pessoa sem autorização: o sistema não consegue verificar. Mitigação: aviso na coleta e responsabilidade de quem informa; o titular real pode pedir apagamento (aba LGPD) com seu CPF.
- CB-CP-12 Menor de idade: o CPF é do menor, quem fala é o responsável; o apagamento vale para o menor e o contato do responsável (RF-CP-07).
- CB-CP-13 Falha parcial (Redis fora do ar, n8n inacessível): o pedido fica "parcialmente concluído"; a aba mostra o que falta e permite repetir; o relatório só marca "concluído" quando todos os passos fecham.
- CB-CP-14 Exportação em andamento (relatório gerencial) com o titular dentro: o relatório gerencial já gerado pode conter texto; verificar e, se tiver, anonimizar o `pacote` (risco R-CP-05).
- CB-CP-15 Restauração de backup: reaplicar os apagamentos antes de liberar (RN-CP-14).
- CB-CP-16 Titular com muitos processos: pré-visualização paginada; execução em lote com progresso.
- CB-CP-17 Gestor sem permissão abre a aba: recebe acesso negado e o tentativa fica no log (sem CPF).

## 11.13 Fora de escopo agora

- Apagamento pelo próprio cidadão no chat (autoatendimento). O bot só orienta como pedir.
- Verificação de identidade do titular por documento ou prova de posse do CPF (ex.: código por SMS, gov.br).
- Portabilidade, correção e demais direitos do art. 18 além de eliminação e anonimização.
- Apagamento por telefone ou por nome, sem CPF nem protocolo.
- Apagamento nas cópias de backup já feitas (só expiram) e em e-mails e documentos fora do sistema.
- Recolher de volta a minuta já recebida pelo cidadão.
- Consulta de CPF em base externa (Receita) para validar nome.
- Coleta de CNS, laudos, receitas (continua sem coletar).
- Perfis e papéis completos de acesso ao painel (só o necessário para esta aba, se o usuário decidir).

## 11.14 Perguntas em aberto (ordem de impacto, cada uma com padrão sugerido)

1. Quem decide o que a SES-MT é obrigada a guardar (retenção legal)? O DPO pode confirmar a lista de RN-CP-07 e o prazo de guarda do processo? Padrão sugerido: anonimizar identificação e apagar texto livre agora; manter datas, situação, decisão, serviço e município anonimizados; lista final validada pelo DPO antes de ir para produção real (hoje os dados são fictícios).
2. CPF obrigatório ou opcional? Padrão sugerido: obrigatório em solicitação (CEAF) e consulta/complemento; opcional em manifestação identificada (o cidadão pode recusar e seguir como identificado sem CPF ou como anônimo).
3. Quem acessa a aba LGPD e como o sistema separa perfis, já que `User` não tem papel? Padrão sugerido: um papel "encarregado" (flag no `User`) com acesso à aba e à exibição do CPF completo; os demais servidores nem veem a aba. Dupla conferência fica como Could.
4. O protocolo é mantido após anonimizar? Padrão sugerido: mantém o protocolo (já não identifica por si) para a auditoria e para o cidadão consultar a existência do pedido, mas a consulta só mostra "dados removidos a pedido do titular".
5. Município pode ficar (identificador indireto em município pequeno)? Padrão sugerido: manter município IBGE para estatística; se o município tiver menos de N registros no recorte, o indicador agrega (regra de supressão de célula pequena, N = 5) — valida com o DPO.
6. O titular precisa receber a confirmação do apagamento? Padrão sugerido: o relatório exportável sem PII é entregue ao titular por quem atendeu o pedido (fora do sistema); o sistema não envia mensagem.
7. Pedido de apagamento por telefone ou por nome, sem CPF? Padrão sugerido: fora do escopo; por protocolo apenas (CB-CP-06).
8. A lápide pode guardar o hash do CPF para reaplicar o apagamento após restaurar backup? Padrão sugerido: sim, com pepper separado e acesso restrito, citando o interesse em garantir a eliminação (a validar com o DPO). Alternativa: guardar só o identificador do pedido e exigir o procedimento manual de reaplicação.
9. Prazo de resposta e de expiração do backup? Padrão sugerido: 15 dias para concluir no sistema (LGPD art. 19, II, para resposta completa; simplificado em 15 dias) e backup expira em até 30 dias da conclusão, declarado no relatório.
10. Os CPFs já informados em conversas anteriores em texto livre (ex.: relato) entram no apagamento? Padrão sugerido: varredura por padrão de CPF no texto livre do titular no ato do apagamento, como melhor esforço, avisando no relatório.

Máximo de 7 perguntas de bloqueio: as de maior impacto são 1, 2, 3, 4, 5, 6 e 9; as demais seguem o padrão sugerido se o usuário não responder.

## 11.15 Riscos

- R-CP-01 (alto) Reversão da decisão "não coletar CPF": passa a existir identificador forte; vazamento tem impacto maior. Mitigação: cifra, hash com pepper, máscara, nunca em log, só dado fictício até o DPO validar.
- R-CP-02 (alto) CPF fora do banco principal: `chatbot_hml`, n8n e Redis guardam estado e podem reter o CPF digitado. Mitigação: descartar o CPF da sessão após enviar; teste que varre.
- R-CP-03 (alto) Texto livre com nome, CID, endereço ou CPF fica de fora do mascaramento e da busca por hash. Mitigação: o apagamento atua por processo do titular e substitui o texto livre inteiro, não procura trecho.
- R-CP-04 (médio) Reidentificação em dados estatísticos de poucos casos (município pequeno, data, serviço raro). Mitigação: supressão de célula pequena no Superset (pergunta 5).
- R-CP-05 (médio) `RelatorioGerencial.pacote`, `RecebimentoChatbot.resumo`, `EventoAuditoria.detalhe` podem ter texto ou protocolo não previstos. Mitigação: varredura de conteúdo antes de definir a lista final.
- R-CP-06 (médio) `sessaoRef` pode ser derivada do telefone, o que liga sessão a pessoa. Mitigação: o dev confirma e, se for, trata como dado do titular.
- R-CP-07 (médio) CPF errado ou de terceiro fica vinculado ao processo. Mitigação: confirmação mascarada e aviso.
- R-CP-08 (médio) Apagamento acidental ou malicioso por servidor. Mitigação: confirmação digitada, perfil restrito, auditoria, dupla conferência opcional.
- R-CP-09 (médio) Backup contém o dado. Mitigação: RN-CP-14, lápide, expiração.
- R-CP-10 (baixo) Execuções antigas do n8n guardam texto. Mitigação: poda automática das execuções e apagamento dirigido quando possível; verificar o `EXECUTIONS_DATA_PRUNE` atual.
- R-CP-11 (baixo) Falso senso de conformidade: anonimizar protocolo e datas pode não ser anonimização efetiva (LGPD art. 12). Mitigação: validar com o DPO e chamar de "desidentificação" no painel até a validação.
- R-CP-12 (alto) Mudança toca contrato do chatbot, 6 workflows n8n, Streamlit, banco e painel; risco de regressão nos testes existentes. Mitigação: entrega em fatias (11.16) e testes de regressão dos fluxos.

## 11.16 Entregas sugeridas e esforço estimado

Esforço em dias de dev, sem contar validação do DPO. Ordem sugerida: A, B, C, D, E.

| Fatia | Conteúdo | Estimativa |
| --- | --- | --- |
| A. Coleta e armazenamento | Tabela de titulares (cifra + hash), validação de CPF, contrato do chatbot, etapa de pedido no WhatsApp e no Streamlit, mascaramento de CPF em texto livre, testes de varredura, atualização de docs | 4 a 5 |
| B. Consulta com CPF | Protocolo + CPF na consulta/complemento, mensagem de erro neutra | 1 a 2 |
| C. Motor de apagamento no backend | Mapa por entidade (apagar x anonimizar), transação, idempotência, trava de concorrência, lápide, relatório | 4 a 5 |
| D. Apagamento fora do Postgres | Redis, volume de anexos, `chatbot_hml`, n8n (execuções), logs; status e repetição | 2 a 3 |
| E. Aba LGPD | Busca, pré-visualização, confirmação, lista de pedidos, relatório exportável, perfil de acesso, acessibilidade | 3 a 4 |
| Reserva | Migração, regressão dos fluxos, ajustes com o DPO | 2 |
| Total | | 16 a 21 dias |

## 11.17 Critérios de aceite (dados fictícios, CPFs válidos de teste)

- CA-CP-01 Dado um fluxo identificado no WhatsApp, quando o cidadão chega ao ponto de identificação, então o bot pede o CPF com a finalidade e a opção de recusar (conforme pergunta 2).
- CA-CP-02 Dado o fluxo anônimo, então o bot não pede CPF em nenhum passo.
- CA-CP-03 Dado um CPF com dígito verificador errado, quando enviado, então o bot rejeita, pede de novo e, na 3ª tentativa, oferece seguir sem CPF ou voltar.
- CA-CP-04 Dado um CPF válido, quando gravado, então a tabela de titulares tem o valor cifrado e o hash, e nenhum outro registro (processo, auditoria, replay, `chatbot_hml`, Redis, log, OpenAI simulada) contém os 11 dígitos.
- CA-CP-05 Dado o painel, então o CPF aparece mascarado; a exibição completa exige perfil e gera registro de acesso sem o CPF.
- CA-CP-06 Dada a consulta por protocolo com CPF diferente, então a resposta é igual à de protocolo inexistente.
- CA-CP-07 Dado um titular com 3 processos, 2 anexos e sessão no Redis, quando o gestor busca na aba LGPD, então a pré-visualização lista, por entidade, o que será apagado e o que será anonimizado, com a base legal da retenção, sem mostrar conteúdo.
- CA-CP-08 Dada a confirmação digitada incorreta, então o botão de executar não habilita.
- CA-CP-09 Dada a execução, então nome, telefone, CPF, relato, minutas, complementos, `textoExtraido`, arquivos, estados de `chatbot_hml` e chaves do Redis do titular não existem mais; protocolo, datas, situação, serviço, decisão e município permanecem, sem ligação ao titular.
- CA-CP-10 Dada nova busca pelo mesmo CPF, então a aba informa "sem dados".
- CA-CP-11 Dado o mesmo pedido repetido, então não há erro nem duplicação e o relatório original é devolvido (idempotência).
- CA-CP-12 Dada falha simulada do Redis, então o pedido fica "parcial", mostra o passo pendente e, ao repetir, conclui.
- CA-CP-13 Dado o relatório exportado, então não contém CPF, nome, telefone nem texto do cidadão, e contém quantidades, bases legais e status de cada sistema.
- CA-CP-14 Dado o evento de auditoria do apagamento, então tem executor, data, referência e quantidades, e nenhum dado do titular.
- CA-CP-15 Dado o mesmo telefone ligado a dois CPFs, quando um é apagado, então os dados do outro permanecem.
- CA-CP-16 Dado um processo em análise, então a pré-visualização mostra o aviso e exige ciência; após executar, o processo segue com identificação removida.
- CA-CP-17 Dado o Superset, então os dashboards existentes continuam funcionando com os mesmos totais depois do apagamento.
- CA-CP-18 Dada a API de replay, então não retorna CPF nem texto do cidadão antes e depois do apagamento.
- CA-CP-19 Dado texto livre com CPF digitado, quando enviado à OpenAI simulada, então chega mascarado.
- CA-CP-20 Dado um usuário sem perfil, quando acessa a aba LGPD, então recebe acesso negado.

## 11.18 Suposições

- Os dados continuam fictícios até o DPO validar a lista de retenção; a funcionalidade é construída como se fossem reais.
- O DPO ou encarregado da SES-MT existe e pode validar bases legais; sem ele, vale o padrão sugerido.
- A aba LGPD é usada por poucas pessoas, em baixa frequência (alguns pedidos por mês).
- O titular faz o pedido fora do sistema (ofício, e-mail, balcão) e um servidor registra na aba.
- As chaves de cifra e o pepper são gerenciados como os demais segredos do projeto.
- O Postgres tem backup com retenção definida; o prazo exato é informado pela infraestrutura.
- Verificar no código antes de implementar (não confirmado nesta análise): conteúdo de `RecebimentoChatbot.resumo`, `EventoAuditoria.detalhe` e `RelatorioGerencial.pacote`; origem da `sessaoRef`; retenção de execuções do n8n; o que os logs gravam hoje.

> **Decisão do usuário (18/12/2026), prevalece sobre os padrões da Parte 11:** qualquer gestor logado acessa a aba LGPD (sem papel novo "encarregado"); todos os fluxos não anônimos pedem o CPF e quem recusa segue como anônimo (só informativo); o titular pede ao gestor, sem autoatendimento no chat. Demais padrões (perguntas 1, 4 a 10) valem.


# Parte 11 RETOMADA: CPF sem IA, mascaramento e anexo exigido na SES04 (18/12/2026)


## 11.19 Decisões do usuário na retomada (prevalecem)

1. CPF em TODAS as solicitações (SES01, SES04, SES05, SES06, SES08) e nas manifestações identificadas (reclamação, sugestão, elogio, solicitação de providências), além de consulta e complemento. Denúncia NUNCA pede CPF, nem a denúncia que o cidadão decide identificar.
2. CPF nunca vai para a IA. Coleta e validação por regra fixa, sem IA.
3. CPF fora de log, da trilha do Replay e de prompts. Cifrado em repouso, com hash HMAC para busca.
4. Consulta especializada (SES04): nome, CPF, documento de encaminhamento ANEXADO (de generalista ou de outro médico), depois a verificação de viabilidade.
5. Aba LGPD: apagar tudo de um CPF; o que não puder ser apagado fica anônimo. Valem os padrões de `docs/decisoes.md`: qualquer gestor logado; confirmação digitada; auditoria sem CPF; titular pede ao gestor; antigos sem CPF não são achados.
6. Tudo em `develop`; `master` fora.

## 11.20 Requisitos: CPF sem IA

- RF-CR-01 A etapa "pedir CPF" é um estado determinístico da conversa. Enquanto a conversa estiver nesse estado, a mensagem do cidadão é lida só por regra fixa (validação de dígitos). Essa mensagem NÃO passa pelo WF-06 com OpenAI, pelo agente, pelo RAG nem por classificação de intenção por IA.
- RF-CR-02 Validação (RF-CP-04) feita por código no backend e espelhada em nó de código do n8n e no Streamlit, com a mesma tabela de casos.
- RF-CR-03 CPF digitado FORA da etapa (no relato, na dúvida, no medicamento, em qualquer texto livre) é mascarado como `[CPF]` antes de qualquer chamada à OpenAI e antes de gravar o texto. Cobre CPF formatado (`123.456.789-09`), só dígitos (`12345678909`) e variações com espaço ou hífen (`123 456 789 09`). Estende o filtro que hoje mascara e-mails e números de 7 dígitos ou mais (`backend/src/modules/ia/mascarar.ts` e o nó equivalente do WF-01/WF-06).
- RF-CR-04 O mascaramento vale em TODO ponto que chama a OpenAI: backend (RAG, agente, sugestão) e n8n (WF-01, WF-02, WF-06). Ponto novo de chamada à OpenAI sem o filtro deve falhar no teste do item CA-CR-02.
- RF-CR-05 CPF fora de: log do backend, n8n, proxy e Streamlit; trilha do Replay (só o evento "CPF informado: sim/recusado", sem valor); prompts; `EventoAuditoria`; `UsoOpenAi`; URL; execuções salvas do n8n; `localStorage` do Streamlit (a mensagem do cidadão com o CPF é exibida mascarada no histórico guardado).
- RF-CR-06 Fluxo de gravação do CPF: o CPF viaja só do canal ao backend, em campo próprio do corpo da chamada, é cifrado e gravado como `Titular` (F-100). O restante do fluxo (n8n, `api_outbox`, `chat_sessions`, `processed_messages`) carrega só `titularRef` ou a máscara `***.456.789-**`, nunca o CPF completo.
- RF-CR-07 Denúncia: a conversa nunca entra na etapa de CPF. Se o cidadão mudar de manifestação identificada para denúncia no meio, o CPF já informado NÃO é gravado no processo da denúncia (sem `titularRef`).

## 11.21 Requisitos: SES04 com encaminhamento anexado

Fluxo da consulta especializada, nesta ordem fixa:

1. nome (contato), 2. CPF (RF-CR-01), 3. especialidade e demais dados já existentes, 4. documento de encaminhamento ANEXADO, 5. verificação de viabilidade (pré-veredito).

- RF-CR-10 O encaminhamento é um anexo (imagem ou PDF, mesmos tipos e limites da Parte 4). Pode ser de médico generalista ou de qualquer outro médico. O sistema NÃO valida o conteúdo nem a especialidade do emissor; o OCR existente só alimenta a análise.
- RF-CR-11 A pergunta "Você tem encaminhamento médico? (sim, não ou não sei)" deixa de existir na SES04 (`cenarios.consulta` em `backend/src/modules/item/item.ts`). SES05, SES06 e SES08 mantêm o sim/não/não sei.
- RF-CR-12 O pré-veredito da SES04 só é gerado depois de existir ao menos 1 anexo de encaminhamento válido no processo. Isto especializa a regra "pré-veredito sempre gerado" (Parte 9, F-59): na SES04 sem encaminhamento o pré-veredito fica RETIDO com o motivo "aguardando documento de encaminhamento", e não gerado com bandeira.
- RF-CR-13 Cidadão sem o documento na hora: o bot explica que o encaminhamento é necessário, que ele pode enviar depois pelo complemento com protocolo e CPF (RF-CP-08), e não inventa veredito. Não aceita "sim" digitado como prova.
- RF-CR-14 A minuta e a ficha deixam de dizer "Tem encaminhamento médico: Sim/Não" na SES04; passam a mostrar "Encaminhamento anexado: sim" (ou "pendente"), derivado da existência do anexo, não de resposta do cidadão.
- RF-CR-15 O gestor vê no detalhe do item o aviso "sem encaminhamento" enquanto o pré-veredito estiver retido, e o item não pode ser aprovado como "Viável" nesse estado.
- RF-CR-16 Anexo do encaminhamento segue Parte 4 (guarda, auditoria de acesso, retenção) e entra no apagamento da aba LGPD (F-113).

## 11.22 Conflitos com o existente e regras de convivência

- RN-CR-01 Manifestação anônima x identificada: anônima e denúncia não pedem CPF. Recusa do CPF (decisão D2 anterior) faz o fluxo seguir ANÔNIMO e só informativo. Na SES04 isso significa que sem CPF não há solicitação registrada (só orientação). Mantém o padrão anterior; ver dúvida 1.
- RN-CR-02 Consulta por protocolo (decisão M1: situação mais texto aprovado, só por protocolo) muda para protocolo + CPF nos processos identificados novos. Processos antigos sem CPF continuam só por protocolo. É uma ALTERAÇÃO da M1 e fica registrada em `docs/decisoes.md`.
- RN-CR-03 WF-05 reenvia ao backend com `Idempotency-Key` e guarda `api_outbox.payload`. Hoje o payload carregaria o CPF. O payload NÃO pode guardar o CPF em claro.
- RN-CR-04 A mensagem com o CPF fica no histórico do WhatsApp do cidadão e no provedor da Meta; o sistema não controla isso. O bot orienta a não enviar CPF em texto livre fora da etapa e nunca repete o número completo.
- RN-CR-05 Streamlit guarda o histórico no `localStorage` (F-45). O histórico guardado usa a mensagem mascarada.
- RN-CR-06 RN-CP-10 e CB-CP-08 (denúncia sigilosa com titular) ficam obsoletas: denúncia não tem titular. Dados do denunciante identificado (nome, telefone) seguem a Parte 4 e NÃO são achados pela aba LGPD por CPF.

## 11.23 Critérios de aceite (dados fictícios, CPF fictício válido, `OpenAI` simulada)

- CA-CR-01 Mascaramento: dado texto com `123.456.789-09`, `12345678909` e `123 456 789 09` em relato, medicamento e dúvida, quando segue à OpenAI simulada, então o corpo recebido contém `[CPF]` e nenhum dos 11 dígitos; o texto gravado também.
- CA-CR-02 Teste automatizado que prova a ausência: um teste intercepta TODA chamada de saída à OpenAI (cliente do backend e as chamadas HTTP dos workflows n8n executadas com a OpenAI simulada) em todos os fluxos (solicitação, manifestação, consulta, complemento, dúvida) com CPF fictício digitado na etapa e em texto livre. O teste falha se qualquer corpo contiver os 11 dígitos, formatado ou não. Também falha se existir ponto de chamada à OpenAI fora da lista interceptada.
- CA-CR-03 Dada a etapa "pedir CPF", quando o cidadão envia o CPF, então nenhuma chamada à OpenAI ocorre nesse turno.
- CA-CR-04 Dada denúncia (anônima ou identificada), então nenhum passo pede CPF e nenhuma coluna de CPF é preenchida.
- CA-CR-05 Dada SES04 sem anexo, quando o cidadão responde "tenho encaminhamento" em texto, então o pré-veredito não é gerado e o motivo é "aguardando documento de encaminhamento".
- CA-CR-06 Dada SES04 com PDF ou imagem anexado, então o pré-veredito é gerado e a ficha mostra "Encaminhamento anexado: sim".
- CA-CR-07 Dado SES04, então a ordem observada é nome, CPF, anexo, viabilidade; o anexo nunca é pedido antes do CPF.
- CA-CR-08 Dado SES05, SES06 e SES08, então a pergunta sim/não/não sei permanece e nada muda no pré-veredito.
- CA-CR-09 Dado varredura de logs do backend, n8n e proxy, trilha do Replay, `EventoAuditoria`, `UsoOpenAi`, `api_outbox`, `chat_sessions`, `processed_messages`, execuções salvas do n8n e `localStorage` do Streamlit depois de um fluxo completo, então nenhum contém os 11 dígitos.
- CA-CR-10 Dada consulta com protocolo de processo novo e CPF diferente, então a resposta é idêntica à de protocolo inexistente; processo antigo sem CPF continua consultável só por protocolo.
- CA-CR-11 Dado CPF em claro no banco, então só a coluna cifrada de `Titular` o guarda; o hash HMAC permite achá-lo e nenhuma outra tabela contém o número.

## 11.24 Riscos de regressão

- RG-CR-01 (alto) `item.ts`/`cenarios.consulta`, `montarMinuta` e a ficha PDF dependem de `indicacao`; testes e snapshots da SES04 quebram. A Parte 9 (pré-veredito sempre gerado) conflita no caso SES04; resolvido por RF-CR-12.
- RG-CR-02 (alto) n8n guarda dados de execução por padrão: a mensagem com o CPF fica em execução salva. Exige desligar o salvamento nos workflows ou nós afetados (F-116 sobe de prioridade).
- RG-CR-03 (alto) WF-06 usa OpenAI sobre o texto do turno: sem o desvio determinístico (RF-CR-01) o CPF chegaria ao modelo se mascarado só depois.
- RG-CR-04 (médio) Paridade WhatsApp x Streamlit x `conversa.ts`: a máquina de estados existe em mais de um lugar; a nova etapa entra nos dois canais ao mesmo tempo.
- RG-CR-05 (médio) Fluxo de complemento (F-68) passa a exigir CPF; sessões abertas de antes da mudança precisam cair em estado válido.
- RG-CR-06 (médio) Consulta por protocolo + CPF altera M1 e os testes de F-24/F-35 (consulta web "sem limite").
- RG-CR-07 (médio) Anexo antes do registro: se hoje o anexo só é aceito com protocolo existente (F-09, F-49), o encaminhamento exige ordem registrar -> anexar -> liberar pré-veredito; o dev define o COMO, o escopo exige o resultado de RF-CR-12.
- RG-CR-08 (baixo) Replay (Parte 10): o novo passo "CPF informado" precisa entrar no catálogo de nós (F-94) sem valor.

## 11.25 Dúvidas realmente abertas (só as que mudam o desenho)

1. Cidadão da SES04 que recusa o CPF: segue só informativo (padrão D2, adotado) ou o gestor deve receber o pedido sem CPF? Padrão: só informativo.
2. Pré-veredito da SES04 sem anexo: retido (adotado em RF-CR-12) ou gerado com bandeira como nas demais (Parte 9)? Padrão: retido.
