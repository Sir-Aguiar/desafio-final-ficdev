import { headers } from "next/headers";
import { z } from "zod";

const caminho = "/gestor/whatsapp";

const esquemaStatus = z.object({
  phoneNumberId: z.string().nullable(),
  webhook: z.url({ protocol: /^https$/ }).nullable(),
  pendencias: z.array(z.string()),
  sincronizadoEm: z.iso.datetime().nullable(),
});

export async function chamarGestor(conectar = false) {
  const recebidos = await headers();
  const origem = process.env.WHATSAPP_GESTOR_API_URL;
  if (!origem) return;
  const encaminhar = new Headers();
  for (const nome of ["cookie", "authorization"]) {
    const valor = recebidos.get(nome);
    if (valor) encaminhar.set(nome, valor);
  }
  try {
    return await fetch(
      new URL(conectar ? `${caminho}/conectar` : caminho, origem),
      {
        method: conectar ? "POST" : "GET",
        headers: encaminhar,
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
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
