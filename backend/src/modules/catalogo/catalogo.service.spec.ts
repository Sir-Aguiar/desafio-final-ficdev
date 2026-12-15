import { ApplicationError } from '../../common/errors/application-error.js';
import { CatalogoService } from './catalogo.service.js';
import { CatalogoRepository } from './repositories/catalogo.repository.js';
import { RequisitoRepository } from './repositories/requisito.repository.js';

const servicoId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

function serviceDe(
  catalogo: Partial<CatalogoRepository>,
  requisito: Partial<RequisitoRepository> = {},
) {
  return new CatalogoService(
    catalogo as CatalogoRepository,
    requisito as RequisitoRepository,
  );
}

describe('CatalogoService', () => {
  const dados = {
    codigo: 'SES11',
    nome: 'Novo serviço',
    descricao: 'Cadastro de teste.',
  };

  it('grava o serviço pelo repositório', async () => {
    const servico = { id: servicoId, ...dados };
    const criar = vi.fn().mockResolvedValue(servico);
    const service = serviceDe({ criar });

    await expect(service.criar(dados)).resolves.toEqual(servico);
    expect(criar).toHaveBeenCalledWith(dados);
  });

  it('traduz código duplicado para conflito de cadastro', async () => {
    const service = serviceDe({
      criar: vi
        .fn()
        .mockRejectedValue(new ApplicationError(409, 'Registro duplicado.')),
    });

    await expect(service.criar(dados)).rejects.toMatchObject({
      status: 409,
      message: 'Já existe um serviço com este código.',
    });
  });

  it('lista os serviços com o filtro recebido', async () => {
    const pagina = { servicos: [], total: 0 };
    const listar = vi.fn().mockResolvedValue(pagina);
    const service = serviceDe({ listar });
    const query = {
      page: 2,
      limit: 5,
      search: 'vacina',
      ativo: true,
      sort: 'nome' as const,
      order: 'asc' as const,
    };

    await expect(service.listar(query)).resolves.toEqual(pagina);
    expect(listar).toHaveBeenCalledWith(query);
  });

  it('traduz outra falha de persistência para erro interno', async () => {
    const service = serviceDe({
      criar: vi.fn().mockRejectedValue(new Error('conexão recusada')),
    });

    await expect(service.criar(dados)).rejects.toMatchObject({
      status: 500,
      message: 'Falha de persistência.',
    });
  });

  it('busca o serviço com os vínculos', async () => {
    const servico = { id: servicoId, categorias: [] };
    const buscar = vi.fn().mockResolvedValue(servico);
    const service = serviceDe({ buscar });

    await expect(service.buscar(servicoId)).resolves.toEqual(servico);
  });

  it('responde ausência quando o serviço não existe', async () => {
    const service = serviceDe({ buscar: vi.fn().mockResolvedValue(null) });

    await expect(service.buscar(servicoId)).rejects.toMatchObject({
      status: 404,
      message: 'Serviço não encontrado.',
    });
  });

  it('traduz a edição de um serviço ausente', async () => {
    const service = serviceDe({
      editar: vi
        .fn()
        .mockRejectedValue(
          new ApplicationError(404, 'Registro não encontrado.'),
        ),
    });

    await expect(
      service.editar(servicoId, { ativo: false }),
    ).rejects.toMatchObject({
      status: 404,
      message: 'Serviço não encontrado.',
    });
  });

  it('não configura categoria de serviço ausente', async () => {
    const configurarCategoria = vi.fn();
    const service = serviceDe({
      buscar: vi.fn().mockResolvedValue(null),
      configurarCategoria,
    });

    await expect(
      service.configurarCategoria(servicoId, 'ORIENTACOES', {
        ativo: true,
        acoes: ['ORIENTAR'],
      }),
    ).rejects.toMatchObject({ status: 404 });
    expect(configurarCategoria).not.toHaveBeenCalled();
  });

  it('repassa a ação incompatível com a categoria', async () => {
    const service = serviceDe({
      buscar: vi.fn().mockResolvedValue({ id: servicoId }),
      configurarCategoria: vi
        .fn()
        .mockRejectedValue(
          new ApplicationError(422, 'Ação incompatível com a categoria.'),
        ),
    });

    await expect(
      service.configurarCategoria(servicoId, 'ORIENTACOES', {
        ativo: true,
        acoes: ['ABRIR'],
      }),
    ).rejects.toMatchObject({
      status: 422,
      message: 'Ação incompatível com a categoria.',
    });
  });

  it('traduz código de requisito duplicado', async () => {
    const service = serviceDe(
      { buscar: vi.fn().mockResolvedValue({ id: servicoId }) },
      {
        criar: vi
          .fn()
          .mockRejectedValue(new ApplicationError(409, 'Registro duplicado.')),
      },
    );

    await expect(
      service.criarRequisito(servicoId, {
        codigo: 'RG',
        nome: 'RG',
        obrigatorio: true,
      }),
    ).rejects.toMatchObject({
      status: 409,
      message: 'Já existe um requisito com este código neste serviço.',
    });
  });

  it('responde ausência do requisito', async () => {
    const service = serviceDe(
      { buscar: vi.fn().mockResolvedValue({ id: servicoId }) },
      { buscar: vi.fn().mockResolvedValue(null) },
    );

    await expect(
      service.buscarRequisito(servicoId, servicoId),
    ).rejects.toMatchObject({
      status: 404,
      message: 'Requisito não encontrado.',
    });
  });
});
