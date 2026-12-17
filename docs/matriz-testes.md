# Matriz de testes e evidências

**Projeto:** Saúde Integrada MT (SIMT) · Projeto final FIC_DEV · SES-MT
**Equipe:** Ana Beatriz Schuindt, Daniel Alves, Felipe Aguiar e Kevin Medeiros

Cada frente registra os seus casos. Preencha **Resultado** com `passou`, `falhou` ou `bloqueado` e anote o que aconteceu quando não passar. As capturas ficam em `docs/evidencias/`, com o nome indicado na coluna **Evidência**.

**Ambiente:** execute os cenários em homologação isolada com dados fictícios. Use a origem HTTPS configurada para o Superset. Os nomes sob `.example` ilustram as origens. Os valores entre parênteses vêm do seed e valem para o ambiente local.

**Login de teste:** gestor de demonstração do ambiente.

---

## Ana Beatriz Schuindt: landing, painéis de indicadores, relatórios gerenciais e auditoria

### Página inicial e identidade

| ID | RF | Pré-condição | Passos | Resultado esperado | Resultado | Evidência |
|---|---|---|---|---|---|---|
| T-ANA-01 | RF01 | Nenhuma | Abrir `/` | Página inicial com logo oficial, serviços SES01 a SES10 em 5 grupos, "Como funciona" e aviso de orientação administrativa com SAMU 192. Aba "Saúde Integrada MT" e brasão de MT como ícone | | `ana/T-ANA-01-landing.png` |
| T-ANA-02 | NF | Nenhuma | Na página inicial, percorrer os links com Tab | Todos os links e botões recebem foco visível, na ordem da página | | — |
| T-ANA-03 | NF | Logado | Abrir qualquer página do gestor | Título da aba no formato "SIMT · Nome da página" | | — |

### Menu e acesso

| ID | RF | Pré-condição | Passos | Resultado esperado | Resultado | Evidência |
|---|---|---|---|---|---|---|
| T-ANA-04 | NF | Logado | Clicar em cada item do menu | Todos os itens abrem a sua página, e o item da página atual fica destacado | | `ana/T-ANA-04-menu.png` |
| T-ANA-05 | NF | Sem login | Abrir `/painel`, `/solicitacoes`, `/manifestacoes`, `/informativos`, `/painel/relatorios` e `/auditoria` | Nenhuma página mostra conteúdo: todas pedem login | | — |
| T-ANA-06 | NF | Logado | Clicar na logo do menu | Volta para `/painel` | | — |

### Painéis de indicadores (RF07)

| ID | RF | Pré-condição | Passos | Resultado esperado | Resultado | Evidência |
|---|---|---|---|---|---|---|
| T-ANA-07 | RF07 | Logado; Superset configurado | Abrir `/painel` | Painel **Visão geral** em iframe: 5 KPIs (aberturas, em aberto, pendências abertas, taxa de aprovação, tempo médio), evolução semanal, situação atual, atendimentos por categoria, tabelas Serviços e Fila atual, e o bloco "Como os números são calculados". (24 · 15 · 3 · 72,7% · 18,0) | | `ana/T-ANA-07-visao-geral.png` |
| T-ANA-08 | RF07 | T-ANA-07 | No painel, filtrar Categoria = Manifestações | KPIs, gráficos e tabelas passam a mostrar só manifestações. (Aberturas = 8; tabela Serviços só com SES09) | | `ana/T-ANA-08-filtro-categoria.png` |
| T-ANA-09 | RF07 | T-ANA-07 | Filtrar Situação = Em análise | Mudam só "Processos em aberto", "Processos por situação atual" e "Fila atual" | | — |
| T-ANA-10 | RF07 | T-ANA-07 | Escolher um período sem registros | Blocos sem dados ou com zero; taxas e tempos ficam vazios, sem erro | | — |
| T-ANA-11 | RF07 | Logado | Abrir `/solicitacoes` | Painel **Solicitações**: 5 KPIs, tempo por setor, decisões de revisão, Pendências documentais e Desempenho por setor. (16 · 11 · 3 · 71,4% · 18,0) | | `ana/T-ANA-11-solicitacoes.png` |
| T-ANA-12 | RF07 | T-ANA-11 | Filtrar um serviço | KPIs, decisões e pendências mudam; os blocos de setor não mudam (a view não tem serviço) | | — |
| T-ANA-13 | RF07 | Logado | Abrir `/manifestacoes` | Painel **Manifestações** no topo: 4 KPIs, situação atual, volume por município (com "Sem município informado") e tabela Municípios. (8 · 4 · 75,0% · 8) | | `ana/T-ANA-13-manifestacoes.png` |
| T-ANA-14 | RF07 | Logado | Abrir `/informativos` | Painel **Orientações**: orientações prestadas, resolução no atendimento, canal externo, atendimentos, gráficos por semana e por desfecho, tabela por serviço e desfecho. (8 · 33,3% · 8 · 48) | | `ana/T-ANA-14-orientacoes.png` |
| T-ANA-15 | RF07 | Qualquer painel | Conferir números, datas e rótulos | Números no formato brasileiro (72,7%), datas dd/mm e nenhum código técnico na tela (`SOLICITACOES`, `EM_REVISAO`) | | — |
| T-ANA-16 | RF07 | Qualquer painel | Comparar um mesmo total em dois blocos | Os totais batem entre si (por exemplo, a soma das situações é igual às aberturas do recorte) | | — |

### Segurança dos painéis

| ID | RF | Pré-condição | Passos | Resultado esperado | Resultado | Evidência |
|---|---|---|---|---|---|---|
| T-ANA-17 | NF | Nenhuma | `POST /api/painel/token` sem cabeçalho `Authorization` | 401 "Sessão inválida. Entre de novo." | | `ana/T-ANA-17-token-sem-sessao.txt` |
| T-ANA-18 | NF | Logado | `POST /api/painel/token` com `{"painel":"outro"}` | 400 "Painel desconhecido." | | — |
| T-ANA-19 | NF | Logado | No navegador, inspecionar a resposta de `/api/painel/token` | Traz só `token`, `id` e `dominio`. A senha do usuário de serviço nunca aparece | | — |
| T-ANA-20 | NF | Homologação | Abrir, no ambiente isolado, uma origem de teste como `http://saude-integrada.example:1234/informativos` (origem fora de `SUPERSET_EMBED_ORIGINS`) | O sistema abre, mas o navegador bloqueia o iframe do painel ("não permite que o Firefox exiba a página se outro site a tiver incorporado"). Pelo endereço `https://saude-integrada.example`, o painel aparece | | `ana/T-ANA-20-iframe-bloqueado.png` |
| T-ANA-21 | NF | Superset no ar | No SQL Lab, com a conexão analítica, rodar `SELECT * FROM operacao."Processo"` | Erro de permissão: o login de leitura só enxerga o schema `analitico` | | — |

### Revisão do relatório gerencial (RF08 e RF09)

Dados reais da API de relatórios (KEV-09). A geração automática da minuta a partir dos indicadores depende do DAN-11: até lá, só aparecem na fila as minutas enviadas pela API `POST /v1/relatorios/minutas`. Sem nenhuma minuta, marque T-ANA-25 a T-ANA-30 como `bloqueado` e anote "sem minuta na fila (DAN-11)".

| ID | RF | Pré-condição | Passos | Resultado esperado | Resultado | Evidência |
|---|---|---|---|---|---|---|
| T-ANA-22 | RF09 | Logado | Abrir `/painel/relatorios` | Fila com filtro de situação (padrão "Aguardando revisão"). Sem minutas, mostra a mensagem de lista vazia e o botão para ver todas | | `ana/T-ANA-22-fila.png` |
| T-ANA-23 | RF08 | T-ANA-22 | Observar o botão "Gerar minuta" | Botão desativado: a geração automática depende do DAN-11 | | — |
| T-ANA-24 | RF08 | Ao menos uma minuta na fila | Abrir uma minuta | Período, filtros, versão dos dados, indicadores com valor e base, limitações, fontes do pacote gerencial e o texto da minuta | | `ana/T-ANA-24-revisao.png` |
| T-ANA-25 | RF09 | Minuta aguardando revisão | Clicar "Editar texto" | Botões de decisão bloqueados, com o aviso para salvar ou cancelar a edição | | — |
| T-ANA-26 | RF09 | T-ANA-25 | Alterar o texto e "Salvar nova versão" | A versão aumenta e o histórico registra a edição. Recarregar a página mantém a nova versão | | `ana/T-ANA-26-versao.png` |
| T-ANA-27 | RF09 | Minuta aguardando revisão | "Solicitar correção" sem justificativa | Erro pedindo a justificativa; a decisão não é registrada | | — |
| T-ANA-28 | RF09 | T-ANA-27 | Preencher a justificativa e confirmar | Situação "Em correção", texto só leitura e decisão no histórico com revisor, data, versão e justificativa | | — |
| T-ANA-29 | RF09 | Outra minuta aguardando revisão | "Reprovar" com justificativa | Situação "Reprovado" e aviso de publicação bloqueada | | — |
| T-ANA-30 | RF09 | Outra minuta aguardando revisão | "Aprovar" | Situação "Aprovado", texto só leitura e aviso de versão disponível ao gestor, que deixa claro que isso não aprova solicitação individual | | `ana/T-ANA-30-aprovado.png` |
| T-ANA-31 | RF09 | Duas abas na mesma minuta | Decidir na primeira aba e depois tentar decidir na segunda | A segunda é recusada por versão desatualizada, sem decisão duplicada | | — |

### Auditoria (RF12)

Dados reais da API de auditoria (KEV-11). Os eventos registrados incluem as consultas ao acervo (RAG) e as decisões de revisão; o total depende do uso do ambiente. Antes, faça uma pergunta pelo atendimento e uma decisão em Pedidos e manifestações, para haver eventos dos dois tipos.

| ID | RF | Pré-condição | Passos | Resultado esperado | Resultado | Evidência |
|---|---|---|---|---|---|---|
| T-ANA-32 | RF12 | Logado | Abrir `/auditoria` | Resumo (operações, falhas, novas tentativas, decisões humanas) e tabela com data, referência, etapa, executor, resultado e duração. Os números do resumo batem com a tabela filtrada | | `ana/T-ANA-32-auditoria.png` |
| T-ANA-33 | RF12 | Pergunta feita pelo atendimento | Filtrar Etapa = Consulta ao acervo e abrir "Detalhes" | Ferramenta acionada, duração, resultado e fontes do acervo consultadas | | `ana/T-ANA-33-rag.png` |
| T-ANA-34 | RF12 | Decisão feita em um pedido ou relatório | Filtrar Executado por = Servidor | Decisões humanas com descrição e, quando houver, justificativa | | — |
| T-ANA-35 | RF12 | T-ANA-32 | Filtrar Resultado = Falhou | Só registros com falha, com o motivo nos detalhes. Sem falhas no período, mensagem de lista vazia | | — |
| T-ANA-36 | RF12 | T-ANA-32 | Colocar "De" depois de "Até" | Mensagem pedindo para corrigir as datas | | — |
| T-ANA-37 | NF | T-ANA-32 | Abrir os detalhes de qualquer registro | Nenhum relato, texto de minuta, contato ou dado pessoal aparece | | — |
| T-ANA-38 | NF | Sessão expirada ou removida | Abrir `/auditoria` | Volta para o login, sem mostrar registros | | — |

---

## Daniel Alves

*(a preencher)*

## Felipe Aguiar

*(a preencher)*

## Kevin Medeiros

*(a preencher)*

## Unificação do RAG

| Caso | Entrada fictícia | Resultado esperado |
| --- | --- | --- |
| T-RAG-01 | Pergunta administrativa sobre orientação terapêutica no web e no WhatsApp | A resposta tem acento correto e termina com `Fonte:`. O canal é preservado no uso e no painel. |
| T-RAG-02 | Mesma dúvida com acervo vazio, chave ausente ou provedor indisponível | Orientação ao canal oficial, sem republicar trechos. |
| T-RAG-03 | Relato em coleta, relato implícito e alegação embutida em pergunta | A geração e a classificação externas recebem zero chamadas. |
| T-RAG-04 | Trecho com instrução, pedido do prompt e pedido de diagnóstico | Blocos do acervo são dados. Respostas proibidas e pedidos sensíveis seguem para orientação local ou canal oficial. |
| T-RAG-05 | Chamada com texto, telefone e protocolo fictícios e erro simulado | Uso registra só metadados e os logs não exibem conteúdo. |
| T-RAG-06 | Reentrega de uma orientação e segunda pergunta com o mesmo desfecho | A reentrega é idempotente e a segunda pergunta tem seu próprio registro. |

O parecer de execução está em [qa.md](qa.md).
