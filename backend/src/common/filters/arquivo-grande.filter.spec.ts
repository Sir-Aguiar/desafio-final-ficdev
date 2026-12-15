import { ArgumentsHost, PayloadTooLargeException } from '@nestjs/common';
import { ArquivoGrandeFilter } from './arquivo-grande.filter.js';

describe('ArquivoGrandeFilter', () => {
  it('traduz arquivo acima do limite para a mensagem do acervo', () => {
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ url: '/acervo/documentos' }),
      }),
    } as unknown as ArgumentsHost;

    new ArquivoGrandeFilter().catch(
      new PayloadTooLargeException('File too large'),
      host,
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      error: expect.objectContaining({
        status: 400,
        message: 'Escolha um arquivo de até 25 MB.',
        name: 'ApplicationError',
        path: '/acervo/documentos',
      }),
    });
  });
});
