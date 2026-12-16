import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { EnvService } from '../../config/env.service.js';
import { EmailService } from '../../infra/email/email.service.js';
import { RedisModule } from '../../infra/redis/redis.module.js';
import { RecuperacaoFilaService } from '../../infra/fila/recuperacao-fila.service.js';
import { RecuperacaoSenhaService } from './recuperacao-senha.service.js';
import { RecuperacaoSenhaConsumer } from './recuperacao-senha.consumer.js';
import { RecuperacaoSenhaRepository } from './repositories/recuperacao-senha.repository.js';
import { PrismaRecuperacaoSenhaRepository } from './repositories/prisma-recuperacao-senha.repository.js';
import { UserModule } from '../user/user.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';

@Module({
  imports: [
    UserModule,
    RedisModule,
    PassportModule,
    JwtModule.registerAsync({
      inject: [EnvService],
      useFactory: (env: EnvService) => ({
        secret: env.get('JWT_SECRET'),
        signOptions: {
          algorithm: 'HS256',
          expiresIn: env.get('JWT_EXPIRES_IN'),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    EmailService,
    RecuperacaoFilaService,
    RecuperacaoSenhaService,
    RecuperacaoSenhaConsumer,
    {
      provide: RecuperacaoSenhaRepository,
      useClass: PrismaRecuperacaoSenhaRepository,
    },
    JwtStrategy,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AuthModule {}
