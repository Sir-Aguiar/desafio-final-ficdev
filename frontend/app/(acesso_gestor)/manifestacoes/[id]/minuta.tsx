"use client";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import { useEffect, useRef, useState } from "react";
import {
  buscarVersaoDaMinuta,
  ErroApi,
  formatarDataHora,
  listarVersoesDaMinuta,
  restaurarOriginalDaMinuta,
  salvarMinuta,
  type Item,
  type VersaoDaMinuta,
} from "../acesso";
import {
  contarCaracteres,
  LIMITE_MINUTA,
  sanitizarHtml,
} from "@/components/gestor/minuta-util";

const cartao = "flex flex-col gap-4 rounded-control bg-paper p-4 shadow-sm";
const botaoBarra =
  "min-w-10 rounded-control border border-primary px-2 py-1 text-sm text-primary hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const comandos: { rotulo: string; texto: string; executar: () => void }[] = [
  { rotulo: "Negrito", texto: "N", executar: () => document.execCommand("bold") },
  { rotulo: "Itálico", texto: "I", executar: () => document.execCommand("italic") },
  { rotulo: "Título", texto: "T1", executar: () => document.execCommand("formatBlock", false, "h2") },
  { rotulo: "Subtítulo", texto: "T2", executar: () => document.execCommand("formatBlock", false, "h3") },
  { rotulo: "Parágrafo", texto: "¶", executar: () => document.execCommand("formatBlock", false, "p") },
  { rotulo: "Lista com marcadores", texto: "•", executar: () => document.execCommand("insertUnorderedList") },
  { rotulo: "Lista numerada", texto: "1.", executar: () => document.execCommand("insertOrderedList") },
  { rotulo: "Desfazer", texto: "↶", executar: () => document.execCommand("undo") },
  { rotulo: "Refazer", texto: "↷", executar: () => document.execCommand("redo") },
];

const rotulosDeOrigem = { IA: "IA", GESTOR: "gestor" } as const;

function rotuloDaOrigem(origem: VersaoDaMinuta["origem"]) {
  return origem ? rotulosDeOrigem[origem] : "não informada";
}

/** Texto do erro do servidor ou orientação própria para 409. */
function mensagemDeFalha(falha: unknown): { texto: string; conflito: boolean } {
  if (falha instanceof ErroApi && falha.status === 409) {
    return {
      texto:
        "O item foi alterado por outra pessoa ou em outra aba. Recarregue para ver a versão atual. O texto digitado fica no editor.",
      conflito: true,
    };
  }
  return {
    texto: falha instanceof Error ? falha.message : "Falha ao salvar a minuta.",
    conflito: false,
  };
}

export function MinutaEditor({
  item,
  bloqueado,
  onAtualizado,
  onRecarregar,
  onSemSessao,
}: {
  item: Item;
  bloqueado: boolean;
  /** Recebe a versão nova do item (próximo `versao`) depois de salvar ou restaurar. */
  onAtualizado: (itemVersao: number) => Promise<void>;
  onRecarregar: () => Promise<void>;
  onSemSessao: (falha: unknown) => boolean;
}) {
  const editor = useRef<HTMLDivElement>(null);
  const [total, setTotal] = useState(() => contarCaracteres(item.textoResposta));
  const [sujo, setSujo] = useState(false);
  const [erro, setErro] = useState("");
  const [conflito, setConflito] = useState(false);
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [versoes, setVersoes] = useState<VersaoDaMinuta[]>([]);
  const [aberta, setAberta] = useState<VersaoDaMinuta | null>(null);

  // Define o conteúdo do editor só quando o texto do servidor muda (nada de HTML sem sanitizar).
  useEffect(() => {
    if (editor.current) {
      editor.current.innerHTML = sanitizarHtml(item.textoResposta);
    }
  }, [item.textoResposta, item.versao]);

  useEffect(() => {
    listarVersoesDaMinuta(item.id).then(setVersoes, (falha: unknown) => {
      if (!onSemSessao(falha)) setErro("Não foi possível carregar o histórico de versões.");
    });
  }, [item.id, item.versao, onSemSessao]);

  // Texto do servidor mudou: zera o contador e o "alterado" (ajuste durante a renderização).
  const [textoDoServidor, setTextoDoServidor] = useState(item.textoResposta);
  if (textoDoServidor !== item.textoResposta) {
    setTextoDoServidor(item.textoResposta);
    setTotal(contarCaracteres(item.textoResposta));
    setSujo(false);
  }

  const atual = () => sanitizarHtml(editor.current?.innerHTML ?? "");
  const acima = total > LIMITE_MINUTA;
  const semOriginal = !versoes.some((v) => v.origem === "IA");

  function aoDigitar() {
    setTotal(contarCaracteres(atual()));
    setSujo(true);
  }

  function aoColar(evento: React.ClipboardEvent<HTMLDivElement>) {
    evento.preventDefault();
    const html = evento.clipboardData.getData("text/html");
    const limpo = html
      ? sanitizarHtml(html)
      : sanitizarHtml(evento.clipboardData.getData("text/plain")).replace(/\n/g, "<br>");
    document.execCommand("insertHTML", false, limpo);
    aoDigitar();
  }

  async function executar(acao: () => Promise<{ itemVersao: number }>, mensagem: string) {
    setErro("");
    setAviso("");
    setConflito(false);
    setOcupado(true);
    try {
      const resposta = await acao();
      await onAtualizado(resposta.itemVersao);
      setAviso(mensagem);
    } catch (falha) {
      if (onSemSessao(falha)) return;
      const { texto, conflito: ehConflito } = mensagemDeFalha(falha);
      setErro(texto);
      setConflito(ehConflito);
    } finally {
      setOcupado(false);
    }
  }

  async function ver(numero: number) {
    setErro("");
    try {
      setAberta(await buscarVersaoDaMinuta(item.id, numero));
    } catch (falha) {
      if (!onSemSessao(falha)) setErro("Não foi possível abrir a versão.");
    }
  }

  const desabilitado = bloqueado || ocupado;

  return (
    <section className={cartao} aria-labelledby="titulo-minuta">
      <h2 id="titulo-minuta" className="text-lg">
        Minuta de resposta
      </h2>
      <div role="toolbar" aria-label="Formatação da minuta" className="flex flex-wrap gap-1">
        {comandos.map((c) => (
          <button
            key={c.rotulo}
            type="button"
            className={botaoBarra}
            aria-label={c.rotulo}
            title={c.rotulo}
            disabled={desabilitado}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              editor.current?.focus();
              c.executar();
              aoDigitar();
            }}
          >
            {c.texto}
          </button>
        ))}
      </div>
      <div
        ref={editor}
        role="textbox"
        aria-multiline="true"
        aria-label="Texto da minuta de resposta"
        aria-describedby="ajuda-minuta contador-minuta"
        contentEditable={!desabilitado}
        suppressContentEditableWarning
        tabIndex={0}
        onInput={aoDigitar}
        onPaste={aoColar}
        className="minuta min-h-40 rounded-control border border-muted bg-paper p-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&_h2]:text-xl [&_h2]:font-medium [&_h3]:text-lg [&_h3]:font-medium [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6"
      />
      <p id="ajuda-minuta" className="text-sm text-muted">
        Este texto será público após a aprovação. Não inclua dados pessoais, relato ou justificativa interna.
      </p>
      <p
        id="contador-minuta"
        className={`text-sm ${acima ? "font-medium text-error" : "text-muted"}`}
        role={acima ? "alert" : undefined}
      >
        {total.toLocaleString("pt-BR")} de {LIMITE_MINUTA.toLocaleString("pt-BR")} caracteres
        {acima ? ". Reduza o texto para salvar." : ""}
      </p>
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
      {aviso ? <Alert severity="success">{aviso}</Alert> : null}
      {["RESPONDIDO", "APROVADO"].includes(item.estado) && (
        <Alert severity="warning">
          Editar suspende a consulta do texto até nova aprovação.
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="contained"
          disabled={desabilitado || !sujo || acima || total === 0}
          onClick={() => void executar(() => salvarMinuta(item, atual()), "Minuta salva em uma nova versão.")}
        >
          Salvar minuta
        </Button>
        <Button
          variant="outlined"
          disabled={desabilitado || semOriginal}
          aria-describedby={semOriginal ? "sem-original" : undefined}
          onClick={() =>
            void executar(
              () => restaurarOriginalDaMinuta(item),
              "Texto original da IA restaurado em uma nova versão.",
            )
          }
        >
          Voltar ao original da IA
        </Button>
      </div>
      {semOriginal ? (
        <p id="sem-original" className="text-sm text-muted">
          Este item não tem versão gerada pela IA, por isso não há original para restaurar.
        </p>
      ) : null}

      <details>
        <summary className="cursor-pointer">Histórico de versões ({versoes.length})</summary>
        {versoes.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nenhuma versão da minuta registrada.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {versoes.map((v) => (
              <li key={v.numero} className="flex flex-wrap items-center gap-2">
                <span>
                  Versão {v.numero} · {rotuloDaOrigem(v.origem)} · {v.autor ?? "sem autor"} ·{" "}
                  {formatarDataHora(v.criadaEm)}
                  {v.publicadaEm ? " · publicada" : ""}
                </span>
                <Button size="small" onClick={() => void ver(v.numero)}>
                  Ver versão {v.numero}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {aberta ? (
          <div className="mt-3 flex flex-col gap-2" aria-live="polite">
            <h3 className="text-base font-medium">Versão {aberta.numero} (somente leitura)</h3>
            <div
              className="rounded-control border border-muted p-3 [&_h2]:text-xl [&_h3]:text-lg [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6"
              // Conteúdo passa por sanitizarHtml (apenas p, br, strong, em, h2, h3, ul, ol, li).
              dangerouslySetInnerHTML={{ __html: sanitizarHtml(aberta.conteudo ?? "") }}
            />
            <Button size="small" onClick={() => setAberta(null)}>
              Fechar versão
            </Button>
          </div>
        ) : null}
      </details>
    </section>
  );
}
