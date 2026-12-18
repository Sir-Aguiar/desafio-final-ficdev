import { z } from "zod";

export const categorias = [
  { value: "TODAS", label: "Todas as categorias" },
  { value: "ORIENTACOES", label: "Orientações" },
  { value: "SOLICITACOES", label: "Solicitações" },
  { value: "MANIFESTACOES", label: "Manifestações" },
] as const;

const dataIso = /^\d{4}-\d{2}-\d{2}$/;

export const situacoes = [
  "RECEBIDO",
  "EM_TRIAGEM",
  "EM_ANALISE",
  "AGUARDANDO_COMPLEMENTO",
  "ERRO_PROCESSAMENTO",
  "EM_REVISAO",
  "EM_CORRECAO",
  "APROVADO",
  "RESPONDIDO",
  "ENCERRADO",
];
function hoje() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
}

export const gerarSchema = z
  .object({
    inicio: z
      .string()
      .min(1, "Informe a data de início.")
      .regex(dataIso, "Informe uma data válida."),
    fim: z
      .string()
      .min(1, "Informe a data de fim.")
      .regex(dataIso, "Informe uma data válida."),
    categorias: z.array(z.string()),
    situacoes: z.array(z.string()),
  })
  .superRefine((dados, ctx) => {
    if (!dataIso.test(dados.inicio) || !dataIso.test(dados.fim)) return;
    if (dados.fim < dados.inicio) {
      ctx.addIssue({
        code: "custom",
        path: ["fim"],
        message: "Informe um fim igual ou posterior ao início.",
      });
    }
    if (dados.fim > hoje()) {
      ctx.addIssue({
        code: "custom",
        path: ["fim"],
        message: "Informe um fim até hoje. Não há dados de datas futuras.",
      });
    }
  });

export type GerarForm = z.infer<typeof gerarSchema>;

export function valoresIniciais(): GerarForm {
  const [ano, mes] = hoje().split("-").map(Number);
  const dia = (n: number) =>
    new Date(Date.UTC(ano, mes - 2, n)).toISOString().slice(0, 10);
  return {
    inicio: dia(1),
    fim: new Date(Date.UTC(ano, mes - 1, 0)).toISOString().slice(0, 10),
    categorias: [],
    situacoes: [],
  };
}
