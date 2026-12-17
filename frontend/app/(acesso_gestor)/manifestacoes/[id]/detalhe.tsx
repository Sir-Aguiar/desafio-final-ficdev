"use client";
import { Anexos } from "./anexos";
import { DicionarioResposta } from "./dicionario-resposta";
import { Triagem } from "./triagem";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormLabel from "@mui/material/FormLabel";
import LinearProgress from "@mui/material/LinearProgress";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import TextField from "@mui/material/TextField";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  buscarItem,
  decidirItem,
  formatarDataHora,
  rotulosDoVeredito,
  salvarTexto,
  SemSessao,
  type Decisao,
  type Item,
  type Veredito,
} from "../acesso";

const cartao = "flex flex-col gap-4 rounded-control bg-paper p-4 shadow-sm";

const rotulosDaDecisao: Record<Decisao, string> = {
  APROVADA: "Aprovado",
  CORRECAO_SOLICITADA: "Correção pedida",
  REPROVADA: "Reprovado",
};

export function DetalheDoItem({ id }: { id: string }) {
  const router = useRouter();
  const [item, setItem] = useState<Item | null>(null);
  const [texto, setTexto] = useState("");
  const [justificativa, setJustificativa] = useState("");
  const [veredito, setVeredito] = useState<Veredito | "">("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);

  function tratar(falha: unknown) {
    if (falha instanceof SemSessao) router.replace("/login?sessao=invalida");
    else setErro(falha instanceof Error ? falha.message : "Falha ao concluir.");
  }

  useEffect(() => {
    buscarItem(id).then(
      (encontrado) => {
        setItem(encontrado);
        setTexto(encontrado.textoResposta);
      },
      (falha: unknown) => {
        if (falha instanceof SemSessao)
          router.replace("/login?sessao=invalida");
        else setErro("Não foi possível abrir o item.");
      },
    );
  }, [id, router]);

  async function executar(acao: () => Promise<Item>, mensagem: string) {
    setErro("");
    setAviso("");
    setOcupado(true);
    try {
      const atualizado = await acao();
      setItem(atualizado);
      setTexto(atualizado.textoResposta);
      setJustificativa("");
      setVeredito("");
      setAviso(mensagem);
    } catch (falha) {
      tratar(falha);
    } finally {
      setOcupado(false);
    }
  }

  if (!item) {
    return erro ? (
      <Alert severity="error">{erro}</Alert>
    ) : (
      <div className="w-full max-w-6xl">
        <LinearProgress aria-label="Carregando item" />
      </div>
    );
  }

  const decidir = (decisao: Decisao) =>
    executar(
      () => decidirItem(item, { decisao, texto, justificativa }),
      `Decisão registrada: ${rotulosDaDecisao[decisao]}.`,
    );
  const semJustificativa = !justificativa.trim();
  const solicitacao = item.fluxo === "solicitacao";
  const publicada = item.dicionario?.situacao === "RESPONDIDO";
  const bloquearDecisao = ocupado || publicada || !item.dicionario;
  const registrarVeredito = () =>
    veredito &&
    executar(
      () =>
        decidirItem(item, {
          decisao: "APROVADA",
          resultadoTriagem: veredito,
          texto,
          justificativa,
        }),
      `Veredito registrado: ${rotulosDoVeredito[veredito]}.`,
    );

  return (
    <div className="flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap justify-between gap-2">
        <Button component={Link} href="/manifestacoes">
          Voltar à lista
        </Button>
      </div>

      <section className={cartao} aria-label="Dados enviados">
        <h1 className="text-2xl leading-8">{item.protocolo}</h1>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          <dt className="text-muted">Situação</dt>
          <dd>
            {item.resultadoTriagem === "VIAVEL"
              ? "Viável"
              : item.resultadoTriagem === "NAO_VIAVEL"
                ? "Não viável"
                : item.situacao}
          </dd>
          {solicitacao ? (
            <>
              <dt className="text-muted">Cenário</dt>
              <dd>{item.cenario}</dd>
            </>
          ) : null}
          <dt className="text-muted">
            {solicitacao ? item.rotulos.indicacao : "Tipo"}
          </dt>
          <dd>{item.tipo}</dd>
          <dt className="text-muted">Município</dt>
          <dd>{item.municipio}</dd>
          <dt className="text-muted">Registrado em</dt>
          <dd>{formatarDataHora(item.abertoEm)}</dd>
          <dt className="text-muted">
            {item.fluxo === "solicitacao" ? "Motivo" : "Relato"}
          </dt>
          <dd className="break-words whitespace-pre-wrap">{item.relato}</dd>
          {item.fluxo === "solicitacao" ? (
            <>
              <dt className="text-muted">{item.rotulos.detalhe}</dt>
              <dd className="break-words">
                {item.medicamento ?? "não informado"}
              </dd>
              <dt className="text-muted">Nome para contato</dt>
              <dd className="break-words">
                {item.contatoNome ?? "não informado"}
              </dd>
              <dt className="text-muted">Telefone para contato</dt>
              <dd>{item.contatoTelefone ?? "não informado"}</dd>
              <dt className="text-muted">Veredito sugerido</dt>
              <dd>sem base para sugerir</dd>
              {item.justificativaTriagem ? (
                <>
                  <dt className="text-muted">Justificativa interna</dt>
                  <dd className="break-words">{item.justificativaTriagem}</dd>
                </>
              ) : null}
            </>
          ) : null}
        </dl>
      </section>

      <Anexos
        itemId={item.id}
        denuncia={item.tipo === "Denúncia"}
        aoFalhar={tratar}
      />

      {item.fluxo === "manifestacao" && (
        <Triagem key={item.versao} item={item} onAtualizado={setItem} />
      )}
      <DicionarioResposta dados={item.dicionario} />
      <section className={cartao} aria-label="Análise">
        {publicada && (
          <Alert severity="warning">
            Ao salvar uma alteração, a resposta publicada sai da consulta até
            que a nova versão seja aprovada.
          </Alert>
        )}
        <TextField
          label={
            item.fluxo === "solicitacao"
              ? "Minuta de resposta"
              : "Texto de resposta"
          }
          value={texto}
          onChange={(event) => setTexto(event.target.value)}
          multiline
          minRows={6}
          fullWidth
          slotProps={{ htmlInput: { maxLength: 3000 } }}
          helperText="Após a aprovação, o cidadão lê este texto ao consultar o protocolo."
        />
        <TextField
          label="Justificativa"
          value={justificativa}
          onChange={(event) => setJustificativa(event.target.value)}
          fullWidth
          slotProps={{ htmlInput: { maxLength: 500 } }}
          helperText={
            solicitacao
              ? "Obrigatória para não viável. Não é enviada ao cidadão."
              : "Obrigatória para pedir correção ou reprovar. Não é enviada ao cidadão."
          }
        />
        {solicitacao ? (
          <FormControl>
            <FormLabel id="veredito">Veredito</FormLabel>
            <RadioGroup
              row
              aria-labelledby="veredito"
              value={veredito}
              onChange={(event) => setVeredito(event.target.value as Veredito)}
            >
              {Object.entries(rotulosDoVeredito).map(([valor, rotulo]) => (
                <FormControlLabel
                  key={valor}
                  value={valor}
                  control={<Radio />}
                  label={rotulo}
                />
              ))}
            </RadioGroup>
          </FormControl>
        ) : null}
        {erro ? <Alert severity="error">{erro}</Alert> : null}
        {aviso ? <Alert severity="success">{aviso}</Alert> : null}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outlined"
            disabled={ocupado || !item.dicionario || texto.trim() === item.textoResposta.trim()}
            onClick={() =>
              executar(() => salvarTexto(item, texto), "Texto salvo.")
            }
          >
            Salvar texto
          </Button>
          {solicitacao ? (
            <Button
              variant="contained"
              disabled={
                bloquearDecisao ||
                !texto.trim() ||
                !veredito ||
                (veredito === "NAO_VIAVEL" && semJustificativa)
              }
              onClick={registrarVeredito}
            >
              Registrar veredito e liberar resposta
            </Button>
          ) : (
            <>
              <Button
                variant="contained"
                disabled={bloquearDecisao || !texto.trim()}
                onClick={() => decidir("APROVADA")}
              >
                {item.fluxo === "solicitacao" ? "Viável" : "Aprovar"}
              </Button>
              <Button
                variant="outlined"
                disabled={
                  bloquearDecisao || semJustificativa
                }
                style={{
                  display: item.fluxo === "solicitacao" ? "none" : undefined,
                }}
                onClick={() => decidir("CORRECAO_SOLICITADA")}
              >
                Pedir correção
              </Button>
              <Button
                variant="outlined"
                color="error"
                disabled={
                  bloquearDecisao || semJustificativa
                }
                onClick={() => decidir("REPROVADA")}
              >
                {item.fluxo === "solicitacao" ? "Não viável" : "Reprovar"}
              </Button>
            </>
          )}
        </div>
      </section>

      {item.historico.length > 0 && (
        <section className={cartao}>
          <h2>Histórico de movimentações</h2>
          <ul>
            {item.historico.map((m) => (
              <li key={m.id}>
                {m.situacaoNova} em {formatarDataHora(m.registradaEm)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {item.decisoes.length > 0 ? (
        <section className={cartao} aria-label="Histórico de decisões">
          <h2 className="text-lg">Histórico de decisões</h2>
          <ul className="flex flex-col gap-2">
            {item.decisoes.map((decisao) => (
              <li key={decisao.numero}>
                Versão {decisao.numero}: {rotulosDaDecisao[decisao.decisao]} por{" "}
                {decisao.autor ?? "servidor não identificado"} em{" "}
                {formatarDataHora(decisao.decididaEm)}
                {decisao.justificativa
                  ? `. Justificativa: ${decisao.justificativa}`
                  : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
