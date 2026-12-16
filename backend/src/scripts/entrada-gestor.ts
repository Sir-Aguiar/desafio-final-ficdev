import { z } from 'zod';

const entrada = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email('Informe um e-mail válido.')),
  nome: z.string().trim().min(1, 'Informe o nome.'),
  senha: z
    .string()
    .min(12, 'A senha precisa de pelo menos 12 caracteres.')
    // O bcrypt ignora o que passa de 72 bytes.
    .refine((s) => Buffer.byteLength(s) <= 72, 'A senha passa de 72 bytes.')
    // O login remove espaços das pontas antes de comparar.
    .refine(
      (s) => s === s.trim(),
      'A senha não pode começar nem terminar com espaço.',
    ),
});

/** Três linhas: e-mail, nome e senha. Os erros nunca repetem o valor. */
export function lerEntrada(texto: string) {
  const linhas = texto.replace(/\r?\n$/, '').split(/\r?\n/);
  if (linhas.length !== 3)
    throw new Error('Informe e-mail, nome e senha, sem quebras de linha.');
  const [email, nome, senha] = linhas;
  const lido = entrada.safeParse({ email, nome, senha });
  if (!lido.success) throw new Error(lido.error.issues[0]!.message);
  return lido.data;
}
