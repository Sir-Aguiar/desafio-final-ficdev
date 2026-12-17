# Uso da OpenAI: consultas (F-26)

Tabela `operacao."UsoOpenAi"`: uma linha por chamada, sem texto, resposta, telefone, protocolo ou sessão. O custo é uma estimativa feita na gravação com `OPENAI_PRECO_ENTRADA` e `OPENAI_PRECO_SAIDA` (USD por 1 milhão de tokens); linhas antigas não mudam quando o preço muda. Rode com o usuário `ficdev_app_owner` ou outro com SELECT.

```sql
-- Por dia e canal: chamadas, tokens, custo e taxa de erro.
SELECT date_trunc('day', em) AS dia, canal,
       count(*) AS chamadas,
       sum("tokensEntrada") AS tokens_entrada, sum("tokensSaida") AS tokens_saida,
       round(sum("custoEstimadoUsd"), 4) AS custo_usd,
       round(100.0 * count(*) FILTER (WHERE NOT sucesso) / count(*), 1) AS erro_pct
  FROM operacao."UsoOpenAi"
 GROUP BY 1, 2 ORDER BY 1 DESC, 2;

-- Por workflow, etapa e modelo: custo médio, duração média e pico.
SELECT workflow, etapa, modelo, "versaoPrompt",
       count(*) AS chamadas,
       round(avg("custoEstimadoUsd"), 6) AS custo_medio_usd,
       round(avg("duracaoMs")) AS duracao_media_ms,
       max("duracaoMs") AS duracao_max_ms
  FROM operacao."UsoOpenAi"
 GROUP BY 1, 2, 3, 4 ORDER BY chamadas DESC;

-- Erros por código curto.
SELECT "codigoErro", count(*) FROM operacao."UsoOpenAi" WHERE NOT sucesso GROUP BY 1 ORDER BY 2 DESC;

-- Pico: chamadas por hora no dia.
SELECT date_trunc('hour', em) AS hora, count(*) FROM operacao."UsoOpenAi"
 WHERE em >= date_trunc('day', now()) GROUP BY 1 ORDER BY 2 DESC LIMIT 5;
```


A classificação de assunto (`WF-06`), a classificação de serviço e a geração (`WF-02`) usam `OPENAI_MODELO` (padrão `gpt-4.1-mini`) e os preços configuráveis de entrada e saída (padrão US$ 0,40 e US$ 1,60 por milhão). A consulta vetorial do backend usa `text-embedding-3-small`, com referência de US$ 0,02 por milhão de tokens de entrada. Consulte a [tabela do modelo de chat](https://developers.openai.com/api/docs/models/gpt-4.1-mini) e a [tabela do modelo de embedding](https://developers.openai.com/api/docs/models/text-embedding-3-small).

A OpenAI lista 14/01/2027 para o desligamento do modelo padrão. Ajuste modelo e preços em conjunto para a migração. [Calendário de descontinuações](https://developers.openai.com/api/docs/deprecations).
