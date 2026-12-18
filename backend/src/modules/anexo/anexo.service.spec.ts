import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { EnvService } from '../../config/env.service.js';
import type { FilaService } from '../../infra/fila/fila.service.js';
import type { PrismaService } from '../../infra/prisma/prisma.service.js';
import { Readable } from 'node:stream';
import { AnexoService } from './anexo.service.js';

type Linha = Record<string, unknown>;

function montar(dir: string) {
  const linhas: Linha[] = [];
  const acessos: Linha[] = [];
  const prisma = {
    anexo: {
      findUnique: vi.fn(
        async ({ where }: { where: Linha }) =>
          linhas.find((l) =>
            Object.entries(where).every(([k, v]) => l[k] === v),
          ) ?? null,
      ),
      create: vi.fn(async ({ data }: { data: Linha }) => {
        linhas.push({ estado: 'RECEBIDO', excluidoEm: null, ...data });
      }),
      update: vi.fn(async ({ where, data }: { where: Linha; data: Linha }) => {
        Object.assign(
          linhas.find((l) => l.id === where.id)!,
          data,
        );
      }),
      findMany: vi.fn(async (args?: { where?: { processoId?: unknown } }) =>
        typeof args?.where?.processoId === 'string'
          ? linhas.filter((l) => l.processoId === args.where?.processoId)
          : linhas.filter((l) => !l.processoId && !l.excluidoEm),
      ),
    },
    acessoAnexo: {
      create: vi.fn(async ({ data }: { data: Linha }) => acessos.push(data)),
      findMany: vi.fn(async () =>
        acessos
          .filter((a) => a.acao === 'VER_TEXTO')
          .map((a) => ({ anexoId: a.anexoId })),
      ),
    },
  };
  const fila = { publish: vi.fn(async () => '1-0') };
  const servico = new AnexoService(
    prisma as unknown as PrismaService,
    { get: () => dir } as unknown as EnvService,
    fila as unknown as FilaService,
  );
  return { servico, linhas, acessos, fila };
}

const entrada = (categoria: 'IMAGEM' | 'VIDEO' = 'IMAGEM') => ({
  sessaoRef: 's1',
  origemId: 'm1',
  categoria,
  mediaId: 'x',
  canal: { versao: 'v1.0', token: 't' },
});
const jpeg = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.alloc(64),
]);

describe('AnexoService', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'anexos-'));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('guarda com nome gerado, registra e enfileira', async () => {
    const { servico, linhas, fila } = montar(dir);
    await writeFile(join(dir, 'baixado'), jpeg);
    await expect(
      servico.guardar(join(dir, 'baixado'), entrada()),
    ).resolves.toEqual({
      ok: true,
      duplicado: false,
    });
    expect(linhas[0]).toMatchObject({ tipo: 'IMAGEM', mimeType: 'image/jpeg' });
    expect(existsSync(join(dir, linhas[0]!.chaveArquivo as string))).toBe(true);
    expect(fila.publish).toHaveBeenCalledWith('anexos:processar', {
      anexoId: linhas[0]!.id,
    });
  });

  it('recusa conteúdo que não é do tipo declarado e não guarda nada', async () => {
    const { servico, linhas } = montar(dir);
    await writeFile(join(dir, 'baixado'), jpeg);
    await expect(
      servico.guardar(join(dir, 'baixado'), entrada('VIDEO')),
    ).resolves.toEqual({
      ok: false,
      motivo: 'TIPO',
    });
    expect(linhas).toHaveLength(0);
    expect(await readdir(dir)).toEqual([]);
  });

  describe('duração e áudio já transcrito', () => {
    const webm = Buffer.concat([
      Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
      Buffer.alloc(64),
    ]);
    const ogg = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(64)]);
    afterEach(() => vi.unstubAllGlobals());

    it.each([
      [301, false],
      [300, true],
    ])('vídeo de %s s: aceito=%s', async (segundos, aceito) => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: true, json: async () => ({ segundos }) })),
      );
      const { servico, linhas, fila } = montar(dir);
      await writeFile(join(dir, 'baixado'), webm);
      await expect(
        servico.guardar(join(dir, 'baixado'), entrada('VIDEO')),
      ).resolves.toMatchObject(aceito ? { ok: true } : { motivo: 'LONGO' });
      expect(linhas).toHaveLength(aceito ? 1 : 0);
      expect(fila.publish).toHaveBeenCalledTimes(aceito ? 1 : 0);
      if (!aceito) expect(await readdir(dir)).toEqual([]);
    });

    it('sem resposta do backend-python ou sem duração o vídeo é recusado', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          throw new Error('fora');
        }),
      );
      const { servico } = montar(dir);
      await writeFile(join(dir, 'baixado'), webm);
      await expect(
        servico.guardar(join(dir, 'baixado'), entrada('VIDEO')),
      ).resolves.toMatchObject({ ok: false, motivo: 'TIPO' });
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: true, json: async () => ({ segundos: null }) })),
      );
      await writeFile(join(dir, 'baixado'), webm);
      await expect(
        servico.guardar(join(dir, 'baixado'), entrada('VIDEO')),
      ).resolves.toMatchObject({ ok: false, motivo: 'TIPO' });
    });

    it('áudio já transcrito vira evidência pronta, sem fila', async () => {
      const { servico, linhas, fila } = montar(dir);
      await writeFile(join(dir, 'baixado'), ogg);
      await servico.guardar(
        join(dir, 'baixado'),
        { sessaoRef: 's1', origemId: 'm9', categoria: 'AUDIO' },
        'relato falado',
      );
      expect(linhas[0]).toMatchObject({
        tipo: 'AUDIO',
        estado: 'PROCESSADO',
        textoExtraido: 'relato falado',
      });
      expect(fila.publish).not.toHaveBeenCalled();
    });

    it('baixarDoWeb entrega o temporário e respeita o teto, sem criar anexo', async () => {
      const { servico, linhas } = montar(dir);
      const bom = await servico.baixarDoWeb(Readable.from([ogg]), 1024);
      expect(bom.ok && existsSync(bom.temporario)).toBe(true);
      if (bom.ok) await servico.descartarTemporario(bom.temporario);
      await expect(
        servico.baixarDoWeb(Readable.from([ogg, ogg]), ogg.length),
      ).resolves.toEqual({ ok: false, motivo: 'GRANDE' });
      expect(linhas).toHaveLength(0);
      expect(await readdir(dir)).toEqual([]);
    });
  });

  it('mantém o anexo mesmo com a fila fora do ar', async () => {
    const { servico, linhas, fila } = montar(dir);
    fila.publish.mockRejectedValueOnce(new Error('redis'));
    await writeFile(join(dir, 'baixado'), jpeg);
    await expect(
      servico.guardar(join(dir, 'baixado'), entrada()),
    ).resolves.toMatchObject({ ok: true });
    expect(linhas).toHaveLength(1);
  });

  it('descarta arquivos soltos e deixa só o registro sem conteúdo', async () => {
    const { servico, linhas } = montar(dir);
    await writeFile(join(dir, 'baixado'), jpeg);
    await servico.guardar(join(dir, 'baixado'), entrada());
    linhas[0]!.textoExtraido = 'texto';
    await servico.descartar('s1');
    expect(linhas[0]).toMatchObject({
      motivoExclusao: 'COLETA_NAO_CONFIRMADA',
      textoExtraido: null,
    });
    expect(await readdir(dir)).toEqual([]);
  });

  it('reprocessa só anexo em estado final e registra quem pediu', async () => {
    const { servico, linhas, acessos, fila } = montar(dir);
    await writeFile(join(dir, 'baixado'), jpeg);
    await servico.guardar(join(dir, 'baixado'), entrada());
    const id = linhas[0]!.id as string;
    await expect(servico.reprocessar(id, 'u1')).rejects.toMatchObject({
      status: 409,
    });
    linhas[0]!.estado = 'FALHOU';
    await servico.reprocessar(id, 'u1');
    expect(linhas[0]).toMatchObject({
      estado: 'RECEBIDO',
      textoExtraido: null,
    });
    expect(acessos).toEqual([
      expect.objectContaining({ acao: 'REPROCESSAR', usuarioRef: 'u1' }),
    ]);
    expect(fila.publish).toHaveBeenCalledTimes(2);
  });

  it('M-3: audita a leitura do texto extraído, sem repetir a cada consulta', async () => {
    const { servico, linhas, acessos } = montar(dir);
    linhas.push(
      {
        id: 'a1',
        processoId: 'p1',
        textoExtraido: 'texto lido',
        estado: 'PROCESSADO',
      },
      { id: 'a2', processoId: 'p1', textoExtraido: null, estado: 'RECEBIDO' },
    );

    await servico.listar('p1', 'gestor-1');
    await servico.listar('p1', 'gestor-1');

    expect(acessos).toEqual([
      expect.objectContaining({
        anexoId: 'a1',
        processoId: 'p1',
        usuarioRef: 'gestor-1',
        acao: 'VER_TEXTO',
      }),
    ]);
    expect(JSON.stringify(acessos)).not.toContain('texto lido');
  });

  it('não abre anexo apagado', async () => {
    const { servico, linhas } = montar(dir);
    await writeFile(join(dir, 'baixado'), jpeg);
    await servico.guardar(join(dir, 'baixado'), entrada());
    await servico.excluir(linhas[0]!.id as string, 'u1');
    await expect(
      servico.abrir(linhas[0]!.id as string, 'u1', false),
    ).rejects.toMatchObject({ status: 404 });
  });

  describe('chat web', () => {
    const entradaWeb = {
      sessaoRef: 's1',
      origemId: 'w1',
      categoria: 'IMAGEM' as const,
    };

    it('grava o corpo como no WhatsApp: tipo real, nome gerado, fila', async () => {
      const { servico, linhas, fila } = montar(dir);
      await expect(
        servico.receberDoWeb(entradaWeb, Readable.from([jpeg]), 1024),
      ).resolves.toEqual({ ok: true, duplicado: false });
      expect(linhas[0]).toMatchObject({
        tipo: 'IMAGEM',
        mimeType: 'image/jpeg',
      });
      expect(fila.publish).toHaveBeenCalledTimes(1);
      expect(await readdir(dir)).toEqual([`${String(linhas[0]!.id)}.jpg`]);
    });

    it('recusa acima do teto sem deixar arquivo', async () => {
      const { servico, linhas } = montar(dir);
      const partes = Readable.from([jpeg, jpeg, jpeg]);
      await expect(
        servico.receberDoWeb(entradaWeb, partes, jpeg.length * 2),
      ).resolves.toEqual({ ok: false, motivo: 'GRANDE' });
      expect(linhas).toHaveLength(0);
      expect(await readdir(dir)).toEqual([]);
    });

    it('recusa tipo diferente do declarado', async () => {
      const { servico } = montar(dir);
      await expect(
        servico.receberDoWeb(
          { ...entradaWeb, categoria: 'AUDIO' },
          Readable.from([jpeg]),
          1024,
        ),
      ).resolves.toEqual({ ok: false, motivo: 'TIPO' });
      expect(await readdir(dir)).toEqual([]);
    });

    it('reenvio com o mesmo id não duplica', async () => {
      const { servico, linhas } = montar(dir);
      await servico.receberDoWeb(entradaWeb, Readable.from([jpeg]), 1024);
      await expect(
        servico.receberDoWeb(entradaWeb, Readable.from([jpeg]), 1024),
      ).resolves.toEqual({ ok: true, duplicado: true });
      expect(linhas).toHaveLength(1);
    });
  });
});
