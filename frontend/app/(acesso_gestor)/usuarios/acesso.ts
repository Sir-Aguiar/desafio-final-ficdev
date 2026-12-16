import { z } from "zod";
import API from "@/services/API";

const paginaUsuarios = z.object({
  data: z.array(
    z.object({
      id: z.uuid(),
      nome: z.string(),
      email: z.string(),
      ativo: z.boolean(),
      criadoEm: z.iso.datetime(),
    }),
  ),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  totalPages: z.number().int().positive(),
});

export type PaginaUsuarios = z.infer<typeof paginaUsuarios>;

export async function listarUsuarios(page: number, signal: AbortSignal) {
  const resposta = await API.get<unknown>("/user", {
    params: { page, limit: 10 },
    signal,
    timeout: 10_000,
    headers: { "Cache-Control": "no-store" },
  });
  return paginaUsuarios.parse(resposta.data);
}
