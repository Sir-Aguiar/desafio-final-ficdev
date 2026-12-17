import type { OrigemTrecho } from '../../documento/origem-trecho.js';

export type TrechoEncontrado = {
  conteudo: string;
  titulo: string;
  documentoId: string;
  nomeArquivo: string;
  indice: number;
  distancia: number;
  origem: OrigemTrecho | null;
};

export type BuscaTrechos = {
  vetor: number[];
  servicoId: string;
  limite: number;
  distanciaMaxima: number;
};

export abstract class TrechoRepository {
  abstract servicoAtivoPorCodigo(
    codigo: string,
  ): Promise<{ id: string } | null>;

  abstract buscar(busca: BuscaTrechos): Promise<TrechoEncontrado[]>;

  abstract servicosAtivos(): Promise<
    { codigo: string; nome: string; descricao: string }[]
  >;
}
