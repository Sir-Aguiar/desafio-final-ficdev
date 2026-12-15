import { z } from "zod";

export const decisaoSchema = z
  .object({
    decisao: z.enum(["APROVADO", "CORRECAO", "REPROVADO"]),
    justificativa: z
      .string()
      .trim()
      .max(1000, "Resuma a justificativa em até 1.000 caracteres."),
  })
  .superRefine((dados, ctx) => {
    if (dados.decisao !== "APROVADO" && !dados.justificativa) {
      ctx.addIssue({
        code: "custom",
        path: ["justificativa"],
        message:
          dados.decisao === "CORRECAO"
            ? "Diga o que precisa ser corrigido."
            : "Explique por que o relatório foi reprovado.",
      });
    }
  });

export type DecisaoForm = z.infer<typeof decisaoSchema>;
