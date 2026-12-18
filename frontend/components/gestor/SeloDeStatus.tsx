import { type EstiloDeStatus, type IconeDeStatus } from "./status";

const desenhos: Record<IconeDeStatus, string> = {
  caixa: "M4 4h16v6h-5a3 3 0 0 1-6 0H4zM4 12h4a5 5 0 0 0 8 0h4v8H4z",
  lupa: "M10 3a7 7 0 1 0 4.2 12.6l5.1 5.1 1.4-1.4-5.1-5.1A7 7 0 0 0 10 3zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10z",
  relogio: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 5v5.4l3.5 2.1-1 1.7L11 13V7z",
  pausa: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM9 8h2v8H9zm4 0h2v8h-2z",
  olho: "M12 5C6.5 5 2.7 9 1 12c1.7 3 5.5 7 11 7s9.300-4 11-7c-1.700-3-5.500-7-11-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8z",
  lapis: "M3 17.2V21h3.8L18 9.800 14.200 6zM20.700 7a1 1 0 0 0 0-1.400l-2.300-2.300a1 1 0 0 0-1.400 0l-1.800 1.800L19 8.800z",
  alerta: "M12 2 1 21h22zm-1 7h2v6h-2zm0 8h2v2h-2z",
  confere: "M9 16.200 4.800 12l-1.400 1.400L9 19 21 7l-1.400-1.400z",
  "confere-duplo": "M1.500 13.500 6 18l1.400-1.400-4.500-4.500zM17.800 5.600 9.500 13.900l1.400 1.400 8.300-8.300zM22 5.600 11 16.600l1.400 1.400 11-11z",
  arquivo: "M3 3h18v4H3zM4 9h16v12H4zm5 3v2h6v-2z",
  xis: "M19 6.400 17.600 5 12 10.600 6.400 5 5 6.400 10.600 12 5 17.600 6.400 19 12 13.400 17.600 19 19 17.600 13.400 12z",
};

export function SeloDeStatus({ estilo }: { estilo: EstiloDeStatus }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap"
      style={{ backgroundColor: estilo.fundo, color: estilo.texto }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d={desenhos[estilo.icone]} />
      </svg>
      {estilo.rotulo}
    </span>
  );
}
