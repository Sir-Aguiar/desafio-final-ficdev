# Indicadores do painel gerencial (RF07)

Especificação dos indicadores, dos 5 gráficos e das 5 tabelas do painel, e das views analíticas que os alimentam. Cartões: ANA-07 e ANA-08 (Ana), KEV-01, KEV-02 e KEV-12 (Kevin) e DAN-11 (Daniel).

Base: modelo do KEV-01, branch `Feat/Modelagem_Banco`, schema `operacao` em `ficdev_app`, **com o ajuste proposto na seção 2**. Os nomes de tabela e coluna seguem o Prisma (`"Processo"."abertoEm"`).

Regra geral: todo número do painel e da minuta gerencial vem de consulta ao banco. O modelo de linguagem recebe os valores prontos e não calcula nem completa nada.

---

## 1. Conceitos

**Unidade de contagem.** Solicitações e manifestações são linhas de `Processo`. Orientações sem processo são linhas de `Atendimento`. Os dois nunca são somados no mesmo número.

**Fluxo ou estoque.** Cada indicador declara um dos dois:

- **Fluxo:** conta eventos que ocorreram dentro do período filtrado, como processos abertos ou concluídos no período.
- **Estoque:** fotografia na data de extração, como processos hoje em "Aguardando complementação". O filtro de período não se aplica, e o painel mostra a data de extração ao lado do número.

**Concluído** = situação `RESPONDIDO` ou `ENCERRADO`. **Em aberto** = qualquer outra situação.

**Filtros comuns** (RF07):

| Filtro | Campo | Observação |
|---|---|---|
| Período | `abertoEm` para abertura; `encerradoEm` para conclusão; `registradoEm` para atendimentos; `abertaEm` para pendências | Datas no fuso `America/Cuiaba` |
| Categoria | `ServicoCategoria.categoriaCodigo` | Orientações, Solicitações, Manifestações |
| Situação | `Processo.situacao` | Só nos indicadores de processo |
| Serviço | `Servico.codigo` | SES01 a SES10 |
| Município | `Processo.municipioIbge` | Opcional |

**Duplicidades.**

- Reenvio da mesma abertura: o banco já impede, porque `operacaoAberturaId` é único e a repetição devolve o processo original. Não há tratamento adicional.
- Duas aberturas legítimas da mesma pessoa para o mesmo serviço contam como dois processos. O modelo não guarda referência do cidadão, então não é possível deduplicar por pessoa. Essa é uma limitação declarada.
- Histórico: cada passo é único por `(processoId, revisao)`. Contagens de movimentação não deduplicam.
- Pendências: a mesma exigência só pode estar aberta uma vez por processo (seção 2.2). Se for reaberta depois de resolvida, conta como nova pendência.

**Dados ausentes.**

| Campo | Quando falta | Tratamento |
|---|---|---|
| `municipioIbge` | Manifestação anônima ou município não informado | Agrupado como **"Não informado"**, incluído nos totais e mostrado como linha própria |
| `setorAtual` | Processo ainda sem setor | Agrupado como **"Sem setor"** |
| `encerradoEm` | Processo em aberto | Fora dos indicadores de tempo. O painel mostra o `n` usado no cálculo |
| `modalidade` | Solicitações (o campo é só de manifestações) | Fora do indicador de modalidade |
| `resolvidaEm` | Pendência ainda aberta | Fora do tempo de resolução; entra no estoque de pendências |

**Versão dos dados** (RF08): cada extração registra `extraido_em` (data e hora da consulta) e `ultimo_evento_em` (maior `registradaEm` ou `registradoEm` presente nos dados). A minuta gerencial cita os dois.

---

## 2. Ajuste proposto no modelo (KEV-01)

Duas lacunas do modelo atual impedem indicadores que o enunciado cobra. Esta seção traz a correção pronta para o Kevin aplicar na branch dele.

### 2.1 Situações do processo

A seção 9 do enunciado define os estados mínimos: Recebida → Em processamento → Aguardando revisão → Aprovada → Respondida, além de Aguardando complementação, Erro de processamento e Reprovada ou Em correção. A complementação e a correção voltam ao processamento, mantendo o histórico.

O enum atual não tem Aprovada, Respondida, Erro de processamento nem Reprovada. Proposta: acrescentar quatro valores.

```prisma
enum Situacao {
  RECEBIDO
  EM_TRIAGEM
  EM_ANALISE
  AGUARDANDO_COMPLEMENTO
  ERRO_PROCESSAMENTO   // novo
  EM_REVISAO
  EM_CORRECAO          // novo: minuta reprovada ou correção solicitada
  APROVADO             // novo: versão da resposta aprovada por servidor
  RESPONDIDO           // novo: versão aprovada disponibilizada ao cidadão
  ENCERRADO

  @@schema("operacao")
}
```

Correspondência com o enunciado:

| Estado do enunciado | Situação no modelo | Rótulo na interface |
|---|---|---|
| Recebida | `RECEBIDO` | Recebida |
| Em processamento | `EM_TRIAGEM`, `EM_ANALISE` | Em triagem, Em análise |
| Aguardando complementação | `AGUARDANDO_COMPLEMENTO` | Aguardando complementação |
| Erro de processamento | `ERRO_PROCESSAMENTO` | Erro de processamento |
| Aguardando revisão | `EM_REVISAO` | Aguardando revisão |
| Reprovada ou Em correção | `EM_CORRECAO` | Em correção |
| Aprovada | `APROVADO` | Aprovada |
| Respondida | `RESPONDIDO` | Respondida |
| (encerramento sem resposta) | `ENCERRADO` | Encerrada |

`ENCERRADO` continua existindo para casos fechados sem resposta de mérito, como fora de competência ou desistência.

A distinção entre "reprovada" e "correção solicitada" fica na decisão de revisão (KEV-09). Para o processo, as duas levam a `EM_CORRECAO` e voltam para análise.

**Transições.** Substitui o mapa `transicoes` de `backend/src/modules/processo/movimentacao.ts`:

```ts
const transicoes: Record<Situacao, readonly Situacao[]> = {
  RECEBIDO: ['EM_TRIAGEM', 'ERRO_PROCESSAMENTO'],
  EM_TRIAGEM: ['EM_ANALISE', 'AGUARDANDO_COMPLEMENTO', 'ERRO_PROCESSAMENTO'],
  EM_ANALISE: ['AGUARDANDO_COMPLEMENTO', 'EM_REVISAO', 'ERRO_PROCESSAMENTO'],
  AGUARDANDO_COMPLEMENTO: ['EM_ANALISE'],
  ERRO_PROCESSAMENTO: ['EM_TRIAGEM', 'EM_ANALISE'],
  EM_REVISAO: ['APROVADO', 'EM_CORRECAO', 'ENCERRADO'],
  EM_CORRECAO: ['EM_ANALISE'],
  APROVADO: ['RESPONDIDO'],
  RESPONDIDO: ['EM_ANALISE'],
  ENCERRADO: ['EM_ANALISE'],
};
```

**Regras de cada transição nova** (controladas pelo código, não pelo modelo de linguagem, como exige o RF11):

| Para | Quem move | Exige |
|---|---|---|
| `ERRO_PROCESSAMENTO` | Sistema ou agente | `motivo` com código padronizado (por exemplo `FALHA_EXTRACAO`, `LIMITE_TENTATIVAS`), nunca texto livre |
| Saída de `ERRO_PROCESSAMENTO` | Sistema, na retomada | Volta para a situação anterior ao erro, lida da movimentação |
| `APROVADO` | Servidor | `origem = 'SERVIDOR'` e `responsavelRef`. A decisão de revisão fica registrada no KEV-09 |
| `EM_CORRECAO` | Servidor | `origem = 'SERVIDOR'`, `responsavelRef` e `motivo` |
| `RESPONDIDO` | Sistema | Só depois de publicar a versão aprovada. Grava `encerradoEm` |
| `ENCERRADO` | Servidor | Como hoje: `responsavelRef` e `motivo`. Grava `encerradoEm` |
| Reabertura (de `RESPONDIDO` ou `ENCERRADO`) | Servidor | Como hoje: `responsavelRef` e `motivo`, evento `REABERTURA`, limpa `encerradoEm` |

### 2.2 Pendências estruturadas

Hoje, "Aguardando complementação" diz que falta algo, mas não o quê. Proposta: duas tabelas novas. Elas registram a exigência por código, sem texto livre do cidadão.

```prisma
enum TipoPendencia {
  DOCUMENTO_AUSENTE
  DOCUMENTO_ILEGIVEL
  DOCUMENTO_INVALIDO
  DADO_AUSENTE
  DADO_INCONSISTENTE

  @@schema("operacao")
}

// Documentos que cada serviço exige. A lista vem das regras de negócio,
// tiradas do acervo oficial (não inventar).
model RequisitoDocumental {
  id          String              @id @default(uuid()) @db.Uuid
  servicoId   String              @db.Uuid
  codigo      String
  nome        String
  obrigatorio Boolean             @default(true)
  ativo       Boolean             @default(true)
  servico     Servico             @relation(fields: [servicoId], references: [id], onDelete: Restrict)
  pendencias  PendenciaProcesso[]

  @@unique([servicoId, codigo])
  @@schema("operacao")
}

model PendenciaProcesso {
  id               String               @id @default(uuid()) @db.Uuid
  processoId       String               @db.Uuid
  tipo             TipoPendencia
  requisitoId      String?              @db.Uuid  // pendência de documento
  campo            String?                         // pendência de dado: código do campo do dicionário
  revisaoAbertura  Int                             // movimentação que levou a AGUARDANDO_COMPLEMENTO
  revisaoResolucao Int?
  abertaEm         DateTime             @default(now()) @db.Timestamptz(3)
  resolvidaEm      DateTime?            @db.Timestamptz(3)
  processo         Processo             @relation(fields: [processoId], references: [id], onDelete: Restrict)
  requisito        RequisitoDocumental? @relation(fields: [requisitoId], references: [id], onDelete: Restrict)

  @@index([processoId, resolvidaEm])
  @@schema("operacao")
}
```

Relações a acrescentar nos modelos existentes: `requisitos RequisitoDocumental[]` em `Servico` e `pendencias PendenciaProcesso[]` em `Processo`.

Restrições, na migration SQL do KEV-02:

```sql
-- Exatamente um alvo: documento ou campo.
ALTER TABLE operacao."PendenciaProcesso"
  ADD CONSTRAINT pendencia_alvo CHECK ((("requisitoId" IS NOT NULL)::int + ("campo" IS NOT NULL)::int) = 1);

-- A mesma exigência não fica aberta duas vezes no mesmo processo.
CREATE UNIQUE INDEX pendencia_aberta_unica
  ON operacao."PendenciaProcesso" ("processoId", COALESCE("requisitoId"::text, "campo"))
  WHERE "resolvidaEm" IS NULL;
```

Regras:

- Mover para `AGUARDANDO_COMPLEMENTO` exige pelo menos uma pendência aberta, criada na mesma transação com `revisaoAbertura` igual à revisão da movimentação.
- Sair de `AGUARDANDO_COMPLEMENTO` para `EM_ANALISE` marca como resolvidas (`resolvidaEm` e `revisaoResolucao`) as pendências atendidas. As não atendidas continuam abertas.
- A pendência pode ser criada pela conferência automática (WF-03) ou por um servidor. Em ambos os casos, entra pela API, que valida o código.
- Esse registro também alimenta o campo `pendencias` do dicionário de resposta (seção 9 do enunciado).

---

## 3. Indicadores

### IND-01 · Processos abertos
- **Tipo:** fluxo.
- **Fórmula:** `COUNT(*)` de `Processo` com `abertoEm` no período.
- **Quebras:** categoria, serviço, situação atual, município.
- **Uso:** KPI, G1, G3, T1, T2.

### IND-02 · Processos em aberto
- **Tipo:** estoque.
- **Fórmula:** `COUNT(*)` de `Processo` com `situacao NOT IN ('RESPONDIDO', 'ENCERRADO')`.
- **Uso:** KPI, T1, T4.

### IND-03 · Processos concluídos
- **Tipo:** fluxo.
- **Fórmula:** `COUNT(*)` de `Processo` com `situacao IN ('RESPONDIDO', 'ENCERRADO')` e `encerradoEm` no período, separando respondidos e encerrados sem resposta.
- **Uso:** G3, T1, T4.

### IND-04 · Distribuição por situação
- **Tipo:** estoque.
- **Fórmula:** `COUNT(*)` por `situacao` ÷ total de processos do recorte.
- **Denominador:** todos os processos que passam nos filtros de categoria, serviço e município, em qualquer situação.
- **Uso:** G2, T5.

### IND-05 · Tempo de processamento
- **Tipo:** fluxo (processos concluídos no período).
- **Fórmula:** `encerradoEm − abertoEm`, em horas. O painel mostra a **mediana** como valor principal, mais a média e o `n`.
- **Por que a mediana:** poucos processos muito demorados distorcem a média.
- **Reabertura:** um processo reaberto e concluído de novo usa o último `encerradoEm`. O tempo conta desde a abertura original.
- **Ausentes:** processos sem `encerradoEm` ficam fora. O `n` é exibido.
- **Uso:** KPI, G4, T1, T4.

### IND-06 · Pendências (aguardando complementação)
- **Tipo:** estoque.
- **Fórmula:** `COUNT(*)` com `situacao = 'AGUARDANDO_COMPLEMENTO'`, mais o percentual sobre IND-02 (processos em aberto).
- **Uso:** KPI, T3.

### IND-07 · Taxa de complementação
- **Tipo:** fluxo.
- **Fórmula:** processos abertos no período que tiveram pelo menos uma movimentação com `situacaoNova = 'AGUARDANDO_COMPLEMENTO'` ÷ IND-01.
- **Leitura:** quanto maior, mais pedidos chegam incompletos. É um indicador de domínio: mede o problema que a conferência documental (SES03) quer reduzir.
- **Uso:** T3.

### IND-08 · Tempo parado em complementação
- **Tipo:** estoque.
- **Fórmula:** para os processos hoje em `AGUARDANDO_COMPLEMENTO`, agora menos o `registradaEm` da movimentação que os levou a esse estado. Mediana em dias.
- **Uso:** T3.

### IND-09 · Permanência por setor
- **Tipo:** fluxo.
- **Fórmula:** em `MovimentacaoProcesso`, cada linha marca o setor (`setorNovo`) a partir de `registradaEm`. A permanência é o tempo até a movimentação seguinte do mesmo processo. Para a última movimentação de um processo em aberto, conta até agora; para a que concluiu o processo, não conta. Mediana por setor, em horas.
- **Denominador:** passagens por setor iniciadas no período.
- **Uso:** G4, T4.

### IND-10 · Transferências recebidas
- **Tipo:** fluxo.
- **Fórmula:** `COUNT(*)` de movimentações com `evento = 'TRANSFERENCIA'`, agrupado por `setorNovo`.
- **Uso:** T4.

### IND-11 · Taxa de reabertura
- **Tipo:** fluxo.
- **Fórmula:** processos com pelo menos uma movimentação `evento = 'REABERTURA'` no período ÷ processos concluídos no período (IND-03).
- **Leitura:** mede retrabalho depois da conclusão.
- **Uso:** T4.

### IND-12 · Manifestações por modalidade
- **Tipo:** fluxo.
- **Fórmula:** `COUNT(*)` de processos da categoria `MANIFESTACOES` por `modalidade` (identificada, sigilosa, anônima).
- **Sigilo:** não cruzar modalidade com município no painel. Uma contagem pequena de anônimas num município pode identificar a pessoa.
- **Uso:** T5.

### IND-13 · Resolução no atendimento
- **Tipo:** fluxo.
- **Fórmula:** atendimentos com `desfecho IN ('ORIENTADO', 'DOCUMENTOS_CONFERIDOS')` ÷ total de atendimentos no período.
- **Leitura:** parte das demandas resolvida pelo atendimento, sem abrir processo. Indicador de domínio.
- **Uso:** KPI, T1.

### IND-14 · Encaminhamento a canal externo
- **Tipo:** fluxo.
- **Fórmula:** atendimentos com `desfecho = 'ENCAMINHADO_CANAL_EXTERNO'` ÷ total de atendimentos no período.
- **Uso:** T1.

### IND-15 · Aprovações e reprovações das respostas individuais
- **Tipo:** fluxo.
- **Fórmula:** movimentações no período que saem de `EM_REVISAO`, contadas por destino: `APROVADO` (aprovações) e `EM_CORRECAO` (reprovações ou correções).
- **Taxa de aprovação na primeira revisão:** processos cuja primeira saída de `EM_REVISAO` foi para `APROVADO` ÷ processos com pelo menos uma saída de `EM_REVISAO`.
- **Depende de:** ajuste 2.1.
- **Uso:** KPI, T5.

### IND-16 · Exigências mais pendentes
- **Tipo:** fluxo.
- **Fórmula:** `COUNT(*)` de `PendenciaProcesso` com `abertaEm` no período, por requisito (documento) ou campo (dado), dentro de cada serviço. Percentual sobre os processos do serviço abertos no período.
- **Leitura:** mostra quais documentos mais faltam em cada serviço, o que orienta a melhoria das instruções ao cidadão.
- **Depende de:** ajuste 2.2.
- **Uso:** T3.

### IND-17 · Tempo de resolução de pendências
- **Tipo:** fluxo.
- **Fórmula:** `resolvidaEm − abertaEm` das pendências resolvidas no período. Mediana em dias, com `n`.
- **Depende de:** ajuste 2.2.
- **Uso:** T3.

### IND-18 · Erros de processamento
- **Tipo:** fluxo.
- **Fórmula:** movimentações com `situacaoNova = 'ERRO_PROCESSAMENTO'` no período, por `motivo` (código). Taxa = processos com pelo menos um erro ÷ IND-01.
- **Leitura:** saúde do processamento automático; complementa a auditoria do RF12.
- **Depende de:** ajuste 2.1.
- **Uso:** T5.

### Fora deste painel: aprovação do relatório gerencial
A revisão do próprio relatório gerencial (RF09) não é um `Processo`. Ela vem das decisões de revisão do KEV-09 e aparece na tela de revisão gerencial (ANA-11), não nos indicadores acima.

---

## 4. Cobertura do RF07

| O enunciado pede | Indicador |
|---|---|
| Quantidade de solicitações | IND-01, IND-02 |
| Distribuição por categoria | IND-01 por categoria (G1) |
| Distribuição por situação | IND-04 (G2, T5) |
| Pendências | IND-06, IND-07, IND-08, IND-16, IND-17 (T3) |
| Aprovações e reprovações | IND-15 |
| Tempo de processamento | IND-05, IND-09 (G4) |
| Indicadores do domínio | IND-07, IND-12, IND-13, IND-14, IND-16 |

---

## 5. Painel

**Linha de KPIs:** IND-01 (abertos no período), IND-02 (em aberto), IND-06 (pendências e %), IND-05 (mediana de tempo), IND-13 (resolução no atendimento), IND-15 (taxa de aprovação na primeira revisão).

### Gráficos

| ID | Gráfico | Tipo | Indicador | Observação |
|---|---|---|---|---|
| G1 | Processos por categoria e serviço | Barras empilhadas | IND-01 | Eixo: serviço; cor: categoria |
| G2 | Processos por situação | Barras horizontais | IND-04 | Ordem do fluxo: Recebida, Em triagem, Em análise, Aguardando complementação, Erro de processamento, Aguardando revisão, Em correção, Aprovada, Respondida, Encerrada |
| G3 | Evolução de aberturas e conclusões | Linhas | IND-01, IND-03 | Por dia até 31 dias de período; por semana acima disso |
| G4 | Tempo mediano por setor | Barras horizontais | IND-09 | Mostra o `n` de cada barra |
| G5 | Volume por município | Barras (10 maiores + "Outros" + "Não informado") | IND-01 | Mapa é opcional |

### Tabelas

| ID | Tabela | Linhas | Colunas |
|---|---|---|---|
| T1 | Serviços | Serviço (SES01 a SES10) | Abertos (IND-01), em aberto (IND-02), concluídos (IND-03), mediana de tempo (IND-05), resolução no atendimento (IND-13), canal externo (IND-14) |
| T2 | Municípios | Município, mais "Não informado" | Abertos (IND-01) total e por categoria, % do total |
| T3 | Pendências documentais | Serviço × exigência | Pendências abertas no período (IND-16), % dos processos do serviço, tempo de resolução (IND-17); por serviço: em complementação (IND-06), taxa de complementação (IND-07), tempo parado (IND-08) |
| T4 | Desempenho por setor | Setor, mais "Sem setor" | Em aberto (IND-02), concluídos (IND-03), permanência mediana (IND-09), transferências recebidas (IND-10), taxa de reabertura (IND-11) |
| T5 | Situação dos processos | Categoria | Uma coluna por situação (IND-04) e total; aprovações e reprovações (IND-15); erros de processamento (IND-18); para manifestações, quebra por modalidade (IND-12) |

**Nomes de município:** o banco guarda só o código IBGE. O painel precisa de uma tabela de referência com os 141 municípios de Mato Grosso, a partir de dados abertos do IBGE (DOC12).

---

## 6. Views propostas (KEV-12)

Proposta para o Kevin validar e ajustar. As views ficam num schema separado, `analytics`, e não expõem dado pessoal nem texto livre: ficam fora `protocolo`, `responsavelRef` e `motivo` (exceto o código de erro de processamento, que é padronizado).

O Superset se conecta a `ficdev_app` com um login só de leitura (nome sugerido: `ficdev_bi`), diferente de `ficdev_superset`, que é a base de metadados do próprio Superset. Como as views rodam com os privilégios do dono, esse login não precisa de acesso ao schema `operacao`.

```sql
CREATE SCHEMA IF NOT EXISTS analytics;

-- Um processo por linha.
CREATE OR REPLACE VIEW analytics.vw_processos AS
SELECT
  p.id                         AS processo_id,
  sc."categoriaCodigo"::text   AS categoria,
  s.codigo                     AS servico_codigo,
  s.nome                       AS servico_nome,
  p.situacao::text             AS situacao,
  p.situacao IN ('RESPONDIDO', 'ENCERRADO') AS concluido,
  p.modalidade::text           AS modalidade,
  COALESCE(p."setorAtual", 'Sem setor') AS setor_atual,
  p."municipioIbge"            AS municipio_ibge,
  p."abertoEm"                 AS aberto_em,
  p."encerradoEm"              AS encerrado_em,
  CASE WHEN p.situacao IN ('RESPONDIDO', 'ENCERRADO')
       THEN EXTRACT(EPOCH FROM p."encerradoEm" - p."abertoEm") / 3600.0
  END                          AS tempo_horas,
  p.revisao
FROM operacao."Processo" p
JOIN operacao."ServicoCategoria" sc ON sc.id = p."servicoCategoriaId"
JOIN operacao."Servico" s ON s.id = sc."servicoId";

-- Um passo do histórico por linha, com a permanência até o passo seguinte.
CREATE OR REPLACE VIEW analytics.vw_movimentacoes AS
SELECT
  m."processoId"               AS processo_id,
  m.revisao,
  m.evento::text               AS evento,
  m."situacaoAnterior"::text   AS situacao_anterior,
  m."situacaoNova"::text       AS situacao_nova,
  COALESCE(m."setorAnterior", 'Sem setor') AS setor_anterior,
  COALESCE(m."setorNovo", 'Sem setor')     AS setor_novo,
  m.origem,
  CASE WHEN m."situacaoNova" = 'ERRO_PROCESSAMENTO' THEN m.motivo END AS codigo_erro,
  m."registradaEm"             AS registrada_em,
  LEAD(m."registradaEm") OVER w AS proxima_em,
  -- Último passo: se concluiu o processo, não há permanência; se está em aberto, conta até agora.
  CASE
    WHEN LEAD(m."registradaEm") OVER w IS NULL
         AND m."situacaoNova" IN ('RESPONDIDO', 'ENCERRADO') THEN NULL
    ELSE EXTRACT(EPOCH FROM COALESCE(LEAD(m."registradaEm") OVER w, now()) - m."registradaEm") / 3600.0
  END                          AS permanencia_horas
FROM operacao."MovimentacaoProcesso" m
WINDOW w AS (PARTITION BY m."processoId" ORDER BY m.revisao);

-- Um atendimento por linha.
CREATE OR REPLACE VIEW analytics.vw_atendimentos AS
SELECT
  a.id                         AS atendimento_id,
  sc."categoriaCodigo"::text   AS categoria,
  s.codigo                     AS servico_codigo,
  s.nome                       AS servico_nome,
  a.acao::text                 AS acao,
  a.canal::text                AS canal,
  a.desfecho::text             AS desfecho,
  a."registradoEm"             AS registrado_em,
  a."processoId" IS NOT NULL   AS vinculado_a_processo
FROM operacao."Atendimento" a
JOIN operacao."ServicoCategoria" sc ON sc.id = a."servicoCategoriaId"
JOIN operacao."Servico" s ON s.id = sc."servicoId";

-- Uma pendência por linha.
CREATE OR REPLACE VIEW analytics.vw_pendencias AS
SELECT
  pe.id                        AS pendencia_id,
  pe."processoId"              AS processo_id,
  sc."categoriaCodigo"::text   AS categoria,
  s.codigo                     AS servico_codigo,
  pe.tipo::text                AS tipo,
  COALESCE(r.codigo, pe.campo) AS exigencia_codigo,
  COALESCE(r.nome, pe.campo)   AS exigencia_nome,
  pe."abertaEm"                AS aberta_em,
  pe."resolvidaEm"             AS resolvida_em,
  CASE WHEN pe."resolvidaEm" IS NOT NULL
       THEN EXTRACT(EPOCH FROM pe."resolvidaEm" - pe."abertaEm") / 86400.0
  END                          AS tempo_resolucao_dias
FROM operacao."PendenciaProcesso" pe
JOIN operacao."Processo" p ON p.id = pe."processoId"
JOIN operacao."ServicoCategoria" sc ON sc.id = p."servicoCategoriaId"
JOIN operacao."Servico" s ON s.id = sc."servicoId"
LEFT JOIN operacao."RequisitoDocumental" r ON r.id = pe."requisitoId";

GRANT USAGE ON SCHEMA analytics TO ficdev_bi;
GRANT SELECT ON ALL TABLES IN SCHEMA analytics TO ficdev_bi;
```

Ainda a criar: `analytics.municipios_mt`, com código IBGE e nome dos 141 municípios.

**Dados de demonstração (KEV-02):** para os gráficos fazerem sentido, o seed precisa de:

- processos espalhados por pelo menos 8 semanas, em vários serviços, municípios e setores;
- alguns em cada situação, inclusive erro de processamento, em correção, aprovada e respondida;
- algumas transferências e reaberturas;
- requisitos documentais dos serviços com processo (a lista vem das regras de negócio, tiradas do acervo) e pendências abertas e resolvidas sobre eles.

---

## 7. Pacote para a minuta gerencial (DAN-11)

O workflow do relatório não consulta tabelas soltas. Ele recebe os indicadores já calculados, neste formato:

```json
{
  "periodo": { "inicio": "2026-11-01", "fim": "2026-11-30", "fuso": "America/Cuiaba" },
  "filtros": { "categoria": null, "servico": null, "situacao": null, "municipio": null },
  "versao_dados": { "extraido_em": "2026-12-14T10:00:00-04:00", "ultimo_evento_em": "2026-12-14T09:41:12-04:00" },
  "indicadores": [
    {
      "id": "IND-05",
      "nome": "Tempo de processamento",
      "tipo": "fluxo",
      "valor": 52.4,
      "unidade": "horas (mediana)",
      "n": 37,
      "denominador": "processos concluídos no período",
      "quebras": [{ "servico_codigo": "SES01", "valor": 61.0, "n": 12 }]
    }
  ],
  "limitacoes": ["Sem deduplicação por cidadão: o modelo não guarda referência pessoal."]
}
```

A minuta só pode citar números que estejam nesse pacote. Indicador ausente aparece em `limitacoes`, não é estimado.

---

## 8. Decisões em aberto

| Questão | Com quem |
|---|---|
| Aplicar o ajuste da seção 2 (situações e pendências) no KEV-01 e na migration do KEV-02 | Kevin |
| Lista de requisitos documentais de cada serviço com processo, tirada do acervo | Ana, Felipe |
| WF-03 registrar as pendências pela API, com os códigos da lista | Daniel |
| Nome e permissões do login de leitura do Superset | Kevin, Daniel |
| Tabela de municípios de MT | Kevin (seed) |
| Painel no Superset ou, se ele não subir a tempo, gráficos direto no Next.js | Equipe |
