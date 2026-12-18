// Camada de acesso do replay (contrato: docs/trilha-replay-backend.md).
// Com NEXT_PUBLIC_REPLAY_SIMULADO=1 usa dados simulados (sem rede).
import {
  catalogoSimulado, detalheSimulado, listaSimulada, mapaSimulado,
} from "@/components/replay/simulado";
import type {
  Catalogo, DetalheComTrilha, DetalheResposta, FiltrosLista, FiltrosMapa, Lista, Mapa,
} from "@/components/replay/tipos";

export const SIMULADO = process.env.NEXT_PUBLIC_REPLAY_SIMULADO === "1";
const LIMITE_PASSOS = 500;
const MAX_PAGINAS_PASSOS = 20;

export class FalhaReplay extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FalhaReplay";
  }
}

async function buscar<T>(caminho: string, params?: URLSearchParams): Promise<T | null> {
  const { lerToken, removerToken } = await import("../login/acesso");
  const r = await fetch(`/api/node/painel/replay/${caminho}${params ? `?${params}` : ""}`, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${lerToken()}` },
  });
  if (r.status === 401) {
    removerToken();
    window.location.assign(new URL("/login", window.location.origin).href);
    throw new FalhaReplay("Sessão expirada.");
  }
  if (r.status === 404) return null;
  if (!r.ok) throw new FalhaReplay("Não foi possível carregar o replay. Tente de novo.");
  return (await r.json()) as T;
}

export async function listarAtendimentos(f: FiltrosLista): Promise<Lista> {
  if (SIMULADO) {
    const itens = listaSimulada.filter((i) => !f.canal || i.canal === f.canal);
    return { itens, total: itens.length, page: 1, limit: 50, totalPages: 1 };
  }
  const p = new URLSearchParams({ page: String(f.page), limit: "50" });
  if (f.inicio) p.set("inicio", f.inicio);
  if (f.fim) p.set("fim", f.fim);
  if (f.canal) p.set("canal", f.canal);
  if (f.fluxo) p.set("fluxo", f.fluxo);
  if (f.desfecho) p.set("desfecho", f.desfecho);
  if (f.estado) p.set("estado", f.estado);
  if (f.comFalha) p.set("comFalha", "true");
  if (f.protocolo.trim()) p.set("protocolo", f.protocolo.trim());
  const dados = await buscar<Lista>("atendimentos", p);
  if (!dados) throw new FalhaReplay("Lista indisponível.");
  return dados;
}

/** Busca todos os trechos de passos (até 500 por chamada). */
export async function obterDetalhe(ref: string): Promise<DetalheResposta | null> {
  if (SIMULADO) return detalheSimulado(ref);
  const base = `atendimentos/${encodeURIComponent(ref)}`;
  const primeiro = await buscar<DetalheResposta>(base, new URLSearchParams({ de: "1", limite: String(LIMITE_PASSOS) }));
  if (!primeiro || primeiro.estado !== "COM_TRILHA") return primeiro;
  const detalhe: DetalheComTrilha = primeiro;
  for (let i = 1; detalhe.proximo !== null && i < MAX_PAGINAS_PASSOS; i++) {
    const mais = await buscar<DetalheResposta>(base, new URLSearchParams({ de: String(detalhe.proximo), limite: String(LIMITE_PASSOS) }));
    if (!mais || mais.estado !== "COM_TRILHA") break;
    detalhe.passos.push(...mais.passos);
    detalhe.proximo = mais.proximo;
  }
  return detalhe;
}

export async function obterCatalogo(versao?: string | null): Promise<Catalogo> {
  if (SIMULADO) return catalogoSimulado;
  const c = await buscar<Catalogo>("catalogo", versao ? new URLSearchParams({ versao }) : undefined);
  if (!c) throw new FalhaReplay("Catálogo do fluxo indisponível.");
  return c;
}

/** `null` = rota do mapa ainda não existe no backend (404). */
export async function obterMapa(f: FiltrosMapa): Promise<Mapa | null> {
  if (SIMULADO) return mapaSimulado;
  const p = new URLSearchParams({ meses: String(f.meses) });
  if (f.canal) p.set("canal", f.canal);
  if (f.desfecho) p.set("desfecho", f.desfecho);
  return buscar<Mapa>("mapa", p);
}

