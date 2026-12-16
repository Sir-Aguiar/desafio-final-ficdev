import type { User } from '../../../generated/prisma/client.js';

export type CadastroUser = Pick<User, 'nome' | 'email' | 'senhaHash'>;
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
  abstract desativar(id: string): Promise<UserResumido>;
}
