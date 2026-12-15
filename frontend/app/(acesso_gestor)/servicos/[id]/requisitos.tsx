"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Pagination from "@mui/material/Pagination";
import { useEffect, useState } from "react";
import {
  listarRequisitos,
  mensagemDaFalha,
  type PaginaRequisitos,
  type Requisito,
} from "./acesso";
import { RequisitoModal } from "./modal/requisito";

const cartao =
  "flex w-full flex-col gap-4 rounded-control bg-paper p-6 shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

export function RequisitosServico({ servicoId }: { servicoId: string }) {
  const [paginaAtual, setPaginaAtual] = useState(1);
  const [pagina, setPagina] = useState<PaginaRequisitos | null>(null);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [pedido, setPedido] = useState(0);
  const [modal, setModal] = useState<Requisito | null | "novo" | "fechado">("fechado");

  useEffect(() => {
    const atual = { cancelado: false };
    listarRequisitos(servicoId, paginaAtual)
      .then((resultado) => {
        if (!atual.cancelado) {
          setPagina(resultado);
          setErro("");
        }
      })
      .catch((error: unknown) => {
        if (!atual.cancelado) setErro(mensagemDaFalha(error).message);
      })
      .finally(() => {
        if (!atual.cancelado) setCarregando(false);
      });
    return () => {
      atual.cancelado = true;
    };
  }, [servicoId, paginaAtual, pedido]);

  function recarregar(mensagem: string) {
    setSucesso(mensagem);
    setCarregando(true);
    setPedido((valor) => valor + 1);
  }

  const inicio = pagina && pagina.total > 0 ? (pagina.page - 1) * pagina.limit + 1 : 0;
  const fim = pagina ? Math.min(pagina.page * pagina.limit, pagina.total) : 0;

  return (
    <section className={cartao}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <h2 className="text-xl leading-6 font-medium">Requisitos documentais</h2>
          <p className="text-base leading-6 text-muted">
            Exigências usadas quando o processo pede complemento.
          </p>
        </div>
        <Button
          type="button"
          variant="contained"
          disabled={carregando}
          onClick={() => {
            setSucesso("");
            setModal("novo");
          }}
        >
          Cadastrar requisito
        </Button>
      </div>

      {erro ? <Alert severity="error">{erro}</Alert> : null}
      {sucesso ? <Alert severity="success">{sucesso}</Alert> : null}
      {carregando && !pagina ? <p className="text-base">Carregando requisitos.</p> : null}
      {pagina && pagina.data.length === 0 ? (
        <p className="text-base">Nenhum requisito cadastrado.</p>
      ) : null}

      {pagina && pagina.data.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <caption className="sr-only">Requisitos do serviço</caption>
            <thead>
              <tr className="border-b border-black/12 text-sm text-muted">
                <th scope="col" className="px-4 py-3 font-medium">Código</th>
                <th scope="col" className="px-4 py-3 font-medium">Nome</th>
                <th scope="col" className="px-4 py-3 font-medium">Obrigatoriedade</th>
                <th scope="col" className="px-4 py-3 font-medium">Situação</th>
                <th scope="col" className="px-4 py-3 font-medium">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pagina.data.map((requisito) => (
                <tr key={requisito.id} className="border-b border-black/12 last:border-b-0">
                  <td className="px-4 py-3 align-top">{requisito.codigo}</td>
                  <td className="px-4 py-3 align-top">{requisito.nome}</td>
                  <td className="px-4 py-3 align-top">
                    {requisito.obrigatorio ? "Obrigatório" : "Opcional"}
                  </td>
                  <td className="px-4 py-3 align-top">
                    {requisito.ativo ? "Ativo" : "Inativo"}
                  </td>
                  <td className="px-4 py-3 align-top text-right">
                    <Button
                      type="button"
                      variant="text"
                      onClick={() => {
                        setSucesso("");
                        setModal(requisito);
                      }}
                    >
                      Editar
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {pagina ? (
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">
            {pagina.total === 1
              ? "1 requisito"
              : pagina.total === 0
                ? "0 requisitos"
                : `${inicio}–${fim} de ${pagina.total} requisitos`}
          </p>
          <Pagination
            count={pagina.totalPages}
            page={Math.min(paginaAtual, pagina.totalPages)}
            onChange={(_, page) => {
              setCarregando(true);
              setPaginaAtual(page);
            }}
            color="primary"
            disabled={carregando}
            getItemAriaLabel={(type, page) => {
              if (type === "page") return `Página ${page}`;
              if (type === "next") return "Próxima página";
              if (type === "previous") return "Página anterior";
              if (type === "first") return "Primeira página";
              return "Última página";
            }}
          />
        </div>
      ) : null}

      {modal !== "fechado" ? (
        <RequisitoModal
          servicoId={servicoId}
          requisito={modal === "novo" ? null : modal}
          onClose={() => setModal("fechado")}
          onSalvo={() =>
            recarregar(modal === "novo" ? "Requisito cadastrado." : "Requisito atualizado.")
          }
        />
      ) : null}
    </section>
  );
}
