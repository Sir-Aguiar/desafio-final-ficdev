"use server";

import { revalidatePath } from "next/cache";
import { chamarGestor } from "./acesso";

export type Resultado = { erro?: string; sucesso?: string };

async function resultado(resposta: Response | undefined): Promise<Resultado> {
  if (!resposta) return { erro: "A API do WhatsApp está indisponível." };
  revalidatePath("/gestor/whatsapp");
  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => null);
    return {
      erro:
        typeof corpo?.message === "string"
          ? corpo.message
          : "Não foi possível sincronizar a rota.",
    };
  }
  return { sucesso: "Rota confirmada pelo Biano." };
}

export async function sincronizar(): Promise<Resultado> {
  return resultado(await chamarGestor("conectar"));
}

export async function finalizarCadastroMeta(dados: {
  code: string;
  phoneNumberId: string;
  wabaId: string;
  coexistente: boolean;
}): Promise<Resultado> {
  return resultado(await chamarGestor("cadastro-meta", dados));
}

export async function apagarConexao(): Promise<Resultado> {
  const retorno = await resultado(await chamarGestor("apagar"));
  return retorno.erro ? retorno : { sucesso: "Conexão apagada." };
}
