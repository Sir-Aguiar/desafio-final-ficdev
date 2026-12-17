"use client";

import Image from "next/image";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { acao, principal } from "../etapas";
import {
  ENCERRADO,
  expirou,
  gravar,
  ler,
  limpar,
  type Mensagem,
} from "./guardado";

type Pendente = { id: string; texto: string };

const AVISO_INICIAL =
  'Converse com suas palavras, como no WhatsApp. Sou um assistente virtual em protótipo: use somente dados fictícios. Para entender mensagens curtas que não reconheço, uso um serviço externo de IA (OpenAI): ele recebe só esse texto, sem e-mails nem números longos. Perguntas sobre serviços também vão a ele, com trechos de documentos públicos. Para fazer uma denúncia, diga "denúncia": aí o relato não vai à IA. Em emergência, ligue 192 (saúde) ou 190 (polícia). Envie "menu" para ver as opções.';

export default function ConversaWeb() {
  const [sessao, setSessao] = useState("");
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [texto, setTexto] = useState("");
  const [pendente, setPendente] = useState<Pendente>();
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [pronto, setPronto] = useState(false);
  const emEnvio = useRef(false);
  const ultimaEm = useRef(0);
  const lista = useRef<HTMLDivElement>(null);

  // Reabre a conversa da aba se a coleta ainda vale (menos de 10 minutos).
  useEffect(() => {
    let ativo = true;
    async function abrir() {
      const guardado = ler(sessionStorage);
      if (!guardado) {
        if (ativo) iniciar();
        return;
      }
      const vencida = expirou(guardado);
      let vale = !vencida;
      if (vale) {
        try {
          const resposta = await fetch(
            `/api/conversa/estado?sessao=${guardado.sessao}`,
          );
          if (resposta.ok) {
            const { ativa } = (await resposta.json()) as { ativa: boolean };
            // Sem coleta aberta, o histórico só mostra o que já foi dito.
            vale = ativa || guardado.mensagens.length > 0;
          }
        } catch {
          // Servidor fora: mantém o que está na tela.
        }
      }
      if (!ativo) return;
      if (vale) {
        setSessao(guardado.sessao);
        setMensagens(guardado.mensagens);
        ultimaEm.current = guardado.ultimaEm;
        setPronto(true);
      } else {
        iniciar(
          [{ id: crypto.randomUUID(), autor: "robo", texto: ENCERRADO }],
          guardado.sessao,
        );
      }
    }
    void abrir();
    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    if (lista.current) lista.current.scrollTop = lista.current.scrollHeight;
  }, [mensagens.length, ocupado]);

  // A coleta expira, mas o mesmo protocolo pode receber complemento nesta aba.
  function iniciar(inicial: Mensagem[] = [], origem?: string) {
    const nova = origem ?? crypto.randomUUID();
    setSessao(nova);
    setMensagens(inicial);
    setPendente(undefined);
    ultimaEm.current = Date.now();
    if (origem)
      gravar(sessionStorage, {
        sessao: nova,
        mensagens: inicial,
        ultimaEm: ultimaEm.current,
      });
    else limpar(sessionStorage);
    setPronto(true);
    return nova;
  }

  function descartar(id: string) {
    // O servidor também descarta sozinho em 10 minutos.
    void fetch("/api/conversa/apagar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessao: id }),
    }).catch(() => undefined);
  }

  function guardar(id: string, itens: Mensagem[]) {
    ultimaEm.current = Date.now();
    gravar(sessionStorage, {
      sessao: id,
      mensagens: itens,
      ultimaEm: ultimaEm.current,
    });
  }

  async function transmitir(turno: Pendente, id: string, atuais: Mensagem[]) {
    if (emEnvio.current) return;
    emEnvio.current = true;
    setOcupado(true);
    setErro("");
    try {
      const retorno = await fetch("/api/conversa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessao: id,
          mensagem: turno.id,
          texto: turno.texto,
        }),
      });
      const corpo = (await retorno.json()) as {
        resposta?: string;
        minuta?: boolean;
        mensagem?: string;
      };
      if (!retorno.ok || !corpo.resposta) {
        setErro(
          corpo.mensagem || "Sua mensagem continua aqui. Tente enviar de novo.",
        );
        // Entrada recusada não adianta reenviar igual.
        if (retorno.status === 400) setPendente(undefined);
        return;
      }
      const novas: Mensagem[] = [
        ...atuais,
        { id: turno.id, autor: "cidadao", texto: turno.texto },
        {
          id: crypto.randomUUID(),
          autor: "robo",
          texto: corpo.resposta,
          minuta: corpo.minuta && /MT-[0-9A-Z]+/.test(corpo.resposta),
        },
      ];
      setMensagens(novas);
      guardar(id, novas);
      setPendente(undefined);
      setTexto("");
    } catch {
      setErro("Sua mensagem continua aqui. Tente enviar de novo.");
    } finally {
      setOcupado(false);
      emEnvio.current = false;
    }
  }

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const mensagem = texto.trim();
    if (!mensagem || ocupado) return;
    // Repetir o texto de uma tentativa que falhou reaproveita o mesmo id.
    if (pendente?.texto === mensagem) {
      void transmitir(pendente, sessao, mensagens);
      return;
    }
    let id = sessao;
    let atuais = mensagens;
    // Mais de 10 minutos parado: a coleta foi descartada; recomeça com o aviso.
    if (mensagens.length && Date.now() - ultimaEm.current > 10 * 60 * 1000) {
      atuais = [{ id: crypto.randomUUID(), autor: "robo", texto: ENCERRADO }];
      id = iniciar(atuais, sessao);
    }
    const turno = { id: crypto.randomUUID(), texto: mensagem };
    setPendente(turno);
    void transmitir(turno, id, atuais);
  }

  function apagar() {
    descartar(sessao);
    iniciar();
    setTexto("");
    setErro("");
  }

  async function baixarMinuta() {
    try {
      const resposta = await fetch(`/api/conversa/minuta?sessao=${sessao}`);
      if (!resposta.ok) throw new Error();
      const url = URL.createObjectURL(await resposta.blob());
      const ancora = document.createElement("a");
      ancora.href = url;
      ancora.download = "minuta.pdf";
      ancora.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch {
      setErro(
        "A minuta não está mais disponível. Guarde o protocolo informado.",
      );
    }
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

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
        <header className="space-y-2">
          <h1 className="text-2xl">Conversa</h1>
          <p className="text-sm text-muted">{AVISO_INICIAL}</p>
          <p className="text-sm">
            Para acompanhar, envie “consultar” e o protocolo. Mantenha esta aba
            aberta para responder a pedidos de complemento. Apagar a conversa
            encerra esse acesso.
          </p>
        </header>

        <div
          ref={lista}
          role="log"
          aria-label="Mensagens"
          aria-live="polite"
          className="flex max-h-[520px] min-h-48 flex-1 flex-col gap-4 overflow-y-auto pr-1"
        >
          {mensagens.map((m) => (
            <div key={m.id} className="flex flex-col gap-2">
              {/* Sempre como texto: nunca interpretado como HTML. */}
              <p
                className={`max-w-2xl whitespace-pre-wrap wrap-break-word ${
                  m.autor === "cidadao" ? "self-end text-right" : ""
                }`}
              >
                {m.texto}
              </p>
              {m.minuta && (
                <button
                  type="button"
                  className={`${acao} self-start`}
                  onClick={() => void baixarMinuta()}
                >
                  Baixar minuta
                </button>
              )}
            </div>
          ))}
          {ocupado && (
            <p role="status" className="text-muted">
              Digitando...
            </p>
          )}
        </div>

        {erro && (
          <div
            role="alert"
            className="rounded-control border border-error bg-error/5 p-4"
          >
            <p className="font-medium text-error">
              Não foi possível concluir o envio
            </p>
            <p>{erro}</p>
          </div>
        )}

        <form onSubmit={enviar} className="flex items-end gap-4">
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
            Mensagem
            <textarea
              value={texto}
              onChange={(event) => setTexto(event.target.value)}
              maxLength={4000}
              rows={2}
              required
              disabled={ocupado || !pronto}
              aria-invalid={!!erro}
              className="border-b border-black/35 px-0 text-base focus:border-primary focus:outline-none aria-invalid:border-error"
            />
          </label>
          <button
            type="submit"
            className={principal}
            disabled={ocupado || !pronto || !texto.trim()}
          >
            {ocupado ? "Enviando…" : "Enviar"}
          </button>
        </form>

        <div className="flex flex-wrap gap-2 border-t border-black/10 pt-2">
          <button
            type="button"
            className={acao}
            disabled={ocupado || !pronto}
            onClick={apagar}
          >
            Apagar esta conversa
          </button>
        </div>
      </main>
    </div>
  );
}
