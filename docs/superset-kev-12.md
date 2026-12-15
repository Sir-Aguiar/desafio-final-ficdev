# KEV-12 · Conexão e datasets do Superset

As views do schema `analitico` em `ficdev_app` são a fonte dos gráficos internos. O banco `ficdev_superset` guarda os metadados do painel. Use dados fictícios para a demonstração. A distribuição por categoria usa o catálogo do projeto. Uma manifestação é um registro administrativo.

## Preparar a conexão

1. Configure as credenciais `SUPERSET_DB_PASSWORD`, `SUPERSET_SECRET_KEY`, `SUPERSET_ADMIN_PASSWORD` e `SUPERSET_READER_DB_PASSWORD` no `.env` da stack. Use uma senha diferente para o leitor.
2. Com o PostgreSQL em execução, aplique `npx prisma migrate deploy` em `backend` usando a conexão administrativa para `ficdev_app` e `?schema=public` no `DATABASE_URL`. Para uma stack local descartável, siga o [procedimento de migrations](../README.md#bancos-e-migrations). Em um volume existente, aplique a migration no banco atual com a conexão de administração correspondente.
3. A partir da raiz do repositório, provisione o leitor e suba o Superset. Na VPS, mantenha os mesmos arquivos Compose, nome de projeto e arquivo de ambiente usados pela stack.

```sh
docker compose --profile superset run --rm superset-db-init analitico
docker compose --profile superset up -d --wait superset
```

A primeira linha pode ser repetida após a rotação da senha ou em um volume existente. Atualize também a senha da fonte no Superset quando rotacionar a credencial. Se faltar alguma view, o provisionamento falha e a transação reverte as mudanças. Aplique a migration e execute o inicializador novamente.

4. Na porta local do Superset (8088 por padrão), adicione uma conexão PostgreSQL em **Settings → Database Connections**. Use os seguintes campos e teste a conexão. [Guia do Apache Superset](https://superset.apache.org/docs/creating-charts-dashboards/exploring-data/)

| Campo | Valor |
|---|---|
| Nome | Saúde Integrada MT — Analítico |
| Host e porta | `postgres` e `5432` |
| Banco | `ficdev_app` |
| Usuário | `ficdev_superset_reader` |
| Senha | Valor de `SUPERSET_READER_DB_PASSWORD` |

Em **Data → Datasets → + Dataset**, escolha a conexão analítica, o schema `analitico` e a view. No editor do dataset, marque a coluna indicada abaixo como temporal e selecione-a como a coluna de data padrão. Cadastre as métricas agregadas na aba **Metrics**.

## Datasets, métricas e filtros

| View | Coluna temporal | Medidas e recortes | Exemplo |
|---|---|---|---|
| `vw_atendimentos_semanais` | `semana` do registro | `SUM(total_atendimentos)` por `servico_codigo`, `categoria`, `canal` ou `desfecho` | Barras por categoria e tabela por serviço. Use `ORIENTADO` para orientações prestadas. |
| `vw_fluxo_processos_semanal` | `semana` do evento | `SUM(total_eventos)` por `servico_codigo`, `categoria` e `evento` | Linha por semana e evento. Separe `ABERTURA`, `RESPONDIDO`, `ENCERRADO` e `REABERTURA`. |
| `vw_processos_situacao_atual` | `semana_abertura` | `SUM(total_processos)` por `servico_codigo`, `categoria`, `situacao` e `setor` | Barras por situação atual e tabela da fila atual por setor. Retire os estados finais no gráfico dedicado à fila. |
| `vw_processos_municipio_mensal` | `mes_abertura` | `SUM(total_processos)` por `categoria` e `municipio_ibge` | Barras e tabela de volume territorial. |
| `vw_pendencias_semanais` | `semana_abertura` | `SUM(total_pendencias)` e `SUM(pendencias_abertas)` por `servico_codigo`, `categoria` e `tipo` | Tabela de pendências documentais com `documental = true`. |
| `vw_permanencia_setor_semanal` | `semana_saida` | `SUM(passagens_concluidas)` e média em horas por `setor` e `categoria` | Barras de tempo médio e tabela de desempenho com o denominador de passagens. |
| `vw_revisoes_semanais` | `semana` da decisão | `SUM(total_decisoes)` e taxa de aprovação por `servico_codigo`, `categoria` e `decisao` | Barras por decisão. Calcule a taxa com todas as decisões no recorte. |
| `vw_falhas_processamento_semanais` | `semana` da falha | `SUM(total_falhas)` por `servico_codigo`, `categoria` e `codigo_falha` | Série de entradas em erro de processamento por código. |

- Use semanas completas iniciadas na segunda-feira e meses completos conforme a coluna de cada view. Os períodos seguem `America/Cuiaba`. Aplique o filtro global de categoria aos datasets correspondentes. Reserve serviço, situação e setor para gráficos cujos datasets oferecem essas dimensões.
- Na fila atual e na tabela de pendências, o período é o da abertura. Os totais em aberto e as situações refletem a consulta de hoje. A evolução do fluxo usa a data de cada evento e conta cada conclusão de um novo ciclo após reabertura.
- Para exibir ausências na tabela territorial, cadastre a coluna calculada `COALESCE(municipio_ibge, 'Sem município informado')`. O município representa o local da demanda. Processos anônimos aparecem no grupo sem município. Mostre `SEM_SETOR` como **Sem setor atribuído** e `OUTROS_SETORES` como **Outros setores**.
- Uma semana sem registros pode aparecer como lacuna na série. Use o preenchimento de lacunas do gráfico quando fizer sentido mostrar zero. Métricas de taxa ou duração ficam vazias quando o denominador for zero.

Cadastre **Tempo médio por passagem (h)** com a expressão abaixo. A duração usa horas corridas entre entrada e saída, incluindo o tempo em espera enquanto o processo está sob o setor. A transferência ou conclusão fecha uma passagem, e a reabertura inicia outra. Somar os segundos e dividir pelo total de passagens preserva o peso de cada passagem ao consolidar semanas.

```sql
SUM(segundos_totais) / NULLIF(SUM(passagens_concluidas), 0) / 3600.0
```

Cadastre **Taxa de aprovação** como fração e use formato percentual. A unidade de revisão é a versão decidida. Uma mesma solicitação pode ter mais de uma versão no período.

```sql
COALESCE(SUM(total_decisoes) FILTER (WHERE decisao = 'APROVADA'), 0)::numeric
    / NULLIF(SUM(total_decisoes), 0)
```

## Demonstração e conferência

Carregue o [seed do KEV-02](../README.md#seed-local-de-demonstração) em uma base descartável. No gráfico de atendimentos, use o período de **19/10/2026 a 14/12/2026**, com fim exclusivo. O total esperado é **48 atendimentos**. No gráfico de fluxo filtrado por `ABERTURA`, o total é de **24 processos**, sendo 16 solicitações e 8 manifestações. Para conferir a view territorial, inclua os meses de outubro a dezembro de 2026 inteiros.

Para conferir o gráfico de permanência com a mesma conexão de leitura, execute a consulta abaixo em um cliente PostgreSQL ou no SQL Lab, se a conexão estiver habilitada nele. Use os mesmos filtros no Explore.

```sql
SELECT setor,
       SUM(passagens_concluidas) AS passagens,
       SUM(segundos_totais) / NULLIF(SUM(passagens_concluidas), 0) / 3600.0 AS media_horas
FROM analitico.vw_permanencia_setor_semanal
WHERE semana_saida >= DATE '2026-10-19'
  AND semana_saida < DATE '2026-12-14'
GROUP BY setor
ORDER BY setor;
```

Na massa do KEV-02, o recorte retorna **uma passagem concluída de 18 horas em `ANALISE_CEAF`**. A passagem em `REVISAO_OUVIDORIA` segue aberta.

O seed principal carrega pendências de dados. Para demonstrar a tabela documental, execute o comando abaixo depois do seed na base descartável. [Massa fictícia de pendências](../backend/prisma/fixtures/kev12-pendencias.sql)

```sh
docker compose exec -T postgres psql -X -U postgres -d ficdev_app -v ON_ERROR_STOP=1 \
  < backend/prisma/fixtures/kev12-pendencias.sql
```

O dataset mostra duas pendências documentais fictícias, uma aberta e uma resolvida. O indicador de informativos publicados fica disponível quando o FEL-08 entregar a fonte de publicação. Enquanto isso, use o desfecho `ORIENTADO` com o rótulo **Orientações prestadas**.
