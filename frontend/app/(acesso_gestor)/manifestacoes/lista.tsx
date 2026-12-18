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
import { SeloDeStatus } from "@/components/gestor/SeloDeStatus";
import { SeloIncompleto } from "@/components/gestor/SeloIncompleto";
import { LegendaDeStatus } from "@/components/gestor/LegendaDeStatus";
import { estiloDoEstado, rotulosDeFiltro, triagemDeStatus } from "@/components/gestor/status";
import {
  formatarDataHora,
  listarItens,
  resumoDeAnexos,
  SemSessao,
  type ResumoDeAnexos,
  type ResumoDoItem,
} from "./acesso";

const cartao =
  "rounded-control bg-paper shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

const grupos = [
  { fluxo: "manifestacao", titulo: "Manifestações" },
  { fluxo: "solicitacao", titulo: "Solicitações" },
] as const;

export function ListaDeItens() {
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState("");
  const [municipio, setMunicipio] = useState("");
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [paginas, setPaginas] = useState<Record<string, number>>({});
  const [itens, setItens] = useState<ResumoDoItem[] | null>(null);
  const [erro, setErro] = useState("");
  const [cenario, setCenario] = useState("");
  const [anexos, setAnexos] = useState<ResumoDeAnexos | null>(null);

  useEffect(() => {
    listarItens().then(setItens, (falha: unknown) => {
      if (falha instanceof SemSessao) router.replace("/login?sessao=invalida");
      else setErro("Não foi possível carregar os itens. Recarregue a página.");
    });
  }, [router]);

  useEffect(() => {
    // Só contagem e disco; se falhar, a lista segue sem este aviso.
    resumoDeAnexos().then(setAnexos, () => undefined);
  }, []);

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
          {anexos ? (
            <p className="text-base leading-6 text-muted">
              Anexos guardados: {anexos.total}. Disco em uso:{" "}
              {anexos.usoDeDiscoPercentual}%.
            </p>
          ) : null}
          {anexos?.bloqueado ? (
            <Alert severity="error">
              Disco acima de 90%: novos anexos não estão sendo aceitos.
            </Alert>
          ) : anexos?.alertaDeDisco ? (
            <Alert severity="warning">
              Disco acima de 80%. Libere espaço antes que os anexos sejam
              bloqueados.
            </Alert>
          ) : null}
        </div>
      </header>

      <PainelIncorporado
        painel="simt-manifestacoes"
        titulo="Indicadores das manifestações"
      />

      <section className="flex flex-wrap gap-4" aria-label="Filtros">
        <TextField
          select
          label="Cenário"
          value={cenario}
          onChange={(event) => {
            setCenario(event.target.value);
            setPaginas({});
          }}
          sx={{ maxWidth: 360 }}
        >
          <MenuItem value="">Todos</MenuItem>
          {[...new Set(itens.map((item) => item.cenario))].map((nome) => (
            <MenuItem key={nome} value={nome}>
              {nome}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          label="Protocolo ou tipo"
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            setPaginas({});
          }}
        />
        <TextField
          select
          label="Situação"
          value={situacao}
          onChange={(e) => {
            setSituacao(e.target.value);
            setPaginas({});
          }}
        >
          <MenuItem value="">Todas</MenuItem>
          {rotulosDeFiltro.map((nome) => (
            <MenuItem key={nome} value={nome}>
              {nome}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          label="Município"
          value={municipio}
          onChange={(e) => {
            setMunicipio(e.target.value);
            setPaginas({});
          }}
        />
        <TextField
          label="Início"
          type="date"
          slotProps={{ inputLabel: { shrink: true } }}
          value={inicio}
          onChange={(e) => {
            setInicio(e.target.value);
            setPaginas({});
          }}
        />
        <TextField
          label="Fim"
          type="date"
          slotProps={{ inputLabel: { shrink: true } }}
          value={fim}
          onChange={(e) => {
            setFim(e.target.value);
            setPaginas({});
          }}
        />
      </section>
      {grupos.map(({ fluxo, titulo }) => {
        const filtrados = itens.filter(
          (item) =>
            item.fluxo === fluxo &&
            (!cenario || item.cenario === cenario) &&
            (!busca ||
              `${item.protocolo} ${item.tipo}`
                .toLocaleLowerCase("pt-BR")
                .includes(busca.toLocaleLowerCase("pt-BR"))) &&
            (!situacao ||
              estiloDoEstado(item.estado, item.situacao).rotulo === situacao) &&
            (!municipio ||
              item.municipio
                .toLocaleLowerCase("pt-BR")
                .includes(municipio.toLocaleLowerCase("pt-BR"))) &&
            (!inicio || item.abertoEm >= `${inicio}T00:00:00-04:00`) &&
            (!fim ||
              new Date(item.abertoEm).getTime() <
                new Date(`${fim}T00:00:00-04:00`).getTime() + 86400000),
        );
        const pagina = paginas[fluxo] ?? 0;
        const doGrupo = filtrados.slice(pagina * 10, pagina * 10 + 10);
        return (
          <section key={fluxo} className={cartao} aria-label={titulo}>
            <h2 className="px-4 pt-4 text-lg">
              {titulo} ({filtrados.length})
            </h2>
            <LegendaDeStatus />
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
                          {item.fluxo === "solicitacao"
                            ? item.cenario
                            : item.tipo}
                        </TableCell>
                        <TableCell>{item.municipio}</TableCell>
                        <TableCell>{formatarDataHora(item.abertoEm)}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            <SeloDeStatus
                              estilo={estiloDoEstado(item.estado, item.situacao)}
                            />
                            {item.resultadoTriagem && (
                              <SeloDeStatus
                                estilo={triagemDeStatus[item.resultadoTriagem]}
                              />
                            )}
                            <SeloIncompleto informacoesIncompletas={item.informacoesIncompletas} />
                          </div>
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
            <div className="flex items-center gap-4 p-4">
              <Button
                disabled={pagina === 0}
                onClick={() =>
                  setPaginas((p) => ({ ...p, [fluxo]: pagina - 1 }))
                }
              >
                Anterior
              </Button>
              <span>
                {pagina + 1} / {Math.max(1, Math.ceil(filtrados.length / 10))}
              </span>
              <Button
                disabled={(pagina + 1) * 10 >= filtrados.length}
                onClick={() =>
                  setPaginas((p) => ({ ...p, [fluxo]: pagina + 1 }))
                }
              >
                Próxima
              </Button>
            </div>
          </section>
        );
      })}
    </div>
  );
}
