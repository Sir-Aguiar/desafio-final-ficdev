import { z } from "zod";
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
  const resposta = await fetch("/api/node/auth/redefinir-senha", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...dados }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!resposta.ok) {
    const falha = respostaErro.safeParse(await resposta.json());
    const mensagem = falha.success
      ? falha.data.error.message
      : "Não foi possível redefinir a senha. Tente de novo.";
    throw new FalhaRedefinicao(
      mensagem,
      resposta.status === 400 && mensagem.startsWith("Link inválido"),
    );
  }
}
