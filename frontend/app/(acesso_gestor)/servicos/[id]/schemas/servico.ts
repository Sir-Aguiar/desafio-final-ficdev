import { z } from "zod";

export const servicoSchema = z.object({
  nome: z.string().trim().min(3, "O nome deve ter ao menos 3 caracteres."),
  descricao: z.string().trim().min(1, "Informe a descrição do serviço."),
  ativo: z.boolean(),
});

export type ServicoEdicao = z.infer<typeof servicoSchema>;
