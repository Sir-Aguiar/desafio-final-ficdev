import { mascarar } from './mascarar.js';

// Os mesmos critérios locais são usados pelo WF-06 antes de acionar ferramentas.
const PARECE_DENUNCIA =
  /\b(denunc\w*|desvi\w*|fraud\w*|corrup\w*|propina|suborn\w*|assedi\w*|abus\w*|crime\w*|ilegal\w*|irregularidades?|roub\w*|furt\w*|agress\w*|viol\w*|cobra\w*|cobranca|extors\w*|ameac\w*|maus tratos|discrimin\w*|racis\w*|favorec\w*|superfatur\w*|esquema|vend(e|endo|em|eu)|pagamento por fora|prevaric\w*|negligen\w*|mal tratad\w*|(?:pediu|pediram|exigiu|exigiram)\b.{0,55}\b(?:reais|dinheiro|pix)|(?:fica|ficam|ficou|ficaram) com os|tratou mal|(?:onde|como) (?:registro|relato|informo|reporto|reclamo) que|(?:so|apenas|somente) (?:os |seus )?(?:parentes|familiares|amigos)|(?:parentes|familiares|amigos) (?:na|para a|na frente da) fila)\b/;
const INICIO_PERGUNTA =
  /^(?:(?:por favor|ola)\s+)?(?:e\s+)?(?:(?:como|onde|quando|qual|quais|o que|que|quanto|quantos|quantas|posso|preciso saber|gostaria de saber|queria saber|quero saber|tenho uma duvida sobre|duvida sobre|existe)\s+(?:(?:e|sao|o|a|os|as|um|uma)\s+)*(?:faco|fazer|fica|ficam|saber|preciso|posso|pe[cç]o|pedir|marco|marcar|encontro|encontrar|consigo|conseguir|agendo|agendar|renovo|renovar|retirar|retiro|conferir|confiro|entregar|entrego|buscar|busco|recebo|receber|acesso|acessar|consultar|consulto|solicitar|solicito|funciona|funcionamento|funcionam|levo|levar|submeto|apresentar|apresento|preencher|preencho|tem|ha|e|sao|devo|preco|custo|horario|prazo|tempo|documentos?|documentacao|endereco|local|unidade|servicos?|medicamentos?|consultas?|exames?|vagas?|orientacao|guias?|receita|prescricao|lme|ceaf|tfd|processo|etapa|criterios?|requisitos?|canais?|canal|fluxo|cadastro|segunda via|norma|regra|link|site|portal|ouvidoria|quanto)\b|aqui em\b)/;
const ORACAO_ADICIONAL =
  /\b(se|porque|pois|ja que|mas|porem|contudo|apesar de|mesmo que|sendo que|para quem)\b/;
const TEMA_CURTO =
  /^(?:acesso|regulacao|horario|farmacia|dispensacao|documentacao|agendamento|renovacao|cadastro|segunda via|encaminhamento)\b(?: (?:d[aeo]s?|n[aeo]s?|em|para|pelo|e|municipal|estadual|funcionamento|alto|custo|especializada|publica|online|sus|ceaf|lme|tfd|medicamentos?|consultas?|exames?|procedimentos?|atendimento|protocolo|posto|farmacia|saude|guia))*$/;

// Só vocabulário administrativo segue de uma pergunta em texto livre ao provedor.
// Conteúdo fora deste vocabulário pode ser reformulado no menu local.
const VOCABULARIO = new Set(
  `
  a abrir acesso acessar acompanhar agendamento agendar agendo agilidade agora
  alto ampla analise antes ao apos apresentar apresento aqui as atestado ate atende
  atendem atendimento atraves atual atualizacao atualizar aguardo autorizacao
  aval avaliacao basica basico buscar busco cadastro cadastrar canal canais
  caracteristicas caro caros cartao central ceaf certidao cidadao como consigo conseguir
  comprovar comprovante com comprovacao consultar consulta consulto consultas
  conferencia conferir confiro contato credenciamento criterios cronograma
  custo da das de deferimento dele dela demora descricao desejar devo dia dias
  dispensa dispensacao disponivel disponibilidade dispensa do dois dos documentos
  documento documentacao e e-mail email em encaminhamento encontro encontrar
  endereco entregar entrego entrega etapas etapa existe exames exame exibe
  exigencia exigencias expedicao faco farmacia farmaceutica farmacia fechada
  feriado fica ficam ficticia ficticio fila ficha fluxo formulario forma fora fornecimento fornecem funciona
  funcionam funcionamento guia guias habilitacao horario horarios ha hospital
  hoje informacao informacoes informo iniciar inicio inscrever inscricao
  inscricoes insulina interesse intermunicipal interestadual ir ja la laudo laudos
  lei levo levar lme liberacao limite lista link local locais mais manual manuais
  marcacao marcar marco mato grosso mt meio minha minhas meu meus
  municipio municipal municipios nascimento na nas nao necessaria necessarias necessario necessarios necessidade
  nacional no nos nota normas novo nova num numero o obtem obter oficial
  online onde orientacao orientacoes os ou ouvidoria para pedir peco pela pelas
  pelo pelos periodicidade periodo perto posso posto prazo preco preencho preencher
  preenchimento preferencial prescricao precisa preciso presenca primeira primeiro
  prioritario prioridade procedimento procedimentos processo protocolo protocolos
  proximo proximos publica publicacao publicacoes publico qual quando quantas
  quantos quanto quais que quero queria receita recebimento recebo receber
  recentes reemissao referencia referenciada referentes regionais regional
  registro registrar regulacao regulamento regulamentos renovacao renovar renovo
  requerimento requisito requisitos responsavel resultado resultados retirada
  retirar retiro retornar retorno revisao rotina sabado saber
  saude segunda semelhante sem semana semanas senha sera seria servico servicos
  sim site sistema solicitacao solicitacoes solicitar solicito solicita sobre
  sus telefone telefonico tempo tem terapeutica terminam tfd
  todos todas tratamento tratamentos transplante transplantes triagem
  ultima ultimo um uma unidade unidades uso usar usamos uti vaga vagas validade
  ve vejo verificar versao vigente vigencia via vias vinculo web
  alto-custo cuiaba varzea grande sinop rondonopolis tangara caceres
  medicamentos medicamento remedio remedios agendada agendado especializada
  especializadas especialista inicial estadual gratuita gratuito
  segunda-feira terca-feira quarta-feira quinta-feira sexta-feira segunda turno
  manha tarde noite feira feriados aonde`
    .trim()
    .split(/\s+/),
);

function normalizar(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}-]+/gu, ' ')
    .trim();
}

export function pareceDenuncia(texto: string): boolean {
  return PARECE_DENUNCIA.test(normalizar(texto));
}

const PEDIDO_DE_DENUNCIA =
  /\b(?:quero|queria|gostaria de|preciso|vou|desejo|posso|como)\b(?:\s+\w+){0,3}\s+(?:fazer|registrar|abrir|dar|realizar|formalizar|prestar)\s+(?:uma|a)\s+denuncia\b|^(?:quero|queria|gostaria de|preciso|vou)\s+denunciar$/;

/**
 * Frase curta que só PEDE para fazer uma denúncia ("quero fazer uma denúncia"), sem relato:
 * não há conteúdo a proteger. Qualquer outro termo de denúncia ou frase longa não vale.
 */
export function pedidoDeDenuncia(texto: string): boolean {
  const limpo = normalizar(texto);
  if (limpo.split(' ').length > 9 || !PEDIDO_DE_DENUNCIA.test(limpo))
    return false;
  return !pareceDenuncia(limpo.replace(/\bdenunc\w*/g, ''));
}

/** Relatos livres e textos ambíguos seguem no menu local. */
export function consultaAdministrativa(texto: string): boolean {
  if (pareceDenuncia(texto) || /[\r\n;:]|[.!?]\s+\S/.test(texto)) return false;
  const comando = normalizar(mascarar(texto));
  return (
    !ORACAO_ADICIONAL.test(comando) &&
    (INICIO_PERGUNTA.test(comando) || TEMA_CURTO.test(comando)) &&
    comando.split(' ').every((palavra) => VOCABULARIO.has(palavra))
  );
}

/** Busca direta também recebe palavras-chave isoladas do acervo. */
export function buscaAdministrativa(texto: string): boolean {
  const comando = normalizar(mascarar(texto));
  return (
    !pareceDenuncia(texto) &&
    !ORACAO_ADICIONAL.test(comando) &&
    comando.split(' ').every((palavra) => VOCABULARIO.has(palavra))
  );
}
