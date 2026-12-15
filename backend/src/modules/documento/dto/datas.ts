import { z } from 'zod';

const mensagem =
  'Informe a data como dia/mês/ano ou ano-mês-dia, como 10/12/2026.';

export function interpretarData(valor: string) {
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!br && !iso) return null;

  const dia = Number(br ? br[1] : iso![3]);
  const mes = Number(br ? br[2] : iso![2]);
  const ano = Number(br ? br[3] : iso![1]);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (
    data.getUTCFullYear() !== ano ||
    data.getUTCMonth() !== mes - 1 ||
    data.getUTCDate() !== dia
  ) {
    return null;
  }
  return data;
}

export const dataOpcionalSchema = z.preprocess(
  (valor) => (valor === '' ? undefined : valor),
  z
    .string()
    .trim()
    .refine((valor) => interpretarData(valor) !== null, mensagem)
    .transform((valor) => interpretarData(valor) as Date)
    .optional(),
);

export const dataAtualizavelSchema = z.preprocess(
  (valor) => (valor === '' ? null : valor),
  z
    .union([
      z.null(),
      z
        .string()
        .trim()
        .refine((valor) => interpretarData(valor) !== null, mensagem)
        .transform((valor) => interpretarData(valor) as Date),
    ])
    .optional(),
);
