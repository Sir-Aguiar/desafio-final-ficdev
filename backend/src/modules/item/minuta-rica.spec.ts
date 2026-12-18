import {
  minutaParaTexto,
  minutaParaWhatsapp,
  sanitizarMinuta,
} from './minuta-rica.js';

describe('minuta rica', () => {
  it('mantém só os marcadores permitidos e remove atributos', () => {
    expect(
      sanitizarMinuta(
        '<h1 class="x">Título</h1><p style="color:red">A <b>b</b> <i>i</i></p><h3>Sub</h3><ol><li>um</li></ol>',
      ),
    ).toBe(
      '<h2>Título</h2><p>A <strong>b</strong> <em>i</em></p><h3>Sub</h3><ol><li>um</li></ol>',
    );
  });

  it.each([
    ['<script>alert(1)</script>Texto', 'Texto'],
    ['<style>p{}</style>Texto', 'Texto'],
    ['<img src=x onerror=alert(1)>Texto', 'Texto'],
    ['<a href="javascript:alert(1)">link</a>', 'link'],
    ['<iframe src="//x"></iframe>Texto', 'Texto'],
    ['<!-- c -->Texto', 'Texto'],
    ['<scr<script>ipt>alert(1)</scr</script>ipt>', ''],
    ['a < b e c > d', 'a &lt; b e c &gt; d'],
  ])('neutraliza %s', (entrada, saida) => {
    const limpo = sanitizarMinuta(entrada);
    expect(limpo).toBe(saida);
    expect(limpo).not.toMatch(/<(?!\/?(?:p|br|strong|em|h2|h3|ul|ol|li)>)/);
  });

  it('deixa texto simples como está', () => {
    expect(sanitizarMinuta('Resposta simples.\n\nOutra linha.')).toBe(
      'Resposta simples.\n\nOutra linha.',
    );
  });

  it('converte para texto puro e para WhatsApp', () => {
    const html =
      '<h2>Título</h2><p>Texto <strong>forte</strong> e <em>leve</em>.</p><ul><li>a</li><li>b</li></ul><ol><li>x</li><li>y</li></ol>';
    expect(minutaParaTexto(html)).toBe(
      'Título\nTexto forte e leve.\na\nb\n\nx\ny',
    );
    expect(minutaParaWhatsapp(html)).toBe(
      '*Título*\n\nTexto *forte* e _leve_.\n\n- a\n- b\n1. x\n2. y',
    );
    expect(minutaParaWhatsapp('Texto &lt;b&gt;')).toBe('Texto <b>');
  });
});
