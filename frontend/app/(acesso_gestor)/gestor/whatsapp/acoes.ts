"use server";

import { revalidatePath } from "next/cache";
import { chamarGestor } from "./acesso";

export type Resultado = { erro?: string; sucesso?: string };

export async function sincronizar(): Promise<Resultado> {
  const resposta = await chamarGestor(true);
  if (!resposta) return { erro: "A API do WhatsApp está indisponível." };
  if (resposta.status === 401)
    return { erro: "Entre novamente na área do gestor." };
  if (resposta.status === 403)
    return { erro: "Somente gestores podem administrar o WhatsApp." };
  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => null);
    return {
      erro:
        typeof corpo?.message === "string"
          ? corpo.message
          : "Não foi possível sincronizar a rota.",
    };
  }
  revalidatePath("/gestor/whatsapp");
  return { sucesso: "Rota confirmada pelo Biano." };
}
