import { z } from "zod";
import type { Classificacao } from "../acesso";

export const tiposDeManifestacao = [
  "RECLAMACAO",
  "DENUNCIA",
  "SUGESTAO",
  "ELOGIO",
  "SOLICITACAO",
] as const;

// A justificativa é obrigatória quando o servidor corrige a classificação sugerida.
export function triagemSchema(sugerida: Classificacao) {
  return z
    .object({
      tipo: z.enum(tiposDeManifestacao, "Escolha o tipo da manifestação."),
      assunto: z.string().min(1, "Escolha o assunto."),
      setor: z.string().min(1, "Escolha o setor de destino."),
      justificativa: z
        .string()
        .trim()
        .max(1000, "Resuma a justificativa em até 1.000 caracteres."),
    })
    .superRefine((dados, ctx) => {
      const corrigida =
        dados.tipo !== sugerida.tipo ||
        dados.assunto !== sugerida.assunto ||
        dados.setor !== sugerida.setor;
      if (corrigida && !dados.justificativa) {
        ctx.addIssue({
          code: "custom",
          path: ["justificativa"],
          message: "Explique por que a classificação foi corrigida.",
        });
      }
    });
}

export type TriagemForm = z.infer<ReturnType<typeof triagemSchema>>;
