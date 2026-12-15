import { z } from "zod";

export const categorias = [
  { value: "TODAS", label: "Todas as categorias" },
  { value: "ORIENTACOES", label: "Orientações" },
  { value: "SOLICITACOES", label: "Solicitações" },
  { value: "MANIFESTACOES", label: "Manifestações" },
] as const;

const dataIso = /^\d{4}-\d{2}-\d{2}$/;

function hoje() {
  // Data local do navegador no formato do campo de data (aaaa-mm-dd).
  const agora = new Date();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${agora.getFullYear()}-${mes}-${dia}`;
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
    categoria: z.enum(["TODAS", "ORIENTACOES", "SOLICITACOES", "MANIFESTACOES"]),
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

export const valoresIniciais: GerarForm = {
  inicio: "",
  fim: "",
  categoria: "TODAS",
};
