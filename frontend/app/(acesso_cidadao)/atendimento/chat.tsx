"use client";

import Image from "next/image";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { Resposta } from "@/app/api/atendimento/resposta";
import { gruposDeServicos } from "../servicos";
import {
  acao,
  etapaAtual,
  type Evento,
  FormularioEtapa,
  principal,
  ResumoTriagem,
} from "./etapas";

type Mensagem = { id: string; pergunta: string; resposta: Resposta };
type Conversa = {
  id: string;
  titulo: string;
  anonima: boolean;
  mensagens: Mensagem[];
  tipologia?: string;
};
type Turno = {
  conversa: string;
  id: string;
  rotulo: string;
  evento: Evento;
  texto?: string;
  servico?: string;
};

function nova(anonima = false): Conversa {
  return {
    id: crypto.randomUUID(),
    titulo: anonima ? "Manifestação anônima" : "Nova conversa",
    anonima,
    mensagens: [],
  };
}

export default function Atendimento() {
  const [conversas, setConversas] = useState<Conversa[]>([]);
  const [selecionada, setSelecionada] = useState("");
  const [texto, setTexto] = useState("");
  const [pendente, setPendente] = useState<Turno>();
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const emEnvio = useRef(false);
  const lista = useRef<HTMLDivElement>(null);
  const conversa = conversas.find(({ id }) => id === selecionada);
  const ultima = conversa?.mensagens.at(-1);
  const etapa = etapaAtual(
    ultima?.resposta.desfecho,
    conversa?.anonima ?? false,
    conversa?.tipologia,
  );
  const rascunho = pendente?.conversa === selecionada ? pendente : undefined;

  useEffect(() => {
    if (lista.current) lista.current.scrollTop = lista.current.scrollHeight;
  }, [conversa?.mensagens.length, ocupado]);

  function iniciar(anonima = false, rascunhoInicial = "") {
    const entrada = nova(anonima);
    setConversas((atuais) => [entrada, ...atuais]);
    selecionar(entrada.id, rascunhoInicial);
    return entrada;
  }

  function selecionar(id: string, rascunhoInicial = "") {
    setSelecionada(id);
    setTexto(rascunhoInicial);
    setPendente(undefined);
    setErro("");
  }

  async function transmitir(alvo: Conversa, turno: Turno) {
    if (emEnvio.current) return;
    emEnvio.current = true;
    setOcupado(true);
    setPendente(turno);
    setErro("");
    try {
      const retorno = await fetch("/api/atendimento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: alvo.id,
          message_id: turno.id,
          anonymous: alvo.anonima,
          evento: turno.evento,
          ...(turno.texto ? { texto: turno.texto } : {}),
          ...(turno.servico ? { servico_codigo: turno.servico } : {}),
        }),
      });
      const resposta = (await retorno.json()) as Resposta;
      if (!retorno.ok) {
        // Devolve o texto ao campo para corrigir ou reenviar.
        setTexto((atual) => atual || turno.texto || "");
        setErro(resposta.mensagem || "Tente enviar de novo.");
        if (retorno.status === 400) setPendente(undefined);
        return;
      }
      setConversas((atuais) =>
        atuais.map((item) =>
          item.id === alvo.id
            ? {
                ...item,
                titulo: item.mensagens.length
                  ? item.titulo
                  : turno.rotulo.slice(0, 42),
                tipologia:
                  turno.evento.tipo === "MODALIDADE"
                    ? String(turno.evento.tipologia)
                    : item.tipologia,
                mensagens: [
                  ...item.mensagens,
                  { id: turno.id, pergunta: turno.rotulo, resposta },
                ],
              }
            : item,
        ),
      );
      setPendente(undefined);
    } catch {
      setTexto((atual) => atual || turno.texto || "");
      setErro("Sua mensagem continua aqui. Tente enviar de novo.");
    } finally {
      setOcupado(false);
      emEnvio.current = false;
    }
  }

  function enviar(
    evento: Evento,
    rotulo: string,
    mensagem?: string,
    alvo = conversa ?? iniciar(),
    servico?: string,
  ) {
    void transmitir(alvo, {
      conversa: alvo.id,
      id: crypto.randomUUID(),
      evento,
      rotulo,
      texto: mensagem,
      servico,
    });
  }

  function enviarTexto(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const mensagem = texto.trim();
    if (!mensagem) return;
    // O campo esvazia no envio: a pergunta já aparece na conversa.
    setTexto("");
    if (rascunho?.texto === mensagem && conversa) {
      void transmitir(conversa, rascunho);
      return;
    }
    const slug = new URLSearchParams(window.location.search).get("servico");
    const grupo = gruposDeServicos.find((item) => item.slug === slug);
    const servico =
      !conversa?.mensagens.length && grupo?.codigos.length === 1
        ? grupo.codigos[0]
        : undefined;
    const alvo = conversa ?? iniciar();
    enviar({ tipo: "ORIENTAR" }, mensagem, mensagem, alvo, servico);
  }

  return (
    <div className="flex min-h-dvh flex-col bg-paper">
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
            href="/atendimento"
            aria-current="page"
            className="rounded-control bg-white/15 px-2 py-2"
          >
            Atendimento
          </Link>
          <Link
            href="/atendimento/conversa"
            className="rounded-control px-2 py-2 hover:bg-white/15"
          >
            Conversa
          </Link>
          <a
            href="#acoes-atendimento"
            className="rounded-control px-2 py-2 hover:bg-white/15"
          >
            Acompanhar
          </a>
        </nav>
        <Link
          href="/login"
          className="ml-auto rounded-control px-2 py-2 text-sm hover:bg-white/15"
        >
          Entrar
        </Link>
      </header>

      <main className="mx-auto grid w-full max-w-[1280px] flex-1 gap-6 p-6 md:grid-cols-[280px_minmax(0,1fr)]">
        <aside aria-label="Histórico de conversas" className="space-y-3 md:p-4">
          <h2 className="text-xl font-medium">Histórico</h2>
          <button
            type="button"
            className={acao}
            disabled={ocupado}
            onClick={() => iniciar()}
          >
            Nova conversa
          </button>
          <ul className="flex flex-col gap-2">
            {conversas.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  disabled={ocupado}
                  aria-current={item.id === selecionada}
                  onClick={() => {
                    if (item.id !== selecionada) selecionar(item.id);
                  }}
                  className="w-full truncate rounded-control px-2 py-2 text-left text-sm text-muted hover:bg-primary/5 aria-[current=true]:font-medium aria-[current=true]:text-black"
                >
                  {item.titulo}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section
          aria-labelledby="titulo-atendimento"
          className="flex min-h-[600px] min-w-0 flex-col gap-6 md:px-6 md:py-4"
        >
          <header className="space-y-2">
            <h1 id="titulo-atendimento" className="text-2xl">
              Atendimento
            </h1>
            <p className="text-sm text-muted">
              Pergunte com suas palavras. A resposta usa o acervo institucional
              e não substitui um atendimento oficial.
            </p>
          </header>

          <div
            ref={lista}
            role="log"
            aria-label="Mensagens"
            className="flex max-h-[480px] min-h-48 flex-1 flex-col gap-6 overflow-y-auto pr-1"
          >
            {conversa?.mensagens.map(({ id, pergunta, resposta }) => (
              <div key={id} className="flex flex-col gap-6">
                <p className="max-w-2xl self-end wrap-break-word text-right">
                  {pergunta}
                </p>
                <p className="max-w-2xl whitespace-pre-wrap wrap-break-word">
                  {resposta.mensagem}
                </p>
                {resposta.resumo && <ResumoTriagem resumo={resposta.resumo} />}
                {!!resposta.fontes?.length && (
                  <ul className="rounded-control border border-black/15 p-4 text-sm">
                    {resposta.fontes.map(({ titulo, url }) => (
                      <li key={url}>
                        <a
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className={acao}
                        >
                          {titulo}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                {(resposta.minuta_id || resposta.registro_interno_id) && (
                  <div className="rounded-control border border-black/15 p-4 text-sm">
                    <strong>Referência interna de homologação</strong>
                    <p className="mt-2 break-all">
                      {resposta.minuta_id ?? resposta.registro_interno_id}
                    </p>
                  </div>
                )}
              </div>
            ))}
            {ocupado && rascunho && (
              <>
                <p className="max-w-2xl self-end wrap-break-word text-right">
                  {rascunho.rotulo}
                </p>
                <p role="status" className="text-muted">
                  Consultando o acervo...
                </p>
              </>
            )}
          </div>

          {erro && (
            <div
              role="alert"
              className="rounded-control border border-error bg-error/5 p-4"
            >
              <p className="font-medium text-error">
                Não foi possível concluir o atendimento
              </p>
              <p>{erro}</p>
              {rascunho && !rascunho.texto && conversa && (
                <button
                  type="button"
                  className={acao}
                  disabled={ocupado}
                  onClick={() => void transmitir(conversa, rascunho)}
                >
                  Tentar novamente
                </button>
              )}
            </div>
          )}

          {etapa ? (
            <FormularioEtapa
              key={ultima?.id}
              etapa={etapa}
              ocupado={ocupado || !!rascunho}
              enviar={(evento, rotulo) => enviar(evento, rotulo)}
            />
          ) : (
            !conversa?.anonima && (
              <form onSubmit={enviarTexto} className="flex items-end gap-4">
                <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                  Mensagem
                  <input
                    value={texto}
                    onChange={(event) => setTexto(event.target.value)}
                    maxLength={500}
                    required
                    disabled={ocupado}
                    aria-invalid={!!erro}
                    className="min-h-9 border-b border-black/35 px-0 text-base focus:border-primary focus:outline-none aria-invalid:border-error"
                  />
                </label>
                <button
                  type="submit"
                  className={principal}
                  disabled={ocupado || !texto.trim()}
                >
                  {ocupado ? "Enviando…" : "Enviar"}
                </button>
              </form>
            )
          )}

          <div
            id="acoes-atendimento"
            className="flex flex-wrap gap-2 border-t border-black/10 pt-2"
          >
            <button
              type="button"
              className={acao}
              disabled={ocupado}
              onClick={() =>
                enviar(
                  { tipo: "INICIAR_SOLICITACAO" },
                  "Solicitar medicamento CEAF",
                  undefined,
                  iniciar(),
                  "SES01",
                )
              }
            >
              Solicitar medicamento CEAF
            </button>
            <button
              type="button"
              className={acao}
              disabled={ocupado}
              onClick={() =>
                enviar(
                  { tipo: "INICIAR_MANIFESTACAO" },
                  "Registrar manifestação",
                  undefined,
                  iniciar(),
                )
              }
            >
              Registrar manifestação
            </button>
            <button
              type="button"
              className={acao}
              disabled={ocupado}
              onClick={() =>
                enviar(
                  { tipo: "INICIAR_MANIFESTACAO" },
                  "Manifestação anônima",
                  undefined,
                  iniciar(true),
                )
              }
            >
              Manifestação anônima
            </button>
            <button
              type="button"
              className={acao}
              disabled={ocupado}
              onClick={() =>
                enviar(
                  { tipo: "CONSULTAR_STATUS" },
                  "Acompanhar protocolo",
                  undefined,
                  etapa || conversa?.anonima ? iniciar() : conversa,
                )
              }
            >
              Acompanhar protocolo
            </button>
            {etapa && (
              <button
                type="button"
                className={acao}
                disabled={ocupado || !!rascunho}
                onClick={() => enviar({ tipo: "CANCELAR" }, "Encerrar coleta")}
              >
                Encerrar coleta
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
