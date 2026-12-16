import { montarMinuta, situacaoDoItem } from './item.js';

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
      tipo: 'Não sei',
      municipio: 'Sinop',
      medicamento: 'cardiologia',
      descricao: 'motivo',
    });
    expect(minuta).toContain('Consulta especializada (SES04)');
    expect(minuta).toContain('Especialidade: cardiologia');
    expect(minuta).toContain('Tem encaminhamento médico: Não sei');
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
