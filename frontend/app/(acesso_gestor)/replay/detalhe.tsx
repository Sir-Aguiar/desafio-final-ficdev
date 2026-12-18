"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Player } from "@/components/replay/Player";
import { formatarCusto, formatarHora } from "@/components/replay/fluxo";
import type { Catalogo, Detalhe } from "@/components/replay/tipos";
import { obterCatalogo, obterDetalhe } from "./acesso";

type Carga =
  | { tipo: "carregando" } | { tipo: "erro" } | { tipo: "nao-encontrado" }
  | { tipo: "pronto"; detalhe: Detalhe; catalogo: Catalogo | null };

export function DetalheDoAtendimento({ atendimentoRef }: { atendimentoRef: string }) {
  const [carga, setCarga] = useState<Carga>({ tipo: "carregando" });

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const detalhe = await obterDetalhe(atendimentoRef);
        if (!detalhe) return vivo && setCarga({ tipo: "nao-encontrado" });
        const catalogo = detalhe.estado === "COM_TRILHA" ? await obterCatalogo(detalhe.versaoFluxo) : null;
        if (vivo) setCarga({ tipo: "pronto", detalhe, catalogo });
      } catch {
        // Sessão expirada já redirecionou; a tela não guarda dados.
        if (vivo) setCarga({ tipo: "erro" });
      }
    })();
    return () => { vivo = false; };
  }, [atendimentoRef]);

  return (
    <section className="flex w-full max-w-7xl flex-col gap-4">
      <Link href="/replay" className="text-sm underline">Voltar à lista</Link>
      <h1 className="text-2xl font-medium">Replay do atendimento {atendimentoRef}</h1>
      {carga.tipo === "carregando" && <p role="status">Carregando…</p>}
      {carga.tipo === "erro" && <p role="alert">Não foi possível carregar o replay. Tente de novo.</p>}
      {carga.tipo === "nao-encontrado" && <p role="alert">Atendimento não encontrado.</p>}
      {carga.tipo === "pronto" && <Corpo detalhe={carga.detalhe} catalogo={carga.catalogo} />}
    </section>
  );
}

function Corpo({ detalhe, catalogo }: { detalhe: Detalhe; catalogo: Catalogo | null }) {
  if (detalhe.estado === "SIGILO") {
    return <p role="status" className="rounded-control bg-paper p-4">Sem trilha por sigilo.</p>;
  }
  if (detalhe.estado === "SEM_TRILHA" || !catalogo) {
    return <p role="status" className="rounded-control bg-paper p-4">Sem trilha: este atendimento é anterior ao registro de passos.</p>;
  }
  return (
    <>
      <p className="text-sm">
        Canal {detalhe.canal === "WEB" ? "Web" : "WhatsApp"} · início {formatarHora(detalhe.inicio)}
        {detalhe.emAndamento ? " · em andamento" : ""}
        {detalhe.resumo && ` · ${detalhe.resumo.tokens} tokens · ${formatarCusto(detalhe.resumo.custo)}`}
        {detalhe.protocolo && (
          <> · <Link className="underline" href={`/manifestacoes/${detalhe.protocolo.id}`}>Protocolo {detalhe.protocolo.rotulo}</Link></>
        )}
      </p>
      <Player detalhe={detalhe} catalogo={catalogo} />
    </>
  );
}
