import { isAxiosError } from "axios";
import { z } from "zod";
import API from "@/services/API";
import type { LoginForm } from "./schemas/login";
import { gravarToken } from "./token";

export { expiraEm, lerToken, removerToken } from "./token";

const timeout = 10_000;
const respostaLogin = z.object({ accessToken: z.string().min(1) });
const respostaSessao = z.object({
  id: z.uuid(),
  email: z.string(),
  nome: z.string(),
});
const respostaErro = z.object({
  error: z.object({ message: z.string().min(1) }),
});
export const mensagemSessaoInvalida = "Sessão inválida. Entre de novo.";

export class FalhaAcesso extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FalhaAcesso";
  }
}

function esperar() {
  return new Promise((resolve) => setTimeout(resolve, 700));
}

export function mensagemDaFalha(error: unknown) {
  if (error instanceof FalhaAcesso) return error;
  return new FalhaAcesso("Não foi possível concluir. Tente de novo.");
}

function falhaDaResposta(error: unknown, fallback: string) {
  if (error instanceof FalhaAcesso) return error;
  if (isAxiosError(error) && error.response) {
    const falha = respostaErro.safeParse(error.response.data);
    if (falha.success) return new FalhaAcesso(falha.data.error.message);
  }
  return new FalhaAcesso(fallback);
}

export async function solicitarEntrada({ email, senha, lembrar }: LoginForm) {
  try {
    const resposta = await API.post(
      "/auth/login",
      { email, senha },
      { timeout },
    );
    const { accessToken } = respostaLogin.parse(resposta.data);
    gravarToken(accessToken, lembrar);
  } catch (error) {
    throw falhaDaResposta(error, "Não foi possível entrar. Tente de novo.");
  }
}

export async function confirmarSessao(token: string, signal: AbortSignal) {
  try {
    const resposta = await API.get("/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
      signal,
      timeout,
    });
    respostaSessao.parse(resposta.data);
    return true;
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 401) return false;
    throw falhaDaResposta(
      error,
      "Não foi possível verificar a sessão.",
    );
  }
}

export async function solicitarRecuperacao({ email }: { email: string }) {
  try {
    await API.post("/auth/recuperar-senha", { email }, { timeout });
  } catch (error) {
    throw falhaDaResposta(
      error,
      "Não foi possível solicitar a recuperação. Tente de novo.",
    );
  }
}

export async function solicitarMtLogin() {
  await esperar();
}
