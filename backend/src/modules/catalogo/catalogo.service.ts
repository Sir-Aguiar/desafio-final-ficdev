import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../common/errors/application-error.js';
import type { CreateServicoDto } from './dto/create-servico.dto.js';
import { CatalogoRepository } from './repositories/catalogo.repository.js';

@Injectable()
export class CatalogoService {
  constructor(
    @Inject(CatalogoRepository)
    private readonly catalogoRepository: CatalogoRepository,
  ) {}

  async criar(dados: CreateServicoDto) {
    try {
      return await this.catalogoRepository.criar(dados);
    } catch (erro) {
      if (erro instanceof ApplicationError && erro.status === 409) {
        throw new ApplicationError(
          409,
          'Já existe um serviço com este código.',
          erro,
        );
      }
      throw erro;
    }
  }
}
