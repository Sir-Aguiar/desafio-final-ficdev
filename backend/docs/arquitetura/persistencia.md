# Persistência

O banco é Prisma. Só a classe `Prisma<Contexto>Repository` importa `PrismaService` e tipos `Prisma.*`.

## Contrato

`repositories/<contexto>.repository.ts` é uma classe abstrata. Os métodos descrevem a operação de persistência, não a regra.

```ts
export abstract class ExameRepository {
  abstract create(data: CreateExameDto): Promise<Exame>;
  abstract findById(id: string): Promise<Exame | null>;
  abstract findMany(
    query: GetExamesQueryDto,
  ): Promise<{ exames: ExameListItem[]; total: number }>;
}
```

Assinatura que participa de transação recebe `tx?: Prisma.TransactionClient` no fim. A implementação usa `dbOf(this.prisma, tx)`.

## Implementação

`repositories/prisma-<contexto>.repository.ts` é `@Injectable()` e `implements` o contrato.

- `select` de listagem é uma constante `satisfies Prisma.ExameSelect`.
- `findMany` calcula `skip` a partir de `page` e `limit`, filtra, ordena e devolve `{ itens, total }` na mesma transação de leitura (`$transaction([findMany, count])`).
- Consulta que não acha registro devolve `null`. Quem decide o 404 é o service, com `ApplicationError`.
- Escrita e consulta que chamam o Prisma ficam em `try/catch`. `PrismaClientKnownRequestError` é traduzido para `ApplicationError`; qualquer outro erro é relançado.

```ts
async create(data: CreateExameDto): Promise<Exame> {
  try {
    return await this.prisma.exame.create({ data });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        throw new ApplicationError(409, 'Exame já cadastrado', error);
      }
      if (error.code === 'P2025') {
        throw new ApplicationError(404, 'Registro não encontrado', error);
      }
      throw new ApplicationError(
        ApplicationError.prismaErrorToHttpStatus(error.code),
        'Erro ao criar exame',
        error,
      );
    }
    throw error;
  }
}
```

O terceiro argumento é a `cause`. O construtor de `ApplicationError` registra o código Prisma no log. A mensagem que vai ao cliente é a string em português, curta, da operação.

## Módulo e transação

O módulo registra `{ provide: ExameRepository, useClass: PrismaExameRepository }`.

`PrismaModule` é `@Global()` e exporta `PrismaService`. `PrismaService` estende `PrismaClient`, conecta em `onModuleInit` e desconecta em `onModuleDestroy`.

`dbOf` escolhe o client da transação quando ele existe:

```ts
export const dbOf = (prisma: PrismaService, tx?: Prisma.TransactionClient) =>
  tx ?? prisma;
```

Transação que cruza repositórios é aberta no service com `prisma.$transaction`, e o `tx` é passado aos métodos. Se a operação usa um único repositório, a transação pode ficar dentro da implementação.

## Redis e outros adaptadores

Redis, fila e armazenamento seguem o mesmo lugar: `infra/<tecnologia>/`, com module e service. Módulo de negócio depende do service de infra, não do cliente da biblioteca.

## Entity

`entities/<contexto>.entity.ts` declara o formato que uma consulta com `include` devolve. É interface. O repositório pode usá-la como retorno. Ela não importa DTO de escrita.
