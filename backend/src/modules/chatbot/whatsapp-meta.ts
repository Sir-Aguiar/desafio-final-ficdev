import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { z } from 'zod';

export const cadastroMeta = z.strictObject({
  code: z.string().min(1).max(4096),
  phoneNumberId: z.string().regex(/^\d{5,32}$/),
  wabaId: z.string().regex(/^\d{5,32}$/),
  coexistente: z.boolean(),
});

export type CadastroMeta = z.infer<typeof cadastroMeta>;

async function graph(
  url: URL,
  init: RequestInit,
  mensagem: string,
): Promise<unknown> {
  try {
    const res = await fetch(url, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    });
    if (res.ok) return await res.json();
  } catch {
    // A resposta do provedor pode conter dados sensíveis.
  }
  throw new BadGatewayException(mensagem);
}

export async function trocarCodigoMeta(
  cadastro: CadastroMeta,
  config: { appId: string; appSecret: string; versao: string },
) {
  const url = new URL(
    `https://graph.facebook.com/${config.versao}/oauth/access_token`,
  );
  url.search = new URLSearchParams({
    client_id: config.appId,
    client_secret: config.appSecret,
    code: cadastro.code,
  }).toString();
  const mensagem =
    'A Meta não aceitou o código. Abra o Cadastro Integrado novamente.';
  const dados = z
    .object({ access_token: z.string().min(1).max(8192) })
    .safeParse(await graph(url, {}, mensagem));
  if (!dados.success) throw new BadGatewayException(mensagem);
  return dados.data.access_token;
}

export async function confirmarNumeroMeta(
  cadastro: CadastroMeta,
  versao: string,
  token: string,
) {
  const url = new URL(
    `https://graph.facebook.com/${versao}/${cadastro.wabaId}/phone_numbers`,
  );
  url.searchParams.set('fields', 'id');
  url.searchParams.set('limit', '100');
  const mensagem =
    'Não foi possível confirmar o número na conta WhatsApp Business.';
  const dados = z
    .object({ data: z.array(z.object({ id: z.string() })) })
    .safeParse(
      await graph(
        url,
        { headers: { Authorization: `Bearer ${token}` } },
        mensagem,
      ),
    );
  if (!dados.success) throw new BadGatewayException(mensagem);
  if (!dados.data.data.some(({ id }) => id === cadastro.phoneNumberId))
    throw new BadRequestException(
      'O número selecionado não foi encontrado na conta WhatsApp Business.',
    );
}

export async function configurarNumeroMeta(
  versao: string,
  caminho: string,
  token: string,
  mensagem: string,
  body?: Record<string, string>,
) {
  const resposta = await graph(
    new URL(`https://graph.facebook.com/${versao}/${caminho}`),
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    },
    mensagem,
  );
  if (!z.object({ success: z.literal(true) }).safeParse(resposta).success)
    throw new BadGatewayException(mensagem);
}
