export type TitularCifrado = {
  id: string;
  cpfCifrado: Uint8Array;
  chaveVersao: number;
};

export abstract class TitularRepository {
  /** Acha pelo hash ou cria; nunca duplica o titular. */
  abstract obterOuCriar(dados: {
    cpfHash: string;
    cpfCifrado: Buffer;
    chaveVersao: number;
  }): Promise<{ id: string }>;
  abstract buscarPorHash(cpfHash: string): Promise<{ id: string } | null>;
  abstract buscarPorId(id: string): Promise<TitularCifrado | null>;
}
