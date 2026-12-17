import type { Metadata } from "next";
import { PainelIncorporado } from "@/components/gestor/PainelIncorporado";
import { ListaDeSolicitacoes } from "./lista";

export const metadata: Metadata = {
  title: "Solicitações",
};

export default function SolicitacoesPage() {
  return (
    <div className="flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl leading-8">Solicitações</h1>
        <p className="text-base leading-6 text-muted">
          Pedidos registrados para análise. Os gráficos abaixo são os indicadores
          do período. A lista permite buscar, filtrar por categoria e situação e
          abrir o detalhe.
        </p>
      </header>
      <PainelIncorporado
        painel="simt-solicitacoes"
        titulo="Indicadores das solicitações"
      />
      <ListaDeSolicitacoes />
    </div>
  );
}
