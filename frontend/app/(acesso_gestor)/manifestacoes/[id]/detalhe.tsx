"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import MenuItem from "@mui/material/MenuItem";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { RHFSelect, RHFTextField } from "@/components/rhf";
import {
  assuntos,
  confirmarTriagem,
  itensDeComplementacao,
  mensagemDaFalha,
  nomeDoMunicipio,
  nomeDoSetor,
  obterManifestacao,
  setores,
  type Classificacao,
  type ItemDeComplementacao,
  type Manifestacao,
  type Movimentacao,
} from "../acesso";
import { ComplementacaoModal } from "../modal/complementacao";
import { RetomadaModal } from "../modal/retomada";
import {
  ChipSituacao,
  formatarDataHora,
  nomeDaManifestacao,
  rotulosDaDecisao,
  rotulosDaModalidade,
  rotulosDaOrigem,
  rotulosDaPendencia,
  rotulosDaSituacao,
  rotulosDoEvento,
  rotulosDoTipo,
} from "../rotulos";
import {
  tiposDeManifestacao,
  triagemSchema,
  type TriagemForm,
} from "../schemas/triagem";

const cartao =
  "flex flex-col gap-4 rounded-control bg-paper p-6 shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

function rotuloDoItem(item: string) {
  return itensDeComplementacao[item as ItemDeComplementacao]?.rotulo ?? item;
}

function textoDaClassificacao(classificacao: Classificacao) {
  return `${rotulosDoTipo[classificacao.tipo]} · ${classificacao.assunto} · ${nomeDoSetor(classificacao.setor)}`;
}

export function DetalheDaManifestacao({ id }: { id: string }) {
  const [manifestacao, setManifestacao] = useState<Manifestacao | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [pedido, setPedido] = useState(0);

  useEffect(() => {
    let ativo = true;

    void (async () => {
      setCarregando(true);
      setErro("");
      try {
        const recebida = await obterManifestacao(id);
        if (ativo) setManifestacao(recebida);
      } catch (error) {
        if (!ativo) return;
        setManifestacao(null);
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
        <Button component={Link} href="/manifestacoes" size="small">
          Voltar para manifestações
        </Button>
      </div>

      {carregando ? <LinearProgress aria-label="Carregando manifestação" /> : null}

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

      {manifestacao ? (
        <Conteudo
          key={`${manifestacao.id}-${manifestacao.revisao}`}
          manifestacao={manifestacao}
          onAtualizada={setManifestacao}
        />
      ) : null}
    </div>
  );
}

function Conteudo({
  manifestacao,
  onAtualizada,
}: {
  manifestacao: Manifestacao;
  onAtualizada: (manifestacao: Manifestacao) => void;
}) {
  const [complementando, setComplementando] = useState(false);
  const [retomando, setRetomando] = useState(false);
  const classificacao =
    manifestacao.classificacaoConfirmada ?? manifestacao.classificacaoSugerida;
  const anonima = manifestacao.modalidade === "ANONIMA";
  const podeComplementar =
    !anonima &&
    (manifestacao.situacao === "EM_TRIAGEM" || manifestacao.situacao === "EM_ANALISE");
  const ultimoPasso = manifestacao.movimentacoes[manifestacao.movimentacoes.length - 1];

  return (
    <>
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl leading-8">
            {nomeDaManifestacao(manifestacao.protocolo)}
          </h1>
          <ChipSituacao situacao={manifestacao.situacao} />
        </div>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm leading-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-muted">Tipo</dt>
            <dd>{rotulosDoTipo[classificacao.tipo]}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Assunto</dt>
            <dd>{classificacao.assunto}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Modalidade</dt>
            <dd>{rotulosDaModalidade[manifestacao.modalidade]}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Município do fato</dt>
            <dd>{nomeDoMunicipio(manifestacao.municipioIbge)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Setor responsável</dt>
            <dd>{nomeDoSetor(manifestacao.setorAtual)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Registrada em</dt>
            <dd>{formatarDataHora(manifestacao.abertaEm)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Serviço</dt>
            <dd>{manifestacao.servico.nome}</dd>
          </div>
          {manifestacao.encerradaEm ? (
            <div>
              <dt className="text-xs text-muted">Concluída em</dt>
              <dd>{formatarDataHora(manifestacao.encerradaEm)}</dd>
            </div>
          ) : null}
        </dl>
      </header>

      {manifestacao.modalidade === "SIGILOSA" ? (
        <Alert severity="info">
          Manifestação sigilosa. A identidade do manifestante é protegida e não
          aparece nesta tela.
        </Alert>
      ) : null}
      {anonima ? (
        <Alert severity="info">
          Manifestação anônima. Não há protocolo nem canal de retorno: não é
          possível pedir complementação nem enviar resposta ao manifestante.
        </Alert>
      ) : null}

      {manifestacao.situacao === "AGUARDANDO_COMPLEMENTO" ? (
        <Alert
          severity="warning"
          action={
            <Button color="inherit" size="small" onClick={() => setRetomando(true)}>
              Retomar análise
            </Button>
          }
        >
          Aguardando complementação do manifestante. Quando ele responder,
          retome a análise.
        </Alert>
      ) : null}
      {manifestacao.situacao === "ENCERRADO" && ultimoPasso?.motivo ? (
        <Alert severity="info">Encerrada. {ultimoPasso.motivo}</Alert>
      ) : null}
      {manifestacao.situacao === "ERRO_PROCESSAMENTO" ? (
        <Alert severity="error">
          O processamento automático falhou. A manifestação será retomada pelo
          sistema do ponto em que parou.
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="titulo-relato" className={cartao}>
            <h2 id="titulo-relato" className="text-xl leading-6 font-medium">
              Relato
            </h2>
            <p className="text-base leading-7 whitespace-pre-wrap">{manifestacao.relato}</p>
            {manifestacao.anexos.length > 0 ? (
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-medium">Anexos</h3>
                <ul className="flex flex-col gap-1 text-sm leading-5">
                  {manifestacao.anexos.map((anexo) => (
                    <li key={anexo.nome}>
                      {anexo.nome}{" "}
                      <span className="text-xs text-muted">
                        ({anexo.formato}, {anexo.tamanhoKb} KB)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-muted">Sem anexos.</p>
            )}
          </section>

          {manifestacao.situacao === "EM_TRIAGEM" ? (
            <Triagem
              manifestacao={manifestacao}
              onAtualizada={onAtualizada}
              onComplementar={() => setComplementando(true)}
              podeComplementar={podeComplementar}
            />
          ) : (
            <section aria-labelledby="titulo-classificacao" className={cartao}>
              <h2 id="titulo-classificacao" className="text-xl leading-6 font-medium">
                Classificação
              </h2>
              <dl className="flex flex-col gap-2 text-sm leading-5">
                <div>
                  <dt className="text-xs text-muted">Sugerida automaticamente</dt>
                  <dd>{textoDaClassificacao(manifestacao.classificacaoSugerida)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Confirmada na triagem</dt>
                  <dd>
                    {manifestacao.classificacaoConfirmada
                      ? textoDaClassificacao(manifestacao.classificacaoConfirmada)
                      : "Ainda não confirmada."}
                  </dd>
                </div>
              </dl>
              {podeComplementar ? (
                <div>
                  <Button variant="outlined" onClick={() => setComplementando(true)}>
                    Pedir complementação
                  </Button>
                </div>
              ) : null}
            </section>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="titulo-pendencias" className={cartao}>
            <h2 id="titulo-pendencias" className="text-xl leading-6 font-medium">
              Pendências
            </h2>
            {manifestacao.pendencias.length === 0 ? (
              <p className="text-sm text-muted">Nenhuma pendência registrada.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {manifestacao.pendencias.map((pendencia) => (
                  <li key={pendencia.id} className="flex flex-col gap-0.5 text-sm leading-5">
                    <span className="font-medium">{rotuloDoItem(pendencia.item)}</span>
                    <span className="text-xs text-muted">
                      {rotulosDaPendencia[pendencia.tipo]} · pedida em{" "}
                      {formatarDataHora(pendencia.abertaEm)}
                    </span>
                    <span
                      className={
                        pendencia.resolvidaEm ? "text-xs text-success" : "text-xs text-warning"
                      }
                    >
                      {pendencia.resolvidaEm
                        ? `Atendida em ${formatarDataHora(pendencia.resolvidaEm)}`
                        : "Aguardando o manifestante"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="titulo-resposta" className={cartao}>
            <h2 id="titulo-resposta" className="text-xl leading-6 font-medium">
              Resposta ao manifestante
            </h2>
            <Resposta manifestacao={manifestacao} />
          </section>
        </div>
      </div>

      <Historico movimentacoes={manifestacao.movimentacoes} />

      <ComplementacaoModal
        open={complementando}
        manifestacao={manifestacao}
        onClose={() => setComplementando(false)}
        onConcluido={(nova) => {
          setComplementando(false);
          onAtualizada(nova);
        }}
      />
      <RetomadaModal
        open={retomando}
        manifestacao={manifestacao}
        onClose={() => setRetomando(false)}
        onConcluido={(nova) => {
          setRetomando(false);
          onAtualizada(nova);
        }}
      />
    </>
  );
}

function Triagem({
  manifestacao,
  onAtualizada,
  onComplementar,
  podeComplementar,
}: {
  manifestacao: Manifestacao;
  onAtualizada: (manifestacao: Manifestacao) => void;
  onComplementar: () => void;
  podeComplementar: boolean;
}) {
  const sugerida = manifestacao.classificacaoSugerida;
  const schema = useMemo(() => triagemSchema(sugerida), [sugerida]);
  const {
    control,
    clearErrors,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TriagemForm>({
    resolver: zodResolver(schema),
    defaultValues: { ...sugerida, justificativa: "" },
    reValidateMode: "onChange",
  });

  const [tipo, assunto, setor] = useWatch({
    control,
    name: ["tipo", "assunto", "setor"],
  });
  const corrigida =
    tipo !== sugerida.tipo || assunto !== sugerida.assunto || setor !== sugerida.setor;

  async function confirmar(dados: TriagemForm) {
    clearErrors("root");
    try {
      onAtualizada(await confirmarTriagem(manifestacao.id, manifestacao.revisao, dados));
    } catch (error) {
      setError("root", { message: mensagemDaFalha(error).message });
    }
  }

  return (
    <section aria-labelledby="titulo-triagem" className={cartao}>
      <div className="flex flex-col gap-1">
        <h2 id="titulo-triagem" className="text-xl leading-6 font-medium">
          Triagem
        </h2>
        <p className="text-xs leading-4 text-muted">
          Confira a classificação sugerida automaticamente. Corrija o que for
          preciso e encaminhe ao setor responsável.
        </p>
      </div>
      <form className="flex flex-col gap-4" onSubmit={handleSubmit(confirmar)} noValidate>
        {errors.root?.message ? (
          <Alert severity="error">{errors.root.message}</Alert>
        ) : null}
        <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
          <RHFSelect
            control={control}
            name="tipo"
            label="Tipo"
            errors={errors}
            disabled={isSubmitting}
          >
            {tiposDeManifestacao.map((opcao) => (
              <MenuItem key={opcao} value={opcao}>
                {rotulosDoTipo[opcao]}
              </MenuItem>
            ))}
          </RHFSelect>
          <RHFSelect
            control={control}
            name="assunto"
            label="Assunto"
            errors={errors}
            disabled={isSubmitting}
          >
            {assuntos.map((opcao) => (
              <MenuItem key={opcao} value={opcao}>
                {opcao}
              </MenuItem>
            ))}
          </RHFSelect>
        </div>
        <RHFSelect
          control={control}
          name="setor"
          label="Encaminhar para"
          errors={errors}
          disabled={isSubmitting}
        >
          {Object.entries(setores).map(([codigo, nome]) => (
            <MenuItem key={codigo} value={codigo}>
              {nome}
            </MenuItem>
          ))}
        </RHFSelect>
        <RHFTextField
          control={control}
          name="justificativa"
          label={corrigida ? "Motivo da correção" : "Observação (opcional)"}
          errors={errors}
          multiline
          minRows={2}
          disabled={isSubmitting}
          helperText={
            corrigida
              ? "Você alterou a classificação sugerida. Explique o motivo."
              : "Obrigatória só se você alterar a classificação sugerida."
          }
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-4 text-muted">
            {podeComplementar
              ? "Faltam informações para encaminhar? Peça complementação ao manifestante."
              : "Manifestação anônima: não é possível pedir complementação."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outlined"
              disabled={!podeComplementar || isSubmitting}
              onClick={onComplementar}
            >
              Pedir complementação
            </Button>
            <Button type="submit" variant="contained" loading={isSubmitting}>
              Confirmar e encaminhar
            </Button>
          </div>
        </div>
      </form>
    </section>
  );
}

function Resposta({ manifestacao }: { manifestacao: Manifestacao }) {
  const versao = manifestacao.respostas[manifestacao.respostas.length - 1];
  if (manifestacao.modalidade === "ANONIMA") {
    return (
      <p className="text-sm text-muted">
        Manifestações anônimas não recebem resposta individual.
      </p>
    );
  }
  if (!versao) {
    return (
      <p className="text-sm text-muted">
        A resposta é redigida depois da análise do setor responsável.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted">
        Versão {versao.numero} · redigida em {formatarDataHora(versao.criadaEm)}
      </p>
      <p className="text-base leading-7 whitespace-pre-wrap">{versao.conteudo}</p>
      <p className="text-sm leading-5">
        {versao.decisao
          ? `${rotulosDaDecisao[versao.decisao]} por ${versao.revisor} em ${formatarDataHora(versao.decididaEm ?? versao.criadaEm)}.`
          : "Aguardando revisão de um servidor."}
        {versao.publicadaEm
          ? ` Enviada ao manifestante em ${formatarDataHora(versao.publicadaEm)}.`
          : ""}
      </p>
      {versao.justificativa ? (
        <p className="text-sm leading-5 text-muted">{versao.justificativa}</p>
      ) : null}
    </div>
  );
}

function descricaoDoPasso(passo: Movimentacao) {
  if (passo.evento === "ABERTURA") {
    return `Registrada pelo ${rotulosDaOrigem[passo.origem].toLowerCase()}.`;
  }
  if (passo.evento === "TRANSFERENCIA") {
    return `${nomeDoSetor(passo.setorAnterior)} → ${nomeDoSetor(passo.setorNovo)}`;
  }
  const de = passo.situacaoAnterior ? rotulosDaSituacao[passo.situacaoAnterior] : "";
  return `${de} → ${rotulosDaSituacao[passo.situacaoNova]}`;
}

function Historico({ movimentacoes }: { movimentacoes: Movimentacao[] }) {
  const passos = [...movimentacoes].reverse();
  return (
    <section aria-labelledby="titulo-historico" className={cartao}>
      <h2 id="titulo-historico" className="text-xl leading-6 font-medium">
        Histórico
      </h2>
      <ol className="flex flex-col gap-4">
        {passos.map((passo) => (
          <li
            key={passo.revisao}
            className="flex flex-col gap-1 border-l-2 border-primary/30 pl-4"
          >
            <span className="text-xs text-muted">
              {formatarDataHora(passo.registradaEm)} ·{" "}
              {passo.responsavel ?? rotulosDaOrigem[passo.origem]}
            </span>
            <span className="text-sm leading-5 font-medium">
              {rotulosDoEvento[passo.evento]}: {descricaoDoPasso(passo)}
            </span>
            {passo.motivo ? (
              <span className="text-sm leading-5 text-muted">{passo.motivo}</span>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
