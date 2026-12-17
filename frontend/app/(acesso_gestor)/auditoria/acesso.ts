// Contrato da API persistente do painel.

export type Etapa =
  | "RECEPCAO"
  | "EXTRACAO"
  | "CLASSIFICACAO"
  | "CONSULTA_ACERVO"
  | "VERIFICACAO_REGRAS"
  | "GERACAO_MINUTA"
  | "REVISAO_HUMANA"
  | "PUBLICACAO"
  | "CALCULO_INDICADORES";

export type Resultado =
  "CONCLUIDA" | "FALHOU" | "NOVA_TENTATIVA" | "ENCAMINHADA" | "BLOQUEADA";

export type TipoExecutor = "SISTEMA" | "AGENTE" | "SERVIDOR";

export type CodigoErro =
  | "FALHA_EXTRACAO"
  | "FALHA_CONSULTA_ACERVO"
  | "FALHA_CLASSIFICACAO"
  | "LIMITE_TENTATIVAS"
  | "TEMPO_ESGOTADO"
  | "SEM_EVIDENCIA"
  | "PUBLICACAO_SEM_APROVACAO";

export type Referencia = {
  tipo: "MANIFESTACAO" | "SOLICITACAO" | "RELATORIO";
  rotulo: string;
  href: string | null;
};

export type RegistroAuditoria = {
  id: string;
  ocorridoEm: string;
  referencia: Referencia;
  etapa: Etapa;
  executor: { tipo: TipoExecutor; nome: string | null };
  ferramenta: string | null;
  resultado: Resultado;
  duracaoMs: number;
  tentativa: { atual: number; maximo: number } | null;
  fontes: { titulo: string; versao: string }[];
  modelo: { nome: string; instrucoes: string; versao: number } | null;
  codigoErro: CodigoErro | null;
  decisao: { descricao: string; justificativa: string | null } | null;
};

export type FiltrosAuditoria = {
  inicio: string;
  fim: string;
  etapa: Etapa | null;
  resultado: Resultado | null;
  executor: TipoExecutor | null;
  busca: string;
};

export type ResumoAuditoria = {
  total: number;
  falhas: number;
  novasTentativas: number;
  decisoesHumanas: number;
};

export class FalhaAuditoria extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FalhaAuditoria";
  }
}

export function mensagemDaFalha(error: unknown) {
  if (error instanceof FalhaAuditoria) return error;
  // Falha inesperada: registra a causa no console para diagnóstico.

  return new FalhaAuditoria(
    "Não foi possível carregar a auditoria. Tente de novo.",
  );
}

export async function listarRegistros(
  filtros: FiltrosAuditoria,
): Promise<{ registros: RegistroAuditoria[]; resumo: ResumoAuditoria }> {
  const { lerToken, removerToken } = await import("../login/acesso");
  const params = new URLSearchParams({ limit: "100" });
  Object.entries(filtros).forEach(([k, v]) => {
    if (v) params.set(k, v);
  });
  let page = 1;
  const registros: RegistroAuditoria[] = [];
  for (;;) {
    params.set("page", String(page));
    const r = await fetch(`/api/node/painel/auditoria?${params}`, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${lerToken()}` },
    });
    if (r.status === 401) {
      removerToken();
      window.location.assign(new URL("/login", window.location.origin).href);
      throw new FalhaAuditoria("Sessao expirada.");
    }
    if (!r.ok) throw new FalhaAuditoria("Falha ao consultar auditoria.");
    const dados = (await r.json()) as {
      registros: RegistroAuditoria[];
      resumo: ResumoAuditoria;
      totalPages: number;
    };
    registros.push(...dados.registros);
    if (page >= dados.totalPages) return { registros, resumo: dados.resumo };
    page++;
  }
}
