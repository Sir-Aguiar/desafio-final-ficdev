# Módulos do backend

## Módulos

Aplica-se aos arquivos que correspondem a `backend/src/modules/**/*.ts`, a partir da raiz do repositório.

Consulte a [documentação desta seção](../../docs/arquitetura/modulos.md).

- Pasta e rota em `kebab-case`: `modules/exame/`, `@Controller('exame')`.
- Arquivos: `<contexto>.module.ts`, `<contexto>.controller.ts`, `<contexto>.service.ts`.
- O controller só traduz HTTP: DTO, status, `@CurrentUser()`, `paginate` e Swagger.
- O service recebe o DTO validado, aplica a regra e lança `ApplicationError` com status e mensagem em português.
- O módulo registra `{ provide: ExameRepository, useClass: PrismaExameRepository }`.
- Exporte o repositório só se outro módulo precisar dele.

```ts
@Get(':id')
@ApiOperation({ summary: 'Busca um exame' })
findOne(@Param('id', ParseUUIDPipe) id: string) {
  return this.exameService.findOne(id);
}
```

## Repositórios

Aplica-se aos arquivos que correspondem a `backend/src/modules/**/repositories/**/*.ts`, a partir da raiz do repositório.

Consulte a [documentação desta seção](../../docs/arquitetura/persistencia.md).

- `exame.repository.ts` é classe abstrata, sem Prisma Client solto nas queries.
- `prisma-exame.repository.ts` implementa o contrato, é `@Injectable()` e recebe `PrismaService`.
- `select` de lista é constante com `satisfies Prisma.ExameSelect`.
- Consulta sem registro devolve `null`.
- Envolva a chamada ao Prisma em `try/catch`. `PrismaClientKnownRequestError` vira `throw new ApplicationError(status, 'mensagem', error)`. `P2002` usa 409, `P2025` usa 404, os demais usam `ApplicationError.prismaErrorToHttpStatus`. Outro erro é relançado.
- Método que participa de transação aceita `tx?: Prisma.TransactionClient` e usa `dbOf(this.prisma, tx)`.

```ts
export abstract class ExameRepository {
  abstract findById(id: string): Promise<Exame | null>;
}
```
