import { RelatorioService } from './relatorio.service.js';
import type { RelatorioRepository } from './repositories/relatorio.repository.js';
const base = () => ({
  id: 'r',
  revisao: 1,
  situacao: 'AGUARDANDO_REVISAO',
  geradoEm: new Date(),
  pacote: {},
  versoes: [{ versao: 1, texto: 'minuta' }],
  decisoes: [],
  publicadaVersao: null,
});
describe('Revisao gerencial', () => {
  it('bloqueia publicacao sem aprovacao', async () => {
    const repo = {
      buscar: async () => base(),
      bloquear: vi.fn(async () => {}),
    };
    await expect(
      new RelatorioService(repo as unknown as RelatorioRepository).publicada(
        'r',
      ),
    ).rejects.toMatchObject({ status: 422 });
  });
  it('recusa decisao sobre versao antiga', async () => {
    const atualizar = vi.fn();
    const repo = { buscar: async () => base(), atualizar };
    await expect(
      new RelatorioService(repo as unknown as RelatorioRepository).decidir(
        'r',
        { versao: 2, decisao: 'APROVADO' },
        'u',
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(atualizar).not.toHaveBeenCalled();
  });
  it('correcao exige motivo', async () => {
    const repo = {
      buscar: async () => base(),
      bloquear: vi.fn(async () => {}),
    };
    await expect(
      new RelatorioService(repo as unknown as RelatorioRepository).decidir(
        'r',
        { versao: 1, decisao: 'CORRECAO' },
        'u',
      ),
    ).rejects.toMatchObject({ status: 422 });
  });
});
