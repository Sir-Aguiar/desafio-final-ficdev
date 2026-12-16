import { Module } from '@nestjs/common';
import { UserRepository } from './repositories/user.repository.js';
import { PrismaUserRepository } from './repositories/prisma-user.repository.js';
import { UserController } from './user.controller.js';
import { UserService } from './user.service.js';

@Module({
  controllers: [UserController],
  providers: [
    UserService,
    { provide: UserRepository, useClass: PrismaUserRepository },
  ],
  exports: [UserRepository],
})
export class UserModule {}
