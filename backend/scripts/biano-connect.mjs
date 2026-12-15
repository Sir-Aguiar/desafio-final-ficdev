import { createHmac } from 'node:crypto';

try {
  process.loadEnvFile();
} catch (erro) {
  if (erro.code !== 'ENOENT') throw erro;
}

function https(valor, nome) {
  const url = new URL(valor);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      `${nome} deve ser uma URL HTTPS sem credenciais, query ou fragmento.`,
    );
  }
  return url;
}

const targetUrl = https(
  process.env.WA_PUBLIC_WEBHOOK_URL,
  'WA_PUBLIC_WEBHOOK_URL',
);
const phoneNumberId = process.env.WA_PHONE_NUMBER_ID ?? '';
if (!/^\d{5,30}$/.test(phoneNumberId))
  throw new Error('Informe WA_PHONE_NUMBER_ID.');
const body = JSON.stringify({
  phoneNumberId,
  targetUrl: targetUrl.href,
  label: 'Saúde Integrada MT',
  source: 'saude-integrada-mt',
});
if (!process.argv.includes('--apply')) {
  console.log(body);
} else {
  const base = https(
    process.env.BIANO_ROUTE_ADMIN_URL,
    'BIANO_ROUTE_ADMIN_URL',
  );
  const secret = process.env.BIANO_ROUTE_ADMIN_SECRET;
  if (!secret) throw new Error('Informe BIANO_ROUTE_ADMIN_SECRET.');
  const url = `${base.href.replace(/\/+$/, '')}/integrations/webhook-routes/connect`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac('sha256', secret)
    .update(`${timestamp}.${body}`)
    .digest('hex');
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Route-Timestamp': timestamp,
      'X-Route-Signature': signature,
    },
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`Biano retornou HTTP ${res.status}.`);
  console.log('Rota registrada no Biano.');
}
