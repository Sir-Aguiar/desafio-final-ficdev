import type { Metadata } from "next";
import { PainelIncorporado } from "@/components/gestor/PainelIncorporado";
import { ListaDeInformativos } from "./lista";

export const metadata: Metadata = {
  title: "Informativos",
};

export default function InformativosPage() {
  return (
    <div className="flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl leading-8">Informativos</h1>
        <p className="text-base leading-6 text-muted">
          Orientações e comunicados institucionais usados no atendimento. Cada
          item aponta para o documento do acervo que serve de fonte. Os gráficos
          abaixo mostram as orientações prestadas, sem abertura de processo.
        </p>
      </header>
      <PainelIncorporado
        painel="simt-orientacoes"
        titulo="Indicadores de orientações"
      />
      <ListaDeInformativos />
    </div>
  );
}
