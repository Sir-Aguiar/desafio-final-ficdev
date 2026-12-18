// Consulta por protocolo + CPF (F-104, CA-CR-10) e recusa do CPF com pontuação (QA-CPF-08), na regra pura.
import { avancar, type Conversa } from './conversa.js';

const CPF = '529.982.247-25';

function caminhar(...mensagens: string[]) {
  let conversa: Conversa | null = null;
  let ultima = avancar(null, 'menu');
  for (const m of mensagens) {
    ultima = avancar(conversa, m);
    conversa = ultima.conversa;
  }
  return ultima;
}

describe('consulta de protocolo pede o CPF por regra fixa', () => {
  it('qualquer texto no passo do protocolo segue para o CPF, sem consultar', () => {
    for (const texto of ['MT-ABC123', 'mt-inexistente', 'qualquer coisa']) {
      const passo = caminhar('menu', '4', texto);
      expect(passo.acao).toBe('responder');
      expect(passo.conversa.passo).toBe('consulta_cpf');
      expect(passo.conversa.protocoloConsulta).toBe(texto.toUpperCase());
    }
  });

  it('CPF válido consulta com protocolo e CPF; o CPF não fica no estado', () => {
    const passo = caminhar('menu', '4', 'MT-ABC123', CPF);
    expect(passo).toMatchObject({
      acao: 'consultar',
      protocolo: 'MT-ABC123',
      cpf: '52998224725',
    });
    expect(JSON.stringify(passo.conversa)).not.toContain('52998224725');
  });

  it('"não tenho" consulta sem CPF (processo antigo); CPF inválido pede de novo e não consulta', () => {
    const antigo = caminhar('menu', '4', 'MT-A', 'não tenho');
    expect(antigo).toMatchObject({ acao: 'consultar', protocolo: 'MT-A' });
    expect(antigo).not.toHaveProperty('cpf', expect.anything());
    const invalido = caminhar('menu', '4', 'MT-A', '529.982.247-26');
    expect(invalido.acao).toBe('responder');
    expect(invalido.conversa.passo).toBe('consulta_cpf');
    expect(invalido.conversa.protocoloConsulta).toBe('MT-A');
  });

  it('cancelar sai da consulta', () => {
    expect(caminhar('menu', '4', 'MT-A', 'cancelar').conversa.passo).toBe(
      'menu',
    );
  });
});

describe('QA-CPF-08: recusa do CPF tolera pontuação', () => {
  it.each([
    'Prefiro não informar.',
    'prefiro não informar!',
    'Recuso.',
    'sem cpf...',
    'Pular.',
  ])('"%s" é recusa', (frase) => {
    const passo = caminhar('menu', '2', '1', '1', frase);
    expect(passo.conversa.cpfStatus).toBe('RECUSADO');
    expect(passo.conversa.cpfTentativas).toBeUndefined();
  });
});
