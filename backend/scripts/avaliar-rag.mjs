// Mede o recall@k da busca no acervo para calibrar RAG_DISTANCIA_MAXIMA.
//
// Uso:
//   CHATBOT_API_TOKEN=... node scripts/avaliar-rag.mjs casos.json
//
// casos.json é uma lista de { "pergunta", "servicoCodigo", "documentoEsperado" }.
// RAG_URL aponta para a rota. O padrão é a fachada local do NestJS.
// O processo termina com código 1 só quando alguma chamada não responde 200.

import { readFileSync } from 'node:fs';

const arquivo = process.argv[2];
const token = process.env.CHATBOT_API_TOKEN;
const url =
  process.env.RAG_URL ??
  'http://127.0.0.1:3000/chatbot/ferramentas/buscar-trechos';

if (!arquivo || !token) {
  console.error(
    'Informe o JSON de casos e CHATBOT_API_TOKEN. Exemplo: CHATBOT_API_TOKEN=... node scripts/avaliar-rag.mjs casos.json',
  );
  process.exit(1);
}

const casos = JSON.parse(readFileSync(arquivo, 'utf8'));
if (!Array.isArray(casos) || casos.length === 0) {
  console.error('O arquivo precisa ser uma lista com ao menos um caso.');
  process.exit(1);
}

let acertos = 0;
let falhou = false;

for (const caso of casos) {
  const resposta = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      pergunta: caso.pergunta,
      servicoCodigo: caso.servicoCodigo,
    }),
  });
  if (!resposta.ok) {
    falhou = true;
    console.log(
      `ERRO ${resposta.status} ${caso.servicoCodigo} ${caso.pergunta}`,
    );
    continue;
  }
  const corpo = await resposta.json();
  const trechos = Array.isArray(corpo.trechos) ? corpo.trechos : [];
  const posicao = trechos.findIndex(
    (trecho) => trecho.documentoId === caso.documentoEsperado,
  );
  if (posicao >= 0) acertos += 1;
  const distancias = trechos
    .map((trecho) => Number(trecho.distancia).toFixed(3))
    .join(', ');
  console.log(
    `${posicao >= 0 ? `acerto na posição ${posicao + 1}` : 'ausente'} | ${caso.servicoCodigo} | ${caso.pergunta} | distâncias: ${distancias || 'nenhuma'}`,
  );
}

const recall = casos.length === 0 ? 0 : acertos / casos.length;
console.log(
  `recall@k ${acertos}/${casos.length} (${recall.toFixed(2)}). k é o limite padrão da rota.`,
);
if (falhou) process.exit(1);
