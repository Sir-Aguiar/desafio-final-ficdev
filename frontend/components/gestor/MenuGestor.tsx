import Image from "next/image";
import Link from "next/link";
import { BotaoSair } from "./BotaoSair";

// Itens da área do gestor. Quando a tela de um item existir, marque `pronto: true`
// para ele virar link. A ordem segue a barra do acervo.
export const itensDoMenu = [
  {
    chave: "solicitacoes",
    rotulo: "Solicitações",
    href: "/solicitacoes",
    pronto: false,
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
    pronto: false,
  },
  { chave: "servicos", rotulo: "Serviços", href: "/servicos", pronto: true },
  { chave: "acervo", rotulo: "Acervo", href: "/acervo", pronto: true },
  { chave: "auditoria", rotulo: "Auditoria", href: "/auditoria", pronto: true },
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
export function MenuGestor({ ativo }: { ativo: ChaveDoMenu }) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-4 bg-primary px-4 text-white">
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
        className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-2"
      >
        {itensDoMenu.map((destino) => {
          if (destino.chave === ativo) {
            return (
              <Link
                key={destino.chave}
                href={destino.href}
                aria-current="page"
                className={`${item} bg-white/16 ${foco}`}
              >
                {destino.rotulo}
              </Link>
            );
          }
          if (destino.pronto) {
            return (
              <Link
                key={destino.chave}
                href={destino.href}
                className={`${item} hover:bg-white/8 ${foco}`}
              >
                {destino.rotulo}
              </Link>
            );
          }
          return (
            <span key={destino.chave} className={item}>
              {destino.rotulo}
            </span>
          );
        })}
      </nav>
      <BotaoSair />
    </header>
  );
}
