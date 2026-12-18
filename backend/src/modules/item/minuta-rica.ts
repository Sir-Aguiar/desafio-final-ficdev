/**
 * Texto rico da minuta. Só estes marcadores sobrevivem: parágrafo, negrito,
 * itálico, dois níveis de título, lista com marcadores e lista numerada.
 * Atributos, scripts, estilos e qualquer outra tag são descartados.
 */
export const LIMITE_MINUTA = 20_000;

const PERMITIDAS = new Set([
  'p',
  'br',
  'strong',
  'em',
  'h2',
  'h3',
  'ul',
  'ol',
  'li',
]);
// Equivalentes comuns dos editores, normalizados para a lista acima.
const EQUIVALENTES: Record<string, string> = {
  b: 'strong',
  i: 'em',
  h1: 'h2',
  h4: 'h3',
  h5: 'h3',
  h6: 'h3',
};
// O conteúdo destas tags é descartado junto com elas.
const COM_CONTEUDO_DESCARTADO = [
  'script',
  'style',
  'iframe',
  'object',
  'template',
];

const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?>/g;

export function sanitizarMinuta(entrada: string): string {
  let texto = entrada.replace(/<!--[\s\S]*?-->/g, '');
  for (const tag of COM_CONTEUDO_DESCARTADO)
    texto = texto.replace(
      new RegExp(`<\\s*${tag}\\b[\\s\\S]*?(?:<\\s*/\\s*${tag}\\s*>|$)`, 'gi'),
      '',
    );
  let saida = '';
  let fim = 0;
  for (const m of texto.matchAll(TAG)) {
    saida += escapar(texto.slice(fim, m.index));
    fim = m.index + m[0].length;
    const nome = m[2]!.toLowerCase();
    const alvo = EQUIVALENTES[nome] ?? nome;
    if (!PERMITIDAS.has(alvo)) continue;
    saida += alvo === 'br' ? '<br>' : `<${m[1]}${alvo}>`;
  }
  saida += escapar(texto.slice(fim));
  return saida.trim();
}

// Mantém entidades já escapadas e escapa o resto de `<` e `>` soltos.
function escapar(parte: string) {
  return parte.replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const ENTIDADES: Record<string, string> = {
  '&lt;': '<',
  '&gt;': '>',
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};
const desescapar = (s: string) =>
  s.replace(
    /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|[a-zA-Z]+);/g,
    (e, d, h) => {
      // Numéricas (&#64;, &#x40;) também valem: não podem burlar o RF10.
      const cod = d ? Number(d) : h ? parseInt(h, 16) : null;
      if (cod !== null)
        return cod > 0 && cod <= 0x10ffff ? String.fromCodePoint(cod) : e;
      return ENTIDADES[e] ?? e;
    },
  );

/** Texto puro para validar (RF10) e medir. Mesmo texto, sem marcadores. */
export function minutaParaTexto(html: string): string {
  return desescapar(
    html
      .replace(/<\/(?:p|h2|h3|li|ul|ol)>|<br>/g, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/\n{3,}/g, '\n\n'),
  ).trim();
}

/** WhatsApp: título em negrito numa linha, listas simples, sentido preservado. */
export function minutaParaWhatsapp(html: string): string {
  let numero = 0;
  let marcador = '- ';
  let saida = '';
  for (const parte of html.split(/(<\/?(?:p|br|strong|em|h2|h3|ul|ol|li)>)/)) {
    switch (parte) {
      case '<ol>':
        numero = 0;
        marcador = '#';
        break;
      case '<ul>':
        marcador = '- ';
        break;
      case '<li>':
        numero++;
        saida += marcador === '#' ? `${numero}. ` : marcador;
        break;
      case '<h2>':
      case '<h3>':
        saida += '*';
        break;
      case '</h2>':
      case '</h3>':
        saida += '*\n\n';
        break;
      case '<strong>':
      case '</strong>':
        saida += '*';
        break;
      case '<em>':
      case '</em>':
        saida += '_';
        break;
      case '</li>':
      case '<br>':
        saida += '\n';
        break;
      case '</p>':
        saida += '\n\n';
        break;
      case '<p>':
      case '</ul>':
      case '</ol>':
        break;
      default:
        saida += desescapar(parte);
    }
  }
  return saida.replace(/\n{3,}/g, '\n\n').trim();
}
