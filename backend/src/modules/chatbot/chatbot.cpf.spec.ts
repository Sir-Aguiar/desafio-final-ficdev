// Contrato do webhook /v1 com CPF (F-102, F-117, F-122, RF-CR-06, CA-CR-04, CA-CR-11).
import { randomUUID } from 'node:crypto';
import { ChatbotController } from './chatbot.controller.js';
import { ChatbotService } from './chatbot.service.js';
import type { ChatbotRepository } from './repositories/chatbot.repository.js';
import { TitularService } from '../titular/titular.service.js';
import { manifestacao, minutaSolicitacao } from './contratos.js';

const CPF = '52998224725';
const REF = '7c0b2f63-1d4e-4a57-9b43-0f2a6d8c1e55';

function montar() {
  const gravados = new Map<
    string,
    { id: string; atendimentoId: string; tipo: string; resumo: object }
  >();
  const repositorio = {
    buscarRecebimento: vi.fn(async (id: string) => gravados.get(id) ?? null),
    buscarVinculo: vi.fn(async () => ({ id: 'vinculo' })),
    inserirSeAusente: vi.fn(
      async (d: {
        id: string;
        atendimentoId: string;
        tipo: string;
        resumo: object;
      }) => {
        gravados.set(d.id, d);
        return d;
      },
    ),
  };
  const titulares = {
    obterOuCriar: vi.fn(async (cpf: string) => {
      if (cpf !== CPF) throw new Error('inesperado');
      return { ref: REF, mascara: '***.***.***-25' };
    }),
    mascaraDe: vi.fn(async (ref: string) =>
      ref === REF ? '***.***.***-25' : null,
    ),
  };
  const service = new ChatbotService(
    repositorio as unknown as ChatbotRepository,
    titulares as unknown as TitularService,
  );
  return {
    controller: new ChatbotController(service),
    gravados,
    titulares,
    repositorio,
  };
}

const confirmacao = () => ({
  aceite_minuta: true,
  timestamp_aceite: new Date().toISOString(),
  ciencia_lgpd_registrada: true,
});
const minuta = (extra: object = {}) => ({
  atendimento_id: randomUUID(),
  servico_codigo: 'SES01',
  tipo_solicitacao: 'CEAF_SOLICITACAO_INICIAL',
  cadastro_ref: randomUUID(),
  documentos_ref: [randomUUID()],
  alertas: [],
  confirmacao_cidadao: confirmacao(),
  ...extra,
});
const manif = (extra: object = {}) => ({
  atendimento_id: randomUUID(),
  servico_codigo: 'SES09',
  tipologia: 'RECLAMACAO',
  modalidade_identificacao: 'SIGILOSA',
  relato_ref: randomUUID(),
  identidade_cofre_ref: randomUUID(),
  evidencias_ref: [],
  aceite_registrado_em: new Date().toISOString(),
  ...extra,
});
const serializado = (o: unknown) => JSON.stringify(o);

describe('webhook /v1 com CPF', () => {
  it('solicitação com cpf em campo próprio: cria o titular, grava a referência e devolve só a máscara', async () => {
    const { controller, gravados, titulares } = montar();
    const chave = randomUUID();
    const resposta = await controller.minuta(chave, minuta({ cpf: CPF }));
    expect(titulares.obterOuCriar).toHaveBeenCalledWith(CPF);
    expect(resposta).toMatchObject({
      status: 'PENDENTE_REVISAO_HUMANA',
      cpf_status: 'INFORMADO',
      cpf_mascara: '***.***.***-25',
    });
    expect(serializado(resposta)).not.toContain(CPF);
    const resumo = gravados.get(chave)!.resumo;
    expect(resumo).toMatchObject({ titular_ref: REF, cpf_status: 'INFORMADO' });
    expect(serializado(gravados)).not.toContain(CPF);
  });

  it('aceita titular_ref (o que o n8n e a api_outbox carregam) sem CPF no corpo', async () => {
    const { controller, titulares } = montar();
    const resposta = await controller.minuta(
      randomUUID(),
      minuta({ titular_ref: REF }),
    );
    expect(titulares.obterOuCriar).not.toHaveBeenCalled();
    expect(resposta).toMatchObject({ cpf_mascara: '***.***.***-25' });
  });

  it('a repetição com a mesma chave devolve o mesmo recibo, sem conflito', async () => {
    const { controller } = montar();
    const chave = randomUUID();
    const corpo = minuta({ cpf: CPF });
    const a = await controller.minuta(chave, corpo);
    const b = await controller.minuta(chave, corpo);
    expect(b).toEqual(a);
  });

  it.each([
    ['sem cpf nem titular', {}],
    ['com cpf e titular_ref juntos', { cpf: CPF, titular_ref: REF }],
    ['com titular_ref desconhecido', { titular_ref: randomUUID() }],
  ])('solicitação %s é recusada (422) e não grava', async (_n, extra) => {
    const { controller, repositorio } = montar();
    await expect(
      controller.minuta(randomUUID(), minuta(extra)),
    ).rejects.toMatchObject({ status: 422 });
    expect(repositorio.inserirSeAusente).not.toHaveBeenCalled();
  });

  it('cpf inválido é recusado (400) e o corpo do erro não ecoa o número', async () => {
    const { controller } = montar();
    let erro: unknown;
    try {
      await controller.minuta(randomUUID(), minuta({ cpf: '52998224726' }));
    } catch (e) {
      erro = e;
    }
    expect(erro).toMatchObject({ status: 400 });
    expect(serializado((erro as { response: unknown }).response)).not.toContain(
      '52998224726',
    );
  });

  it('manifestação identificada exige CPF; com ele grava a referência', async () => {
    const { controller } = montar();
    await expect(
      controller.registrarManifestacao(randomUUID(), manif()),
    ).rejects.toMatchObject({ status: 422 });
    const resposta = await controller.registrarManifestacao(
      randomUUID(),
      manif({ cpf: CPF }),
    );
    expect(resposta).toMatchObject({ cpf_status: 'INFORMADO' });
  });

  it.each([
    ['denúncia identificada', { tipologia: 'DENUNCIA', cpf: CPF }],
    [
      'denúncia identificada com titular_ref',
      { tipologia: 'DENUNCIA', titular_ref: REF },
    ],
    [
      'manifestação anônima',
      {
        modalidade_identificacao: 'ANONIMA',
        identidade_cofre_ref: undefined,
        cpf: CPF,
      },
    ],
  ])('%s nunca aceita CPF nem titular (CA-CR-04)', async (_n, extra) => {
    const { controller, titulares, repositorio } = montar();
    await expect(
      controller.registrarManifestacao(randomUUID(), manif(extra)),
    ).rejects.toMatchObject({ status: 422 });
    expect(titulares.obterOuCriar).not.toHaveBeenCalled();
    expect(repositorio.inserirSeAusente).not.toHaveBeenCalled();
  });

  it('denúncia sem CPF segue como antes, sem campos de CPF no recibo', async () => {
    const { controller, gravados } = montar();
    const chave = randomUUID();
    const resposta = await controller.registrarManifestacao(
      chave,
      manif({ tipologia: 'DENUNCIA' }),
    );
    expect(resposta).not.toHaveProperty('cpf_status');
    expect(gravados.get(chave)!.resumo).not.toHaveProperty('titular_ref');
  });

  it('o registro de atendimento (orientação) rejeita CPF', async () => {
    const { controller } = montar();
    const agora = new Date().toISOString();
    await expect(
      controller.atendimento(randomUUID(), {
        atendimento_id: randomUUID(),
        sessao_hash: randomUUID(),
        canal: 'WEB',
        timestamp_inicio: agora,
        timestamp_fim: agora,
        classificacao: {
          macrofluxo: 'ORIENTACAO',
          servico_codigo: 'SES01',
          servico_nome: 'Medicamento',
          confianca_ia: null,
          reclassificado_na_sessao: false,
        },
        cidadao: {
          identificado: true,
          sigiloso: false,
          anonimo: false,
          cpf: CPF,
        },
        resumo_atendimento: {
          motivo_contato: 'a',
          resumo_interacao: 'b',
          documentos_citados_rag: [],
          desfecho: 'ORIENTACAO_COM_FONTE',
          requer_revisao_humana: false,
          protocolo_gerado: null,
        },
      }),
    ).rejects.toMatchObject({ status: 422 });
  });
});

describe('esquemas do contrato com CPF', () => {
  it('cpf em campo próprio precisa passar nos dígitos', () => {
    expect(minutaSolicitacao.safeParse(minuta({ cpf: CPF })).success).toBe(
      true,
    );
    for (const ruim of ['52998224726', '11111111111', '529.982.247-25', '123'])
      expect(minutaSolicitacao.safeParse(minuta({ cpf: ruim })).success).toBe(
        false,
      );
    expect(manifestacao.safeParse(manif({ cpf: '12345678900' })).success).toBe(
      false,
    );
  });
});
