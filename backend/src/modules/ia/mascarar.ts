import { cpfValido } from '../titular/cpf.js';

/**
 * Grupos de dígitos separados por 1 a 4 caracteres que não são letra nem número: espaços (inclusive
 * vários e quebra de linha), ponto, vírgula, ponto e vírgula, barra, barra invertida, barra vertical, `+`,
 * sublinhado, hífen e travessões. Ficam de fora `:`, `(`, `)` e `@`, que separam data, hora e telefone.
 * Antes de valer, o texto passa por `paraAscii` (largura total e zero-width).
 */
const GRUPO_DE_DIGITOS = /\d+/g;
const SEPARADOR = /^[\s.,;|+/\\_\-\u2010-\u2015\u2212]{1,4}$/u;
/** Protocolo `MT-2026-0000001` não é CPF, mesmo que os dígitos fechem. */
const DENTRO_DE_PROTOCOLO = /\bMT-$/i;
/** Telefone `65 99999-1234` e `65 999991234` (DDD, 9 dígitos): mesmo formato de 11 dígitos, outro dado. */
const FORMA_DE_TELEFONE = [
  [2, 5, 4],
  [2, 4, 5],
  [2, 9],
];

/**
 * Mesmo tamanho do original, para os índices valerem nos dois: caracteres de largura total (U+FF01 a U+FF5E)
 * viram o ASCII correspondente e os de largura zero (U+200B a U+200D, U+2060, U+FEFF) viram espaço.
 */
function paraAscii(texto: string): string {
  return texto
    .replace(/[\uFF01-\uFF5E]/g, (c) =>
      String.fromCharCode(c.charCodeAt(0) - 0xfee0),
    )
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, ' ');
}

type Grupo = { inicio: number; fim: number; digitos: string };

function pareceTelefone(tamanhos: number[]): boolean {
  return FORMA_DE_TELEFONE.some(
    (forma) =>
      forma.length === tamanhos.length &&
      forma.every((n, i) => n === tamanhos[i]),
  );
}

/** Corrente de grupos de dígitos ligados só por separadores aceitos. */
function correntes(texto: string): Grupo[][] {
  const resultado: Grupo[][] = [];
  let atual: Grupo[] = [];
  for (const m of texto.matchAll(GRUPO_DE_DIGITOS)) {
    const grupo = {
      inicio: m.index,
      fim: m.index + m[0].length,
      digitos: m[0],
    };
    const anterior = atual[atual.length - 1];
    if (anterior && !SEPARADOR.test(texto.slice(anterior.fim, grupo.inicio))) {
      resultado.push(atual);
      atual = [];
    }
    atual.push(grupo);
  }
  if (atual.length) resultado.push(atual);
  return resultado;
}

/**
 * Troca CPF por `[CPF]` em qualquer texto. O CPF é um conjunto de grupos de dígitos vizinhos,
 * ligados por qualquer separador razoável (ver `SEPARADOR`), que somam 11 dígitos e passam nos
 * dígitos verificadores. O resto (protocolo, telefone, data) fica para as outras regras.
 * Use antes de enviar à OpenAI, gravar, registrar em log, trilha ou histórico.
 * O mesmo algoritmo está em chat-streamlit/logica.py e no WF-06 (tabela: titular/cpf-casos.json).
 */
export function mascararCpf(texto: string): string {
  const trocas: { inicio: number; fim: number }[] = [];
  const ascii = paraAscii(texto);
  for (const corrente of correntes(ascii)) {
    if (DENTRO_DE_PROTOCOLO.test(ascii.slice(0, corrente[0].inicio))) continue;
    for (let i = 0; i < corrente.length; i++) {
      let soma = 0;
      for (let j = i; j < corrente.length && soma < 11; j++) {
        soma += corrente[j].digitos.length;
        if (soma !== 11) continue;
        const grupos = corrente.slice(i, j + 1);
        if (
          cpfValido(grupos.map((g) => g.digitos).join('')) &&
          !pareceTelefone(grupos.map((g) => g.digitos.length))
        ) {
          trocas.push({
            inicio: grupos[0].inicio,
            fim: grupos[grupos.length - 1].fim,
          });
          i = j;
        }
      }
    }
  }
  return trocas.reduceRight(
    (t, { inicio, fim }) => t.slice(0, inicio) + '[CPF]' + t.slice(fim),
    texto,
  );
}

/** Mesmas regras do WF-01: CPF, e-mails e números de 7 dígitos ou mais saem antes de qualquer envio à IA. */
export function mascarar(texto: string): string {
  return mascararCpf(
    paraAscii(texto)
      .replace(/\bMT-[A-Z0-9]+(?:-[A-Z0-9]+)*/gi, ' ')
      .replace(/[\w.%+-]+@[\w.-]+\.[A-Za-z]{2,}/g, ' '),
  )
    .replace(/(?:\+?\d[\d ().-]{6,}\d)/g, ' ')
    .trim();
}
