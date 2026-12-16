import { z } from 'zod';
import { createZodDto } from '../../../common/http/zod-validation.pipe.js';

export const linkInvalido =
  'Link inválido ou expirado. Solicite uma nova recuperação.';
const senhaSchema = z
  .string('Informe a senha.')
  .trim()
  .min(8, 'Use pelo menos 8 caracteres na senha.')
  .refine(
    (senha) => Buffer.byteLength(senha, 'utf8') <= 72,
    'Use uma senha com até 72 bytes UTF-8.',
  );

export const redefinirSenhaSchema = z
  .object({
    token: z.string(linkInvalido).regex(/^[a-f0-9]{64}$/, linkInvalido),
    senha: senhaSchema,
    confirmacaoSenha: z.string('Confirme a senha.').trim(),
  })
  .refine((dados) => dados.senha === dados.confirmacaoSenha, {
    message: 'As senhas devem ser iguais.',
    path: ['confirmacaoSenha'],
  });
export class RedefinirSenhaDto extends createZodDto(redefinirSenhaSchema) {}
