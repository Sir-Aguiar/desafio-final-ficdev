import axios from "axios";
import { z } from "zod";
import { chamarGestor } from "./acesso";

export type Resultado = { erro?: string; sucesso?: string };

const erroApi = z.object({
  message: z.string().optional(),
  error: z.object({ message: z.string() }).optional(),
});

async function resultado(
  operacao: () => Promise<unknown>,
  sucesso: string,
): Promise<Resultado> {
  try {
    await operacao();
    return { sucesso };
  } catch (falha) {
    const corpo = erroApi.safeParse(
      axios.isAxiosError(falha) ? falha.response?.data : undefined,
    );
    return {
      erro: corpo.success
        ? (corpo.data.error?.message ??
          corpo.data.message ??
          "Não foi possível concluir. Tente de novo.")
        : "A API do WhatsApp está indisponível. Tente de novo.",
    };
  }
}

export async function sincronizar(): Promise<Resultado> {
  return resultado(
    () => chamarGestor("conectar"),
    "Rota confirmada pelo Biano.",
  );
}

export async function finalizarCadastroMeta(dados: {
  code: string;
  phoneNumberId: string;
  wabaId: string;
  coexistente: boolean;
}): Promise<Resultado> {
  return resultado(
    () => chamarGestor("cadastro-meta", dados),
    "Cadastro concluído.",
  );
}

export async function apagarConexao(): Promise<Resultado> {
  return resultado(() => chamarGestor("apagar"), "Conexão apagada.");
}
