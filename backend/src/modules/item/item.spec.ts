import { montarMinuta, situacaoDoItem } from './item.js';
import { conferirSenha, gerarHash } from './senha.js';
import { tokenDoCookie } from './sessao.service.js';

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

  it('confere senha e lê só o cookie de sessão', () => {
    const hash = gerarHash('segredo-de-teste');
    expect(conferirSenha('segredo-de-teste', hash)).toBe(true);
    expect(conferirSenha('outra', hash)).toBe(false);
    expect(conferirSenha('qualquer', '!')).toBe(false);
    const token = 'a'.repeat(64);
    expect(tokenDoCookie(`x=1; painel_sessao=${token}`)).toBe(token);
    expect(tokenDoCookie(`outro_painel_sessao=${token}`)).toBeUndefined();
  });
});
