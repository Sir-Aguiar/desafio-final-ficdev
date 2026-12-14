import { z } from "zod";

export const servicoSchema = z.object({
  codigo: z.string().trim().min(1, "Informe o código do serviço."),
  nome: z
    .string()
    .trim()
    .min(3, "O nome deve ter ao menos 3 caracteres."),
  descricao: z.string().trim().min(1, "Informe a descrição do serviço."),
});

export type ServicoForm = z.infer<typeof servicoSchema>;

export const valoresIniciais: ServicoForm = {
  codigo: "",
  nome: "",
  descricao: "",
};
