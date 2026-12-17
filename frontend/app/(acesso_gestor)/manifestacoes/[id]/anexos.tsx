"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  abrirAnexo,
  apagarAnexo,
  formatarDataHora,
  listarAnexos,
  reprocessarAnexo,
  type Anexo,
  type EstadoDoAnexo,
} from "../acesso";

const rotulosDoTipo = {
  IMAGEM: "Imagem",
  AUDIO: "Áudio",
  VIDEO: "Vídeo",
} as const;

const rotulosDoEstado: Record<EstadoDoAnexo, string> = {
  RECEBIDO: "Recebido, aguardando análise",
  EM_PROCESSAMENTO: "Em processamento",
  PROCESSADO: "Processado",
  SEM_TEXTO: "Processado sem texto",
  FALHOU: "Falhou",
  EVIDENCIA: "Evidência: análise em segundo plano",
};

const rotulosDoDetalhe: Record<string, string> = {
  TEMPO_ESGOTADO: "tempo esgotado",
  TEMPO_ESGOTADO_FINAL: "tempo esgotado também em segundo plano",
  ARQUIVO_INVALIDO: "arquivo inválido ou corrompido",
  ARQUIVO_AUSENTE: "arquivo ausente",
  FERRAMENTA_FALHOU: "a leitura automática falhou",
  FERRAMENTA_INDISPONIVEL: "leitura automática indisponível",
};

const emAndamento: EstadoDoAnexo[] = ["RECEBIDO", "EM_PROCESSAMENTO"];

function tamanho(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function Anexos({
  itemId,
  denuncia,
  aoFalhar,
}: {
  itemId: string;
  denuncia: boolean;
  aoFalhar: (falha: unknown) => void;
}) {
  const [anexos, setAnexos] = useState<Anexo[] | null>(null);
  const [aberto, setAberto] = useState<{ id: string; url: string } | null>(
    null,
  );
  const [aviso, setAviso] = useState("");
  const [confirmados, setConfirmados] = useState<string[]>([]);

  // `aoFalhar` muda a cada render do pai: guardado à parte para não recarregar a lista.
  const falhar = useRef(aoFalhar);
  useEffect(() => {
    falhar.current = aoFalhar;
  });
  const carregar = useCallback(
    () =>
      listarAnexos(itemId).then(setAnexos, (f: unknown) => falhar.current(f)),
    [itemId],
  );

  useEffect(() => {
    void carregar();
  }, [carregar]);

  // Enquanto algum anexo é processado, atualiza o estado sozinho.
  const pendente = anexos?.some((a) => emAndamento.includes(a.estado)) ?? false;
  useEffect(() => {
    if (!pendente) return;
    const relogio = setInterval(() => void carregar(), 5000);
    return () => clearInterval(relogio);
  }, [pendente, carregar]);

  useEffect(
    () => () => {
      if (aberto) URL.revokeObjectURL(aberto.url);
    },
    [aberto],
  );

  if (!anexos || anexos.length === 0) return null;

  async function ver(anexo: Anexo) {
    setAviso("");
    try {
      const arquivo = await abrirAnexo(anexo.id);
      setAberto({ id: anexo.id, url: URL.createObjectURL(arquivo) });
    } catch (falha) {
      aoFalhar(falha);
    }
  }

  async function baixar(anexo: Anexo) {
    try {
      const url = URL.createObjectURL(await abrirAnexo(anexo.id, true));
      const ancora = document.createElement("a");
      ancora.href = url;
      ancora.download = `anexo-${anexo.id}`;
      ancora.click();
      // B-5: o navegador pode ainda estar lendo o blob quando o clique retorna.
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (falha) {
      aoFalhar(falha);
    }
  }

  async function acao(fazer: () => Promise<void>, mensagem: string) {
    setAviso("");
    try {
      await fazer();
      setAviso(mensagem);
      await carregar();
    } catch (falha) {
      aoFalhar(falha);
    }
  }

  return (
    <section
      className="flex flex-col gap-4 rounded-control bg-paper p-4 shadow-sm"
      aria-label="Anexos"
    >
      <h2 className="text-lg">Anexos do cidadão ({anexos.length})</h2>
      <p className="text-muted">
        Arquivos enviados pelo cidadão, sempre disponíveis no original. O texto
        extraído é automático, pode conter erros e não decide nada: a decisão é
        sua.
      </p>
      {aviso ? <Alert severity="success">{aviso}</Alert> : null}
      <ul className="flex flex-col gap-4">
        {anexos.map((anexo) => (
          <li key={anexo.id} className="flex flex-col gap-2 border-t pt-4">
            <p>
              <strong>{rotulosDoTipo[anexo.tipo]}</strong>,{" "}
              {tamanho(anexo.tamanhoBytes)}, recebido em{" "}
              {formatarDataHora(anexo.recebidoEm)}
            </p>
            {anexo.excluidoEm ? (
              <p>Arquivo apagado em {formatarDataHora(anexo.excluidoEm)}.</p>
            ) : (
              <>
                <p>
                  Estado: {rotulosDoEstado[anexo.estado]}
                  {anexo.detalhe && rotulosDoDetalhe[anexo.detalhe]
                    ? ` (${rotulosDoDetalhe[anexo.detalhe]})`
                    : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={() => ver(anexo)}
                    aria-label={`Ver ${rotulosDoTipo[anexo.tipo].toLowerCase()} recebido em ${formatarDataHora(anexo.recebidoEm)}`}
                  >
                    {denuncia && anexo.tipo !== "AUDIO"
                      ? "Ver (conteúdo sensível)"
                      : "Ver"}
                  </Button>
                  <Button onClick={() => baixar(anexo)}>Baixar original</Button>
                  <Button
                    disabled={emAndamento.includes(anexo.estado)}
                    onClick={() =>
                      acao(
                        () => reprocessarAnexo(anexo.id),
                        "Anexo enviado para novo processamento.",
                      )
                    }
                  >
                    Reprocessar
                  </Button>
                  {confirmados.includes(anexo.id) ? (
                    <Button
                      color="error"
                      onClick={() =>
                        acao(() => apagarAnexo(anexo.id), "Anexo apagado.")
                      }
                    >
                      Confirmar exclusão
                    </Button>
                  ) : (
                    <Button
                      color="error"
                      onClick={() =>
                        setConfirmados((atuais) => [...atuais, anexo.id])
                      }
                    >
                      Apagar
                    </Button>
                  )}
                </div>
                {aberto?.id === anexo.id ? (
                  anexo.tipo === "IMAGEM" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={aberto.url}
                      alt="Imagem enviada pelo cidadão"
                      className="max-h-96 object-contain"
                    />
                  ) : anexo.tipo === "AUDIO" ? (
                    <audio
                      controls
                      src={aberto.url}
                      aria-label="Áudio enviado pelo cidadão"
                    />
                  ) : (
                    <video
                      controls
                      src={aberto.url}
                      aria-label="Vídeo enviado pelo cidadão"
                      className="max-h-96"
                    />
                  )
                ) : null}
                {anexo.textoExtraido ? (
                  <div>
                    <h3 className="text-base">
                      Texto extraído automaticamente, pode conter erros
                    </h3>
                    <p className="break-words whitespace-pre-wrap">
                      {anexo.textoExtraido}
                    </p>
                  </div>
                ) : null}
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
