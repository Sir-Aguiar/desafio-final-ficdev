import type { Metadata } from "next";
import Link from "next/link";
import { PainelIncorporado } from "@/components/gestor/PainelIncorporado";

export const metadata: Metadata = {
  title: "Informativos",
};

export default function InformativosPage() {
  return (
    <div className="flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl leading-8">Informativos</h1>
          <p className="text-base leading-6 text-muted">
            Orientações prestadas no atendimento, sem abertura de processo:
            quantas foram, por serviço e canal, e quanto do atendimento foi
            resolvido só com informação. As respostas se baseiam nos documentos
            do acervo.
          </p>
        </div>
        <Link
          href="/acervo"
          className="inline-flex h-9 shrink-0 items-center justify-center self-start rounded-control border border-primary bg-paper px-4 text-[15px] font-medium text-primary hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:self-auto"
        >
          Ver acervo
        </Link>
      </header>
      <PainelIncorporado painel="simt-orientacoes" titulo="Indicadores de orientações" />
    </div>
  );
}
