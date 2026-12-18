import { Module } from '@nestjs/common';
import { CifraCpf } from './cifra-cpf.js';
import { PrismaTitularRepository } from './repositories/prisma-titular.repository.js';
import { TitularRepository } from './repositories/titular.repository.js';
import { TitularService } from './titular.service.js';

@Module({
  providers: [
    CifraCpf,
    TitularService,
    { provide: TitularRepository, useClass: PrismaTitularRepository },
  ],
  exports: [TitularService],
})
export class TitularModule {}
