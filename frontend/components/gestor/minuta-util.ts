/** Utilitários puros da minuta e da confirmação do veredito (sem DOM, testáveis em Node). */

export const LIMITE_MINUTA = 20000;

export type VereditoConfirmavel = "VIAVEL" | "NAO_VIAVEL";

export const frasesDeConfirmacao: Record<VereditoConfirmavel, string> = {
  VIAVEL: "confirmo aptidão",
  NAO_VIAVEL: "confirmo inaptidão",
};

/** Ignora caixa, acentos e espaços repetidos ou nas pontas (igual ao servidor). */
export function normalizarFrase(frase: string): string {
  return frase
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function fraseConfere(frase: string, veredito: VereditoConfirmavel): boolean {
  return normalizarFrase(frase) === normalizarFrase(frasesDeConfirmacao[veredito]);
}

const entidades: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
};

/** Conta caracteres de texto, sem marcadores (mesma regra do servidor). */
export function contarCaracteres(html: string): number {
  const texto = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (e) => entidades[e] ?? e);
  return [...texto.replace(/ /g, " ").trim()].length;
}

const trocas: Record<string, string> = {
  b: "strong",
  strong: "strong",
  i: "em",
  em: "em",
  h1: "h2",
  h2: "h2",
  h3: "h3",
  h4: "h3",
  h5: "h3",
  h6: "h3",
  p: "p",
  div: "p",
  br: "br",
  ul: "ul",
  ol: "ol",
  li: "li",
};

const descartaConteudo = new Set(["script", "style", "head", "title", "iframe", "object", "template", "noscript"]);

/**
 * Sanitiza HTML para o conjunto permitido: p, br, strong, em, h2, h3, ul, ol, li.
 * Sem atributos. Tags desconhecidas somem (o texto fica). O texto restante é
 * reescapado, então a saída nunca contém marcação além da lista acima.
 */
export function sanitizarHtml(entrada: string): string {
  const sem = entrada.replace(/<!--[\s\S]*?-->/g, "").replace(/\u0000/g, "");
  const partes = sem.split(/(<\/?[a-zA-Z][^<>]*>)/);
  let saida = "";
  let ignorando: string | null = null;
  for (const parte of partes) {
    const tag = /^<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)[^>]*?(\/?)>$/.exec(parte);
    if (!tag) {
      if (ignorando) continue;
      saida += parte.replace(/&(?!(nbsp|amp|lt|gt|quot|#39);)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      continue;
    }
    const fecha = tag[1] === "/";
    const nome = tag[2].toLowerCase();
    if (ignorando) {
      if (fecha && nome === ignorando) ignorando = null;
      continue;
    }
    if (descartaConteudo.has(nome)) {
      if (!fecha && tag[3] !== "/") ignorando = nome;
      continue;
    }
    const novo = trocas[nome];
    if (!novo) continue;
    if (novo === "br") {
      if (!fecha) saida += "<br>";
      continue;
    }
    saida += fecha ? `</${novo}>` : `<${novo}>`;
  }
  return saida;
}
