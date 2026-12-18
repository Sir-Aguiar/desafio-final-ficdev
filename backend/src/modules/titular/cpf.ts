/** Validação, normalização e máscara de CPF. Sem dependências: a mesma regra é espelhada no n8n e no Streamlit. */

const FORMATO = /^\d{3}[.\s-]?\d{3}[.\s-]?\d{3}[.\s-]?\d{2}$/;

function digitoVerificador(base: string): number {
  let soma = 0;
  for (let i = 0; i < base.length; i++)
    soma += Number(base[i]) * (base.length + 1 - i);
  const resto = (soma * 10) % 11;
  return resto === 10 ? 0 : resto;
}

/** Só confere os 11 dígitos: tamanho, sequência repetida e verificadores. */
export function cpfValido(digitos: string): boolean {
  if (!/^\d{11}$/.test(digitos) || /^(\d)\1{10}$/.test(digitos)) return false;
  const nono = digitoVerificador(digitos.slice(0, 9));
  const decimo = digitoVerificador(digitos.slice(0, 10));
  return nono === Number(digitos[9]) && decimo === Number(digitos[10]);
}

/**
 * CPF com ou sem pontos, traços e espaços vira só dígitos. Devolve `null` se o
 * formato ou os dígitos verificadores não conferem.
 */
export function normalizarCpf(texto: string): string | null {
  // Pontuação final da frase ("529.982.247-25.") não faz parte do CPF.
  const limpo = texto.trim().replace(/[.,;:!?]+$/, '');
  if (!FORMATO.test(limpo)) return null;
  const digitos = limpo.replace(/\D/g, '');
  return cpfValido(digitos) ? digitos : null;
}

/** `***.***.***-NN`: só os dois últimos dígitos aparecem. */
export function mascaraDoCpf(digitos: string): string {
  return `***.***.***-${digitos.slice(-2)}`;
}
