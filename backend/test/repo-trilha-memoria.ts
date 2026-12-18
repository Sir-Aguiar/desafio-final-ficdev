import {
  TrilhaRepository,
  type ResultadoGravacao,
} from '../src/modules/trilha/repositories/trilha.repository.js';
import type { Canal, PassoValido } from '../src/modules/trilha/trilha.tipos.js';

/** Repositório em memória só para testes: guarda o que o serviço grava. */
export class RepoTrilhaMemoria extends TrilhaRepository {
  gravados: PassoValido[] = [];
  sigilos = new Map<string, Canal>();
  falhar = false;

  gravar(passo: PassoValido): Promise<ResultadoGravacao> {
    if (this.falhar) return Promise.reject(new Error('banco fora'));
    if (this.sigilos.has(passo.atendimentoRef)) return Promise.resolve('SIGILO');
    if (this.gravados.some((p) => p.chave === passo.chave))
      return Promise.resolve('DUPLICADO');
    this.gravados.push(passo);
    return Promise.resolve('GRAVADO');
  }
  marcarSigilo(ref: string, canal: Canal) {
    if (this.falhar) return Promise.reject(new Error('banco fora'));
    this.sigilos.set(ref, canal);
    return Promise.resolve();
  }
  listar() {
    return Promise.resolve({ linhas: [], total: 0 });
  }
  estadoDe() {
    return Promise.resolve(null);
  }
  cabecalho() {
    return Promise.resolve(null);
  }
  passos() {
    return Promise.resolve([]);
  }
  somas() {
    return Promise.resolve({
      porMacroetapa: [],
      total: { tokensEntrada: 0, tokensSaida: 0, custoUsd: 0 },
      ultimaMacroetapa: null,
    });
  }
  auditoriaDe() {
    return Promise.resolve({ eventos: 0, falhas: 0, revisaoHumana: 0 });
  }
  titulosDeDocumentos() {
    return Promise.resolve(new Map<string, string>());
  }
  registrarAcesso() {
    return Promise.resolve();
  }
  apagarVencidos() {
    return Promise.resolve({ passos: 0, atendimentos: 0, sigilos: 0 });
  }
}
