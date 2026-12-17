import type { Veredito } from '../item.js';
import type {
  NovoItem,
  Decisao,
  ItemResumo,
  ItemDetalhe,
} from '../item.types.js';
export abstract class ItemRepository {
  abstract alterarManifestacao(
    id: string,
    versao: number,
    autor: string | null,
    dados: {
      sugestao?: boolean;
      classificacao?: string;
      orgaoSugerido?: string;
      destino?: string;
      justificativa: string;
    },
  ): Promise<ItemDetalhe>;
  abstract disponivel(): Promise<boolean>;
  abstract registrar(novo: NovoItem): Promise<string>;
  abstract consultar(
    protocolo: string,
    sessaoRef?: string,
  ): Promise<{
    situacao: string;
    resultadoTriagem: Veredito | null;
    texto: string | undefined;
    tipo: string;
  } | null>;
  abstract listar(): Promise<ItemResumo[]>;
  abstract detalhar(id: string): Promise<ItemDetalhe>;
  abstract salvarTexto(
    id: string,
    versao: number,
    texto: string,
    servidorId: string,
  ): Promise<ItemDetalhe>;
  abstract decidir(
    id: string,
    dados: Decisao,
    servidorId: string,
  ): Promise<ItemDetalhe>;
}
