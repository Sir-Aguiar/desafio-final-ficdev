# Decisões de escopo

## 16/12/2026: KEV-05 e KEV-06, contas e acesso ao painel

Decisão: todos os operadores autenticados podem executar todas as funções do painel e consultar todos os pedidos e manifestações. Usuários têm uma tela somente para consulta, sem criação, edição, exclusão, ativação ou desativação de contas. A ausência de desativação fica documentada; o suporte interno preexistente é preservado. Aprovação humana identificada basta, sem revisão obrigatória por terceiros.

O botão Sair é compartilhado e faz logout somente local, removendo o token salvo e abrindo o login com navegação completa. Tokens não são revogados no servidor. Também entram agora as proteções de sessão das áreas internas ainda abertas, inclusive a configuração do WhatsApp. Detalhes e contrato em [kev-05-06.md](kev-05-06.md).

## 15/12/2026: M-4, urgência e risco à vida

Decisão: entra agora. A lista P-07 é substituída por frases fixas, com resposta própria para risco à vida (CVV 188 e SAMU 192). "urgência" solta deixa de interromper a coleta. Detalhe em `docs/backlog.md`, P-09.

Motivo: há risco à vida sem orientação e descarte de manifestação legítima.

## 15/12/2026: M-3, limite de tentativas de login

Decisão: entra agora. São 5 erros por e-mail em 15 minutos, com bloqueio de 15 minutos. Detalhe em `docs/backlog.md`, H-01 e P-10.

Motivo: o painel expõe dado de saúde, o código pode ir ao ar por push em `develop` e a mudança é pequena.

Risco aceito: alguém pode bloquear de propósito a conta de um servidor por 15 minutos.

## 16/12/2026: decisões do usuário sobre a Parte 2

Onde conflitarem com `docs/requisitos.md`, valem estas.

1. Toda a gestão agêntica e os workflows ficam no n8n, não no NestJS, apesar da recomendação dos requisitos. Ferramentas como a geração de minuta em PDF personalizada por cenário são microsserviços Python.
2. Denúncia é, em geral, sigilosa.
3. O máximo de validações usa IA local, evitando IA externa.
4. O gestor recebe análise e veredito sugerido, confere se está tudo conforme e informa se a solicitação está apta, se a denúncia é verídica etc. A decisão é humana.
5. O usuário envia depois as bases de consulta (RAG) e os documentos. Nenhuma regra é inventada; o backlog só prevê o encaixe.
6. Ao enviar a minuta, o sistema pergunta se a pessoa deseja algo mais. Se não, finaliza. Sem resposta em 10 minutos, em qualquer cenário, finaliza automaticamente.
7. Conversa natural, sem menu. Mídia (imagem, áudio, vídeo) faz parte do alvo.

Sem resposta nova do usuário:

- Robô aberto a qualquer número: o usuário pediu antes que sim. Mantido, com limite por número.
- Transplante sem fonte: só orientação até haver.
- Capacidade da VPS: desconhecida. O usuário vai informar.

As premissas adotadas pelo Product Owner estão em `docs/backlog.md`, P-11 a P-18.

## Fontes do acervo: precedência estadual e nacional (16/12/2026, decisão do usuário)

- A fonte estadual (SES-MT, CIB/MT) tem prioridade.
- Sem fonte estadual sobre o assunto, pode ser usada a fonte nacional (Ministério da Saúde).
- Proposta de aplicação: a minuta e a análise ao gestor indicam se a fonte citada é estadual ou nacional.

## Escopo da solicitação: só triagem de viabilidade (16/12/2026, decisão do usuário)

- Transplante, medicamento e demais solicitações não percorrem o processo completo.
- O sistema coleta apenas as informações iniciais necessárias para analisar a viabilidade.
- O gestor avalia e marca como viável ou não viável.
- Após a validação do gestor, o caso segue para outras áreas da secretaria, fora deste sistema. O nosso fluxo termina aí.

## Contato na triagem (16/12/2026, decisão do usuário)

- Na solicitação, o sistema pede também o nome e um telefone de contato, para a área da secretaria que receber o caso viável.

## OpenAI no WF-06 reverte "IA local" para texto mascarado (17/12/2026, decisão do usuário)

- Antes (Parte 2): "IA local, evitar IA externa". Agora a OpenAI entra no WF-06 (WhatsApp e web) e no WF-02, **só com texto já mascarado** (e-mails e números de 7 dígitos ou mais saem antes do envio).
- Continua local: mídia (OCR, fala, quadros de vídeo). Nenhuma imagem, áudio, vídeo ou texto extraído vai à OpenAI.
- Regras fixas (urgência, confirmação, registro, limites) seguem fora da IA. O menu numerado é a contingência.
- Relato de denúncia nunca vai à OpenAI. Nome e telefone nunca vão.
- Todo uso é registrado em `operacao."UsoOpenAi"` (sem conteúdo, telefone, protocolo ou sessão), sem limite nem teto de gasto, para análise de uso e custo.
