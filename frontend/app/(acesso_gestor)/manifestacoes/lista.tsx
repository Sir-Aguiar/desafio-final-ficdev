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
import { PainelIncorporado } from "@/components/gestor/PainelIncorporado";
import {
  formatarDataHora,
  listarItens,
  rotulosDoVeredito,
  SemSessao,
  type ResumoDoItem,
} from "./acesso";
import { BotaoSair } from "./sair";

const cartao =
  "rounded-control bg-paper shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

const grupos = [
  { fluxo: "manifestacao", titulo: "Manifestações" },
  { fluxo: "solicitacao", titulo: "Solicitações" },
] as const;

export function ListaDeItens() {
  const router = useRouter();
  const [itens, setItens] = useState<ResumoDoItem[] | null>(null);
  const [erro, setErro] = useState("");
  const [cenario, setCenario] = useState("");

  useEffect(() => {
    listarItens().then(setItens, (falha: unknown) => {
      if (falha instanceof SemSessao) router.replace("/login?sessao=invalida");
      else setErro("Não foi possível carregar os itens. Recarregue a página.");
    });
  }, [router]);

  if (erro) return <Alert severity="error">{erro}</Alert>;
  if (!itens) {
    return (
      <div className="w-full max-w-6xl">
        <LinearProgress aria-label="Carregando itens" />
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl leading-8">Pedidos e manifestações</h1>
          <p className="text-base leading-6 text-muted">
            Itens registrados pelo WhatsApp para análise de um servidor.
          </p>
        </div>
        <BotaoSair />
      </header>

      <PainelIncorporado
        painel="simt-manifestacoes"
        titulo="Indicadores das manifestações"
      />

      <TextField
        select
        label="Cenário"
        value={cenario}
        onChange={(event) => setCenario(event.target.value)}
        sx={{ maxWidth: 360 }}
      >
        <MenuItem value="">Todos</MenuItem>
        {[...new Set(itens.map((item) => item.cenario))].map((nome) => (
          <MenuItem key={nome} value={nome}>
            {nome}
          </MenuItem>
        ))}
      </TextField>

      {grupos.map(({ fluxo, titulo }) => {
        const doGrupo = itens.filter(
          (item) =>
            item.fluxo === fluxo && (!cenario || item.cenario === cenario),
        );
        return (
          <section key={fluxo} className={cartao} aria-label={titulo}>
            <h2 className="px-4 pt-4 text-lg">
              {titulo} ({doGrupo.length})
            </h2>
            {doGrupo.length === 0 ? (
              <p className="p-4 text-base text-muted">Nenhum item.</p>
            ) : (
              <TableContainer>
                <Table aria-label={titulo}>
                  <TableHead>
                    <TableRow>
                      <TableCell>Protocolo</TableCell>
                      <TableCell>Cenário</TableCell>
                      <TableCell>Município</TableCell>
                      <TableCell>Registrado em</TableCell>
                      <TableCell>Situação</TableCell>
                      <TableCell>
                        <span className="sr-only">Ação</span>
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {doGrupo.map((item) => (
                      <TableRow key={item.id} hover>
                        <TableCell>{item.protocolo}</TableCell>
                        <TableCell>
                          {item.fluxo === "solicitacao" ? item.cenario : item.tipo}
                        </TableCell>
                        <TableCell>{item.municipio}</TableCell>
                        <TableCell>{formatarDataHora(item.abertoEm)}</TableCell>
                        <TableCell>
                          {item.veredito
                            ? rotulosDoVeredito[item.veredito]
                            : item.situacao}
                        </TableCell>
                        <TableCell align="right">
                          <Button
                            component={Link}
                            href={`/manifestacoes/${item.id}`}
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
          </section>
        );
      })}
    </div>
  );
}
