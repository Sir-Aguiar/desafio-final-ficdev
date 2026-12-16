import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { EnvService } from './config/env.service.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableShutdownHooks();
  const swagger = new DocumentBuilder()
    .setTitle('Saúde Integrada MT')
    .addBearerAuth(undefined, 'bearer')
    .build();
  SwaggerModule.setup('api', app, () =>
    SwaggerModule.createDocument(app, swagger),
  );
  await app.listen(app.get(EnvService).get('PORT'));
}
await bootstrap();
