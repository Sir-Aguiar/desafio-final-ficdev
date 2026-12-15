"use client";

import Alert from "@mui/material/Alert";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  buscarServico,
  mensagemDaFalha,
  type ServicoDetalhe,
  type Vinculo,
} from "./acesso";
import { DadosServico } from "./dados";
import { RequisitosServico } from "./requisitos";
import { VinculosServico } from "./vinculos";

export function FichaServico() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const [servico, setServico] = useState<ServicoDetalhe | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(Boolean(id));
  const [pedido, setPedido] = useState(0);

  useEffect(() => {
    if (!id) return;
    const atual = { cancelado: false };
    buscarServico(id)
      .then((resultado) => {
        if (!atual.cancelado) {
          setServico(resultado);
          setErro("");
        }
      })
      .catch((error: unknown) => {
        if (!atual.cancelado) {
          setServico(null);
          setErro(mensagemDaFalha(error).message);
        }
      })
      .finally(() => {
        if (!atual.cancelado) setCarregando(false);
      });
    return () => {
      atual.cancelado = true;
    };
  }, [id, pedido]);

  function guardarVinculo(vinculo: Vinculo) {
    setServico((atual) => {
      if (!atual) return atual;
      const restantes = atual.categorias.filter(
        (item) => item.categoriaCodigo !== vinculo.categoriaCodigo,
      );
      return { ...atual, categorias: [...restantes, vinculo] };
    });
  }

  return (
    <div className="flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Link href="/servicos/consulta" className="text-sm font-medium text-primary">
          Voltar para a consulta
        </Link>
        <h1 className="text-2xl leading-8">{servico?.nome ?? "Serviço"}</h1>
        <p className="text-base leading-6 text-muted">
          Edite o cadastro, as categorias e os requisitos documentais.
        </p>
      </header>

      {!id ? <Alert severity="error">Serviço inválido.</Alert> : null}
      {erro ? (
        <Alert
          severity="error"
          action={
            <button
              type="button"
              className="text-sm font-medium"
              onClick={() => {
                setCarregando(true);
                setPedido((valor) => valor + 1);
              }}
            >
              Tentar de novo
            </button>
          }
        >
          {erro}
        </Alert>
      ) : null}
      {carregando && !servico ? <p className="text-base">Carregando serviço.</p> : null}

      {servico ? (
        <>
          <DadosServico
            key={servico.id}
            servico={servico}
            onSalvo={(salvo) =>
              setServico((atual) => (atual ? { ...atual, ...salvo } : atual))
            }
          />
          <VinculosServico
            key={servico.id}
            servico={servico}
            onSalvo={guardarVinculo}
          />
          <RequisitosServico servicoId={servico.id} />
        </>
      ) : null}
    </div>
  );
}
