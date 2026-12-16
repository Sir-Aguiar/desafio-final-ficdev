import { createHash } from "node:crypto";

// Emite o token de convidado para mostrar um painel do Superset em iframe.
// Roda só no servidor: a senha do usuário de serviço nunca chega ao navegador.
// O token vale para um único painel e expira em poucos minutos.

const PAINEIS = [
  "simt-visao-geral",
  "simt-solicitacoes",
  "simt-manifestacoes",
  "simt-orientacoes",
] as const;

type Painel = (typeof PAINEIS)[number];

// UUID v5 (namespace URL) — o mesmo cálculo de docker/superset/provisionar_painel.py.
function idIncorporado(painel: Painel) {
  const namespace = Buffer.from("6ba7b8119dad11d180b400c04fd430c8", "hex");
  const hash = createHash("sha1")
    .update(Buffer.concat([namespace, Buffer.from(`simt/${painel}`, "utf8")]))
    .digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function falha(status: number, mensagem: string) {
  return Response.json({ mensagem }, { status });
}

function cookiesDe(resposta: Response) {
  return resposta.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization || !/^Bearer \S+$/i.test(authorization)) {
    return falha(401, "Sessão inválida. Entre de novo.");
  }

  const api = process.env.NODE_API_URL?.replace(/\/$/, "");
  if (!api) return falha(503, "Não foi possível verificar a sessão.");

  const sessao = await fetch(`${api}/auth/me`, {
    headers: { Authorization: authorization },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (sessao?.status === 401) return falha(401, "Sessão inválida. Entre de novo.");
  if (!sessao?.ok) return falha(503, "Não foi possível verificar a sessão.");

  const base = process.env.SUPERSET_INTERNAL_URL?.replace(/\/$/, "");
  const publico = process.env.SUPERSET_PUBLIC_URL?.replace(/\/$/, "");
  const usuario = process.env.SUPERSET_SERVICE_USER;
  const senha = process.env.SUPERSET_SERVICE_PASSWORD;
  if (!base || !publico || !usuario || !senha) {
    return falha(503, "O painel de indicadores não está configurado neste ambiente.");
  }

  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return falha(400, "Pedido inválido.");
  }
  const painel = (corpo as { painel?: unknown })?.painel;
  if (typeof painel !== "string" || !PAINEIS.includes(painel as Painel)) {
    return falha(400, "Painel desconhecido.");
  }
  const id = idIncorporado(painel as Painel);

  try {
    const login = await fetch(`${base}/api/v1/security/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: usuario, password: senha, provider: "db" }),
      cache: "no-store",
    });
    if (!login.ok) return falha(502, "Não foi possível acessar o painel de indicadores.");
    const { access_token: acesso } = (await login.json()) as { access_token: string };

    const csrf = await fetch(`${base}/api/v1/security/csrf_token/`, {
      headers: { Authorization: `Bearer ${acesso}` },
      cache: "no-store",
    });
    if (!csrf.ok) return falha(502, "Não foi possível acessar o painel de indicadores.");
    const { result: tokenCsrf } = (await csrf.json()) as { result: string };

    const convidado = await fetch(`${base}/api/v1/security/guest_token/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${acesso}`,
        "X-CSRFToken": tokenCsrf,
        Cookie: cookiesDe(csrf),
        Referer: `${base}/`,
      },
      body: JSON.stringify({
        user: { username: "gestor-simt", first_name: "Gestor", last_name: "SIMT" },
        resources: [{ type: "dashboard", id }],
        rls: [],
      }),
      cache: "no-store",
    });
    if (!convidado.ok) return falha(502, "Não foi possível abrir o painel de indicadores.");
    const { token } = (await convidado.json()) as { token: string };

    return Response.json({ token, id, dominio: publico }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return falha(502, "O painel de indicadores está indisponível no momento.");
  }
}
