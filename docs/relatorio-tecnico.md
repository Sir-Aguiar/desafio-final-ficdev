# Relatório técnico

**Projeto:** Saúde Integrada MT (SIMT): plataforma inteligente de atendimento e processamento de solicitações da Secretaria de Estado de Saúde de Mato Grosso (SES-MT)
**Curso:** FIC_DEV · Programador de Sistemas com IA · Projeto final
**Equipe:** Ana Beatriz Schuindt, Daniel Alves, Felipe Aguiar e Kevin Medeiros
**Data:** 16/12/2026

Cada integrante preenche a sua parte nas seções 3 a 6. Trechos *(a preencher)* ainda não foram escritos.

---

## 1. Objetivo e escopo

Aplicação web que orienta o cidadão sobre os serviços da SES-MT (SES01 a SES10), registra solicitações e manifestações, fundamenta as respostas no acervo institucional (RAG), submete toda resposta e todo relatório à revisão de um servidor e oferece indicadores gerenciais. O protótipo faz só orientação administrativa: não diagnostica, não prescreve nem decide concessão de benefício. Os dados pessoais são fictícios. Contexto, serviços e regras: [ficha-contexto.md](ficha-contexto.md).

## 2. Arquitetura

Next.js (frontend), NestJS com Prisma (API e regras), PostgreSQL com pgvector, Redis, Python (ingestão e embeddings), n8n (agente e workflows) e Apache Superset (painéis), em Docker Compose. Instalação e operação: [README](../README.md) e [deploy-vps.md](deploy-vps.md).

*(a preencher: diagrama e responsabilidade de cada serviço; quadro PEAS do agente, RF11.)*

---

## 3. Entregas por frente

### Ana Beatriz Schuindt: interface institucional, indicadores, relatórios e auditoria

| Entrega | Requisito | Situação |
|---|---|---|
| Página inicial do cidadão, com serviços, "Como funciona" e aviso de orientação administrativa | RF01, NF | Concluída |
| Identidade do sistema: menu do gestor, brasão de MT como ícone, títulos "SIMT · …" | NF | Concluída |
| Especificação dos indicadores, com fórmulas, denominadores e tratamento de ausentes e duplicidades ([indicadores.md](indicadores.md)) | RF07 | Concluída. As propostas de situações e pendências foram adotadas no modelo |
| Ficha de contexto ([ficha-contexto.md](ficha-contexto.md)) | Seção 3 | Concluída; lista de documentos por serviço a confirmar no acervo |
| 4 painéis no Superset (Visão geral, Solicitações, Manifestações e Orientações), com 9 gráficos, 6 tabelas, KPIs e filtros por período, categoria e situação | RF07 | Concluída |
| Painéis incorporados em iframe nas páginas Painel, Solicitações, Pedidos e manifestações e Informativos, com token de convidado emitido no servidor | RF07, NF | Concluída. Em produção, depende da configuração do Superset na VPS |
| Primeira versão das telas de manifestações (triagem, complementação e histórico) | RF09, RF10 | Substituída pela versão com dados reais do WhatsApp |
| Tela de revisão do relatório gerencial: versões, aprovar, reprovar, pedir correção e histórico | RF08, RF09 | Concluída e integrada à API de relatórios (KEV-09): edição, decisões e histórico gravados no banco. A geração automática da minuta depende do DAN-11 |
| Página de auditoria: etapas, executor, ferramenta, tentativas, fontes, modelo, erro e decisão humana | RF12 | Concluída e integrada à API de auditoria (KEV-11): lê os eventos reais, como consultas ao acervo e decisões humanas |
| Matriz de testes da frente ([matriz-testes.md](matriz-testes.md)) | Entregáveis | Concluída; evidências a capturar em produção |

### Daniel Alves

*(a preencher)*

### Felipe Aguiar

*(a preencher)*

### Kevin Medeiros

*(a preencher)*

---

## 4. Limitações

### Indicadores, painéis, relatórios e auditoria (Ana)

- **Views agregadas.** As views do painel agregam por semana ou mês. Por isso não há tempo total de processamento por processo (abertura → conclusão), taxa de complementação nem pendências por documento exigido. O painel usa o tempo médio por passagem em cada setor. Lista completa: [indicadores.md](indicadores.md), seção 6.
- **Sem deduplicação por pessoa.** Pedidos diferentes da mesma pessoa contam separadamente, porque as views não têm referência pessoal, por desenho.
- **Rótulos parciais.** Os rótulos de município cobrem 5 municípios (os demais aparecem pelo código IBGE), e a view nomeia 2 setores (os demais aparecem como "Outros setores").
- **Geração da minuta pendente.** A revisão grava edições e decisões no banco, mas a minuta ainda não é gerada a partir dos indicadores (RF08, DAN-11). O botão "Gerar minuta" fica desativado, e a fila só recebe minutas enviadas pela API.
- **Origem do painel.** O iframe é permitido somente nas origens configuradas em `SUPERSET_EMBED_ORIGINS`. Use um domínio fictício nas evidências de configuração.
- **Painéis dependem do Superset.** Sem o Superset no ar e configurado, as páginas mostram um aviso no lugar dos indicadores. Alterações nos painéis exigem exportá-los de novo para o repositório.
- **Tradução parcial da interface do Superset.** Alguns textos internos do Superset, como "Total (Sum)" nas tabelas cruzadas, seguem o idioma da sessão.

### Demais frentes

*(a preencher)*

---

## 5. Custos

### Indicadores e painéis (Ana)

- **Infraestrutura:** o Superset acrescenta três serviços (inicialização do banco, inicialização da aplicação e o servidor) e cerca de 1 GB de memória. A imagem e os volumes ocupam espaço em disco relevante: no ambiente de desenvolvimento, o disco chegou a ficar com menos de 1 GB livre depois dos builds.
- **Modelo de linguagem:** os painéis, a auditoria e a revisão não chamam o modelo. O plano da minuta gerencial (RF08) prevê um modelo fixo preenchido com os indicadores calculados, sem chamada à OpenAI. A geração do RAG registra classificação, recuperação e redação em [UsoOpenAi](uso-openai.md).
- **Licenças:** Superset, PostgreSQL e as bibliotecas usadas são de código aberto.

### Demais frentes

*(a preencher: custo das chamadas ao modelo no atendimento e nos embeddings do acervo, VPS e WhatsApp.)*

---

## 6. Riscos

### Indicadores e painéis (Ana)

| Risco | Mitigação adotada |
|---|---|
| Reidentificação de quem se manifestou a partir dos números | As views não têm protocolo, nome, contato, texto livre nem modalidade. O painel não cruza modalidade com município |
| Acesso indevido aos dados pelo Superset | O Superset lê só o schema `analitico`, com login somente leitura. O papel de convidado não edita nem abre o SQL Lab |
| Painel aberto por quem não é gestor | A rota de token exige a sessão do gestor. O token vale para um único painel por 5 minutos, e a senha do usuário de serviço fica só no servidor |
| Iframe embutido por site de terceiros | O Superset só aceita aparecer dentro das origens de `SUPERSET_EMBED_ORIGINS` |
| Modelo de linguagem inventar números no relatório | A minuta só pode citar valores do pacote de indicadores calculados no banco. Indicador ausente vai para "limitações" |
| Aprovação do relatório confundida com aprovação de um pedido | A tela avisa que aprovar o relatório não aprova nenhuma solicitação individual |
| Indicadores interpretados sem contexto | Cada painel tem o bloco "Como os números são calculados", com fórmula, denominador e tratamento de ausentes |
| Diferença entre números locais e de produção | Os valores de referência da matriz de testes são do seed. Em produção, a conferência é de coerência entre blocos |

### Demais frentes

*(a preencher)*

---

## 7. Evidências

Casos de teste e capturas: [matriz-testes.md](matriz-testes.md) e `docs/evidencias/`.

Conferência automática dos painéis: `docker/superset/validar_paineis.py` verifica os 4 painéis e as 4 incorporações, que o login de leitura não alcança o schema `operacao` e o total de 48 atendimentos do seed.

## 8. Evoluções futuras

- Carregar a tabela oficial dos 141 municípios de Mato Grosso.
- Bloco de erros de processamento no painel (a view `vw_falhas_processamento_semanais` já existe).
- Gerar a minuta do relatório gerencial a partir dos indicadores (DAN-11) e liberar o botão "Gerar minuta".
- Área de perfil do gestor, para atualizar os próprios dados de acesso.
- *(demais frentes a preencher)*

## Chat, acervo e orientação

O chat web em `/atendimento/conversa` e o WhatsApp passam pelo WF-06 e consultam o mesmo RAG no WF-02. A busca filtra trechos do acervo por serviço, documento ativo e vigência. O backend limita a redação a cinco trechos e valida saída e fontes. A orientação sem evidência indica o canal oficial e é contabilizada no painel quando o serviço tem vínculo de orientação. Os casos de proteção contra prompt injection estão na [matriz de testes](matriz-testes.md) e no [parecer de QA](qa.md).

A minuta do cidadão permanece disponível pelo protocolo web em PDF. A geração da minuta **gerencial** a partir dos indicadores continua pendente. A coleta de imagem, áudio e vídeo do WhatsApp continua no pipeline local; o fluxo de denúncia mantém o relato fora da geração e a anexação de mídia desabilitada.
