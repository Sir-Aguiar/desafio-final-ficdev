import { z } from "zod";

export const filtroSchema = z.object({
  ativo: z.enum(
    ["", "true", "false"],
    "Escolha todos, ativos ou inativos.",
  ),
  sort: z.enum(
    ["codigo", "nome", "criadoEm"],
    "Escolha o campo de ordenação.",
  ),
  order: z.enum(["asc", "desc"], "Escolha crescente ou decrescente."),
});

export type FiltroForm = z.infer<typeof filtroSchema>;

export const filtroInicial: FiltroForm = {
  ativo: "",
  sort: "criadoEm",
  order: "desc",
};
