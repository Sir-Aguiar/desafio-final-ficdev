import { z } from "zod";
import {
  chamarBackend,
  indisponivel,
  lerCorpo,
  negado,
  origemInvalida,
  sessao,
} from "./backend";

const turno = z.strictObject({
  sessao,
  mensagem: z.uuidv4(),
  texto: z.string().trim().min(1).max(4000),
});

const retorno = z.object({ resposta: z.string(), minuta: z.boolean() });

// Mensagem de texto livre: a mesma conversa do WhatsApp, sem telefone.
export async function POST(request: Request) {
  if (origemInvalida(request)) return negado();
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return Response.json(
      { mensagem: "Envie a mensagem em JSON." },
      { status: 415 },
    );

  const entrada = turno.safeParse(
    await lerCorpo(request, 16_384).catch(() => undefined),
  );
  if (!entrada.success)
    return Response.json(
      { mensagem: "Revise a mensagem e tente de novo." },
      { status: 400 },
    );

  try {
    const resposta = await chamarBackend("mensagem", {
      method: "POST",
      body: JSON.stringify(entrada.data),
    });
    if (resposta.ok) return Response.json(retorno.parse(await resposta.json()));
  } catch {
    // O navegador reenvia a mesma mensagem (mesmo id): o servidor não duplica.
  }
  return indisponivel();
}
