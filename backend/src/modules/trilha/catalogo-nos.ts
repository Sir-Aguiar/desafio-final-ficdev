// Cópia de n8n/catalogo-nos.json (fonte canônica). Um teste exige que as duas sejam iguais.
import type { CatalogoResposta } from './trilha.tipos.js';

export const CATALOGOS: Record<string, CatalogoResposta> = {
  "1": {
    "versao": "1",
    "nos": [
      {
        "no": "CS.MENSAGEM",
        "rotulo": "Mensagem recebida",
        "macroetapa": "ENTRADA_CONSENTIMENTO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.LIMITE",
        "rotulo": "Limite de mensagens",
        "macroetapa": "RESPOSTA",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.URGENCIA",
        "rotulo": "Urgência",
        "macroetapa": "RESPOSTA",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.ORQUESTRAR",
        "rotulo": "Chamada ao WF-06",
        "macroetapa": "ROTEAMENTO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.CONTINGENCIA",
        "rotulo": "Contingência (menu local)",
        "macroetapa": "ROTEAMENTO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.DUVIDA",
        "rotulo": "Dúvida no acervo (WF-01)",
        "macroetapa": "CONSULTA_ACERVO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.CONSULTA_PROTOCOLO",
        "rotulo": "Consulta de protocolo",
        "macroetapa": "CONSULTA_ACERVO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.COMPLEMENTO",
        "rotulo": "Complemento de pendência",
        "macroetapa": "REGISTRO_PROTOCOLO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.REGISTRO",
        "rotulo": "Registro do protocolo",
        "macroetapa": "REGISTRO_PROTOCOLO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.LIVRE",
        "rotulo": "Passo: Conversa livre",
        "macroetapa": "ROTEAMENTO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.MENU",
        "rotulo": "Passo: Menu",
        "macroetapa": "ROTEAMENTO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.ASSUNTO",
        "rotulo": "Passo: Confirmar assunto",
        "macroetapa": "ROTEAMENTO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.CONFIRMAR",
        "rotulo": "Passo: Confirmar",
        "macroetapa": "ROTEAMENTO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.ESCOLHER",
        "rotulo": "Passo: Escolher",
        "macroetapa": "ROTEAMENTO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.DUVIDA",
        "rotulo": "Passo: Dúvida",
        "macroetapa": "CONSULTA_ACERVO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.MAIS",
        "rotulo": "Passo: Posso ajudar em mais algo",
        "macroetapa": "RESPOSTA",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.CENARIO",
        "rotulo": "Passo: Escolha do pedido",
        "macroetapa": "COLETA_DADOS",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.CIENCIA",
        "rotulo": "Passo: Ciência e consentimento",
        "macroetapa": "ENTRADA_CONSENTIMENTO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.CPF",
        "rotulo": "Passo: CPF (regra fixa, sem IA)",
        "macroetapa": "COLETA_DADOS",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.TIPO",
        "rotulo": "Passo: Tipo",
        "macroetapa": "COLETA_DADOS",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.MUNICIPIO",
        "rotulo": "Passo: Município",
        "macroetapa": "COLETA_DADOS",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.MEDICAMENTO",
        "rotulo": "Passo: Dado do pedido",
        "macroetapa": "COLETA_DADOS",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.TEXTO",
        "rotulo": "Passo: Relato ou motivo",
        "macroetapa": "COLETA_DADOS",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.NOME",
        "rotulo": "Passo: Nome para contato",
        "macroetapa": "COLETA_DADOS",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.TELEFONE",
        "rotulo": "Passo: Telefone para contato",
        "macroetapa": "COLETA_DADOS",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.ENCAMINHAMENTO",
        "rotulo": "Passo: Encaminhamento anexado (regra fixa, sem IA)",
        "macroetapa": "COLETA_DADOS",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.RESUMO",
        "rotulo": "Passo: Resumo e confirmação",
        "macroetapa": "COLETA_DADOS",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.PASSO.PROTOCOLO",
        "rotulo": "Passo: Pedido de protocolo",
        "macroetapa": "CONSULTA_ACERVO",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.RESPOSTA",
        "rotulo": "Resposta ao cidadão",
        "macroetapa": "RESPOSTA",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.ENCERRAMENTO",
        "rotulo": "Encerramento por inatividade",
        "macroetapa": "RESPOSTA",
        "origem": "BACKEND",
        "canal": "WHATSAPP",
        "nomeN8n": null,
        "instrumentado": true
      },
      {
        "no": "CS.REVISAO",
        "rotulo": "Revisão humana do pedido",
        "macroetapa": "REVISAO_HUMANA",
        "origem": "BACKEND",
        "canal": null,
        "nomeN8n": null,
        "instrumentado": false
      },
      {
        "no": "WF01.WEBHOOK",
        "rotulo": "Webhook privado de homologação",
        "macroetapa": "ENTRADA_CONSENTIMENTO",
        "origem": "WF-01",
        "canal": null,
        "nomeN8n": "Webhook privado de homologação",
        "instrumentado": false
      },
      {
        "no": "WF01.NORMALIZAR",
        "rotulo": "Normalizar entrada de teste",
        "macroetapa": "ENTRADA_CONSENTIMENTO",
        "origem": "WF-01",
        "canal": null,
        "nomeN8n": "Normalizar entrada de teste",
        "instrumentado": true
      },
      {
        "no": "WF01.ENTRADA_VALIDA",
        "rotulo": "Entrada válida?",
        "macroetapa": "ENTRADA_CONSENTIMENTO",
        "origem": "WF-01",
        "canal": null,
        "nomeN8n": "Entrada válida?",
        "instrumentado": false
      },
      {
        "no": "WF01.LER_ESTADO",
        "rotulo": "Ler estado e mensagem",
        "macroetapa": "ROTEAMENTO",
        "origem": "WF-01",
        "canal": null,
        "nomeN8n": "Ler estado e mensagem",
        "instrumentado": false
      },
      {
        "no": "WF01.ESCOLHER",
        "rotulo": "Escolher especialista",
        "macroetapa": "ROTEAMENTO",
        "origem": "WF-01",
        "canal": null,
        "nomeN8n": "Escolher especialista",
        "instrumentado": true
      },
      {
        "no": "WF01.PRECISA_ESPECIALISTA",
        "rotulo": "Precisa de especialista?",
        "macroetapa": "ROTEAMENTO",
        "origem": "WF-01",
        "canal": null,
        "nomeN8n": "Precisa de especialista?",
        "instrumentado": false
      },
      {
        "no": "WF01.EXECUTAR",
        "rotulo": "Executar especialista",
        "macroetapa": "ROTEAMENTO",
        "origem": "WF-01",
        "canal": null,
        "nomeN8n": "Executar especialista",
        "instrumentado": false
      },
      {
        "no": "WF01.INDISPONIVEL",
        "rotulo": "Responder indisponibilidade",
        "macroetapa": "RESPOSTA",
        "origem": "WF-01",
        "canal": null,
        "nomeN8n": "Responder indisponibilidade",
        "instrumentado": false
      },
      {
        "no": "WF01.RESPONDER",
        "rotulo": "Responder ao ambiente de teste",
        "macroetapa": "RESPOSTA",
        "origem": "WF-01",
        "canal": null,
        "nomeN8n": "Responder ao ambiente de teste",
        "instrumentado": true
      },
      {
        "no": "WF02.ENTRADA",
        "rotulo": "Entrada WF-02",
        "macroetapa": "CONSULTA_ACERVO",
        "origem": "WF-02",
        "canal": null,
        "nomeN8n": "Entrada WF-02",
        "instrumentado": true
      },
      {
        "no": "WF02.CONSULTAR",
        "rotulo": "Consultar acervo?",
        "macroetapa": "CONSULTA_ACERVO",
        "origem": "WF-02",
        "canal": null,
        "nomeN8n": "Consultar acervo?",
        "instrumentado": false
      },
      {
        "no": "WF02.ACERVO",
        "rotulo": "Buscar no acervo",
        "macroetapa": "CONSULTA_ACERVO",
        "origem": "WF-02",
        "canal": null,
        "nomeN8n": "Buscar no acervo",
        "instrumentado": true
      },
      {
        "no": "WF02.DECISAO",
        "rotulo": "Preparar decisão WF-02",
        "macroetapa": "RESPOSTA",
        "origem": "WF-02",
        "canal": null,
        "nomeN8n": "Preparar decisão WF-02",
        "instrumentado": false
      },
      {
        "no": "WF02.INTEGRADOR",
        "rotulo": "Enviar ao integrador WF-02",
        "macroetapa": "REGISTRO_PROTOCOLO",
        "origem": "WF-02",
        "canal": null,
        "nomeN8n": "Enviar ao integrador WF-02",
        "instrumentado": false
      },
      {
        "no": "WF03.ENTRADA",
        "rotulo": "Entrada WF-03",
        "macroetapa": "COLETA_DADOS",
        "origem": "WF-03",
        "canal": null,
        "nomeN8n": "Entrada WF-03",
        "instrumentado": true
      },
      {
        "no": "WF03.DECISAO",
        "rotulo": "Preparar decisão WF-03",
        "macroetapa": "COLETA_DADOS",
        "origem": "WF-03",
        "canal": null,
        "nomeN8n": "Preparar decisão WF-03",
        "instrumentado": false
      },
      {
        "no": "WF03.INTEGRADOR",
        "rotulo": "Enviar ao integrador WF-03",
        "macroetapa": "REGISTRO_PROTOCOLO",
        "origem": "WF-03",
        "canal": null,
        "nomeN8n": "Enviar ao integrador WF-03",
        "instrumentado": false
      },
      {
        "no": "WF04.ENTRADA",
        "rotulo": "Entrada WF-04",
        "macroetapa": "COLETA_DADOS",
        "origem": "WF-04",
        "canal": null,
        "nomeN8n": "Entrada WF-04",
        "instrumentado": true
      },
      {
        "no": "WF04.DECISAO",
        "rotulo": "Preparar decisão WF-04",
        "macroetapa": "COLETA_DADOS",
        "origem": "WF-04",
        "canal": null,
        "nomeN8n": "Preparar decisão WF-04",
        "instrumentado": false
      },
      {
        "no": "WF04.INTEGRADOR",
        "rotulo": "Enviar ao integrador WF-04",
        "macroetapa": "REGISTRO_PROTOCOLO",
        "origem": "WF-04",
        "canal": null,
        "nomeN8n": "Enviar ao integrador WF-04",
        "instrumentado": false
      },
      {
        "no": "WF05.ENTRADA",
        "rotulo": "Entrada WF-05",
        "macroetapa": "REGISTRO_PROTOCOLO",
        "origem": "WF-05",
        "canal": null,
        "nomeN8n": "Entrada WF-05",
        "instrumentado": true
      },
      {
        "no": "WF05.SELECIONAR",
        "rotulo": "Selecionar dados para persistência",
        "macroetapa": "REGISTRO_PROTOCOLO",
        "origem": "WF-05",
        "canal": null,
        "nomeN8n": "Selecionar dados para persistência",
        "instrumentado": false
      },
      {
        "no": "WF05.REGISTRAR_TURNO",
        "rotulo": "Registrar turno em transação",
        "macroetapa": "REGISTRO_PROTOCOLO",
        "origem": "WF-05",
        "canal": null,
        "nomeN8n": "Registrar turno em transação",
        "instrumentado": false
      },
      {
        "no": "WF05.AGENDADOR",
        "rotulo": "Enviar pendências a cada minuto",
        "macroetapa": "REGISTRO_PROTOCOLO",
        "origem": "WF-05",
        "canal": null,
        "nomeN8n": "Enviar pendências a cada minuto",
        "instrumentado": false
      },
      {
        "no": "WF05.RESERVAR",
        "rotulo": "Reservar entrega à API",
        "macroetapa": "REGISTRO_PROTOCOLO",
        "origem": "WF-05",
        "canal": null,
        "nomeN8n": "Reservar entrega à API",
        "instrumentado": false
      },
      {
        "no": "WF05.ENTREGAR",
        "rotulo": "Entregar à fachada v1",
        "macroetapa": "REGISTRO_PROTOCOLO",
        "origem": "WF-05",
        "canal": null,
        "nomeN8n": "Entregar à fachada v1",
        "instrumentado": false
      },
      {
        "no": "WF05.CONFIRMAR_ENTREGA",
        "rotulo": "Confirmar entrega à API",
        "macroetapa": "REGISTRO_PROTOCOLO",
        "origem": "WF-05",
        "canal": null,
        "nomeN8n": "Confirmar entrega à API",
        "instrumentado": false
      },
      {
        "no": "WF06.WEBHOOK",
        "rotulo": "Webhook da conversa",
        "macroetapa": "ENTRADA_CONSENTIMENTO",
        "origem": "WF-06",
        "canal": null,
        "nomeN8n": "Webhook da conversa",
        "instrumentado": false
      },
      {
        "no": "WF06.REGRAS",
        "rotulo": "Aplicar regras",
        "macroetapa": "ROTEAMENTO",
        "origem": "WF-06",
        "canal": null,
        "nomeN8n": "Aplicar regras",
        "instrumentado": true
      },
      {
        "no": "WF06.PRECISA_FERRAMENTA",
        "rotulo": "Precisa de ferramenta?",
        "macroetapa": "ROTEAMENTO",
        "origem": "WF-06",
        "canal": null,
        "nomeN8n": "Precisa de ferramenta?",
        "instrumentado": false
      },
      {
        "no": "WF06.FERRAMENTA",
        "rotulo": "Chamar ferramenta do NestJS",
        "macroetapa": "CONSULTA_ACERVO",
        "origem": "WF-06",
        "canal": null,
        "nomeN8n": "Chamar ferramenta do NestJS",
        "instrumentado": true
      },
      {
        "no": "WF06.COMPOR",
        "rotulo": "Compor resposta",
        "macroetapa": "RESPOSTA",
        "origem": "WF-06",
        "canal": null,
        "nomeN8n": "Compor resposta",
        "instrumentado": false
      },
      {
        "no": "WF06.VOLTAR",
        "rotulo": "Voltar às regras?",
        "macroetapa": "ROTEAMENTO",
        "origem": "WF-06",
        "canal": null,
        "nomeN8n": "Voltar às regras?",
        "instrumentado": false
      },
      {
        "no": "WF06.RESPONDER",
        "rotulo": "Responder ao NestJS",
        "macroetapa": "RESPOSTA",
        "origem": "WF-06",
        "canal": null,
        "nomeN8n": "Responder ao NestJS",
        "instrumentado": true
      }
    ],
    "ligacoes": [
      {
        "de": "CS.MENSAGEM",
        "para": "CS.LIMITE"
      },
      {
        "de": "CS.MENSAGEM",
        "para": "CS.URGENCIA"
      },
      {
        "de": "CS.MENSAGEM",
        "para": "CS.ORQUESTRAR"
      },
      {
        "de": "CS.MENSAGEM",
        "para": "CS.CONSULTA_PROTOCOLO"
      },
      {
        "de": "CS.MENSAGEM",
        "para": "CS.COMPLEMENTO"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "WF06.WEBHOOK"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.CONTINGENCIA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.DUVIDA"
      },
      {
        "de": "CS.DUVIDA",
        "para": "WF01.WEBHOOK"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.LIVRE"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.LIVRE"
      },
      {
        "de": "CS.PASSO.LIVRE",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.MENU"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.MENU"
      },
      {
        "de": "CS.PASSO.MENU",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.ASSUNTO"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.ASSUNTO"
      },
      {
        "de": "CS.PASSO.ASSUNTO",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.CONFIRMAR"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.CONFIRMAR"
      },
      {
        "de": "CS.PASSO.CONFIRMAR",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.ESCOLHER"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.ESCOLHER"
      },
      {
        "de": "CS.PASSO.ESCOLHER",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.DUVIDA"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.DUVIDA"
      },
      {
        "de": "CS.PASSO.DUVIDA",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.MAIS"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.MAIS"
      },
      {
        "de": "CS.PASSO.MAIS",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.CENARIO"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.CENARIO"
      },
      {
        "de": "CS.PASSO.CENARIO",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.CIENCIA"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.CIENCIA"
      },
      {
        "de": "CS.PASSO.CIENCIA",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.CPF"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.CPF"
      },
      {
        "de": "CS.PASSO.CPF",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.TIPO"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.TIPO"
      },
      {
        "de": "CS.PASSO.TIPO",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.MUNICIPIO"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.MUNICIPIO"
      },
      {
        "de": "CS.PASSO.MUNICIPIO",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.MEDICAMENTO"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.MEDICAMENTO"
      },
      {
        "de": "CS.PASSO.MEDICAMENTO",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.TEXTO"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.TEXTO"
      },
      {
        "de": "CS.PASSO.TEXTO",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.NOME"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.NOME"
      },
      {
        "de": "CS.PASSO.NOME",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.TELEFONE"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.TELEFONE"
      },
      {
        "de": "CS.PASSO.TELEFONE",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.ENCAMINHAMENTO"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.ENCAMINHAMENTO"
      },
      {
        "de": "CS.PASSO.ENCAMINHAMENTO",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.RESUMO"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.RESUMO"
      },
      {
        "de": "CS.PASSO.RESUMO",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ORQUESTRAR",
        "para": "CS.PASSO.PROTOCOLO"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.PASSO.PROTOCOLO"
      },
      {
        "de": "CS.PASSO.PROTOCOLO",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.PASSO.RESUMO",
        "para": "CS.REGISTRO"
      },
      {
        "de": "CS.CONTINGENCIA",
        "para": "CS.REGISTRO"
      },
      {
        "de": "CS.REGISTRO",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.REGISTRO",
        "para": "CS.REVISAO"
      },
      {
        "de": "CS.URGENCIA",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.LIMITE",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.CONSULTA_PROTOCOLO",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.COMPLEMENTO",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.DUVIDA",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "CS.ENCERRAMENTO",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "WF06.RESPONDER",
        "para": "CS.RESPOSTA"
      },
      {
        "de": "WF01.EXECUTAR",
        "para": "WF02.ENTRADA"
      },
      {
        "de": "WF01.EXECUTAR",
        "para": "WF03.ENTRADA"
      },
      {
        "de": "WF01.EXECUTAR",
        "para": "WF04.ENTRADA"
      },
      {
        "de": "WF02.INTEGRADOR",
        "para": "WF05.ENTRADA"
      },
      {
        "de": "WF03.INTEGRADOR",
        "para": "WF05.ENTRADA"
      },
      {
        "de": "WF04.INTEGRADOR",
        "para": "WF05.ENTRADA"
      },
      {
        "de": "WF01.WEBHOOK",
        "para": "WF01.NORMALIZAR"
      },
      {
        "de": "WF01.NORMALIZAR",
        "para": "WF01.ENTRADA_VALIDA"
      },
      {
        "de": "WF01.ENTRADA_VALIDA",
        "para": "WF01.LER_ESTADO"
      },
      {
        "de": "WF01.ENTRADA_VALIDA",
        "para": "WF01.RESPONDER"
      },
      {
        "de": "WF01.LER_ESTADO",
        "para": "WF01.ESCOLHER"
      },
      {
        "de": "WF01.LER_ESTADO",
        "para": "WF01.INDISPONIVEL"
      },
      {
        "de": "WF01.ESCOLHER",
        "para": "WF01.PRECISA_ESPECIALISTA"
      },
      {
        "de": "WF01.PRECISA_ESPECIALISTA",
        "para": "WF01.EXECUTAR"
      },
      {
        "de": "WF01.PRECISA_ESPECIALISTA",
        "para": "WF01.RESPONDER"
      },
      {
        "de": "WF01.EXECUTAR",
        "para": "WF01.RESPONDER"
      },
      {
        "de": "WF01.EXECUTAR",
        "para": "WF01.INDISPONIVEL"
      },
      {
        "de": "WF01.INDISPONIVEL",
        "para": "WF01.RESPONDER"
      },
      {
        "de": "WF02.DECISAO",
        "para": "WF02.INTEGRADOR"
      },
      {
        "de": "WF02.ENTRADA",
        "para": "WF02.CONSULTAR"
      },
      {
        "de": "WF02.CONSULTAR",
        "para": "WF02.ACERVO"
      },
      {
        "de": "WF02.CONSULTAR",
        "para": "WF02.DECISAO"
      },
      {
        "de": "WF02.ACERVO",
        "para": "WF02.DECISAO"
      },
      {
        "de": "WF03.DECISAO",
        "para": "WF03.INTEGRADOR"
      },
      {
        "de": "WF03.ENTRADA",
        "para": "WF03.DECISAO"
      },
      {
        "de": "WF04.DECISAO",
        "para": "WF04.INTEGRADOR"
      },
      {
        "de": "WF04.ENTRADA",
        "para": "WF04.DECISAO"
      },
      {
        "de": "WF05.ENTRADA",
        "para": "WF05.SELECIONAR"
      },
      {
        "de": "WF05.SELECIONAR",
        "para": "WF05.REGISTRAR_TURNO"
      },
      {
        "de": "WF05.AGENDADOR",
        "para": "WF05.RESERVAR"
      },
      {
        "de": "WF05.RESERVAR",
        "para": "WF05.ENTREGAR"
      },
      {
        "de": "WF05.ENTREGAR",
        "para": "WF05.CONFIRMAR_ENTREGA"
      },
      {
        "de": "WF06.WEBHOOK",
        "para": "WF06.REGRAS"
      },
      {
        "de": "WF06.REGRAS",
        "para": "WF06.PRECISA_FERRAMENTA"
      },
      {
        "de": "WF06.PRECISA_FERRAMENTA",
        "para": "WF06.FERRAMENTA"
      },
      {
        "de": "WF06.PRECISA_FERRAMENTA",
        "para": "WF06.RESPONDER"
      },
      {
        "de": "WF06.FERRAMENTA",
        "para": "WF06.COMPOR"
      },
      {
        "de": "WF06.COMPOR",
        "para": "WF06.VOLTAR"
      },
      {
        "de": "WF06.VOLTAR",
        "para": "WF06.REGRAS"
      },
      {
        "de": "WF06.VOLTAR",
        "para": "WF06.RESPONDER"
      }
    ]
  },
};

export const VERSAO_FLUXO = "1";
