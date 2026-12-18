"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Diagrama } from "@/components/replay/Diagrama";
import { espessura, formatarCusto, pocosDados } from "@/components/replay/fluxo";
import { DESFECHOS, type Catalogo, type FiltrosMapa, type Mapa } from "@/components/replay/tipos";
import { obterCatalogo, obterMapa } from "./acesso";

const campo = "rounded-control border border-black/40 bg-paper px-2 py-1.5 text-sm";

export function MapaAcumulado() {
  const [f, setF] = useState<FiltrosMapa>({ meses: 12, canal: "", desfecho: "" });
  const [mapa, setMapa] = useState<Mapa | null>(null);
  const [indisponivel, setIndisponivel] = useState(false);
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let vivo = true;
    Promise.all([obterMapa(f), obterCatalogo()])
      .then(([m, c]) => { if (vivo) { setMapa(m); setIndisponivel(m === null); setCatalogo(c); setErro(false); } })
      .catch(() => { if (vivo) setErro(true); });
    return () => { vivo = false; };
  }, [f]);

  const poucos = mapa ? pocosDados(mapa.atendimentos) : false;
  const maxNo = Math.max(0, ...(mapa?.nos.map((n) => n.passagens) ?? []));
  const maxLig = Math.max(0, ...(mapa?.ligacoes.map((l) => l.passagens) ?? []));
  const nos = new Map(mapa?.nos.map((n) => [n.no, n.passagens]));
  const ligs = new Map(mapa?.ligacoes.map((l) => [`${l.de}>${l.para}`, l.passagens]));

  return (
    <section className="flex w-full max-w-7xl flex-col gap-4">
      <Link href="/replay" className="text-sm underline">Voltar à lista</Link>
      <h1 className="text-2xl font-medium">Mapa acumulado</h1>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => e.preventDefault()}>
        <label className="flex flex-col text-sm">Período
          <select className={campo} value={f.meses} onChange={(e) => setF({ ...f, meses: Number(e.target.value) })}>
            {[1, 3, 6, 12].map((m) => <option key={m} value={m}>Últimos {m} {m === 1 ? "mês" : "meses"}</option>)}
          </select></label>
        <label className="flex flex-col text-sm">Canal
          <select className={campo} value={f.canal} onChange={(e) => setF({ ...f, canal: e.target.value as FiltrosMapa["canal"] })}>
            <option value="">Todos</option><option value="WEB">Web</option><option value="WHATSAPP">WhatsApp</option>
          </select></label>
        <label className="flex flex-col text-sm">Desfecho
          <select className={campo} value={f.desfecho} onChange={(e) => setF({ ...f, desfecho: e.target.value as FiltrosMapa["desfecho"] })}>
            <option value="">Todos</option>
            {DESFECHOS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select></label>
      </form>
      {erro && <p role="alert">Não foi possível carregar o mapa. Tente de novo.</p>}
      {indisponivel && <p role="status" className="rounded-control bg-paper p-4">Mapa ainda não disponível.</p>}
      {!mapa && !erro && !indisponivel && <p role="status">Carregando…</p>}
      {mapa && poucos && <p role="status" className="rounded-control bg-paper p-4">Poucos dados para este filtro.</p>}
      {mapa && catalogo && !poucos && (
        <>
          <p className="text-sm">
            {mapa.atendimentos} atendimentos · {mapa.tokens} tokens · {formatarCusto(mapa.custo)}. Espessura proporcional às passagens.
          </p>
          <Diagrama catalogo={catalogo} canal={f.canal}
            titulo="Mapa acumulado: passagens por nó e ligação"
            no={(id) => {
              const p = nos.get(id);
              return p ? { estado: p / Math.max(maxNo, 1) > 0.66 ? "ativo" : "percorrido", extra: `${p} passagens` } : { estado: "nao" };
            }}
            ligacao={(k) => {
              const p = ligs.get(k);
              return p ? { estado: "percorrido", espessura: espessura(p, maxLig), extra: String(p) } : { estado: "nao" };
            }} />
          <table className="bg-paper text-left text-sm">
            <caption className="py-2 text-left font-medium">Passagens por nó (alternativa textual)</caption>
            <thead><tr><th scope="col" className="px-3 py-1">Nó</th><th scope="col" className="px-3 py-1">Passagens</th></tr></thead>
            <tbody>
              {[...mapa.nos].sort((a, b) => b.passagens - a.passagens).map((n) => (
                <tr key={n.no}><td className="px-3 py-1">{n.no}</td><td className="px-3 py-1">{n.passagens}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
