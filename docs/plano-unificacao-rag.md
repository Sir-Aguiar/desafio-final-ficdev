# Plano: unificar a geração do RAG (branch da Beatriz + develop)

Data: 17/12/2026. Situação: plano, nada executado.
Origem: etapa 1 de `docs/plano-daniel.md`, com base em `docs/analise-ana-testes.md`.

## 1. Objetivo

Ter uma só geração de resposta do RAG, usada pelo WhatsApp e pelo chat web, com:
- a busca de trechos do Felipe (`buscar-trechos`, `rag.service.ts`), que permanece;
- a geração, a classificação do serviço, as orientações no painel e a auditoria da Beatriz (branch `origin/alteracoes-ana-testes`), que viram a base;
- do trabalho do Daniel na `develop`: o registro de uso (`UsoOpenAi`), o limite de 5 trechos, o modelo e os preços configuráveis e a trava contra "apto" e "inapto";
- sem a duplicata `responder-duvida` / `IaService.responderDuvida`.

## 2. Estado de partida

- `develop` em `1566aaf`, enviada ao GitHub e implantada na VPS em 17/12/2026 (deploy de cerca de 11 minutos, pelo `ghcr.io`).
- `origin/alteracoes-ana-testes` em `ef6aab5`, com base comum `c707bbc`, 6 commits, 28 arquivos.
- Conflitos reais previstos em 3 arquivos: `backend/src/modules/chatbot/ferramentas.controller.ts`, `n8n/workflows/WF-02.json`, `backend/src/modules/chatbot/wf02.n8n.spec.ts`.

## 3. Regras que não podem quebrar

1. Relato de denúncia nunca vai à OpenAI. A dúvida só chega ao WF-02 depois da checagem do WF-06.
2. Nenhum conteúdo de conversa, mídia, telefone ou protocolo em logs nem em `UsoOpenAi`.
3. A resposta nunca diz "apto" ou "inapto", nunca promete atendimento e nunca diagnostica (a trava da `develop` continua valendo na saída da geração da Beatriz).
4. O `jsonAscii` da Beatriz em `ferramentas.controller.ts` fica: o n8n lê UTF-8 como GB18030 e produz "terap锚utica".
5. Sem trecho útil, sem chave ou com erro, o comportamento atual de orientação ao canal oficial continua.
6. Sem push, merge na `develop` nem deploy sem pedido explícito do usuário.

## 4. Etapas

### Etapa A: branch e integração
1. `git fetch`, criar `feat/unifica-rag` a partir de `origin/develop`.
2. Mesclar `origin/alteracoes-ana-testes`.
3. Resolver os 3 conflitos:
   - `ferramentas.controller.ts`: manter `IaService` e `RespostaService`; ficar com a rota `responder` da Beatriz; remover `responder-duvida`; manter `classificar` do WF-06 (classificação do assunto da conversa, outra coisa que a classificação do serviço da dúvida) e `canal` em `consultar`; manter o `jsonAscii`.
   - `WF-02.json`: ficar com o da Beatriz (nó único `responder`, timeout 12 s, pergunta anterior no estado); pôr `limite: 5` e `canal` no corpo; descartar o nó "Gerar resposta" da `develop`.
   - `wf02.n8n.spec.ts`: ficar com o da Beatriz, descartar o da `develop` que testava "Gerar resposta".
4. Remover `IaService.responderDuvida` e o que só ela usava.
5. Rodar tipos, lint, testes unitários, e2e e integração. Tudo verde antes de seguir.

### Etapa B: religar o que é da `develop`
1. `GeracaoService` (Beatriz) passa a receber `UsoOpenAiService` (via `IaModule`) e grava uma linha em `UsoOpenAi` por chamada: canal, etapa, modelo, tokens, custo estimado, duração, sucesso ou erro e versão do prompt. Sem conteúdo.
2. Modelo e preços vêm de `OPENAI_MODELO`, `OPENAI_PRECO_ENTRADA` e `OPENAI_PRECO_SAIDA`. O padrão passa a `gpt-4.1-mini`, que é o que a Beatriz escolheu.
3. `RespostaService` passa canal e versão do prompt; o DTO de `buscar-trechos` e `responder` aceita `canal` (`WHATSAPP` ou `WEB`).
4. Manter a trava "apto/inapto" na saída da geração e o limite de 5 trechos.
5. Teste novo: a linha de `UsoOpenAi` gravada pela geração não contém texto.

### Etapa C: regras e segurança
1. Teste de que a ferramenta `responder` não é chamada com texto classificado como denúncia, e de que o relato de denúncia nunca chega a `GeracaoService`.
2. Teste de que nada de conteúdo vai a log (grep nos logs do teste e no serviço).
3. Três testes de prompt injection (etapa 3 do `plano-daniel.md`): trecho do acervo com instrução maliciosa, pergunta pedindo o prompt do sistema, pergunta pedindo diagnóstico. A resposta mantém as regras.

### Etapa D: frontend e documentos da Beatriz
1. Trazer `frontend/app/(acesso_gestor)/auditoria/{acesso.ts,registros.tsx,rotulos.tsx}` (motivo e ferramentas), o ajuste do campo de texto do chat antigo (`atendimento/chat.tsx`), `docker/superset/superset_config.py` (paleta SIMT).
2. Trazer `docs/matriz-testes.md`, `docs/relatorio-tecnico.md`, `docs/indicadores.md` e `docs/deploy-vps.md` da Beatriz e revisar contra o que a `develop` mudou: minuta, chat web, anexos, uso da OpenAI e o deploy pelo `ghcr.io`. O `docs/deploy-vps.md` da `develop` descreve o fluxo novo de deploy e não pode ser sobrescrito pela versão antiga.

### Etapa E: orientações no painel
1. Manter `chatbot.service.ts` (`orientacao()`), o repositório e o teste da Beatriz: a dúvida respondida passa a gerar `Atendimento` com ação ORIENTAR, para o painel contar dúvidas.
2. Conferir se o chat web e o WhatsApp da `develop` passam por esse caminho. Se o painel precisar separar canais, acrescentar o canal `WEB` ao `Atendimento`.
3. Se a dúvida sem evidência já gera item no painel, isso cobre o RF05 "sem evidência, encaminhar a um servidor". Se não cobrir, abrir a etapa 4 do `plano-daniel.md`.

### Etapa F: verificação
1. Tipos, lint, unitários, e2e e integração; `next build` do frontend; `docker compose config`.
2. Reimportar WF-02 e WF-06 no n8n de teste e rodar uma dúvida real (precisa de `OPENAI_API_KEY`), com acervo carregado e sem acervo, e com a palavra "terapêutica" para conferir o acento.
3. QA valida a branch inteira e registra o parecer em `docs/qa.md`.

### Etapa G: entrega (só com pedido explícito)
1. Merge na `develop`, push e deploy pelo fluxo atual (build no runner, `ghcr.io`, pull na VPS).
2. Depois do deploy, testar em produção: dúvida no chat web e no WhatsApp, e conferir uma linha nova em `UsoOpenAi`.

## 5. Riscos

| Risco | Mitigação |
|---|---|
| Perder o `jsonAscii` ao resolver conflito | Teste que passa "terapêutica" pelo WF-02. |
| Duas gerações ativas | Remover `responder-duvida` e conferir por busca no código e no WF-02. |
| `docs/deploy-vps.md` antigo sobrescrever o novo | Resolver o conflito manualmente, mantendo o fluxo `ghcr.io`. |
| Mudança do modelo padrão altera custo | Registrar em `docs/implementacao.md`; custo visível em `UsoOpenAi`. |
| Chamadas da Beatriz sem registro de uso | Etapa B, com teste. |
| Denúncia classificada como dúvida chega à geração | Etapa C, teste e conferência no WF-06. |

## 6. Critérios de aceite

1. Existe uma única rota e um único serviço de geração do RAG.
2. Dúvida no WhatsApp e no chat web devolve resposta redigida com "Fonte". Sem trecho útil, devolve a orientação ao canal oficial.
3. Cada chamada à OpenAI gera uma linha em `UsoOpenAi` sem conteúdo.
4. Três testes de prompt injection e um teste de denúncia fora da OpenAI passam.
5. Tipos, lint, unitários, e2e, integração e `next build` passam; o QA aprova.
6. Documentos da Beatriz integrados sem apagar o fluxo de deploy novo.
