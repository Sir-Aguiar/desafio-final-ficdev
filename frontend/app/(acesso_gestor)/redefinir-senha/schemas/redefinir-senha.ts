import { z } from "zod";

export const redefinirSenhaSchema = z
  .object({
    senha: z
      .string()
      .trim()
      .min(8, "Use pelo menos 8 caracteres na senha.")
      .refine(
        (senha) => new TextEncoder().encode(senha).length <= 72,
        "Use uma senha com até 72 bytes UTF-8.",
      ),
    confirmacaoSenha: z.string().trim().min(1, "Confirme a senha."),
  })
  .refine((dados) => dados.senha === dados.confirmacaoSenha, {
    message: "As senhas devem ser iguais.",
    path: ["confirmacaoSenha"],
  });
export type RedefinirSenhaForm = z.infer<typeof redefinirSenhaSchema>;
