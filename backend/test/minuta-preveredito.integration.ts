import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { RedisModule } from '../src/infra/redis/redis.module.js';
import { PrismaModule } from '../src/infra/prisma/prisma.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { CatalogoModule } from '../src/modules/catalogo/catalogo.module.js';
import { CatalogoRepository } from '../src/modules/catalogo/repositories/catalogo.repository.js';
import { ItemModule } from '../src/modules/item/item.module.js';
import { ItemService } from '../src/modules/item/item.service.js';
import { PreVereditoService } from '../src/modules/item/pre-veredito.service.js';
import { IaService } from '../src/modules/ia/ia.service.js';
import { RagService } from '../src/modules/rag/rag.service.js';
import { ProcessoModule } from '../src/modules/processo/processo.module.js';
import { UserModule } from '../src/modules/user/user.module.js';
import { UserRepository } from '../src/modules/user/repositories/user.repository.js';

const nomeBanco = 'trilhab_' + randomBytes(8).toString('hex');
let admin: Client;
let modulo: TestingModule;
let prisma: PrismaService;
let itens: ItemService;
let pre: PreVereditoService;
const rag = { buscar: vi.fn() };
const ia = { disponivel: false, preVeredito: vi.fn() };
let servicoSes01 = '';
let users: UserRepository;
let bancoCriado = false;

async function novoItem(
  opcoes: {
    solicitacao?: boolean;
    tipo?: string;
    medicamento?: string;
    /** Solicitação sem imagem de documento de apoio (motivo h). Por padrão há uma. */
    semDocumento?: boolean;
  } = {},
) {
  const dados = {
    operacaoId: randomUUID(),
    sessaoRef: randomUUID(),
    fluxo: opcoes.solicitacao
      ? ('solicitacao' as const)
      : ('manifestacao' as const),
    tipo: opcoes.tipo ?? (opcoes.solicitacao ? 'Inicial' : 'Reclamação'),
    municipio: 'Sinop',
    relato: 'Relato sintético',
    medicamento: opcoes.medicamento ?? 'Dado sintético',
    contatoNome: 'Pessoa Fictícia',
    contatoTelefone: '65999990000',
  };
  const protocolo = await itens.registrar(dados);
  const { processoId: id } = await prisma.conteudoProcesso.findFirstOrThrow({
    where: { sessaoRef: dados.sessaoRef },
  });
  if (opcoes.solicitacao && !opcoes.semDocumento)
    await prisma.anexo.create({
      data: {
        sessaoRef: dados.sessaoRef,
        processoId: id,
        origemId: randomUUID(),
        tipo: 'IMAGEM',
        mimeType: 'image/png',
        tamanhoBytes: 1,
        chaveArquivo: randomUUID(),
      },
    });
  const autor = await users.criar({
    nome: 'Gestor fictício',
    email: randomUUID() + '@example.test',
    senhaHash: 'hash-ficticio',
  });
  return { id, protocolo, dados, autor: autor.id };
}

describe('Minuta com versões (F-55, F-57) e pré-veredito (F-59 a F-62)', () => {
  beforeAll(async () => {
    const base = process.env.TEST_POSTGRES_ADMIN_URL;
    const node = process.env.TEST_POSTGRES_NODE_URL;
    const redis = process.env.TEST_REDIS_URL;
    if (!base || !node || !redis)
      throw new Error(
        'Informe TEST_POSTGRES_ADMIN_URL, _NODE_URL e TEST_REDIS_URL.',
      );
    admin = new Client({ connectionString: base });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${nomeBanco} OWNER ficdev_app_owner`);
    bancoCriado = true;
    await admin.query(`REVOKE CONNECT ON DATABASE ${nomeBanco} FROM PUBLIC`);
    await admin.query(
      `GRANT CONNECT ON DATABASE ${nomeBanco} TO ficdev_node, ficdev_python`,
    );
    const url = new URL(base);
    url.pathname = '/' + nomeBanco;
    execFileSync(
      process.execPath,
      ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
      { env: { ...process.env, DATABASE_URL: url.href }, stdio: 'inherit' },
    );
    const nodeUrl = new URL(node);
    nodeUrl.pathname = '/' + nomeBanco;
    process.env.DATABASE_URL = nodeUrl.href;
    process.env.REDIS_URL = redis;
    delete process.env.REDIS_PASSWORD;
    process.env.JWT_SECRET = 'segredo-exclusivo-dos-testes-de-integracao';
    process.env.JWT_EXPIRES_IN = '8h';
    modulo = await Test.createTestingModule({
      imports: [
        PrismaModule,
        RedisModule,
        CatalogoModule,
        ProcessoModule,
        UserModule,
        ItemModule,
      ],
    })
      .overrideProvider(RagService)
      .useValue(rag)
      .overrideProvider(IaService)
      .useValue(ia)
      .compile();
    await modulo.init();
    prisma = modulo.get(PrismaService);
    itens = modulo.get(ItemService);
    pre = modulo.get(PreVereditoService);
    users = modulo.get(UserRepository);
    const catalogo = modulo.get(CatalogoRepository);
    const servico = await catalogo.criar({
      codigo: 'SES09',
      nome: 'SES09',
      descricao: 'Dados sintéticos',
    });
    await catalogo.configurarCategoria({
      servicoId: servico.id,
      categoria: 'MANIFESTACOES',
      ativo: true,
      acoes: ['ABRIR'],
    });
    const s1 = await catalogo.criar({
      codigo: 'SES01',
      nome: 'SES01',
      descricao: 'Dados sintéticos',
    });
    servicoSes01 = s1.id;
    await catalogo.configurarCategoria({
      servicoId: s1.id,
      categoria: 'SOLICITACOES',
      ativo: true,
      acoes: ['ABRIR'],
    });
  });

  afterAll(async () => {
    try {
      await modulo?.close();
    } finally {
      try {
        if (bancoCriado)
          await admin.query(`DROP DATABASE ${nomeBanco} WITH (FORCE)`);
      } finally {
        await admin?.end();
      }
    }
  });

  it('grava versão com autor e origem, sanitiza e ignora texto igual', async () => {
    const { id, autor } = await novoItem();
    const v1 = await itens.salvarMinuta(
      id,
      1,
      '<h1>Título</h1><p onclick="x()">Olá <b>mundo</b><script>alert(1)</script></p><img src=x onerror=alert(1)>',
      autor,
    );
    expect(v1.conteudo).toBe(
      '<h2>Título</h2><p>Olá <strong>mundo</strong></p>',
    );
    expect(v1).toMatchObject({
      origem: 'GESTOR',
      autor: 'Gestor fictício',
      itemVersao: 2,
    });
    const igual = await itens.salvarMinuta(id, 2, v1.conteudo, autor);
    expect(igual.numero).toBe(v1.numero);
    expect(await itens.versoesMinuta(id)).toHaveLength(2);
    await expect(
      itens.salvarMinuta(id, 1, 'Outro texto', autor),
    ).rejects.toMatchObject({ status: 409 });
    const lista = await itens.versoesMinuta(id);
    expect(lista[0]).not.toHaveProperty('conteudo');
    expect((await itens.versaoMinuta(id, v1.numero)).conteudo).toBe(
      v1.conteudo,
    );
    await expect(itens.versaoMinuta(id, 99)).rejects.toMatchObject({
      status: 404,
    });
    const eventos = await prisma.eventoAuditoria.findMany({
      where: { referenciaId: id },
    });
    const edicao = eventos.find((e) => e.decisao?.startsWith('MINUTA_EDITADA'));
    expect(edicao).toMatchObject({ executorRef: autor });
    expect(JSON.stringify(edicao)).not.toContain('mundo');
  });

  it('recusa texto longo e texto fora da regra do RF10, sem gravar', async () => {
    const { id, autor } = await novoItem();
    await expect(
      itens.salvarMinuta(id, 1, 'a'.repeat(20_001), autor),
    ).rejects.toMatchObject({ status: 422 });
    await itens.salvarMinuta(id, 1, 'a'.repeat(20_000), autor);
    const atual = (
      await prisma.conteudoProcesso.findUniqueOrThrow({
        where: { processoId: id },
      })
    ).versao;
    for (const ruim of [
      'Fale em contato@example.test',
      'Ligue 65 99999-0000',
      'Seu atendimento garantido',
    ]) {
      await expect(
        itens.salvarMinuta(id, atual, ruim, autor),
      ).rejects.toMatchObject({ status: 422 });
    }
    expect(await itens.versoesMinuta(id)).toHaveLength(2);
  });

  it('volta ao original da IA em nova versão e usa o texto editado na consulta', async () => {
    const { id, protocolo, dados, autor } = await novoItem();
    await expect(itens.restaurarOriginal(id, 1, autor)).rejects.toMatchObject({
      status: 422,
    });
    await prisma.versaoRespostaProcesso.create({
      data: {
        processoId: id,
        numero: 2,
        conteudo: 'Texto da IA.',
        origem: 'IA',
      },
    });
    await prisma.conteudoProcesso.update({
      where: { processoId: id },
      data: { textoResposta: 'Texto da IA.' },
    });
    const editada = await itens.salvarMinuta(
      id,
      1,
      '<h2>Resposta</h2><ul><li>Item um</li><li>Item dois</li></ul>',
      autor,
    );
    expect(editada.numero).toBe(3);
    const volta = await itens.restaurarOriginal(id, editada.itemVersao, autor);
    expect(volta).toMatchObject({ numero: 4, conteudo: 'Texto da IA.' });
    const todas = await itens.versoesMinuta(id);
    expect(todas.map((v) => [v.numero, v.origem])).toEqual([
      [4, 'GESTOR'],
      [3, 'GESTOR'],
      [2, 'IA'],
      [1, null],
    ]);
    expect((await itens.versaoMinuta(id, 3)).conteudo).toContain(
      '<li>Item um</li>',
    );
    // Aprova o texto editado: a consulta pública usa o texto editado, com título e lista simples.
    const re = await itens.salvarMinuta(
      id,
      volta.itemVersao,
      '<h2>Resposta</h2><ul><li>Item um</li><li>Item dois</li></ul>',
      autor,
    );
    const aprovado = await itens.decidir(
      id,
      { versao: re.itemVersao, texto: re.conteudo, decisao: 'APROVADA' },
      autor,
    );
    expect(aprovado.situacao).toBe('Aprovado');
    const consulta = await itens.consultar(protocolo, dados.sessaoRef);
    expect(consulta?.minuta_resposta).toBe(
      '*Resposta*\n\n- Item um\n- Item dois',
    );
    // Item encerrado não aceita edição.
    await prisma.processo.update({
      where: { id },
      data: { situacao: 'ENCERRADO' },
    });
    await expect(
      itens.salvarMinuta(id, aprovado.versao, 'Nova', autor),
    ).rejects.toMatchObject({ status: 422 });
  });

  async function acervoEstadual() {
    const doc = await prisma.documento.create({
      data: {
        titulo: 'Protocolo estadual fictício',
        tipo: 'NORMA',
        servicoId: servicoSes01,
        autor: 'SES-MT',
        tags: ['estadual'],
        modeloEmbedding: 'text-embedding-3-small',
        chaveArquivo: randomUUID(),
        nomeArquivo: 'x.txt',
        mimeType: 'text/plain',
        tamanhoBytes: 10,
      },
    });
    return doc;
  }

  it('gera pré-veredito completo (VIAVEL, sem flag) com fonte estadual', async () => {
    const doc = await acervoEstadual();
    rag.buscar.mockResolvedValue({
      trechos: [{ texto: 'Regra.', titulo: doc.titulo, documentoId: doc.id }],
    });
    const { id } = await novoItem({ solicitacao: true });
    expect((await itens.detalhar(id)).preVereditoPendente).toBe(true);
    expect(await itens.listar({ page: 1, limit: 100 } as never)).toBeDefined();
    await pre.reprocessar(50);
    const d = await itens.detalhar(id);
    expect(d).toMatchObject({
      preVeredito: 'VIAVEL',
      informacoesIncompletas: false,
      motivosIncompletos: [],
      preVereditoPendente: false,
      fontes: [{ documentoId: doc.id, esfera: 'ESTADUAL' }],
    });
    expect(d.analise).toBeTruthy();
    const resumo = (
      await itens.listar({ page: 1, limit: 100 } as never)
    ).itens.find((i) => i.id === id);
    expect(resumo?.informacoesIncompletas).toBe(false);
  });

  it('sem acervo ou com "não sei": NAO_VIAVEL prudente com flag e motivos', async () => {
    rag.buscar.mockResolvedValue({ trechos: [] });
    const a = await novoItem({ solicitacao: true });
    const b = await novoItem({ solicitacao: true, medicamento: 'não sei' });
    await pre.gerar(a.id);
    await pre.gerar(b.id);
    expect(await itens.detalhar(a.id)).toMatchObject({
      preVeredito: 'NAO_VIAVEL',
      informacoesIncompletas: true,
      motivosIncompletos: ['a'],
    });
    expect((await itens.detalhar(a.id)).analise).toContain(
      'Informações insuficientes',
    );
    expect((await itens.detalhar(b.id)).motivosIncompletos).toEqual(['a', 'c']);
    const resumo = (
      await itens.listar({ page: 1, limit: 100 } as never)
    ).itens.find((i) => i.id === a.id);
    expect(resumo?.informacoesIncompletas).toBe(true);
  });

  it('documento de apoio ausente (SES01): gera normalmente, só com o motivo h, sem reter nem bloquear a confirmação', async () => {
    const doc = await acervoEstadual();
    rag.buscar.mockResolvedValue({
      trechos: [{ texto: 'Regra.', titulo: doc.titulo, documentoId: doc.id }],
    });
    const { id, autor } = await novoItem({
      solicitacao: true,
      semDocumento: true,
    });
    await pre.gerar(id);
    const d = await itens.detalhar(id);
    expect(d).toMatchObject({
      preVeredito: 'VIAVEL',
      informacoesIncompletas: true,
      motivosIncompletos: ['h'],
      preVereditoPendente: false,
      documentoApoioAnexado: false,
      encaminhamentoAnexado: null,
      avisoSemEncaminhamento: null,
    });
    expect(d.motivosIncompletosTexto).toEqual([
      'Documento de apoio não anexado.',
    ]);
    const ok = await itens.confirmarVeredito(
      id,
      { versao: d.versao, veredito: 'VIAVEL', frase: 'confirmo aptidão' },
      autor,
    );
    expect(ok.confirmacao).toMatchObject({ veredito: 'VIAVEL' });
  });

  it('com documento de apoio o motivo h não aparece', async () => {
    const doc = await acervoEstadual();
    rag.buscar.mockResolvedValue({
      trechos: [{ texto: 'Regra.', titulo: doc.titulo, documentoId: doc.id }],
    });
    const { id } = await novoItem({ solicitacao: true });
    await pre.gerar(id);
    expect(await itens.detalhar(id)).toMatchObject({
      informacoesIncompletas: false,
      motivosIncompletos: [],
      documentoApoioAnexado: true,
    });
  });

  it('denúncia: só motor local, sem busca nem IA, motivo f', async () => {
    rag.buscar.mockClear();
    ia.preVeredito.mockClear();
    ia.disponivel = true;
    const { id } = await novoItem({ tipo: 'Denúncia' });
    await pre.gerar(id);
    ia.disponivel = false;
    expect(rag.buscar).not.toHaveBeenCalled();
    expect(ia.preVeredito).not.toHaveBeenCalled();
    expect(await itens.detalhar(id)).toMatchObject({
      preVeredito: 'NAO_VIAVEL',
      informacoesIncompletas: true,
      motivosIncompletos: ['f'],
    });
  });

  it('falha da busca: veredito em branco, motivo e, tentativas com limite', async () => {
    rag.buscar.mockRejectedValue(new Error('falha simulada'));
    const { id } = await novoItem({ solicitacao: true });
    await pre.gerar(id);
    let d = await itens.detalhar(id);
    expect(d).toMatchObject({
      preVeredito: null,
      motivosIncompletos: ['e'],
      informacoesIncompletas: true,
    });
    for (let n = 2; n <= 5; n++) {
      await prisma.conteudoProcesso.update({
        where: { processoId: id },
        data: { preVereditoProximaEm: new Date(0) },
      });
      await pre.gerar(id);
    }
    const c = await prisma.conteudoProcesso.findUniqueOrThrow({
      where: { processoId: id },
    });
    expect(c.preVereditoTentativas).toBe(3);
    // Esgotadas as tentativas, o item não volta para a fila.
    expect(await itens.listar({ page: 1, limit: 100 } as never)).toBeDefined();
    await prisma.conteudoProcesso.update({
      where: { processoId: id },
      data: { preVereditoProximaEm: new Date(0) },
    });
    rag.buscar.mockResolvedValue({ trechos: [] });
    await pre.reprocessar(50);
    d = await itens.detalhar(id);
    expect(d.preVeredito).toBeNull();
    // Dentro do limite, recupera.
    await prisma.conteudoProcesso.update({
      where: { processoId: id },
      data: { preVereditoTentativas: 1, preVereditoProximaEm: new Date(0) },
    });
    await pre.reprocessar(50);
    expect((await itens.detalhar(id)).preVeredito).toBe('NAO_VIAVEL');
  });

  it('confirma o veredito só com a frase certa, audita e libera a aprovação', async () => {
    const doc = await acervoEstadual();
    rag.buscar.mockResolvedValue({
      trechos: [{ texto: 'Regra.', titulo: doc.titulo, documentoId: doc.id }],
    });
    const { id, autor } = await novoItem({ solicitacao: true });
    await pre.gerar(id);
    const v = (await itens.detalhar(id)).versao;
    const base = { versao: v, veredito: 'VIAVEL' as const };
    const sem = () =>
      itens.decidir(
        id,
        {
          versao: v,
          decisao: 'APROVADA',
          texto: 'Resposta pública.',
          resultadoTriagem: 'VIAVEL',
        },
        autor,
      );
    await expect(sem()).rejects.toMatchObject({ status: 422 });
    for (const frase of [
      '',
      'confirmo',
      'confirmo apto',
      'Confirmo a aptidão',
      'confirmo inaptidão',
    ])
      await expect(
        itens.confirmarVeredito(id, { ...base, frase }, autor),
      ).rejects.toMatchObject({ status: 422 });
    await expect(
      itens.confirmarVeredito(
        id,
        { versao: v, veredito: 'NAO_VIAVEL', frase: 'confirmo inaptidao' },
        autor,
      ),
    ).rejects.toMatchObject({ status: 422 }); // sem justificativa
    await expect(
      itens.confirmarVeredito(
        id,
        { ...base, versao: v + 5, frase: 'confirmo aptidão' },
        autor,
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect((await itens.detalhar(id)).confirmacao).toBeNull();
    const ok = await itens.confirmarVeredito(
      id,
      {
        ...base,
        analise: 'Análise do gestor.',
        frase: '  Confirmo   APTIDAO ',
      },
      autor,
    );
    expect(ok.confirmacao).toMatchObject({
      veredito: 'VIAVEL',
      analise: 'Análise do gestor.',
      confirmadoPor: 'Gestor fictício',
    });
    const evento = await prisma.eventoAuditoria.findFirstOrThrow({
      where: {
        referenciaId: id,
        decisao: { startsWith: 'VEREDITO_CONFIRMADO' },
      },
    });
    expect(evento).toMatchObject({
      executorRef: autor,
      decisao: 'VEREDITO_CONFIRMADO',
    });
    expect(evento.detalhe).toEqual({
      versaoPreVeredito: 1,
      vereditoSugeridoIa: 'VIAVEL',
      vereditoConfirmado: 'VIAVEL',
      alterouVeredito: false,
      alterouAnalise: true,
      flagAtiva: false,
      motivos: [],
      confirmadoComInformacaoIncompleta: false,
      fraseNormalizada: 'confirmo aptidao',
    });
    expect(JSON.stringify(evento)).not.toMatch(
      /Relato sintético|Pessoa Fictícia|65999990000/,
    );
    const aprovado = await itens.decidir(
      id,
      {
        versao: ok.versao,
        decisao: 'APROVADA',
        texto: 'Resposta pública.',
        resultadoTriagem: 'VIAVEL',
      },
      autor,
    );
    expect(aprovado.situacao).toBe('Aprovado');
    // Item aprovado: editar o veredito só vale pela regra de reabertura.
    await expect(
      itens.confirmarVeredito(
        id,
        {
          versao: aprovado.versao,
          veredito: 'VIAVEL',
          frase: 'confirmo aptidao',
        },
        autor,
      ),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('com a flag ativa registra "informação incompleta"; manifestação aceita as mesmas frases', async () => {
    rag.buscar.mockResolvedValue({ trechos: [] });
    const s = await novoItem({ solicitacao: true });
    await pre.gerar(s.id);
    const c = await itens.confirmarVeredito(
      s.id,
      {
        versao: (await itens.detalhar(s.id)).versao,
        veredito: 'NAO_VIAVEL',
        justificativa: 'Falta documento.',
        frase: 'confirmo inaptidão',
      },
      s.autor,
    );
    expect(c.confirmacao?.veredito).toBe('NAO_VIAVEL');
    const e = await prisma.eventoAuditoria.findFirstOrThrow({
      where: {
        referenciaId: s.id,
        decisao: { startsWith: 'VEREDITO_CONFIRMADO' },
      },
    });
    expect(e.decisao).toBe('VEREDITO_CONFIRMADO_INFORMACAO_INCOMPLETA');
    expect(e.detalhe).toMatchObject({
      flagAtiva: true,
      alterouVeredito: false,
      motivos: ['a'],
    });
    const m = await novoItem();
    await pre.gerar(m.id);
    const cm = await itens.confirmarVeredito(
      m.id,
      {
        versao: (await itens.detalhar(m.id)).versao,
        veredito: 'VIAVEL',
        frase: 'Confirmo aptidão',
      },
      m.autor,
    );
    expect(cm.confirmacao?.veredito).toBe('VIAVEL');
  });

  it('complemento do cidadão invalida o veredito confirmado e refaz o pré-veredito', async () => {
    rag.buscar.mockResolvedValue({ trechos: [] });
    const { id, protocolo, dados, autor } = await novoItem({
      solicitacao: true,
    });
    await pre.gerar(id);
    const conf = await itens.confirmarVeredito(
      id,
      {
        versao: (await itens.detalhar(id)).versao,
        veredito: 'NAO_VIAVEL',
        justificativa: 'Falta documento.',
        frase: 'confirmo inaptidao',
      },
      autor,
    );
    expect(conf.confirmacao).not.toBeNull();
    await itens.pedirComplemento(
      id,
      (await itens.detalhar(id)).versao,
      'Indique o documento faltante',
      autor,
    );
    const pend = await prisma.pendenciaProcesso.findFirstOrThrow({
      where: { processoId: id, orientacao: { not: null } },
    });
    expect(
      await itens.complementar(
        protocolo,
        dados.sessaoRef,
        pend.revisaoAbertura,
        'Documento enviado',
      ),
    ).toBe(true);
    const depois = await itens.detalhar(id);
    expect(depois.preVeredito).toBeNull();
    expect(depois.preVereditoPendente).toBe(true);
    expect(depois.confirmacao).toBeNull();
    await pre.reprocessar(50);
    expect((await itens.detalhar(id)).preVeredito).toBe('NAO_VIAVEL');
    // A versão anterior fica no histórico, com o pré-veredito antigo.
    const versoes = (await itens.detalhar(id)).versoes;
    expect(versoes[0]?.dicionario?.pre_veredito?.sugestao).toBeDefined();
    expect(versoes.length).toBeGreaterThanOrEqual(3);
  });
  it('grava o rascunho da IA como versão 1 e não o publica antes da aprovação', async () => {
    rag.buscar.mockReset();
    rag.buscar.mockResolvedValue({ trechos: [] });
    const sol = await novoItem({ solicitacao: true });
    const den = await novoItem({ tipo: 'Denúncia' });
    const outra = await novoItem({ tipo: 'Reclamação' });
    for (const x of [sol, den, outra]) {
      expect((await itens.versoesMinuta(x.id))[0]?.origem).toBeNull();
    }
    await pre.reprocessar(50);
    for (const x of [sol, den, outra]) {
      const versoes = await itens.versoesMinuta(x.id);
      expect(versoes).toHaveLength(1);
      expect(versoes[0]?.origem).toBe('IA');
      const d = await itens.detalhar(x.id);
      expect(d.textoResposta).toContain('<p>');
      expect(d.versoes[0]?.dicionario?.minuta_resposta).toBe(d.textoResposta);
      // Só a versão aprovada chega ao cidadão.
      expect(
        (await itens.consultar(x.protocolo, x.dados.sessaoRef))
          ?.minuta_resposta ?? null,
      ).toBeNull();
    }
    // Denúncia e manifestação: modelo fixo, sem relato nem sugestão.
    expect((await itens.detalhar(den.id)).textoResposta).toBe(
      (await itens.detalhar(outra.id)).textoResposta,
    );
    expect((await itens.detalhar(den.id)).textoResposta).not.toContain(
      'Relato sintético',
    );
    // "Voltar ao original" passa a existir; a edição do gestor não é sobrescrita.
    const editada = await itens.salvarMinuta(
      sol.id,
      (await itens.detalhar(sol.id)).versao,
      '<p>Texto do gestor.</p>',
      sol.autor,
    );
    const volta = await itens.restaurarOriginal(
      sol.id,
      editada.itemVersao,
      sol.autor,
    );
    expect(volta.conteudo).toContain('Recebemos a sua solicitação');
    await pre.reprocessar(50);
    expect((await itens.detalhar(sol.id)).textoResposta).toBe(volta.conteudo);
  });

  it('entidade HTML não burla o RF10 (minuta e aprovação)', async () => {
    const { id, autor } = await novoItem();
    const v = (await itens.detalhar(id)).versao;
    for (const ruim of [
      'Escreva para maria&#64;example.com',
      'Fale com Pessoa&#32;Fictícia',
      'Ligue &#54;&#53; 99999-0000',
    ])
      await expect(
        itens.salvarMinuta(id, v, ruim, autor),
      ).rejects.toMatchObject({ status: 422 });
    await expect(
      itens.decidir(
        id,
        { versao: v, decisao: 'APROVADA', texto: 'a&#64;b.com' },
        autor,
      ),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('confirmar antes do pré-veredito dá mensagem clara; justificativa vale uma vez', async () => {
    rag.buscar.mockResolvedValue({ trechos: [] });
    const { id, autor } = await novoItem({ solicitacao: true });
    const v = (await itens.detalhar(id)).versao;
    const pedido = {
      versao: v,
      veredito: 'NAO_VIAVEL' as const,
      justificativa: 'Falta documento.',
      frase: 'confirmo inaptidão',
    };
    await expect(
      itens.confirmarVeredito(id, pedido, autor),
    ).rejects.toMatchObject({
      status: 422,
      message: expect.stringContaining('pré-veredito ainda está sendo gerado'),
    });
    await pre.gerar(id);
    const ok = await itens.confirmarVeredito(id, pedido, autor);
    // A aprovação reaproveita a justificativa da confirmação.
    const aprovado = await itens.decidir(
      id,
      {
        versao: ok.versao,
        decisao: 'APROVADA',
        texto: 'Resposta pública.',
        resultadoTriagem: 'NAO_VIAVEL',
      },
      autor,
    );
    expect(aprovado.justificativaTriagem).toBe('Falta documento.');
  });
});
