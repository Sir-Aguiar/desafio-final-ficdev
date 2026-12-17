"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Collapse from "@mui/material/Collapse";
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
import { Fragment, useEffect, useState } from "react";
import {
  listarRegistros,
  mensagemDaFalha,
  type Etapa,
  type FiltrosAuditoria,
  type RegistroAuditoria,
  type Resultado,
  type ResumoAuditoria,
  type TipoExecutor,
} from "./acesso";
import {
  ChipResultado,
  formatarDataHora,
  formatarDuracao,
  nomeDaFerramenta,
  rotulosDaEtapa,
  rotulosDoErro,
  rotulosDoExecutor,
  rotulosDoResultado,
} from "./rotulos";

const cartao =
  "rounded-control bg-paper shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

const todos = "TODOS";

const filtrosIniciais: FiltrosAuditoria = {
  inicio: "",
  fim: "",
  etapa: null,
  resultado: null,
  executor: null,
  busca: "",
};

const resumoVazio: ResumoAuditoria = {
  total: 0,
  falhas: 0,
  novasTentativas: 0,
  decisoesHumanas: 0,
};

function quemExecutou(registro: RegistroAuditoria) {
  return registro.executor.nome ?? rotulosDoExecutor[registro.executor.tipo];
}

export function RegistrosDeAuditoria() {
  const [filtros, setFiltros] = useState<FiltrosAuditoria>(filtrosIniciais);
  const [registros, setRegistros] = useState<RegistroAuditoria[]>([]);
  const [resumo, setResumo] = useState<ResumoAuditoria>(resumoVazio);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [pedido, setPedido] = useState(0);
  const [aberto, setAberto] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;

    void (async () => {
      setCarregando(true);
      setErro("");
      try {
        const resposta = await listarRegistros(filtros);
        if (!ativo) return;
        setRegistros(resposta.registros);
        setResumo(resposta.resumo);
      } catch (error) {
        if (!ativo) return;
        setRegistros([]);
        setResumo(resumoVazio);
        setErro(mensagemDaFalha(error).message);
      } finally {
        if (ativo) setCarregando(false);
      }
    })();

    return () => {
      ativo = false;
    };
  }, [filtros, pedido]);

  function alterar<Campo extends keyof FiltrosAuditoria>(
    campo: Campo,
    valor: FiltrosAuditoria[Campo],
  ) {
    setFiltros((atual) => ({ ...atual, [campo]: valor }));
    setAberto(null);
  }

  const filtrando = JSON.stringify(filtros) !== JSON.stringify(filtrosIniciais);

  const numeros = [
    { rotulo: "Operações registradas", valor: resumo.total, destaque: false },
    { rotulo: "Falhas", valor: resumo.falhas, destaque: resumo.falhas > 0 },
    { rotulo: "Novas tentativas", valor: resumo.novasTentativas, destaque: false },
    { rotulo: "Decisões humanas", valor: resumo.decisoesHumanas, destaque: false },
  ];

  return (
    <div className="flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl leading-8">Auditoria</h1>
        <p className="text-base leading-6 text-muted">
          Registro de cada operação feita sobre pedidos, manifestações e
          relatórios: quem executou, com quais fontes, quanto tempo levou, o
          que falhou e quais decisões foram tomadas por servidores.
        </p>
      </header>

      <section
        aria-label="Filtros"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <TextField
          size="small"
          type="date"
          label="De"
          value={filtros.inicio}
          onChange={(event) => alterar("inicio", event.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <TextField
          size="small"
          type="date"
          label="Até"
          value={filtros.fim}
          onChange={(event) => alterar("fim", event.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <TextField
          size="small"
          label="Protocolo ou relatório"
          value={filtros.busca}
          onChange={(event) => alterar("busca", event.target.value)}
        />
        <FormControl size="small" fullWidth>
          <InputLabel id="filtro-etapa-label">Etapa</InputLabel>
          <Select
            labelId="filtro-etapa-label"
            label="Etapa"
            value={filtros.etapa ?? todos}
            onChange={(event) =>
              alterar(
                "etapa",
                event.target.value === todos ? null : (event.target.value as Etapa),
              )
            }
          >
            <MenuItem value={todos}>Todas as etapas</MenuItem>
            {(Object.keys(rotulosDaEtapa) as Etapa[]).map((etapa) => (
              <MenuItem key={etapa} value={etapa}>
                {rotulosDaEtapa[etapa]}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" fullWidth>
          <InputLabel id="filtro-resultado-label">Resultado</InputLabel>
          <Select
            labelId="filtro-resultado-label"
            label="Resultado"
            value={filtros.resultado ?? todos}
            onChange={(event) =>
              alterar(
                "resultado",
                event.target.value === todos ? null : (event.target.value as Resultado),
              )
            }
          >
            <MenuItem value={todos}>Todos os resultados</MenuItem>
            {(Object.keys(rotulosDoResultado) as Resultado[]).map((resultado) => (
              <MenuItem key={resultado} value={resultado}>
                {rotulosDoResultado[resultado]}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" fullWidth>
          <InputLabel id="filtro-executor-label">Executado por</InputLabel>
          <Select
            labelId="filtro-executor-label"
            label="Executado por"
            value={filtros.executor ?? todos}
            onChange={(event) =>
              alterar(
                "executor",
                event.target.value === todos
                  ? null
                  : (event.target.value as TipoExecutor),
              )
            }
          >
            <MenuItem value={todos}>Todos</MenuItem>
            {(Object.keys(rotulosDoExecutor) as TipoExecutor[]).map((executor) => (
              <MenuItem key={executor} value={executor}>
                {rotulosDoExecutor[executor]}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </section>

      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-live="polite">
        {numeros.map((numero) => (
          <div key={numero.rotulo} className={`${cartao} flex flex-col gap-1 p-4`}>
            <dt className="text-xs text-muted">{numero.rotulo}</dt>
            <dd
              className={
                numero.destaque ? "text-2xl leading-8 text-error" : "text-2xl leading-8"
              }
            >
              {carregando ? "…" : numero.valor}
            </dd>
          </div>
        ))}
      </dl>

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
        {carregando ? <LinearProgress aria-label="Carregando registros" /> : null}
        {!carregando && !erro && registros.length === 0 ? (
          <div className="flex flex-col items-start gap-4 p-6">
            <p className="text-base leading-6">
              Nenhum registro encontrado com estes filtros.
            </p>
            {filtrando ? (
              <Button variant="outlined" onClick={() => setFiltros(filtrosIniciais)}>
                Limpar filtros
              </Button>
            ) : null}
          </div>
        ) : null}
        {registros.length > 0 ? (
          <TableContainer>
            <Table aria-label="Registros de auditoria">
              <TableHead>
                <TableRow>
                  <TableCell>Quando</TableCell>
                  <TableCell>Referência</TableCell>
                  <TableCell>Etapa</TableCell>
                  <TableCell>Executado por</TableCell>
                  <TableCell>Resultado</TableCell>
                  <TableCell align="right">Duração</TableCell>
                  <TableCell>
                    <span className="sr-only">Detalhes</span>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {registros.map((registro) => {
                  const expandido = aberto === registro.id;
                  const idDetalhe = `detalhe-${registro.id}`;
                  return (
                    <Fragment key={registro.id}>
                      <TableRow
                        hover
                        sx={{ "& > td": { borderBottom: expandido ? "none" : undefined } }}
                      >
                        <TableCell sx={{ whiteSpace: "nowrap" }}>
                          {formatarDataHora(registro.ocorridoEm)}
                        </TableCell>
                        <TableCell>
                          {registro.referencia.href ? (
                            <Link
                              href={registro.referencia.href}
                              className="rounded-control text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                            >
                              {registro.referencia.rotulo}
                            </Link>
                          ) : (
                            registro.referencia.rotulo
                          )}
                        </TableCell>
                        <TableCell>{rotulosDaEtapa[registro.etapa]}</TableCell>
                        <TableCell>{quemExecutou(registro)}</TableCell>
                        <TableCell>
                          <ChipResultado resultado={registro.resultado} />
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                          {formatarDuracao(registro.duracaoMs)}
                        </TableCell>
                        <TableCell align="right">
                          <Button
                            size="small"
                            aria-expanded={expandido}
                            aria-controls={idDetalhe}
                            onClick={() => setAberto(expandido ? null : registro.id)}
                          >
                            {expandido ? "Ocultar" : "Detalhes"}
                          </Button>
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell
                          colSpan={7}
                          sx={{ py: 0, borderBottom: expandido ? undefined : "none" }}
                        >
                          <Collapse in={expandido} timeout="auto" unmountOnExit>
                            <Detalhes id={idDetalhe} registro={registro} />
                          </Collapse>
                        </TableCell>
                      </TableRow>
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        ) : null}
      </section>
    </div>
  );
}

function Detalhes({ id, registro }: { id: string; registro: RegistroAuditoria }) {
  const itens: { rotulo: string; valor: React.ReactNode }[] = [];

  if (registro.ferramenta) {
    itens.push({ rotulo: "Ferramenta acionada", valor: nomeDaFerramenta(registro.ferramenta) });
  }
  if (registro.tentativa) {
    itens.push({
      rotulo: "Tentativa",
      valor: `${registro.tentativa.atual} de ${registro.tentativa.maximo}`,
    });
  }
  if (registro.codigoErro) {
    itens.push({ rotulo: "Motivo", valor: rotulosDoErro[registro.codigoErro] ?? registro.codigoErro });
  }
  if (registro.modelo) {
    itens.push({
      rotulo: "Modelo e instruções",
      valor: `${registro.modelo.nome} · ${registro.modelo.instrucoes}, versão ${registro.modelo.versao}`,
    });
  }
  if (registro.fontes.length > 0) {
    itens.push({
      rotulo: "Fontes do acervo",
      valor: (
        <ul className="flex flex-col gap-1">
          {registro.fontes.map((fonte) => (
            <li key={fonte.titulo}>
              {fonte.titulo} <span className="text-xs text-muted">({fonte.versao})</span>
            </li>
          ))}
        </ul>
      ),
    });
  }
  if (registro.decisao) {
    itens.push({ rotulo: "Decisão", valor: registro.decisao.descricao });
    if (registro.decisao.justificativa) {
      itens.push({ rotulo: "Justificativa", valor: registro.decisao.justificativa });
    }
  }

  return (
    <div id={id} className="py-4">
      {itens.length === 0 ? (
        <p className="text-sm text-muted">Sem detalhes adicionais para esta operação.</p>
      ) : (
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm leading-5 sm:grid-cols-[max-content_1fr]">
          {itens.map((item) => (
            <Fragment key={item.rotulo}>
              <dt className="text-xs text-muted sm:pt-0.5">{item.rotulo}</dt>
              <dd>{item.valor}</dd>
            </Fragment>
          ))}
        </dl>
      )}
    </div>
  );
}
