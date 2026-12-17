import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Conversa | Saúde Integrada MT" };

// O chat é um Streamlit servido no mesmo host, em /chat/ (rewrite do Next).
// Se ele estiver fora do ar, o resto do portal continua e esta página só avisa.
async function ChatNoAr() {
  await connection();
  const base = process.env.CHAT_API_URL;
  let noAr = false;
  if (base) {
    try {
      const resposta = await fetch(`${base}/chat/_stcore/health`, {
        cache: "no-store",
        signal: AbortSignal.timeout(2_000),
      });
      noAr = resposta.ok;
    } catch {
      // Sem resposta: mostra o aviso abaixo.
    }
  }
  if (!noAr)
    return (
      <p role="alert" className="rounded-control border border-error p-4">
        A conversa está indisponível agora. Tente de novo em alguns minutos ou
        use o{" "}
        <Link href="/atendimento" className="underline">
          atendimento guiado
        </Link>
        .
      </p>
    );
  return (
    <iframe
      src="/chat/?embed=true"
      title="Conversa com o assistente"
      className="min-h-72 w-full flex-1 rounded-control border border-black/10"
    />
  );
}

export default function PaginaConversa() {
  return (
    <div className="flex h-dvh min-h-[34rem] flex-col bg-paper">
      <header className="flex min-h-16 flex-wrap items-center gap-4 bg-primary px-6 py-2 text-white">
        <Link href="/" aria-label="Início">
          <Image
            src="/gov_logos/_logo_govmt_horizontal.png"
            width={94}
            height={40}
            alt="Governo de Mato Grosso"
            className="h-10 w-auto"
          />
        </Link>
        <nav
          aria-label="Portal"
          className="flex flex-wrap items-center gap-2 text-sm"
        >
          <Link
            href="/"
            className="rounded-control px-2 py-2 hover:bg-white/15"
          >
            Início
          </Link>
          <Link
            href="/atendimento/conversa"
            aria-current="page"
            className="rounded-control bg-white/15 px-2 py-2"
          >
            Conversa
          </Link>
          <Link
            href="/atendimento"
            className="rounded-control px-2 py-2 hover:bg-white/15"
          >
            Atendimento guiado
          </Link>
        </nav>
        <Link
          href="/login"
          className="ml-auto rounded-control px-2 py-2 text-sm hover:bg-white/15"
        >
          Entrar
        </Link>
      </header>

      <main className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-4 p-4">
        <h1 className="text-2xl">Conversa</h1>
        <Suspense
          fallback={<p className="text-muted">Abrindo a conversa...</p>}
        >
          <ChatNoAr />
        </Suspense>
      </main>
    </div>
  );
}
