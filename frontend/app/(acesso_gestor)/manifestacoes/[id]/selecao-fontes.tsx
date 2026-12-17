import { useState } from "react";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import { buscarFontes, type Fonte } from "../acesso";

export function SelecaoFontes({
  id,
  fontes,
  alterar,
  bloqueado,
}: {
  id: string;
  fontes: Fonte[];
  alterar: (fontes: Fonte[]) => void;
  bloqueado: boolean;
}) {
  const [busca, setBusca] = useState("");
  const [resultados, setResultados] = useState<(Fonte & { texto: string })[]>(
    [],
  );
  const [aviso, setAviso] = useState("");
  const [carregando, setCarregando] = useState(false);
  async function buscar() {
    setCarregando(true);
    setResultados([]);
    try {
      const itens = await buscarFontes(id, busca);
      setResultados(itens);
      setAviso(
        itens.length
          ? "Selecione até cinco trechos usados na resposta."
          : "Nenhum trecho vigente encontrado para este serviço.",
      );
    } catch {
      setAviso("Não foi possível buscar as fontes. Tente novamente.");
    } finally {
      setCarregando(false);
    }
  }
  return (
    <section
      className="flex flex-col gap-3 rounded-control bg-paper p-4 shadow-sm"
      aria-label="Fontes da minuta"
    >
      <h2 className="text-lg">Fontes da minuta</h2>
      {fontes.map((f, i) => (
        <div
          key={f.trecho_ref}
          className="flex items-center justify-between gap-2"
        >
          <span>
            {i + 1}. {f.titulo} · {f.versao}
          </span>
          <Button
            disabled={bloqueado}
            onClick={() =>
              alterar(fontes.filter((a) => a.trecho_ref !== f.trecho_ref))
            }
          >
            Remover
          </Button>
        </div>
      ))}
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void buscar();
        }}
      >
        <TextField
          className="grow"
          label="Título ou trecho do acervo"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          slotProps={{ htmlInput: { maxLength: 120 } }}
        />
        <Button
          type="submit"
          variant="outlined"
          disabled={bloqueado || carregando}
        >
          {carregando ? "Buscando…" : "Buscar fontes"}
        </Button>
      </form>
      <p role="status">{aviso}</p>
      {resultados.length > 0 && (
        <div className="max-h-80 overflow-y-auto">
          {resultados.map((f) => (
            <div className="mb-4 break-words" key={f.trecho_ref}>
              <strong>{f.titulo}</strong>
              <p>{f.texto}</p>
              <Button
                disabled={
                  bloqueado ||
                  fontes.length >= 5 ||
                  fontes.some((a) => a.trecho_ref === f.trecho_ref)
                }
                onClick={() => alterar([...fontes, f])}
              >
                Usar este trecho
              </Button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
