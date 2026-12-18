"use client";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormLabel from "@mui/material/FormLabel";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import TextField from "@mui/material/TextField";
import { useState } from "react";
import { SeloIncompleto } from "@/components/gestor/SeloIncompleto";
import {
  fraseConfere,
  frasesDeConfirmacao,
} from "@/components/gestor/minuta-util";
import {
  confirmarVeredito,
  ErroApi,
  formatarDataHora,
  rotulosDoVeredito,
  SemSessao,
  type EsferaDaFonte,
  type Item,
  type Veredito,
} from "../acesso";

const cartao = "flex flex-col gap-4 rounded-control bg-paper p-4 shadow-sm";

const rotulosDeEsfera: Record<EsferaDaFonte, string> = {
  ESTADUAL: "estadual",
  NACIONAL: "nacional",
  NAO_INFORMADA: "esfera não informada",
};

/** Estado do formulário reinicia quando o item muda (`key` no pai). */
export function PreVeredito({
  item,
  bloqueado,
  onConfirmado,
  onSemSessao,
  onRecarregar,
}: {
  item: Item;
  bloqueado: boolean;
  onConfirmado: (atualizado: Item) => void;
  onSemSessao: (falha: unknown) => boolean;
  onRecarregar: () => Promise<void>;
}) {
  const sugerido = item.preVeredito ?? null;
  const [veredito, setVeredito] = useState<Veredito | "">(sugerido ?? "");
  const [analise, setAnalise] = useState(item.analise ?? "");
  const [justificativa, setJustificativa] = useState("");
  const [frase, setFrase] = useState("");
  const [erro, setErro] = useState("");
  const [conflito, setConflito] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const motivos = item.motivosIncompletosTexto ?? [];
  const confirmacao = item.confirmacao ?? null;
  const exigeJustificativa = veredito === "NAO_VIAVEL" && !justificativa.trim();
  const fraseOk = veredito !== "" && fraseConfere(frase, veredito);
  const podeConfirmar = !bloqueado && !ocupado && fraseOk && !exigeJustificativa;
  const erroDaFrase =
    veredito && frase.trim() && !fraseOk
      ? `Digite exatamente "${frasesDeConfirmacao[veredito]}".`
      : "";

  function trocarVeredito(novo: Veredito) {
    setVeredito(novo);
    setFrase("");
    setErro("");
  }

  async function confirmar() {
    if (!veredito) return;
    setErro("");
    setConflito(false);
    setOcupado(true);
    try {
      const atualizado = await confirmarVeredito(item, {
        veredito,
        analise: analise.trim() || undefined,
        justificativa: justificativa.trim() || undefined,
        frase,
      });
      onConfirmado(atualizado);
    } catch (falha) {
      if (onSemSessao(falha) || falha instanceof SemSessao) return;
      if (falha instanceof ErroApi && falha.status === 409) {
        setConflito(true);
        setErro("O item foi alterado por outra pessoa. Recarregue antes de confirmar.");
      } else {
        setErro(falha instanceof Error ? falha.message : "Não foi possível confirmar.");
      }
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className={cartao} aria-labelledby="titulo-preveredito">
      <h2 id="titulo-preveredito" className="text-lg">
        Pré-veredito
      </h2>

      {item.informacoesIncompletas ? (
        <Alert severity="warning" role="alert">
          <div className="flex flex-wrap items-center gap-2">
            <SeloIncompleto informacoesIncompletas />
            <span>Informações incompletas para pré-veredito automático. Confira antes de confirmar.</span>
          </div>
          {motivos.length > 0 ? (
            <ul className="mt-2 list-disc pl-5">
              {motivos.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          ) : null}
        </Alert>
      ) : null}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <dt className="text-muted">Sugestão da IA</dt>
        <dd>
          {sugerido
            ? sugerido === "VIAVEL"
              ? "Viável (apto)"
              : "Não viável (inapto)"
            : item.preVereditoPendente
              ? "Sendo gerado. Atualize a página em instantes."
              : "Sem sugestão automática. Decida manualmente."}
        </dd>
        {item.analise ? (
          <>
            <dt className="text-muted">Análise</dt>
            <dd className="break-words whitespace-pre-wrap">{item.analise}</dd>
          </>
        ) : null}
        <dt className="text-muted">Fontes</dt>
        <dd>
          {item.fontes && item.fontes.length > 0 ? (
            <ul className="list-disc pl-5">
              {item.fontes.map((f) => (
                <li key={f.documentoId}>
                  {f.titulo} ({rotulosDeEsfera[f.esfera]})
                </li>
              ))}
            </ul>
          ) : (
            "Nenhuma fonte encontrada no acervo."
          )}
        </dd>
      </dl>

      {confirmacao ? (
        <Alert severity="success">
          Veredito confirmado: {rotulosDoVeredito[confirmacao.veredito]}, por{" "}
          {confirmacao.confirmadoPor ?? "servidor não identificado"} em{" "}
          {formatarDataHora(confirmacao.confirmadoEm)}.
          {confirmacao.analise ? ` Análise: ${confirmacao.analise}` : ""}
          {confirmacao.justificativa ? ` Justificativa: ${confirmacao.justificativa}` : ""}
        </Alert>
      ) : null}

      <fieldset className="flex flex-col gap-4 border-0 p-0" disabled={bloqueado}>
        <legend className="mb-2 text-base font-medium">
          {confirmacao ? "Confirmar de novo (substitui a confirmação)" : "Confirmar veredito"}
        </legend>
        <FormControl>
          <FormLabel id="veredito-final">Veredito</FormLabel>
          <RadioGroup
            row
            aria-labelledby="veredito-final"
            value={veredito}
            onChange={(e) => trocarVeredito(e.target.value as Veredito)}
          >
            {Object.entries(rotulosDoVeredito).map(([valor, rotulo]) => (
              <FormControlLabel key={valor} value={valor} control={<Radio />} label={rotulo} />
            ))}
          </RadioGroup>
        </FormControl>
        <TextField
          label="Análise"
          value={analise}
          onChange={(e) => setAnalise(e.target.value)}
          multiline
          minRows={3}
          fullWidth
          slotProps={{ htmlInput: { maxLength: 4000 } }}
          helperText="Você pode editar a análise sugerida."
        />
        <TextField
          label="Justificativa"
          value={justificativa}
          onChange={(e) => setJustificativa(e.target.value)}
          fullWidth
          required={veredito === "NAO_VIAVEL"}
          slotProps={{ htmlInput: { maxLength: 500 } }}
          helperText="Obrigatória para não viável. Não é enviada ao cidadão."
        />
        {veredito ? (
          <p className="rounded-control bg-canvas p-2 text-sm" aria-live="polite">
            Você vai confirmar: <strong>{rotulosDoVeredito[veredito]}</strong>
            {analise.trim() ? `. Análise: ${analise.trim()}` : ". Sem análise."}
          </p>
        ) : null}
        <TextField
          label={veredito ? `Digite "${frasesDeConfirmacao[veredito]}" para confirmar` : "Escolha o veredito para liberar a confirmação"}
          value={frase}
          onChange={(e) => setFrase(e.target.value)}
          disabled={!veredito}
          fullWidth
          autoComplete="off"
          error={Boolean(erroDaFrase)}
          helperText={erroDaFrase || " "}
          slotProps={{ htmlInput: { "aria-invalid": Boolean(erroDaFrase) } }}
        />
        {erro ? (
          <Alert
            severity="error"
            action={
              conflito ? (
                <Button color="inherit" size="small" onClick={() => void onRecarregar()}>
                  Recarregar
                </Button>
              ) : undefined
            }
          >
            {erro}
          </Alert>
        ) : null}
        <div>
          <Button variant="contained" disabled={!podeConfirmar} onClick={() => void confirmar()}>
            Confirmar
          </Button>
        </div>
      </fieldset>
    </section>
  );
}
