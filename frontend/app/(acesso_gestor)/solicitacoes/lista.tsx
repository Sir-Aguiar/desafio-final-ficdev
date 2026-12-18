"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import MenuItem from "@mui/material/MenuItem";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SeloDeStatus } from "@/components/gestor/SeloDeStatus";
import { SeloIncompleto } from "@/components/gestor/SeloIncompleto";
import { LegendaDeStatus } from "@/components/gestor/LegendaDeStatus";
import { estiloDoEstado, rotulosDeFiltro, triagemDeStatus } from "@/components/gestor/status";
import {
  categorias,
  formatarDataHora,
  listarSolicitacoes,
  SemSessao,
  type ResumoDaSolicitacao,
} from "./acesso";

const cartao =
  "rounded-control bg-paper shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

const porPagina = 10;

function contem(valor: string, termo: string) {
  return valor.toLocaleLowerCase("pt-BR").includes(termo.toLocaleLowerCase("pt-BR"));
}

export function ListaDeSolicitacoes() {
  const router = useRouter();
  const [itens, setItens] = useState<ResumoDaSolicitacao[] | null>(null);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [situacao, setSituacao] = useState("");
  const [pagina, setPagina] = useState(0);

  useEffect(() => {
    listarSolicitacoes().then(setItens, (falha: unknown) => {
      if (falha instanceof SemSessao) router.replace("/login?sessao=invalida");
      else setErro("Não foi possível carregar as solicitações. Recarregue a página.");
    });
  }, [router]);

  if (erro) return <Alert severity="error">{erro}</Alert>;
  if (!itens) {
    return (
      <div className="w-full">
        <LinearProgress aria-label="Carregando solicitações" />
      </div>
    );
  }

  const opcoesDeCategoria = [
    ...new Set([...categorias, ...itens.map((item) => item.cenario)]),
  ];
  const termo = busca.trim();
  const filtrados = itens.filter(
    (item) =>
      (!categoria || item.cenario === categoria) &&
      (!situacao || estiloDoEstado(item.estado, item.situacao).rotulo === situacao) &&
      (!termo ||
        contem(`${item.protocolo} ${item.tipo} ${item.municipio} ${item.cenario}`, termo)),
  );
  const inicio = pagina * porPagina;
  const visiveis = filtrados.slice(inicio, inicio + porPagina);
  const ultima = Math.max(1, Math.ceil(filtrados.length / porPagina));

  return (
    <section className="flex flex-col gap-4" aria-label="Solicitações">
      <div className="flex flex-wrap gap-4" aria-label="Filtros">
        <TextField
          label="Protocolo, tipo ou município"
          value={busca}
          onChange={(event) => {
            setBusca(event.target.value);
            setPagina(0);
          }}
          sx={{ minWidth: 280, flex: "1 1 280px" }}
        />
        <TextField
          select
          label="Categoria"
          value={categoria}
          onChange={(event) => {
            setCategoria(event.target.value);
            setPagina(0);
          }}
          sx={{ minWidth: 260 }}
        >
          <MenuItem value="">Todas</MenuItem>
          {opcoesDeCategoria.map((nome) => (
            <MenuItem key={nome} value={nome}>
              {nome}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          label="Situação"
          value={situacao}
          onChange={(event) => {
            setSituacao(event.target.value);
            setPagina(0);
          }}
          sx={{ minWidth: 220 }}
        >
          <MenuItem value="">Todas</MenuItem>
          {rotulosDeFiltro.map((nome) => (
            <MenuItem key={nome} value={nome}>
              {nome}
            </MenuItem>
          ))}
        </TextField>
      </div>

      <div className={cartao}>
        <h2 className="px-4 pt-4 text-lg">Solicitações ({filtrados.length})</h2>
        <LegendaDeStatus />
        {visiveis.length === 0 ? (
          <p className="p-4 text-base text-muted">
            {itens.length === 0
              ? "Nenhuma solicitação registrada."
              : "Nenhuma solicitação com esses filtros."}
          </p>
        ) : (
          <TableContainer>
            <Table aria-label="Solicitações">
              <TableHead>
                <TableRow>
                  <TableCell>Protocolo</TableCell>
                  <TableCell>Categoria</TableCell>
                  <TableCell>Município</TableCell>
                  <TableCell>Registrado em</TableCell>
                  <TableCell>Situação</TableCell>
                  <TableCell>
                    <span className="sr-only">Ação</span>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {visiveis.map((item) => (
                  <TableRow key={item.id} hover>
                    <TableCell>{item.protocolo}</TableCell>
                    <TableCell>
                      {item.cenario}
                      {item.tipo ? (
                        <span className="block text-xs text-muted">{item.tipo}</span>
                      ) : null}
                    </TableCell>
                    <TableCell>{item.municipio || "Não informado"}</TableCell>
                    <TableCell>{formatarDataHora(item.abertoEm)}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <SeloDeStatus estilo={estiloDoEstado(item.estado, item.situacao)} />
                        {item.resultadoTriagem ? (
                          <SeloDeStatus estilo={triagemDeStatus[item.resultadoTriagem]} />
                        ) : null}
                        <SeloIncompleto informacoesIncompletas={item.informacoesIncompletas} />
                      </div>
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        component={Link}
                        href={`/manifestacoes/${item.id}?volta=solicitacoes`}
                        size="small"
                      >
                        Abrir
                        <span className="sr-only"> {item.protocolo}</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        <div className="flex items-center gap-4 p-4">
          <Button disabled={pagina === 0} onClick={() => setPagina((atual) => atual - 1)}>
            Anterior
          </Button>
          <span>
            {pagina + 1} / {ultima}
          </span>
          <Button
            disabled={inicio + porPagina >= filtrados.length}
            onClick={() => setPagina((atual) => atual + 1)}
          >
            Próxima
          </Button>
        </div>
      </div>
    </section>
  );
}
