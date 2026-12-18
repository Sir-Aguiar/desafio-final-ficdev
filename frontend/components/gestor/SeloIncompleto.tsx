import { SeloDeStatus } from "./SeloDeStatus";
import { estiloIncompleto } from "./status";

/** Contrato da trilha B: `informacoesIncompletas` (boolean). Ainda não ligado à API. */
export function SeloIncompleto({
  informacoesIncompletas,
}: {
  informacoesIncompletas?: boolean;
}) {
  return informacoesIncompletas ? <SeloDeStatus estilo={estiloIncompleto} /> : null;
}
