import { enviarDocumento, type CanalDeEnvio } from './enviar-texto.js';

/** Contrato com `POST /comprovante` do backend-python. */
export type Comprovante = {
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

/** Gera o PDF em memória e envia como documento. O erro não carrega dados. */
export async function enviarComprovante(
  gerador: { url: string; token: string },
  canal: CanalDeEnvio,
  destino: string,
  dados: Comprovante,
) {
  const pdf = await fetch(`${gerador.url}/comprovante`, {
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
  await enviarDocumento(
    canal,
    destino,
    await pdf.blob(),
    `${dados.protocolo}.pdf`,
  );
}
