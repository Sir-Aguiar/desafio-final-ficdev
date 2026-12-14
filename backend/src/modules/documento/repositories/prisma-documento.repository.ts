import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../../common/errors/application-error.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { persistir } from '../../../infra/prisma/db.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import {
  DocumentoRepository,
  type CadastroDocumento,
} from './documento.repository.js';

const selecaoDocumento = {
  id: true,
  titulo: true,
  tipo: true,
  servicoId: true,
  cadastradoPorId: true,
  descricao: true,
  autor: true,
  inicioVigencia: true,
  fimVigencia: true,
  tags: true,
  modeloEmbedding: true,
  chaveArquivo: true,
  nomeArquivo: true,
  mimeType: true,
  tamanhoBytes: true,
  ativo: true,
  criadoEm: true,
  atualizadoEm: true,
} satisfies Prisma.DocumentoSelect;

function normalizarVigencia(data?: Date | null): Date | undefined | null {
  if (!data) return data;
  if (Number.isNaN(data.getTime())) {
    throw new ApplicationError(422, 'Informe uma data de vigência válida.');
  }
  const dia = new Date(data);
  dia.setUTCHours(0, 0, 0, 0);
  return dia;
}

@Injectable()
export class PrismaDocumentoRepository implements DocumentoRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async criar({
    titulo,
    tipo,
    servicoId,
    cadastradoPorId,
    descricao,
    autor,
    inicioVigencia,
    fimVigencia,
    tags,
    modeloEmbedding,
    chaveArquivo,
    nomeArquivo,
    mimeType,
    tamanhoBytes,
  }: CadastroDocumento) {
    if (
      !Number.isInteger(tamanhoBytes) ||
      tamanhoBytes <= 0 ||
      tamanhoBytes > 2_147_483_647
    ) {
      throw new ApplicationError(
        422,
        'Informe um tamanho de arquivo válido em bytes.',
      );
    }
    const inicio = normalizarVigencia(inicioVigencia);
    const fim = normalizarVigencia(fimVigencia);
    if (inicio && fim && fim < inicio) {
      throw new ApplicationError(
        422,
        'O fim da vigência deve ser igual ou posterior ao início.',
      );
    }
    return persistir(() =>
      this.prisma.documento.create({
        data: {
          titulo,
          tipo,
          servicoId,
          cadastradoPorId,
          descricao,
          autor,
          tags,
          inicioVigencia: inicio,
          fimVigencia: fim,
          modeloEmbedding,
          chaveArquivo,
          nomeArquivo,
          mimeType,
          tamanhoBytes,
        },
        select: selecaoDocumento,
      }),
    );
  }

  buscar(id: string) {
    return persistir(() =>
      this.prisma.documento.findUnique({
        where: { id },
        select: selecaoDocumento,
      }),
    );
  }

  listarAtivos(servicoId?: string) {
    return persistir(() =>
      this.prisma.documento.findMany({
        where: { ativo: true, servicoId },
        select: selecaoDocumento,
        orderBy: [{ titulo: 'asc' }, { id: 'asc' }],
      }),
    );
  }

  desativar(id: string) {
    return persistir(() =>
      this.prisma.documento.update({
        where: { id },
        data: { ativo: false },
        select: selecaoDocumento,
      }),
    );
  }
}
