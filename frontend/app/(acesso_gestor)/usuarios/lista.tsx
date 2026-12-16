"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { useEffect, useState } from "react";
import { listarUsuarios, type PaginaUsuarios } from "./acesso";

const dataCadastro = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "America/Cuiaba",
});

export function ListaDeUsuarios() {
  const [pagina, setPagina] = useState(1);
  const [tentativa, setTentativa] = useState(0);
  const [resultado, setResultado] = useState<PaginaUsuarios | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    const controle = new AbortController();
    listarUsuarios(pagina, controle.signal).then(
      (dados) => {
        if (!controle.signal.aborted) setResultado(dados);
      },
      () => {
        if (!controle.signal.aborted)
          setErro("Não foi possível carregar os usuários. Tente de novo.");
      },
    );
    return () => controle.abort();
  }, [pagina, tentativa]);

  function carregar(novaPagina = pagina) {
    setResultado(null);
    setErro("");
    setPagina(novaPagina);
    setTentativa((valor) => valor + 1);
  }

  return (
    <section
      className="flex w-full max-w-5xl flex-col gap-6"
      aria-labelledby="titulo-usuarios"
    >
      <header className="flex flex-col gap-2">
        <h1 id="titulo-usuarios" className="text-2xl leading-8">
          Usuários
        </h1>
        <p className="text-base leading-6 text-muted">
          Consulte as contas internas cadastradas no sistema.
        </p>
      </header>
      {erro ? (
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={() => carregar()}>
              Tentar de novo
            </Button>
          }
        >
          {erro}
        </Alert>
      ) : !resultado ? (
        <LinearProgress aria-label="Carregando usuários" />
      ) : (
        <div className="rounded-control bg-paper shadow-sm">
          {resultado.data.length === 0 ? (
            <p className="p-6 text-muted">Nenhum usuário encontrado.</p>
          ) : (
            <TableContainer>
              <Table aria-label="Usuários internos">
                <TableHead>
                  <TableRow>
                    <TableCell>Nome</TableCell>
                    <TableCell>E-mail</TableCell>
                    <TableCell>Situação</TableCell>
                    <TableCell>Cadastro</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {resultado.data.map((usuario) => (
                    <TableRow key={usuario.id}>
                      <TableCell component="th" scope="row">
                        {usuario.nome}
                      </TableCell>
                      <TableCell>{usuario.email}</TableCell>
                      <TableCell>
                        {usuario.ativo ? "Ativo" : "Inativo"}
                      </TableCell>
                      <TableCell>
                        {dataCadastro.format(new Date(usuario.criadoEm))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          <nav
            className="flex flex-wrap items-center justify-between gap-4 border-t border-black/12 p-4"
            aria-label="Paginação de usuários"
          >
            <p className="text-sm text-muted" aria-live="polite">
              Página {resultado.page} de {resultado.totalPages} ·{" "}
              {resultado.total} usuários
            </p>
            <div className="flex gap-2">
              <Button
                variant="outlined"
                disabled={pagina <= 1}
                onClick={() => carregar(pagina - 1)}
              >
                Anterior
              </Button>
              <Button
                variant="outlined"
                disabled={pagina >= resultado.totalPages}
                onClick={() => carregar(pagina + 1)}
              >
                Próxima
              </Button>
            </div>
          </nav>
        </div>
      )}
    </section>
  );
}
