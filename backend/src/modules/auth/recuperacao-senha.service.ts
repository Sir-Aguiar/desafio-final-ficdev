import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { hash } from 'bcrypt';
import { ApplicationError } from '../../common/errors/application-error.js';
import { EmailService } from '../../infra/email/email.service.js';
import { RecuperacaoFilaService } from '../../infra/fila/recuperacao-fila.service.js';
import type { RecuperarSenhaDto } from './dto/recuperar-senha.dto.js';
import {
  linkInvalido,
  type RedefinirSenhaDto,
} from './dto/redefinir-senha.dto.js';
import { RecuperacaoSenhaRepository } from './repositories/recuperacao-senha.repository.js';

export const mensagemRecuperacao =
  'Se houver uma conta ativa para este e-mail, enviaremos um link para redefinir a senha.';
export const hashToken = (valor: string) =>
  createHash('sha256').update(valor).digest('hex');

@Injectable()
export class RecuperacaoSenhaService {
  constructor(
    @Inject(RecuperacaoSenhaRepository)
    private readonly pedidos: RecuperacaoSenhaRepository,
    @Inject(RecuperacaoFilaService)
    private readonly fila: RecuperacaoFilaService,
    @Inject(EmailService) private readonly email: EmailService,
  ) {}

  async solicitar({ email }: RecuperarSenhaDto) {
    if (!this.email.habilitado) {
      throw new ApplicationError(
        503,
        'Recuperação indisponível. Tente novamente mais tarde.',
      );
    }
    const normalizado = email.trim().toLowerCase();
    await this.fila.verificarLimite('email', hashToken(normalizado), 3);
    const pedidoId = randomUUID();
    await this.pedidos.registrar(normalizado, pedidoId);
    await this.fila.publicar(pedidoId);
    return { message: mensagemRecuperacao };
  }

  async redefinir({ token, senha }: RedefinirSenhaDto) {
    const tokenHash = hashToken(token);
    await this.fila.verificarLimite('token', tokenHash, 5);
    if (!(await this.pedidos.tokenValido(tokenHash)))
      throw new ApplicationError(400, linkInvalido);
    const senhaHash = await hash(senha, 10);
    if (!(await this.pedidos.consumir(tokenHash, senhaHash)))
      throw new ApplicationError(400, linkInvalido);
  }

  async entregar(pedidoId: string) {
    const token = randomBytes(32).toString('hex');
    const entrega = await this.pedidos.prepararEntrega(
      pedidoId,
      hashToken(token),
    );
    if (entrega)
      await this.email.enviarRecuperacao(
        entrega.email,
        token,
        entrega.expiraEm,
      );
  }
}
