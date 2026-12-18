import { montar, conferir } from './snapshot.js';
import { gerarSchema } from './dto/gerar.dto.js';
const filtros = gerarSchema.parse({
  inicio: '2026-10-19',
  fim: '2026-10-25',
  categorias: [],
  situacoes: [],
});
const linha = {
  grupo: 'fluxo',
  semana: '2026-10-19',
  categoria: 'SOLICITACOES',
  eixo: 'SES01',
  serie: 'ABERTURA',
  valor: 3,
  segundos: 0,
};
it('mantém o recorte sem dados e não estima taxas', () => {
  const { pacote, texto } = montar(filtros, [], 'a', null);
  expect(pacote.indicadores[3].valor).toBeNull();
  expect(texto).toContain('Sem dados no período');
  expect(conferir(texto + ' 789', pacote)).toBe(false);
});
it('separa a comparação do total e ignora o relógio na assinatura', () => {
  const linhas = [linha, { ...linha, semana: '2026-10-12', valor: 1 }];
  const a = montar(filtros, linhas, 'a', null);
  expect(a.texto).toContain('aumentaram');
  expect(a.texto).toContain('amostra pequena');
  expect(a.pacote.indicadores[0].valor).toBe(3);
  expect(conferir(a.texto, a.pacote)).toBe(true);
  expect(a.assinatura).toBe(montar(filtros, linhas, 'b', null).assinatura);
  expect(a.assinatura).not.toBe(montar(filtros, [linha], 'b', null).assinatura);
});
