import { isAxiosError } from "axios";
import { z } from "zod";
import API from "@/services/API";
import { FalhaAcesso } from "../login/acesso";
import type { RedefinirSenhaForm } from "./schemas/redefinir-senha";

const respostaErro = z.object({ error: z.object({ message: z.string() }) });
export class FalhaRedefinicao extends FalhaAcesso {
  constructor(
    message: string,
    public readonly linkInvalido: boolean,
  ) {
    super(message);
  }
}

export async function redefinirSenha(token: string, dados: RedefinirSenhaForm) {
  try {
    await API.post(
      "/auth/redefinir-senha",
      { token, ...dados },
      { timeout: 10_000 },
    );
  } catch (error) {
    if (isAxiosError(error) && error.response) {
      const falha = respostaErro.safeParse(error.response.data);
      const mensagem = falha.success
        ? falha.data.error.message
        : "Não foi possível redefinir a senha. Tente de novo.";
      throw new FalhaRedefinicao(
        mensagem,
        error.response.status === 400 && mensagem.startsWith("Link inválido"),
      );
    }
    throw new FalhaRedefinicao(
      "Não foi possível redefinir a senha. Tente de novo.",
      false,
    );
  }
}
