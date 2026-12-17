import { isDeepStrictEqual } from 'node:util';
import {
  ConflictException,
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  ChatbotRepository,
  type RecebimentoChatbot,
} from './repositories/chatbot.repository.js';
import type { CodigoCategoria, Prisma } from '../../generated/prisma/client.js';

const categorias = {
  ORIENTACAO: 'ORIENTACOES',
  SOLICITACAO: 'SOLICITACOES',
  MANIFESTACAO: 'MANIFESTACOES',
} as const satisfies Record<string, CodigoCategoria>;

type Registro = {
  atendimentoId: string;
  servico: string;
  macrofluxo: keyof typeof categorias;
  tipo: 'ATENDIMENTO' | 'MINUTA' | 'MANIFESTACAO';
  resumo: Prisma.InputJsonObject;
  /** Canal e desfecho do atendimento, para contar as orientações no painel. */
  canal?: 'WHATSAPP' | 'WEB' | 'HOMOLOGACAO';
  desfecho?: string;
};

/** Dúvida respondida (com ou sem trecho) conta como orientação no painel. */
const canalDeOrientacao = {
  WEB: 'PORTAL',
  WHATSAPP: 'CHATBOT',
  HOMOLOGACAO: 'HOMOLOGACAO',
} as const;

function orientacao(registro: Registro) {
  if (
    registro.tipo !== 'ATENDIMENTO' ||
    registro.macrofluxo !== 'ORIENTACAO' ||
    !registro.desfecho?.startsWith('ORIENTACAO_')
  )
    return undefined;
  return {
    canal: canalDeOrientacao[registro.canal ?? 'WHATSAPP'],
  };
}

@Injectable()
export class ChatbotService {
  constructor(
    @Inject(ChatbotRepository) private readonly repositorio: ChatbotRepository,
  ) {}

  async registrar(id: string, registro: Registro) {
    const resumo = {
      ...registro.resumo,
      servico_codigo: registro.servico,
      macrofluxo: registro.macrofluxo,
    };
    const existente = await this.repositorio.buscarRecebimento(id);
    if (existente) return this.confirmar(existente, registro, resumo);

    const servicoCategoria =
      registro.servico === 'OUTROS'
        ? null
        : await this.repositorio.buscarVinculo(
            registro.servico,
            categorias[registro.macrofluxo],
          );
    if (!servicoCategoria && registro.servico !== 'OUTROS') {
      throw new UnprocessableEntityException(
        'Serviço e macrofluxo indisponíveis no catálogo operacional.',
      );
    }

    const salvo = await this.repositorio.inserirSeAusente({
      id,
      atendimentoId: registro.atendimentoId,
      tipo: registro.tipo,
      servicoCategoriaId: servicoCategoria?.id,
      resumo,
      orientacao: orientacao(registro),
    });
    return this.confirmar(salvo, registro, resumo);
  }

  private confirmar(
    salvo: RecebimentoChatbot,
    registro: Registro,
    resumo: Prisma.InputJsonObject,
  ) {
    if (
      salvo.atendimentoId !== registro.atendimentoId ||
      salvo.tipo !== registro.tipo ||
      !isDeepStrictEqual(salvo.resumo, resumo)
    ) {
      throw new ConflictException(
        'A chave de idempotência já identifica outro registro.',
      );
    }
    return {
      recebimento_id: salvo.id,
      atendimento_id: salvo.atendimentoId,
      status:
        salvo.tipo === 'ATENDIMENTO' ? 'REGISTRADO' : 'PENDENTE_REVISAO_HUMANA',
    };
  }
}
