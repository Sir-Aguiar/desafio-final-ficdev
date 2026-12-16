import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { RedisService } from '../../infra/redis/redis.service.js';
import { ItemService } from '../item/item.service.js';
import { situacoes } from '../item/item.js';
import {
  avancar,
  avisoSomenteTexto,
  type Conversa,
  type Passo,
} from './conversa.js';

// 24 h de prazo mais 24 h para o Redis apagar o que foi abandonado.
const VALIDADE_SEGUNDOS = 48 * 60 * 60;
const AVISO_PROTOTIPO = 'Este não é um protocolo oficial da SES.';

type Estado = {
  conversa: Conversa | null;
  ultima?: { id: string; resposta: string };
};

@Injectable()
export class ConversaService {
  private readonly logger = new Logger(ConversaService.name);

  constructor(
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(ItemService) private readonly itens: ItemService,
  ) {}

  /** `texto` nulo indica mídia. `duvida` mantém o atendimento pelo workflow. */
  async responder(
    sessaoRef: string,
    mensagemId: string,
    texto: string | null,
    duvida: () => Promise<string>,
  ): Promise<string> {
    return this.comTrava(sessaoRef, async () => {
      const chave = `chatbot:wa:conversa:${sessaoRef}`;
      const salvo = await this.redis.client.get(chave);
      const estado: Estado = salvo
        ? (JSON.parse(salvo) as Estado)
        : { conversa: null };
      // Reentrega: devolve a mesma resposta sem avançar outra vez.
      if (estado.ultima?.id === mensagemId) return estado.ultima.resposta;
      if (texto === null) return avisoSomenteTexto(estado.conversa);

      const passo = avancar(estado.conversa, texto);
      // Sem o schema, tudo segue como dúvida, como antes desta entrega. Com
      // coleta em andamento, o texto nunca vai ao workflow, haja o que houver.
      const coletando = !['livre', 'menu'].includes(
        estado.conversa?.passo ?? 'livre',
      );
      // A orientação de urgência não depende do schema.
      const urgente = passo.acao === 'responder' && passo.urgente;
      if (
        !coletando &&
        passo.acao !== 'duvida' &&
        !urgente &&
        !(await this.itens.disponivel())
      )
        return duvida();
      let conversa = passo.conversa;
      let resposta: string;
      if (passo.acao === 'duvida') {
        resposta = await duvida();
        if (!salvo) return resposta;
      } else if (passo.acao === 'registrar') {
        ({ conversa, resposta } = await this.registrar(sessaoRef, passo));
      } else if (passo.acao === 'consultar') {
        try {
          resposta = await this.consultar(sessaoRef, passo.protocolo);
        } catch (erro) {
          this.registrarFalha('consultar', erro);
          conversa = { passo: 'protocolo', atualizadoEm: Date.now() };
          resposta =
            'Não consegui consultar agora. Envie o protocolo de novo ou "cancelar".';
        }
      } else {
        resposta = passo.resposta;
      }
      const novo: Estado = {
        conversa,
        ultima: { id: mensagemId, resposta },
      };
      await this.redis.client.set(
        chave,
        JSON.stringify(novo),
        'EX',
        VALIDADE_SEGUNDOS,
      );
      return resposta;
    });
  }

  private async registrar(sessaoRef: string, { conversa }: Passo) {
    const { fluxo, tipo, municipio, texto, operacaoId } = conversa;
    try {
      const protocolo = await this.itens.registrar({
        sessaoRef,
        operacaoId: operacaoId!,
        fluxo: fluxo!,
        tipo: tipo!,
        municipio: municipio!,
        relato: texto!,
      });
      return {
        conversa: { passo: 'livre', atualizadoEm: Date.now() } as Conversa,
        resposta: `Registrado. Protocolo: ${protocolo}\nUm servidor vai analisar. ${AVISO_PROTOTIPO}\nPara consultar, envie "menu" e escolha a opção 4.`,
      };
    } catch (erro) {
      this.registrarFalha('registrar', erro);
      return {
        conversa,
        resposta:
          'Não consegui registrar agora. Seus dados foram mantidos: envie 1 para tentar de novo ou "cancelar".',
      };
    }
  }

  // Sem o erro completo: ele pode carregar o texto do cidadão.
  private registrarFalha(acao: string, erro: unknown) {
    this.logger.error(
      `Falha ao ${acao} item (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
    );
  }

  private async consultar(sessaoRef: string, protocolo: string) {
    const item = await this.itens.consultar(protocolo, sessaoRef);
    if (!item)
      return 'Não encontrei um registro com esse protocolo para este número.';
    const base = `Situação: ${item.situacao}.`;
    if (item.texto) return `${base}\n\n${item.texto}\n\n${AVISO_PROTOTIPO}`;
    if (
      item.situacao === situacoes.CORRECAO ||
      item.situacao === situacoes.REPROVADO
    )
      return `${base}\nPara continuar, abra um novo registro: envie "menu".`;
    return base;
  }

  /** Mensagens seguidas do mesmo número são tratadas uma de cada vez. */
  private async comTrava<T>(sessaoRef: string, operacao: () => Promise<T>) {
    const trava = `chatbot:wa:trava:${sessaoRef}`;
    const dono = randomUUID();
    for (let tentativa = 0; ; tentativa++) {
      if (await this.redis.client.set(trava, dono, 'EX', 30, 'NX')) break;
      if (tentativa >= 40)
        throw new ServiceUnavailableException('Mensagem em processamento.');
      await esperar(200);
    }
    try {
      return await operacao();
    } finally {
      await this.redis.client.eval(
        "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end",
        1,
        trava,
        dono,
      );
    }
  }
}
