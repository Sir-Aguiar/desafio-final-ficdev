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
import TextField from "@mui/material/TextField";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PainelIncorporado } from "@/components/gestor/PainelIncorporado";
import {
  listarManifestacoes,
  mensagemDaFalha,
  municipios,
  nomeDoMunicipio,
  nomeDoSetor,
  type FiltrosManifestacao,
  type Modalidade,
  type ResumoManifestacao,
  type Situacao,
} from "./acesso";
import {
  ChipSituacao,
  formatarDataHora,
  nomeDaManifestacao,
  rotulosDaModalidade,
  rotulosDaSituacao,
  rotulosDoTipo,
  situacoesEmOrdem,
} from "./rotulos";

const cartao =
  "rounded-control bg-paper shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

const todas = "TODAS";

const filtrosIniciais: FiltrosManifestacao = {
  busca: "",
  situacao: null,
  modalidade: null,
  municipio: null,
};

function textoDaAcao(situacao: Situacao) {
  if (situacao === "EM_TRIAGEM") return "Fazer triagem";
  if (situacao === "AGUARDANDO_COMPLEMENTO") return "Ver pendências";
  return "Abrir";
}

export function ListaDeManifestacoes() {
  const [filtros, setFiltros] = useState<FiltrosManifestacao>(filtrosIniciais);
  const [itens, setItens] = useState<ResumoManifestacao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [pedido, setPedido] = useState(0);

  useEffect(() => {
    let ativo = true;

    void (async () => {
      setCarregando(true);
      setErro("");
      try {
        const lista = await listarManifestacoes(filtros);
        if (ativo) setItens(lista);
      } catch (error) {
        if (!ativo) return;
        setItens([]);
        setErro(mensagemDaFalha(error).message);
      } finally {
        if (ativo) setCarregando(false);
      }
    })();

    return () => {
      ativo = false;
    };
  }, [filtros, pedido]);

  const filtrando =
    filtros.busca.trim() !== "" ||
    filtros.situacao !== null ||
    filtros.modalidade !== null ||
    filtros.municipio !== null;

  return (
    <div className="flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl leading-8">Manifestações</h1>
        <p className="text-base leading-6 text-muted">
          Reclamações, denúncias, sugestões, elogios e solicitações registradas
          na Ouvidoria do SUS. Faça a triagem das novas e acompanhe o andamento.
        </p>
      </header>

      <PainelIncorporado
        painel="simt-manifestacoes"
        titulo="Indicadores das manifestações"
      />

      <section
        aria-label="Filtros"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <TextField
          size="small"
          label="Protocolo"
          value={filtros.busca}
          onChange={(event) =>
            setFiltros((atual) => ({ ...atual, busca: event.target.value }))
          }
          helperText="Busque por parte do número."
        />
        <FormControl size="small" fullWidth>
          <InputLabel id="filtro-situacao-label">Situação</InputLabel>
          <Select
            labelId="filtro-situacao-label"
            label="Situação"
            value={filtros.situacao ?? todas}
            onChange={(event) =>
              setFiltros((atual) => ({
                ...atual,
                situacao:
                  event.target.value === todas
                    ? null
                    : (event.target.value as Situacao),
              }))
            }
          >
            <MenuItem value={todas}>Todas as situações</MenuItem>
            {situacoesEmOrdem.map((situacao) => (
              <MenuItem key={situacao} value={situacao}>
                {rotulosDaSituacao[situacao]}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" fullWidth>
          <InputLabel id="filtro-modalidade-label">Modalidade</InputLabel>
          <Select
            labelId="filtro-modalidade-label"
            label="Modalidade"
            value={filtros.modalidade ?? todas}
            onChange={(event) =>
              setFiltros((atual) => ({
                ...atual,
                modalidade:
                  event.target.value === todas
                    ? null
                    : (event.target.value as Modalidade),
              }))
            }
          >
            <MenuItem value={todas}>Todas as modalidades</MenuItem>
            {(Object.keys(rotulosDaModalidade) as Modalidade[]).map((modalidade) => (
              <MenuItem key={modalidade} value={modalidade}>
                {rotulosDaModalidade[modalidade]}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" fullWidth>
          <InputLabel id="filtro-municipio-label">Município</InputLabel>
          <Select
            labelId="filtro-municipio-label"
            label="Município"
            value={filtros.municipio ?? todas}
            onChange={(event) =>
              setFiltros((atual) => ({
                ...atual,
                municipio: event.target.value === todas ? null : event.target.value,
              }))
            }
          >
            <MenuItem value={todas}>Todos os municípios</MenuItem>
            {Object.entries(municipios).map(([codigo, nome]) => (
              <MenuItem key={codigo} value={codigo}>
                {nome}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </section>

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
        {carregando ? <LinearProgress aria-label="Carregando manifestações" /> : null}
        {!carregando && !erro && itens.length === 0 ? (
          <div className="flex flex-col items-start gap-4 p-6">
            <p className="text-base leading-6">
              Nenhuma manifestação encontrada com estes filtros.
            </p>
            {filtrando ? (
              <Button variant="outlined" onClick={() => setFiltros(filtrosIniciais)}>
                Limpar filtros
              </Button>
            ) : null}
          </div>
        ) : null}
        {itens.length > 0 ? (
          <>
            <p className="px-4 pt-4 text-xs text-muted" aria-live="polite">
              {itens.length === 1
                ? "1 manifestação"
                : `${itens.length} manifestações`}
            </p>
            <TableContainer>
              <Table aria-label="Manifestações">
                <TableHead>
                  <TableRow>
                    <TableCell>Protocolo</TableCell>
                    <TableCell>Tipo e assunto</TableCell>
                    <TableCell>Modalidade</TableCell>
                    <TableCell>Município</TableCell>
                    <TableCell>Setor</TableCell>
                    <TableCell>Registrada em</TableCell>
                    <TableCell>Situação</TableCell>
                    <TableCell>
                      <span className="sr-only">Ação</span>
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {itens.map((item) => (
                    <TableRow key={item.id} hover>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>
                        {item.protocolo ?? (
                          <span className="text-muted">Sem protocolo</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="block">{rotulosDoTipo[item.tipo]}</span>
                        <span className="block text-xs text-muted">{item.assunto}</span>
                      </TableCell>
                      <TableCell>{rotulosDaModalidade[item.modalidade]}</TableCell>
                      <TableCell>{nomeDoMunicipio(item.municipioIbge)}</TableCell>
                      <TableCell>{nomeDoSetor(item.setorAtual)}</TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>
                        {formatarDataHora(item.abertaEm)}
                      </TableCell>
                      <TableCell>
                        <ChipSituacao situacao={item.situacao} />
                      </TableCell>
                      <TableCell align="right">
                        <Button
                          component={Link}
                          href={`/manifestacoes/${item.id}`}
                          size="small"
                          sx={{ whiteSpace: "nowrap" }}
                        >
                          {textoDaAcao(item.situacao)}
                          <span className="sr-only">
                            {" "}
                            {nomeDaManifestacao(item.protocolo)}
                          </span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        ) : null}
      </section>
    </div>
  );
}
