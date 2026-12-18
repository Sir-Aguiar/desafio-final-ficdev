"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { Diagrama, type InfoLigacao, type InfoNo } from "./Diagrama";
import { DetalheDoPasso } from "./DetalheDoPasso";
import { LinhaDoTempo } from "./LinhaDoTempo";
import { PassosGerais } from "./PassosGerais";
import {
  VELOCIDADES, caminhoCompleto, espessura, estadoNoPasso, intervaloMs, playerInicial, reduzirPlayer,
} from "./fluxo";
import type { Catalogo, Detalhe } from "./tipos";

const botao =
  "rounded-control border border-primary px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

type Visao = "passo" | "completo";
type Aba = "passos" | "geral";

/**
 * Replay visual do que já ocorreu. Não reenvia mensagem nem chama ferramenta, OpenAI ou n8n.
 * Sempre inicia pausado (inclui o caso de "reduzir movimento").
 */
export function Player({ detalhe, catalogo }: { detalhe: Detalhe; catalogo: Catalogo }) {
  const { passos } = detalhe;
  const [s, enviar] = useReducer(reduzirPlayer, passos.length, playerInicial);
  const [visao, setVisao] = useState<Visao>("passo");
  const [aba, setAba] = useState<Aba>("passos");
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!s.tocando) return;
    const t = setInterval(() => enviar({ tipo: "tick" }), intervaloMs(s.velocidade));
    return () => clearInterval(t);
  }, [s.tocando, s.velocidade]);

  const atual = passos[s.indice];
  const anuncio = atual
    ? `Passo ${s.indice + 1} de ${passos.length}: ${atual.naoRegistrado ? "não registrado" : atual.no}`
    : "";

  const estado = estadoNoPasso(passos, s.indice);
  const completo = caminhoCompleto(passos);
  const maxLig = Math.max(0, ...completo.ligacoes.values());

  const infoNo = (id: string): InfoNo => {
    if (visao === "completo") {
      const c = completo.nos.get(id);
      return c ? { estado: "percorrido", extra: `${c.vezes}x ordem ${c.ordem.join(",")}` } : { estado: "nao" };
    }
    return { estado: estado.ativos.has(id) ? "ativo" : estado.percorridos.has(id) ? "percorrido" : "nao" };
  };
  const infoLig = (k: string): InfoLigacao => {
    if (visao === "completo") {
      const v = completo.ligacoes.get(k);
      return v ? { estado: "percorrido", espessura: espessura(v, maxLig), extra: `${v}x` } : { estado: "nao" };
    }
    return { estado: estado.ligacoesAtivas.has(k) ? "ativo" : estado.ligacoesPercorridas.has(k) ? "percorrido" : "nao" };
  };

  function teclado(e: React.KeyboardEvent) {
    const alvo = e.target as HTMLElement;
    if (["SELECT", "INPUT", "BUTTON"].includes(alvo.tagName) && e.key === " ") return;
    const mapa: Record<string, () => void> = {
      " ": () => enviar({ tipo: "alternar" }),
      ArrowRight: () => enviar({ tipo: "proximo" }),
      ArrowLeft: () => enviar({ tipo: "anterior" }),
      Home: () => enviar({ tipo: "reiniciar" }),
    };
    if (mapa[e.key] && alvo.tagName !== "SELECT") { e.preventDefault(); mapa[e.key](); }
  }

  const canal = detalhe.canal;
  return (
    <div ref={raiz} onKeyDown={teclado} className="flex flex-col gap-4">
      <div role="group" aria-label="Controles do replay" className="flex flex-wrap items-center gap-2">
        <button type="button" className={botao} onClick={() => enviar({ tipo: "reiniciar" })}>Reiniciar</button>
        <button type="button" className={botao} onClick={() => enviar({ tipo: "anterior" })}>Passo anterior</button>
        <button type="button" className={botao} aria-pressed={s.tocando}
          onClick={() => enviar({ tipo: "alternar" })}>{s.tocando ? "Pausar" : "Reproduzir"}</button>
        <button type="button" className={botao} onClick={() => enviar({ tipo: "proximo" })}>Próximo passo</button>
        <label className="flex items-center gap-1 text-sm">
          Velocidade
          <select value={s.velocidade} className="rounded-control border border-black/40 px-2 py-1"
            onChange={(e) => enviar({ tipo: "velocidade", valor: Number(e.target.value) })}>
            {VELOCIDADES.map((v) => <option key={v} value={v}>{String(v).replace(".", ",")}x</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={s.loop} onChange={(e) => enviar({ tipo: "loop", ligado: e.target.checked })} />
          Loop
        </label>
        <label className="flex items-center gap-1 text-sm">
          Visão
          <select value={visao} className="rounded-control border border-black/40 px-2 py-1"
            onChange={(e) => setVisao(e.target.value as Visao)}>
            <option value="passo">Passo a passo</option>
            <option value="completo">Caminho completo</option>
          </select>
        </label>
        <span className="text-sm">Passo {passos.length ? s.indice + 1 : 0} de {passos.length}</span>
      </div>
      <p className="sr-only" aria-live="polite">{anuncio}</p>
      <p className="text-xs text-muted">
        Teclado: Espaço reproduz ou pausa, setas navegam, Home reinicia. A linha do tempo abaixo é a alternativa textual.
      </p>
      <div className="hidden xl:block">
        <Diagrama catalogo={catalogo} canal={canal} no={infoNo} ligacao={infoLig}
          titulo={`Fluxo do atendimento ${detalhe.atendimentoRef}, canal ${canal}`} />
      </div>
      <p className="text-sm xl:hidden">Em telas estreitas, use a linha do tempo no lugar do diagrama.</p>
      <div role="tablist" aria-label="Visão do atendimento" className="flex gap-2">
        {([["passos", "Passo a passo"], ["geral", "Passos gerais"]] as const).map(([k, r]) => (
          <button key={k} role="tab" type="button" aria-selected={aba === k}
            onClick={() => setAba(k)}
            className={`${botao} ${aba === k ? "bg-primary text-white hover:bg-primary-dark" : ""}`}>{r}</button>
        ))}
      </div>
      {aba === "passos" ? (
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <LinhaDoTempo passos={passos} indice={s.indice} aoEscolher={(i) => enviar({ tipo: "ir", indice: i })} />
          <DetalheDoPasso passo={atual} />
        </div>
      ) : (
        detalhe.resumo && (
          <PassosGerais resumo={detalhe.resumo.macroetapas} passos={passos}
            aoEscolher={(i) => { enviar({ tipo: "ir", indice: i }); setAba("passos"); }} />
        )
      )}
    </div>
  );
}
