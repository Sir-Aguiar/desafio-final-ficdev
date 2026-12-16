import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch(PayloadTooLargeException)
export class ArquivoGrandeFilter implements ExceptionFilter {
  catch(_exception: PayloadTooLargeException, host: ArgumentsHost) {
    const contexto = host.switchToHttp();
    const response = contexto.getResponse<Response>();
    const request = contexto.getRequest<Request>();

    response.status(400).json({
      error: {
        status: 400,
        message: 'Escolha um arquivo de até 25 MB.',
        name: 'ApplicationError',
        timestamp: new Date().toISOString(),
        path: request.url,
      },
    });
  }
}
