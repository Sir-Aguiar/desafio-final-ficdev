import { describe, expect, it, vi } from 'vitest';
import type { EmailService } from '../../infra/email/email.service.js';
import type {
  PedidoNaFila,
  RecuperacaoFilaService,
} from '../../infra/fila/recuperacao-fila.service.js';
import { RecuperacaoSenhaConsumer } from './recuperacao-senha.consumer.js';
import type { RecuperacaoSenhaService } from './recuperacao-senha.service.js';

async function executar(
  tentativas: number[],
  entregar: ReturnType<typeof vi.fn>,
) {
  const pedidos: PedidoNaFila[] = tentativas.map((tentativa) => ({
    id: `${tentativa}-0`,
    pedidoId: 'e3d734b6-3886-4829-9bd3-5511c193f346',
    tentativas: tentativa,
  }));
  const fila = {
    iniciar: vi.fn(),
    confirmar: vi.fn(),
    ler: vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return pedidos.shift() ?? null;
    }),
  };
  const consumidor = new RecuperacaoSenhaConsumer(
    fila as unknown as RecuperacaoFilaService,
    { entregar } as unknown as RecuperacaoSenhaService,
    { habilitado: true } as EmailService,
  );
  await consumidor.onModuleInit();
  try {
    await expect.poll(() => fila.confirmar.mock.calls.length).toBe(1);
  } finally {
    await consumidor.onModuleDestroy();
  }
  return fila;
}

describe('Consumidor de recuperação', () => {
  it('mantém falhas transitórias pendentes e confirma somente após sucesso', async () => {
    const entregar = vi
      .fn()
      .mockRejectedValueOnce(new Error('SMTP indisponível'))
      .mockResolvedValueOnce(undefined);
    const fila = await executar([1, 2], entregar);
    expect(entregar).toHaveBeenCalledTimes(2);
    expect(fila.confirmar).toHaveBeenCalledExactlyOnceWith('2-0');
  });

  it('descarta após a terceira falha e não envia uma quarta vez após reinício', async () => {
    const entregar = vi.fn().mockRejectedValue(new Error('SMTP indisponível'));
    const fila = await executar([1, 2, 3], entregar);
    expect(entregar).toHaveBeenCalledTimes(3);
    expect(fila.confirmar).toHaveBeenCalledExactlyOnceWith('3-0');
    entregar.mockClear();
    await executar([4], entregar);
    expect(entregar).not.toHaveBeenCalled();
  });
});
