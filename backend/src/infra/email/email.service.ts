import { Inject, Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { EnvService } from '../../config/env.service.js';

@Injectable()
export class EmailService {
  constructor(@Inject(EnvService) private readonly env: EnvService) {}

  get habilitado() {
    return Boolean(this.env.get('SMTP_URL'));
  }

  async enviarRecuperacao(email: string, token: string, expiraEm: Date) {
    const smtp = this.env.get('SMTP_URL');
    const origem = this.env.get('APP_PUBLIC_URL');
    if (!smtp || !origem) throw new Error('Envio de e-mail não configurado.');
    const link = new URL('/redefinir-senha', origem);
    link.hash = new URLSearchParams({ token }).toString();
    // Um transporte por tentativa permite interromper toda a operação no prazo total.
    const transporte = nodemailer.createTransport({
      url: smtp,
      requireTLS: this.env.get('SMTP_REQUIRE_TLS'),
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 10_000,
      logger: false,
      debug: false,
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        transporte.sendMail({
          from: this.env.get('MAIL_FROM'),
          to: email,
          subject: 'Redefinição de senha — Saúde Integrada MT',
          text: `Recebemos um pedido para redefinir sua senha.\n\n${link.href}\n\nEste link é de uso único e expira em ${expiraEm.toISOString()} (UTC), 30 minutos após o pedido. Somente o link mais recente funciona. Se você não solicitou, ignore esta mensagem.`,
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            transporte.close();
            reject(new Error('Prazo de envio excedido.'));
          }, 10_000);
        }),
      ]);
    } finally {
      clearTimeout(timer);
      transporte.close();
    }
  }
}
