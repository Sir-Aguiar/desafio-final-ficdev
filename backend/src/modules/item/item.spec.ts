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

  it('monta a minuta sem decidir sobre o pedido', () => {
    const minuta = montarMinuta({
      tipo: 'Inicial',
      municipio: 'Sinop',
      descricao: 'Medicamento fictício',
      documentos: [{ nome: 'Receita', obrigatorio: true }],
    });
    expect(minuta).toContain('- Receita');
    expect(minuta).toContain('não foram conferidos');
    expect(minuta).not.toMatch(/deferid/i);
  });
});
