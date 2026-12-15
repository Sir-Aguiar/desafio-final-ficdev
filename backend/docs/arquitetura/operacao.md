# KEV-01 · Catálogo, processos e acervo institucional

O NestJS acessa o schema `operacao` em `ficdev_app` com uma instância de Prisma por processo. Os módulos exportam `CatalogoRepository`, `AtendimentoRepository`, `ProcessoRepository`, `UserRepository` e `DocumentoRepository` como contratos injetáveis. As regras e testes desta etapa usam esses contratos diretamente.

## Diagrama entidade-relacionamento

```mermaid
erDiagram
    Servico ||--o{ ServicoCategoria : oferece
    Categoria ||--o{ ServicoCategoria : classifica
    ServicoCategoria ||--o{ Atendimento : identifica
    ServicoCategoria ||--o{ Processo : abre
    Processo o|--|{ Atendimento : contextualiza
    Processo ||--|{ MovimentacaoProcesso : registra
    Servico ||--o{ Documento : referencia
    User o|..o{ Documento : cadastra
    Servico ||--o{ RequisitoDocumental : define
    Processo ||--o{ PendenciaProcesso : acompanha
    RequisitoDocumental o|..o{ PendenciaProcesso : fundamenta
    Processo ||--o{ VersaoRespostaProcesso : versiona

    Servico {
        uuid id PK
        string codigo UK
        string nome
        string descricao
        boolean ativo
        timestamp criadoEm
        timestamp atualizadoEm
    }
    Categoria {
        enum codigo PK
        string nome
    }
    ServicoCategoria {
        uuid id PK
        uuid servicoId FK
        enum categoriaCodigo FK
        boolean ativo
        enum_array acoesHabilitadas
    }
    Atendimento {
        uuid id PK
        uuid servicoCategoriaId FK
        uuid processoId FK "opcional"
        enum acao
        enum canal
        enum desfecho
        timestamp registradoEm
    }
    Processo {
        uuid id PK
        uuid operacaoAberturaId UK
        uuid servicoCategoriaId FK
        enum situacao
        int revisao
        enum modalidade "manifestações"
        string protocolo UK "opcional"
        string setorAtual
        string municipioIbge
        timestamp abertoEm
        timestamp encerradoEm
    }
    MovimentacaoProcesso {
        uuid id PK
        uuid processoId FK
        int revisao
        enum evento
        enum situacaoAnterior
        enum situacaoNova
        string setorAnterior
        string setorNovo
        string origem
        uuid responsavelRef
        string motivo
        timestamp registradaEm
    }

    User {
        uuid id PK
        text nome
        text email UK
        text senhaHash
        boolean ativo
        timestamptz criadoEm
        timestamptz atualizadoEm
    }

    Documento {
        uuid id PK
        text titulo
        text tipo
        uuid servicoId FK
        uuid cadastradoPorId FK "opcional"
        text descricao "opcional"
        text autor "opcional"
        date inicioVigencia "opcional"
        date fimVigencia "opcional"
        text[] tags
        text modeloEmbedding
        text chaveArquivo
        text nomeArquivo
        text mimeType
        integer tamanhoBytes
        boolean ativo
        timestamptz criadoEm
        timestamptz atualizadoEm
    }

    RequisitoDocumental {
        uuid id PK
        uuid servicoId FK "unicidade composta"
        text codigo "unicidade composta"
        text nome
        boolean obrigatorio
        boolean ativo
    }

    PendenciaProcesso {
        uuid id PK
        uuid processoId FK
        TipoPendencia tipo
        uuid requisitoId FK "alternativo a campo"
        text campo "alternativo a requisitoId"
        integer revisaoAbertura
        integer revisaoResolucao "opcional"
        timestamptz abertaEm
        timestamptz resolvidaEm "opcional"
    }

    VersaoRespostaProcesso {
        uuid id PK
        uuid processoId FK "unicidade composta"
        integer numero "unicidade composta"
        text conteudo
        timestamptz criadaEm
        DecisaoResposta decisao "opcional"
        uuid revisorRef "opcional"
        text justificativa "opcional"
        integer revisaoDecisao "opcional"
        timestamptz decididaEm "opcional"
        integer revisaoPublicacao "opcional"
        timestamptz publicadaEm "opcional"
    }
```

A lista de ações do vínculo aceita cada valor uma vez. A chave composta de serviço e categoria identifica uma única configuração. O registro do atendimento guarda a ação executada mesmo após a edição do catálogo. Cada processo nasce com um atendimento de abertura e uma movimentação na revisão 1. A chave composta de processo e revisão identifica cada passo do histórico.

## Contratos de persistência

| Operação | Comportamento |
| --- | --- |
| Usuários | Cadastrar com hash já calculado, consultar por ID ou e-mail, listar e desativar. O e-mail é convertido para minúsculas e tem espaços externos removidos antes de gravar ou consultar. Os retornos expõem os campos do cadastro sem o hash. |
| Documentos do acervo | Cadastrar os metadados de um arquivo já armazenado, consultar por ID, listar ativos por serviço ou no catálogo inteiro e desativar. O serviço é obrigatório. O responsável pelo cadastro é opcional e pode ser diferente do autor do documento. |
| Trechos do acervo | O script Python extrai o texto, gera o embedding do modelo informado e grava cada trecho com os metadados recebidos junto do arquivo. `ficdev_python` insere, consulta e apaga os trechos do mesmo documento. `ficdev_node` apenas consulta. O identificador do documento é opcional e não tem chave estrangeira, porque o cadastro do catálogo pode ainda não existir. |
| Catálogo | Criar um serviço com código único, editar os atributos mutáveis e configurar seus vínculos. Configurar um vínculo cria a categoria fixa quando necessário. A consulta de opções retorna ID e nome dos serviços ativos com ao menos uma ação habilitada. |
| Atendimento | Cada ação usa um vínculo ativo de serviço ativo. Orientação e conferência admitem processo opcional. Acompanhamento local requer manifestação identificada ou sigilosa. Orientação ao canal externo guarda o desfecho. |
| Abertura | A chamada representa um envio confirmado. O chamador fornece um UUID de operação estável entre tentativas. Processo, abertura e primeira movimentação são gravados na mesma transação. A repetição devolve o ID e o protocolo originais. |
| Identidade | Solicitação e manifestação identificada ou sigilosa recebem protocolo interno do MVP. Para a anônima, o chamador gera um UUID de operação exclusivo da confirmação final, independente da sessão e do canal. A persistência usa canal anônimo e omite município e protocolo. |
| Consulta e movimentação | Busca interna por ID ou protocolo, com histórico em ordem de revisão. Movimentações exigem a revisão lida pelo consumidor. Uma disputa sobre a mesma revisão retorna conflito. Encerramento e reabertura exigem referência opaca do servidor e justificativa. |

O protocolo é um identificador de consulta. O cartão de API aplicará a verificação do cidadão antes de divulgar os dados. O município refere-se ao local do fato ou demanda. O setor é identificado por código e o responsável por referência opaca. Usuários, vínculos de perfil por setor, participantes, minutas, versões de documentos e publicação têm cartões próprios.

## Catálogo inicial para validação

| Serviço | Categorias e ações |
| --- | --- |
| SES01 | Orientações · orientar. Solicitações · abrir. |
| SES02 | Orientações · orientar. |
| SES03 | Solicitações · conferir antes ou depois da abertura. |
| SES04 a SES08 | Orientações · orientar. |
| SES09 | Orientações · orientar. Manifestações · abrir. |
| SES10 | Manifestações · acompanhar localmente ou indicar o canal externo. |

O fluxo de homologação do n8n aceita iniciar CEAF em SES01, SES02 ou SES03. Na integração com a API, a confirmação de abertura deve usar o vínculo SES01/Solicitações. As ações anteriores conservam o serviço de origem. As estruturas de homologação são administradas separadamente em `chatbot_hml`.

## Transições

| Situação atual | Próximas situações |
| --- | --- |
| Recebido | Em triagem ou Erro de processamento |
| Em triagem | Em análise, Aguardando complemento ou Erro de processamento |
| Em análise | Aguardando complemento, Em revisão ou Erro de processamento |
| Aguardando complemento | Em análise, com resolução das pendências atendidas |
| Erro de processamento | Retomada pelo sistema para a situação anterior registrada no histórico |
| Em revisão | Aprovado, Em correção ou Encerrado |
| Em correção | Em análise |
| Aprovado | Respondido, com publicação da versão aprovada |
| Respondido ou Encerrado | Em análise, com evento de reabertura |

Uma transferência entre setores mantém a situação atual e incrementa a revisão. Uma falha entra pelo sistema com um motivo padronizado. Os códigos iniciais são `FALHA_EXTRACAO` e `LIMITE_TENTATIVAS`. A retomada usa a movimentação que registrou a falha. Encerrar e reabrir exigem servidor e motivo. A reabertura limpa a data de encerramento atual e conserva as movimentações anteriores.

A entrada em complementação usa ao menos uma pendência aberta do processo. Exigências ainda abertas preservam a revisão original. O retorno à análise resolve apenas as pendências informadas no comando. O banco distingue alvos documentais de códigos de campo e protege a unicidade das pendências abertas por exigência.

Uma resposta em análise ganha uma versão de conteúdo imutável. O servidor registra a decisão sobre a versão mais recente em revisão. A publicação interna grava `RESPONDIDO`, a versão publicada e a data de conclusão na mesma transação. A consulta interna devolve a última publicação, inclusive durante uma reabertura. Manifestações anônimas concluem por encerramento administrativo. A verificação de identidade para consulta pelo cidadão pertence aos cartões de API.

## Verificação com PostgreSQL 17

Na pasta `backend`, instale as dependências com `npm ci`. Execute `npm run build`, `npm test` e `npm run test:e2e`. O build gera o Prisma Client para o backend e para a imagem Docker.

Para a integração, use um PostgreSQL 17 **descartável** com pgvector e os papéis criados pelo init do Compose. Configure `TEST_POSTGRES_ADMIN_URL`, `TEST_POSTGRES_NODE_URL` e `TEST_POSTGRES_PYTHON_URL`. Execute `npm run test:integracao`. A suíte cria uma base aleatória de propriedade de `ficdev_app_owner`, aplica a migration com `prisma migrate deploy`, verifica os privilégios dos dois logins de execução e remove a base ao terminar. Os casos de persistência usam `ficdev_node`.

A primeira migration do KEV-02 aplica o DER e ativa o pgvector. O procedimento de deploy está no [README da stack](../../../README.md#bancos-e-migrations).

### Evidência da migration inicial

Em 14/12/2026, um volume descartável do Compose iniciou com PostgreSQL 17.12. O primeiro `prisma migrate deploy` aplicou `20261214000000_init_operacao` e o segundo retornou `No pending migrations to apply`. A consulta em `ficdev_app` confirmou 11 tabelas em `operacao`, uma migration concluída no histórico e a extensão `vector` na versão 0.8.2. A consulta `vector_dims('[1,2,3]'::vector)` devolveu 3.

Os 16 testes de integração passaram, incluindo a propriedade das tabelas por `ficdev_app_owner`, as restrições de acesso dos papéis de execução e os fluxos de pendência, revisão e publicação.

### Seed de demonstração do KEV-02

A massa contém 10 serviços, 3 categorias, 12 vínculos, 2 operadores fictícios inativos, 24 processos e 48 atendimentos. São 16 solicitações no SES01 e 8 manifestações no SES09, com aberturas distribuídas em oito semanas fixas de `America/Cuiaba`. Cada processo tem um atendimento de abertura. Os 24 atendimentos independentes se dividem entre orientação, conferência e encaminhamento externo.

Os processos cobrem as dez situações, as três modalidades de manifestação, setores, três municípios, transferências, reaberturas, erros, complementação e publicação. As manifestações anônimas têm somente o atendimento de abertura, em canal anônimo, com município e protocolo nulos. As respostas de demonstração têm conteúdo fictício.

A massa inicial cobre pendências de dados abertas e resolvidas. A carga de requisitos e pendências documentais depende da lista validada do acervo oficial por Ana ou Felipe. O dataset de informativos publicados fica com FEL-08 e KEV-12. As consultas que usarem atendimentos devem distinguir orientações de informativos publicados.

`npm run test:integracao` cria duas bases descartáveis para o teste do seed usando `TEST_POSTGRES_ADMIN_URL`. A suíte confere o deploy inicial e o segundo deploy sem alterações, compara todos os registros das 11 tabelas e repete a carga concorrentemente em uma base. Também verifica a cobertura da massa e as relações entre processos, atendimentos, movimentações, pendências e versões de resposta.

#### Evidência de reprodução

Em 14/12/2026, dois projetos Compose descartáveis iniciaram apenas o PostgreSQL 17.12, cada um com um volume vazio. Em ambos, `npx prisma migrate deploy` aplicou `20261214000000_init_operacao` na primeira execução e retornou `No pending migrations to apply` na segunda. O histórico em `public._prisma_migrations` manteve a mesma migration concluída e o mesmo checksum. As 11 tabelas operacionais ficaram sob `ficdev_app_owner`. A extensão instalada foi `vector` 0.8.2 e `public.vector_dims('[1,2,3]'::public.vector)` retornou 3.

As consultas de verificação compararam o catálogo do banco e os registros ordenados das 11 tabelas. Os resultados foram iguais entre os dois volumes e após repetir `npx prisma db seed` no primeiro volume. A massa confirmou 24 processos, 48 atendimentos, 114 movimentações, 3 pendências e 15 versões de resposta. O SHA-256 dos registros em JSON ordenado foi `c0e8a1935c15efafd7e278a665a801e2cc8df081e032915a5f9b6cc4cc438d1b` nas três leituras.

O arquivo `n8n/schema.sql` manteve o blob Git `9c3e8d6845079ec5dba41138e5b3481de8b70c7b`, e a validação manteve `frontend` e `n8n` fora das mudanças de schema.

O build, os 16 testes unitários, o teste e2e e os 19 testes de integração passaram. A integração confirmou a repetição concorrente do seed e verificou que `ficdev_node` e `ficdev_python` rejeitam DDL e acesso ao histórico Prisma.
