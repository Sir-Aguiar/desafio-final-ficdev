import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EnvService } from '../src/config/env.service.js';
import { PrismaModule } from '../src/infra/prisma/prisma.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisModule } from '../src/infra/redis/redis.module.js';
import { CatalogoModule } from '../src/modules/catalogo/catalogo.module.js';
import { CatalogoRepository } from '../src/modules/catalogo/repositories/catalogo.repository.js';
import { ItemModule } from '../src/modules/item/item.module.js';
import { ItemService } from '../src/modules/item/item.service.js';
import { PrismaTrilhaRepository } from '../src/modules/trilha/repositories/prisma-trilha.repository.js';
import { TrilhaService } from '../src/modules/trilha/trilha.service.js';
import type { PassoEntrada } from '../src/modules/trilha/trilha.tipos.js';
import { passoSchema } from '../src/modules/trilha/trilha.tipos.js';

const nomeBanco = 'trilha_' + randomBytes(8).toString('hex');
let admin: Client;
let bancoCriado = false;
let modulo: TestingModule;
let prisma: PrismaService;
let itens: ItemService;
let servico: TrilhaService;

const TELEFONE = '65988776655';
const NOME = 'Fulana de Tal Sintética';
const RELATO = 'relato sigiloso sobre minha mae internada';

const novoPasso = (ref: string, extra: Partial<PassoEntrada> = {}) =>
  passoSchema.parse({
    chave: 'be.' + randomBytes(12).toString('hex'),
    atendimentoRef: ref,
    canal: 'WEB',
    origem: 'BACKEND',
    no: 'CS.PASSO.MENU',
    macroetapa: 'ROTEAMENTO',
    motor: 'REGRA',
    resultado: 'CONCLUIDA',
    versaoFluxo: '1',
    ...extra,
  });

async function registrarSolicitacao(tipo = 'Sim') {
  const sessaoRef = randomUUID();
  const protocolo = await itens.registrar({
    operacaoId: randomUUID(),
    sessaoRef,
    fluxo: 'solicitacao',
    cenario: 'medicamento',
    tipo,
    municipio: 'Sinop',
    relato: RELATO,
    medicamento: 'Dado sintético',
    contatoNome: NOME,
    contatoTelefone: TELEFONE,
  });
  const conteudo = await prisma.conteudoProcesso.findFirstOrThrow({ where: { sessaoRef } });
  return { protocolo, processoId: conteudo.processoId };
}

describe('trilha do atendimento (PostgreSQL real)', () => {
  beforeAll(async () => {
    const base = process.env.TEST_POSTGRES_ADMIN_URL;
    const node = process.env.TEST_POSTGRES_NODE_URL;
    const url = process.env.TEST_REDIS_URL;
    if (!base || !node || !url)
      throw new Error('Informe TEST_POSTGRES_ADMIN_URL, TEST_POSTGRES_NODE_URL e TEST_REDIS_URL.');
    admin = new Client({ connectionString: base });
    await admin.connect();
    await admin.query('CREATE DATABASE ' + nomeBanco + ' OWNER ficdev_app_owner');
    bancoCriado = true;
    await admin.query('GRANT CONNECT ON DATABASE ' + nomeBanco + ' TO ficdev_node');
    const dono = new URL(base);
    dono.pathname = '/' + nomeBanco;
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: dono.href },
      stdio: 'inherit',
    });
    const nodeUrl = new URL(node);
    nodeUrl.pathname = '/' + nomeBanco;
    process.env.DATABASE_URL = nodeUrl.href;
    process.env.REDIS_URL = url;
    delete process.env.REDIS_PASSWORD;
    process.env.JWT_SECRET = 'segredo-exclusivo-dos-testes-de-integracao';
    process.env.JWT_EXPIRES_IN = '8h';
    modulo = await Test.createTestingModule({
      imports: [PrismaModule, RedisModule, CatalogoModule, ItemModule],
    }).compile();
    await modulo.init();
    prisma = modulo.get(PrismaService);
    itens = modulo.get(ItemService);
    const catalogo = modulo.get(CatalogoRepository);
    const s = await catalogo.criar({ codigo: 'SES01', nome: 'SES01', descricao: 'Dados sintéticos' });
    await catalogo.configurarCategoria({
      servicoId: s.id,
      categoria: 'SOLICITACOES',
      ativo: true,
      acoes: ['ABRIR'],
    });
    servico = new TrilhaService(
      new PrismaTrilhaRepository(prisma),
      { get: () => true } as unknown as EnvService,
    );
  });

  afterAll(async () => {
    try {
      await modulo?.close();
    } finally {
      try {
        if (bancoCriado) await admin.query('DROP DATABASE ' + nomeBanco + ' WITH (FORCE)');
      } finally {
        await admin?.end();
      }
    }
  });

  it('as migrations criam só colunas de códigos e números; UsoOpenAi não mudou', async () => {
    // Conecta ao banco de teste para ler o catálogo da base certa.
    const url = new URL(process.env.TEST_POSTGRES_ADMIN_URL!);
    url.pathname = '/' + nomeBanco;
    const c = new Client({ connectionString: url.href });
    await c.connect();
    const ler = async (tabela: string) =>
      (
        await c.query<{ column_name: string }>(
          `SELECT column_name FROM information_schema.columns
            WHERE table_schema = 'operacao' AND table_name = $1 ORDER BY column_name`,
          [tabela],
        )
      ).rows.map((r) => r.column_name);
    try {
      const passo = await ler('PassoAtendimento');
      for (const proibida of ['texto', 'mensagem', 'telefone', 'nome', 'relato', 'conteudo'])
        expect(passo).not.toContain(proibida);
      expect(await ler('SigiloAtendimento')).toEqual(['atendimentoRef', 'canal', 'marcadoEm']);
      expect(await ler('AcessoReplay')).toEqual(['atendimentoRef', 'em', 'id', 'usuarioRef']);
      expect(await ler('UsoOpenAi')).toEqual([
        'canal', 'codigoErro', 'custoEstimadoUsd', 'duracaoMs', 'em', 'etapa', 'id',
        'modelo', 'sucesso', 'tokensEntrada', 'tokensSaida', 'versaoPrompt', 'workflow',
      ]);
    } finally {
      await c.end();
    }
  });

  it('grava, é idempotente pela chave e numera a sequência no servidor', async () => {
    const ref = randomUUID();
    const a = novoPasso(ref);
    expect(await servico.gravar(a)).toEqual({ status: 'GRAVADO' });
    expect(await servico.gravar(a)).toEqual({ status: 'DUPLICADO' });
    // Sequência já usada: o servidor assume a próxima.
    expect(await servico.gravar(novoPasso(ref, { sequencia: 1 }))).toEqual({ status: 'GRAVADO' });
    expect(await servico.gravar(novoPasso(ref, { sequencia: 7 }))).toEqual({ status: 'GRAVADO' });
    const linhas = await prisma.passoAtendimento.findMany({
      where: { atendimentoRef: ref },
      orderBy: { sequencia: 'asc' },
    });
    expect(linhas.map((l) => l.sequencia)).toEqual([1, 2, 7]);
    const resumo = await prisma.atendimentoTrilha.findUniqueOrThrow({ where: { atendimentoRef: ref } });
    expect(resumo.passos).toBe(3);
  });

  it('gravações paralelas do mesmo atendimento não repetem sequência', async () => {
    const ref = randomUUID();
    await Promise.all(Array.from({ length: 20 }, () => servico.gravar(novoPasso(ref))));
    const linhas = await prisma.passoAtendimento.findMany({
      where: { atendimentoRef: ref },
      orderBy: { sequencia: 'asc' },
    });
    expect(linhas.map((l) => l.sequencia)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it('o banco recusa texto livre nos códigos (defesa em profundidade)', async () => {
    const ref = randomUUID();
    await expect(
      prisma.passoAtendimento.create({
        data: {
          chave: 'be.livre' + randomUUID(),
          atendimentoRef: ref,
          sequencia: 1,
          canal: 'WEB',
          origem: 'BACKEND',
          no: 'quero uma consulta com cardiologista',
          macroetapa: 'ROTEAMENTO',
          motor: 'REGRA',
          resultado: 'CONCLUIDA',
          versaoFluxo: '1',
        },
      }),
    ).rejects.toThrow();
  });

  it('detalhe: resumo por macroetapa e custo conferem com os passos', async () => {
    const ref = randomUUID();
    await servico.gravar(novoPasso(ref, { no: 'CS.MENSAGEM', macroetapa: 'ENTRADA_CONSENTIMENTO', duracaoMs: 5 }));
    await servico.gravar(
      novoPasso(ref, {
        no: 'WF06.FERRAMENTA',
        origem: 'WF-06',
        macroetapa: 'CONSULTA_ACERVO',
        motor: 'OPENAI',
        ferramenta: 'classificar',
        modelo: 'gpt-4.1-mini',
        tokensEntrada: 200,
        tokensSaida: 20,
        custoUsd: 0.000112,
        duracaoMs: 300,
      }),
    );
    await servico.gravar(
      novoPasso(ref, { no: 'CS.PASSO.TEXTO', macroetapa: 'COLETA_DADOS', resultado: 'FALHOU', codigoErro: 'ERRO_X', duracaoMs: 10 }),
    );
    await servico.gravar(
      novoPasso(ref, { no: 'CS.PASSO.TEXTO', macroetapa: 'COLETA_DADOS', resultado: 'NOVA_TENTATIVA', tentativa: { atual: 2, maximo: 3 } }),
    );
    const d = await servico.detalhe(ref, { de: 1, limite: 500 }, randomUUID());
    if (d.estado !== 'COM_TRILHA') throw new Error('esperava trilha');
    expect(d.passos).toHaveLength(4);
    expect(d.desfecho).toBe('EM_ANDAMENTO');
    const coleta = d.resumo.macroetapas.find((m) => m.macroetapa === 'COLETA_DADOS');
    expect(coleta).toMatchObject({ status: 'COM_FALHA', passos: 2, falhas: 1, novasTentativas: 1, duracaoMs: 10 });
    expect(d.resumo.totais).toMatchObject({ passos: 4, falhas: 1, novasTentativas: 1, duracaoMs: 315, tokensEntrada: 200, tokensSaida: 20 });
    expect(d.resumo.totais.custoUsd).toBeCloseTo(0.000112, 6);
    const aberto = d.passos.find((p) => p.tipo === 'PASSO' && p.tokens);
    expect(aberto).toMatchObject({ tokens: { modelo: 'gpt-4.1-mini', entrada: 200, saida: 20 } });
    // A soma por macroetapa confere com o total de passos.
    expect(d.resumo.macroetapas.reduce((t, m) => t + m.passos, 0)).toBe(d.resumo.totais.passos);
  });

  it('denúncia: marca SIGILO, passos antigos ficam no banco mas nunca saem na API', async () => {
    const ref = randomUUID();
    await servico.gravar(novoPasso(ref));
    await servico.gravar(novoPasso(ref));
    await servico.gravar(novoPasso(ref, { sigilo: true }));
    expect(await servico.gravar(novoPasso(ref))).toEqual({ status: 'SIGILO' });
    expect(await prisma.passoAtendimento.count({ where: { atendimentoRef: ref } })).toBe(2);
    const gestor = randomUUID();
    const d = await servico.detalhe(ref, { de: 1, limite: 500 }, gestor);
    expect(d).toEqual({ estado: 'SIGILO', atendimentoRef: ref, aviso: 'Sem trilha por sigilo.' });
    // O acesso ao SIGILO também é registrado.
    expect(await prisma.acessoReplay.count({ where: { atendimentoRef: ref, usuarioRef: gestor } })).toBe(1);
    const lista = await servico.listar({ page: 1, limit: 50 });
    const item = lista.itens.find((i) => i.atendimentoRef === ref);
    expect(item).toMatchObject({ estado: 'SIGILO' });
    expect(Object.keys(item!).sort()).toEqual(['atendimentoRef', 'canal', 'estado', 'iniciadoEm', 'refCurta']);
    // Filtro por fluxo ou protocolo nunca alcança SIGILO.
    const filtrada = await servico.listar({ page: 1, limit: 50, comFalha: false });
    expect(filtrada.itens.some((i) => i.atendimentoRef === ref)).toBe(false);
  });

  it('lista: denúncia antiga sem marca é SIGILO; processo sem trilha é SEM_TRILHA; id inexistente é 404', async () => {
    const { processoId, protocolo } = await registrarSolicitacao();
    const denuncia = await registrarSolicitacao();
    await prisma.conteudoProcesso.update({
      where: { processoId: denuncia.processoId },
      data: { tipo: 'Denúncia' },
    });
    const lista = await servico.listar({ page: 1, limit: 50 });
    expect(lista.itens.find((i) => i.atendimentoRef === processoId)).toMatchObject({
      estado: 'SEM_TRILHA',
      protocolo,
    });
    expect(lista.itens.find((i) => i.atendimentoRef === denuncia.processoId)).toMatchObject({
      estado: 'SIGILO',
    });
    const antigo = await servico.detalhe(processoId, { de: 1, limite: 500 }, randomUUID());
    expect(antigo).toMatchObject({ estado: 'SEM_TRILHA' });
    expect(await servico.detalhe(denuncia.processoId, { de: 1, limite: 500 }, randomUUID())).toMatchObject({
      estado: 'SIGILO',
    });
    await expect(servico.detalhe(randomUUID(), { de: 1, limite: 500 }, randomUUID())).rejects.toMatchObject({
      status: 404,
    });
  });

  it('lista com trilha e protocolo; filtros; cada conversa é um item', async () => {
    const { processoId, protocolo } = await registrarSolicitacao();
    const ref = randomUUID();
    await servico.gravar(novoPasso(ref, { fluxo: 'SOLICITACAO' }));
    await servico.gravar(
      novoPasso(ref, { no: 'CS.REGISTRO', macroetapa: 'REGISTRO_PROTOCOLO', desfecho: 'REGISTRADO', protocolo }),
    );
    const outra = randomUUID();
    await servico.gravar(novoPasso(outra, { canal: 'WHATSAPP', fluxo: 'DUVIDA', resultado: 'FALHOU', codigoErro: 'ERRO_Y' }));
    const porProtocolo = await servico.listar({ page: 1, limit: 50, protocolo });
    expect(porProtocolo.itens).toHaveLength(1);
    expect(porProtocolo.itens[0]).toMatchObject({
      estado: 'COM_TRILHA', atendimentoRef: ref, fluxo: 'SOLICITACAO', desfecho: 'REGISTRADO', passos: 2, protocolo,
    });
    // Não aparece também como SEM_TRILHA.
    const geral = await servico.listar({ page: 1, limit: 50 });
    expect(geral.itens.filter((i) => i.atendimentoRef === processoId)).toHaveLength(0);
    const falhas = await servico.listar({ page: 1, limit: 50, comFalha: true, canal: 'WHATSAPP' });
    expect(falhas.itens.map((i) => i.atendimentoRef)).toEqual([outra]);
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Cuiaba' }).format(new Date());
    const periodo = await servico.listar({ page: 1, limit: 1, inicio: hoje, fim: hoje });
    expect(periodo.itens).toHaveLength(1);
    expect(periodo.totalPages).toBeGreaterThanOrEqual(1);
    const d = await servico.detalhe(ref, { de: 1, limite: 500 }, randomUUID());
    expect(d).toMatchObject({ estado: 'COM_TRILHA', protocolo, desfecho: 'REGISTRADO' });
  });

  it('privacidade: nenhuma resposta da API traz telefone, nome ou relato', async () => {
    const { protocolo } = await registrarSolicitacao();
    const ref = randomUUID();
    await servico.gravar(novoPasso(ref, { fluxo: 'SOLICITACAO', protocolo, desfecho: 'REGISTRADO' }));
    const respostas = [
      await servico.listar({ page: 1, limit: 50 }),
      await servico.detalhe(ref, { de: 1, limite: 500 }, randomUUID()),
      servico.catalogo(),
    ];
    const texto = JSON.stringify(respostas);
    for (const dado of [TELEFONE, NOME, RELATO, 'Dado sintético', 'Idempotency', 'Bearer', 'password'])
      expect(texto).not.toContain(dado);
  });

  it('retenção: apaga em lotes o que passou de 12 meses e deixa o resto', async () => {
    const velha = randomUUID();
    const nova = randomUUID();
    await servico.gravar(novoPasso(velha));
    await servico.gravar(novoPasso(nova));
    await prisma.passoAtendimento.updateMany({
      where: { atendimentoRef: velha },
      data: { ocorridoEm: new Date(Date.now() - 400 * 24 * 3600 * 1000) },
    });
    const r = await servico.executarRetencao();
    expect(r?.passos).toBeGreaterThanOrEqual(1);
    expect(await prisma.passoAtendimento.count({ where: { atendimentoRef: velha } })).toBe(0);
    expect(await prisma.atendimentoTrilha.count({ where: { atendimentoRef: velha } })).toBe(0);
    expect(await prisma.passoAtendimento.count({ where: { atendimentoRef: nova } })).toBe(1);
    // Idempotente.
    expect(await servico.executarRetencao()).toEqual({ passos: 0, atendimentos: 0, sigilos: 0 });
  });

  it('trilha de processo apagado some junto (RN-RP-09)', async () => {
    const { processoId } = await registrarSolicitacao();
    const ref = randomUUID();
    await servico.gravar(novoPasso(ref, { processoId }));
    // Sem FK de propósito: a rotina limpa o que perdeu o processo.
    const url = new URL(process.env.TEST_POSTGRES_ADMIN_URL!);
    url.pathname = '/' + nomeBanco;
    const c = new Client({ connectionString: url.href });
    await c.connect();
    try {
      await c.query('SET session_replication_role = replica');
      const apagado = await c.query('DELETE FROM operacao."Processo" WHERE id = $1', [processoId]);
      expect(apagado.rowCount).toBe(1);
    } finally {
      await c.end();
    }
    await servico.executarRetencao();
    expect(await prisma.passoAtendimento.count({ where: { atendimentoRef: ref } })).toBe(0);
  });
});
