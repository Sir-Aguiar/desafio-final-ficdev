import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { IaService } from '../ia/ia.service.js';
import { mascarar } from '../ia/mascarar.js';
import { RagService } from '../rag/rag.service.js';
import type { PreVeredito } from './dto/dicionario.js';
import { ItemRepository } from './repositories/item.repository.js';
import {
  INSUFICIENTE,
  esferaDoDocumento,
  motivosDoPreVeredito,
  motorLocal,
  podeUsarIa,
  rotulosDosMotivos,
  type EntradaPre,
} from './pre-veredito.js';

const INTERVALO_MS = 30_000;

/**
 * Gera o pré-veredito de forma assíncrona (RF-GP-17 a 24). O item já existe no
 * painel; o relógio abaixo preenche quem ainda não tem pré-veredito e refaz
 * quem falhou, no máximo MAX_TENTATIVAS vezes. Relato nunca sai daqui para a
 * OpenAI: a IA só recebe cenário, dado que decide, indicação e trechos.
 */
@Injectable()
export class PreVereditoService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PreVereditoService.name);
  private relogio?: NodeJS.Timeout;

  constructor(
    @Inject(ItemRepository) private readonly itens: ItemRepository,
    @Inject(RagService) private readonly rag: RagService,
    @Inject(IaService) private readonly ia: IaService,
  ) {}

  onModuleInit() {
    // Nos testes o relógio fica desligado: eles chamam `reprocessar` direto.
    if (process.env.NODE_ENV === 'test') return;
    this.relogio = setInterval(() => void this.reprocessar(), INTERVALO_MS);
    this.relogio.unref();
  }

  onModuleDestroy() {
    clearInterval(this.relogio);
  }

  async reprocessar(limite = 5) {
    try {
      for (const id of await this.itens.pendentesPreVeredito(limite))
        await this.gerar(id);
    } catch (erro) {
      // Sem a mensagem do erro: ela pode citar dados do item.
      this.logger.error(
        `Falha ao gerar pré-veredito (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
      );
    }
  }

  async gerar(id: string, agora = new Date()) {
    const item = await this.itens.dadosPreVeredito(id);
    if (!item) return;
    let fontes: PreVeredito['fontes'] | null = [];
    let trechos: { titulo: string; texto: string }[] = [];
    // Denúncia: sem busca e sem IA. Só o motor local (motivo f).
    // SES04 sem encaminhamento: retido, sem busca nem IA (motivo g).
    const retido =
      item.solicitacao &&
      item.exigeEncaminhamento &&
      item.encaminhamento === false;
    if (!item.denuncia && !retido) {
      try {
        // Consulta montada de dados estruturados (nunca do relato), sem o
        // vocabulário fixo do chat: "Cardiologia" e nomes de remédio buscam.
        const { trechos: achados } = await this.rag.buscar(
          {
            pergunta: mascarar(`${item.rotulo} ${item.detalhe ?? ''}`).trim(),
            servicoCodigo: item.servicoCodigo,
            limite: 4,
          },
          { estruturado: true },
        );
        const docs = await this.itens.documentosDoAcervo([
          ...new Set(achados.map((t) => t.documentoId)),
        ]);
        const esfera = new Map(
          docs.map((d) => [d.id, esferaDoDocumento(d.tags, d.autor)]),
        );
        fontes = [
          ...new Map(
            achados.map((t) => [
              t.documentoId,
              {
                documento_id: t.documentoId,
                titulo: t.titulo,
                esfera: esfera.get(t.documentoId) ?? 'NAO_INFORMADA',
              },
            ]),
          ).values(),
        ];
        trechos = achados.map((t) => ({ titulo: t.titulo, texto: t.texto }));
      } catch {
        fontes = null;
      }
    }
    const entrada: EntradaPre = {
      denuncia: item.denuncia,
      solicitacao: item.solicitacao,
      detalhe: item.detalhe,
      indicacao: item.indicacao,
      encaminhamento: item.encaminhamento,
      exigeEncaminhamento: item.exigeEncaminhamento,
      fontes,
    };
    let pre = motorLocal(entrada, agora);
    const motivos = motivosDoPreVeredito(entrada);
    if (
      this.ia.disponivel &&
      item.solicitacao &&
      !item.denuncia &&
      fontes?.length &&
      podeUsarIa(motivos)
    ) {
      const r = await this.ia.preVeredito({
        cenario: item.rotulo,
        detalhe: item.detalhe ?? '',
        indicacao:
          item.exigeEncaminhamento && item.encaminhamento === true
            ? 'Encaminhamento médico anexado'
            : (item.indicacao ?? ''),
        trechos,
      });
      pre = r
        ? this.comIa(pre, r, agora)
        : {
            ...pre,
            sugestao: null,
            analise: `${INSUFICIENTE} ${rotulosDosMotivos.e}`,
            informacoes_incompletas: true,
            motivos_incompletos: ['e'],
          };
    }
    // Retido (motivo g) não é falha: não gasta tentativa nem refaz até haver anexo.
    await this.itens.gravarPreVeredito(
      id,
      pre,
      pre.sugestao === null && !motivos.includes('g'),
      agora,
    );
  }

  private comIa(
    base: PreVeredito,
    r: { viavel: boolean; analise: string; conflito: boolean },
    agora: Date,
  ): PreVeredito {
    const motivos = r.conflito
      ? [...base.motivos_incompletos, 'd' as const]
      : base.motivos_incompletos;
    return {
      ...base,
      sugestao: r.viavel ? 'VIAVEL' : 'NAO_VIAVEL',
      analise: r.analise,
      informacoes_incompletas: motivos.length > 0,
      motivos_incompletos: motivos,
      origem: 'OPENAI',
      gerado_em: agora.toISOString(),
    };
  }
}
