import Alert from "@mui/material/Alert";
import Image from "next/image";
import Link from "next/link";
import { gruposDeServicos, passosDoAtendimento } from "./servicos";

// Rotas do cidadão ainda não implementadas (chatbot e acompanhamento, do Felipe).
// Confirmar os caminhos com ele antes de integrar.
const ROTA_ATENDIMENTO = "/atendimento";
const ROTA_ACOMPANHAMENTO = "/acompanhamento";
const PORTAL_SES = "https://www.saude.mt.gov.br/";

const foco =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const botaoContido = `inline-flex h-9 items-center justify-center rounded-control bg-primary px-4 text-[15px] font-medium text-white hover:bg-primary-dark ${foco}`;

const botaoContorno = `inline-flex h-9 items-center justify-center rounded-control border border-primary bg-paper px-4 text-[15px] font-medium text-primary hover:bg-canvas ${foco}`;

const botaoTexto = `inline-flex h-9 items-center self-start rounded-control px-2 text-[15px] font-medium text-primary hover:bg-primary/4 ${foco}`;

export default function PaginaInicial() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-black">
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 bg-primary px-4 sm:px-6">
        <Link
          href="/"
          aria-label="Governo de Mato Grosso: ir para a página inicial"
          className="shrink-0 rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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
        <Link
          href="/login"
          className="inline-flex h-9 items-center rounded-control px-3 text-[15px] font-medium whitespace-nowrap text-white hover:bg-white/16 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Área do servidor
        </Link>
      </header>

      <main className="flex flex-1 flex-col">
        <section
          aria-labelledby="titulo-inicio"
          className="border-b border-black/12 bg-paper"
        >
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-12 sm:px-8">
            <div className="flex max-w-2xl flex-col gap-2">
              <p className="text-xs font-medium tracking-wide text-muted uppercase">
                Secretaria de Estado de Saúde de Mato Grosso
              </p>
              <h1 id="titulo-inicio" className="text-2xl leading-8">
                Saúde Integrada MT
              </h1>
              <p className="text-base leading-6 text-muted">
                Tire dúvidas sobre os serviços da SES-MT, confira se seus
                documentos estão completos e acompanhe suas solicitações em um
                só lugar.
              </p>
            </div>
            <div className="flex flex-col gap-4 sm:flex-row">
              <Link href={ROTA_ATENDIMENTO} className={botaoContido}>
                Iniciar atendimento
              </Link>
              <Link href={ROTA_ACOMPANHAMENTO} className={botaoContorno}>
                Acompanhar protocolo
              </Link>
            </div>
          </div>
        </section>

        <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-4 py-12 sm:px-8">
          <section aria-labelledby="titulo-servicos" className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h2 id="titulo-servicos" className="text-xl leading-7 font-medium">
                Serviços
              </h2>
              <p className="text-base leading-6 text-muted">
                Escolha o assunto para receber orientação no atendimento.
              </p>
            </div>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {gruposDeServicos.map((grupo) => (
                <li
                  key={grupo.slug}
                  className="flex flex-col gap-4 rounded-control bg-paper p-6 shadow-sm"
                >
                  <div className="flex flex-col gap-2">
                    <h3 className="text-base leading-6 font-medium">
                      {grupo.titulo}
                    </h3>
                    <p className="text-base leading-6 text-muted">
                      {grupo.descricao}
                    </p>
                  </div>
                  <ul className="flex flex-1 flex-col gap-1 text-sm leading-5">
                    {grupo.itens.map((item) => (
                      <li key={item} className="flex gap-2">
                        <span aria-hidden="true" className="text-primary">
                          •
                        </span>
                        {item}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={`${ROTA_ATENDIMENTO}?servico=${grupo.slug}`}
                    className={botaoTexto}
                  >
                    Perguntar no atendimento
                    <span className="sr-only"> sobre {grupo.titulo}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="titulo-passos" className="flex flex-col gap-6">
            <h2 id="titulo-passos" className="text-xl leading-7 font-medium">
              Como funciona
            </h2>
            <ol className="grid grid-cols-1 gap-4 md:grid-cols-4">
              {passosDoAtendimento.map((passo, indice) => (
                <li key={passo.titulo} className="flex gap-4 md:flex-col md:gap-2">
                  <span
                    aria-hidden="true"
                    className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-medium text-white"
                  >
                    {indice + 1}
                  </span>
                  <div className="flex flex-col gap-1">
                    <h3 className="text-base leading-6 font-medium">
                      {passo.titulo}
                    </h3>
                    <p className="text-sm leading-5 text-muted">
                      {passo.descricao}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <Alert severity="info">
            Este serviço oferece orientação administrativa e não substitui
            atendimento médico. Em caso de emergência, ligue 192 (SAMU).
          </Alert>
        </div>
      </main>

      <footer className="border-t border-black/12 bg-paper">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-6 text-sm leading-5 text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <a
            href={PORTAL_SES}
            target="_blank"
            rel="noopener noreferrer"
            className={`self-start rounded-control font-medium text-primary underline-offset-4 hover:underline ${foco}`}
          >
            Portal da Secretaria de Estado de Saúde de Mato Grosso
            <span className="sr-only"> (abre em nova aba)</span>
          </a>
        </div>
      </footer>
    </div>
  );
}
