import {
  exigeEncaminhamento,
  documentoDeApoio,
  montarMinuta,
  perguntaDaIndicacao,
  situacaoDoItem,
} from './item.js';

describe('item', () => {
  it('traduz o ciclo do processo', () => {
    expect(situacaoDoItem('RECEBIDO', undefined)).toBe('Aguardando análise');
    expect(situacaoDoItem('RESPONDIDO', 'APROVADA')).toBe('Aprovado');
    expect(situacaoDoItem('EM_CORRECAO', 'REPROVADA')).toBe('Reprovado');
    expect(situacaoDoItem('EM_CORRECAO', 'CORRECAO_SOLICITADA')).toBe(
      'Correção pedida',
    );
    expect(situacaoDoItem('EM_ANALISE', 'APROVADA')).toBe('Aguardando análise');
  });

  it('monta a minuta do cenário', () => {
    const minuta = montarMinuta({
      cenario: 'consulta',
      tipo: 'Inicial',
      municipio: 'Sinop',
      medicamento: 'cardiologia',
      descricao: 'motivo',
    });
    expect(minuta).toContain('Consulta especializada (SES04)');
    expect(minuta).toContain('Especialidade: cardiologia');
    expect(minuta).not.toContain('Tem encaminhamento médico');
    expect(minuta).toContain('Encaminhamento anexado: pendente');
  });

  it('a minuta da SES04 mostra o anexo, derivado da existência do arquivo', () => {
    const base = {
      cenario: 'consulta' as const,
      tipo: 'Inicial',
      municipio: 'Sinop',
      descricao: 'motivo',
    };
    expect(montarMinuta({ ...base, encaminhamentoAnexado: true })).toContain(
      'Encaminhamento anexado: sim',
    );
    expect(montarMinuta(base)).toContain('Encaminhamento anexado: pendente');
  });

  it.each(['medicamento', 'exame', 'tfd', 'transplante'] as const)(
    'a minuta de %s mostra o documento de apoio (anexado ou pendente)',
    (cenario) => {
      const base = {
        cenario,
        tipo: 'Inicial',
        municipio: 'Sinop',
        descricao: 'm',
      };
      expect(montarMinuta({ ...base, encaminhamentoAnexado: true })).toContain(
        'Documento de apoio: anexado',
      );
      expect(montarMinuta({ ...base, encaminhamentoAnexado: false })).toContain(
        'Documento de apoio: pendente',
      );
      expect(montarMinuta(base)).not.toContain('Documento de apoio');
    },
  );

  it('todo cenário tem o rótulo e a pergunta do documento de apoio, com a decisão judicial', () => {
    for (const c of [
      'medicamento',
      'consulta',
      'exame',
      'tfd',
      'transplante',
    ] as const) {
      const d = documentoDeApoio(c);
      expect(d.rotulo).not.toBe('');
      expect(d.pergunta).toContain('decisão judicial');
      expect(d.pergunta).toContain('pular');
    }
  });

  it('só a SES04 sai da pergunta sim/não/não sei', () => {
    expect(perguntaDaIndicacao('consulta')).toBe('');
    expect(exigeEncaminhamento('consulta')).toBe(true);
    for (const c of ['exame', 'tfd', 'transplante'] as const) {
      expect(perguntaDaIndicacao(c)).toMatch(/sim, não ou não sei/);
      expect(exigeEncaminhamento(c)).toBe(false);
    }
    expect(
      montarMinuta({
        cenario: 'exame',
        tipo: 'Sim',
        municipio: 'A',
        descricao: 'm',
      }),
    ).not.toContain('Encaminhamento anexado');
  });

  it('monta a minuta sem decidir nem listar documentos', () => {
    const minuta = montarMinuta({
      tipo: 'Inicial',
      municipio: 'Sinop',
      medicamento: 'Exemplol',
      descricao: 'uso contínuo',
    });
    expect(minuta).toContain('Medicamento: Exemplol');
    expect(minuta).not.toMatch(/documento/i);
    expect(minuta).toContain('não é o pedido formal');
    expect(minuta).not.toMatch(/deferid/i);
  });
});
