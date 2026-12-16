export type EntregaRecuperacao = { email: string; expiraEm: Date };

export abstract class RecuperacaoSenhaRepository {
  abstract registrar(email: string, pedidoId: string): Promise<void>;
  abstract prepararEntrega(
    pedidoId: string,
    tokenHash: string,
  ): Promise<EntregaRecuperacao | null>;
  abstract tokenValido(tokenHash: string): Promise<boolean>;
  abstract consumir(tokenHash: string, senhaHash: string): Promise<boolean>;
}
