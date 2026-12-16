import { z } from "zod";

const dataInvalida = "Informe a data como dia/mês/ano, como 10/12/2026.";

function interpretarData(valor: string) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor);
  if (!match) return null;

  const dia = Number(match[1]);
  const mes = Number(match[2]);
  const ano = Number(match[3]);
  const data = new Date(ano, mes - 1, dia);
  if (
    data.getFullYear() !== ano ||
    data.getMonth() !== mes - 1 ||
    data.getDate() !== dia
  ) {
    return null;
  }

  return data;
}

export const documentoSchema = z
  .object({
    titulo: z.string().trim().min(1, "Informe o título."),
    tipo: z.string().trim().min(1, "Escolha o tipo."),
    servico: z.string().trim().min(1, "Escolha o serviço."),
    descricao: z.string().trim(),
    autor: z.string().trim(),
    inicioVigencia: z.string().trim(),
    fimVigencia: z.string().trim(),
    tags: z.string().trim(),
    ativo: z.boolean(),
  })
  .superRefine((dados, ctx) => {
    const inicio = dados.inicioVigencia ? interpretarData(dados.inicioVigencia) : null;
    const fim = dados.fimVigencia ? interpretarData(dados.fimVigencia) : null;

    if (dados.inicioVigencia && !inicio) {
      ctx.addIssue({
        code: "custom",
        path: ["inicioVigencia"],
        message: dataInvalida,
      });
    }

    if (dados.fimVigencia && !fim) {
      ctx.addIssue({
        code: "custom",
        path: ["fimVigencia"],
        message: dataInvalida,
      });
    }

    if (inicio && fim && fim < inicio) {
      ctx.addIssue({
        code: "custom",
        path: ["fimVigencia"],
        message: "Informe um fim de vigência igual ou posterior ao início.",
      });
    }
  });

export type DocumentoEdicao = z.infer<typeof documentoSchema>;
