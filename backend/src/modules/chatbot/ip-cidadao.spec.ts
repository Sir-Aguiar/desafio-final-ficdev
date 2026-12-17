import { ipDoCidadao } from './ip-cidadao.js';

const pedido = (remoto: string, cabecalho?: string) => ({
  socket: { remoteAddress: remoto },
  get: (nome: string) => (nome === 'x-cidadao-ip' ? cabecalho : undefined),
});

describe('IP do cidadão', () => {
  it('aceita o cabeçalho vindo da rede interna do Compose', () => {
    expect(ipDoCidadao(pedido('172.18.0.7', '203.0.113.9') as never)).toBe(
      '203.0.113.9',
    );
    expect(
      ipDoCidadao(pedido('::ffff:172.18.0.7', '2001:db8::1') as never),
    ).toBe('2001:db8::1');
  });

  it('ignora o cabeçalho forjado vindo da internet', () => {
    expect(ipDoCidadao(pedido('198.51.100.20', '203.0.113.9') as never)).toBe(
      '198.51.100.20',
    );
    expect(
      ipDoCidadao(pedido('::ffff:198.51.100.20', '10.0.0.1') as never),
    ).toBe('198.51.100.20');
  });

  it('ignora cabeçalho que não é IP', () => {
    expect(
      ipDoCidadao(pedido('172.18.0.7', 'x\r\nSet-Cookie: a') as never),
    ).toBe('172.18.0.7');
  });

  it('sem cabeçalho vale o IP da conexão', () => {
    expect(ipDoCidadao(pedido('172.18.0.7') as never)).toBe('172.18.0.7');
  });
});
