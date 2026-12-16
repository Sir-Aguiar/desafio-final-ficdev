import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApplicationError } from './application-error.js';

@Catch(ApplicationError)
export class ApplicationErrorFilter implements ExceptionFilter<ApplicationError> {
  catch(exception: ApplicationError, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    http
      .getResponse<Response>()
      .status(exception.status)
      .json({
        error: {
          status: exception.status,
          message: exception.message,
          name: exception.name,
          timestamp: new Date().toISOString(),
          path: http.getRequest<Request>().path,
        },
      });
  }
}
