import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import {
  Inject,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { RedisService } from '../../infra/redis/redis.service.js';
import { ItemService, type NovoItem } from '../item/item.service.js';
import { PreVereditoService } from '../item/pre-veredito.service.js';
import {
  cenarios,
  exigeEncaminhamento,
  rotuloDaIndicacao,
  TIPO_DENUNCIA,
} from '../item/item.js';
import { VERSAO_FLUXO } from '../trilha/catalogo-nos.js';
import { pareceDenuncia } from '../ia/protecao-denuncia.js';
import { mascararCpf } from '../ia/mascarar.js';
import { TitularService } from '../titular/titular.service.js';
import { AnexoService } from '../anexo/anexo.service.js';
import { TrilhaService } from '../trilha/trilha.service.js';
import type { Canal, Desfecho } from '../trilha/trilha.tipos.js';
import type { Minuta } from './minuta.js';
import {
  fluxoDaConversa,
  MACROETAPA_DO_PASSO,
  Turno,
} from './trilha-conversa.js';
import {
  avancar,
  avisoComPergunta,
  AVISO_TRIAGEM,
  avisoSomenteTexto,
  PEDIDO_CPF_CONSULTA,
  PEDIDO_CPF_COMPLEMENTO,
  PEDIDO_DOCUMENTO_COMPLEMENTO,
  emColeta,
  MENU,
  normalizar,
  pedeCpf,
  portaDoCpf,
  portaDoEncaminhamento,
  seguirDepoisDoCpf,
  type Conversa,
  type Passo,
} from './conversa.js';
import {
  dadosDoRegistro,
  type Decisao,
  type Orquestrar,
} from './orquestracao.js';

// 24 h de prazo mais 24 h para o Redis apagar o que foi abandonado.
const PEDIDO_FECHADO =
  'Este pedido já foi analisado e não recebe mais documentos. Procure o canal oficial ou consulte o protocolo. Envie "menu" para outras opções.';
const VALIDADE_SEGUNDOS = 48 * 60 * 60;

// P-14 e P-15.
const INATIVIDADE_MS = 10 * 60 * 1000;
const JANELA_SEGUNDOS = 10 * 60;
const LIMITE_MENSAGENS = 30;
/** Folga para várias pessoas atrás do mesmo IP (rede de unidade, CGNAT). */
const LIMITE_MENSAGENS_POR_IP = 150;
const DIA_SEGUNDOS = 24 * 60 * 60;
const LIMITE_REGISTROS = 3;
const PRAZOS = 'chatbot:wa:prazos';

const AVISO_LIMITE =
  'Você enviou muitas mensagens. Aguarde alguns minutos para continuar. Em caso de emergência, ligue 192.';
const ENCERRADO_POR_TEMPO =
  'Encerrei o atendimento por falta de resposta. Os dados não confirmados foram apagados; o que já foi registrado continua.';
const PERGUNTA_NUMERO =
  /Posso usar o número \[\[telefone\]\] para contato\?(?:\n1\. Sim\n2\. Não| \(sim ou não\))?/;
/** No web não há número do cidadão: pergunta-se o telefone (RF-61). */
const PERGUNTA_TELEFONE_WEB =
  'Qual telefone com DDD? Por exemplo: 65 99999-0000.';
/** Resposta única da consulta: igual para protocolo inexistente, CPF errado ou ausente (CA-CR-10). */
const CONSULTA_NAO_ENCONTRADA =
  'Não encontrei um registro com esse protocolo e CPF. Confira os dados e tente de novo pelo menu.';
const CONSULTA_BLOQUEADA =
  'Muitas tentativas para esse protocolo. Aguarde alguns minutos para tentar de novo.';
/** Tentativas erradas por sessão e protocolo antes do bloqueio, e quanto tempo dura. */
export const TENTATIVAS_CONSULTA = 5;
export const BLOQUEIO_CONSULTA_SEGUNDOS = 15 * 60;
const chaveDaConsulta = (sessaoRef: string, protocolo: string) =>
  `chatbot:wa:consulta:${sessaoRef}:${/^[0-9A-Z-]{1,60}$/.test(protocolo) ? protocolo : 'invalido'}`;
const CONTINGENCIA = 'Estou com uma instabilidade. Responda pelo menu.';
const SEM_DUVIDAS = 'Não consigo responder dúvidas agora. Tente mais tarde.';

/** `pergunta`: o workflow de dúvida espera uma resposta. */
export type Duvida = (
  trilhaRef?: string,
) => Promise<string | { pergunta: string }>;

type Estado = {
  conversa: Conversa | null;
  ultima?: { id: string; resposta: string };
  /** Quando há resposta pendente: prazo e para onde avisar o encerramento. */
  expiraEm?: number;
  destino?: string;
  /** Atendimento da trilha (replay). `sigilo`: virou denúncia, nada mais é gravado. */
  trilha?: { ref: string; canal: Canal; sigilo?: true };
};

const chaveDoEstado = (sessaoRef: string) => `chatbot:wa:conversa:${sessaoRef}`;
const chaveDaTrava = (sessaoRef: string) => `chatbot:wa:trava:${sessaoRef}`;
const chaveDoRegistrado = (sessaoRef: string) =>
  `chatbot:wa:registrado:${sessaoRef}`;
const chaveDaMinuta = (sessaoRef: string) => `chatbot:wa:minuta:${sessaoRef}`;
const chaveDaUrgencia = (sessaoRef: string) =>
  `chatbot:wa:urgencia:${sessaoRef}`;

const mensagemDeRegistro = (protocolo: string, fluxo?: string) =>
  `Registrado. Protocolo: ${protocolo}\nUm servidor vai analisar.${
    fluxo === 'solicitacao' ? ` ${AVISO_TRIAGEM}` : ''
  }`;

/** Dados do item a partir do que está guardado, ou `null` se incompleto. */
function novoItem(
  sessaoRef: string,
  conversa: Conversa | null,
  destino?: string,
): NovoItem | null {
  const dados = dadosDoRegistro.safeParse(conversa);
  if (!dados.success) return null;
  const {
    texto,
    nome,
    telefone,
    medicamento,
    titularRef,
    cpfStatus,
    ...resto
  } = dados.data;
  // Nunca registra solicitação nem manifestação identificada sem CPF informado.
  const identificada = pedeCpf(resto);
  if (identificada && (cpfStatus !== 'INFORMADO' || !titularRef)) return null;
  const base = {
    ...resto,
    // Defesa em profundidade: o texto gravado nunca leva CPF, mesmo se vier de fora.
    municipio: mascararCpf(resto.municipio),
    sessaoRef,
    relato: mascararCpf(texto),
    // Denúncia nunca leva titular nem CPF, mesmo que o estado traga.
    identificado: identificada,
    cpfStatus: identificada
      ? ('INFORMADO' as const)
      : ('NAO_SE_APLICA' as const),
    ...(identificada && { titularRef }),
  };
  if (resto.fluxo !== 'solicitacao') return base;
  const contatoTelefone = telefone === 'whatsapp' ? destino : telefone;
  if (!contatoTelefone) return null;
  return {
    ...base,
    medicamento: medicamento && mascararCpf(medicamento),
    contatoNome: nome && mascararCpf(nome),
    contatoTelefone,
  };
}

@Injectable()
export class ConversaService {
  private readonly logger = new Logger(ConversaService.name);

  constructor(
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(ItemService) private readonly itens: ItemService,
    @Optional()
    @Inject(AnexoService)
    private readonly anexos?: AnexoService,
    @Optional()
    @Inject(TrilhaService)
    private readonly trilha?: TrilhaService,
    @Optional()
    @Inject(TitularService)
    private readonly titulares?: TitularService,
    @Optional()
    @Inject(PreVereditoService)
    private readonly pre?: PreVereditoService,
  ) {}

  /**
   * `texto` nulo indica mídia. O n8n conduz (`orquestrar`); o menu local é a
   * contingência. Resposta vazia significa que nada deve ser enviado.
   */
  async responder(
    sessaoRef: string,
    mensagemId: string,
    texto: string | null,
    duvida: Duvida,
    orquestrar: Orquestrar,
    destino?: string,
    { web = false }: { web?: boolean } = {},
  ): Promise<string> {
    // M-7: a urgência não espera a mensagem anterior terminar.
    if (texto !== null && (await this.ocupada(sessaoRef))) {
      const urgencia = avancar(null, texto);
      if (urgencia.acao === 'responder' && urgencia.urgente) {
        await this.redis.client.set(
          chaveDaUrgencia(sessaoRef),
          mensagemId,
          'EX',
          60,
        );
        // M-9: diz que nada foi registrado, se havia coleta sem registro.
        const salvo = await this.redis.client.get(chaveDoEstado(sessaoRef));
        const emCurso = salvo ? (JSON.parse(salvo) as Estado).conversa : null;
        const interrompida =
          emColeta(emCurso) &&
          emCurso?.passo !== 'protocolo' &&
          !(await this.jaRegistrado(sessaoRef, emCurso));
        await this.redis.client.del(chaveDoEstado(sessaoRef));
        await this.redis.client.zrem(PRAZOS, sessaoRef);
        await this.descartarAnexos(sessaoRef);
        return interrompida
          ? `${urgencia.resposta}\n\nA coleta foi interrompida e nada foi registrado.`
          : urgencia.resposta;
      }
    }
    return this.comTrava(sessaoRef, async () => {
      await this.redis.client.del(chaveDaUrgencia(sessaoRef));
      const chave = chaveDoEstado(sessaoRef);
      const salvo = await this.redis.client.get(chave);
      const estado: Estado = salvo
        ? (JSON.parse(salvo) as Estado)
        : { conversa: null };
      // Reentrega: devolve a mesma resposta sem avançar outra vez.
      if (estado.ultima?.id === mensagemId) return estado.ultima.resposta;

      const venceu = !!estado.expiraEm && Date.now() > estado.expiraEm;
      const atual = venceu ? null : estado.conversa;
      // Trilha: um atendimento novo quando o anterior venceu ou acabou.
      if (venceu && estado.trilha && !estado.trilha.sigilo)
        this.passoAvulso(
          estado.trilha,
          'CS.ENCERRAMENTO',
          `exp.${mensagemId}`,
          {
            decisao: 'PRAZO_VENCIDO',
            desfecho: 'EXPIRADO',
          },
        );
      const anterior = venceu ? undefined : estado.trilha;
      const turno = new Turno(
        anterior?.ref ?? randomUUID(),
        web ? 'WEB' : 'WHATSAPP',
        mensagemId,
        !!anterior?.sigilo ||
          atual?.tipo === TIPO_DENUNCIA ||
          (texto !== null && pareceDenuncia(texto)),
      );
      turno.add({
        no: 'CS.MENSAGEM',
        macroetapa: 'ENTRADA_CONSENTIMENTO',
        passoAntes: atual?.passo ?? 'livre',
      });
      // A urgência (P-09) vem antes do limite, do schema e do workflow.
      // M-6: se o item já foi gravado, a coleta não vale mais.
      const gravado = await this.jaRegistrado(sessaoRef, atual);
      // Etapa do encaminhamento (SES04): vale o arquivo recebido, nunca o que o cidadão escreve.
      const noEncaminhamento = !gravado && atual?.passo === 'encaminhamento';
      const encaminhamentoAnexado = noEncaminhamento
        ? await this.temEncaminhamento(sessaoRef)
        : undefined;
      const fixo =
        texto === null
          ? null
          : avancar(gravado ? null : atual, texto, Date.now(), {
              encaminhamentoAnexado,
            });
      const urgente = fixo?.acao === 'responder' && fixo.urgente;
      const mensagens = await this.contarMensagem(sessaoRef);
      if (!urgente && mensagens > LIMITE_MENSAGENS) {
        turno.add({
          no: 'CS.LIMITE',
          macroetapa: 'RESPOSTA',
          resultado: 'BLOQUEADA',
          decisao: 'LIMITE_MENSAGENS',
        });
        this.fecharTurno(turno);
        return web || mensagens === LIMITE_MENSAGENS + 1 ? AVISO_LIMITE : '';
      }
      if (urgente)
        turno.add({
          no: 'CS.URGENCIA',
          macroetapa: 'RESPOSTA',
          resultado: 'ENCAMINHADA',
          decisao: 'URGENCIA',
          desfecho: 'URGENCIA',
        });

      // Etapa do CPF: regra fixa no backend. Nada vai ao n8n, à OpenAI nem ao RAG.
      const noCpf = !urgente && !gravado && atual?.passo === 'cpf';
      // Consulta de protocolo (F-104): protocolo e CPF também são lidos por regra fixa.
      const naConsulta =
        !urgente &&
        !gravado &&
        (atual?.passo === 'protocolo' ||
          atual?.passo === 'consulta_cpf' ||
          atual?.passo === 'complemento_cpf' ||
          atual?.passo === 'complemento_anexo');
      // Fora da etapa, o CPF digitado vira [CPF] antes de seguir ao n8n, ao banco ou ao log.
      const entrada =
        texto === null || noCpf || naConsulta ? texto : mascararCpf(texto);
      let { conversa, resposta } = urgente
        ? { conversa: fixo.conversa, resposta: fixo.resposta }
        : (gravado ??
          (noCpf
            ? await this.passoCpf(atual, fixo)
            : naConsulta
              ? await this.passoConsulta(sessaoRef, atual, fixo, web)
              : noEncaminhamento
                ? this.passoEncaminhamento(atual, fixo)
                : await this.conduzir(
                    sessaoRef,
                    atual,
                    entrada,
                    duvida,
                    orquestrar,
                    destino,
                    web,
                    turno,
                  )));
      // Gravado durante este turno, mas a resposta do n8n se perdeu ou falhou.
      if (!urgente && !gravado)
        ({ conversa, resposta } = (await this.jaRegistrado(
          sessaoRef,
          atual,
        )) ?? { conversa, resposta });
      // Coleta que terminou sem registro: os arquivos soltos não ficam.
      if (emColeta(estado.conversa) && !emColeta(conversa))
        await this.descartarAnexos(sessaoRef);
      if (venceu && !urgente)
        resposta = `${ENCERRADO_POR_TEMPO}\n\n${resposta}`;

      if (web && conversa?.passo === 'telefone' && !conversa.recusouNumero) {
        conversa = { ...conversa, recusouNumero: true };
        resposta = resposta.replace(PERGUNTA_NUMERO, PERGUNTA_TELEFONE_WEB);
      }
      resposta = resposta.replaceAll(
        '[[telefone]]',
        destino ?? 'deste WhatsApp',
      );
      // Uma urgência chegou enquanto esta mensagem era tratada: nada a guardar.
      // M-9: a resposta antiga não sai, salvo o protocolo de algo já gravado.
      if (await this.redis.client.get(chaveDaUrgencia(sessaoRef)))
        return (await this.jaRegistrado(sessaoRef, atual)) ? resposta : '';

      const aguarda = !!conversa && conversa.passo !== 'livre';
      const expiraEm = Date.now() + INATIVIDADE_MS;
      this.passoDaConversa(turno, atual, conversa, entrada, !!urgente);
      this.fecharTurno(turno);
      const novo: Estado = {
        conversa,
        ultima: { id: mensagemId, resposta },
        ...(aguarda && { expiraEm, destino }),
        ...(aguarda && {
          trilha: {
            ref: turno.ref,
            canal: turno.canal,
            ...(turno.sigilo && { sigilo: true as const }),
          },
        }),
      };
      await this.redis.client.set(
        chave,
        JSON.stringify(novo),
        'EX',
        VALIDADE_SEGUNDOS,
      );
      if (aguarda) await this.redis.client.zadd(PRAZOS, expiraEm, sessaoRef);
      else await this.redis.client.zrem(PRAZOS, sessaoRef);
      return resposta;
    });
  }

  /** Finaliza quem passou 10 minutos sem responder (P-14). */
  async encerrarInativos(
    avisar: (destino: string, mensagem: string) => Promise<void>,
  ) {
    const vencidos = await this.redis.client.zrangebyscore(
      PRAZOS,
      0,
      Date.now(),
    );
    for (const sessaoRef of vencidos) {
      try {
        await this.comTrava(sessaoRef, async () => {
          // Outra mensagem pode ter renovado o prazo enquanto esperava.
          const prazo = await this.redis.client.zscore(PRAZOS, sessaoRef);
          if (!prazo || Number(prazo) > Date.now()) return;
          const chave = chaveDoEstado(sessaoRef);
          const salvo = await this.redis.client.get(chave);
          await this.redis.client.del(chave);
          await this.redis.client.zrem(PRAZOS, sessaoRef);
          await this.descartarAnexos(sessaoRef);
          const anterior = salvo ? (JSON.parse(salvo) as Estado) : null;
          if (anterior?.trilha && !anterior.trilha.sigilo)
            this.passoAvulso(
              anterior.trilha,
              'CS.ENCERRAMENTO',
              `ina.${sessaoRef.slice(0, 8)}.${Math.floor(Number(prazo) / 1000)}`,
              { decisao: 'INATIVIDADE', desfecho: 'EXPIRADO' },
            );
          const destino = anterior?.destino;
          if (destino) await avisar(destino, ENCERRADO_POR_TEMPO);
        });
      } catch (erro) {
        this.registrarFalha('encerrar', erro);
      }
    }
  }

  /**
   * F-09: só há anexo com coleta ativa, ciência dada e tipo conhecido. Denúncia
   * ainda não aceita arquivo (F-18).
   */
  async situacaoParaAnexo(
    sessaoRef: string,
    categoria?: string,
  ): Promise<
    'ok' | 'sem_coleta' | 'responder_antes' | 'denuncia' | 'so_imagem'
  > {
    const salvo = await this.redis.client.get(chaveDoEstado(sessaoRef));
    const estado = salvo ? (JSON.parse(salvo) as Estado) : null;
    const conversa = estado?.conversa ?? null;
    if (
      !conversa ||
      !emColeta(conversa) ||
      conversa.passo === 'protocolo' ||
      (!!estado?.expiraEm && Date.now() > estado.expiraEm)
    )
      return 'sem_coleta';
    if (conversa.passo === 'complemento_anexo')
      return categoria === undefined || categoria === 'IMAGEM'
        ? 'ok'
        : 'so_imagem';
    if (conversa.tipo === TIPO_DENUNCIA) return 'denuncia';
    return ['cenario', 'ciencia', 'cpf', 'tipo', 'complemento_cpf'].includes(
      conversa.passo,
    )
      ? 'responder_antes'
      : 'ok';
  }

  private async conversaVigente(sessaoRef: string) {
    const salvo = await this.redis.client.get(chaveDoEstado(sessaoRef));
    const estado = salvo ? (JSON.parse(salvo) as Estado) : null;
    return estado?.expiraEm && Date.now() > estado.expiraEm
      ? null
      : (estado?.conversa ?? null);
  }

  /**
   * Motor da transcrição de um áudio (depois da triagem local, que lê todo áudio e
   * barra relato de denúncia). A OpenAI só entra no passo de dúvida (assunto
   * já escolhido, texto sem dados pessoais). Em todos os outros passos (menu,
   * protocolo, coleta de nome e telefone, denúncia, primeira mensagem) o áudio
   * ainda não passou por filtro nenhum e fica no Whisper local.
   */
  async motorDeAudio(sessaoRef: string): Promise<'LOCAL' | 'OPENAI'> {
    const conversa = await this.conversaVigente(sessaoRef);
    return conversa &&
      conversa.tipo !== TIPO_DENUNCIA &&
      conversa.fluxo !== 'solicitacao' &&
      conversa.passo === 'duvida'
      ? 'OPENAI'
      : 'LOCAL';
  }

  /** Áudio não lido: avisa e repete a pergunta em que a conversa está. */
  async avisarAudio(sessaoRef: string, aviso: string) {
    return avisoComPergunta(aviso, await this.conversaVigente(sessaoRef));
  }

  /**
   * M-1: o download pode terminar depois de o cidadão confirmar, cancelar ou ser
   * interrompido. Se a coleta acabou nesse meio tempo, o anexo recém-gravado é
   * ligado ao item registrado depois do início do download, ou descartado.
   */
  async conciliarAnexo(
    sessaoRef: string,
    inicio: number,
  ): Promise<string | undefined> {
    return this.comTrava(sessaoRef, async () => {
      const situacao = await this.situacaoParaAnexo(sessaoRef);
      if (situacao !== 'sem_coleta') return this.concluirDocumento(sessaoRef);
      const salvo = await this.redis.client.get(chaveDoRegistrado(sessaoRef));
      const feito = salvo
        ? (JSON.parse(salvo) as { operacaoId: string; em?: number })
        : null;
      if (feito?.em !== undefined && feito.em >= inicio)
        await this.anexos
          ?.vincular(sessaoRef, feito.operacaoId)
          .catch((erro: unknown) =>
            this.registrarFalha('vincular anexos a', erro),
          );
      else await this.descartarAnexos(sessaoRef);
    });
  }

  /**
   * Complemento com documento de apoio: a imagem chegou com a conversa em `complemento_anexo`. Liga-a ao
   * processo, refaz o pré-veredito (SES04: sai de retido; demais: some o motivo h), audita e responde.
   * Nada vai à IA nem ao n8n nesta etapa.
   */
  private async concluirDocumento(sessaoRef: string) {
    const chave = chaveDoEstado(sessaoRef);
    const salvo = await this.redis.client.get(chave);
    const estado = salvo ? (JSON.parse(salvo) as Estado) : null;
    const conversa = estado?.conversa;
    if (
      conversa?.passo !== 'complemento_anexo' ||
      !conversa.processoComplemento ||
      !this.anexos
    )
      return undefined;
    try {
      const ids = await this.itens.documentoDeApoioRecebido(
        conversa.processoComplemento,
        sessaoRef,
        conversa.complementoDesde ?? 0,
        'complemento_cidadao',
      );
      if (ids === 'fechado') {
        await this.descartarAnexos(sessaoRef);
        await this.redis.client.set(
          chave,
          JSON.stringify({
            conversa: { passo: 'livre', atualizadoEm: Date.now() },
          } satisfies Estado),
          'EX',
          VALIDADE_SEGUNDOS,
        );
        await this.redis.client.zrem(PRAZOS, sessaoRef);
        return PEDIDO_FECHADO;
      }
      if (!ids.length) return undefined;
      // O relógio refaz de qualquer modo; aqui o resultado já fica pronto para o painel.
      await this.pre
        ?.gerar(conversa.processoComplemento)
        .catch((erro: unknown) =>
          this.registrarFalha('refazer o pré-veredito d', erro),
        );
    } catch (erro) {
      this.registrarFalha('juntar o documento d', erro);
      return 'Não consegui juntar o documento agora. Envie a imagem de novo ou "cancelar".';
    }
    await this.redis.client.set(
      chave,
      JSON.stringify({
        conversa: { passo: 'livre', atualizadoEm: Date.now() },
      } satisfies Estado),
      'EX',
      VALIDADE_SEGUNDOS,
    );
    await this.redis.client.zrem(PRAZOS, sessaoRef);
    return `Recebi o documento de apoio e juntei ao protocolo ${conversa.protocoloConsulta ?? ''}. A análise do pedido foi atualizada e um servidor vai avaliar.`;
  }

  /** Web: "Apagar esta conversa" (RN-67). Descarta coleta e anexos não confirmados. */
  async apagar(sessaoRef: string) {
    await this.comTrava(sessaoRef, async () => {
      const salvo = await this.redis.client.get(chaveDoEstado(sessaoRef));
      const trilha = salvo ? (JSON.parse(salvo) as Estado).trilha : undefined;
      if (trilha && !trilha.sigilo)
        this.passoAvulso(trilha, 'CS.ENCERRAMENTO', `apa.${randomUUID()}`, {
          decisao: 'APAGADO_PELO_CIDADAO',
          desfecho: 'CANCELADO',
        });
      await this.redis.client.del(chaveDoEstado(sessaoRef));
      await this.redis.client.zrem(PRAZOS, sessaoRef);
      await this.descartarAnexos(sessaoRef);
    });
  }

  /** Web: a coleta ainda vale (menos de 10 minutos sem mensagem)? */
  async coletaAtiva(sessaoRef: string) {
    const salvo = await this.redis.client.get(chaveDoEstado(sessaoRef));
    const estado = salvo ? (JSON.parse(salvo) as Estado) : null;
    return !!estado?.expiraEm && Date.now() <= estado.expiraEm;
  }

  private async descartarAnexos(sessaoRef: string) {
    await this.anexos
      ?.descartar(sessaoRef)
      .catch((erro: unknown) =>
        this.registrarFalha('descartar anexos de', erro),
      );
  }

  /** Ferramenta do n8n: grava o resumo guardado, nunca o que o n8n mandar. */
  async registrarConfirmado(sessaoRef: string) {
    const salvo = await this.redis.client.get(chaveDoEstado(sessaoRef));
    const estado = salvo ? (JSON.parse(salvo) as Estado) : null;
    const novo = novoItem(sessaoRef, estado?.conversa ?? null, estado?.destino);
    if (!novo) return undefined;
    const protocolo = await this.registrarComLimite(novo);
    if (estado?.trilha && !estado.trilha.sigilo)
      this.passoAvulso(estado.trilha, 'CS.REGISTRO', `reg.${novo.operacaoId}`, {
        decisao: protocolo ? 'REGISTRAR' : 'LIMITE_DE_REGISTROS',
        resultado: protocolo ? 'CONCLUIDA' : 'BLOQUEADA',
        ...(protocolo ? { desfecho: 'REGISTRADO' as const, protocolo } : {}),
      });
    return protocolo;
  }

  /**
   * O repositório projeta somente campos autorizados para este canal. Processo identificado exige o CPF do
   * titular (comparado pelo hash); processo antigo, sem titular, segue só pelo protocolo. Protocolo
   * inexistente, CPF errado e CPF ausente dão a mesma resposta e contam como tentativa errada.
   */
  async consultar(
    sessaoRef: string,
    protocolo: string,
    web = false,
    cpf?: string,
  ) {
    const chave = chaveDaConsulta(sessaoRef, protocolo);
    const erradas = Number((await this.redis.client.get(chave)) ?? 0);
    if (erradas >= TENTATIVAS_CONSULTA) return CONSULTA_BLOQUEADA;
    const titular = cpf ? await this.titulares?.buscarPorCpf(cpf) : null;
    const item = /^MT-[0-9A-Z]{1,40}$/.test(protocolo)
      ? await this.itens.consultar(protocolo, sessaoRef, web, titular?.ref)
      : null;
    if (!item) {
      const total = await this.redis.client.incr(chave);
      if (total === 1)
        await this.redis.client.expire(chave, BLOQUEIO_CONSULTA_SEGUNDOS);
      return CONSULTA_NAO_ENCONTRADA;
    }
    const data = item.atualizadoEm.toLocaleString('pt-BR', {
      timeZone: 'America/Cuiaba',
      dateStyle: 'short',
      timeStyle: 'short',
    });
    return [
      'Situação: ' + item.situacao + '.',
      'Último andamento em ' + data + '.',
      ...item.pendencias,
      ...(item.minuta_resposta
        ? [
            item.minuta_resposta,
            'Esta resposta administrativa não garante atendimento nem substitui decisão oficial.',
          ]
        : []),
    ].join('\n');
  }

  private async conduzir(
    sessaoRef: string,
    atual: Conversa | null,
    texto: string | null,
    duvida: Duvida,
    orquestrar: Orquestrar,
    destino?: string,
    web = false,
    turno?: Turno,
  ): Promise<{ conversa: Conversa | null; resposta: string }> {
    const consulta = /^consultar\s+(MT-\S*)$/i.exec(texto?.trim() ?? '');
    if (consulta) {
      // O CPF é pedido por regra fixa no passo seguinte (F-104); nada é consultado sem ele.
      turno?.add({
        no: 'CS.CONSULTA_PROTOCOLO',
        macroetapa: 'CONSULTA_ACERVO',
        fluxo: 'CONSULTA',
        desfecho: 'CONSULTADO',
        decisao: 'CONSULTAR_PROTOCOLO',
      });
      return {
        conversa: {
          passo: 'consulta_cpf',
          protocoloConsulta: consulta[1].toUpperCase().slice(0, 60),
          atualizadoEm: Date.now(),
        },
        resposta: PEDIDO_CPF_CONSULTA,
      };
    }
    // Documento de apoio depois do registro: "complementar MT-..." (sem número de pendência) pede o CPF do titular.
    const documento =
      /^complementar\s+(MT-[A-Z0-9-]{1,40})(?:\s+documento)?$/i.exec(
        texto?.trim() ?? '',
      );
    if (documento) {
      turno?.add({
        no: 'CS.COMPLEMENTO',
        macroetapa: 'REGISTRO_PROTOCOLO',
        decisao: 'COMPLEMENTAR',
      });
      return {
        conversa: {
          passo: 'complemento_cpf',
          protocoloConsulta: documento[1].toUpperCase().slice(0, 60),
          atualizadoEm: Date.now(),
        },
        resposta: PEDIDO_CPF_COMPLEMENTO,
      };
    }
    // Complementos nunca seguem ao modelo ou a um fluxo de classificação.
    if (texto && /^complementar\b/i.test(texto.trim())) {
      const partes =
        /^complementar\s+(MT-[A-Z0-9]{1,40})\s+(\d{1,9})\s+([\s\S]{1,2000})$/i.exec(
          texto.trim(),
        );
      turno?.add({
        no: 'CS.COMPLEMENTO',
        macroetapa: 'REGISTRO_PROTOCOLO',
        decisao: 'COMPLEMENTAR',
      });
      if (!partes)
        return {
          conversa: atual,
          resposta:
            'Consulte o protocolo e envie o comando indicado com a informação solicitada (até 2.000 caracteres).',
        };
      try {
        const protocolo = partes[1].toUpperCase();
        const ok = await this.itens.complementar(
          protocolo,
          sessaoRef,
          Number(partes[2]),
          partes[3],
        );
        return {
          conversa: atual,
          resposta: ok
            ? 'Complemento recebido no protocolo ' + protocolo + '.'
            : 'Não encontrei essa pendência nesta conversa. Consulte o protocolo na conversa de origem.',
        };
      } catch {
        return {
          conversa: atual,
          resposta:
            'Não consegui confirmar o complemento. Reenvie o mesmo comando.',
        };
      }
    }
    let decisao: Decisao;
    const inicioFluxo = Date.now();
    try {
      decisao = await orquestrar({
        conversa: atual,
        registroDisponivel: await this.itens.disponivel(),
        trilhaRef: this.refParaFluxo(turno),
      });
      // N-1: com coleta em andamento, o texto nunca vai ao workflow de dúvida.
      if (
        decisao.acao === 'duvida' &&
        (emColeta(atual) || (texto !== null && pareceDenuncia(texto)))
      )
        throw new Error('Ação recusada.');
    } catch (erro) {
      this.registrarFalha('conduzir', erro);
      turno?.add({
        no: 'CS.ORQUESTRAR',
        macroetapa: 'ROTEAMENTO',
        resultado: 'FALHOU',
        codigoErro: 'WORKFLOW_INDISPONIVEL',
        duracaoMs: Date.now() - inicioFluxo,
      });
      return this.contingencia(sessaoRef, atual, texto, destino, web, turno);
    }
    turno?.add({
      no: 'CS.ORQUESTRAR',
      macroetapa: 'ROTEAMENTO',
      duracaoMs: Date.now() - inicioFluxo,
      decisao: decisao.acao === 'duvida' ? 'DUVIDA' : 'RESPONDER',
    });
    // O backend garante a etapa do CPF, mesmo que o workflow a pule.
    const porta = portaDoCpf({ ...decisao.conversa, atualizadoEm: Date.now() });
    if (porta.resposta)
      return { conversa: porta.conversa, resposta: porta.resposta };
    // Idem para o documento de apoio: o workflow não pula direto ao resumo.
    const portaEnc = portaDoEncaminhamento(porta.conversa);
    const conversa = portaEnc.conversa;
    if (portaEnc.resposta) return { conversa, resposta: portaEnc.resposta };
    if (decisao.acao !== 'duvida')
      return { conversa, resposta: decisao.resposta };
    const inicioDuvida = Date.now();
    const duvidaStatus = { falhou: false };
    const orientacao = await duvida(this.refParaFluxo(turno)).catch(() => {
      duvidaStatus.falhou = true;
      return SEM_DUVIDAS;
    });
    turno?.add({
      no: 'CS.DUVIDA',
      macroetapa: 'CONSULTA_ACERVO',
      motor: 'OPENAI',
      fluxo: 'DUVIDA',
      resultado: duvidaStatus.falhou ? 'FALHOU' : 'CONCLUIDA',
      ...(duvidaStatus.falhou
        ? { codigoErro: 'DUVIDA_INDISPONIVEL' }
        : { desfecho: 'ORIENTADO' as const }),
      duracaoMs: Date.now() - inicioDuvida,
    });
    // A-3: se o WF-01 perguntou algo, a próxima mensagem responde a ele.
    if (typeof orientacao !== 'string')
      return {
        conversa: { ...conversa, passo: 'duvida' },
        resposta: orientacao.pergunta,
      };
    return { conversa, resposta: `${orientacao}\n\n${decisao.resposta}` };
  }

  /**
   * Etapa do CPF. O CPF existe só nesta função: vira titular (cifrado, com hash)
   * e o estado guarda a referência e a máscara. Falha ao gravar mantém a etapa.
   */
  private async passoCpf(
    atual: Conversa,
    fixo: Passo | null,
  ): Promise<{ conversa: Conversa; resposta: string }> {
    if (!fixo) return { conversa: atual, resposta: avisoSomenteTexto(atual) };
    if (fixo.acao === 'responder')
      return { conversa: fixo.conversa, resposta: fixo.resposta };
    if (fixo.acao !== 'cpf' || !this.titulares)
      return { conversa: atual, resposta: CONTINGENCIA };
    try {
      const titular = await this.titulares.obterOuCriar(fixo.cpf);
      return seguirDepoisDoCpf(fixo.conversa, titular);
    } catch (erro) {
      this.registrarFalha('guardar o titular d', erro);
      return {
        conversa: atual,
        resposta:
          'Não consegui guardar o CPF agora. Envie de novo ou "cancelar".',
      };
    }
  }

  /**
   * Etapas do protocolo e do CPF da consulta: regra fixa no backend, nada vai ao n8n, à OpenAI nem ao RAG.
   * O CPF existe só aqui, em memória, e só é comparado pelo hash do titular.
   */
  private async passoConsulta(
    sessaoRef: string,
    atual: Conversa | null,
    fixo: Passo | null,
    web: boolean,
  ): Promise<{ conversa: Conversa | null; resposta: string }> {
    if (!fixo) return { conversa: atual, resposta: avisoSomenteTexto(atual) };
    if (fixo.acao === 'responder')
      return { conversa: fixo.conversa, resposta: fixo.resposta };
    if (fixo.acao === 'documento')
      return this.passoDocumento(sessaoRef, atual, fixo, web);
    if (fixo.acao !== 'consultar')
      return { conversa: atual, resposta: CONTINGENCIA };
    try {
      return {
        conversa: fixo.conversa,
        resposta: await this.consultar(
          sessaoRef,
          fixo.protocolo,
          web,
          fixo.cpf,
        ),
      };
    } catch (erro) {
      this.registrarFalha('consultar', erro);
      return {
        conversa: atual,
        resposta:
          'Não consegui consultar agora. Envie o CPF de novo ou "cancelar".',
      };
    }
  }

  /**
   * Complemento com documento de apoio: mesma conferência da consulta (hash do titular, resposta única,
   * bloqueio de 5 erros por sessão e protocolo). Passando, a conversa espera a imagem.
   */
  private async passoDocumento(
    sessaoRef: string,
    atual: Conversa | null,
    fixo: Extract<Passo, { acao: 'documento' }>,
    web: boolean,
  ): Promise<{ conversa: Conversa | null; resposta: string }> {
    const { protocolo } = fixo;
    const chave = chaveDaConsulta(sessaoRef, protocolo);
    try {
      if (
        Number((await this.redis.client.get(chave)) ?? 0) >= TENTATIVAS_CONSULTA
      )
        return { conversa: fixo.conversa, resposta: CONSULTA_BLOQUEADA };
      const titular = fixo.cpf
        ? await this.titulares?.buscarPorCpf(fixo.cpf)
        : null;
      const achado = /^MT-[0-9A-Z]{1,40}$/.test(protocolo)
        ? await this.itens.localizarParaDocumento(
            protocolo,
            sessaoRef,
            web,
            titular?.ref,
          )
        : null;
      if (!achado) {
        const total = await this.redis.client.incr(chave);
        if (total === 1)
          await this.redis.client.expire(chave, BLOQUEIO_CONSULTA_SEGUNDOS);
        return { conversa: fixo.conversa, resposta: CONSULTA_NAO_ENCONTRADA };
      }
      if (!achado.aceitaDocumento)
        return {
          conversa: fixo.conversa,
          resposta:
            'Só solicitações aceitam documento de apoio. Envie "menu" para outras opções.',
        };
      if (!achado.aberto)
        return {
          conversa: fixo.conversa,
          resposta:
            PEDIDO_FECHADO,
        };
      return {
        conversa: {
          passo: 'complemento_anexo',
          processoComplemento: achado.processoId,
          complementoDesde: Date.now(),
          protocoloConsulta: protocolo,
          atualizadoEm: Date.now(),
        },
        resposta: `Certo. ${PEDIDO_DOCUMENTO_COMPLEMENTO}`,
      };
    } catch (erro) {
      this.registrarFalha('conferir o titular d', erro);
      return {
        conversa: atual,
        resposta:
          'Não consegui conferir agora. Envie o CPF de novo ou "cancelar".',
      };
    }
  }

  /** Há arquivo de encaminhamento (imagem) guardado nesta coleta, ainda sem processo? */
  private temEncaminhamento(sessaoRef: string): Promise<boolean> {
    return this.anexos
      ? this.anexos.temEncaminhamentoDaColeta(sessaoRef).catch(() => false)
      : Promise.resolve(false);
  }

  /** Etapa do encaminhamento (SES04): regra fixa, o texto não vai ao n8n nem à OpenAI. */
  private passoEncaminhamento(
    atual: Conversa,
    fixo: Passo | null,
  ): { conversa: Conversa; resposta: string } {
    if (!fixo) return { conversa: atual, resposta: avisoSomenteTexto(atual) };
    if (fixo.acao === 'responder')
      return { conversa: fixo.conversa, resposta: fixo.resposta };
    return { conversa: atual, resposta: CONTINGENCIA };
  }

  /** P-12: menu numerado enquanto o n8n está fora. Nada vai a workflow. */
  private async contingencia(
    sessaoRef: string,
    atual: Conversa | null,
    texto: string | null,
    destino?: string,
    web = false,
    turno?: Turno,
  ): Promise<{ conversa: Conversa | null; resposta: string }> {
    turno?.add({
      no: 'CS.CONTINGENCIA',
      macroetapa: 'ROTEAMENTO',
      motor: 'LOCAL',
      resultado: 'CONTINGENCIA',
      decisao: 'MENU_LOCAL',
    });
    if (texto === null)
      return { conversa: atual, resposta: avisoSomenteTexto(atual) };
    const noMenu = (aviso: string) => ({
      conversa: { passo: 'menu' as const, atualizadoEm: Date.now() },
      resposta: `${aviso}\n\n${MENU}`,
    });
    const coletando = emColeta(atual);
    if (!coletando && !(await this.itens.disponivel())) {
      turno?.add({
        no: 'CS.RESPOSTA',
        macroetapa: 'RESPOSTA',
        motor: 'LOCAL',
        resultado: 'BLOQUEADA',
        decisao: 'INDISPONIVEL',
        desfecho: 'INDISPONIVEL',
      });
      return {
        conversa: null,
        resposta: 'Atendimento indisponível agora. Tente mais tarde.',
      };
    }
    if (!coletando && atual?.passo !== 'menu') return noMenu(CONTINGENCIA);

    const passo = avancar(atual, texto);
    if (passo.acao === 'duvida' || (!coletando && texto.trim() === '1'))
      return noMenu(SEM_DUVIDAS);
    if (passo.acao === 'cpf') return this.passoCpf(passo.conversa, passo);
    if (passo.acao === 'registrar')
      return this.registrar(sessaoRef, passo, destino, turno);
    if (passo.acao === 'consultar' || passo.acao === 'documento')
      return this.passoConsulta(sessaoRef, atual, passo, web);
    return { conversa: passo.conversa, resposta: passo.resposta };
  }

  private async jaRegistrado(sessaoRef: string, conversa: Conversa | null) {
    if (!conversa?.operacaoId) return null;
    const salvo = await this.redis.client.get(chaveDoRegistrado(sessaoRef));
    if (!salvo) return null;
    const feito = JSON.parse(salvo) as {
      operacaoId: string;
      protocolo: string;
    };
    if (feito.operacaoId !== conversa.operacaoId) return null;
    return {
      conversa: { passo: 'mais', atualizadoEm: Date.now() } as Conversa,
      resposta: `${mensagemDeRegistro(feito.protocolo, conversa.fluxo)}\n\nPosso ajudar em algo mais?`,
    };
  }

  private async ocupada(sessaoRef: string) {
    return !!(await this.redis.client.get(chaveDaTrava(sessaoRef)));
  }

  /**
   * Chat web: limite por IP do cidadão (só contra abuso em massa, janela de 10 minutos).
   * Guarda só o hash do IP, e a urgência nunca passa por aqui.
   */
  async dentroDoLimiteDoIp(ip: string) {
    const chave = `chatbot:web:limite:ip:${createHash('sha256').update(ip).digest('hex').slice(0, 32)}`;
    const total = await this.redis.client.incr(chave);
    if (total === 1) await this.redis.client.expire(chave, JANELA_SEGUNDOS);
    return total <= LIMITE_MENSAGENS_POR_IP;
  }

  private async contarMensagem(sessaoRef: string) {
    const chave = `chatbot:wa:limite:mensagens:${sessaoRef}`;
    const total = await this.redis.client.incr(chave);
    if (total === 1) await this.redis.client.expire(chave, JANELA_SEGUNDOS);
    return total;
  }

  /** `null` quando o número já fez os registros do dia (P-15). */
  private async registrarComLimite(novo: NovoItem) {
    const chave = `chatbot:wa:limite:registros:${novo.sessaoRef}`;
    const feitos = await this.redis.client.smembers(chave);
    // Uma urgência interrompeu a coleta: não grava mais.
    if (await this.redis.client.get(chaveDaUrgencia(novo.sessaoRef)))
      throw new Error('Coleta interrompida.');
    // Repetir a mesma confirmação não conta de novo.
    if (!feitos.includes(novo.operacaoId) && feitos.length >= LIMITE_REGISTROS)
      return null;
    const protocolo = await this.itens.registrar(novo);
    await this.anexos
      ?.vincular(novo.sessaoRef, novo.operacaoId)
      .catch((erro: unknown) => this.registrarFalha('vincular anexos a', erro));
    await this.redis.client.set(
      chaveDoRegistrado(novo.sessaoRef),
      JSON.stringify({
        operacaoId: novo.operacaoId,
        protocolo,
        em: Date.now(),
      }),
      'EX',
      VALIDADE_SEGUNDOS,
    );
    if (!feitos.includes(novo.operacaoId))
      await this.guardarMinuta(
        novo,
        protocolo,
        novo.fluxo === 'solicitacao'
          ? await this.temEncaminhamentoDoItem(novo)
          : undefined,
      );
    await this.redis.client.sadd(chave, novo.operacaoId);
    if (!feitos.length) await this.redis.client.expire(chave, DIA_SEGUNDOS);
    return protocolo;
  }

  /** Depois de vincular: o item registrado tem arquivo de encaminhamento? */
  private async temEncaminhamentoDoItem(novo: NovoItem) {
    return (
      (await this.anexos
        ?.temEncaminhamentoDaOperacao(novo.operacaoId)
        .catch(() => false)) ?? false
    );
  }

  /** Dados do PDF de um registro recém-feito. Só solicitação tem PDF. */
  private async guardarMinuta(
    novo: NovoItem,
    protocolo: string,
    encaminhamentoAnexado?: boolean,
  ) {
    if (novo.fluxo !== 'solicitacao') return;
    const cenario = cenarios[novo.cenario ?? 'medicamento'];
    const dados = {
      protocolo,
      cenario: cenario.rotulo,
      // A linha da indicação mostra o fato do anexo, não resposta do cidadão.
      rotulo_indicacao: exigeEncaminhamento(novo.cenario ?? 'medicamento')
        ? 'Tipo; encaminhamento anexado'
        : `${rotuloDaIndicacao(novo.cenario ?? 'medicamento')}; documento de apoio`,
      indicacao: exigeEncaminhamento(novo.cenario ?? 'medicamento')
        ? `${novo.tipo}; ${encaminhamentoAnexado ? 'sim' : 'pendente'}`
        : `${novo.tipo}; ${encaminhamentoAnexado ? 'anexado' : 'pendente'}`,
      municipio: novo.municipio,
      rotulo_detalhe: cenario.detalhe,
      detalhe: novo.medicamento!,
      motivo: novo.relato,
      nome: novo.contatoNome!,
      telefone: novo.contatoTelefone!,
    } satisfies Minuta;
    await this.redis.client.set(
      chaveDaMinuta(novo.sessaoRef),
      JSON.stringify(dados),
      'EX',
      5 * 60,
    );
  }

  /** Web: a minuta fica disponível por 5 minutos para baixar de novo, só para quem registrou. */
  async lerMinuta(sessaoRef: string): Promise<Minuta | null> {
    const salvo = await this.redis.client.get(chaveDaMinuta(sessaoRef));
    return salvo ? (JSON.parse(salvo) as Minuta) : null;
  }

  /** Entrega o PDF pendente uma única vez. */
  async retirarMinuta(sessaoRef: string): Promise<Minuta | null> {
    const chave = chaveDaMinuta(sessaoRef);
    const salvo = await this.redis.client.get(chave);
    if (!salvo || !(await this.redis.client.del(chave))) return null;
    return JSON.parse(salvo) as Minuta;
  }

  private async registrar(
    sessaoRef: string,
    { conversa }: Passo,
    destino?: string,
    turno?: Turno,
  ) {
    const { fluxo } = conversa;
    try {
      const novo = novoItem(sessaoRef, conversa, destino);
      if (!novo) throw new Error('Dados incompletos.');
      const protocolo = await this.registrarComLimite(novo);
      turno?.add({
        no: 'CS.REGISTRO',
        macroetapa: 'REGISTRO_PROTOCOLO',
        motor: 'LOCAL',
        decisao: protocolo ? 'REGISTRAR' : 'LIMITE_DE_REGISTROS',
        resultado: protocolo ? 'CONCLUIDA' : 'BLOQUEADA',
        ...(protocolo ? { desfecho: 'REGISTRADO' as const, protocolo } : {}),
      });
      const conversaLivre: Conversa = {
        passo: 'livre',
        atualizadoEm: Date.now(),
      };
      if (!protocolo)
        return {
          conversa: conversaLivre,
          resposta:
            'Você atingiu o limite de registros por hoje. Nada foi registrado. Tente amanhã.',
        };
      return {
        conversa: conversaLivre,
        resposta: `${mensagemDeRegistro(protocolo, fluxo)}\nPara consultar, envie "menu" e escolha a opção 4.`,
      };
    } catch (erro) {
      this.registrarFalha('registrar', erro);
      turno?.add({
        no: 'CS.REGISTRO',
        macroetapa: 'REGISTRO_PROTOCOLO',
        motor: 'LOCAL',
        resultado: 'FALHOU',
        codigoErro: 'REGISTRO_FALHOU',
      });
      return {
        conversa,
        resposta:
          'Não consegui registrar agora. Seus dados foram mantidos: envie 1 para tentar de novo ou "cancelar".',
      };
    }
  }

  /** Passo fora de um turno (encerramento, registro pelo n8n). Só códigos e números. */
  private passoAvulso(
    trilha: NonNullable<Estado['trilha']>,
    no: string,
    sufixo: string,
    dados: {
      decisao: string;
      desfecho?: Desfecho;
      resultado?: 'CONCLUIDA' | 'BLOQUEADA';
      protocolo?: string;
    },
  ) {
    const { decisao, resultado, ...resto } = dados;
    this.trilha?.registrarPasso({
      resultado: resultado ?? 'CONCLUIDA',
      chave: `be.${sufixo}`.slice(0, 100),
      atendimentoRef: trilha.ref,
      canal: trilha.canal,
      origem: 'BACKEND',
      no,
      macroetapa: no === 'CS.REGISTRO' ? 'REGISTRO_PROTOCOLO' : 'RESPOSTA',
      motor: 'LOCAL',
      versaoFluxo: VERSAO_FLUXO,
      decisao,
      ...resto,
    });
  }

  /** Passo do estado em que a conversa ficou, e a resposta ao cidadão. */
  private passoDaConversa(
    turno: Turno,
    atual: Conversa | null,
    conversa: Conversa | null,
    texto: string | null,
    urgente: boolean,
  ) {
    // A virada para denúncia descarta os passos deste turno e marca SIGILO.
    if (conversa?.tipo === TIPO_DENUNCIA) turno.sigilo = true;
    if (urgente || turno.sigilo) return;
    const antes = atual?.passo ?? 'livre';
    const comando = texto === null ? '' : normalizar(texto);
    const recusou = antes === 'ciencia' && conversa?.passo === 'menu';
    const cancelou = comando === 'cancelar' && emColeta(atual);
    // Só o fato (informado ou recusado), nunca o número nem a máscara.
    const cpf =
      antes === 'cpf' && !cancelou && conversa?.passo !== 'cpf'
        ? conversa?.cpfStatus === 'INFORMADO'
          ? 'CPF_INFORMADO'
          : conversa?.cpfStatus === 'RECUSADO'
            ? 'CPF_RECUSADO'
            : undefined
        : undefined;
    const decisao = recusou
      ? 'RECUSAR_CIENCIA'
      : cancelou
        ? 'CANCELAR'
        : (cpf ??
          (comando === 'menu'
            ? 'ABRIR_MENU'
            : conversa?.passo === antes
              ? 'REPETIR'
              : 'AVANCAR'));
    // CS.PASSO.CPF não está no catálogo de nós (n8n/catalogo-nos.json, trilha T2): fica só a decisão em CS.RESPOSTA.
    if (
      conversa &&
      conversa.passo !== 'cpf' &&
      conversa.passo !== 'consulta_cpf' &&
      conversa.passo !== 'complemento_cpf' &&
      conversa.passo !== 'complemento_anexo' &&
      conversa.passo !== 'encaminhamento'
    ) {
      turno.add({
        no: `CS.PASSO.${conversa.passo.toUpperCase()}`,
        macroetapa: MACROETAPA_DO_PASSO[conversa.passo],
        passoAntes: antes,
        passoDepois: conversa.passo,
        decisao,
        fluxo: fluxoDaConversa(conversa),
        ...((recusou || cancelou) && { desfecho: 'CANCELADO' as const }),
      });
    }
    turno.add({ no: 'CS.RESPOSTA', macroetapa: 'RESPOSTA', decisao });
  }

  /** Só vai ao n8n o ref de atendimento comum, com a trilha ligada. */
  private refParaFluxo(turno?: Turno) {
    return turno && !turno.sigilo && this.trilha?.ativa ? turno.ref : undefined;
  }

  /** Envia os passos do turno, ou só a marca SIGILO. Nunca lança erro. */
  private fecharTurno(turno: Turno) {
    if (!this.trilha) return;
    if (turno.sigilo) this.trilha.marcarSigilo(turno.ref, turno.canal);
    else for (const passo of turno.passos) this.trilha.registrarPasso(passo);
  }

  // Sem o erro completo: ele pode carregar o texto do cidadão.
  private registrarFalha(acao: string, erro: unknown) {
    this.logger.error(
      `Falha ao ${acao} item (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
    );
  }

  /** Mensagens seguidas do mesmo número são tratadas uma de cada vez. */
  private async comTrava<T>(sessaoRef: string, operacao: () => Promise<T>) {
    const trava = chaveDaTrava(sessaoRef);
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
