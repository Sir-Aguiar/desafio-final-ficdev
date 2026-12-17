import type { Prisma } from '../../generated/prisma/client.js';

export type OrigemTrecho = {
  pagina?: number;
  linha?: number;
  paragrafo?: number;
  tabela?: number;
  aba?: string;
};

const CAMPOS = ['pagina', 'linha', 'paragrafo', 'tabela'] as const;

export function origemDoTrecho(metadados: unknown): OrigemTrecho | null {
  if (!registro(metadados)) return null;
  return lerOrigem(metadados.origem);
}

function lerOrigem(bruto: unknown): OrigemTrecho | null {
  if (!registro(bruto)) return null;
  const origem: OrigemTrecho = {};
  for (const campo of CAMPOS) {
    const valor = bruto[campo];
    if (typeof valor === 'number' && Number.isInteger(valor) && valor > 0) {
      origem[campo] = valor;
    }
  }
  if (typeof bruto.aba === 'string' && bruto.aba.trim()) {
    origem.aba = bruto.aba.trim().slice(0, 120);
  }
  return Object.keys(origem).length > 0 ? origem : null;
}

function registro(valor: unknown): valor is Record<string, unknown> {
  return !!valor && typeof valor === 'object' && !Array.isArray(valor);
}

export function textoDaOrigem(origem: OrigemTrecho | null | undefined): string {
  if (!origem) return '';
  const partes: string[] = [];
  if (origem.aba) partes.push(`Aba ${origem.aba}`);
  if (origem.pagina) partes.push(`Página ${origem.pagina}`);
  if (origem.tabela) partes.push(`Tabela ${origem.tabela}`);
  if (origem.paragrafo) partes.push(`Parágrafo ${origem.paragrafo}`);
  if (origem.linha) partes.push(`Linha ${origem.linha}`);
  return partes.join(', ');
}

export function versaoDoTrecho(metadados: Prisma.JsonValue): number | null {
  if (!metadados || typeof metadados !== 'object' || Array.isArray(metadados)) {
    return null;
  }
  const versao = metadados.versao;
  if (typeof versao === 'number' && Number.isInteger(versao) && versao > 0) {
    return versao;
  }
  return null;
}
