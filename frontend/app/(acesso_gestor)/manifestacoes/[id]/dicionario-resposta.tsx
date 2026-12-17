import Alert from "@mui/material/Alert";
import { formatarDataHora, rotulosDoVeredito, type Item } from "../acesso";

const campos: Record<string, string> = {
  tipo: "Tipo",
  municipio: "Município",
  relato: "Relato",
  medicamento: "Detalhe do serviço",
};

export function DicionarioResposta({ dados }: { dados: Item["dicionario"] }) {
  if (!dados)
    return (
      <Alert severity="error">Dicionário inválido. Revisão bloqueada.</Alert>
    );

  return (
    <section
      className="flex flex-col gap-3 rounded-control bg-paper p-4 shadow-sm"
      aria-label="Dicionário de resposta"
    >
      <h2 className="text-lg">
        Dicionário de resposta · Versão {dados.versao}
      </h2>
      <p className="text-sm text-muted">
        {dados.servico_codigo} · {dados.situacao.replaceAll("_", " ")} · Esquema{" "}
        {dados.versao_esquema} · {formatarDataHora(dados.gerado_em)}
      </p>
      {dados.verificacoes.map((v) => (
        <p key={v.codigo}>{v.detalhe}</p>
      ))}
      {dados.pendencias.map((p, i) => (
        <p key={i}>
          {p.tipo.replaceAll("_", " ")} · {p.requisito_ou_campo} ({p.situacao})
        </p>
      ))}
      <p>
        Resultado proposto —{" "}
        {dados.resultado_proposto
          ? rotulosDoVeredito[dados.resultado_proposto.triagem]
          : "Ainda não informado"}
      </p>
      {dados.resultado_proposto && (
        <p>Triagem de documentação, não é decisão oficial.</p>
      )}
      {dados.revisao && (
        <p className="break-words">
          {dados.revisao.decisao.replaceAll("_", " ")} em{" "}
          {formatarDataHora(dados.revisao.data)} · Revisor{" "}
          {dados.revisao.responsavel}
        </p>
      )}
      <details>
        <summary className="cursor-pointer">
          Dados extraídos, fontes e minuta salva
        </summary>
        <dl className="mt-3 flex flex-col gap-2 break-words">
          {Object.entries(dados.dados_extraidos).map(([nome, campo]) => (
            <div key={nome}>
              <dt className="font-medium">{campos[nome] ?? nome}</dt>
              <dd>{campo?.valor ?? "Não informado"}</dd>
              {campo && (
                <dd className="text-sm text-muted">Origem — {campo.origem}</dd>
              )}
            </div>
          ))}
          <dt className="font-medium">Fontes documentais</dt>
          {dados.fontes.length ? (
            dados.fontes.map((f) => (
              <dd key={f.documento_id + f.trecho_ref}>
                {f.titulo} · {f.versao} · {f.trecho_ref}
              </dd>
            ))
          ) : (
            <dd>Nenhuma fonte vinculada.</dd>
          )}
          <dt className="font-medium">Minuta salva</dt>
          <dd className="whitespace-pre-wrap">
            {dados.minuta_resposta ?? "Sem minuta."}
          </dd>
        </dl>
      </details>
    </section>
  );
}
