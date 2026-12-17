import Image from "next/image";
import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioLogin } from "./formulario";

export const metadata: Metadata = {
  title: "Entrar",
};

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-black">
      <header className="flex h-16 items-center bg-primary px-4 sm:px-6">
        <Image
          src="/gov_logos/_logo_govmt_horizontal.png"
          alt="Governo de Mato Grosso"
          width={94}
          height={40}
          className="h-10 w-auto max-w-full"
        />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-6 sm:px-6 sm:py-8">
        <Suspense fallback={<p role="status">Carregando formulário…</p>}>
          <FormularioLogin />
        </Suspense>
      </main>
    </div>
  );
}
