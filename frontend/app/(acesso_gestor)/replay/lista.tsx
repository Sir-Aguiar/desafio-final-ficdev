"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatarHora } from "@/components/replay/fluxo";
import { DESFECHOS, FLUXOS, type FiltrosLista, type Lista } from "@/components/replay/tipos";
import { listarAtendimentos } from "./acesso";

const campo = "rounded-control border border-black/40 bg-paper px-2 py-1.5 text-sm";
const inicial: FiltrosLista = {
  inicio: "", fim: "", canal: "", fluxo: "", desfecho: "", estado: "", comFalha: false, protocolo: "", page: 1,
};

export function ListaDeAtendimentos() {
  const [f, setF] = useState<FiltrosLista>(inicial);
  const [dados, setDados] = useState<Lista | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let vivo = true;
    listarAtendimentos(f)
      .then((d) => { if (vivo) { setDados(d); setErro(false); } })
      .catch(() => { if (vivo) setErro(true); });
    return () => { vivo = false; };
  }, [f]);

  const muda = (p: Partial<FiltrosLista>) => setF((a) => ({ ...a, page: 1, ...p }));

  return (
    <section className="flex w-full max-w-6xl flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-medium">Replay de atendimento</h1>
        <Link href="/replay/mapa" className="text-sm underline">Mapa acumulado</Link>
      </div>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => e.preventDefault()}>
        <label className="flex flex-col text-sm">De
          <input type="date" className={campo} value={f.inicio} onChange={(e) => muda({ inicio: e.target.value })} /></label>
        <label className="flex flex-col text-sm">Até
          <input type="date" className={campo} value={f.fim} onChange={(e) => muda({ fim: e.target.value })} /></label>
        <label className="flex flex-col text-sm">Canal
          <select className={campo} value={f.canal} onChange={(e) => muda({ canal: e.target.value as FiltrosLista["canal"] })}>
            <option value="">Todos</option><option value="WEB">Web</option><option value="WHATSAPP">WhatsApp</option>
          </select></label>
        <label className="flex flex-col text-sm">Fluxo
          <select className={campo} value={f.fluxo} onChange={(e) => muda({ fluxo: e.target.value as FiltrosLista["fluxo"] })}>
            <option value="">Todos</option>
            {FLUXOS.map((x) => <option key={x} value={x}>{x}</option>)}
          </select></label>
        <label className="flex flex-col text-sm">Desfecho
          <select className={campo} value={f.desfecho} onChange={(e) => muda({ desfecho: e.target.value as FiltrosLista["desfecho"] })}>
            <option value="">Todos</option>
            {DESFECHOS.map((x) => <option key={x} value={x}>{x}</option>)}
          </select></label>
        <label className="flex flex-col text-sm">Trilha
          <select className={campo} value={f.estado} onChange={(e) => muda({ estado: e.target.value as FiltrosLista["estado"] })}>
            <option value="">Todas</option><option value="COM_TRILHA">Com trilha</option>
            <option value="SEM_TRILHA">Sem trilha</option><option value="SIGILO">Sigilo</option>
          </select></label>
        <label className="flex flex-col text-sm">Protocolo
          <input className={campo} value={f.protocolo} placeholder="MT-..." onChange={(e) => muda({ protocolo: e.target.value })} /></label>
        <label className="flex items-center gap-1 pb-2 text-sm">
          <input type="checkbox" checked={f.comFalha} onChange={(e) => muda({ comFalha: e.target.checked })} />
          Só com falha
        </label>
      </form>
      {erro && <p role="alert">Não foi possível carregar a lista. Tente de novo.</p>}
      {!dados && !erro && <p role="status">Carregando…</p>}
      {dados && dados.itens.length === 0 && <p role="status">Nenhum atendimento encontrado.</p>}
      {dados && dados.itens.length > 0 && (
        <table className="w-full border-collapse bg-paper text-left text-sm">
          <caption className="sr-only">Atendimentos</caption>
          <thead>
            <tr className="border-b border-black/20">
              {["Atendimento", "Canal", "Início", "Fluxo", "Desfecho", "Passos", "Falha", "Trilha"].map((h) => (
                <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dados.itens.map((i) => (
              <tr key={i.atendimentoRef} className="border-b border-black/10">
                <td className="px-3 py-2">
                  <Link className="underline" href={`/replay/${encodeURIComponent(i.atendimentoRef)}`}>{i.refCurta}</Link>
                </td>
                <td className="px-3 py-2">{i.canal === null ? "n/d" : i.canal === "WEB" ? "Web" : "WhatsApp"}</td>
                <td className="px-3 py-2">{formatarHora(i.iniciadoEm)}</td>
                {i.estado === "COM_TRILHA" ? (
                  <>
                    <td className="px-3 py-2">{i.fluxo ?? "n/d"}</td>
                    <td className="px-3 py-2">{i.desfecho ?? "n/d"}</td>
                    <td className="px-3 py-2">{i.passos}</td>
                    <td className="px-3 py-2">{i.falhas > 0 ? `⚠ ${i.falhas}` : "Não"}</td>
                    <td className="px-3 py-2">Com trilha{i.protocolo ? ` · ${i.protocolo}` : ""}</td>
                  </>
                ) : (
                  <td colSpan={5} className="px-3 py-2">
                    {i.estado === "SIGILO" ? "Sem trilha por sigilo" : `Sem trilha${i.protocolo ? ` · ${i.protocolo}` : ""}`}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {dados && dados.totalPages > 1 && (
        <div className="flex items-center gap-3 text-sm">
          <button type="button" disabled={f.page <= 1} className="underline disabled:opacity-50"
            onClick={() => setF((a) => ({ ...a, page: a.page - 1 }))}>Anterior</button>
          <span>Página {f.page} de {dados.totalPages}</span>
          <button type="button" disabled={f.page >= dados.totalPages} className="underline disabled:opacity-50"
            onClick={() => setF((a) => ({ ...a, page: a.page + 1 }))}>Próxima</button>
        </div>
      )}
    </section>
  );
}
