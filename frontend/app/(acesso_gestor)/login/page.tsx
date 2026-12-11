import type { Metadata } from "next";
import { FormularioLogin } from "./formulario";

export const metadata: Metadata = {
  title: "Entrar",
};

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-black">
      <header className="flex h-16 items-center bg-primary px-4 sm:px-6">
        <img
          src="/governo-mato-grosso.png"
          alt="Governo de Mato Grosso"
          width={148}
          height={40}
          className="h-10 w-auto max-w-[148px]"
        />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-6 sm:px-6 sm:py-8">
        <FormularioLogin />
      </main>
    </div>
  );
}
