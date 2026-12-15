import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../common/errors/application-error.js';
import type { CodigoCategoria } from '../../generated/prisma/client.js';
import type { ConfigurarCategoriaDto } from './dto/configurar-categoria.dto.js';
import type { CreateRequisitoDto } from './dto/create-requisito.dto.js';
import type { CreateServicoDto } from './dto/create-servico.dto.js';
import type { GetRequisitosQueryDto } from './dto/get-requisitos-query.dto.js';
import type { GetServicosQueryDto } from './dto/get-servicos-query.dto.js';
import type { UpdateRequisitoDto } from './dto/update-requisito.dto.js';
import type { UpdateServicoDto } from './dto/update-servico.dto.js';
import { CatalogoRepository } from './repositories/catalogo.repository.js';
import { RequisitoRepository } from './repositories/requisito.repository.js';

@Injectable()
export class CatalogoService {
  constructor(
    @Inject(CatalogoRepository)
    private readonly catalogoRepository: CatalogoRepository,
    @Inject(RequisitoRepository)
    private readonly requisitoRepository: RequisitoRepository,
  ) {}

  listar(query: GetServicosQueryDto) {
    return this.catalogoRepository.listar(query);
  }

  async buscar(id: string) {
    const servico = await this.catalogoRepository.buscar(id);
    if (!servico) throw new ApplicationError(404, 'Serviço não encontrado.');
    return servico;
  }

  async criar(dados: CreateServicoDto) {
    try {
      return await this.catalogoRepository.criar(dados);
    } catch (erro) {
      if (codigoDuplicado(erro)) {
        throw new ApplicationError(
          409,
          'Já existe um serviço com este código.',
          erro,
        );
      }
      throw new ApplicationError(500, 'Falha de persistência.', erro);
    }
  }

  async editar(id: string, dados: UpdateServicoDto) {
    try {
      return await this.catalogoRepository.editar(id, dados);
    } catch (erro) {
      if (registroAusente(erro)) {
        throw new ApplicationError(404, 'Serviço não encontrado.', erro);
      }
      if (erro instanceof ApplicationError) throw erro;
      throw new ApplicationError(500, 'Falha de persistência.', erro);
    }
  }

  async configurarCategoria(
    id: string,
    codigo: CodigoCategoria,
    dados: ConfigurarCategoriaDto,
  ) {
    await this.buscar(id);
    try {
      return await this.catalogoRepository.configurarCategoria({
        servicoId: id,
        categoria: codigo,
        ativo: dados.ativo,
        acoes: dados.acoes,
      });
    } catch (erro) {
      if (erro instanceof ApplicationError) throw erro;
      throw new ApplicationError(500, 'Falha de persistência.', erro);
    }
  }

  async listarRequisitos(servicoId: string, query: GetRequisitosQueryDto) {
    await this.buscar(servicoId);
    return this.requisitoRepository.listar(servicoId, query);
  }

  async criarRequisito(servicoId: string, dados: CreateRequisitoDto) {
    await this.buscar(servicoId);
    try {
      return await this.requisitoRepository.criar({
        servicoId,
        codigo: dados.codigo,
        nome: dados.nome,
        obrigatorio: dados.obrigatorio,
      });
    } catch (erro) {
      if (codigoDuplicado(erro)) {
        throw new ApplicationError(
          409,
          'Já existe um requisito com este código neste serviço.',
          erro,
        );
      }
      if (erro instanceof ApplicationError) throw erro;
      throw new ApplicationError(500, 'Falha de persistência.', erro);
    }
  }

  async buscarRequisito(servicoId: string, id: string) {
    await this.buscar(servicoId);
    const requisito = await this.requisitoRepository.buscar(servicoId, id);
    if (!requisito)
      throw new ApplicationError(404, 'Requisito não encontrado.');
    return requisito;
  }

  async editarRequisito(
    servicoId: string,
    id: string,
    dados: UpdateRequisitoDto,
  ) {
    await this.buscar(servicoId);
    const requisito = await this.requisitoRepository.editar(
      servicoId,
      id,
      dados,
    );
    if (!requisito)
      throw new ApplicationError(404, 'Requisito não encontrado.');
    return requisito;
  }
}

function codigoDuplicado(erro: unknown) {
  return (
    erro instanceof ApplicationError &&
    erro.status === 409 &&
    erro.message === 'Registro duplicado.'
  );
}

function registroAusente(erro: unknown) {
  return (
    erro instanceof ApplicationError &&
    erro.status === 404 &&
    erro.message === 'Registro não encontrado.'
  );
}
