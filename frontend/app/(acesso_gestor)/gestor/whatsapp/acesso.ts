import { headers } from "next/headers";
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
  operacao?: "conectar" | "cadastro-meta",
  dados?: unknown,
) {
  const recebidos = await headers();
  const origem = process.env.WHATSAPP_GESTOR_API_URL;
  if (!origem) return;
  const encaminhar = new Headers();
  for (const nome of ["cookie", "authorization"]) {
    const valor = recebidos.get(nome);
    if (valor) encaminhar.set(nome, valor);
  }
  if (dados !== undefined) encaminhar.set("content-type", "application/json");
  try {
    return await fetch(
      new URL(operacao ? `${caminho}/${operacao}` : caminho, origem),
      {
        method: operacao ? "POST" : "GET",
        body: dados === undefined ? undefined : JSON.stringify(dados),
        headers: encaminhar,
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
  const status = resposta?.status;
  const dados = resposta?.ok
    ? esquemaStatus.safeParse(await resposta.json().catch(() => null)).data
    : undefined;
  return { status, dados };
}
