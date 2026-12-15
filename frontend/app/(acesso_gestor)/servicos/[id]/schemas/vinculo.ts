import { z } from "zod";

export const codigosCategoria = [
  "ORIENTACOES",
  "SOLICITACOES",
  "MANIFESTACOES",
] as const;

export const acoesVinculo = ["ORIENTAR", "CONFERIR", "ABRIR", "ACOMPANHAR"] as const;

export type CodigoCategoria = (typeof codigosCategoria)[number];
export type Acao = (typeof acoesVinculo)[number];

export const categoriasFixas = [
  {
    codigo: "ORIENTACOES",
    nome: "Orientações",
    acoes: [{ valor: "ORIENTAR", rotulo: "Orientar" }],
  },
  {
    codigo: "SOLICITACOES",
    nome: "Solicitações",
    acoes: [
      { valor: "ABRIR", rotulo: "Abrir" },
      { valor: "CONFERIR", rotulo: "Conferir" },
    ],
  },
  {
    codigo: "MANIFESTACOES",
    nome: "Manifestações",
    acoes: [
      { valor: "ABRIR", rotulo: "Abrir" },
      { valor: "ACOMPANHAR", rotulo: "Acompanhar" },
    ],
  },
] as const satisfies ReadonlyArray<{
  codigo: CodigoCategoria;
  nome: string;
  acoes: ReadonlyArray<{ valor: Acao; rotulo: string }>;
}>;

export const vinculoSchema = z.object({
  ativo: z.boolean(),
  ORIENTAR: z.boolean(),
  CONFERIR: z.boolean(),
  ABRIR: z.boolean(),
  ACOMPANHAR: z.boolean(),
});

export type VinculoForm = z.infer<typeof vinculoSchema>;

export const vinculoInativo: VinculoForm = {
  ativo: false,
  ORIENTAR: false,
  CONFERIR: false,
  ABRIR: false,
  ACOMPANHAR: false,
};
