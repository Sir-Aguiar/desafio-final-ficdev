# Trilha F: dicionário de resposta, agente e rascunho da IA (etapa 8)

Branch `feat/dicionario-agente`, a partir de `feat/gestor-minuta-preveredito`. Cobre F-69, F-70 e o rascunho inicial da minuta com origem IA. Sem migration e sem mudança no contrato público do dicionário (`versao_esquema: 1`, `dto/dicionario.ts` intacto).

## F-69: o que produz cada campo do dicionário

O dicionário é montado e validado pelo Zod (`dicionarioSchema`) em `item/dicionario.ts`. Nada novo no esquema; o agente alimenta os campos assim:

| Campo | Origem hoje |
|---|---|
| `dados_extraidos`, `pendencias`, `verificacoes` | registro da conversa (`ConteudoProcesso`) e complemento |
| `pre_veredito` (sugestão, análise, flag `informacoes_incompletas`, motivos a..f, fontes com esfera) | `PreVereditoService`: busca RAG (`/chatbot/ferramentas/buscar-trechos`) + IA ou motor local |
| `minuta_resposta` | NOVO: rascunho da IA gravado na versão 1 (ver abaixo); depois, edição do gestor |
| `resultado_proposto` | `resultadoTriagem`, definido pelo gestor ao confirmar o veredito (RN-GP-08) |
| `fontes` (documento, versão, trecho) | escolhidas pelo gestor no painel (`validarFontes`) |

Saída que não passa no esquema não é gravada e o repositório registra "Dicionário recusado pelo esquema (pré-veredito)" no log, sem conteúdo do item.

## Rascunho da IA (origem IA)

Antes, itens novos nasciam com versão 1 vazia e origem nula, então "Voltar ao original da IA" nunca habilitava. Agora, ao gravar o pré-veredito com sucesso (`gravarPreVeredito`), se a versão 1 ainda está vazia, sem origem e sem decisão, e `textoResposta` está vazio:

- grava `conteudo` e `origem = IA` na versão 1, atualiza `textoResposta` e `minuta_resposta` no dicionário, tudo na mesma transação e sob o lock do processo;
- texto vem de modelo fixo (`item/rascunho-ia.ts`), sem OpenAI, relato, nome ou telefone;
- solicitação: o modelo depende da sugestão (`VIAVEL` ou `NAO_VIAVEL`), sem afirmar aptidão; sem sugestão (falha da IA) não há rascunho;
- denúncia e manifestação: sempre o mesmo texto neutro, independente do relato e da sugestão;
- edição do gestor antes do pré-veredito nunca é sobrescrita; refazer o pré-veredito depois não regrava o rascunho;
- todos os modelos passam por `sanitizarMinuta` e `textoPublicavel` (teste unitário).

Entrega pública inalterada: o cidadão só recebe a versão aprovada e vigente. O rascunho não aprovado não aparece na consulta (teste de integração).

## F-70: paridade

`item/dicionario.paridade.spec.ts` compara `dicionarioV1.shape.situacao.options` com `Situacao` do Prisma e falha mostrando `faltamNoDicionario` e `sobramNoDicionario`. O terceiro critério (mapa de cores do frontend, F-53) fica para a trilha do frontend: o teste dela deve importar a lista de `Situacao` do mesmo modo. Não toquei no frontend.

## Para o Kevin (sem mudar o contrato)

- Quem lê `minuta_resposta` na versão 1 passa a ver texto não vazio já na criação do pré-veredito; use `origem` da versão (`IA`/`GESTOR`) para distinguir.
- Se quiser `fontes` do dicionário preenchidas pelo agente (hoje só vêm da escolha do gestor), seria preciso guardar versão do documento e `trecho_ref` em `pre_veredito.fontes`: isso muda o esquema (v2) e fica pendente de decisão dele.
- WF-02/WF-06 do n8n não foram alterados: as ferramentas HTTP já devolvem o necessário e o dicionário é montado no NestJS.

## Resultados

tsc, lint, unit (545 + 2 expected fail), e2e (61) e integração (68, Postgres/Redis/Mailpit descartáveis em portas 25434/26384/21025, removidos) verdes.
