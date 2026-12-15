import { z } from "zod";

export const pesquisaSchema = z.object({
  search: z.string().trim(),
});

export type PesquisaForm = z.infer<typeof pesquisaSchema>;
