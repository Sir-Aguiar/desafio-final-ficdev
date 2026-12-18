"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BotaoSair } from "./BotaoSair";

// Itens da área do gestor. Quando a tela de um item existir, marque `pronto: true`
// para ele virar link. A ordem segue a barra do acervo.
export const itensDoMenu = [
  {
    chave: "solicitacoes",
    rotulo: "Solicitações",
    href: "/solicitacoes",
    pronto: true,
  },
  {
    chave: "manifestacoes",
    rotulo: "Manifestações",
    href: "/manifestacoes",
    pronto: true,
  },
  {
    chave: "informativos",
    rotulo: "Informativos",
    href: "/informativos",
    pronto: true,
  },
  { chave: "servicos", rotulo: "Serviços", href: "/servicos", pronto: true },
  { chave: "acervo", rotulo: "Acervo", href: "/acervo", pronto: true },
  { chave: "auditoria", rotulo: "Auditoria", href: "/auditoria", pronto: true },
  { chave: "replay", rotulo: "Replay", href: "/replay", pronto: true },
  { chave: "usuarios", rotulo: "Usuários", href: "/usuarios", pronto: true },
  { chave: "painel", rotulo: "Painel", href: "/painel", pronto: true },
  {
    chave: "whatsapp",
    rotulo: "WhatsApp",
    href: "/gestor/whatsapp",
    pronto: true,
  },
] as const;

export type ChaveDoMenu = (typeof itensDoMenu)[number]["chave"];

const item =
  "inline-flex items-center rounded-control px-3 py-2 text-sm font-medium whitespace-nowrap text-white";

const foco =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

/**
 * Barra superior da área do gestor: logo oficial e menu.
 * `ativo` indica a área da página atual e destaca o item correspondente.
 */
function ItemDoMenu({
  destino,
  ativo,
  aoEscolher,
}: {
  destino: (typeof itensDoMenu)[number];
  ativo: ChaveDoMenu;
  aoEscolher?: () => void;
}) {
  if (destino.chave === ativo) {
    return (
      <Link
        href={destino.href}
        aria-current="page"
        onClick={aoEscolher}
        className={`${item} bg-white/16 ${foco}`}
      >
        {destino.rotulo}
      </Link>
    );
  }
  if (destino.pronto) {
    return (
      <Link
        href={destino.href}
        onClick={aoEscolher}
        className={`${item} hover:bg-white/8 ${foco}`}
      >
        {destino.rotulo}
      </Link>
    );
  }
  return <span className={item}>{destino.rotulo}</span>;
}

/**
 * Barra superior da área do gestor: logo oficial e menu.
 * `ativo` indica a área da página atual e destaca o item correspondente.
 * Abaixo de `md`, os itens ficam num painel aberto pelo botão de menu.
 */
export function MenuGestor({ ativo }: { ativo: ChaveDoMenu }) {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  const [caminhoDoMenu, setCaminhoDoMenu] = useState(caminho);

  if (caminho !== caminhoDoMenu) {
    setCaminhoDoMenu(caminho);
    setAberto(false);
  }

  function fechar() {
    setAberto(false);
  }

  return (
    <header className="shrink-0 bg-primary text-white">
      <div className="flex h-16 items-center gap-4 px-4">
        <Link
          href="/painel"
          aria-label="Governo de Mato Grosso: ir para o início da área do gestor"
          className={`shrink-0 rounded-control ${foco}`}
        >
          <Image
            src="/gov_logos/_logo_govmt_horizontal.png"
            alt="Governo de Mato Grosso"
            width={94}
            height={40}
            loading="eager"
            className="h-10 w-auto"
          />
        </Link>
        <nav
          aria-label="Área do gestor"
          className="hidden min-w-0 flex-1 items-center gap-2 overflow-x-auto py-2 md:flex"
        >
          {itensDoMenu.map((destino) => (
            <ItemDoMenu key={destino.chave} destino={destino} ativo={ativo} />
          ))}
        </nav>
        <div className="ml-auto hidden md:block">
          <BotaoSair />
        </div>
        <button
          type="button"
          className={`ml-auto inline-flex h-9 w-9 items-center justify-center rounded-control hover:bg-white/8 md:hidden ${foco}`}
          aria-expanded={aberto}
          aria-controls="menu-gestor-mobile"
          aria-label={aberto ? "Fechar menu" : "Abrir menu"}
          onClick={() => setAberto((valor) => !valor)}
        >
          <span className="sr-only">{aberto ? "Fechar" : "Menu"}</span>
          {aberto ? (
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path
                d="M4 4l12 12M16 4L4 16"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path
                d="M3 5h14M3 10h14M3 15h14"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          )}
        </button>
      </div>
      <nav
        id="menu-gestor-mobile"
        aria-label="Área do gestor"
        className={`${aberto ? "flex" : "hidden"} flex-col gap-1 border-t border-white/16 px-4 py-2 md:hidden`}
      >
        {itensDoMenu.map((destino) => (
          <ItemDoMenu
            key={destino.chave}
            destino={destino}
            ativo={ativo}
            aoEscolher={fechar}
          />
        ))}
        <BotaoSair />
      </nav>
    </header>
  );
}
