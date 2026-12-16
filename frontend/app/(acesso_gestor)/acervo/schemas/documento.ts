import { z } from "zod";

export const modelosEmbedding = [
  "text-embedding-3-small",
  "text-embedding-3-large",
] as const;

export const modeloPadrao = modelosEmbedding[0];

const limiteArquivo = 25 * 1024 * 1024;
const extensoes = [".pdf", ".docx", ".csv", ".xlsx", ".txt", ".md", ".markdown"];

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
    arquivo: z.custom<File | null>(),
    titulo: z.string().trim().min(1, "Informe o título."),
    tipo: z.string().trim().min(1, "Escolha o tipo."),
    servico: z.string().trim().min(1, "Escolha o serviço."),
    descricao: z.string().trim(),
    autor: z.string().trim(),
    inicioVigencia: z.string().trim(),
    fimVigencia: z.string().trim(),
    tags: z.string().trim(),
    modelo: z.enum(modelosEmbedding, "Escolha o modelo de embedding."),
  })
  .superRefine((dados, ctx) => {
    if (!(dados.arquivo instanceof File)) {
      ctx.addIssue({
        code: "custom",
        path: ["arquivo"],
        message: "Escolha um arquivo.",
      });
    } else {
      const nome = dados.arquivo.name.toLowerCase();
      const extensaoOk = extensoes.some((extensao) => nome.endsWith(extensao));
      if (!extensaoOk) {
        ctx.addIssue({
          code: "custom",
          path: ["arquivo"],
          message: "Escolha um PDF, DOCX, CSV, XLSX, TXT ou Markdown.",
        });
      }
      if (dados.arquivo.size === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["arquivo"],
          message: "Escolha um arquivo com conteúdo.",
        });
      } else if (dados.arquivo.size > limiteArquivo) {
        ctx.addIssue({
          code: "custom",
          path: ["arquivo"],
          message: "Escolha um arquivo de até 25 MB.",
        });
      }
    }

    const inicio = dados.inicioVigencia
      ? interpretarData(dados.inicioVigencia)
      : null;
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

export type DocumentoForm = z.infer<typeof documentoSchema>;

export const valoresIniciais: DocumentoForm = {
  arquivo: null,
  titulo: "",
  tipo: "",
  servico: "",
  descricao: "",
  autor: "",
  inicioVigencia: "",
  fimVigencia: "",
  tags: "",
  modelo: modeloPadrao,
};
