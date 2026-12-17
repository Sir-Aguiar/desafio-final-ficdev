import { enviarDocumento, type CanalDeEnvio } from './enviar-texto.js';

/** Contrato com `POST /minuta` do backend-python. */
export type Minuta = {
  protocolo: string;
  cenario: string;
  rotulo_indicacao: string;
  indicacao: string;
  municipio: string;
  rotulo_detalhe: string;
  detalhe: string;
  motivo: string;
  nome: string;
  telefone: string;
};

type Gerador = { url: string; token: string };

/** Gera o PDF em memória (nada vai a disco ou log). O erro não carrega dados. */
export async function gerarMinuta(gerador: Gerador, dados: Minuta) {
  const pdf = await fetch(`${gerador.url}/minuta`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${gerador.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(dados),
    signal: AbortSignal.timeout(8_000),
    redirect: 'error',
  });
  if (!pdf.ok) throw new Error('PDF não gerado.');
  return pdf.blob();
}

/** Envia a minuta como documento do WhatsApp. */
export async function enviarMinuta(
  gerador: Gerador,
  canal: CanalDeEnvio,
  destino: string,
  dados: Minuta,
) {
  await enviarDocumento(
    canal,
    destino,
    await gerarMinuta(gerador, dados),
    `minuta-${dados.protocolo}.pdf`,
  );
}
