import type { LoginForm } from "./schemas/login";
import type { RecuperarSenhaForm } from "./schemas/recuperar-senha";

export class FalhaAcesso extends Error {
  readonly campo?: "email" | "senha";

  constructor(message: string, campo?: "email" | "senha") {
    super(message);
    this.name = "FalhaAcesso";
    this.campo = campo;
  }
}

function esperar() {
  return new Promise((resolve) => setTimeout(resolve, 700));
}

export function mensagemDaFalha(error: unknown) {
  if (error instanceof FalhaAcesso) return error;
  return new FalhaAcesso("Não foi possível concluir. Tente de novo.");
}

export async function solicitarEntrada(_dados: LoginForm) {
  await esperar();
}

export async function solicitarRecuperacao(_dados: RecuperarSenhaForm) {
  await esperar();
}

export async function solicitarMtLogin() {
  await esperar();
}
