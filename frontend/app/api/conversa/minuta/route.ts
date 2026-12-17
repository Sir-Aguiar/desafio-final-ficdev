import { chamarBackend, negado, origemInvalida, sessao } from "../backend";

// Baixa a minuta (PDF) da solicitação registrada nesta sessão. Nada é guardado em disco.
export async function GET(request: Request) {
  if (origemInvalida(request)) return negado();
  const id = sessao.safeParse(new URL(request.url).searchParams.get("sessao"));
  if (!id.success)
    return Response.json({ mensagem: "Sessão inválida." }, { status: 400 });
  try {
    const resposta = await chamarBackend(`minuta?sessao=${id.data}`);
    if (resposta.ok)
      return new Response(await resposta.arrayBuffer(), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="minuta.pdf"',
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
  } catch {
    // Cai na resposta padrão.
  }
  return Response.json(
    { mensagem: "A minuta não está mais disponível." },
    { status: 404 },
  );
}
