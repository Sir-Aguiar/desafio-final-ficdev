import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module.js';
import { ArquivoGrandeFilter } from './common/filters/arquivo-grande.filter.js';
import { ZodValidationFilter } from './common/filters/zod-validation.filter.js';
import { EnvService } from './config/env.service.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const http = new Logger('HTTP');

  app.use((req: Request, res: Response, next: NextFunction) => {
    const inicio = Date.now();
    res.on('finish', () => {
      const rota: unknown = req.route?.path;
      http.log(
        `${req.method} ${typeof rota === 'string' ? rota : '(sem rota)'} ${res.statusCode} ${Date.now() - inicio}ms`,
      );
    });
    next();
  });

  app.useGlobalFilters(new ZodValidationFilter(), new ArquivoGrandeFilter());
  app.enableShutdownHooks();

  // CORS
  app.enableCors({
    origin: ['http://localhost:3000'],
    credentials: true,
  });

  const swagger = new DocumentBuilder()
    .setTitle('Saúde Integrada MT')
    .addBearerAuth(undefined, 'bearer')
    .build();
  SwaggerModule.setup('api', app, () =>
    SwaggerModule.createDocument(app, swagger),
  );
  await app.listen(app.get(EnvService).get('PORT'), () => {
    console.log(`Server is running on port ${app.get(EnvService).get('PORT')}`);
  });
}
await bootstrap();
