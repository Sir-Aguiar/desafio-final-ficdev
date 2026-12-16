import { Module } from '@nestjs/common';
import { ArquivoModule } from '../../infra/arquivos/arquivo.module.js';
import { FilaModule } from '../../infra/fila/fila.module.js';
import { CatalogoModule } from '../catalogo/catalogo.module.js';
import { DocumentoController } from './documento.controller.js';
import { DocumentoService } from './documento.service.js';
import { DocumentoRepository } from './repositories/documento.repository.js';
import { PrismaDocumentoRepository } from './repositories/prisma-documento.repository.js';

@Module({
  imports: [CatalogoModule, ArquivoModule, FilaModule],
  controllers: [DocumentoController],
  providers: [
    { provide: DocumentoRepository, useClass: PrismaDocumentoRepository },
    DocumentoService,
  ],
  exports: [DocumentoRepository],
})
export class DocumentoModule {}
