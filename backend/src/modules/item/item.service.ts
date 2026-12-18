import type { GetItensDto } from './dto/item.dto.js';
import { ApplicationError } from '../../common/errors/application-error.js';
import { Inject, Injectable } from '@nestjs/common';
import { ItemRepository } from './repositories/item.repository.js';
import type { NovoItem, Decisao } from './item.types.js';
import type { Veredito } from './item.js';
import { fraseConfere, normalizarFrase } from './veredito-confirmacao.js';
export type { NovoItem, Decisao } from './item.types.js';

@Injectable()
export class ItemService {
  constructor(@Inject(ItemRepository) private readonly itens: ItemRepository) {}
  alterarManifestacao(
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
  ) {
    return this.itens.alterarManifestacao(id, versao, autor, dados);
  }
  disponivel() {
    return this.itens.disponivel();
  }
  registrar(dados: NovoItem) {
    return this.itens.registrar(dados);
  }
  consultar(
    protocolo: string,
    sessao: string,
    web = false,
    titularRef?: string,
  ) {
    return this.itens.consultar(protocolo, sessao, web, titularRef);
  }
  localizarParaDocumento(
    protocolo: string,
    sessao: string,
    web = false,
    titularRef?: string,
  ) {
    return this.itens.localizarParaDocumento(
      protocolo,
      sessao,
      web,
      titularRef,
    );
  }
  documentoDeApoioRecebido(
    id: string,
    sessaoRef: string,
    desde: number,
    origem: string,
  ) {
    return this.itens.documentoDeApoioRecebido(id, sessaoRef, desde, origem);
  }
  fontes(id: string, busca: string) {
    return this.itens.fontes(id, busca);
  }
  pedirComplemento(
    id: string,
    versao: number,
    orientacao: string,
    autor: string,
  ) {
    return this.itens.pedirComplemento(id, versao, orientacao, autor);
  }
  complementar(
    protocolo: string,
    sessao: string,
    revisao: number,
    resposta: string,
  ) {
    return this.itens.complementar(protocolo, sessao, revisao, resposta);
  }
  async listar(query: GetItensDto) {
    if (query.inicio && query.fim && query.fim < query.inicio)
      throw new ApplicationError(400, 'Informe periodo valido.');
    const itens = (await this.itens.listar()).filter(
      (i) =>
        (!query.fluxo || i.fluxo === query.fluxo) &&
        (!query.cenario || i.cenario === query.cenario) &&
        (!query.tipo || i.tipo === query.tipo) &&
        (!query.situacao || i.situacao === query.situacao) &&
        (!query.municipio || i.municipio === query.municipio) &&
        (!query.protocolo || i.protocolo?.includes(query.protocolo)) &&
        (!query.inicio ||
          i.abertoEm >= new Date(`${query.inicio}T00:00:00-04:00`)) &&
        (!query.fim ||
          i.abertoEm <
            new Date(
              new Date(`${query.fim}T00:00:00-04:00`).getTime() + 86400000,
            )),
    );
    return {
      itens: itens.slice(
        (query.page - 1) * query.limit,
        query.page * query.limit,
      ),
      total: itens.length,
    };
  }
  detalhar(id: string) {
    return this.itens.detalhar(id);
  }
  salvarTexto(
    id: string,
    versao: number,
    texto: string,
    autor: string,
    trechos?: string[],
  ) {
    return this.itens.salvarTexto(id, versao, texto, autor, trechos);
  }
  decidir(id: string, dados: Decisao, autor: string) {
    return this.itens.decidir(id, dados, autor);
  }
  salvarMinuta(id: string, versao: number, texto: string, autor: string) {
    return this.itens.salvarMinuta(id, versao, texto, autor);
  }
  restaurarOriginal(id: string, versao: number, autor: string) {
    return this.itens.restaurarOriginal(id, versao, autor);
  }
  versoesMinuta(id: string) {
    return this.itens.versoesMinuta(id);
  }
  versaoMinuta(id: string, numero: number) {
    return this.itens.versaoMinuta(id, numero);
  }
  async confirmarVeredito(
    id: string,
    dados: {
      versao: number;
      veredito: Veredito;
      analise?: string;
      justificativa?: string;
      frase: string;
    },
    autor: string,
  ) {
    if (!fraseConfere(dados.veredito, dados.frase))
      throw new ApplicationError(
        422,
        dados.veredito === 'VIAVEL'
          ? 'Digite "confirmo aptidão" para confirmar o veredito Viável.'
          : 'Digite "confirmo inaptidão" para confirmar o veredito Não viável.',
      );
    return this.itens.confirmarVeredito(
      id,
      { ...dados, frase: normalizarFrase(dados.frase) },
      autor,
    );
  }
}
