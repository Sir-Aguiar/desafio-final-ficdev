import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ApplicationErrorFilter } from './common/filters/application-error.filter.js';
import { ZodValidationFilter } from './common/filters/zod-validation.filter.js';
import { EnvService } from './config/env.service.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.useGlobalFilters(new ZodValidationFilter(), new ApplicationErrorFilter());
  app.enableShutdownHooks();
  await app.listen(app.get(EnvService).get('PORT'));
}
await bootstrap();
