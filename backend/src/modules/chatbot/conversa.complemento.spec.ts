// Complemento com documento de apoio depois do registro: protocolo + CPF do titular (mesma conferência
// da consulta, bloqueio de 5 erros), só imagem, web e WhatsApp iguais. CPF fictício válido.
import { redisFalso } from '../../../test/redis-falso.js';
import type { RedisService } from '../../infra/redis/redis.service.js';
import type { AnexoService } from '../anexo/anexo.service.js';
import type { ItemService } from '../item/item.service.js';
import type { PreVereditoService } from '../item/pre-veredito.service.js';
import type { TitularService } from '../titular/titular.service.js';
import { avancar, EXEMPLO_PROTOCOLO, type Conversa } from './conversa.js';
import { ConversaService, TENTATIVAS_CONSULTA } from './conversa.service.js';
import type { Orquestrar } from './orquestracao.js';
import { AVISOS_ANEXO } from './anexo-avisos.js';

const CPF = '529.982.247-25';
const TITULAR = {
  ref: '7c0b2f63-1d4e-4a57-9b43-0f2a6d8c1e55',
  mascara: '***.***.***-25',
};
const PROCESSO = '0e6b1c2a-3d4f-4a5b-8c7d-9e0f1a2b3c4d';

function montar(canal: 'web' | 'whatsapp') {
  const redis = redisFalso();
  const itens = {
    disponivel: vi.fn(async () => true),
    consultar: vi.fn(),
    complementar: vi.fn(),
    localizarParaDocumento: vi.fn(
      async (_p: string, _s: string, _w: boolean, titular?: string) =>
        titular === TITULAR.ref
          ? { processoId: PROCESSO, aceitaDocumento: true, aberto: true }
          : null,
    ),
    documentoDeApoioRecebido: vi.fn(
      async (): Promise<string[] | 'fechado'> => ['anexo-1'],
    ),
  };
  const titulares = {
    buscarPorCpf: vi.fn(async (cpf: string) =>
      cpf.replace(/\D/g, '') === '52998224725' ? TITULAR : null,
    ),
  };
  const anexos = {
    vincular: vi.fn(async () => 0),
    descartar: vi.fn(async () => 0),
  };
  const pre = { gerar: vi.fn(async () => undefined) };
  const servico = new ConversaService(
    redis as unknown as RedisService,
    itens as unknown as ItemService,
    anexos as unknown as AnexoService,
    undefined,
    titulares as unknown as TitularService,
    pre as unknown as PreVereditoService,
  );
  const orquestrar = vi.fn<Orquestrar>(async () => {
    throw new Error('fora do ar');
  });
  const duvida = vi.fn(async () => 'resposta do acervo');
  let n = 0;
  const enviar = (texto: string, sessao = 'sessao') =>
    servico.responder(
      sessao,
      `m${++n}`,
      texto,
      duvida,
      orquestrar,
      canal === 'web' ? undefined : '5565999990000',
      { web: canal === 'web' },
    );
  return {
    servico,
    redis,
    itens,
    titulares,
    anexos,
    pre,
    orquestrar,
    duvida,
    enviar,
  };
}

describe.each(['whatsapp', 'web'] as const)(
  'complemento com documento de apoio (%s)',
  (canal) => {
    it('protocolo, CPF do titular e imagem: vincula, refaz o pré-veredito e responde; nada vai ao n8n nem à IA', async () => {
      const { enviar, servico, itens, pre, orquestrar, duvida } =
        montar(canal);
      expect(await enviar('complementar MT-ABC123')).toContain(
        'CPF do titular',
      );
      expect(await servico.situacaoParaAnexo('sessao', 'IMAGEM')).toBe(
        'responder_antes',
      );
      const pedido = await enviar(CPF);
      expect(pedido).toContain('só imagem');
      expect(await servico.situacaoParaAnexo('sessao', 'IMAGEM')).toBe('ok');
      expect(await servico.situacaoParaAnexo('sessao', 'VIDEO')).toBe(
        'so_imagem',
      );
      expect(AVISOS_ANEXO.so_imagem).toMatch(/só aceito imagem/);
      // Texto no lugar da imagem não vale.
      expect(await enviar('enviei')).toContain('Ainda não recebi a imagem');
      const final = await servico.conciliarAnexo('sessao', Date.now() - 1000);
      expect(final).toContain('juntei ao protocolo MT-ABC123');
      expect(itens.documentoDeApoioRecebido).toHaveBeenCalledWith(
        PROCESSO,
        'sessao',
        expect.any(Number),
        'complemento_cidadao',
      );
      expect(pre.gerar).toHaveBeenCalledWith(PROCESSO);
      expect(orquestrar).not.toHaveBeenCalled();
      expect(duvida).not.toHaveBeenCalled();
      // Terminou: outra imagem já não tem coleta.
      expect(await servico.situacaoParaAnexo('sessao', 'IMAGEM')).toBe(
        'sem_coleta',
      );
      expect(
        await servico.conciliarAnexo('sessao', Date.now()),
      ).toBeUndefined();
    });

    it('CPF errado, ausente e protocolo inexistente: mesma resposta; 5 erros bloqueiam, mesmo com o CPF certo', async () => {
      const { enviar, itens } = montar(canal);
      const respostas = new Set<string>();
      await enviar('complementar MT-ZZZ999');
      respostas.add(await enviar('111.444.777-35'));
      for (const [protocolo, cpf] of [
        ['MT-ABC123', '111.444.777-35'],
        ['MT-ABC123', 'não tenho'],
        ['MT-ABC123', '111.444.777-35'],
        ['MT-ABC123', '111.444.777-35'],
        ['MT-ABC123', 'pular'],
      ]) {
        await enviar(`complementar ${protocolo}`);
        respostas.add(await enviar(cpf));
      }
      expect([...respostas]).toEqual([
        'Não encontrei um registro com esse protocolo e CPF. Confira os dados e tente de novo pelo menu.',
      ]);
      await enviar('complementar MT-ABC123');
      const bloqueada = await enviar(CPF);
      expect(bloqueada).toContain('Muitas tentativas');
      expect(TENTATIVAS_CONSULTA).toBe(5);
      expect(itens.documentoDeApoioRecebido).not.toHaveBeenCalled();
    });

    it('CPF inválido pede de novo sem contar; o CPF nunca fica no estado', async () => {
      const { enviar, redis } = montar(canal);
      await enviar('complementar MT-ABC123');
      expect(await enviar('123')).toContain('Não consegui conferir esse CPF');
      await enviar(CPF);
      expect(JSON.stringify([...redis.dados.values()])).not.toMatch(
        /52998224725|529\.982/,
      );
    });

    it('processo antigo (sem titular): "não tenho" segue só pelo protocolo', async () => {
      const { enviar, itens } = montar(canal);
      itens.localizarParaDocumento.mockResolvedValueOnce({
        processoId: PROCESSO,
        aceitaDocumento: true,
        aberto: true,
      });
      await enviar('complementar MT-ABC123');
      expect(await enviar('não tenho.')).toContain('só imagem');
      expect(itens.localizarParaDocumento).toHaveBeenCalledWith(
        'MT-ABC123',
        'sessao',
        canal === 'web',
        undefined,
      );
    });

    it('manifestação ou pedido já decidido: explica, sem aceitar imagem', async () => {
      const { enviar, itens, servico } = montar(canal);
      itens.localizarParaDocumento.mockResolvedValueOnce({
        processoId: PROCESSO,
        aceitaDocumento: false,
        aberto: true,
      });
      await enviar('complementar MT-ABC123');
      expect(await enviar(CPF)).toContain(
        'Só solicitações aceitam documento de apoio',
      );
      expect(await servico.situacaoParaAnexo('sessao', 'IMAGEM')).toBe(
        'sem_coleta',
      );
      itens.localizarParaDocumento.mockResolvedValueOnce({
        processoId: PROCESSO,
        aceitaDocumento: true,
        aberto: false,
      });
      await enviar('complementar MT-ABC123');
      expect(await enviar(CPF)).toContain('já foi analisado');
    });

    it('pedido confirmado entre o CPF e a imagem: recusa, descarta a imagem e encerra a etapa', async () => {
      const { enviar, servico, itens, anexos } = montar(canal);
      await enviar('complementar MT-ABC123');
      await enviar(CPF);
      itens.documentoDeApoioRecebido.mockResolvedValueOnce('fechado');
      expect(await servico.conciliarAnexo('sessao', Date.now())).toContain(
        'já foi analisado',
      );
      expect(anexos.descartar).toHaveBeenCalledWith('sessao');
      expect(await servico.situacaoParaAnexo('sessao', 'IMAGEM')).toBe(
        'sem_coleta',
      );
    });

    it('o exemplo de protocolo no texto tem o formato real', async () => {
      expect(EXEMPLO_PROTOCOLO).toMatch(/^MT-[0-9A-HJKMNP-TV-Z]{12}$/);
    });

    it('falha ao juntar: mantém a etapa e pede a imagem de novo', async () => {
      const { enviar, servico, itens } = montar(canal);
      await enviar('complementar MT-ABC123');
      await enviar(CPF);
      itens.documentoDeApoioRecebido.mockRejectedValueOnce(new Error('banco'));
      expect(await servico.conciliarAnexo('sessao', Date.now())).toContain(
        'Não consegui juntar',
      );
      expect(await servico.situacaoParaAnexo('sessao', 'IMAGEM')).toBe('ok');
    });

    it('"cancelar" desiste e descarta o que estava solto', async () => {
      const { enviar, anexos } = montar(canal);
      await enviar('complementar MT-ABC123');
      await enviar(CPF);
      expect(await enviar('cancelar')).toContain('Coleta cancelada');
      expect(anexos.descartar).toHaveBeenCalled();
    });

    it('urgência interrompe sem dizer que havia coleta registrada', async () => {
      const { enviar } = montar(canal);
      await enviar('complementar MT-ABC123');
      const r = await enviar('estou sem ar, socorro');
      expect(r).not.toContain('A coleta foi interrompida');
    });
  },
);

describe('avancar: etapas do complemento', () => {
  const base = (passo: Conversa['passo']): Conversa => ({
    passo,
    protocoloConsulta: 'MT-ABC123',
    atualizadoEm: Date.now(),
  });
  it('CPF válido e "não tenho" levam à conferência; texto qualquer repete', () => {
    expect(avancar(base('complemento_cpf'), CPF)).toMatchObject({
      acao: 'documento',
      protocolo: 'MT-ABC123',
      cpf: '52998224725',
    });
    expect(avancar(base('complemento_cpf'), 'Não tenho!')).toMatchObject({
      acao: 'documento',
      protocolo: 'MT-ABC123',
    });
    expect(avancar(base('complemento_cpf'), 'bom dia')).toMatchObject({
      acao: 'responder',
    });
    expect(avancar(base('complemento_anexo'), 'sim')).toMatchObject({
      acao: 'responder',
    });
  });
});
