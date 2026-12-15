import { randomUUID } from 'node:crypto';
import { assinaturaBiano, uuidOpaco, validarAssinatura } from './biano.js';
import { manifestacao, minutaSolicitacao } from './contratos.js';

describe('Contratos do chatbot', () => {
  it('exige aceite e ciência de tratamento na minuta', () => {
    const entrada = {
      atendimento_id: randomUUID(),
      servico_codigo: 'SES01',
      tipo_solicitacao: 'CEAF_SOLICITACAO_INICIAL',
      cadastro_ref: randomUUID(),
      documentos_ref: [randomUUID()],
      alertas: ['DATA_LME_REVISAR'],
      confirmacao_cidadao: {
        aceite_minuta: true,
        timestamp_aceite: new Date().toISOString(),
        ciencia_lgpd_registrada: true,
      },
    };
    expect(minutaSolicitacao.safeParse(entrada).success).toBe(true);
    entrada.confirmacao_cidadao.ciencia_lgpd_registrada = false;
    expect(minutaSolicitacao.safeParse(entrada).success).toBe(false);
  });

  it('recusa referência de identidade e tipos incompatíveis em manifestação anônima', () => {
    const entrada = {
      atendimento_id: randomUUID(),
      servico_codigo: 'SES09',
      tipologia: 'DENUNCIA',
      modalidade_identificacao: 'ANONIMA',
      relato_ref: randomUUID(),
      evidencias_ref: [],
      aceite_registrado_em: new Date().toISOString(),
    };
    expect(manifestacao.safeParse(entrada).success).toBe(true);
    expect(
      manifestacao.safeParse({ ...entrada, identidade_cofre_ref: randomUUID() })
        .success,
    ).toBe(false);
    expect(
      manifestacao.safeParse({ ...entrada, tipologia: 'SOLICITACAO' }).success,
    ).toBe(false);
  });

  it('assina exatamente o corpo recebido e recusa entrega fora da janela', () => {
    const corpo = Buffer.from('{"messages": []}');
    const agora = 1760000000000;
    const timestamp = String(agora / 1000);
    const assinatura = assinaturaBiano(corpo, timestamp, 'chave-sintetica');
    expect(
      validarAssinatura(corpo, timestamp, assinatura, 'chave-sintetica', agora),
    ).toBe(true);
    expect(
      validarAssinatura(
        Buffer.from('{"messages":[]}'),
        timestamp,
        assinatura,
        'chave-sintetica',
        agora,
      ),
    ).toBe(false);
    expect(
      validarAssinatura(
        corpo,
        timestamp,
        assinatura,
        'chave-sintetica',
        agora + 301000,
      ),
    ).toBe(false);
  });

  it('cria identificadores estáveis e separados por finalidade', () => {
    const sessao = uuidOpaco('chave-sintetica', 'sessao', '5511111111111');
    expect(sessao).toMatch(
      /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/,
    );
    expect(uuidOpaco('chave-sintetica', 'sessao', '5511111111111')).toBe(
      sessao,
    );
    expect(uuidOpaco('chave-sintetica', 'mensagem', '5511111111111')).not.toBe(
      sessao,
    );
  });
});
