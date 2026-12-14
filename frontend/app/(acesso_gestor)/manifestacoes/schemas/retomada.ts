import { z } from "zod";

// Uma entrada por pendência aberta: id da pendência → atendida ou não.
export const retomadaSchema = z.object({
  resolvidas: z.record(z.string(), z.boolean()),
});

export type RetomadaForm = z.infer<typeof retomadaSchema>;
