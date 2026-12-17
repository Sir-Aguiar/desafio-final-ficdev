# Indicadores do painel gerencial (RF07)

Indicadores do painel, como estão implementados: de onde vêm os dados, como cada número é calculado e em qual painel aparece. Cartões: ANA-06 a ANA-09 (painéis), KEV-12 (views) e DAN-11 (minuta gerencial).

Regra geral: todo número vem de consulta ao banco. O modelo de linguagem não calcula nem completa indicadores; a minuta gerencial só pode citar valores já calculados (seção 8).

---

## 1. Onde estão

Os painéis são do Apache Superset e aparecem em iframe nas páginas do gestor, com token de convidado (README, seção "Painéis de indicadores no sistema"). Os arquivos versionados ficam em `docker/superset/paineis/`.

| Painel | Identificador | Página do sistema | Filtros |
|---|---|---|---|
| Visão geral | `simt-visao-geral` | Painel (`/painel`) | Período, Categoria, Situação |
| Solicitações | `simt-solicitacoes` | Solicitações (`/solicitacoes`) | Período, Serviço |
| Manifestações | `simt-manifestacoes` | Pedidos e manifestações (`/manifestacoes`) | Período, Situação |
| Orientações | `simt-orientacoes` | Informativos (`/informativos`) | Período, Serviço, Canal |

Cada painel termina com o bloco "Como os números são calculados", que repete, para o usuário, as fórmulas e o tratamento de ausentes descritos aqui.

---

## 2. Fonte dos dados

### 2.1 Views do schema `analitico` (KEV-12)

O Superset lê só as views abaixo, em `ficdev_app`, com o login `ficdev_superset_reader` (somente leitura). As views já vêm **agregadas por semana ou mês** e não têm protocolo, nome, contato, texto livre nem modalidade da manifestação. Migration: `20261214200000_analitico_superset`. Guia: [superset-kev-12.md](superset-kev-12.md).

| View | Grão | Coluna de data | Dimensões | Medidas |
|---|---|---|---|---|
| `vw_atendimentos_semanais` | semana do atendimento | `semana` | serviço, categoria, canal, desfecho | `total_atendimentos` |
| `vw_fluxo_processos_semanal` | semana do evento | `semana` | serviço, categoria, evento | `total_eventos` |
| `vw_processos_situacao_atual` | semana da abertura | `semana_abertura` | serviço, categoria, situação de hoje, setor | `total_processos` |
| `vw_processos_municipio_mensal` | mês da abertura | `mes_abertura` | categoria, município (IBGE) | `total_processos` |
| `vw_pendencias_semanais` | semana da abertura da pendência | `semana_abertura` | serviço, categoria, tipo, documental | `total_pendencias`, `pendencias_abertas` |
| `vw_permanencia_setor_semanal` | semana da saída do setor | `semana_saida` | setor, categoria | `passagens_concluidas`, `segundos_totais` |
| `vw_revisoes_semanais` | semana da decisão | `semana` | serviço, categoria, decisão | `total_decisoes` |
| `vw_falhas_processamento_semanais` | semana da falha | `semana` | serviço, categoria, código da falha | `total_falhas` |

Na `vw_fluxo_processos_semanal`, o evento é `ABERTURA`, `REABERTURA` ou a situação para a qual o processo mudou (por exemplo `RESPONDIDO` e `ENCERRADO`).

### 2.2 Datasets do Superset

Cada view é um dataset com a coluna de data padrão acima (é o que faz o filtro de período funcionar), métricas cadastradas e colunas calculadas com rótulos em português (categoria, serviço, situação, evento, setor, município, decisão, tipo, desfecho, canal).

| Métrica | Expressão | Dataset |
|---|---|---|
| Atendimentos | `SUM(total_atendimentos)` | atendimentos |
| Resolução no atendimento | atendimentos `ORIENTADO` ou `DOCUMENTOS_CONFERIDOS` ÷ `SUM(total_atendimentos)` | atendimentos |
| Eventos | `SUM(total_eventos)` | fluxo de processos |
| Processos | `SUM(total_processos)` | situação atual; municípios |
| Pendências / Pendências abertas | `SUM(total_pendencias)` / `SUM(pendencias_abertas)` | pendências |
| Passagens concluídas | `SUM(passagens_concluidas)` | permanência por setor |
| Tempo médio por passagem (h) | `SUM(segundos_totais) / NULLIF(SUM(passagens_concluidas), 0) / 3600` | permanência por setor |
| Decisões | `SUM(total_decisoes)` | revisões |
| Taxa de aprovação | decisões `APROVADA` ÷ `SUM(total_decisoes)` | revisões |
| Falhas | `SUM(total_falhas)` | falhas de processamento |

---

## 3. Conceitos

**Unidade de contagem.** Solicitações e manifestações são processos. Orientações sem processo são atendimentos. Os dois nunca são somados no mesmo número.

**Fluxo ou estoque.**

- **Fluxo:** conta eventos ocorridos no período filtrado (aberturas, conclusões, decisões, atendimentos).
- **Estoque:** situação de hoje (processos em aberto, pendências abertas). Nas views de situação atual e de pendências, o período filtra pela **data de abertura**; a situação é sempre a da consulta.

**Período.** Semanas começam na segunda-feira e meses no dia 1º, no fuso `America/Cuiaba`. Uma semana sem registros aparece como lacuna nos gráficos de evolução.

**Duplicidades.**

- Reenvio da mesma abertura não cria novo processo: a abertura é idempotente.
- Pedidos diferentes da mesma pessoa contam separadamente, porque o painel não tem referência pessoal. Limitação declarada.
- Na evolução do fluxo, cada conclusão de um novo ciclo, depois de reabertura, conta de novo.

**Ausentes.**

| Caso | Como aparece |
|---|---|
| Processo sem município (inclui anônimas) | **Sem município informado** |
| Processo sem setor | **Sem setor atribuído** |
| Setor fora da lista nomeada | **Outros setores** |
| Taxa ou tempo com denominador zero | vazio, nunca zero |

---

## 4. Indicadores implementados

| Indicador | Cálculo | Denominador | Tipo | Onde aparece |
|---|---|---|---|---|
| Aberturas no período | eventos `ABERTURA` | — | fluxo | Visão geral (KPI); Solicitações e Manifestações (KPI, por categoria) |
| Processos em aberto | processos fora de `RESPONDIDO` e `ENCERRADO` | — | estoque | Visão geral, Solicitações e Manifestações (KPI) |
| Evolução de aberturas e conclusões | eventos `ABERTURA`, `RESPONDIDO` e `ENCERRADO` por semana | — | fluxo | Visão geral (linhas) |
| Eventos por serviço | eventos por serviço e tipo de evento, com total (inclui reaberturas) | — | fluxo | Visão geral (tabela Serviços) |
| Distribuição por situação | processos por situação de hoje | todos os processos do recorte | estoque | Visão geral e Manifestações (barras) |
| Fila atual | processos em aberto por situação × setor | — | estoque | Visão geral (tabela) |
| Pendências abertas | `SUM(pendencias_abertas)` | — | estoque | Visão geral e Solicitações (KPI) |
| Pendências documentais | pendências de documento por serviço e tipo, total e abertas | — | fluxo e estoque | Solicitações (tabela) |
| Tempo médio por passagem | horas em cada setor ÷ passagens concluídas | passagens concluídas | fluxo | Visão geral e Solicitações (KPI); Solicitações (barras e tabela por setor) |
| Taxa de aprovação | decisões `APROVADA` ÷ todas as decisões | versões decididas | fluxo | Visão geral, Solicitações e Manifestações (KPI) |
| Decisões de revisão | decisões por tipo (aprovada, reprovada, correção solicitada) | — | fluxo | Solicitações (barras) |
| Atendimentos por categoria e desfecho | atendimentos por categoria e desfecho | — | fluxo | Visão geral (barras empilhadas) |
| Orientações prestadas | atendimentos com desfecho `ORIENTADO` | — | fluxo | Orientações (KPI e barras por semana) |
| Resolução no atendimento | (orientados + documentos conferidos) ÷ atendimentos | todos os atendimentos | fluxo | Orientações (KPI) |
| Encaminhamento a canal externo | atendimentos `ENCAMINHADO_CANAL_EXTERNO` | — | fluxo | Manifestações e Orientações (KPI) |
| Atendimentos por serviço e desfecho | atendimentos por serviço × desfecho, com total | — | fluxo | Orientações (tabela) |
| Volume por município | processos por município | — | fluxo | Manifestações (barras e tabela município × mês) |

Taxas e médias usam a soma das medidas no recorte (soma das horas ÷ soma das passagens; aprovações ÷ decisões), e não a média das semanas, para cada passagem ou decisão ter o mesmo peso.

---

## 5. Cobertura do RF07

| O enunciado pede | Como está atendido |
|---|---|
| 5 gráficos | 9 gráficos nos 4 painéis |
| 5 tabelas | 6 tabelas: Serviços, Fila atual, Pendências documentais, Desempenho por setor, Municípios, Atendimentos por serviço e desfecho |
| Filtros por período, categoria e situação | Período em todos os painéis; Categoria na Visão geral (nos outros a categoria é fixa); Situação nos blocos de situação |
| Quantidade de solicitações | Aberturas no período; Processos em aberto |
| Distribuição por categoria e situação | Atendimentos por categoria e desfecho; Processos por situação atual |
| Pendências | Pendências abertas; Pendências documentais |
| Aprovações e reprovações | Taxa de aprovação; Decisões de revisão |
| Tempo de processamento | Tempo médio por passagem em cada setor |
| Indicadores do domínio | Resolução no atendimento, encaminhamento a canal externo, pendências documentais, volume por município |
| Denominadores, duplicidades e ausentes explícitos | Seções 3 e 4 deste documento e o bloco "Como os números são calculados" em cada painel |

---

## 6. Especificados e não implementados

A especificação inicial (14/12) previa views com uma linha por processo. O KEV-12 implementou views agregadas, sem dado pessoal, e alguns indicadores ficaram de fora:

| Indicador previsto | Situação | Motivo |
|---|---|---|
| Tempo total de processamento (abertura → conclusão, mediana) | Não implementado | As views não guardam a data de conclusão por processo. O painel usa o tempo médio por passagem em cada setor |
| Taxa de complementação e tempo parado em complementação | Não implementado | Exigem o histórico por processo |
| Transferências recebidas e taxa de reabertura | Parcial | Reaberturas aparecem como evento na tabela Serviços, sem taxa |
| Manifestações por modalidade | Excluído de propósito | Sigilo: as views não têm modalidade, e o painel não a cruza com município |
| Exigências mais pendentes, por documento, e tempo de resolução de pendências | Parcial | A view agrega por tipo de pendência, não por documento exigido |
| Erros de processamento | Disponível, fora dos painéis | A view `vw_falhas_processamento_semanais` existe; pode virar um bloco no painel |

---

## 7. Ajustes de modelo adotados

Duas propostas desta especificação foram adotadas no modelo `operacao` (KEV-01 e KEV-02). Detalhes em [backend/docs/arquitetura/operacao.md](../backend/docs/arquitetura/operacao.md).

- **Situações mínimas do enunciado (seção 9):** `ERRO_PROCESSAMENTO`, `EM_CORRECAO`, `APROVADO` e `RESPONDIDO`, com transições controladas pela aplicação.
- **Pendências estruturadas:** `RequisitoDocumental` e `PendenciaProcesso`, por tipo e item, sem texto livre do cidadão.

---

### Orientações da conversa

A fachada registra `Atendimento` com ação `ORIENTAR` quando o resultado do WF-02 é uma orientação e há vínculo operacional do serviço. O filtro de canal mostra o chat web no valor existente Portal, o WhatsApp em Atendimento virtual e a trilha de demonstração em Homologação. O recebimento e o registro de uso preservam os canais originais `WEB` e `WHATSAPP`.

Orientações com fonte e orientação ao canal oficial sem fonte contam no painel. O indicador contabiliza o turno. O acompanhamento individual pelo servidor é tratado na etapa 4 do plano do Daniel.

## 8. Pacote para a minuta gerencial (RF08)

A minuta do relatório gerencial recebe os indicadores já calculados e só pode citar números que estejam no pacote. Indicador ausente vai para `limitacoes`, e não é estimado.

```json
{
  "periodo": { "inicio": "2026-11-01", "fim": "2026-11-30" },
  "filtros": { "categoria": null },
  "versaoDados": { "extraidoEm": "2026-12-01T08:00:00-04:00", "ultimoEventoEm": "2026-11-30T17:00:00-04:00" },
  "indicadores": [
    { "id": "taxa_aprovacao", "nome": "Taxa de aprovação", "valor": 0.727, "unidade": "fração", "denominador": "versões decididas no período", "n": 11 }
  ],
  "fontes": [],
  "limitacoes": ["Pedidos da mesma pessoa contam separadamente: o painel não tem referência pessoal."],
  "texto": "..."
}
```

Situação em 17/12/2026:

- A API que recebe a minuta (`POST /v1/relatorios/minutas`) e a revisão com dados reais (KEV-09) estão na `develop`. A tela `/painel/relatorios` lista, edita e grava as decisões no banco.
- A geração da minuta a partir dos indicadores (DAN-11) não está implementada. Até lá, o botão "Gerar minuta" fica desativado e a fila só recebe minutas enviadas pela API.

---

## 9. Limitações

- **Municípios:** os rótulos cobrem 5 municípios (Cuiabá, Várzea Grande, Rondonópolis, Sinop e Tangará da Serra). Os demais aparecem pelo código IBGE até a tabela oficial dos 141 municípios ser carregada.
- **Setores:** a view nomeia `ANALISE_CEAF` e `REVISAO_OUVIDORIA`; os demais aparecem como **Outros setores**.
- **Dados:** no ambiente local, os números são os do seed de demonstração (oito semanas a partir de 19/10/2026). Em produção, refletem os registros reais da VPS.
- **Pessoas:** sem deduplicação por cidadão (seção 3).
- **Disponibilidade:** os painéis dependem do Superset no ar e configurado (docs/deploy-vps.md, seção "Painéis do Superset").
