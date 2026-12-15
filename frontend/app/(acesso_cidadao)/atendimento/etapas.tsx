import type { Resposta } from "@/app/api/atendimento/resposta";
import type { FormEvent } from "react";

export type Evento = { tipo: string } & Record<
  string,
  string | number | boolean
>;

const foco =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
export const acao = `inline-flex min-h-9 items-center rounded-control px-2 text-[15px] font-medium text-primary hover:bg-primary/5 disabled:opacity-50 ${foco}`;
export const principal = `inline-flex min-h-9 items-center justify-center rounded-control bg-primary px-4 text-[15px] font-medium text-white hover:bg-primary-dark disabled:opacity-45 ${foco}`;

type Campo = {
  nome: string;
  rotulo: string;
  tipo: "uuid" | "date" | "number" | "select" | "boolean";
  opcoes?: readonly string[];
};

const lme: Campo = {
  nome: "lme_ref",
  rotulo: "Referência do LME",
  tipo: "uuid",
};
const legibilidade: Campo = {
  nome: "legibilidade",
  rotulo: "Legibilidade",
  tipo: "select",
  opcoes: ["ALTA", "MEDIA", "BAIXA"],
};
const ceaf: Campo[] = [
  {
    nome: "tipo_solicitacao",
    rotulo: "Tipo de solicitação",
    tipo: "select",
    opcoes: ["CEAF_INICIAL", "CEAF_RENOVACAO"],
  },
  { nome: "cadastro_ref", rotulo: "Referência do cadastro", tipo: "uuid" },
  lme,
  { nome: "receita_ref", rotulo: "Referência da receita", tipo: "uuid" },
  { nome: "exames_ref", rotulo: "Referência dos exames", tipo: "uuid" },
  { nome: "lme_data_emissao", rotulo: "Data de emissão do LME", tipo: "date" },
  {
    nome: "medicamentos_qtd",
    rotulo: "Quantidade de medicamentos",
    tipo: "number",
  },
  {
    nome: "mesmo_cid",
    rotulo: "Medicamentos para o mesmo CID",
    tipo: "boolean",
  },
  {
    nome: "assinatura_carimbo",
    rotulo: "Assinatura e carimbo presentes",
    tipo: "boolean",
  },
  legibilidade,
];
const tipologias = [
  "DENUNCIA",
  "RECLAMACAO",
  "SOLICITACAO",
  "SUGESTAO",
  "ELOGIO",
  "INFORMACAO",
  "SIMPLIFICACAO",
];
const relato: Campo = {
  nome: "relato_ref",
  rotulo: "Referência do relato",
  tipo: "uuid",
};
const identidade: Campo = {
  nome: "identidade_cofre_ref",
  rotulo: "Referência da identificação no cofre",
  tipo: "uuid",
};
const indicios: Campo[] = [
  {
    nome: "materialidade",
    rotulo: "O relato descreve o que aconteceu",
    tipo: "boolean",
  },
  {
    nome: "autoria",
    rotulo: "O relato indica quem se envolveu",
    tipo: "boolean",
  },
  {
    nome: "temporalidade",
    rotulo: "O relato indica quando aconteceu",
    tipo: "boolean",
  },
  {
    nome: "localizacao",
    rotulo: "O relato indica onde aconteceu",
    tipo: "boolean",
  },
];
const legenda: Record<string, string> = {
  DENUNCIA: "Denúncia",
  RECLAMACAO: "Reclamação",
  SOLICITACAO: "Solicitação",
  SUGESTAO: "Sugestão",
  ELOGIO: "Elogio",
  INFORMACAO: "Informação",
  SIMPLIFICACAO: "Simplificação",
  CEAF_INICIAL: "Solicitação inicial",
  CEAF_RENOVACAO: "Renovação",
  IDENTIFICADA: "Identificada",
  SIGILOSA: "Sigilosa",
  ANONIMA: "Anônima",
  ALTA: "Alta",
  MEDIA: "Média",
  BAIXA: "Baixa",
};

export function etapaAtual(
  desfecho: string | undefined,
  anonima: boolean,
  tipologia: string | undefined,
) {
  switch (desfecho) {
    case "COLETA_CEAF":
      return { tipo: "DADOS_CEAF", campos: ceaf };
    case "TIPO_CEAF_INVALIDO":
      return { tipo: "DADOS_CEAF", campos: ceaf.slice(0, 1) };
    case "SOLICITAR_NOVA_CAPTURA":
      return { tipo: "DADOS_CEAF", campos: [lme, legibilidade] };
    case "ESCOLHER_MODALIDADE":
    case "MODALIDADE_INCOMPATIVEL":
    case "MODALIDADE_BLOQUEADA":
      return {
        tipo: "MODALIDADE",
        campos: [
          {
            nome: "tipologia",
            rotulo: "Tipo de manifestação",
            tipo: "select",
            opcoes: anonima ? tipologias.slice(0, 2) : tipologias,
          },
          {
            nome: "modalidade",
            rotulo: "Identificação",
            tipo: "select",
            opcoes: anonima ? ["ANONIMA"] : ["IDENTIFICADA", "SIGILOSA"],
          },
        ] satisfies Campo[],
      };
    case "COMPLEMENTAR_MANIFESTACAO":
      return {
        tipo: "DADOS_MANIFESTACAO",
        campos: [
          relato,
          ...(anonima ? [] : [identidade]),
          ...(tipologia === "DENUNCIA" ? indicios : []),
        ],
      };
    case "CONFIRMAR_MANIFESTACAO":
      return { tipo: "CONFIRMAR", campos: [] };
    case "CONFIRMAR_MINUTA":
    case "CONFIRMAR_CIENCIA":
      return { tipo: "CONFIRMAR", campos: [], ciencia: true };
  }
}

export function FormularioEtapa({
  etapa,
  ocupado,
  enviar,
}: {
  etapa: NonNullable<ReturnType<typeof etapaAtual>>;
  ocupado: boolean;
  enviar: (evento: Evento, rotulo: string) => void;
}) {
  function confirmar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    const evento: Evento = { tipo: etapa.tipo };
    for (const campo of etapa.campos) {
      const valor = String(dados.get(campo.nome) ?? "");
      evento[campo.nome] =
        campo.tipo === "number"
          ? Number(valor)
          : campo.tipo === "boolean"
            ? valor === "sim"
            : valor;
    }
    if (etapa.tipo === "CONFIRMAR") {
      evento.aceite = true;
      if (etapa.ciencia) evento.ciencia_lgpd = dados.has("ciencia");
    }
    enviar(
      evento,
      etapa.tipo === "CONFIRMAR" ? "Confirmar envio" : "Enviar dados de teste",
    );
  }

  const controle = `min-h-10 rounded-control border border-black/25 bg-paper px-3 ${foco}`;
  return (
    <form onSubmit={confirmar} className="flex flex-col gap-4">
      <fieldset disabled={ocupado} className="flex flex-col gap-4">
        {etapa.campos.some((campo) => campo.tipo === "uuid") && (
          <p className="text-sm text-muted">
            Use somente referências UUID fictícias. Evite informar CPF, CNS e
            dados de saúde.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {etapa.campos.map((campo) => (
            <div
              key={campo.nome}
              className="flex min-w-0 flex-col gap-1 text-sm"
            >
              <label htmlFor={campo.nome}>{campo.rotulo}</label>
              {campo.tipo === "select" || campo.tipo === "boolean" ? (
                <select
                  className={controle}
                  id={campo.nome}
                  name={campo.nome}
                  required
                  defaultValue={
                    campo.opcoes?.length === 1 ? campo.opcoes[0] : ""
                  }
                >
                  <option value="" disabled>
                    Selecione
                  </option>
                  {(campo.opcoes ?? ["sim", "nao"]).map((opcao) => (
                    <option key={opcao} value={opcao}>
                      {legenda[opcao] ?? (opcao === "sim" ? "Sim" : "Não")}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className={controle}
                  id={campo.nome}
                  name={campo.nome}
                  required
                  type={campo.tipo === "uuid" ? "text" : campo.tipo}
                  pattern={
                    campo.tipo === "uuid"
                      ? "[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}"
                      : undefined
                  }
                  title={
                    campo.tipo === "uuid"
                      ? "Informe um UUID de teste."
                      : undefined
                  }
                  min={campo.tipo === "number" ? 1 : undefined}
                  max={campo.tipo === "number" ? 100 : undefined}
                />
              )}
            </div>
          ))}
        </div>
        {etapa.ciencia && (
          <label className="flex items-start gap-2">
            <input name="ciencia" type="checkbox" className="mt-1" required />
            Estou ciente do uso dos dados de teste na triagem.
          </label>
        )}
        <div className="flex justify-end gap-2">
          {etapa.tipo === "CONFIRMAR" && (
            <button
              type="button"
              className={acao}
              onClick={() =>
                enviar({ tipo: "CONFIRMAR", aceite: false }, "Recusar envio")
              }
            >
              Recusar
            </button>
          )}
          <button type="submit" className={principal}>
            {etapa.tipo === "CONFIRMAR" ? "Confirmar envio" : "Enviar"}
          </button>
        </div>
      </fieldset>
    </form>
  );
}

const alertas: Record<string, string> = {
  DATA_LME_REVISAR: "Revisar a data de emissão do LME.",
  MEDICAMENTOS_OU_CID_REVISAR: "Revisar a quantidade de medicamentos e o CID.",
  ASSINATURA_CARIMBO_REVISAR: "Revisar a presença de assinatura e carimbo.",
  LEGIBILIDADE_INDEFINIDA: "Confirmar a legibilidade.",
  LEGIBILIDADE_BAIXA_CONFERENCIA_HUMANA:
    "A legibilidade exige conferência humana.",
};

export function ResumoTriagem({
  resumo,
}: {
  resumo: NonNullable<Resposta["resumo"]>;
}) {
  return (
    <div className="space-y-2 rounded-control border border-black/15 p-4 text-sm">
      <strong>Resumo da triagem</strong>
      {"tipo_solicitacao" in resumo ? (
        <>
          <p>
            {legenda[resumo.tipo_solicitacao]} · Referências enviadas:{" "}
            {resumo.quantidade_referencias}
          </p>
          {resumo.alertas.length > 0 && (
            <ul className="list-disc pl-4">
              {resumo.alertas.map((codigo) => (
                <li key={codigo}>
                  {alertas[codigo] ?? "Item encaminhado para revisão humana."}
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p>
          {legenda[resumo.tipologia]} · {legenda[resumo.modalidade]} ·
          Evidências: {resumo.quantidade_evidencias}
        </p>
      )}
    </div>
  );
}
