import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ApplicationError } from '../../common/errors/application-error.js';
import { EnvService } from '../../config/env.service.js';
import { CATALOGOS, VERSAO_FLUXO } from './catalogo-nos.js';
import type { DetalheReplayDto, ListaReplayDto } from './dto/trilha.dto.js';
import { TrilhaRepository } from './repositories/trilha.repository.js';
import {
  comLacunas,
  fontesDe,
  paraItem,
  resumir,
} from './replay.js';
import {
  AVISO_SEM_TRILHA,
  AVISO_SIGILO,
  passoSchema,
  type CatalogoResposta,
  type Canal,
  type Desfecho,
  type DetalheResposta,
  type Fluxo,
  type GravacaoResposta,
  type ListaResposta,
  type PassoEntrada,
  type PassoValido,
} from './trilha.tipos.js';

const MESES_RETENCAO = 12;
const LOTE_RETENCAO = 1000;
const INTERVALO_RETENCAO_MS = 6 * 60 * 60 * 1000;
/** Sem desfecho depois de 24 h (prazo da coleta): o atendimento foi abandonado. */
const PRAZO_ABANDONO_MS = 24 * 60 * 60 * 1000;

export { VERSAO_FLUXO };

/** Passo que o backend emite pelo `ConversaService`. Mesmo contrato do endpoint. */
export type NovoPasso = PassoEntrada;

@Injectable()
export class TrilhaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TrilhaService.name);
  private readonly filas = new Map<string, Promise<void>>();
  private relogio?: NodeJS.Timeout;

  constructor(
    @Inject(TrilhaRepository) private readonly repo: TrilhaRepository,
    @Inject(EnvService) private readonly env: EnvService,
  ) {}

  onModuleInit() {
    this.relogio = setInterval(
      () => void this.executarRetencao(),
      INTERVALO_RETENCAO_MS,
    );
    this.relogio.unref();
  }

  onModuleDestroy() {
    clearInterval(this.relogio);
  }

  get ativa() {
    return this.env.get('TRILHA_ATIVA');
  }

  /**
   * Interface do backend (F-81, F-85). Nunca lança erro, nunca espera o banco:
   * os passos de um atendimento entram numa fila em ordem. A falha vira log
   * técnico (só o nome do erro), nunca texto do cidadão.
   */
  registrarPasso(passo: NovoPasso): void {
    try {
      if (!this.ativa) return;
      const valido = passoSchema.safeParse(passo);
      if (!valido.success) {
        this.logger.warn('Passo da trilha recusado pelo esquema.');
        return;
      }
      this.enfileirar(valido.data.atendimentoRef, () => this.gravar(valido.data));
    } catch (erro) {
      this.registrarFalha('registrar', erro);
    }
  }

  /** Marca o atendimento como SIGILO (denúncia). Mesma garantia de `registrarPasso`. */
  marcarSigilo(atendimentoRef: string, canal: Canal): void {
    try {
      if (!this.ativa) return;
      this.enfileirar(atendimentoRef, () =>
        this.repo.marcarSigilo(atendimentoRef, canal),
      );
    } catch (erro) {
      this.registrarFalha('marcar sigilo', erro);
    }
  }

  /** Espera a fila esvaziar (desligamento e testes). */
  async drenar() {
    while (this.filas.size) await Promise.all(this.filas.values());
  }

  private enfileirar(ref: string, trabalho: () => Promise<unknown>) {
    const anterior = this.filas.get(ref) ?? Promise.resolve();
    const atual: Promise<void> = anterior
      .then(() => trabalho())
      .then(
        () => undefined,
        (erro: unknown) => this.registrarFalha('gravar', erro),
      )
      .finally(() => {
        if (this.filas.get(ref) === atual) this.filas.delete(ref);
      });
    this.filas.set(ref, atual);
  }

  private registrarFalha(acao: string, erro: unknown) {
    this.logger.error(
      `Falha ao ${acao} passo da trilha (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
    );
  }

  /** Gravação do endpoint (n8n). Idempotente pela `chave`. */
  async gravar(passo: PassoValido): Promise<GravacaoResposta> {
    if (!this.ativa) return { status: 'DESLIGADA' };
    if (passo.sigilo) {
      await this.repo.marcarSigilo(passo.atendimentoRef, passo.canal);
      return { status: 'SIGILO' };
    }
    return { status: await this.repo.gravar(passo, new Date()) };
  }

  async executarRetencao(agora = new Date()) {
    try {
      const corte = new Date(agora);
      corte.setMonth(corte.getMonth() - MESES_RETENCAO);
      const apagados = await this.repo.apagarVencidos(corte, LOTE_RETENCAO);
      if (apagados.passos || apagados.atendimentos || apagados.sigilos)
        this.logger.log(
          `Retenção da trilha: ${apagados.passos} passos, ${apagados.atendimentos} resumos e ${apagados.sigilos} marcas apagados.`,
        );
      return apagados;
    } catch (erro) {
      this.registrarFalha('aplicar a retenção do', erro);
      return null;
    }
  }

  // ---- leitura (painel do gestor)

  catalogo(versao?: string): CatalogoResposta {
    const catalogo = CATALOGOS[versao ?? VERSAO_FLUXO];
    if (!catalogo) throw new ApplicationError(404, 'Versão do fluxo não encontrada.');
    return catalogo;
  }

  async listar(filtros: ListaReplayDto): Promise<ListaResposta> {
    if (filtros.inicio && filtros.fim && filtros.fim < filtros.inicio)
      throw new ApplicationError(400, 'Informe período válido.');
    const { linhas, total } = await this.repo.listar(filtros);
    return {
      itens: linhas.map(paraItem),
      total,
      page: filtros.page,
      limit: filtros.limit,
      totalPages: Math.max(1, Math.ceil(total / filtros.limit)),
    };
  }

  async detalhe(
    ref: string,
    consulta: DetalheReplayDto,
    usuarioRef: string,
  ): Promise<DetalheResposta> {
    const estado = await this.repo.estadoDe(ref);
    if (!estado) throw new ApplicationError(404, 'Atendimento não encontrado.');
    // O acesso é registrado também para SIGILO, só com servidor, atendimento e data.
    await this.repo.registrarAcesso(usuarioRef, ref);
    if (estado === 'SIGILO')
      return { estado, atendimentoRef: ref, aviso: AVISO_SIGILO };
    const cab = await this.repo.cabecalho(ref);
    if (estado === 'SEM_TRILHA' || !cab)
      return { estado: 'SEM_TRILHA', atendimentoRef: ref, aviso: AVISO_SEM_TRILHA };

    const [linhas, somas] = await Promise.all([
      this.repo.passos(ref, consulta.de, consulta.limite),
      this.repo.somas(ref),
    ]);
    const trecho = linhas.slice(0, consulta.limite);
    const proximo = linhas.length > consulta.limite ? linhas[consulta.limite]!.sequencia : null;
    const titulos = await this.repo.titulosDeDocumentos([
      ...new Set(trecho.flatMap((l) => fontesDe(l.fontes).map((f) => f.documentoId))),
    ]);
    const desfecho: Desfecho | 'EM_ANDAMENTO' =
      (cab.desfecho as Desfecho | null) ??
      (Date.now() - cab.ultimoEm.getTime() > PRAZO_ABANDONO_MS
        ? 'ABANDONADO'
        : 'EM_ANDAMENTO');
    const auditoria = cab.processoId
      ? await this.repo.auditoriaDe(cab.processoId)
      : null;
    const macroetapas = resumir(
      somas.porMacroetapa,
      somas.ultimaMacroetapa,
      desfecho === 'EM_ANDAMENTO',
      auditoria,
    );
    const totais = macroetapas.reduce(
      (t, m) => ({
        passos: t.passos + m.passos,
        duracaoMs: t.duracaoMs + m.duracaoMs,
        falhas: t.falhas + m.falhas,
        novasTentativas: t.novasTentativas + m.novasTentativas,
      }),
      { passos: 0, duracaoMs: 0, falhas: 0, novasTentativas: 0 },
    );
    return {
      estado: 'COM_TRILHA',
      atendimentoRef: ref,
      canal: cab.canal,
      fluxo: cab.fluxo as Fluxo | null,
      desfecho,
      iniciadoEm: cab.iniciadoEm.toISOString(),
      ultimoEm: cab.ultimoEm.toISOString(),
      versaoFluxo: trecho[0]?.versaoFluxo ?? VERSAO_FLUXO,
      protocolo: cab.protocolo,
      processoId: cab.processoId,
      passos: comLacunas(trecho, consulta.de, titulos),
      proximo,
      resumo: { macroetapas, auditoria, totais: { ...totais, ...somas.total } },
    };
  }
}
