# Arquitetura do backend

O backend segue a estrutura de `apps/api-core/src` do Vulpes: NestJS em módulos, validação com Zod, persistência com Prisma atrás de um repositório.

Não existe pasta `use-cases`. O caso de uso é um método público do service. O controller não contém regra de negócio e não chama o Prisma.

## Árvore

```
src/
  main.ts
  app.module.ts
  config/
    env.schema.ts
    env.service.ts
    config.module.ts
  common/
    decorators/
    errors/
    filters/
    guards/
    pagination/
    types/
  infra/
    prisma/
      prisma.module.ts
      prisma.service.ts
      db.ts
    redis/
  modules/
    <contexto>/
      <contexto>.module.ts
      <contexto>.controller.ts
      <contexto>.service.ts
      <contexto>.serializer.ts    # só se a resposta precisar transformar o modelo
      dto/
      repositories/
        <contexto>.repository.ts
        prisma-<contexto>.repository.ts
      entities/                    # tipos de leitura com relações, quando fizer falta
```

`infra/` guarda adaptadores de tecnologia. `common/` guarda o que todo módulo pode usar. `modules/` guarda um contexto de negócio por pasta, em `kebab-case`.

## Fluxo de um request

1. O `ZodValidationPipe` global valida body, query e param com o DTO Zod.
2. Guards globais de autenticação e papel rodam. Rotas abertas levam `@Public()`.
3. O controller lê o DTO e o usuário atual, chama um método do service e devolve o resultado. Lista paginada passa por `paginate`.
4. O service aplica a regra e chama o repositório abstrato. Falha de negócio lança `ApplicationError` com o status HTTP e a mensagem em português.
5. O repositório Prisma executa a query dentro de `try/catch`. `PrismaClientKnownRequestError` vira `ApplicationError`, com o erro original em `cause`. O `ApplicationErrorFilter` monta a resposta.

## O que não entra no módulo

- Cliente Prisma, Redis ou outro SDK no controller ou no service.
- Schema Zod espalhado fora de `dto/` ou de `config/env.schema.ts`.
- Regra de negócio dentro do repositório. O repositório busca e grava.

## Documentos

- [Módulos](modulos.md): controller, service e módulo Nest.
- [Contratos](contratos.md): schema Zod e DTO.
- [Persistência](persistencia.md): repositório e Prisma.
- [HTTP](http.md): validação, erro, paginação, ambiente e Swagger.
