import { z } from "zod";

// O navegador só fala com estas rotas do servidor do Next. O token do chatbot
// e o endereço do backend ficam aqui e nunca chegam ao cliente.

export const sessao = z.uuidv4();

export function origemInvalida(request: Request) {
  return request.headers.get("sec-fetch-site") === "cross-site";
}

export function negado() {
  return Response.json(
    { mensagem: "Abra o atendimento pelo portal." },
    { status: 403 },
  );
}

export function indisponivel() {
  return Response.json(
    { mensagem: "Sua mensagem continua aqui. Tente enviar de novo." },
    { status: 502 },
  );
}

export async function lerCorpo(request: Request, maximo = 8192) {
  if (!request.body) return;
  const leitor = request.body.getReader();
  const decoder = new TextDecoder();
  let tamanho = 0;
  let texto = "";
  while (true) {
    const { value, done } = await leitor.read();
    if (done) return JSON.parse(texto + decoder.decode()) as unknown;
    tamanho += value.byteLength;
    if (tamanho > maximo) {
      await leitor.cancel();
      return;
    }
    texto += decoder.decode(value, { stream: true });
  }
}

export function chamarBackend(caminho: string, init: RequestInit = {}) {
  const base = process.env.NODE_API_URL;
  const token = process.env.CHATBOT_API_TOKEN;
  if (!base || !token) return Promise.reject(new Error("sem configuração"));
  return fetch(`${base}/chatbot/web/${caminho}`, {
    ...init,
    headers: {
      ...init.headers,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
}
