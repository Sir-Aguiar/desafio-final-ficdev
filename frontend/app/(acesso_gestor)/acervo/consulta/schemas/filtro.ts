import { z } from "zod";

export const filtroSchema = z.object({
  servicoId: z.string(),
  ativo: z.enum(["", "true", "false"], "Escolha todos, ativos ou inativos."),
});

export type FiltroForm = z.infer<typeof filtroSchema>;

export const filtroInicial: FiltroForm = {
  servicoId: "",
  ativo: "",
};
