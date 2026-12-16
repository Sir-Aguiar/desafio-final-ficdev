import type { Metadata } from "next";
import { MenuGestor } from "@/components/gestor/MenuGestor";
import { Canal } from "./canal";

export const metadata: Metadata = { title: "WhatsApp | Saúde Integrada MT" };

export default function PaginaWhatsApp() {
  return (
    <div className="min-h-dvh bg-canvas">
      <MenuGestor ativo="whatsapp" />
      <main className="mx-auto max-w-3xl px-6 py-8">
        <section
          aria-labelledby="titulo-whatsapp"
          className="flex w-full max-w-2xl flex-col gap-6"
        >
          <header className="space-y-2">
            <h1 id="titulo-whatsapp" className="text-2xl">
              WhatsApp
            </h1>
            <p className="text-muted">
              Conecte o número configurado e sincronize o encaminhamento do
              webhook pelo Biano.
            </p>
          </header>
          <div className="rounded-control bg-paper p-6 shadow-sm">
            <Canal />
          </div>
        </section>
      </main>
    </div>
  );
}
