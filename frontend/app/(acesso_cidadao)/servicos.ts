// Serviços da situação-problema SES-MT (SES01 a SES10), agrupados para a página inicial.
// O texto é orientação administrativa: não promete prazo, resultado nem decisão clínica.

export type GrupoDeServicos = {
  slug: string;
  titulo: string;
  descricao: string;
  itens: readonly string[];
  codigos: readonly string[];
};

export const gruposDeServicos: readonly GrupoDeServicos[] = [
  {
    slug: "medicamentos",
    titulo: "Medicamentos de alto custo",
    descricao:
      "Saiba como solicitar medicamentos de alto custo pelo SUS e confira se a sua documentação está completa antes de entregar.",
    itens: [
      "Como solicitar",
      "Documentos necessários",
      "Conferência dos documentos",
    ],
    codigos: ["SES01", "SES02", "SES03"],
  },
  {
    slug: "consultas-e-exames",
    titulo: "Consultas e exames",
    descricao:
      "Entenda como obter encaminhamento para consulta especializada e acesso a exames pela rede regulada do SUS.",
    itens: ["Consulta especializada", "Exames"],
    codigos: ["SES04", "SES05"],
  },
  {
    slug: "tfd",
    titulo: "Tratamento Fora do Domicílio",
    descricao:
      "Conheça os requisitos e os documentos para solicitar tratamento em outro município ou estado.",
    itens: ["Requisitos", "Documentos necessários"],
    codigos: ["SES06", "SES07"],
  },
  {
    slug: "transplantes",
    titulo: "Transplantes",
    descricao: "Receba orientações sobre o acesso à rede de transplantes.",
    itens: ["Acesso à rede de transplantes"],
    codigos: ["SES08"],
  },
  {
    slug: "ouvidoria",
    titulo: "Ouvidoria do SUS",
    descricao:
      "Registre uma manifestação sobre um serviço de saúde e acompanhe o andamento pelo protocolo.",
    itens: ["Registrar manifestação", "Acompanhar manifestação"],
    codigos: ["SES09", "SES10"],
  },
];

export const passosDoAtendimento = [
  {
    titulo: "Você pergunta ou envia documentos",
    descricao: "Descreva sua dúvida em linguagem simples e anexe o que tiver.",
  },
  {
    titulo: "Você recebe um protocolo",
    descricao: "O número serve para acompanhar e complementar o pedido.",
  },
  {
    titulo: "Um servidor revisa a análise",
    descricao: "Nenhuma resposta sai sem a conferência de um servidor da SES.",
  },
  {
    titulo: "Você recebe a resposta aprovada",
    descricao: "A resposta fica disponível na consulta do seu protocolo.",
  },
] as const;
