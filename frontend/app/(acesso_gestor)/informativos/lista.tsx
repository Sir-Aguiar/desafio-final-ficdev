"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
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
import { useEffect, useState } from "react";
import {
  grupos,
  listarInformativos,
  nomeDoGrupo,
  textoDaVigencia,
  type Grupo,
  type Informativo,
} from "./acesso";

const cartao =
  "rounded-control bg-paper shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

const porPagina = 10;

function contem(valor: string, termo: string) {
  return valor.toLocaleLowerCase("pt-BR").includes(termo.toLocaleLowerCase("pt-BR"));
}

function ehGrupo(valor: string): valor is Grupo {
  return grupos.some((grupo) => grupo.id === valor);
}

export function ListaDeInformativos() {
  const [itens, setItens] = useState<Informativo[] | null>(null);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [grupo, setGrupo] = useState("");
  const [pagina, setPagina] = useState(0);

  useEffect(() => {
    listarInformativos().then(setItens, (falha: unknown) => {
      setErro(
        falha instanceof Error
          ? falha.message
          : "Não foi possível carregar os informativos. Recarregue a página.",
      );
    });
  }, []);

  if (erro) return <Alert severity="error">{erro}</Alert>;
  if (!itens) {
    return (
      <div className="w-full">
        <LinearProgress aria-label="Carregando informativos" />
      </div>
    );
  }

  const termo = busca.trim();
  const filtrados = itens.filter((item) => {
    if (grupo && item.grupo !== grupo) return false;
    if (!termo) return true;
    return contem(
      `${item.titulo} ${item.servicoNome} ${item.autor ?? ""} ${item.nomeDoTipo}`,
      termo,
    );
  });
  const inicio = pagina * porPagina;
  const visiveis = filtrados.slice(inicio, inicio + porPagina);
  const ultima = Math.max(1, Math.ceil(filtrados.length / porPagina));

  return (
    <section className="flex flex-col gap-4" aria-label="Informativos">
      <div className="flex flex-wrap gap-4" aria-label="Filtros">
        <TextField
          label="Título, serviço ou fonte"
          value={busca}
          onChange={(event) => {
            setBusca(event.target.value);
            setPagina(0);
          }}
          sx={{ minWidth: 280, flex: "1 1 280px" }}
        />
        <TextField
          select
          label="Tipo"
          value={grupo}
          onChange={(event) => {
            const valor = event.target.value;
            setGrupo(ehGrupo(valor) ? valor : "");
            setPagina(0);
          }}
          sx={{ minWidth: 220 }}
        >
          <MenuItem value="">Todos</MenuItem>
          {grupos.map((opcao) => (
            <MenuItem key={opcao.id} value={opcao.id}>
              {opcao.nome}
            </MenuItem>
          ))}
        </TextField>
      </div>

      <div className={cartao}>
        <h2 className="px-4 pt-4 text-lg">
          Orientações e comunicados ({filtrados.length})
        </h2>
        {visiveis.length === 0 ? (
          <p className="p-4 text-base text-muted">
            {itens.length === 0
              ? "Nenhum documento de orientação ou comunicado no acervo."
              : "Nenhum informativo com esses filtros."}
          </p>
        ) : (
          <TableContainer>
            <Table aria-label="Orientações e comunicados">
              <TableHead>
                <TableRow>
                  <TableCell>Título</TableCell>
                  <TableCell>Tipo</TableCell>
                  <TableCell>Fonte do acervo</TableCell>
                  <TableCell>
                    <span className="sr-only">Ação</span>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {visiveis.map((item) => (
                  <TableRow key={item.id} hover>
                    <TableCell>{item.titulo}</TableCell>
                    <TableCell>
                      {nomeDoGrupo(item.grupo)}
                      <span className="block text-xs text-muted">{item.nomeDoTipo}</span>
                    </TableCell>
                    <TableCell>
                      <span className="block">{item.servicoNome}</span>
                      <span className="block text-xs text-muted">
                        {item.autor ? `${item.autor} · ` : ""}
                        {textoDaVigencia(item.inicioVigencia, item.fimVigencia)}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-2">
                        <Chip
                          size="small"
                          variant="outlined"
                          color={item.ativo ? "success" : "default"}
                          label={item.ativo ? "Fonte ativa" : "Fonte inativa"}
                        />
                        <Chip
                          size="small"
                          variant="outlined"
                          color={item.indexado ? "default" : "warning"}
                          label={item.indexado ? "Indexada" : "Ainda não indexada"}
                        />
                      </span>
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        component={Link}
                        href={`/acervo/${item.id}`}
                        size="small"
                      >
                        Abrir fonte
                        <span className="sr-only"> {item.titulo}</span>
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
