import { z } from "zod";

const chaveToken = "saudeIntegrada.accessToken";

export function lerToken() {
  return sessionStorage.getItem(chaveToken) ?? localStorage.getItem(chaveToken);
}

export function gravarToken(token: string, lembrar: boolean) {
  removerToken();
  (lembrar ? localStorage : sessionStorage).setItem(chaveToken, token);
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
