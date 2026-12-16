import type { Metadata } from "next";
import Link from "next/link";
import { PainelIncorporado } from "@/components/gestor/PainelIncorporado";

export const metadata: Metadata = {
  title: "Painel de indicadores",
};

export default function PainelPage() {
  return (
    <div className="flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl leading-8">Painel de indicadores</h1>
          <p className="text-base leading-6 text-muted">
            Visão geral de orientações, solicitações e manifestações. Use os
            filtros do painel para escolher o período, a categoria e a situação.
          </p>
        </div>
        <Link
          href="/painel/relatorios"
          className="inline-flex h-9 shrink-0 items-center justify-center self-start rounded-control border border-primary bg-paper px-4 text-[15px] font-medium text-primary hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:self-auto"
        >
          Relatórios gerenciais
        </Link>
      </header>
      <PainelIncorporado painel="simt-visao-geral" titulo="Painel de indicadores: visão geral" />
    </div>
  );
}
