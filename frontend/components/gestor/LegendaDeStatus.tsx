import { SeloDeStatus } from "./SeloDeStatus";
import {
  estadosDeStatus,
  estiloIncompleto,
  estiloReprovada,
  triagemDeStatus,
} from "./status";

export function LegendaDeStatus() {
  const estilos = [
    ...Object.values(estadosDeStatus),
    estiloReprovada,
    triagemDeStatus.VIAVEL,
    triagemDeStatus.NAO_VIAVEL,
    estiloIncompleto,
  ];
  return (
    <ul aria-label="Legenda de status" className="flex flex-wrap gap-2 p-4">
      {estilos.map((estilo) => (
        <li key={estilo.rotulo}>
          <SeloDeStatus estilo={estilo} />
        </li>
      ))}
    </ul>
  );
}
