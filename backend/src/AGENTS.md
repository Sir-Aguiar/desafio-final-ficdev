# Código-fonte do backend

## HTTP

Aplica-se aos arquivos que correspondem a `backend/src/**/*.ts`, a partir da raiz do repositório.

Consulte a [documentação desta seção](../docs/arquitetura/http.md).

- A validação é o `ZodValidationPipe` global. Não chame `schema.parse` no handler.
- Rota nova é autenticada. Abra com `@Public()` só quando a operação for pública.
- Lista devolve `paginate(itens, total, query)`.
- Falha de regra lança `new ApplicationError(status, 'mensagem em português')`. O `ApplicationErrorFilter` monta o envelope `{ error: { status, message, name, timestamp, path } }`.
- Segredo e porta vêm de `EnvService`. Não leia `process.env` fora do `PrismaService`.
- Handler novo leva `@ApiOperation`. Rota autenticada leva `@ApiBearerAuth('bearer')`.
