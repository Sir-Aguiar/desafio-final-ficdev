import { createHash } from 'node:crypto';
import { Prisma } from '../../../generated/prisma/client.js';
import { ApplicationError } from '../../../common/errors/application-error.js';
import type { Fonte, SugestaoFonte } from '../item.types.js';

type Linha = {
  id: string;
  documentoId: string;
  titulo: string;
  conteudo: string;
  atualizadoEm: Date;
};

// O revisor escolhe a evidência no índice do RAG. Nunca aceitamos metadados
// de uma fonte enviados pelo navegador. Revalidamos ao salvar e ao decidir.
export async function buscarFontes(
  db: Prisma.TransactionClient,
  servicoId: string,
  filtro: string | string[],
): Promise<SugestaoFonte[]> {
  const condicao =
    typeof filtro === 'string'
      ? Prisma.sql`strpos(lower(d.titulo || ' ' || t.conteudo), lower(${filtro.trim()})) > 0`
      : Prisma.sql`t.id::text IN (${Prisma.join(filtro.map((ref) => ref.split(':')[0]))})`;
  const linhas = await db.$queryRaw<Linha[]>`
    SELECT t.id, t."documentoId", d.titulo, t.conteudo, d."atualizadoEm"
    FROM operacao."TrechoDocumento" t
    JOIN operacao."Documento" d ON d.id=t."documentoId"
    JOIN operacao."Servico" s ON d."servicoId"=s.id AND s.ativo
    CROSS JOIN (SELECT (now() AT TIME ZONE 'America/Cuiaba')::date AS hoje) data
    WHERE d.ativo AND t."servicoId"=s.id AND s.id=${servicoId}::uuid
      AND t."embeddingPequeno" IS NOT NULL AND t."modeloEmbedding"='text-embedding-3-small'
      AND (t."inicioVigencia" IS NULL OR t."inicioVigencia" <= hoje)
      AND (t."fimVigencia" IS NULL OR t."fimVigencia" >= hoje)
      AND (d."inicioVigencia" IS NULL OR d."inicioVigencia" <= hoje)
      AND (d."fimVigencia" IS NULL OR d."fimVigencia" >= hoje)
      AND ${condicao}
    ORDER BY d.titulo, d.id, t.indice LIMIT 30`;
  return linhas.map((t) => {
    const versao = t.atualizadoEm.toISOString();
    const hash = createHash('sha256')
      .update(JSON.stringify([t.documentoId, versao, t.titulo, t.conteudo]))
      .digest('hex');
    return {
      documento_id: t.documentoId,
      titulo: t.titulo,
      versao,
      trecho_ref: t.id + ':' + hash,
      texto: t.conteudo,
    };
  });
}

export async function validarFontes(
  tx: Prisma.TransactionClient,
  servicoId: string,
  refs: string[],
): Promise<Fonte[]> {
  if (!refs.length) return [];
  const vigentes = await buscarFontes(tx, servicoId, refs);
  if (refs.length > 5 || new Set(refs).size !== refs.length)
    throw new ApplicationError(422, 'Escolha até cinco trechos distintos.');
  return refs.map((ref) => {
    const fonte = vigentes.find((f) => f.trecho_ref === ref);
    if (!fonte)
      throw new ApplicationError(
        422,
        'Fonte indisponível ou modificada. Confira os trechos selecionados.',
      );
    const { documento_id, titulo, versao, trecho_ref } = fonte;
    return { documento_id, titulo, versao, trecho_ref };
  });
}
