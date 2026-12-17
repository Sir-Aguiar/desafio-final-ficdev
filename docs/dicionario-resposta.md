# RF10 — Dicionário de resposta v1

O [esquema Zod](../backend/src/modules/item/dto/dicionario.ts) define o formato aceito. O backend monta o objeto com dados do processo. O painel recebe o campo `dicionario` em `GET /painel/itens/:id`. A consulta do cidadão não recebe esse objeto.

## Campos

Todas as chaves da raiz são obrigatórias. As listas podem estar vazias.

| Campo | Tipo e regra |
| --- | --- |
| `versao_esquema` | Inteiro fixo 1. Uma alteração incompatível exige outro esquema no discriminador. |
| `gerado_em` | Data e hora UTC da versão, em ISO 8601. |
| `protocolo` | Texto não vazio, igual ao do processo. |
| `categoria` | `orientacoes`, `solicitacoes` ou `manifestacoes`. |
| `servico_codigo` | Texto de SES01 a SES10. |
| `dados_extraidos` | Mapa de campos. Cada valor é nulo ou contém valor e origem textuais. Confiança opcional entre 0 e 1. |
| `verificacoes` | Lista de código, detalhe e resultado entre `ok`, `alerta`, `pendente` e `nao_aplicavel`. |
| `fontes` | Lista de identificador documental, título, versão e referência ao trecho. Vazia enquanto a orientação do RAG não tiver vínculo com o processo. |
| `pendencias` | Lista com tipo de pendência, requisito ou campo, e situação aberta ou resolvida. |
| `resultado_proposto` | Nulo ou triagem `VIAVEL` ou `NAO_VIAVEL` com motivo interno opcional. Só para solicitações. |
| `minuta_resposta` | Texto ou nulo antes da redação. Obrigatório para aprovar. |
| `versao` | Número da versão da resposta, a partir de 1. |
| `situacao` | Estado do processo conforme a seção 69.3 de [requisitos](requisitos.md). |
| `revisao` | Nula antes da decisão. Depois contém decisão, UUID do responsável, data, versão aprovada e justificativa. A versão aprovada é nula em correção ou reprovação. |

## Ciclo da resposta

A [migração](../backend/prisma/migrations/20261221000000_dicionario_resposta/migration.sql) adiciona uma coluna JSONB à versão da resposta. Para registros anteriores sem JSON, o painel monta uma representação com os dados disponíveis, sem reescrever o histórico.

A abertura cria a primeira versão. Salvar texto alterado cria outra. Decidir sobre o mesmo rascunho completa sua revisão. Se o responsável alterar o texto ao decidir, a decisão pertence à nova versão. A propriedade `versao` do item continua sendo o controle de concorrência das requisições ao painel.

Editar uma resposta publicada suspende a consulta do texto e do resultado até nova aprovação. A versão antiga mantém a data em que foi publicada. A consulta verifica o estado atual, o texto, o revisor e a versão antes da entrega.

Os [testes do contrato](../backend/src/modules/item/dicionario.spec.ts) incluem um exemplo serializável. Os [testes de integração](../backend/test/operacao.integration.ts) exercitam o ciclo no PostgreSQL.
