import { ApplicationError } from '../../common/errors/application-error.js';
import { CatalogoService } from './catalogo.service.js';
import { CatalogoRepository } from './repositories/catalogo.repository.js';

describe('CatalogoService', () => {
  const dados = {
    codigo: 'SES11',
    nome: 'Novo serviço',
    descricao: 'Cadastro de teste.',
  };

  it('grava o serviço pelo repositório', async () => {
    const servico = { id: '7c9e6679-7425-40de-944b-e07fc1f90ae7', ...dados };
    const criar = vi.fn().mockResolvedValue(servico);
    const repositorio = { criar } as unknown as CatalogoRepository;
    const service = new CatalogoService(repositorio);

    await expect(service.criar(dados)).resolves.toEqual(servico);
    expect(criar).toHaveBeenCalledWith(dados);
  });

  it('traduz código duplicado para conflito de cadastro', async () => {
    const repositorio = {
      criar: vi
        .fn()
        .mockRejectedValue(new ApplicationError(409, 'Registro duplicado.')),
    } as unknown as CatalogoRepository;
    const service = new CatalogoService(repositorio);

    await expect(service.criar(dados)).rejects.toMatchObject({
      status: 409,
      message: 'Já existe um serviço com este código.',
    });
  });

  it('traduz outra falha de persistência para erro interno', async () => {
    const repositorio = {
      criar: vi.fn().mockRejectedValue(new Error('conexão recusada')),
    } as unknown as CatalogoRepository;
    const service = new CatalogoService(repositorio);

    await expect(service.criar(dados)).rejects.toMatchObject({
      status: 500,
      message: 'Falha de persistência.',
    });
  });
});
