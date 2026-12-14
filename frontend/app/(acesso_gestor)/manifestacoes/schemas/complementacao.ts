import { z } from "zod";

export const complementacaoSchema = z.object({
  item: z.enum(
    ["local_fato", "data_fato", "nome_medicamento", "descricao_fato", "comprovante"],
    "Escolha o que precisa ser complementado.",
  ),
  orientacao: z
    .string()
    .trim()
    .max(500, "Resuma a orientação em até 500 caracteres."),
});

export type ComplementacaoForm = z.infer<typeof complementacaoSchema>;
