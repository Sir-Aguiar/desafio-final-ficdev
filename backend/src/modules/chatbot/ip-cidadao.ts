import { BlockList, isIP } from 'node:net';
import type { Request } from 'express';

/** Cabeçalho que o Streamlit manda com o IP que o proxy viu. */
export const CABECALHO_IP = 'x-cidadao-ip';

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
  const conexao = semMapeamento(req.socket.remoteAddress ?? '');
  const informado = req.get(CABECALHO_IP)?.trim();
  if (informado && isIP(informado) !== 0 && daRedeInterna(conexao))
    return semMapeamento(informado);
  return conexao || 'desconhecido';
}
