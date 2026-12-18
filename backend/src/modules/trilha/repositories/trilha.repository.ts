import type { ListaReplayDto } from '../dto/trilha.dto.js';
import type {
  Canal,
  EstadoAtendimento,
  PassoValido,
  Macroetapa,
} from '../trilha.tipos.js';

export type ResultadoGravacao = 'GRAVADO' | 'DUPLICADO' | 'SIGILO';

export type LinhaLista = {
  ref: string;
  estado: EstadoAtendimento;
  canal: Canal | null;
  inicio: Date;
  fluxo: string | null;
  desfecho: string | null;
  passos: number | null;
  falhas: number | null;
  protocolo: string | null;
};

export type Cabecalho = {
  atendimentoRef: string;
  canal: Canal;
  iniciadoEm: Date;
  ultimoEm: Date;
  fluxo: string | null;
  desfecho: string | null;
  processoId: string | null;
  protocolo: string | null;
};

export type LinhaPasso = {
  sequencia: number;
  ocorridoEm: Date;
  no: string;
  macroetapa: string;
  origem: string;
  passoAntes: string | null;
  passoDepois: string | null;
  decisao: string | null;
  ferramenta: string | null;
  motor: string;
  resultado: string;
  duracaoMs: number;
  tentativa: number | null;
  tentativaMaximo: number | null;
  codigoErro: string | null;
  fontes: unknown;
  referencias: unknown;
  versaoFluxo: string;
  modelo: string | null;
  tokensEntrada: number | null;
  tokensSaida: number | null;
  custoUsd: number | null;
};

export type SomaMacroetapa = {
  macroetapa: Macroetapa;
  passos: number;
  duracaoMs: number;
  falhas: number;
  novasTentativas: number;
};

export type SomaTotal = {
  tokensEntrada: number;
  tokensSaida: number;
  custoUsd: number;
};

export abstract class TrilhaRepository {
  /** Idempotente por `chave`. Atendimento com marca SIGILO nunca grava. */
  abstract gravar(passo: PassoValido, em: Date): Promise<ResultadoGravacao>;
  abstract marcarSigilo(ref: string, canal: Canal): Promise<void>;
  abstract listar(
    filtros: ListaReplayDto,
  ): Promise<{ linhas: LinhaLista[]; total: number }>;
  /** `null` quando o id não existe (nem como trilha, nem como processo). */
  abstract estadoDe(ref: string): Promise<EstadoAtendimento | null>;
  abstract cabecalho(ref: string): Promise<Cabecalho | null>;
  abstract passos(ref: string, de: number, limite: number): Promise<LinhaPasso[]>;
  abstract somas(
    ref: string,
  ): Promise<{
    porMacroetapa: SomaMacroetapa[];
    total: SomaTotal;
    ultimaMacroetapa: Macroetapa | null;
  }>;
  /** Visão geral do protocolo, lida da auditoria que já existe (EventoAuditoria). */
  abstract auditoriaDe(
    processoId: string,
  ): Promise<{ eventos: number; falhas: number; revisaoHumana: number }>;
  abstract titulosDeDocumentos(ids: string[]): Promise<Map<string, string>>;
  abstract registrarAcesso(usuarioRef: string, ref: string): Promise<void>;
  /** Apaga em lotes o que passou do prazo ou perdeu o processo. Devolve contagens. */
  abstract apagarVencidos(
    corte: Date,
    lote: number,
  ): Promise<{ passos: number; atendimentos: number; sigilos: number }>;
}
