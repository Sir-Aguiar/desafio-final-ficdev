import { z } from "zod";
import { resposta } from "./resposta";

const evento = z
  .object({
    tipo: z.enum([
      "ORIENTAR",
      "INICIAR_SOLICITACAO",
      "DADOS_CEAF",
      "INICIAR_MANIFESTACAO",
      "MODALIDADE",
      "DADOS_MANIFESTACAO",
      "CONFIRMAR",
      "CONSULTAR_STATUS",
      "CANCELAR",
      "HUMANO",
    ]),
  })
  .catchall(
    z.union([z.string().max(100), z.int().min(0).max(100), z.boolean()]),
  );

const turno = z
  .strictObject({
    session_id: z.uuidv4(),
    message_id: z.uuidv4(),
    anonymous: z.boolean().optional(),
    texto: z.string().trim().min(1).max(500).optional(),
    servico_codigo: z
      .string()
      .regex(/^SES(?:0[1-9]|10)$/)
      .optional(),
    evento,
  })
  .refine(
    ({ anonymous, texto, session_id, message_id }) =>
      (!anonymous || texto === undefined) && session_id !== message_id,
  );

async function lerCorpo(request: Request) {
  if (!request.body) return;
  const leitor = request.body.getReader();
  const decoder = new TextDecoder();
  let tamanho = 0;
  let texto = "";
  while (true) {
    const { value, done } = await leitor.read();
    if (done) return JSON.parse(texto + decoder.decode()) as unknown;
    tamanho += value.byteLength;
    if (tamanho > 8192) {
      await leitor.cancel();
      return;
    }
    texto += decoder.decode(value, { stream: true });
  }
}

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return Response.json(
      { mensagem: "Abra o atendimento pelo portal." },
      { status: 403 },
    );
  }
  if (
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  ) {
    return Response.json(
      { mensagem: "Envie o turno em JSON." },
      { status: 415 },
    );
  }

  const entrada = turno.safeParse(
    await lerCorpo(request).catch(() => undefined),
  );
  if (!entrada.success) {
    return Response.json(
      { mensagem: "Revise os dados do atendimento." },
      { status: 400 },
    );
  }

  const origem = process.env.WEB_ATENDIMENTO_N8N_URL;
  const chave = process.env.WEB_ATENDIMENTO_N8N_KEY;
  if (!origem || !chave) {
    return Response.json(
      { mensagem: "O atendimento web está indisponível." },
      { status: 503 },
    );
  }

  try {
    const retorno = await fetch(origem, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Saude-Hml-Key": chave },
      body: JSON.stringify({ ...entrada.data, canal: "WEB" }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (retorno.ok || retorno.status === 400 || retorno.status === 409) {
      const dados = resposta.parse(await retorno.json());
      return Response.json(dados, { status: retorno.status });
    }
  } catch {
    // O navegador pode reenviar o mesmo turno se a resposta se perder.
  }

  return Response.json(
    {
      mensagem: "Sua mensagem continua aqui. Tente enviar de novo.",
    },
    { status: 502 },
  );
}
