import { z } from "zod";

export const requisitoSchema = z.object({
  codigo: z.string().trim().min(1, "Informe o código do requisito."),
  nome: z.string().trim().min(1, "Informe o nome do requisito."),
  obrigatorio: z.boolean(),
  ativo: z.boolean(),
});

export type RequisitoForm = z.infer<typeof requisitoSchema>;

export const requisitoNovo: RequisitoForm = {
  codigo: "",
  nome: "",
  obrigatorio: true,
  ativo: true,
};
