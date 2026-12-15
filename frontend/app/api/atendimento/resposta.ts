import { z } from "zod";

export const resposta = z.object({
  desfecho: z.string(),
  mensagem: z.string().min(1),
  fontes: z
    .array(
      z.object({
        titulo: z.string(),
        url: z.url({ protocol: /^https$/ }),
      }),
    )
    .default([]),
  resumo: z
    .union([
      z.object({
        tipo_solicitacao: z.string(),
        quantidade_referencias: z.int().nonnegative(),
        alertas: z.array(z.string()),
      }),
      z.object({
        tipologia: z.string(),
        modalidade: z.string(),
        quantidade_evidencias: z.int().nonnegative(),
      }),
    ])
    .optional(),
  minuta_id: z.uuid().optional(),
  registro_interno_id: z.uuid().optional(),
});

export type Resposta = z.infer<typeof resposta>;
