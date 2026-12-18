import { isDeepStrictEqual } from 'node:util';
import {
  ConflictException,
  Inject,
  Injectable,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { TitularService } from '../titular/titular.service.js';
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
  /**
   * `IDENTIFICADA` (solicitação e manifestação identificada) exige CPF ou titular.
   * `NAO_ACEITA` (orientação, denúncia, anônima) rejeita os dois.
   */
  regraCpf?: 'IDENTIFICADA' | 'NAO_ACEITA';
  cpf?: string;
  titularRef?: string;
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
    @Optional()
    @Inject(TitularService)
    private readonly titulares?: TitularService,
  ) {}

  /**
   * Traduz o CPF (ou a referência de titular) do corpo em campos do resumo:
   * só `titular_ref`, `cpf_status` e a máscara. O número não sai daqui.
   */
  private async cpfDoRegistro(registro: Registro): Promise<Prisma.InputJsonObject> {
    const { cpf, titularRef } = registro;
    if (registro.regraCpf !== 'IDENTIFICADA') {
      if (cpf || titularRef)
        throw new UnprocessableEntityException(
          'Este registro não aceita CPF nem titular.',
        );
      return {};
    }
    if (cpf && titularRef)
      throw new UnprocessableEntityException(
        'Informe cpf ou titular_ref, não os dois.',
      );
    if (!cpf && !titularRef)
      throw new UnprocessableEntityException(
        'Informe o CPF do titular em registro identificado.',
      );
    if (!this.titulares)
      throw new UnprocessableEntityException('CPF indisponível.');
    const titular = cpf
      ? await this.titulares.obterOuCriar(cpf)
      : await this.titularConhecido(titularRef!);
    return {
      cpf_status: 'INFORMADO',
      titular_ref: titular.ref,
      cpf_mascara: titular.mascara,
    };
  }

  private async titularConhecido(ref: string) {
    const mascara = await this.titulares!.mascaraDe(ref);
    if (!mascara) throw new UnprocessableEntityException('Titular inexistente.');
    return { ref, mascara };
  }

  async registrar(id: string, registro: Registro) {
    const resumo = {
      ...registro.resumo,
      ...(await this.cpfDoRegistro(registro)),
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
    const { cpf_status, cpf_mascara } = resumo as {
      cpf_status?: string;
      cpf_mascara?: string;
    };
    return {
      recebimento_id: salvo.id,
      atendimento_id: salvo.atendimentoId,
      // Nunca o CPF: só o status e a máscara.
      ...(cpf_status && { cpf_status, cpf_mascara }),
      status:
        salvo.tipo === 'ATENDIMENTO' ? 'REGISTRADO' : 'PENDENTE_REVISAO_HUMANA',
    };
  }
}
