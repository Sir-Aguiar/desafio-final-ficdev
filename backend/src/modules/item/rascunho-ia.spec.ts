import { minutaParaTexto, sanitizarMinuta } from './minuta-rica.js';
import { textoPublicavel } from './publicacao.js';
import { rascunhoIa } from './rascunho-ia.js';

const item = { contatoNome: 'Maria Exemplo', municipio: 'Sinop', relato: '' };

describe('rascunhoIa', () => {
  it.each([
    [{ sugestao: 'VIAVEL' as const }, { solicitacao: true, denuncia: false }],
    [
      { sugestao: 'NAO_VIAVEL' as const },
      { solicitacao: true, denuncia: false },
    ],
    [
      { sugestao: 'NAO_VIAVEL' as const },
      { solicitacao: false, denuncia: true },
    ],
    [{ sugestao: null }, { solicitacao: false, denuncia: false }],
  ])('gera texto publicável e estável no sanitizador', (pre, entrada) => {
    const html = rascunhoIa(pre, entrada);
    expect(html).toBeTruthy();
    expect(sanitizarMinuta(html!)).toBe(html);
    expect(textoPublicavel(item, minutaParaTexto(html!), null)).toBe(true);
  });

  it('solicitação sem sugestão não gera rascunho', () => {
    expect(
      rascunhoIa({ sugestao: null }, { solicitacao: true, denuncia: false }),
    ).toBeNull();
  });

  it('denúncia usa o mesmo modelo fixo, sem depender da sugestão', () => {
    const a = rascunhoIa(
      { sugestao: 'VIAVEL' },
      { solicitacao: false, denuncia: true },
    );
    const b = rascunhoIa(
      { sugestao: 'NAO_VIAVEL' },
      { solicitacao: false, denuncia: true },
    );
    expect(a).toBe(b);
  });
});
