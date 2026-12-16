import { z } from "zod";
import API from "@/services/API";

const caminho = "/gestor/whatsapp";

const esquemaStatus = z.object({
  phoneNumberId: z.string().nullable(),
  webhook: z.url({ protocol: /^https$/ }).nullable(),
  pendencias: z.array(z.string()),
  sincronizadoEm: z.iso.datetime().nullable(),
  cadastroPendente: z.string().nullable().default(null),
  cadastroMeta: z
    .object({ appId: z.string(), configId: z.string(), versao: z.string() })
    .nullable()
    .default(null),
  configuracaoManualPronta: z.boolean().optional(),
});

export type StatusWhatsApp = z.infer<typeof esquemaStatus>;

export async function chamarGestor(
  operacao: "conectar" | "cadastro-meta" | "apagar",
  dados?: unknown,
) {
  return API.post<unknown>(`${caminho}/${operacao}`, dados, {
    timeout: 65_000,
  });
}

export async function consultarWhatsApp(signal: AbortSignal) {
  const resposta = await API.get<unknown>(caminho, {
    signal,
    timeout: 12_000,
    headers: { "Cache-Control": "no-store" },
  });
  return esquemaStatus.parse(resposta.data);
}
