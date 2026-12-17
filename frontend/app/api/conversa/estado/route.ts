import {
  chamarBackend,
  indisponivel,
  negado,
  origemInvalida,
  sessao,
} from "../backend";

// A coleta ainda vale? Usado ao recarregar a página.
export async function GET(request: Request) {
  if (origemInvalida(request)) return negado();
  const id = sessao.safeParse(new URL(request.url).searchParams.get("sessao"));
  if (!id.success)
    return Response.json({ mensagem: "Sessão inválida." }, { status: 400 });
  try {
    const resposta = await chamarBackend(`estado?sessao=${id.data}`);
    if (resposta.ok) return Response.json(await resposta.json());
  } catch {
    // Cai na resposta padrão.
  }
  return indisponivel();
}
