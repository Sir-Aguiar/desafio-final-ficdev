/** Mesmas regras do WF-01: e-mails e números de 7 dígitos ou mais saem antes de qualquer envio à IA. */
export function mascarar(texto: string): string {
  return texto
    .replace(/[\w.%+-]+@[\w.-]+\.[A-Za-z]{2,}/g, ' ')
    .replace(/(?:\+?\d[\d ().-]{6,}\d)/g, ' ')
    .trim();
}
