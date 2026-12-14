# KEV-01 · Catálogo e processos administrativos

O NestJS acessa o schema `operacao` em `ficdev_app` com uma instância de Prisma por processo. Os módulos exportam `CatalogoRepository`, `AtendimentoRepository` e `ProcessoRepository` como contratos injetáveis. As regras e testes desta etapa usam esses contratos diretamente.

## Diagrama entidade-relacionamento

```mermaid
erDiagram
    Servico ||--o{ ServicoCategoria : oferece
    Categoria ||--o{ ServicoCategoria : classifica
    ServicoCategoria ||--o{ Atendimento : identifica
    ServicoCategoria ||--o{ Processo : abre
    Processo o|--|{ Atendimento : contextualiza
    Processo ||--|{ MovimentacaoProcesso : registra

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
```

A lista de ações do vínculo aceita cada valor uma vez. A chave composta de serviço e categoria identifica uma única configuração. O registro do atendimento guarda a ação executada mesmo após a edição do catálogo. Cada processo nasce com um atendimento de abertura e uma movimentação na revisão 1. A chave composta de processo e revisão identifica cada passo do histórico.

## Contratos de persistência

| Operação | Comportamento |
| --- | --- |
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
| Recebido | Em triagem |
| Em triagem | Em análise ou Aguardando complemento |
| Aguardando complemento | Em análise |
| Em análise | Aguardando complemento ou Em revisão |
| Em revisão | Em análise ou Encerrado |
| Encerrado | Em análise, com evento de reabertura |

Uma transferência entre setores mantém a situação atual e incrementa a revisão. Um caso encerrado pode ser reaberto antes de outra transferência. A reabertura limpa a data de encerramento atual e conserva a movimentação de encerramento no histórico. A liberação de uma resposta ao cidadão depende da revisão da versão da minuta em seu cartão específico.

## Verificação com PostgreSQL 17

Na pasta `backend`, instale as dependências com `npm ci`. Execute `npm run build`, `npm test` e `npm run test:e2e`. O build gera o Prisma Client para o backend e para a imagem Docker.

Para a integração, defina `TEST_POSTGRES_ADMIN_URL` com a conexão administrativa de uma instância **descartável** de PostgreSQL 17. Execute `npm run test:integracao`. A suíte cria uma base com nome aleatório, materializa as seis tabelas com `prisma db push` nessa base e concede a um login temporário apenas o uso do schema e a leitura, inclusão e atualização das tabelas. A aplicação NestJS usa esse login nos testes. Ao terminar, a suíte remove a base e o login criados por ela.

A primeira migration versionada, o seed de demonstração e os grants da base compartilhada serão entregues no KEV-02. A aplicação só abre a conexão ao iniciar.
