import type { ServicoForm } from "./schemas/servico";

const campos = ["codigo", "nome", "descricao"] as const;

type Campo = (typeof campos)[number];

export class FalhaServico extends Error {
  readonly campos: Partial<Record<Campo, string>>;

  constructor(
    message: string,
    camposDoErro: Partial<Record<Campo, string>> = {},
  ) {
    super(message);
    this.name = "FalhaServico";
    this.campos = camposDoErro;
  }
}

export function mensagemDaFalha(error: unknown) {
  if (error instanceof FalhaServico) return error;
  return new FalhaServico("Não foi possível concluir. Tente de novo.");
}

function enderecoDaApi() {
  const base = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  return base || "/api/node";
}

function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function ehCampo(valor: unknown): valor is Campo {
  return typeof valor === "string" && campos.some((campo) => campo === valor);
}

function mensagemDoEnvelope(corpo: unknown) {
  if (!registro(corpo)) return null;
  const erro = corpo.error;
  if (registro(erro) && typeof erro.message === "string" && erro.message) {
    return erro.message;
  }
  if (typeof corpo.message === "string" && corpo.message) {
    return corpo.message;
  }
  return null;
}

function falhaDaResposta(status: number, corpo: unknown) {
  if (status === 400 && registro(corpo) && Array.isArray(corpo.errors)) {
    const camposDoErro: Partial<Record<Campo, string>> = {};
    const mensagens: string[] = [];
    for (const issue of corpo.errors) {
      if (!registro(issue) || typeof issue.message !== "string" || !issue.message) {
        continue;
      }
      mensagens.push(issue.message);
      const caminho = Array.isArray(issue.path) ? issue.path[0] : undefined;
      if (ehCampo(caminho) && !camposDoErro[caminho]) {
        camposDoErro[caminho] = issue.message;
      }
    }
    return new FalhaServico(
      mensagens[0] ?? "Não foi possível concluir. Tente de novo.",
      camposDoErro,
    );
  }

  const message =
    mensagemDoEnvelope(corpo) ?? "Não foi possível concluir. Tente de novo.";
  if (status === 409) return new FalhaServico(message, { codigo: message });
  return new FalhaServico(message);
}

async function lerCorpo(resposta: Response) {
  try {
    return (await resposta.json()) as unknown;
  } catch {
    return null;
  }
}

export async function cadastrarServico(dados: ServicoForm) {
  let resposta: Response;
  try {
    resposta = await fetch(`${enderecoDaApi()}/catalogo/servicos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        codigo: dados.codigo.trim(),
        nome: dados.nome.trim(),
        descricao: dados.descricao.trim(),
      }),
    });
  } catch {
    throw new FalhaServico("Não foi possível concluir. Tente de novo.");
  }

  if (resposta.status === 201) return;

  throw falhaDaResposta(resposta.status, await lerCorpo(resposta));
}
