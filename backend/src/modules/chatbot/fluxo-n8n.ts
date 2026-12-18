import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  cenariosDoWorkflow,
  tiposDeManifestacao,
  tiposDeSolicitacao,
} from '../item/item.js';
import { mascararCpf } from '../ia/mascarar.js';
import { LIMITE_TEXTO } from './conversa.js';
import { decisaoDoFluxo, type Orquestrar } from './orquestracao.js';

const resposta = z.object({
  desfecho: z.string().optional(),
  mensagem: z.string().trim().min(1),
  fontes: z
    .array(z.object({ url: z.url({ protocol: /^https$/ }) }))
    .default([]),
});

export function mensagemComFontes(respostaFluxo: z.infer<typeof resposta>) {
  const links = [...new Set(respostaFluxo.fontes.map(({ url }) => url))]
    .filter((url) => url.length <= 500)
    .slice(0, 2);
  const fontes = links.length ? '\n\nFontes\n' + links.join('\n') : '';
  const caracteres = Array.from(respostaFluxo.mensagem);
  const limite = 4096 - Array.from(fontes).length;
  const trecho =
    caracteres.length > limite
      ? caracteres.slice(0, limite - 1).join('') + '…'
      : respostaFluxo.mensagem;
  return trecho + fontes;
}

type Entrada = {
  canal: 'WHATSAPP' | 'WEB';
  hmlKey: string;
  sessionId: string;
  messageId: string;
  texto: string | null | undefined;
  urlDuvida?: string;
};

/** As duas chamadas ao n8n usadas pelo WhatsApp e pelo web (a mesma conversa). */
export function fluxoN8n(entrada: Entrada) {
  const { canal, hmlKey, sessionId, messageId } = entrada;
  // Último ponto antes do n8n (WF-01, WF-06 e a OpenAI): CPF digitado vira [CPF].
  const texto =
    typeof entrada.texto === 'string'
      ? mascararCpf(entrada.texto)
      : entrada.texto;
  const cabecalhos = {
    'Content-Type': 'application/json',
    'X-Saude-Hml-Key': hmlKey,
  };

  // Dúvida: WF-01 mascara, WF-02 busca no acervo e gera a resposta (até 5 trechos).
  const duvida = async (trilhaRef?: string) => {
    const wf = await fetch(
      entrada.urlDuvida ?? 'http://n8n:5678/webhook/saude-mt-homologacao',
      {
        method: 'POST',
        headers: cabecalhos,
        body: JSON.stringify({
          session_id: sessionId,
          message_id: messageId,
          canal,
          texto: texto?.slice(0, 500),
          evento: { tipo: 'ORIENTAR' },
          ...(trilhaRef && { atendimento_ref: trilhaRef }),
        }),
        signal: AbortSignal.timeout(20_000),
        redirect: 'error',
      },
    );
    if (!wf.ok) throw new Error('Workflow indisponível.');
    const corpo = resposta.parse(await wf.json());
    const mensagem = mensagemComFontes(corpo);
    return corpo.desfecho === 'CONFIRMAR_ASSUNTO'
      ? { pergunta: mensagem }
      : mensagem;
  };

  // WF-06: regras fixas, com a OpenAI só para classificar o texto livre.
  const orquestrar: Orquestrar = async (contexto) => {
    const wf = await fetch('http://n8n:5678/webhook/atendimento-mt', {
      method: 'POST',
      headers: cabecalhos,
      body: JSON.stringify({
        sessao: sessionId,
        texto: texto?.slice(0, 4000) ?? null,
        conversa: contexto.conversa,
        novo_id: randomUUID(),
        tipos: {
          solicitacao: tiposDeSolicitacao,
          manifestacao: tiposDeManifestacao,
        },
        cenarios: cenariosDoWorkflow(),
        canal,
        limite_texto: LIMITE_TEXTO,
        registro_disponivel: contexto.registroDisponivel,
        ...(contexto.trilhaRef && { trilha: { ref: contexto.trilhaRef } }),
      }),
      signal: AbortSignal.timeout(12_000),
      redirect: 'error',
    });
    if (!wf.ok) throw new Error('Workflow indisponível.');
    return decisaoDoFluxo.parse(await wf.json());
  };

  return { duvida, orquestrar };
}
