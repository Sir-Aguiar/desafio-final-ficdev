import type { LoginForm } from "./schemas/login";

export async function solicitarEntrada(dados: LoginForm) {
  const resposta = await fetch("/api/node/painel/sessao", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dados),
  });
  if (resposta.status === 401) throw new Error("E-mail ou senha incorretos.");
  if (resposta.status === 429) {
    throw new Error("Muitas tentativas. Aguarde 15 minutos e tente de novo.");
  }
  if (!resposta.ok) {
    throw new Error("Não foi possível concluir. Tente de novo.");
  }
}
