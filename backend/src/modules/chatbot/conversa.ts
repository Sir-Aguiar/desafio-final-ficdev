import { randomUUID } from 'node:crypto';
import {
  cenarios,
  chavesDeCenario,
  documentoDeApoio,
  exigeEncaminhamento,
  perguntaDaIndicacao,
  rotuloDaIndicacao,
  tiposDeManifestacao,
  tiposDeSolicitacao,
  TIPO_DENUNCIA,
  type Cenario,
  type Fluxo,
} from '../item/item.js';
import { mascararCpf } from '../ia/mascarar.js';
import { mascaraDoCpf, normalizarCpf } from '../titular/cpf.js';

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
    // Pede o CPF por regra fixa: a mensagem nunca vai ao n8n, à OpenAI nem ao RAG.
    | 'cpf'
    | 'tipo'
    | 'municipio'
    | 'medicamento'
    | 'texto'
    | 'nome'
    | 'telefone'
    // Documento de apoio ANEXADO (SES04: encaminhamento, exigido; demais solicitações: opcional).
    | 'encaminhamento'
    | 'resumo'
    | 'protocolo'
    // Consulta de protocolo: pede o CPF do titular por regra fixa (F-104, CA-CR-10).
    | 'consulta_cpf'
    // Documento de apoio depois do registro: CPF do titular e, depois, a imagem (por regra fixa).
    | 'complemento_cpf'
    | 'complemento_anexo';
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
  /** Referência do titular e máscara. O CPF em si nunca fica no estado. */
  titularRef?: string;
  cpfMascara?: string;
  cpfStatus?: CpfStatusConversa;
  /** Protocolo digitado na consulta, à espera do CPF. Nunca o CPF. */
  protocoloConsulta?: string;
  /** Processo já conferido pelo titular, à espera da imagem do documento de apoio. */
  processoComplemento?: string;
  /** Instante (ms) em que a etapa da imagem abriu: só imagem recebida depois disso entra no processo. */
  complementoDesde?: number;
  /** Tentativas de CPF inválido seguidas (a 3ª oferece seguir sem CPF ou voltar ao menu). */
  cpfTentativas?: number;
  /**
   * Como a etapa do documento de apoio terminou. `anexado` (havia arquivo) ou
   * `pendente` (cidadão sem o documento). Ausente: a etapa ainda não foi feita.
   * Só o fato, nunca o conteúdo do documento.
   */
  encaminhamento?: 'anexado' | 'pendente';
  operacaoId?: string;
  /** Só o WF-06 usa: tentativas sem entender e pedido de resumo curto. */
  tentativas?: number;
  resumoPedido?: boolean;
  atualizadoEm: number;
};

export type CpfStatusConversa = 'INFORMADO' | 'RECUSADO' | 'NAO_SE_APLICA';

/** Solicitação e manifestação que não é denúncia pedem CPF. Denúncia nunca. */
export const pedeCpf = (conversa: Pick<Conversa, 'fluxo' | 'tipo'>): boolean =>
  conversa.fluxo === 'solicitacao' ||
  (conversa.fluxo === 'manifestacao' && conversa.tipo !== TIPO_DENUNCIA);

export type Passo = { conversa: Conversa } & (
  | { acao: 'responder'; resposta: string; urgente?: true }
  /** CPF que passou nos dígitos. Só existe aqui, em memória: o serviço grava e descarta. */
  | { acao: 'cpf'; cpf: string }
  | { acao: 'duvida' }
  | { acao: 'registrar' }
  /** `cpf` só existe aqui, em memória: o serviço compara pelo hash do titular e descarta. */
  | { acao: 'consultar'; protocolo: string; cpf?: string }
  /** Complemento com documento de apoio: mesma conferência do titular que a consulta. */
  | { acao: 'documento'; protocolo: string; cpf?: string }
);

export const MENU = `Como posso ajudar? Responda com o número.
1. Tirar uma dúvida
2. Fazer uma solicitação
3. Registrar uma manifestação
4. Consultar um protocolo`;

/** Texto aprovado pelo usuário (F-08). */
export const TEXTO_ANEXOS =
  'Se você enviar foto, áudio ou vídeo, o arquivo será guardado em servidor do projeto, e só servidores autorizados poderão vê-lo. Um programa local lerá o texto da imagem. O áudio é lido primeiro por um programa local. Relato de denúncia, em qualquer momento da conversa, nunca vai a serviço externo (se a conversa virar denúncia, o áudio fica guardado como evidência); só uma pergunta sobre serviços pode ter o áudio enviado à OpenAI (serviço externo) para virar texto, e ele é apagado depois. Esse texto é automático e pode ter erros. O arquivo fica guardado por 90 dias depois que o seu pedido for decidido, e depois é apagado. Em denúncia, os dados de localização da foto serão removidos, mas sua voz ou seu rosto podem identificar você. O WhatsApp (Meta) também guarda o arquivo, fora do nosso controle.';

const CIENCIA = `Seus dados serão usados somente para analisar este registro.
${TEXTO_ANEXOS}
Você aceita?
1. Concordo
2. Não concordo`;

/** Formato real do protocolo (MT- + 12 caracteres do alfabeto de gerarProtocolo, sem hífen). */
export const EXEMPLO_PROTOCOLO = 'MT-7K2M9QX4R8TA';

const ENCAMINHAMENTO_NAO_RECEBIDO =
  'Ainda não recebi o arquivo do documento. Escrever que tem o documento não vale: envie a foto ou responda "pular" ou "não tenho".';
/** Demais cenários: o documento é de apoio, não bloqueia. */
const SEM_DOCUMENTO_DE_APOIO =
  `Certo, seguimos sem o documento de apoio. Depois de registrar, você pode enviá-lo: envie "complementar" e o protocolo (por exemplo, complementar ${EXEMPLO_PROTOCOLO}), informe o CPF do titular e mande a foto do documento.`;
/** RF-CR-13: explica a necessidade e o caminho do complemento; não inventa veredito. */
const SEM_ENCAMINHAMENTO =
  `Sem o documento de encaminhamento a verificação de viabilidade não é feita. Você pode registrar assim mesmo e enviar o documento depois: envie "complementar" e o protocolo (por exemplo, complementar ${EXEMPLO_PROTOCOLO}), informe o CPF do titular e mande a foto do documento.`;
const SEM_DOCUMENTO =
  /^(nao tenho|nao tenho agora|nao|sem documento|sem encaminhamento|depois|pular)$/;

const TENTATIVAS_CPF = 3;
const PEDIDO_CPF = `Para identificar seu pedido e permitir a consulta depois, informe seu CPF, só números. Ele é guardado cifrado, não é repetido por inteiro nesta conversa e você pode pedir a exclusão dos seus dados a qualquer momento.
Se preferir não informar, responda "prefiro não informar": sem CPF eu só posso tirar dúvidas, não registro solicitação nem manifestação identificada.`;
const CPF_ESGOTADO = `Não consegui conferir o CPF em ${TENTATIVAS_CPF} tentativas. Como prefere seguir?
1. Seguir sem CPF (só dúvidas, nada será registrado)
2. Voltar ao menu`;
export const PEDIDO_CPF_CONSULTA =
  'Para consultar, informe também o CPF do titular do pedido, só números. Ele não é repetido na conversa. Se o pedido for anterior à coleta do CPF e você não tem como informar, responda "não tenho". Para desistir, envie "cancelar".';
export const PEDIDO_CPF_COMPLEMENTO =
  'Para enviar o documento de apoio, informe o CPF do titular do pedido, só números. Ele não é repetido na conversa. Se o pedido for anterior à coleta do CPF e você não tem como informar, responda "não tenho". Para desistir, envie "cancelar".';
export const PEDIDO_DOCUMENTO_COMPLEMENTO =
  'Envie agora a foto do documento de apoio (só imagem; PDF não é aceito). Para desistir, envie "cancelar".';
const RECUSA_CPF =
  /^(prefiro nao( informar)?|nao (quero|vou|desejo|prefiro)( informar)?|nao informar|recuso|nao tenho|sem cpf|pular)$/;
const SEM_CPF =
  'Certo. Sem o CPF não registro solicitação nem manifestação identificada, e nada foi coletado. Você segue só com informações e dúvidas.';

const CIENCIA_DENUNCIA = `Este canal não garante anonimato e o sigilo é parcial: todo servidor autenticado do painel verá a denúncia. Para denúncia anônima, use o Fale Cidadão, a ouvidoria oficial do Estado. Não pedimos nome nem telefone. Fotos e vídeos não são aceitos em denúncia por enquanto. Se você enviar áudio, um programa local lê a fala, o arquivo fica guardado como evidência e nunca vai à OpenAI nem a outro serviço externo.
Você concorda em continuar?
1. Concordo
2. Não concordo`;

export const AVISO_TRIAGEM =
  'Isto é uma triagem de viabilidade: não é o pedido formal e não garante atendimento.';
const AVISO_CONTATO =
  'Nome e telefone servem para a área da secretaria procurar você se o caso for viável.';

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

/** Zera o que sobrou de uma coleta anterior, para a recusa de um fluxo não valer no seguinte. */
const SEM_CPF_NO_ESTADO = {
  titularRef: undefined,
  cpfMascara: undefined,
  cpfStatus: undefined,
  cpfTentativas: undefined,
  encaminhamento: undefined,
} as const;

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
    case 'cpf':
      return (conversa.cpfTentativas ?? 0) >= TENTATIVAS_CPF
        ? CPF_ESGOTADO
        : PEDIDO_CPF;
    case 'tipo':
      if (perguntaDaIndicacao(conversa.cenario ?? 'medicamento'))
        return perguntaDaIndicacao(conversa.cenario ?? 'medicamento');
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
    case 'encaminhamento':
      return `Agora, o documento de apoio.\n${documentoDeApoio(conversa.cenario ?? 'medicamento').pergunta}`;
    case 'resumo':
      return `Confira:
${solicitacao ? rotuloDaIndicacao(conversa.cenario ?? 'medicamento') : 'Tipo'}: ${tipo}${
        solicitacao
          ? exigeEncaminhamento(conversa.cenario ?? 'medicamento')
            ? `\nEncaminhamento anexado: ${conversa.encaminhamento === 'anexado' ? 'sim' : 'pendente'}`
            : `\nDocumento de apoio: ${conversa.encaminhamento === 'anexado' ? 'anexado' : 'pendente'}`
          : ''
      }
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
    case 'consulta_cpf':
      return PEDIDO_CPF_CONSULTA;
    case 'complemento_cpf':
      return PEDIDO_CPF_COMPLEMENTO;
    case 'complemento_anexo':
      return PEDIDO_DOCUMENTO_COMPLEMENTO;
    default:
      return MENU;
  }
}

export function avancar(
  atual: Conversa | null,
  entrada: string,
  agora = Date.now(),
  /** Fatos do banco que a regra pura não vê (hoje: há anexo de encaminhamento na coleta?). */
  contexto: { encaminhamentoAnexado?: boolean } = {},
): Passo {
  const vazia: Conversa = { passo: 'livre', atualizadoEm: agora };
  const conversa: Conversa = { ...(atual ?? vazia), atualizadoEm: agora };
  // O PostgreSQL recusa o caractere nulo.
  const bruto = entrada.replaceAll('\u0000', '').trim();
  // Fora da etapa do CPF, qualquer CPF digitado vira [CPF] antes de ir ao estado ou adiante.
  // Na consulta o CPF também é lido aqui, por regra fixa (F-104).
  const texto =
    conversa.passo === 'cpf' ||
    conversa.passo === 'consulta_cpf' ||
    conversa.passo === 'complemento_cpf'
      ? bruto
      : mascararCpf(bruto);
  const comando = normalizar(texto);
  // QA-CPF-08: "Prefiro não informar." com ponto final também é recusa.
  const semPontuacao = comando.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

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
    const interrompida =
      coletando &&
      conversa.passo !== 'protocolo' &&
      conversa.passo !== 'consulta_cpf' &&
      conversa.passo !== 'complemento_cpf' &&
      conversa.passo !== 'complemento_anexo';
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
        return ir({
          passo: 'cenario',
          fluxo: 'solicitacao',
          ...SEM_CPF_NO_ESTADO,
        });
      if (comando === '3')
        return ir({
          passo: 'ciencia',
          fluxo: 'manifestacao',
          ...SEM_CPF_NO_ESTADO,
        });
      if (comando === '4') return ir({ passo: 'protocolo' });
      return { conversa: vazia, acao: 'duvida' };
    case 'cenario': {
      const cenario = /^\d$/.test(comando)
        ? chavesDeCenario[Number(comando) - 1]
        : undefined;
      return cenario ? ir({ passo: 'ciencia', cenario }) : repetir();
    }
    case 'ciencia':
      if (comando === '1') {
        // Depois do consentimento: solicitação pede o CPF antes de tudo. Manifestação
        // pede depois do tipo, para a denúncia (que já escolheu o tipo) nunca pedir.
        if (conversa.tipo) return ir({ passo: 'municipio' });
        return ir({
          passo: conversa.fluxo === 'solicitacao' ? 'cpf' : 'tipo',
        });
      }
      if (comando === '2') return noMenu('Certo. Nada foi coletado.');
      return repetir();
    case 'tipo': {
      if (perguntaDaIndicacao(conversa.cenario ?? 'medicamento')) {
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
      if (tipo === TIPO_DENUNCIA)
        return ir({ passo: 'ciencia', tipo, ...SEM_CPF_NO_ESTADO });
      if (!tipo) return repetir();
      return ir({
        passo:
          conversa.fluxo === 'manifestacao' &&
          conversa.cpfStatus !== 'INFORMADO'
            ? 'cpf'
            : 'municipio',
        tipo,
      });
    }
    case 'cpf': {
      // Defesa: denúncia nunca fica na etapa do CPF.
      if (!pedeCpf(conversa))
        return ir({ passo: 'municipio', ...SEM_CPF_NO_ESTADO });
      const esgotado = (conversa.cpfTentativas ?? 0) >= TENTATIVAS_CPF;
      if (esgotado ? comando === '1' : RECUSA_CPF.test(semPontuacao))
        return {
          conversa: {
            passo: 'menu',
            cpfStatus: 'RECUSADO',
            atualizadoEm: agora,
          },
          acao: 'responder',
          resposta: `${SEM_CPF}\n\n${MENU}`,
        };
      if (esgotado)
        return comando === '2'
          ? noMenu('Certo. Nada foi coletado.')
          : repetir();
      const cpf = normalizarCpf(bruto);
      if (cpf) return { conversa, acao: 'cpf', cpf };
      const tentativas = (conversa.cpfTentativas ?? 0) + 1;
      return ir(
        { cpfTentativas: tentativas },
        tentativas >= TENTATIVAS_CPF
          ? ''
          : 'Não consegui conferir esse CPF. Envie os 11 números do CPF (com ou sem pontos e traço) ou "prefiro não informar".\n\n',
      );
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
        !/\p{L}/u.test(texto.replaceAll('[CPF]', '')) ||
        Array.from(texto).length > 80 ||
        /^(nao sei|nao)$/.test(comando)
      )
        return ir({});
      return ir({ passo: 'telefone', nome: texto });
    case 'telefone': {
      const digitos = texto.replace(/[\s().-]/g, '');
      const confirmar = (telefone: string) =>
        ir({ passo: 'encaminhamento', telefone });
      if (/^\d{10,11}$/.test(digitos)) return confirmar(digitos);
      if (/^(1|sim)$/.test(comando) && !conversa.recusouNumero)
        return confirmar('whatsapp');
      // M-10: resposta não entendida repete a pergunta, sem recusar o número.
      return /^(2|nao)$/.test(comando) || /\d/.test(comando)
        ? ir({ recusouNumero: true })
        : ir({});
    }
    case 'encaminhamento': {
      // O cidadão não prova o documento escrevendo: só vale o arquivo recebido.
      if (contexto.encaminhamentoAnexado)
        return ir({
          passo: 'resumo',
          encaminhamento: 'anexado',
          operacaoId: randomUUID(),
        });
      // QA-CPF2-03: "pular." e "não tenho!" valem como "pular" e "não tenho".
      if (SEM_DOCUMENTO.test(semPontuacao))
        return ir(
          {
            passo: 'resumo',
            encaminhamento: 'pendente',
            operacaoId: randomUUID(),
          },
          `${exigeEncaminhamento(conversa.cenario ?? 'medicamento') ? SEM_ENCAMINHAMENTO : SEM_DOCUMENTO_DE_APOIO}\n\n`,
        );
      return ir({}, `${ENCAMINHAMENTO_NAO_RECEBIDO}\n\n`);
    }
    case 'resumo':
      if (comando === '1') return { conversa, acao: 'registrar' };
      if (comando === '2') return noMenu('Certo. Nada foi registrado.');
      return repetir();
    case 'protocolo':
      // Qualquer texto segue para o CPF: pedir o CPF só para protocolo que existe revelaria que ele existe.
      return ir({
        passo: 'consulta_cpf',
        protocoloConsulta: texto.toUpperCase().slice(0, 60),
      });
    case 'consulta_cpf': {
      const protocolo = conversa.protocoloConsulta ?? '';
      if (RECUSA_CPF.test(semPontuacao))
        return { conversa: vazia, acao: 'consultar', protocolo };
      const cpf = normalizarCpf(bruto);
      if (cpf) return { conversa: vazia, acao: 'consultar', protocolo, cpf };
      return ir(
        {},
        'Não consegui conferir esse CPF. Envie os 11 números do CPF ou "não tenho".\n\n',
      );
    }
    case 'complemento_cpf': {
      const protocolo = conversa.protocoloConsulta ?? '';
      if (RECUSA_CPF.test(semPontuacao))
        return { conversa: vazia, acao: 'documento', protocolo };
      const cpf = normalizarCpf(bruto);
      if (cpf) return { conversa: vazia, acao: 'documento', protocolo, cpf };
      return ir(
        {},
        'Não consegui conferir esse CPF. Envie os 11 números do CPF ou "não tenho".\n\n',
      );
    }
    case 'complemento_anexo':
      // Só vale a imagem recebida: texto repete o pedido.
      return ir({}, 'Ainda não recebi a imagem do documento.\n\n');
  }
}

const PASSOS_DEPOIS_DO_CPF: readonly Conversa['passo'][] = [
  'tipo',
  'municipio',
  'medicamento',
  'texto',
  'nome',
  'telefone',
  'encaminhamento',
  'resumo',
];

/**
 * Porta do CPF para a conversa que vem do n8n (WF-06): o backend é quem garante a
 * ordem. Denúncia nunca leva titular nem CPF. Solicitação e manifestação identificada
 * não passam da etapa sem CPF informado: viram a etapa "cpf" com a pergunta fixa.
 */
export function portaDoCpf(conversa: Conversa): {
  conversa: Conversa;
  resposta?: string;
} {
  if (conversa.fluxo && !pedeCpf(conversa)) {
    const limpa = { ...conversa };
    delete limpa.titularRef;
    delete limpa.cpfMascara;
    delete limpa.cpfStatus;
    delete limpa.cpfTentativas;
    return { conversa: limpa };
  }
  const exige =
    !!conversa.fluxo &&
    PASSOS_DEPOIS_DO_CPF.includes(conversa.passo) &&
    conversa.cpfStatus !== 'INFORMADO' &&
    (conversa.fluxo === 'solicitacao' || conversa.passo !== 'tipo');
  if (!exige) return { conversa };
  const naEtapa: Conversa = { ...conversa, passo: 'cpf' };
  return { conversa: naEtapa, resposta: pergunta(naEtapa) };
}

/**
 * Porta do documento de apoio (todo cenário de solicitação) para a conversa que vem do n8n (WF-06): se o
 * workflow pulou a etapa e foi direto ao resumo, o backend a devolve ao passo
 * `encaminhamento`. Assim o pré-veredito nunca nasce de uma resposta de texto.
 */
export function portaDoEncaminhamento(conversa: Conversa): {
  conversa: Conversa;
  resposta?: string;
} {
  const exige =
    conversa.fluxo === 'solicitacao' &&
    conversa.passo === 'resumo' &&
    !conversa.encaminhamento;
  if (!exige) return { conversa };
  const naEtapa: Conversa = { ...conversa, passo: 'encaminhamento' };
  return { conversa: naEtapa, resposta: pergunta(naEtapa) };
}

/**
 * Depois de gravar o titular: guarda só a referência e a máscara, e segue
 * para a pergunta seguinte (tipo na solicitação, município na manifestação).
 */
export function seguirDepoisDoCpf(
  conversa: Conversa,
  titular: { ref: string; mascara: string },
  agora = Date.now(),
): { conversa: Conversa; resposta: string } {
  const proximo: Conversa = {
    ...conversa,
    passo: conversa.fluxo === 'solicitacao' ? 'tipo' : 'municipio',
    titularRef: titular.ref,
    cpfMascara: titular.mascara,
    cpfStatus: 'INFORMADO',
    cpfTentativas: undefined,
    atualizadoEm: agora,
  };
  return {
    conversa: proximo,
    resposta: `Recebi o CPF ${titular.mascara}. Se estiver errado, envie "cancelar" e comece de novo.\n\n${pergunta(proximo)}`,
  };
}

export { mascaraDoCpf };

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
