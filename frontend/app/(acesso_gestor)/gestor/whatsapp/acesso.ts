import { z } from "zod";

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

export async function chamarGestor(
  operacao?: "conectar" | "cadastro-meta" | "apagar",
  dados?: unknown,
) {
  const origem = process.env.WHATSAPP_GESTOR_API_URL;
  if (!origem) return;
  try {
    return await fetch(
      new URL(operacao ? `${caminho}/${operacao}` : caminho, origem),
      {
        method: operacao ? "POST" : "GET",
        body: dados === undefined ? undefined : JSON.stringify(dados),
        headers:
          dados === undefined ? undefined : { "content-type": "application/json" },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(operacao ? 65_000 : 12_000),
      },
    );
  } catch {
    return;
  }
}

export async function consultarWhatsApp() {
  const resposta = await chamarGestor();
  if (resposta?.ok) {
    return esquemaStatus.safeParse(await resposta.json().catch(() => null)).data;
  }
}
