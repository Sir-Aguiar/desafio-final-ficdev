"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import MenuItem from "@mui/material/MenuItem";
import { RHFTextField, RHFSelect } from "@/components/rhf";
import { triagemSchema, tipos, type TriagemForm } from "../schemas/triagem";
import { classificarItem, encaminharItem, type Item } from "../acesso";
export function Triagem({
  item,
  onAtualizado,
}: {
  item: Item;
  onAtualizado: (item: Item) => void;
}) {
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<TriagemForm>({
    resolver: zodResolver(triagemSchema),
    defaultValues: {
      classificacao: (tipos as readonly string[]).includes(
        item.classificacao ?? item.tipo,
      )
        ? ((item.classificacao ?? item.tipo) as TriagemForm["classificacao"])
        : tipos[0],
      destino: "",
      justificativa: "",
    },
  });
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  async function salvar(dados: TriagemForm, encaminhar: boolean) {
    setErro("");
    setSucesso("");
    try {
      if (encaminhar && !dados.destino) throw new Error("Informe o destino.");
      const atualizado = encaminhar
        ? await encaminharItem(item, {
            destino: dados.destino,
            justificativa: dados.justificativa,
          })
        : await classificarItem(item, {
            classificacao: dados.classificacao,
            justificativa: dados.justificativa,
          });
      onAtualizado(atualizado);
      setSucesso("Registro salvo.");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao salvar.");
    }
  }
  return (
    <section className="flex flex-col gap-4 rounded-control bg-paper p-4 shadow-sm">
      <h2>Triagem da manifestação</h2>
      <p>
        Classificação sugerida: {item.classificacaoSugerida ?? "não informado"}
      </p>
      <p>Órgão sugerido: {item.orgaoSugerido ?? "não informado"}</p>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit((d) => salvar(d, false))}
      >
        <RHFSelect
          control={control}
          errors={errors}
          name="classificacao"
          label="Classificação"
        >
          {tipos.map((t) => (
            <MenuItem key={t} value={t}>
              {t}
            </MenuItem>
          ))}
        </RHFSelect>
        <RHFTextField
          control={control}
          errors={errors}
          name="destino"
          label="Destino do encaminhamento simulado"
        />
        <RHFTextField
          control={control}
          errors={errors}
          name="justificativa"
          label="Justificativa interna"
        />
        {erro && <Alert severity="error">{erro}</Alert>}
        {sucesso && <Alert severity="success">{sucesso}</Alert>}
        <div className="flex gap-2">
          <Button type="submit" variant="contained" disabled={isSubmitting}>
            Confirmar classificação
          </Button>
          <Button
            type="button"
            variant="outlined"
            disabled={isSubmitting}
            onClick={handleSubmit((d) => salvar(d, true))}
          >
            Encaminhar (simulado)
          </Button>
        </div>
      </form>
      <ul>
        {item.encaminhamentos.map((e, i) => (
          <li key={i}>
            {e.destino} — simulado em{" "}
            {new Date(e.registradoEm).toLocaleString("pt-BR")}
          </li>
        ))}
      </ul>
    </section>
  );
}
