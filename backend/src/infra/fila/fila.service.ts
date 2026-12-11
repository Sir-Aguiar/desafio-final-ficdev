import { Injectable } from '@nestjs/common';
import { RedisService } from '../redis/redis.service.js';
import {
  CAMPO_DADOS,
  CAMPO_ID_ORIGEM,
  GRUPO_INGESTAO,
  type GrupoFila,
  type MensagemFila,
  type ResumoPendentes,
} from './filas.js';

@Injectable()
export class FilaService {
  constructor(private readonly redis: RedisService) {}

  async publish(fila: string, dados: Record<string, unknown>): Promise<string> {
    this.exigirNome(fila, 'o nome da fila');
    const json = serializar(dados);
    await this.garantirGrupo(fila);
    return this.adicionar(fila, json);
  }

  async depth(fila: string): Promise<number> {
    this.exigirNome(fila, 'o nome da fila');
    try {
      return await this.redis.client.xlen(fila);
    } catch (error) {
      throw falha('consultar o tamanho da fila', error);
    }
  }

  async groups(fila: string): Promise<GrupoFila[]> {
    this.exigirNome(fila, 'o nome da fila');
    try {
      const resposta = await this.redis.client.xinfo('GROUPS', fila);
      return normalizarGrupos(resposta);
    } catch (error) {
      throw falha('consultar os grupos da fila', error);
    }
  }

  async pending(fila: string, grupo: string): Promise<ResumoPendentes> {
    this.exigirFilaEGrupo(fila, grupo);
    try {
      const resposta = await this.redis.client.xpending(fila, grupo);
      return normalizarPendentes(resposta);
    } catch (error) {
      throw falha('consultar as mensagens pendentes', error);
    }
  }

  async claimIdle(
    fila: string,
    grupo: string,
    consumidor: string,
    minIdleMs: number,
    count: number,
  ): Promise<MensagemFila[]> {
    this.exigirFilaEGrupo(fila, grupo);
    this.exigirNome(consumidor, 'o consumidor');
    if (minIdleMs < 0) {
      throw new Error('Informe um tempo ocioso maior ou igual a zero.');
    }
    if (count < 1) {
      throw new Error('Informe uma quantidade maior que zero.');
    }
    try {
      const resposta = await this.redis.client.xautoclaim(
        fila,
        grupo,
        consumidor,
        minIdleMs,
        '0-0',
        'COUNT',
        count,
      );
      return normalizarReivindicadas(resposta);
    } catch (error) {
      throw falha('reivindicar as mensagens ociosas', error);
    }
  }

  async acknowledge(
    fila: string,
    grupo: string,
    ids: string[],
  ): Promise<number> {
    this.exigirFilaEGrupo(fila, grupo);
    if (ids.length === 0) return 0;
    try {
      return await this.redis.client.xack(fila, grupo, ...ids);
    } catch (error) {
      throw falha('confirmar as mensagens', error);
    }
  }

  async requeue(fila: string, grupo: string, ids: string[]): Promise<string[]> {
    this.exigirFilaEGrupo(fila, grupo);
    if (ids.length === 0) return [];
    const novos: string[] = [];
    for (const id of ids) {
      const mensagem = await this.ler(fila, id);
      const json = serializar(mensagem.dados);
      const novoId = await this.adicionar(fila, json);
      await this.acknowledge(fila, grupo, [id]);
      novos.push(novoId);
    }
    return novos;
  }

  async moveToDeadLetter(
    fila: string,
    grupo: string,
    ids: string[],
    destino: string,
  ): Promise<string[]> {
    this.exigirFilaEGrupo(fila, grupo);
    this.exigirNome(destino, 'o nome da fila de falhas');
    if (ids.length === 0) return [];
    await this.garantirGrupo(destino);
    const novos: string[] = [];
    for (const id of ids) {
      const mensagem = await this.ler(fila, id);
      const novoId = await this.adicionar(
        destino,
        serializar(mensagem.dados),
        id,
      );
      await this.acknowledge(fila, grupo, [id]);
      novos.push(novoId);
    }
    return novos;
  }

  async remove(fila: string, grupo: string, ids: string[]): Promise<number> {
    this.exigirFilaEGrupo(fila, grupo);
    if (ids.length === 0) return 0;
    await this.acknowledge(fila, grupo, ids);
    try {
      return await this.redis.client.xdel(fila, ...ids);
    } catch (error) {
      throw falha('remover as mensagens', error);
    }
  }

  private async garantirGrupo(fila: string) {
    try {
      await this.redis.client.xgroup(
        'CREATE',
        fila,
        GRUPO_INGESTAO,
        '$',
        'MKSTREAM',
      );
    } catch (error) {
      if (grupoJaExiste(error)) return;
      throw falha('criar o grupo da fila', error);
    }
  }

  private async adicionar(
    fila: string,
    json: string,
    idOrigem?: string,
  ): Promise<string> {
    try {
      const id = idOrigem
        ? await this.redis.client.xadd(
            fila,
            '*',
            CAMPO_DADOS,
            json,
            CAMPO_ID_ORIGEM,
            idOrigem,
          )
        : await this.redis.client.xadd(fila, '*', CAMPO_DADOS, json);
      if (!id) {
        throw new Error('o Redis não devolveu o id.');
      }
      return id;
    } catch (error) {
      throw falha('publicar a mensagem', error);
    }
  }

  private async ler(fila: string, id: string): Promise<MensagemFila> {
    let resposta: [id: string, fields: string[]][];
    try {
      resposta = await this.redis.client.xrange(fila, id, id);
    } catch (error) {
      throw falha('ler a mensagem', error);
    }
    const entrada = resposta[0];
    if (!entrada) {
      throw new Error(`Mensagem ${id} não encontrada na fila ${fila}.`);
    }
    return normalizarEntrada(entrada);
  }

  private exigirFilaEGrupo(fila: string, grupo: string) {
    this.exigirNome(fila, 'o nome da fila');
    this.exigirNome(grupo, 'o grupo');
  }

  private exigirNome(valor: string, rotulo: string) {
    if (valor.trim() === '') {
      throw new Error(`Informe ${rotulo}.`);
    }
  }
}

function serializar(dados: Record<string, unknown>): string {
  try {
    return JSON.stringify(dados);
  } catch (error) {
    throw falha('publicar a mensagem', error);
  }
}

function falha(acao: string, error: unknown): Error {
  const detalhe = error instanceof Error ? error.message : 'erro desconhecido';
  return new Error(`Falha ao ${acao}: ${detalhe}`);
}

function grupoJaExiste(error: unknown): boolean {
  return error instanceof Error && error.message.includes('BUSYGROUP');
}

function normalizarGrupos(resposta: unknown): GrupoFila[] {
  if (!Array.isArray(resposta)) return [];
  return resposta.map((item) => {
    const registro = paraRegistro(item);
    const ultima = registro['last-delivered-id'];
    return {
      nome: typeof registro.name === 'string' ? registro.name : '',
      consumidores: numero(registro.consumers),
      pendentes: numero(registro.pending),
      ultimaEntrega: typeof ultima === 'string' ? ultima : null,
    };
  });
}

function normalizarPendentes(resposta: unknown): ResumoPendentes {
  if (!Array.isArray(resposta)) {
    throw new Error(
      'Falha ao consultar as mensagens pendentes: resposta inesperada.',
    );
  }
  const [total, menor, maior, consumidores] = resposta;
  const lista = Array.isArray(consumidores)
    ? consumidores.map((item) => {
        if (Array.isArray(item)) {
          return { nome: texto(item[0]), total: numero(item[1]) };
        }
        const registro = paraRegistro(item);
        return {
          nome: texto(registro.name) || texto(registro.consumer),
          total: numero(registro.pending ?? registro.count),
        };
      })
    : [];
  return {
    total: numero(total),
    menorId: typeof menor === 'string' ? menor : null,
    maiorId: typeof maior === 'string' ? maior : null,
    consumidores: lista,
  };
}

function normalizarReivindicadas(resposta: unknown): MensagemFila[] {
  if (!Array.isArray(resposta)) {
    throw new Error(
      'Falha ao reivindicar as mensagens ociosas: resposta inesperada.',
    );
  }
  const entradas = resposta[1];
  if (!Array.isArray(entradas)) return [];
  return entradas.map((entrada) => normalizarEntrada(entrada));
}

function normalizarEntrada(entrada: unknown): MensagemFila {
  if (!Array.isArray(entrada) || typeof entrada[0] !== 'string') {
    throw new Error('Falha ao ler a mensagem: resposta inesperada.');
  }
  const id = entrada[0];
  const campos = mapaDeCampos(entrada[1]);
  if (typeof campos[CAMPO_DADOS] !== 'string') {
    throw new Error(
      `Falha ao ler a mensagem ${id}: o campo dados está ausente.`,
    );
  }
  return {
    id,
    dados: parseDados(id, campos[CAMPO_DADOS]),
    idOrigem: campos[CAMPO_ID_ORIGEM] ?? null,
  };
}

function parseDados(id: string, json: string): Record<string, unknown> {
  let valor: unknown;
  try {
    valor = JSON.parse(json);
  } catch (error) {
    throw new Error(
      `Falha ao ler a mensagem ${id}: o campo dados não é um JSON válido. ${error instanceof Error ? error.message : ''}`.trim(),
    );
  }
  if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) {
    throw new Error(
      `Falha ao ler a mensagem ${id}: o campo dados precisa ser um objeto.`,
    );
  }
  return valor as Record<string, unknown>;
}

function mapaDeCampos(campos: unknown): Record<string, string> {
  if (campos && typeof campos === 'object' && !Array.isArray(campos)) {
    const mapa: Record<string, string> = {};
    for (const [chave, valor] of Object.entries(campos)) {
      if (typeof valor === 'string') mapa[chave] = valor;
    }
    return mapa;
  }
  if (!Array.isArray(campos)) return {};
  const mapa: Record<string, string> = {};
  if (campos.length > 0 && Array.isArray(campos[0])) {
    for (const par of campos) {
      if (
        Array.isArray(par) &&
        typeof par[0] === 'string' &&
        typeof par[1] === 'string'
      ) {
        mapa[par[0]] = par[1];
      }
    }
    return mapa;
  }
  for (let i = 0; i < campos.length; i += 2) {
    const chave = campos[i];
    const valor = campos[i + 1];
    if (typeof chave === 'string' && typeof valor === 'string') {
      mapa[chave] = valor;
    }
  }
  return mapa;
}

function paraRegistro(entrada: unknown): Record<string, unknown> {
  if (entrada && typeof entrada === 'object' && !Array.isArray(entrada)) {
    return entrada as Record<string, unknown>;
  }
  if (!Array.isArray(entrada)) return {};
  const registro: Record<string, unknown> = {};
  for (let i = 0; i < entrada.length; i += 2) {
    const chave = entrada[i];
    if (typeof chave === 'string') registro[chave] = entrada[i + 1];
  }
  return registro;
}

function numero(valor: unknown): number {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0;
  if (typeof valor !== 'string' || valor.trim() === '') return 0;
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor : '';
}
