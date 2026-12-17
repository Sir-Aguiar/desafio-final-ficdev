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
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { RHFTextField } from "@/components/rhf";
import {
  mensagemDaFalha,
  nomeDaCategoria,
  obterRelatorio,
  salvarVersao,
  type Indicador,
  type Relatorio,
  type TipoDecisao,
} from "../acesso";
import { GerarMinutaModal } from "../modal/gerar";
import { obterPdf } from "../acesso";
import { DecisaoModal } from "../modal/decisao";
import { minutaSchema, type MinutaForm } from "../schemas/minuta";
import {
  ChipSituacao,
  formatarDataHora,
  formatarPeriodo,
  rotulosDaDecisao,
} from "../situacao";

const cartao =
  "flex flex-col gap-4 rounded-control bg-paper p-6 shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

const numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

function valorDoIndicador(indicador: Indicador) {
  if (indicador.valor === null) return "Sem dados";
  const valor = numero.format(indicador.valor);
  return indicador.unidade === "%"
    ? `${valor}%`
    : `${valor} ${indicador.unidade}`;
}

function ultimaVersao(relatorio: Relatorio) {
  return relatorio.versoes[relatorio.versoes.length - 1];
}

export function RevisaoDoRelatorio({ id }: { id: string }) {
  const [relatorio, setRelatorio] = useState<Relatorio | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [pedido, setPedido] = useState(0);

  useEffect(() => {
    let ativo = true;

    void (async () => {
      setCarregando(true);
      setErro("");
      try {
        const recebido = await obterRelatorio(id);
        if (ativo) setRelatorio(recebido);
      } catch (error) {
        if (!ativo) return;
        setRelatorio(null);
        setErro(mensagemDaFalha(error).message);
      } finally {
        if (ativo) setCarregando(false);
      }
    })();

    return () => {
      ativo = false;
    };
  }, [id, pedido]);

  return (
    <div className="flex w-full max-w-6xl flex-col gap-6">
      <div>
        <Button component={Link} href="/painel/relatorios" size="small">
          Voltar para relatórios
        </Button>
      </div>

      {carregando ? <LinearProgress aria-label="Carregando relatório" /> : null}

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

      {relatorio && relatorio.fontes?.length > 0 && (
        <section className={cartao}>
          <h2>Fontes do pacote gerencial</h2>
          <ul>
            {relatorio.fontes.map((f) => (
              <li key={`${f.documentoId}:${f.versao}`}>
                {f.documentoId} — versão {f.versao}
              </li>
            ))}
          </ul>
        </section>
      )}
      {relatorio ? (
        <Conteudo
          key={`${relatorio.id}-${ultimaVersao(relatorio).versao}-${relatorio.situacao}`}
          relatorio={relatorio}
          onAtualizado={setRelatorio}
        />
      ) : null}
    </div>
  );
}

function Conteudo({
  relatorio,
  onAtualizado,
}: {
  relatorio: Relatorio;
  onAtualizado: (relatorio: Relatorio) => void;
}) {
  const atual = ultimaVersao(relatorio);
  const editavel = relatorio.situacao === "AGUARDANDO_REVISAO";
  const [decisao, setDecisao] = useState<TipoDecisao | null>(null);
  const [editando, setEditando] = useState(false);

  const {
    control,
    clearErrors,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<MinutaForm>({
    resolver: zodResolver(minutaSchema),
    defaultValues: { texto: atual.texto },
    reValidateMode: "onChange",
  });

  async function salvar(dados: MinutaForm) {
    clearErrors("root");
    try {
      const novo = await salvarVersao(relatorio.id, atual.versao, dados.texto);
      onAtualizado(novo);
    } catch (error) {
      setError("root", { message: mensagemDaFalha(error).message });
    }
  }

  const [gerar, setGerar] = useState(false);
  const [pdf, setPdf] = useState("");
  const [falhaPdf, setFalhaPdf] = useState("");
  const [ocupado, setOcupado] = useState(false);
  useEffect(
    () => () => {
      if (pdf) URL.revokeObjectURL(pdf);
    },
    [pdf],
  );
  async function abrirPdf(previa: boolean) {
    setOcupado(true);
    setFalhaPdf("");
    try {
      const url = URL.createObjectURL(await obterPdf(relatorio.id, previa));
      if (previa) setPdf(url);
      else {
        const link = document.createElement("a");
        link.href = url;
        link.download = "minuta-gerencial-" + relatorio.periodo.inicio + ".pdf";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    } catch (e) {
      setFalhaPdf(mensagemDaFalha(e).message);
    } finally {
      setOcupado(false);
    }
  }
  const decisaoFinal = [...relatorio.decisoes].reverse()[0];

  return (
    <>
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl leading-8">
            Relatório gerencial de {formatarPeriodo(relatorio.periodo)}
          </h1>
          <ChipSituacao situacao={relatorio.situacao} />
        </div>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm leading-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-muted">Categoria</dt>
            <dd>{nomeDaCategoria(relatorio.filtros)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Versão da minuta</dt>
            <dd>{atual.versao}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Dados extraídos em</dt>
            <dd>{formatarDataHora(relatorio.versaoDados.extraidoEm)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Último evento nos dados</dt>
            <dd>
              {relatorio.versaoDados.ultimoEventoEm
                ? formatarDataHora(relatorio.versaoDados.ultimoEventoEm)
                : "Sem registros"}
            </dd>
          </div>
        </dl>
        <p>
          Situações da fila e distribuição atual —{" "}
          {relatorio.filtros.situacoes?.join(", ") || "Todas"} ·{" "}
          {relatorio.versaoIndicadores}
        </p>
      </header>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={ocupado || isDirty}
          onClick={() => (pdf ? setPdf("") : abrirPdf(true))}
        >
          {pdf ? "Fechar prévia" : "Prévia do PDF"}
        </Button>
        {relatorio.situacao === "APROVADO" && (
          <Button disabled={ocupado} onClick={() => abrirPdf(false)}>
            Baixar PDF aprovado
          </Button>
        )}
        {["EM_CORRECAO", "REPROVADO"].includes(relatorio.situacao) && (
          <Button onClick={() => setGerar(true)}>Gerar nova versão</Button>
        )}
      </div>
      {ocupado && <LinearProgress />}
      {falhaPdf && <Alert severity="error">{falhaPdf}</Alert>}
      {pdf && !isDirty && (
        <iframe
          title="Prévia da minuta"
          className="w-full h-[75vh]"
          src={pdf}
        />
      )}
      <GerarMinutaModal
        open={gerar}
        anterior={relatorio}
        onClose={() => setGerar(false)}
        onGerada={() => window.location.reload()}
      />

      {relatorio.situacao === "APROVADO" && decisaoFinal ? (
        <Alert severity="success">
          Versão {decisaoFinal.versao} aprovada por {decisaoFinal.revisor} em{" "}
          {formatarDataHora(decisaoFinal.decididaEm)}. É a versão disponível ao
          gestor.
        </Alert>
      ) : null}
      {relatorio.situacao === "EM_CORRECAO" ? (
        <Alert severity="warning">
          Correção solicitada. Gere uma nova versão para revisão.
        </Alert>
      ) : null}
      {relatorio.situacao === "REPROVADO" ? (
        <Alert severity="error">
          Relatório reprovado. A publicação está bloqueada. Para este período,
          gere uma nova minuta.
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section aria-labelledby="titulo-indicadores" className={cartao}>
          <div className="flex flex-col gap-1">
            <h2
              id="titulo-indicadores"
              className="text-xl leading-6 font-medium"
            >
              Indicadores usados
            </h2>
            <p className="text-xs leading-4 text-muted">
              Valores calculados pelo sistema. Confira se o texto usa exatamente
              estes números.
            </p>
          </div>
          <TableContainer>
            <Table size="small" aria-labelledby="titulo-indicadores">
              <TableHead>
                <TableRow>
                  <TableCell>Indicador</TableCell>
                  <TableCell align="right">Valor</TableCell>
                  <TableCell>Base</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {relatorio.indicadores.map((indicador) => (
                  <TableRow key={indicador.id}>
                    <TableCell>{indicador.nome}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      {valorDoIndicador(indicador)}
                    </TableCell>
                    <TableCell>
                      <span className="block text-sm">
                        {indicador.denominador}
                      </span>
                      {indicador.n !== null ? (
                        <span className="block text-xs text-muted">
                          n = {numero.format(indicador.n)}
                        </span>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {relatorio.limitacoes.length > 0 ? (
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-medium">Limitações</h3>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-5 text-muted">
                {relatorio.limitacoes.map((limitacao) => (
                  <li key={limitacao}>{limitacao}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <section aria-labelledby="titulo-minuta" className={cartao}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-col gap-1">
              <h2 id="titulo-minuta" className="text-xl leading-6 font-medium">
                Minuta · versão {atual.versao}
              </h2>
              <p className="text-xs leading-4 text-muted">
                {atual.origem === "GERADA"
                  ? "Gerada automaticamente"
                  : `Editada por ${atual.autor}`}{" "}
                em {formatarDataHora(atual.criadaEm)}
              </p>
            </div>
            {editavel && !editando ? (
              <Button variant="outlined" onClick={() => setEditando(true)}>
                Editar texto
              </Button>
            ) : null}
          </div>

          {editavel && editando ? (
            <form
              className="flex flex-col gap-4"
              onSubmit={handleSubmit(salvar)}
              noValidate
            >
              {errors.root?.message ? (
                <Alert severity="error">{errors.root.message}</Alert>
              ) : null}
              <RHFTextField
                control={control}
                name="texto"
                label="Texto da minuta"
                errors={errors}
                multiline
                minRows={14}
                disabled={isSubmitting}
                helperText="Salvar uma edição cria uma nova versão, que precisa ser revisada."
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  onClick={() => {
                    reset();
                    clearErrors("root");
                    setEditando(false);
                  }}
                  disabled={isSubmitting}
                >
                  Cancelar edição
                </Button>
                <Button
                  type="submit"
                  variant="outlined"
                  disabled={!isDirty}
                  loading={isSubmitting}
                >
                  Salvar nova versão
                </Button>
              </div>
            </form>
          ) : (
            <div className="text-base leading-7 whitespace-pre-wrap">
              {atual.texto}
            </div>
          )}
        </section>
      </div>

      {editavel ? (
        <section
          aria-labelledby="titulo-decisao"
          className={`${cartao} sm:flex-row sm:items-center sm:justify-between`}
        >
          <div className="flex flex-col gap-1">
            <h2 id="titulo-decisao" className="text-xl leading-6 font-medium">
              Decisão sobre a versão {atual.versao}
            </h2>
            <p
              className={
                editando
                  ? "text-xs leading-4 text-error"
                  : "text-xs leading-4 text-muted"
              }
            >
              {editando
                ? "Salve ou cancele a edição do texto antes de decidir."
                : "Aprovar este relatório não aprova nenhuma solicitação individual."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outlined"
              color="error"
              disabled={editando}
              onClick={() => setDecisao("REPROVADO")}
            >
              Reprovar
            </Button>
            <Button
              variant="outlined"
              disabled={editando}
              onClick={() => setDecisao("CORRECAO")}
            >
              Solicitar correção
            </Button>
            <Button
              variant="contained"
              disabled={editando}
              onClick={() => setDecisao("APROVADO")}
            >
              Aprovar versão {atual.versao}
            </Button>
          </div>
        </section>
      ) : null}

      <Historico relatorio={relatorio} />

      <DecisaoModal
        decisao={decisao}
        relatorioId={relatorio.id}
        versao={atual.versao}
        onClose={() => setDecisao(null)}
        onDecidido={(novo) => {
          setDecisao(null);
          onAtualizado(novo);
        }}
      />
    </>
  );
}

type Evento = {
  chave: string;
  quando: string;
  titulo: string;
  detalhe: string | null;
};

function Historico({ relatorio }: { relatorio: Relatorio }) {
  const eventos: Evento[] = [
    ...relatorio.versoes.map((versao) => ({
      chave: `versao-${versao.versao}`,
      quando: versao.criadaEm,
      titulo:
        versao.origem === "GERADA"
          ? `Versão ${versao.versao} gerada automaticamente`
          : `Versão ${versao.versao} editada por ${versao.autor}`,
      detalhe: null,
    })),
    ...relatorio.decisoes.map((decisao) => ({
      chave: decisao.id,
      quando: decisao.decididaEm,
      titulo: `${decisao.revisor} · ${rotulosDaDecisao[decisao.decisao]} a versão ${decisao.versao}`,
      detalhe: decisao.justificativa,
    })),
  ].sort((a, b) => Date.parse(b.quando) - Date.parse(a.quando));

  return (
    <section aria-labelledby="titulo-historico" className={cartao}>
      <h2 id="titulo-historico" className="text-xl leading-6 font-medium">
        Histórico
      </h2>
      <ol className="flex flex-col gap-4">
        {eventos.map((evento) => (
          <li
            key={evento.chave}
            className="flex flex-col gap-1 border-l-2 border-primary/30 pl-4"
          >
            <span className="text-xs text-muted">
              {formatarDataHora(evento.quando)}
            </span>
            <span className="text-sm leading-5 font-medium">
              {evento.titulo}
            </span>
            {evento.detalhe ? (
              <span className="text-sm leading-5 text-muted">
                {evento.detalhe}
              </span>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
