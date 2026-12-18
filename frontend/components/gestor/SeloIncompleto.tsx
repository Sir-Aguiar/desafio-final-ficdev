import { SeloDeStatus } from "./SeloDeStatus";
import { estiloIncompleto } from "./status";

/** Ligado a `informacoesIncompletas` da lista e do detalhe. */
export function SeloIncompleto({
  informacoesIncompletas,
}: {
  informacoesIncompletas?: boolean;
}) {
  return informacoesIncompletas ? <SeloDeStatus estilo={estiloIncompleto} /> : null;
}
