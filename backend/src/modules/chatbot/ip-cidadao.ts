import { BlockList, isIP } from 'node:net';
import { Logger } from '@nestjs/common';
import type { Request } from 'express';

/** Cabeçalho que o Streamlit manda com o IP que o proxy viu. */
export const CABECALHO_IP = 'x-cidadao-ip';

const logger = new Logger('IpCidadao');
let avisado = false;

const redeInterna = new BlockList();
redeInterna.addSubnet('10.0.0.0', 8);
redeInterna.addSubnet('172.16.0.0', 12);
redeInterna.addSubnet('192.168.0.0', 16);
redeInterna.addSubnet('127.0.0.0', 8);
redeInterna.addAddress('::1', 'ipv6');
redeInterna.addSubnet('fc00::', 7, 'ipv6');

const semMapeamento = (ip: string) => ip.replace(/^::ffff:/i, '');

function daRedeInterna(ip: string) {
  const familia = isIP(ip);
  return (
    familia !== 0 && redeInterna.check(ip, familia === 6 ? 'ipv6' : 'ipv4')
  );
}

/**
 * IP do cidadão para limites e abuso. O cabeçalho do Streamlit só vale se a conexão vier da
 * rede interna do Compose; da internet (ou de qualquer outra origem) é ignorado.
 */
export function ipDoCidadao(req: Pick<Request, 'socket' | 'get'>): string {
  if (!avisado && !req.get(CABECALHO_IP)) {
    avisado = true;
    logger.warn(
      'Chat web sem IP real do cidadão (X-Cidadao-IP ausente): o proxy deve sobrescrever X-Real-IP. Sem isso, todos dividem o mesmo limite por IP. Ver docs/deploy-vps.md.',
    );
  }
  const conexao = semMapeamento(req.socket.remoteAddress ?? '');
  const informado = req.get(CABECALHO_IP)?.trim();
  if (informado && isIP(informado) !== 0 && daRedeInterna(conexao))
    return semMapeamento(informado);
  return conexao || 'desconhecido';
}
