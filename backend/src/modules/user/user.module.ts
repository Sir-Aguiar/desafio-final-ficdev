import { Module } from '@nestjs/common';
import { UserRepository } from './repositories/user.repository.js';
import { PrismaUserRepository } from './repositories/prisma-user.repository.js';

@Module({
  providers: [{ provide: UserRepository, useClass: PrismaUserRepository }],
  exports: [UserRepository],
})
export class UserModule {}
