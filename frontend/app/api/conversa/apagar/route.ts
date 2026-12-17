import { z } from "zod";
import {
  chamarBackend,
  indisponivel,
  lerCorpo,
  negado,
  origemInvalida,
  sessao,
} from "../backend";

// "Apagar esta conversa": o servidor descarta a coleta não confirmada.
export async function POST(request: Request) {
  if (origemInvalida(request)) return negado();
  const entrada = z
    .strictObject({ sessao })
    .safeParse(await lerCorpo(request, 1024).catch(() => undefined));
  if (!entrada.success)
    return Response.json({ mensagem: "Sessão inválida." }, { status: 400 });
  try {
    const resposta = await chamarBackend("apagar", {
      method: "POST",
      body: JSON.stringify(entrada.data),
    });
    if (resposta.ok) return Response.json({ apagada: true });
  } catch {
    // Cai na resposta padrão.
  }
  return indisponivel();
}
