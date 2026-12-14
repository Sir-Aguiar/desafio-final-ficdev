import { timingSafeEqual } from 'node:crypto';
import {
  Inject,
  Injectable,
  ServiceUnavailableException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';
import { EnvService } from '../../config/env.service.js';

@Injectable()
export class ChatbotGuard implements CanActivate {
  constructor(@Inject(EnvService) private readonly env: EnvService) {}

  canActivate(context: ExecutionContext): boolean {
    const token = this.env.get('CHATBOT_API_TOKEN');
    if (!token)
      throw new ServiceUnavailableException(
        'Fachada sem credencial configurada.',
      );
    const expected = Buffer.from(`Bearer ${token}`);
    const received = Buffer.from(
      context.switchToHttp().getRequest<Request>().get('Authorization') ?? '',
    );
    return (
      received.length === expected.length && timingSafeEqual(received, expected)
    );
  }
}
