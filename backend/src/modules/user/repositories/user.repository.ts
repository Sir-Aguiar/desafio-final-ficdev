import type { User } from '../../../generated/prisma/client.js';
import type { PaginationQuery } from '../../../common/pagination/pagination.types.js';

export type CadastroUser = Pick<User, 'nome' | 'email' | 'senhaHash'>;
export type UserConsulta = Pick<
  User,
  'id' | 'nome' | 'email' | 'ativo' | 'criadoEm'
>;
export type CredenciaisUser = Pick<
  User,
  'id' | 'nome' | 'email' | 'senhaHash' | 'ativo' | 'versaoSessao'
>;
export type UserResumido = Pick<
  User,
  | 'id'
  | 'nome'
  | 'email'
  | 'ativo'
  | 'versaoSessao'
  | 'criadoEm'
  | 'atualizadoEm'
>;

export abstract class UserRepository {
  abstract criar(dados: CadastroUser): Promise<UserResumido>;
  abstract buscar(id: string): Promise<UserResumido | null>;
  abstract buscarPorEmail(email: string): Promise<UserResumido | null>;
  abstract buscarCredenciais(email: string): Promise<CredenciaisUser | null>;
  abstract listar(): Promise<UserResumido[]>;
  abstract consultarPagina(query: PaginationQuery): Promise<{
    usuarios: UserConsulta[];
    total: number;
  }>;
  abstract desativar(id: string): Promise<UserResumido>;
}
