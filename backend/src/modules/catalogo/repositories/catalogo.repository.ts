import type {
  Acao,
  CodigoCategoria,
  Prisma,
  Servico,
  ServicoCategoria,
} from '../../../generated/prisma/client.js';

export interface CadastroServico {
  codigo: string;
  nome: string;
  descricao: string;
}

export interface FiltroServico {
  page: number;
  limit: number;
  search?: string;
  ativo?: boolean;
  sort: 'codigo' | 'nome' | 'criadoEm';
  order: 'asc' | 'desc';
}

export type ServicoListado = Pick<
  Servico,
  'id' | 'codigo' | 'nome' | 'descricao' | 'ativo' | 'criadoEm' | 'atualizadoEm'
>;

export interface ConfiguracaoCategoria {
  servicoId: string;
  categoria: CodigoCategoria;
  ativo: boolean;
  acoes: Acao[];
}

export abstract class CatalogoRepository {
  abstract exigirAcaoHabilitada(
    id: string,
    acao: Acao,
    tx?: Prisma.TransactionClient,
  ): Promise<Pick<ServicoCategoria, 'categoriaCodigo'>>;
  abstract criar(dados: CadastroServico): Promise<Servico>;
  abstract listar(
    filtro: FiltroServico,
  ): Promise<{ servicos: ServicoListado[]; total: number }>;
  abstract editar(
    id: string,
    dados: Partial<Pick<Servico, 'nome' | 'descricao' | 'ativo'>>,
  ): Promise<Servico>;
  abstract buscar(
    id: string,
  ): Promise<(Servico & { categorias: ServicoCategoria[] }) | null>;
  abstract listarDisponiveis(
    categoria?: CodigoCategoria,
  ): Promise<Pick<Servico, 'id' | 'nome'>[]>;
  abstract listarAtivos(): Promise<Pick<Servico, 'id' | 'nome'>[]>;
  abstract configurarCategoria(
    dados: ConfiguracaoCategoria,
  ): Promise<ServicoCategoria>;
}
