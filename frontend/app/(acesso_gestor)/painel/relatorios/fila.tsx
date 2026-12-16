"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import LinearProgress from "@mui/material/LinearProgress";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  listarRelatorios,
  mensagemDaFalha,
  nomeDaCategoria,
  type ResumoRelatorio,
  type SituacaoRelatorio,
} from "./acesso";
import { GerarMinutaModal } from "./modal/gerar";
import {
  ChipSituacao,
  formatarDataHora,
  formatarPeriodo,
  rotulosDaSituacao,
} from "./situacao";

const cartao =
  "rounded-control bg-paper shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

type Filtro = SituacaoRelatorio | "TODAS";

const opcoesDeFiltro: { value: Filtro; label: string }[] = [
  { value: "AGUARDANDO_REVISAO", label: rotulosDaSituacao.AGUARDANDO_REVISAO },
  { value: "EM_CORRECAO", label: rotulosDaSituacao.EM_CORRECAO },
  { value: "APROVADO", label: rotulosDaSituacao.APROVADO },
  { value: "REPROVADO", label: rotulosDaSituacao.REPROVADO },
  { value: "TODAS", label: "Todas as situações" },
];

export function FilaDeRelatorios() {
  const router = useRouter();
  const [filtro, setFiltro] = useState<Filtro>("AGUARDANDO_REVISAO");
  const [relatorios, setRelatorios] = useState<ResumoRelatorio[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [pedido, setPedido] = useState(0);
  const [gerando, setGerando] = useState(false);

  useEffect(() => {
    let ativo = true;

    void (async () => {
      setCarregando(true);
      setErro("");
      try {
        const lista = await listarRelatorios(
          filtro === "TODAS" ? null : filtro,
        );
        if (ativo) setRelatorios(lista);
      } catch (error) {
        if (!ativo) return;
        setRelatorios([]);
        setErro(mensagemDaFalha(error).message);
      } finally {
        if (ativo) setCarregando(false);
      }
    })();

    return () => {
      ativo = false;
    };
  }, [filtro, pedido]);

  return (
    <div className="flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl leading-8">Relatórios gerenciais</h1>
          <p className="text-base leading-6 text-muted">
            Minutas geradas a partir dos indicadores do painel. Cada uma precisa
            da revisão de um servidor antes de chegar ao gestor.
          </p>
        </div>
        <Button
          variant="contained"
          disabled
          title="Geracao depende da integracao DAN-11"
          sx={{ alignSelf: { xs: "flex-start", sm: "auto" }, flexShrink: 0 }}
        >
          Gerar minuta
        </Button>
      </header>

      <Alert severity="info">
        A geração depende do DAN-11. Relatórios recebidos podem ser revisados.
      </Alert>
      <div className="w-full sm:max-w-xs">
        <FormControl fullWidth size="small">
          <InputLabel id="filtro-situacao-label">Situação</InputLabel>
          <Select
            labelId="filtro-situacao-label"
            id="filtro-situacao"
            label="Situação"
            value={filtro}
            onChange={(event) => setFiltro(event.target.value as Filtro)}
          >
            {opcoesDeFiltro.map((opcao) => (
              <MenuItem key={opcao.value} value={opcao.value}>
                {opcao.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </div>

      {erro ? (
        <Alert
          severity="error"
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => setPedido((atual) => atual + 1)}
            >
              Tentar de novo
            </Button>
          }
        >
          {erro}
        </Alert>
      ) : null}

      <section className={cartao} aria-busy={carregando}>
        {carregando ? (
          <LinearProgress aria-label="Carregando relatórios" />
        ) : null}
        {!carregando && !erro && relatorios.length === 0 ? (
          <div className="flex flex-col items-start gap-4 p-6">
            <p className="text-base leading-6">
              Nenhum relatório com a situação “
              {opcoesDeFiltro.find((opcao) => opcao.value === filtro)?.label}”.
            </p>
            {filtro !== "TODAS" ? (
              <Button variant="outlined" onClick={() => setFiltro("TODAS")}>
                Ver todos os relatórios
              </Button>
            ) : null}
          </div>
        ) : null}
        {relatorios.length > 0 ? (
          <TableContainer>
            <Table aria-label="Relatórios gerenciais">
              <TableHead>
                <TableRow>
                  <TableCell>Período</TableCell>
                  <TableCell>Categoria</TableCell>
                  <TableCell>Gerado em</TableCell>
                  <TableCell align="right">Versão</TableCell>
                  <TableCell>Situação</TableCell>
                  <TableCell>
                    <span className="sr-only">Ação</span>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {relatorios.map((relatorio) => (
                  <TableRow key={relatorio.id} hover>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                      {formatarPeriodo(relatorio.periodo)}
                    </TableCell>
                    <TableCell>
                      {nomeDaCategoria(relatorio.filtros.categoria)}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                      {formatarDataHora(relatorio.geradoEm)}
                    </TableCell>
                    <TableCell align="right">{relatorio.versaoAtual}</TableCell>
                    <TableCell>
                      <ChipSituacao situacao={relatorio.situacao} />
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        component={Link}
                        href={`/painel/relatorios/${relatorio.id}`}
                        size="small"
                      >
                        {relatorio.situacao === "AGUARDANDO_REVISAO"
                          ? "Revisar"
                          : "Ver"}
                        <span className="sr-only">
                          {" "}
                          relatório de {formatarPeriodo(relatorio.periodo)}
                        </span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : null}
      </section>

      <GerarMinutaModal
        open={gerando}
        onClose={() => setGerando(false)}
        onGerada={(id) => {
          setGerando(false);
          router.push(`/painel/relatorios/${id}`);
        }}
      />
    </div>
  );
}
