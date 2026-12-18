import { randomUUID } from 'node:crypto';
import {
  cenarios,
  chavesDeCenario,
  tiposDeManifestacao,
  tiposDeSolicitacao,
  TIPO_DENUNCIA,
  type Cenario,
  type Fluxo,
} from '../item/item.js';

export const LIMITE_TEXTO = 500;
export const LIMITE_DENUNCIA = 3000;
const LIMITE_MUNICIPIO = 80;
const PRAZO_COLETA_MS = 24 * 60 * 60 * 1000;

export type Conversa = {
  passo:
    | 'livre'
    | 'menu'
    // Passos próprios do n8n. Na contingência valem como o menu.
    | 'assunto'
    | 'confirmar'
    | 'escolher'
    | 'duvida'
    | 'mais'
    | 'cenario'
    | 'ciencia'
    | 'tipo'
    | 'municipio'
    | 'medicamento'
    | 'texto'
    | 'nome'
    | 'telefone'
    | 'resumo'
    | 'protocolo';
  fluxo?: Fluxo;
  /** Ausente vale medicamento. Em outros cenários, `tipo` é a indicação médica. */
  cenario?: Cenario;
  tipo?: string;
  municipio?: string;
  texto?: string;
  medicamento?: string;
  nome?: string;
  /** `whatsapp` é o número em uso; o serviço preenche `[[telefone]]`. */
  telefone?: string;
  recusouNumero?: boolean;
  operacaoId?: string;
  /** Só o WF-06 usa: tentativas sem entender e pedido de resumo curto. */
  tentativas?: number;
  resumoPedido?: boolean;
  atualizadoEm: number;
};

export type Passo = { conversa: Conversa } & (
  | { acao: 'responder'; resposta: string; urgente?: true }
  | { acao: 'duvida' }
  | { acao: 'registrar' }
  | { acao: 'consultar'; protocolo: string }
);

export const MENU = `Como posso ajudar? Responda com o número.
1. Tirar uma dúvida
2. Fazer uma solicitação
3. Registrar uma manifestação
4. Consultar um protocolo`;

/** Texto aprovado pelo usuário (F-08). */
export const TEXTO_ANEXOS =
  'Se você enviar foto, áudio ou vídeo, o arquivo será guardado em servidor do projeto, e só servidores autorizados poderão vê-lo. Um programa local lerá o texto da imagem. O áudio é lido primeiro por um programa local. Relato de denúncia, em qualquer momento da conversa, nunca vai a serviço externo (se a conversa virar denúncia, o áudio fica guardado como evidência); só uma pergunta sobre serviços pode ter o áudio enviado à OpenAI (serviço externo) para virar texto, e ele é apagado depois. Esse texto é automático e pode ter erros. O arquivo fica guardado por 90 dias depois que o seu pedido for decidido, e depois é apagado. Em denúncia, os dados de localização da foto serão removidos, mas sua voz ou seu rosto podem identificar você. O WhatsApp (Meta) também guarda o arquivo, fora do nosso controle. Envie só dados fictícios.';

const CIENCIA = `Seus dados serão usados somente para analisar este registro. Isto é um protótipo: informe apenas dados fictícios.
${TEXTO_ANEXOS}
Você aceita?
1. Concordo
2. Não concordo`;

const CIENCIA_DENUNCIA = `Este canal não garante anonimato e o sigilo é parcial: todo servidor autenticado do painel verá a denúncia. Para denúncia anônima, use o Fale Cidadão, a ouvidoria oficial do Estado. Não pedimos nome nem telefone. Isto é um protótipo: informe apenas dados fictícios. Fotos e vídeos não são aceitos em denúncia por enquanto. Se você enviar áudio, um programa local lê a fala, o arquivo fica guardado como evidência e nunca vai à OpenAI nem a outro serviço externo.
Você concorda em continuar?
1. Concordo
2. Não concordo`;

export const AVISO_TRIAGEM =
  'Isto é uma triagem de viabilidade: não é o pedido formal e não garante atendimento.';
const AVISO_CONTATO =
  'Nome e telefone servem para a área da secretaria procurar você se o caso for viável. Use somente dados fictícios.';

const RISCO_A_VIDA =
  'Você não está só. Ligue 188 (CVV) para conversar agora, de graça, a qualquer hora. Se houver perigo imediato, ligue 192 (SAMU).';
const EMERGENCIA = 'Em caso de emergência, ligue 192 (saúde) ou 190 (polícia).';

export const SOMENTE_TEXTO = 'Por enquanto só aceito mensagens de texto.';

const PASSOS_SEM_COLETA: readonly Conversa['passo'][] = [
  'livre',
  'menu',
  'assunto',
  'confirmar',
  'escolher',
  'duvida',
  'mais',
];
export const emColeta = (conversa: Conversa | null) =>
  !PASSOS_SEM_COLETA.includes(conversa?.passo ?? 'livre');

export function normalizar(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

// P-09: frases fixas, comparadas sem maiúsculas, acentos e pontuação.
const riscoAVida =
  /\b(me matar|me mato|quero morrer|vontade de morrer|tirar minha vida|tirar a minha vida|acabar com a minha vida|acabar com minha vida|me suicidar|suicidio|me machucar|me cortar)\b/;
const pessoa =
  '(ele|ela|mae|pai|filho|filha|bebe|crianca|avo|neto|neta|marido|esposo|esposa|irmao|irma|tio|tia|sogro|sogra|primo|prima|namorado|namorada|amigo|amiga|vizinho|vizinha|paciente|senhor|senhora|pessoa)';
const emergencia = new RegExp(
  String.raw`\b(ajuda urgente|e urgente|e uma urgencia|e uma emergencia|me ajuda urgente|falta de ar(?! condicionado)|dor(es)? (muito )?(fortes? )?no (meu )?peito|aperto no (meu )?peito|(estou|to|fiquei|` +
    pessoa +
    String.raw` (esta|ta|ficou|esta ficando|ta ficando)) sem ar(?! (condicionado|refrigerad))|faltando ar(?! (condicionado|refrigerad))|infartando|enfartando|nao consigo respirar|nao consegue respirar|sem respirar|parou de respirar|nao (esta|ta) respirando|^nao respira|` +
    pessoa +
    String.raw` nao respira(?! (pelo|pela) (nariz|boca))|desmaiou|desmaiando|estou sendo agredido|estou sendo agredida)\b|^(socorro|urgencia|urgente|emergencia)$`,
);

export const temUrgencia = (texto: string) => !!respostaDeUrgencia(texto);

function respostaDeUrgencia(texto: string) {
  const frase = normalizar(texto)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  if (riscoAVida.test(frase)) return RISCO_A_VIDA;
  if (emergencia.test(frase)) return EMERGENCIA;
}

export const limiteDoTexto = (conversa: Pick<Conversa, 'tipo'>) =>
  conversa.tipo === TIPO_DENUNCIA ? LIMITE_DENUNCIA : LIMITE_TEXTO;

const lista = (opcoes: readonly string[]) =>
  opcoes.map((opcao, i) => `${i + 1}. ${opcao}`).join('\n');

function pergunta(conversa: Conversa): string {
  const { passo, fluxo, tipo, municipio, texto } = conversa;
  const solicitacao = fluxo === 'solicitacao';
  const cenario = cenarios[conversa.cenario ?? 'medicamento'];
  switch (passo) {
    case 'menu':
      return MENU;
    case 'cenario':
      return `Qual é o pedido?\n${lista(chavesDeCenario.map((c) => cenarios[c].rotulo))}`;
    case 'ciencia':
      if (tipo === TIPO_DENUNCIA) return CIENCIA_DENUNCIA;
      return solicitacao ? `${AVISO_TRIAGEM}\n\n${CIENCIA}` : CIENCIA;
    case 'tipo':
      if (cenario.perguntaIndicacao) return cenario.perguntaIndicacao;
      return solicitacao
        ? `Qual é o tipo do pedido?\n${lista(tiposDeSolicitacao)}`
        : `Qual é o tipo de manifestação?\n${lista(tiposDeManifestacao)}`;
    case 'municipio':
      return 'Qual é o município?';
    case 'texto':
      return solicitacao
        ? `Conte o motivo do pedido em até ${LIMITE_TEXTO} caracteres.`
        : `Escreva o relato em até ${limiteDoTexto(conversa)} caracteres.`;
    case 'medicamento':
      return cenario.perguntaDetalhe;
    case 'nome':
      return `${AVISO_CONTATO}\n\nQual é o nome da pessoa a contatar?`;
    case 'telefone':
      return conversa.recusouNumero
        ? 'Informe o telefone com DDD, por exemplo: 65 99999-0000.'
        : 'Posso usar o número [[telefone]] para contato?\n1. Sim\n2. Não';
    case 'resumo':
      return `Confira:
${solicitacao ? cenario.indicacao : 'Tipo'}: ${tipo}
Município: ${municipio}
${solicitacao ? `${cenario.detalhe}: ${conversa.medicamento}\nMotivo` : 'Relato'}: ${texto}${
        solicitacao
          ? `\nNome: ${conversa.nome}\nTelefone: ${conversa.telefone === 'whatsapp' ? '[[telefone]]' : conversa.telefone}`
          : ''
      }

1. Confirmar
2. Não registrar`;
    case 'protocolo':
      return 'Informe o protocolo (começa com MT-).';
    default:
      return MENU;
  }
}

export function avancar(
  atual: Conversa | null,
  entrada: string,
  agora = Date.now(),
): Passo {
  const vazia: Conversa = { passo: 'livre', atualizadoEm: agora };
  const conversa: Conversa = { ...(atual ?? vazia), atualizadoEm: agora };
  // O PostgreSQL recusa o caractere nulo.
  const texto = entrada.replaceAll('\u0000', '').trim();
  const comando = normalizar(texto);

  const ir = (mudanca: Partial<Conversa>, prefixo = ''): Passo => {
    const nova = { ...conversa, ...mudanca };
    return {
      conversa: nova,
      acao: 'responder',
      resposta: prefixo + pergunta(nova),
    };
  };
  const encerrar = (resposta: string): Passo => ({
    conversa: vazia,
    acao: 'responder',
    resposta,
  });
  const noMenu = (prefixo: string): Passo => ({
    conversa: { passo: 'menu', atualizadoEm: agora },
    acao: 'responder',
    resposta: `${prefixo}\n\n${MENU}`,
  });
  const repetir = (exemplo = '1') =>
    ir(
      {},
      `Não entendi. Responda com o número, por exemplo: ${exemplo}. Para desistir, envie "cancelar".\n\n`,
    );

  const coletando = emColeta(conversa);
  // Antes de tudo: vale com ou sem coleta e nunca segue para o workflow.
  const urgencia = respostaDeUrgencia(texto);
  if (urgencia) {
    const interrompida = coletando && conversa.passo !== 'protocolo';
    return {
      conversa: vazia,
      acao: 'responder',
      urgente: true,
      resposta: interrompida
        ? `${urgencia}\n\nA coleta foi interrompida e nada foi registrado.`
        : urgencia,
    };
  }
  if (atual && agora - atual.atualizadoEm > PRAZO_COLETA_MS) {
    if (coletando)
      return noMenu(
        'A conversa anterior ficou mais de 24 horas sem resposta e os dados foram descartados.',
      );
    conversa.passo = 'livre';
  }
  if (comando === 'menu') {
    return coletando
      ? ir({}, 'Há uma coleta em andamento. Responda ou envie "cancelar".\n\n')
      : ir({ passo: 'menu' });
  }
  if (comando === 'cancelar') {
    return noMenu(
      coletando
        ? 'Coleta cancelada. Os dados foram descartados.'
        : 'Não há coleta em andamento.',
    );
  }
  switch (conversa.passo) {
    case 'livre':
      return { conversa: vazia, acao: 'duvida' };
    case 'assunto':
    case 'confirmar':
    case 'escolher':
    case 'duvida':
    case 'mais':
    case 'menu':
      if (comando === '1') return encerrar('Escreva sua dúvida.');
      if (comando === '2')
        return ir({ passo: 'cenario', fluxo: 'solicitacao' });
      if (comando === '3')
        return ir({ passo: 'ciencia', fluxo: 'manifestacao' });
      if (comando === '4') return ir({ passo: 'protocolo' });
      return { conversa: vazia, acao: 'duvida' };
    case 'cenario': {
      const cenario = /^\d$/.test(comando)
        ? chavesDeCenario[Number(comando) - 1]
        : undefined;
      return cenario ? ir({ passo: 'ciencia', cenario }) : repetir();
    }
    case 'ciencia':
      if (comando === '1')
        return ir({ passo: conversa.tipo ? 'municipio' : 'tipo' });
      if (comando === '2') return noMenu('Certo. Nada foi coletado.');
      return repetir();
    case 'tipo': {
      if (conversa.cenario && conversa.cenario !== 'medicamento') {
        const indicacao = ['Sim', 'Não', 'Não sei'].find(
          (opcao) => normalizar(opcao) === comando,
        );
        return indicacao
          ? ir({ passo: 'municipio', tipo: indicacao })
          : ir({}, 'Responda sim, não ou não sei.\n\n');
      }
      const tipos: readonly string[] =
        conversa.fluxo === 'solicitacao'
          ? tiposDeSolicitacao
          : tiposDeManifestacao;
      const tipo = /^\d$/.test(comando)
        ? tipos[Number(comando) - 1]
        : undefined;
      if (tipo === TIPO_DENUNCIA) return ir({ passo: 'ciencia', tipo });
      return tipo ? ir({ passo: 'municipio', tipo }) : repetir();
    }
    case 'municipio':
      if (!texto || Array.from(texto).length > LIMITE_MUNICIPIO)
        return ir({}, 'Informe somente o nome do município.\n\n');
      return ir({
        passo: conversa.fluxo === 'solicitacao' ? 'medicamento' : 'texto',
        municipio: texto,
      });
    case 'medicamento':
      if (!texto || Array.from(texto).length > 120)
        return ir({}, 'Responda em poucas palavras.\n\n');
      return ir({ passo: 'texto', medicamento: texto });
    case 'texto':
      if (!texto) return ir({});
      if (Array.from(texto).length > limiteDoTexto(conversa))
        return ir(
          {},
          `O texto passou de ${limiteDoTexto(conversa)} caracteres. Resuma e envie de novo.\n\n`,
        );
      return conversa.fluxo === 'solicitacao'
        ? ir({ passo: 'nome', texto })
        : ir({ passo: 'resumo', texto, operacaoId: randomUUID() });
    case 'nome':
      if (
        !/\p{L}/u.test(texto) ||
        Array.from(texto).length > 80 ||
        /^(nao sei|nao)$/.test(comando)
      )
        return ir({});
      return ir({ passo: 'telefone', nome: texto });
    case 'telefone': {
      const digitos = texto.replace(/[\s().-]/g, '');
      const confirmar = (telefone: string) =>
        ir({ passo: 'resumo', telefone, operacaoId: randomUUID() });
      if (/^\d{10,11}$/.test(digitos)) return confirmar(digitos);
      if (/^(1|sim)$/.test(comando) && !conversa.recusouNumero)
        return confirmar('whatsapp');
      // M-10: resposta não entendida repete a pergunta, sem recusar o número.
      return /^(2|nao)$/.test(comando) || /\d/.test(comando)
        ? ir({ recusouNumero: true })
        : ir({});
    }
    case 'resumo':
      if (comando === '1') return { conversa, acao: 'registrar' };
      if (comando === '2') return noMenu('Certo. Nada foi registrado.');
      return repetir();
    case 'protocolo':
      return {
        conversa: vazia,
        acao: 'consultar',
        protocolo: texto.toUpperCase(),
      };
  }
}

/** Aviso sobre um áudio que não pôde ser lido: não avança e repete a pergunta atual. */
export function avisoComPergunta(aviso: string, conversa: Conversa | null) {
  return !conversa || conversa.passo === 'livre'
    ? `${aviso} Se preferir, envie "menu" para ver as opções.`
    : `${aviso}\n\n${pergunta(conversa)}`;
}

/** Resposta a áudio, foto ou arquivo: avisa e não avança. */
export function avisoSomenteTexto(conversa: Conversa | null) {
  return !conversa || conversa.passo === 'livre'
    ? `${SOMENTE_TEXTO} Envie "menu" para ver as opções.`
    : `${SOMENTE_TEXTO}\n\n${pergunta(conversa)}`;
}
