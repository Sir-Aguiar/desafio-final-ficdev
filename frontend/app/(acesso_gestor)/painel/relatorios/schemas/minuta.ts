import { z } from "zod";

export const minutaSchema = z.object({
  texto: z
    .string()
    .trim()
    .min(1, "Escreva o texto da minuta.")
    .max(20000, "Resuma a minuta em até 20.000 caracteres."),
});

export type MinutaForm = z.infer<typeof minutaSchema>;
