import { z } from "zod";
export const tipos = [
  "Reclamação",
  "Sugestão",
  "Elogio",
  "Solicitação de providências",
  "Denúncia",
] as const;
export const triagemSchema = z.object({
  classificacao: z.enum(tipos),
  destino: z.string().trim().max(100),
  justificativa: z.string().trim().min(1, "Informe a justificativa.").max(500),
});
export type TriagemForm = z.infer<typeof triagemSchema>;
