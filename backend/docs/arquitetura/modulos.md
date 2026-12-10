# Módulos

Um módulo é um contexto de negócio. O nome da pasta, dos arquivos e do `@Controller()` usa o mesmo radical, em `kebab-case` na pasta e na rota.

```
modules/exame/
  exame.module.ts
  exame.controller.ts
  exame.service.ts
  dto/
  repositories/
    exame.repository.ts
    prisma-exame.repository.ts
```

## Controller

O controller é a borda HTTP.

- Declara `@ApiTags` e, se a rota exige login, `@ApiBearerAuth('bearer')`.
- Cada handler tem `@ApiOperation` com `summary` e, quando a regra não é óbvia, `description`.
- Recebe `@Body()`, `@Query()` ou `@Param()` já tipados pelo DTO.
- Id de rota usa `ParseUUIDPipe` quando o identificador é UUID.
- Chama um método do service. Não decide autorização de campo, não calcula paginação além de `paginate`, não importa `PrismaService`.
- Lista paginada: o service devolve os itens e o total; o controller monta o envelope com `paginate`.

```ts
@Get()
@Roles(Role.ADMIN)
@ApiOperation({ summary: 'Lista exames' })
async list(@Query() query: GetExamesQueryDto) {
  const { exames, total } = await this.exameService.list(query);
  return paginate(exames, total, query);
}
```

## Service

O service é o caso de uso. Cada método público é uma operação completa: `create`, `list`, `update`, `deactivate`.

- É `@Injectable()`.
- Depende de `ExameRepository`, nunca da classe Prisma.
- Recebe o DTO já validado e, quando a operação é do usuário logado, o `AuthUser`.
- Aplica a regra: existência, conflito, permissão do próprio recurso.
- Lança `new ApplicationError(status, 'mensagem')`. Registro ausente na regra usa 404, conflito usa 409, falta de permissão sobre o recurso usa 403. A mensagem é em português.
- Não formata resposta HTTP e não lê `Request`.

Se a resposta não é o modelo do Prisma, a transformação fica numa função pura `<contexto>.serializer.ts`. O service chama essa função. O repositório continua devolvendo o que o banco retornou.

## Módulo Nest

O módulo liga a implementação Prisma ao contrato e exporta o repositório só quando outro módulo precisa dele.

```ts
@Module({
  controllers: [ExameController],
  providers: [
    { provide: ExameRepository, useClass: PrismaExameRepository },
    ExameService,
  ],
  exports: [ExameRepository],
})
export class ExameModule {}
```

`AppModule` importa o módulo do contexto. Infra global (`PrismaModule`, `ConfigModule`) não é reimportada em cada módulo.

## Serializer e entity

`entities/` guarda um tipo de leitura, em geral o modelo Prisma mais as relações usadas naquela consulta. Não é uma classe com comportamento.

O serializer existe quando a API não pode devolver o formato cru: JSON guardado como string, omissão de campo sensível, renomear uma relação. É função exportada, sem injeção.
