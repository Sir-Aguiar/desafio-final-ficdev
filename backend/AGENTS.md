# Backend

## Arquitetura do backend

Aplica-se aos arquivos que correspondem a `backend/**/*.ts`, a partir da raiz do repositório.

Siga a [documentação de arquitetura](docs/arquitetura/README.md).

- Código de negócio fica em `src/modules/<contexto>/`.
- Prisma, Redis e outros SDKs ficam em `src/infra/`.
- O controller chama o service. O service chama o repositório abstrato.
- Não crie pasta `use-cases`. Um método público do service é um caso de uso.
- Não importe `PrismaService` no controller nem no service.

```ts
// ❌ service usando o client
constructor(private readonly prisma: PrismaService) {}

// ✅ service usando o contrato
constructor(private readonly exameRepository: ExameRepository) {}
```

## Contratos Zod

Aplica-se aos arquivos que correspondem a `backend/**/*.dto.ts`, a partir da raiz do repositório.

Consulte a [documentação desta seção](docs/arquitetura/contratos.md).

- No mesmo arquivo: `export const createExameSchema` e `export class CreateExameDto extends createZodDto(createExameSchema)`.
- Mensagens de validação em português.
- Query numérica usa `z.coerce.number()`.
- Lista estende `paginationSchema` em vez de redefinir `page` e `limit`.
- Não coloque regra que consulta o banco dentro do schema.

```ts
export const getExamesQuerySchema = paginationSchema.extend({
  search: z.string().trim().optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
});

export class GetExamesQueryDto extends createZodDto(getExamesQuerySchema) {}
```
