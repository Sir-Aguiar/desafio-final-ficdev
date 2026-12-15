"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Pagination from "@mui/material/Pagination";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { RHFTextField } from "@/components/rhf";
import {
  listarServicos,
  mensagemDaFalha,
  type ConsultaServicos,
  type PaginaServicos,
} from "./acesso";
import { FiltroModal } from "./modal/filtro";
import { filtroInicial, type FiltroForm } from "./schemas/filtro";
import { pesquisaSchema, type PesquisaForm } from "./schemas/pesquisa";

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
});

const rotulos = {
  codigo: "Código",
  nome: "Nome",
  criadoEm: "Data de cadastro",
} as const;

function resumo(filtro: FiltroForm) {
  const situacao =
    filtro.ativo === "true" ? "Ativos" : filtro.ativo === "false" ? "Inativos" : "Todos";
  const sentido = filtro.order === "asc" ? "crescente" : "decrescente";
  return `${situacao} · ${rotulos[filtro.sort]} · ${sentido}`;
}

function quando(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor;
  return dataHora.format(data);
}

export function ListaServicos() {
  const [consulta, setConsulta] = useState<ConsultaServicos>({
    search: "",
    page: 1,
    ...filtroInicial,
  });
  const [pagina, setPagina] = useState<PaginaServicos | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [filtroAberto, setFiltroAberto] = useState(false);
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<PesquisaForm>({
    resolver: zodResolver(pesquisaSchema),
    defaultValues: { search: "" },
    reValidateMode: "onChange",
  });

  useEffect(() => {
    const pedido = { cancelado: false };
    listarServicos(consulta)
      .then((resultado) => {
        if (!pedido.cancelado) {
          setPagina(resultado);
          setErro("");
        }
      })
      .catch((error: unknown) => {
        if (!pedido.cancelado) setErro(mensagemDaFalha(error).message);
      })
      .finally(() => {
        if (!pedido.cancelado) setCarregando(false);
      });
    return () => {
      pedido.cancelado = true;
    };
  }, [consulta]);

  function pesquisar(dados: PesquisaForm) {
    setCarregando(true);
    setConsulta((atual) => ({ ...atual, search: dados.search, page: 1 }));
  }

  function aplicarFiltro(valores: FiltroForm) {
    setCarregando(true);
    setConsulta((atual) => ({ ...atual, ...valores, page: 1 }));
  }

  function irParaPagina(page: number) {
    setCarregando(true);
    setConsulta((atual) => ({ ...atual, page }));
  }

  const inicio = pagina && pagina.total > 0 ? (pagina.page - 1) * pagina.limit + 1 : 0;
  const fim = pagina ? Math.min(pagina.page * pagina.limit, pagina.total) : 0;

  return (
    <div className="flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl leading-8">Consultar serviços</h1>
        <p className="text-base leading-6 text-muted">
          Pesquise o catálogo da SES-MT e refine a situação e a ordem.
        </p>
      </header>

      <form
        className="flex flex-col gap-4 sm:flex-row sm:items-start"
        onSubmit={handleSubmit(pesquisar)}
        noValidate
      >
        <RHFTextField
          control={control}
          name="search"
          label="Pesquisar"
          errors={errors}
          helperText="Código, nome ou descrição. Deixe vazio para ver todos."
          disabled={carregando}
        />
        <div className="flex shrink-0 flex-wrap gap-4 sm:pt-2">
          <Button
            type="button"
            variant="outlined"
            disabled={carregando}
            onClick={() => setFiltroAberto(true)}
          >
            Filtrar
          </Button>
          <Button type="submit" variant="contained" loading={carregando}>
            Pesquisar
          </Button>
        </div>
      </form>

      <p className="text-sm leading-5 text-muted">{resumo(consulta)}</p>

      {erro ? <Alert severity="error">{erro}</Alert> : null}
      {carregando && !pagina ? <p className="text-base">Carregando serviços.</p> : null}

      {pagina && pagina.data.length === 0 ? (
        <p className="text-base">Nenhum serviço encontrado.</p>
      ) : null}

      {pagina && pagina.data.length > 0 ? (
        <div className="overflow-x-auto rounded-control bg-paper shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <caption className="sr-only">Serviços do catálogo</caption>
            <thead>
              <tr className="border-b border-black/12 text-sm text-muted">
                <th scope="col" className="px-4 py-3 font-medium">Código</th>
                <th scope="col" className="px-4 py-3 font-medium">Nome</th>
                <th scope="col" className="px-4 py-3 font-medium">Descrição</th>
                <th scope="col" className="px-4 py-3 font-medium">Situação</th>
                <th scope="col" className="px-4 py-3 font-medium">Atualizado</th>
                <th scope="col" className="px-4 py-3 font-medium">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pagina.data.map((servico) => (
                <tr key={servico.id} className="border-b border-black/12 last:border-b-0">
                  <td className="px-4 py-3 align-top">{servico.codigo}</td>
                  <td className="px-4 py-3 align-top">{servico.nome}</td>
                  <td className="max-w-md px-4 py-3 align-top">{servico.descricao}</td>
                  <td className="px-4 py-3 align-top">
                    {servico.ativo ? "Ativo" : "Inativo"}
                  </td>
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    {quando(servico.atualizadoEm)}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <Link
                      href={`/servicos/${servico.id}`}
                      className="font-medium text-primary"
                    >
                      Abrir
                    </Link>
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
              ? "1 serviço"
              : pagina.total === 0
                ? "0 serviços"
                : `${inicio}–${fim} de ${pagina.total} serviços`}
          </p>
          <Pagination
            count={pagina.totalPages}
            page={Math.min(consulta.page, pagina.totalPages)}
            onChange={(_, page) => irParaPagina(page)}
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

      {filtroAberto ? (
        <FiltroModal
          valores={consulta}
          onClose={() => setFiltroAberto(false)}
          onAplicar={aplicarFiltro}
        />
      ) : null}
    </div>
  );
}
