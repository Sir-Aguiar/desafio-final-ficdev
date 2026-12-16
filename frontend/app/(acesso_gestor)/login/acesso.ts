import { z } from "zod";
import type { LoginForm } from "./schemas/login";

const chaveToken = "saudeIntegrada.accessToken";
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

export function lerToken() {
  return sessionStorage.getItem(chaveToken) ?? localStorage.getItem(chaveToken);
}

export function removerToken() {
  sessionStorage.removeItem(chaveToken);
  localStorage.removeItem(chaveToken);
}

export function expiraEm(token: string): number {
  const payload = token.split(".")[1].replaceAll("-", "+").replaceAll("_", "/");
  const { exp } = z
    .object({ exp: z.number().int().positive() })
    .parse(JSON.parse(atob(payload)));
  return exp * 1000;
}

export async function solicitarEntrada({ email, senha, lembrar }: LoginForm) {
  const resposta = await fetch("/api/node/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, senha }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const corpo: unknown = await resposta.json();
  if (!resposta.ok) {
    const falha = respostaErro.safeParse(corpo);
    if (falha.success) throw new FalhaAcesso(falha.data.error.message);
    throw new FalhaAcesso("Não foi possível entrar. Tente de novo.");
  }

  const { accessToken } = respostaLogin.parse(corpo);
  removerToken();
  (lembrar ? localStorage : sessionStorage).setItem(chaveToken, accessToken);
}

export async function confirmarSessao(token: string, signal: AbortSignal) {
  const resposta = await fetch("/api/node/auth/me", {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
  });
  if (resposta.status === 401) return false;
  if (!resposta.ok)
    throw new FalhaAcesso("Não foi possível verificar a sessão.");
  respostaSessao.parse(await resposta.json());
  return true;
}

export async function solicitarRecuperacao({ email }: { email: string }) {
  const resposta = await fetch("/api/node/auth/recuperar-senha", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!resposta.ok) {
    const falha = respostaErro.safeParse(await resposta.json());
    throw new FalhaAcesso(
      falha.success
        ? falha.data.error.message
        : "Não foi possível solicitar a recuperação. Tente de novo.",
    );
  }
}

export async function solicitarMtLogin() {
  await esperar();
}
