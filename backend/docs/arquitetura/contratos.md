# Contratos

Todo dado que entra por HTTP tem um schema Zod e uma classe DTO no mesmo arquivo, em `modules/<contexto>/dto/`.

O schema é a fonte da regra de formato. A classe existe para o Nest e o Swagger.

```ts
import { createZodDto } from '../../../common/http/zod-validation.pipe.js';
import { z } from 'zod';

export const createExameSchema = z.object({
  paciente: z.string().min(3, 'O nome deve ter ao menos 3 caracteres'),
  cpf: z.string().regex(/^\d{11}$/, 'Informe um CPF válido, com 11 números'),
  municipioId: z.uuid('Município inválido'),
});

export class CreateExameDto extends createZodDto(createExameSchema) {}
```

## Nomes

| Uso | Schema | Classe |
|---|---|---|
| Criação | `createExameSchema` | `CreateExameDto` |
| Atualização parcial | `updateExameSchema` | `UpdateExameDto` |
| Query | `getExamesQuerySchema` | `GetExamesQueryDto` |
| Param | `exameParamsSchema` | `ExameParamsDto` |

Um arquivo pode exportar mais de um par quando os contratos são da mesma operação, como atualizar perfil e trocar senha. Contratos de operações diferentes ficam em arquivos diferentes.

## Formato do schema

- Mensagem de erro em português, no segundo argumento do validador.
- Use `z.strictObject` quando o contrato exigir a rejeição de campos extras. O login usa `z.object` para descartá-los.
- Atualização usa `.partial()` em cima do schema de criação, ou um schema próprio se os campos aceitos forem outros.
- Query numérica usa `z.coerce.number()`. Query string chega como texto.
- String opcional de busca: `trim` e transformar vazio em `undefined`.
- Enum do Prisma entra com `z.enum(Role)`, importado de `@prisma/client`.
- Tipo derivado para uso interno: `export type ExameInput = z.infer<typeof createExameSchema>`.

## Paginação

Query de lista estende o schema comum em vez de repetir `page` e `limit`.

```ts
export const getExamesQuerySchema = paginationSchema.extend({
  search: z.string().trim().optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
});

export class GetExamesQueryDto extends createZodDto(getExamesQuerySchema) {}
```

O padrão de `paginationSchema` é página 1 e limite 10, com teto 100. Um contexto só muda o limite se a operação precisar de outro teto, no `.extend`.

## Ambiente

Variável de ambiente não usa DTO de módulo. Fica em `config/env.schema.ts`, com `safeParse` em `validateEnv`. Quem lê valor no código usa `EnvService.get`, não `process.env`, fora do bootstrap do Prisma.

## O que fica de fora do DTO

- Regra que depende de outro registro: "CPF já cadastrado", "exame encerrado". Isso é service.
- `select` do Prisma e formato de linha de listagem. A interface do item de lista pode morar ao lado do DTO de query quando ela descreve a resposta daquela listagem.
