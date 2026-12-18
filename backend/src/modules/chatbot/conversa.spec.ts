import {
  avancar,
  avisoSomenteTexto,
  seguirDepoisDoCpf,
  type Conversa,
  type Passo,
} from './conversa.js';

const CPF = '529.982.247-25';
const TITULAR = { ref: crypto.randomUUID(), mascara: '***.***.***-25' };

/** Como o ConversaService: o passo 'cpf' vira titular e a conversa segue. */
function conversar(...mensagens: string[]) {
  let conversa: Conversa | null = null;
  let passo = avancar(conversa, mensagens[0]!);
  for (const mensagem of mensagens) {
    passo = avancar(conversa, mensagem);
    if (passo.acao === 'cpf') {
      const { conversa: seguinte, resposta } = seguirDepoisDoCpf(
        passo.conversa,
        TITULAR,
      );
      passo = { acao: 'responder', conversa: seguinte, resposta } as Passo;
    }
    conversa = passo.conversa;
  }
  return passo;
}

const ateRelato = ['menu', '3', '1', '1', CPF, 'Cuiabá'];

describe('conversa do WhatsApp', () => {
  it('trata texto livre sem coleta como dúvida', () => {
    expect(conversar('Como pego remédio?').acao).toBe('duvida');
    expect(conversar('menu', 'tenho uma pergunta').acao).toBe('duvida');
  });

  it('pede ciência antes de coletar e nada guarda na recusa', () => {
    expect(conversar('menu', '3').conversa.passo).toBe('ciencia');
    expect(conversar('menu', '3', '2').conversa).toMatchObject({
      passo: 'menu',
    });
  });

  it('coleta manifestação e solicitação até a confirmação', () => {
    const manifestacao = conversar(...ateRelato, 'Demora no posto', '1');
    expect(manifestacao).toMatchObject({
      acao: 'registrar',
      conversa: {
        fluxo: 'manifestacao',
        tipo: 'Reclamação',
        municipio: 'Cuiabá',
        texto: 'Demora no posto',
      },
    });
    expect(
      conversar('menu', '2', '1', '1', CPF, '2', 'Sinop', 'Remédio', '1').conversa,
    ).toMatchObject({ fluxo: 'solicitacao', tipo: 'Renovação' });
  });

  it('não registra sem confirmação e descarta ao cancelar', () => {
    expect(
      conversar(...ateRelato, 'relato', '2').conversa.texto,
    ).toBeUndefined();
    expect(conversar(...ateRelato, 'cancelar').conversa).not.toHaveProperty(
      'municipio',
    );
  });

  it('repete a pergunta em opção inválida e em texto longo, sem cortar', () => {
    expect(conversar('menu', '3', '1', '9').conversa.passo).toBe('tipo');
    const longo = conversar(...ateRelato, 'a'.repeat(501));
    expect(longo.conversa.passo).toBe('texto');
    expect(longo.conversa.texto).toBeUndefined();
    expect(conversar(...ateRelato, 'a'.repeat(500)).conversa.passo).toBe(
      'resumo',
    );
  });

  it('interrompe em urgência', () => {
    const passo = conversar(...ateRelato, 'Socorro, estou com falta de ar!');
    expect(passo.conversa).toMatchObject({ passo: 'livre' });
    expect(passo.conversa.municipio).toBeUndefined();
  });

  it('denúncia pede ciência própria, aceita 3.000 caracteres e não pede contato', () => {
    const ciencia = conversar('menu', '3', '1', '5');
    expect(ciencia.conversa).toMatchObject({
      passo: 'ciencia',
      tipo: 'Denúncia',
    });
    expect(ciencia.acao === 'responder' && ciencia.resposta).toContain(
      'sigilo é parcial',
    );
    const relato = conversar(
      'menu',
      '3',
      '1',
      '5',
      '1',
      'Cuiabá',
      'a'.repeat(3000),
    );
    expect(relato.conversa.passo).toBe('resumo');
    expect(
      conversar('menu', '3', '1', '5', '1', 'Cuiabá', 'a'.repeat(3001)).conversa
        .passo,
    ).toBe('texto');
  });

  it.each([
    ['quero me matar', ['188', '192']],
    ['Quero, me matar...', ['188']],
    ['socorro, quero morrer', ['188']],
    ['preciso de ajuda urgente', ['192', '190']],
    ['é uma urgencia', ['192', '190']],
    ['SOCORRO!', ['192', '190']],
  ])('orienta em "%s", com e sem coleta', (frase, numeros) => {
    for (const passo of [conversar(frase), conversar(...ateRelato, frase)]) {
      expect(passo).toMatchObject({ acao: 'responder', urgente: true });
      expect(passo.conversa.passo).toBe('livre');
      if (passo.acao === 'responder')
        for (const numero of numeros) expect(passo.resposta).toContain(numero);
    }
  });

  it.each([
    'Demora no atendimento do setor de urgência',
    'Fila no pronto socorro',
    'Sala com falta de ar condicionado',
  ])('aceita "%s" como relato', (relato) => {
    expect(conversar(...ateRelato, relato).conversa.passo).toBe('resumo');
  });

  it('descarta a coleta parada há mais de 24 horas', () => {
    const { conversa } = conversar(...ateRelato);
    const passo = avancar(
      conversa,
      'relato',
      conversa.atualizadoEm + 24 * 60 * 60 * 1000 + 1,
    );
    expect(passo.conversa).toMatchObject({ passo: 'menu' });
    expect(passo.conversa.municipio).toBeUndefined();
  });

  it('avisa que só aceita texto e repete a pergunta atual', () => {
    expect(avisoSomenteTexto(conversar(...ateRelato).conversa)).toContain(
      'relato',
    );
  });
});

describe('urgência: variações de sintoma grave (M-12)', () => {
  it.each([
    'dores no peito',
    'dor no meu peito',
    'dor forte no meu peito',
    'dor muito forte no peito',
    'aperto no peito',
    'estou sem ar',
    'faltando ar',
    'estou infartando',
    'estou sem respirar',
    'ele não está respirando',
    'ela não respira',
    'meu bebê não respira',
    'minha mãe parou de respirar',
    'não consegue respirar',
    'minha mãe está sem ar',
    'meu pai está sem ar',
    'meu filho ta sem ar',
  ])('orienta o 192 em "%s"', (frase) => {
    expect(JSON.stringify(avancar(null, frase))).toContain('192');
  });

  it.each([
    'estou sem ar condicionado',
    'está faltando ar-condicionado',
    'estou sem armário',
    'a sala está sem ar',
    'meu pai está sem ar condicionado',
    'faltando arquivo',
    'esse tecido não respira',
    'ele não respira pelo nariz',
    'exame para respirar melhor',
  ])('não trata "%s" como urgência', (frase) => {
    expect(JSON.stringify(avancar(null, frase, 1))).not.toContain('192');
  });
});
