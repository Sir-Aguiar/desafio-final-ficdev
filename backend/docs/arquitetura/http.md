# HTTP, erro e ambiente

## Validação

`AppModule` registra `ZodValidationPipe` como `APP_PIPE`, vindo de `nestjs-zod`. Nenhum handler chama `schema.parse` de novo.

Falha de schema responde 400 com o formato do `nestjs-zod`, antes do service.

## Autenticação

O padrão da aplicação é rota autenticada. `JwtAuthGuard` e `RolesGuard` são `APP_GUARD`.

- Rota sem login: `@Public()` no handler ou no controller.
- Rota com papel: `@Roles(Role.ADMIN)` com o enum do Prisma.
- Usuário atual: `@CurrentUser() user: AuthUser`.

## Erros

A exceção da aplicação é `ApplicationError`, em `common/errors/application.error.ts`. O Nest não traduz essa classe sozinho: `main.ts` registra `ApplicationErrorFilter` entre os filters globais, e esse filter é quem monta a resposta.

```ts
export class ApplicationError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = ApplicationError.name;
  }
}
```

Quem chama passa o status HTTP e a mensagem em português. Quando a falha veio do Prisma, passa o erro original como `cause`.

| Situação                              | Onde nasce                                 | Status                               |
| ------------------------------------- | ------------------------------------------ | ------------------------------------ |
| Formato inválido                      | Zod pipe                                   | 400                                  |
| Registro ausente na regra             | `ApplicationError` no service              | 404                                  |
| Conflito de negócio                   | `ApplicationError` no service              | 409                                  |
| Sem permissão sobre o recurso         | `ApplicationError` no service              | 403                                  |
| `P2002` no repositório                | `ApplicationError` com a `cause`           | 409                                  |
| `P2025` no repositório                | `ApplicationError` com a `cause`           | 404                                  |
| Outro `PrismaClientKnownRequestError` | `ApplicationError.prismaErrorToHttpStatus` | status do mapa, mensagem da operação |

O filter responde com este envelope:

```ts
{
  error: {
    status: exception.status,
    message: exception.message,
    name: exception.name,
    timestamp: new Date().toISOString(),
    path: request.url,
  },
}
```

`PrismaClientExceptionFilter` e `PrismaValidationExceptionFilter` continuam registrados para um erro do Prisma que saia do repositório sem ter sido traduzido. No código novo, a tradução acontece no `catch` do repositório, antes de chegar neles.

## Paginação

`common/pagination/pagination.types.ts` exporta `paginationSchema`, `PaginationQuery`, `PaginatedResult` e `paginate`.

A resposta de lista é:

```ts
{
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
```

`totalPages` é no mínimo 1.

## Swagger

`main.ts` monta o documento com `cleanupOpenApiDoc` do `nestjs-zod`. A UI fica em `/api`.

Cada controller entra com `@ApiTags`. Operação autenticada declara `@ApiBearerAuth('bearer')`. O schema Zod gera o body e a query; não duplicar o contrato com `@ApiProperty`.

## Ambiente

`config/env.schema.ts` descreve o processo com Zod. `validateEnv` faz `safeParse` e, se falhar, lança `Error` com o caminho e a mensagem de cada issue.

`ConfigModule` valida na subida. `EnvService.get` é a única leitura tipada. `DATABASE_URL` é a exceção lida no construtor do `PrismaService`, porque o client nasce antes do container terminar de resolver o config.

CORS, porta e segredo vêm do schema. Valor obrigatório usa `.min(1)` com a mensagem do que falta. Número de porta usa `z.coerce.number()`.
