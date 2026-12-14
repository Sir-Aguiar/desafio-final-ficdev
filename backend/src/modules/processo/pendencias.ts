import { ApplicationError } from '../../common/errors/application-error.js';
import type { Prisma, Processo } from '../../generated/prisma/client.js';
import type {
  MovimentarProcesso,
  NovaPendencia,
} from './repositories/processo.repository.js';

type MudancaSituacao = Extract<
  MovimentarProcesso,
  { evento: 'MUDANCA_SITUACAO' }
>;

function validarAlvo({ tipo, requisitoId, campo }: NovaPendencia) {
  const documental = tipo.startsWith('DOCUMENTO_');
  if (
    documental
      ? !requisitoId || campo != null
      : requisitoId != null || !campo || !/^[A-Za-z][A-Za-z0-9_]*$/.test(campo)
  ) {
    throw new ApplicationError(
      422,
      'Informe o requisito documental ou o código do campo correspondente à pendência.',
    );
  }
}

export async function atualizarPendencias(
  tx: Prisma.TransactionClient,
  atual: Processo,
  dados: MudancaSituacao,
  agora: Date,
) {
  const novas = dados.pendencias ?? [];
  const resolvidas = [...new Set(dados.pendenciasResolvidasIds)];
  if (novas.length && dados.situacaoNova !== 'AGUARDANDO_COMPLEMENTO') {
    throw new ApplicationError(
      422,
      'Registre novas pendências ao solicitar complementação.',
    );
  }
  if (resolvidas.length) {
    if (
      atual.situacao !== 'AGUARDANDO_COMPLEMENTO' ||
      dados.situacaoNova !== 'EM_ANALISE'
    ) {
      throw new ApplicationError(
        422,
        'Resolva as pendências ao retomar a análise.',
      );
    }
    const resultado = await tx.pendenciaProcesso.updateMany({
      where: {
        id: { in: resolvidas },
        processoId: atual.id,
        resolvidaEm: null,
      },
      data: { resolvidaEm: agora, revisaoResolucao: atual.revisao + 1 },
    });
    if (resultado.count !== resolvidas.length) {
      throw new ApplicationError(
        422,
        'Selecione pendências abertas deste processo.',
      );
    }
  }
  if (dados.situacaoNova !== 'AGUARDANDO_COMPLEMENTO') return;

  const abertas = await tx.pendenciaProcesso.findMany({
    where: { processoId: atual.id, resolvidaEm: null },
    select: { requisitoId: true, campo: true },
  });
  const alvos = new Set(
    abertas.map((p) =>
      p.requisitoId ? 'requisito:' + p.requisitoId : 'campo:' + p.campo,
    ),
  );
  const ids = [
    ...new Set(novas.flatMap((p) => (p.requisitoId ? [p.requisitoId] : []))),
  ];
  const requisitos = ids.length
    ? await tx.requisitoDocumental.findMany({
        where: {
          id: { in: ids },
          ativo: true,
          servico: { categorias: { some: { id: atual.servicoCategoriaId } } },
        },
        select: { id: true },
      })
    : [];
  const requisitosPermitidos = new Set(requisitos.map((p) => p.id));
  const registros: Prisma.PendenciaProcessoCreateManyInput[] = [];
  for (const pendencia of novas) {
    validarAlvo(pendencia);
    const { requisitoId, campo, tipo } = pendencia;
    const chave = requisitoId ? 'requisito:' + requisitoId : 'campo:' + campo;
    if (alvos.has(chave)) continue;
    if (requisitoId && !requisitosPermitidos.has(requisitoId)) {
      throw new ApplicationError(
        422,
        'O requisito precisa estar ativo no serviço do processo.',
      );
    }
    registros.push({
      processoId: atual.id,
      requisitoId,
      campo,
      tipo,
      revisaoAbertura: atual.revisao + 1,
      abertaEm: agora,
    });
    alvos.add(chave);
  }
  if (!alvos.size) {
    throw new ApplicationError(
      422,
      'Informe ao menos uma pendência aberta para solicitar complementação.',
    );
  }
  if (registros.length)
    await tx.pendenciaProcesso.createMany({ data: registros });
}
