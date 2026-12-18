import { cpfValido } from '../titular/cpf.js';

/** CPF com ou sem pontos, traços e espaços, fora de uma sequência maior de dígitos. */
const CPF_NO_TEXTO = /(?<!\d)\d{3}[.\s-]?\d{3}[.\s-]?\d{3}[.\s-]?\d{2}(?!\d)/g;

/**
 * Troca CPF por `[CPF]` em qualquer texto. Só vale o que passa nos dígitos
 * verificadores: o resto (protocolo, telefone) fica para as outras regras.
 * Use antes de enviar à OpenAI, gravar, registrar em log, trilha ou histórico.
 */
export function mascararCpf(texto: string): string {
  return texto.replace(CPF_NO_TEXTO, (trecho) =>
    cpfValido(trecho.replace(/\D/g, '')) ? '[CPF]' : trecho,
  );
}

/** Mesmas regras do WF-01: CPF, e-mails e números de 7 dígitos ou mais saem antes de qualquer envio à IA. */
export function mascarar(texto: string): string {
  return mascararCpf(
    texto
      .replace(/\bMT-[A-Z0-9]+(?:-[A-Z0-9]+)*/gi, ' ')
      .replace(/[\w.%+-]+@[\w.-]+\.[A-Za-z]{2,}/g, ' '),
  )
    .replace(/(?:\+?\d[\d ().-]{6,}\d)/g, ' ')
    .trim();
}
