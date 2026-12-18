// Camada de acesso do replay. Troque aqui se o contrato do backend mudar.
// Com NEXT_PUBLIC_REPLAY_SIMULADO=1 usa dados simulados (sem rede).
import { resumirMacroetapas } from "@/components/replay/fluxo";
import {
  catalogoSimulado, detalheSimulado, listaSimulada, mapaSimulado,
} from "@/components/replay/simulado";
import type {
  Catalogo, Detalhe, FiltrosLista, FiltrosMapa, Lista, Mapa,
} from "@/components/replay/tipos";

export const SIMULADO = process.env.NEXT_PUBLIC_REPLAY_SIMULADO === "1";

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
    return { itens, totalPages: 1 };
  }
  const p = new URLSearchParams({ page: String(f.page), limit: "50" });
  if (f.inicio) p.set("inicio", f.inicio);
  if (f.fim) p.set("fim", f.fim);
  if (f.canal) p.set("canal", f.canal);
  if (f.resultado) p.set("resultado", f.resultado);
  const dados = await buscar<Lista>("atendimentos", p);
  if (!dados) throw new FalhaReplay("Lista indisponível.");
  return dados;
}

export async function obterDetalhe(ref: string): Promise<Detalhe | null> {
  const d = SIMULADO
    ? detalheSimulado(ref)
    : await buscar<Detalhe>(`atendimentos/${encodeURIComponent(ref)}`);
  if (d?.resumo && d.resumo.macroetapas.length === 0) {
    d.resumo.macroetapas = resumirMacroetapas(d.passos);
  }
  return d;
}

export async function obterCatalogo(versao?: string | null): Promise<Catalogo> {
  if (SIMULADO) return catalogoSimulado;
  const p = versao ? new URLSearchParams({ versao }) : undefined;
  const c = await buscar<Catalogo>("catalogo", p);
  if (!c) throw new FalhaReplay("Catálogo do fluxo indisponível.");
  return c;
}

export async function obterMapa(f: FiltrosMapa): Promise<Mapa> {
  if (SIMULADO) return mapaSimulado;
  const p = new URLSearchParams({ meses: String(f.meses) });
  if (f.canal) p.set("canal", f.canal);
  if (f.resultado) p.set("resultado", f.resultado);
  const m = await buscar<Mapa>("mapa", p);
  if (!m) throw new FalhaReplay("Mapa indisponível.");
  return m;
}
