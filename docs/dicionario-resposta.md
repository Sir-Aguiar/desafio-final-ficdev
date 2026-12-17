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
| `fontes` | Lista de identificador documental, título, versão e referência ao trecho. Vazia quando o revisor não selecionou evidências. |
| `pendencias` | Lista com tipo de pendência, requisito ou campo, e situação aberta ou resolvida. |
| `resultado_proposto` | Nulo ou triagem `VIAVEL` ou `NAO_VIAVEL` com motivo interno opcional. Só para solicitações. |
| `minuta_resposta` | Texto ou nulo antes da redação. Obrigatório para aprovar. |
| `versao` | Número da versão da resposta, a partir de 1. |
| `situacao` | Estado do processo conforme a seção 69.3 de [requisitos](requisitos.md). |
| `revisao` | Nula antes da decisão. Depois contém decisão, UUID do responsável, data, versão aprovada e justificativa. A versão aprovada é nula em correção ou reprovação. |

## Ciclo da resposta

A [migração](../backend/prisma/migrations/20261221000000_dicionario_resposta/migration.sql) adiciona uma coluna JSONB à versão da resposta. Para registros anteriores sem JSON, o painel monta uma representação com os dados disponíveis, sem reescrever o histórico.

A abertura cria a primeira versão com minuta, proposta e revisão nulas. A ficha de triagem entregue como comprovante não preenche o texto de publicação. Salvar texto ou fontes diferentes cria uma versão. Decidir sobre o mesmo rascunho completa sua revisão. Se o responsável alterar o texto ao decidir, a decisão pertence à nova versão. A propriedade `versao` do item continua sendo o controle de concorrência das requisições ao painel.

Editar uma resposta publicada suspende a consulta do texto e do resultado até nova aprovação. A versão antiga mantém a data em que foi publicada. A consulta verifica o estado atual, o texto, o revisor e a versão antes da entrega.

## Uso no painel e na conversa

Aplique também a [migração de complementos](../backend/prisma/migrations/20261222000000_complemento_rf10/migration.sql). No painel, abra o protocolo em `/manifestacoes`. O detalhe reúne o dicionário, as versões anteriores, as decisões e as movimentações. O estado interno distingue aprovação de publicação. A consulta pública usa os rótulos da seção 69.3 e a data do último andamento em Cuiabá.

1. Para pedir informações, salve a minuta, preencha **Informação necessária** e use **Solicitar complemento**. O servidor confere a versão do item em `POST /painel/itens/:id/complemento` e grava a orientação pública na pendência.
2. Na conversa web em `/atendimento/conversa` ou no WhatsApp, envie `consultar MT-EXEMPLO` substituindo o protocolo. A web permite consultar pelo protocolo. O WhatsApp exige o número de origem. Apenas a sessão de origem recebe a instrução para complementar. A aba mantém o vínculo após expirar a coleta. Fechar a aba ou apagar a conversa encerra o vínculo web.
3. Copie o comando exibido e acrescente a informação, por exemplo `complementar MT-EXEMPLO 3 Informação fictícia`. O número identifica a revisão de abertura da pendência. O limite é de 2.000 caracteres. A resolução retorna o processo à análise. Repetir o mesmo complemento não duplica o registro.
4. Em **Buscar fontes**, pesquise por título ou texto no índice do RAG. Selecione até cinco trechos do serviço. O backend confere a vigência e a atividade na gravação e na decisão. A versão identifica a atualização do cadastro em UTC. A referência inclui UUID e SHA-256 dos metadados e do conteúdo do trecho. A orientação geral do chatbot não vincula automaticamente fontes a um pedido.
5. Escreva a minuta pública, revise e decida. O texto aprovado deve ser autossuficiente. A consulta não acrescenta o resultado interno da triagem. A validação bloqueia padrões de dados pessoais, cópias de campos privados e determinadas promessas e orientações clínicas. A análise humana continua indispensável em texto livre.

A consulta usa somente `protocolo`, `situacao`, `atualizadoEm`, `pendencias` e `minuta_resposta`. O cidadão recebe a mensagem formatada. Dados extraídos, decisões, justificativas e complementos recebidos ficam no painel autenticado.

Os [testes do contrato](../backend/src/modules/item/dicionario.spec.ts) incluem um exemplo serializável. Os [testes de integração](../backend/test/operacao.integration.ts) exercitam o ciclo no PostgreSQL.
