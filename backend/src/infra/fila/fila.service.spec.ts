import { FilaService } from './fila.service.js';
import { FILA_FALHAS, FILA_INGESTAO, GRUPO_INGESTAO } from './filas.js';
import type { RedisService } from '../redis/redis.service.js';

function criarFila() {
  const client = {
    xgroup: vi.fn(),
    xadd: vi.fn(),
    xlen: vi.fn(),
    xinfo: vi.fn(),
    xpending: vi.fn(),
    xautoclaim: vi.fn(),
    xack: vi.fn(),
    xrange: vi.fn(),
    xdel: vi.fn(),
  };
  const fila = new FilaService({ client } as unknown as RedisService);
  return { fila, client };
}

describe('FilaService', () => {
  it('publica quando o grupo já existe', async () => {
    const { fila, client } = criarFila();
    client.xgroup.mockRejectedValue(
      new Error('BUSYGROUP Consumer Group name already exists'),
    );
    client.xadd.mockResolvedValue('10-0');

    const id = await fila.publish(FILA_INGESTAO, { documentoId: 'abc' });

    expect(id).toBe('10-0');
    expect(client.xgroup).toHaveBeenCalledWith(
      'CREATE',
      FILA_INGESTAO,
      GRUPO_INGESTAO,
      '$',
      'MKSTREAM',
    );
    expect(client.xadd).toHaveBeenCalledWith(
      FILA_INGESTAO,
      '*',
      'dados',
      JSON.stringify({ documentoId: 'abc' }),
    );
  });

  it('resume as mensagens pendentes', async () => {
    const { fila, client } = criarFila();
    client.xpending.mockResolvedValue([2, '1-0', '2-0', [['worker-a', 2]]]);

    await expect(fila.pending(FILA_INGESTAO, GRUPO_INGESTAO)).resolves.toEqual({
      total: 2,
      menorId: '1-0',
      maiorId: '2-0',
      consumidores: [{ nome: 'worker-a', total: 2 }],
    });
  });

  it('reenfileira a mensagem e confirma a anterior', async () => {
    const { fila, client } = criarFila();
    client.xrange.mockResolvedValue([
      ['1-0', ['dados', '{"documentoId":"abc"}']],
    ]);
    client.xadd.mockResolvedValue('3-0');
    client.xack.mockResolvedValue(1);

    await expect(
      fila.requeue(FILA_INGESTAO, GRUPO_INGESTAO, ['1-0']),
    ).resolves.toEqual(['3-0']);
    expect(client.xadd).toHaveBeenCalledWith(
      FILA_INGESTAO,
      '*',
      'dados',
      JSON.stringify({ documentoId: 'abc' }),
    );
    expect(client.xack).toHaveBeenCalledWith(
      FILA_INGESTAO,
      GRUPO_INGESTAO,
      '1-0',
    );
  });

  it('move a mensagem para a fila de falhas com o id de origem', async () => {
    const { fila, client } = criarFila();
    client.xgroup.mockResolvedValue('OK');
    client.xrange.mockResolvedValue([
      ['1-0', ['dados', '{"documentoId":"abc"}']],
    ]);
    client.xadd.mockResolvedValue('9-0');
    client.xack.mockResolvedValue(1);

    await expect(
      fila.moveToDeadLetter(
        FILA_INGESTAO,
        GRUPO_INGESTAO,
        ['1-0'],
        FILA_FALHAS,
      ),
    ).resolves.toEqual(['9-0']);
    expect(client.xgroup).toHaveBeenCalledWith(
      'CREATE',
      FILA_FALHAS,
      GRUPO_INGESTAO,
      '$',
      'MKSTREAM',
    );
    expect(client.xadd).toHaveBeenCalledWith(
      FILA_FALHAS,
      '*',
      'dados',
      JSON.stringify({ documentoId: 'abc' }),
      'idOrigem',
      '1-0',
    );
    expect(client.xack).toHaveBeenCalledWith(
      FILA_INGESTAO,
      GRUPO_INGESTAO,
      '1-0',
    );
  });
});
