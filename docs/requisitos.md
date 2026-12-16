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
