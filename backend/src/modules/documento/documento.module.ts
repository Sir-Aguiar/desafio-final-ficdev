import { Module } from '@nestjs/common';
import { DocumentoRepository } from './repositories/documento.repository.js';
import { PrismaDocumentoRepository } from './repositories/prisma-documento.repository.js';

@Module({
  providers: [
    { provide: DocumentoRepository, useClass: PrismaDocumentoRepository },
  ],
  exports: [DocumentoRepository],
})
export class DocumentoModule {}
