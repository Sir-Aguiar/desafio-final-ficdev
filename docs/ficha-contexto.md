# Ficha de contexto (seção 3 do enunciado)

Caracterização do problema atribuído à equipe: atendimento ao cidadão da Secretaria de Estado de Saúde de Mato Grosso (SES-MT). Base: situação-problema SES-MT (SES01 a SES10), requisitos gerais RF01 a RF12, modelo de dados `operacao` e telas do protótipo.

Situação hipotética, para fins acadêmicos. O protótipo usa dados pessoais fictícios, acervo institucional oficial e encaminhamentos externos simulados. Itens marcados **(a confirmar no acervo)** dependem da leitura dos documentos oficiais e não devem ser apresentados como regra da SES antes disso.

---

## 1. Secretaria / órgão

**Órgão:** Secretaria de Estado de Saúde de Mato Grosso (SES-MT). Fonte institucional: <https://www.saude.mt.gov.br/>.

**Áreas representadas no protótipo:**

| Área | Papel no protótipo |
|---|---|
| Assistência farmacêutica (medicamentos especializados) | Recebe e analisa solicitações de medicamentos de alto custo |
| Ouvidoria do SUS | Recebe, faz a triagem, encaminha e responde manifestações |
| Regulação, Tratamento Fora do Domicílio e Transplantes | Só orientação, pelo atendimento, com base no acervo |
| Gestão | Acompanha indicadores e aprova o relatório gerencial |

Os nomes oficiais dos setores e a estrutura interna da SES **(a confirmar no acervo)**. No protótipo, o setor é um código (por exemplo, `ANALISE_CEAF` e `REVISAO_OUVIDORIA`).

---

## 2. Situação-problema

**Processo atual, como hipótese de trabalho.** O cidadão que busca um serviço da SES encontra informações espalhadas em páginas, setores e canais diferentes, com vocabulário técnico (componente especializado, regulação, TFD). Não é fácil saber qual serviço pedir, quais documentos levar e como acompanhar o pedido.

**Dificuldades:**

| Dificuldade | Efeito |
|---|---|
| Não saber por onde entrar | Pedido no canal errado ou para o serviço errado |
| Documentação incompleta | O pedido volta e, num estado com 141 municípios e grandes distâncias, pode exigir novo deslocamento |
| Andamento pouco visível | O cidadão não acompanha o pedido num lugar só |
| Gestão sem visão consolidada | Sem indicadores comuns de volume, tempo, pendências e decisões |

**Finalidade da aplicação:** uma porta de entrada única que orienta sobre o serviço certo, diz quais documentos apresentar, confere a documentação antes do deslocamento, registra manifestações e mostra o andamento. Toda resposta individual e todo relatório gerencial passam pela revisão de um servidor antes de serem liberados.

As hipóteses acima orientam o protótipo e devem ser verificadas no acervo e, se possível, com dados publicados pela SES.

---

## 3. Serviços atendidos

| Código | Serviço | O que o protótipo faz |
|---|---|---|
| SES01 | Medicamentos de alto custo | Orienta e abre solicitação |
| SES02 | Documentação farmacêutica | Orienta sobre os documentos |
| SES03 | Conferência documental | Confere os documentos enviados, antes ou depois da abertura |
| SES04 | Regulação de consultas | Orienta |
| SES05 | Regulação de exames | Orienta |
| SES06 | Tratamento Fora do Domicílio | Orienta |
| SES07 | Documentação para TFD | Orienta |
| SES08 | Transplantes | Orienta |
| SES09 | Ouvidoria do SUS | Orienta e registra manifestação |
| SES10 | Acompanhamento de manifestação | Acompanha pelo protocolo ou indica o canal externo |

**Limites de competência:**

- Só orientação administrativa. **Não** faz diagnóstico, prescrição, autorização clínica nem fiscalização.
- O resultado proposto é sobre a **documentação**, nunca sobre a concessão do benefício. O sistema não defere nem indefere medicamento ou TFD.
- O protocolo do protótipo não equivale a registro em sistema oficial. Encaminhamentos a outros órgãos são simulados.
- Perguntas clínicas e situações de urgência são encaminhadas aos canais adequados, com orientação de procurar atendimento de saúde (em emergência, 192).

---

## 4. Dados e documentos

**Campos obrigatórios por tipo de pedido:**

| Pedido | Campos |
|---|---|
| Solicitação | Serviço, município do fato ou da demanda, documentos exigidos pelo serviço, vínculo com o solicitante |
| Manifestação identificada ou sigilosa | Tipo (reclamação, denúncia, sugestão, elogio, solicitação de providências), relato, município do fato, anexos opcionais |
| Manifestação anônima | Tipo e relato. Sem protocolo e sem canal de retorno |

A lista de documentos exigidos por serviço **(a confirmar no acervo)** fica no catálogo `RequisitoDocumental`, por serviço, e não no código.

**Formatos aceitos (RF02):** texto digitado, áudio, PDF textual, PDF digitalizado, DOCX, JSON, XLSX e CSV.

**Acervo e fontes autorizadas:** documentos oficiais da SES-MT (<https://www.saude.mt.gov.br/>), do Ministério da Saúde (<https://www.gov.br/saude>) e legislação federal e estadual pertinente. Cada documento entra com a ficha de 12 campos da seção 6 do enunciado (origem, versão, vigência, serviços relacionados). Documentos revogados não fundamentam respostas sobre procedimentos atuais.

**Dados pessoais:** sempre fictícios. Antes do envio a modelos externos, o texto passa por mascaramento de números e e-mails. As views do painel e os registros de auditoria não guardam protocolo, responsável, texto livre nem dado pessoal.

---

## 5. Regras de negócio

**Critérios de análise**

- A conferência documental compara os documentos enviados com os requisitos do serviço.
- A resposta só cita orientação encontrada no acervo autorizado e vigente. Sem evidência suficiente ou com fontes em conflito, o pedido vai para um servidor, sem resposta automática.

**Pendências**

- Documento ausente, ilegível ou inválido, ou dado ausente ou inconsistente, gera uma pendência estruturada (tipo e item), e o pedido passa a "Aguardando complementação".
- A mesma exigência não fica aberta duas vezes no mesmo pedido.
- Manifestação anônima não recebe pedido de complementação, porque não tem canal de retorno.
- Ao receber a complementação, o servidor marca as pendências atendidas e o pedido volta para análise.

**Situações e transições**

Recebida → Em triagem → Em análise ⇄ Aguardando complementação → Aguardando revisão → Aprovada → Respondida. Também existem Em correção (resposta reprovada ou com correção pedida, que volta para análise), Erro de processamento (retomado pelo sistema de onde parou) e Encerrada (sem resposta de mérito, por exemplo fora da competência). Encerramento e reabertura exigem servidor responsável e motivo. As transições são controladas pela aplicação, não pelo modelo de linguagem.

**Encaminhamentos**

- Na triagem, o servidor confirma ou corrige a classificação sugerida e encaminha ao setor. Corrigir exige justificativa.
- Assuntos fora da competência da SES são encerrados com orientação do canal adequado.

**Cálculos**

Indicadores calculados em consulta ao banco, com fórmulas, denominadores e tratamento de ausentes em [indicadores.md](indicadores.md).

**Liberação**

- Nenhuma resposta individual é disponibilizada sem aprovação de um servidor sobre a versão exata. Editar depois exige nova aprovação.
- A tentativa de publicar sem aprovação é bloqueada pela aplicação e registrada na auditoria.

---

## 6. Responsável humano

**Escopo atual do protótipo:** a matriz abaixo descreve a proposta inicial. Para a entrega atual, todos os operadores autenticados têm acesso compartilhado e as mesmas permissões; a consulta de usuários é somente leitura, sem administração ou desativação de contas. Aprovação humana identificada basta, sem revisão obrigatória por terceiros. Consulte [KEV-05 e KEV-06](kev-05-06.md).

| Perfil | Pode |
|---|---|
| Servidor do setor | Analisar pedidos do seu setor, pedir complementação, redigir e revisar respostas individuais |
| Servidor da Ouvidoria | Fazer a triagem de manifestações, encaminhar e revisar as respostas |
| Revisor de relatório | Revisar a minuta do relatório gerencial: editar, aprovar, reprovar ou pedir correção |
| Gestor | Consultar o painel, os relatórios aprovados e a auditoria |
| Administrador | Gerir usuários, perfis, serviços e acervo |

Toda decisão registra quem decidiu, quando, sobre qual versão e com qual justificativa. Aprovar o relatório gerencial não aprova nenhum pedido individual.

---

## 7. Indicadores específicos

Os indicadores mínimos do RF07 e os de domínio estão em [indicadores.md](indicadores.md). Os específicos da saúde são:

| Indicador | Fórmula | Por que importa |
|---|---|---|
| Taxa de complementação (IND-07) | Pedidos que foram para "Aguardando complementação" ÷ pedidos abertos no período | Mede quantos pedidos chegam incompletos, o problema que a conferência documental quer reduzir |
| Exigências mais pendentes (IND-16) | Pendências abertas no período, por documento ou dado e por serviço | Mostra onde melhorar a orientação ao cidadão |
| Resolução no atendimento (IND-13) | Atendimentos orientados ou com documentos conferidos ÷ atendimentos no período | Parte das demandas resolvida sem abrir processo |
| Encaminhamento a canal externo (IND-14) | Atendimentos encaminhados a outro canal ÷ atendimentos no período | Demandas fora da competência ou de outro sistema |
| Manifestações por modalidade (IND-12) | Manifestações por modalidade (identificada, sigilosa, anônima) | Perfil da Ouvidoria. Não cruzar com município, para proteger o sigilo |

---

## 8. Resposta esperada

**Conteúdo da resposta individual:**

- protocolo e situação do pedido;
- resultado sobre a documentação (completa, incompleta, encaminhada ou fora da competência);
- pendências, com o que enviar e como;
- fontes do acervo usadas na orientação;
- próximos passos e canal oficial, quando houver.

A resposta tem linguagem simples, se identifica como produzida com apoio de assistente virtual e revisada por servidor, e não comunica decisão administrativa não aprovada.

**Formato:** texto, gerado a partir do dicionário de resposta (estrutura validada por esquema, com dados verificados, pendências, fontes e minuta). A versão pública contém só os campos autorizados.

**Canal:**

- consulta do andamento e da resposta aprovada pelo protocolo, no portal;
- atendimento virtual (chat no portal e WhatsApp de homologação);
- manifestação anônima não recebe resposta individual.
