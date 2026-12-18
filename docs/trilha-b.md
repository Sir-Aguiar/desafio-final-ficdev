# Trilha B: backend do gestor (minuta com versões e pré-veredito)

Branch `feat/gestor-minuta-preveredito`, a partir de `feat/chat-streamlit` (3251d22). Cobre F-55, F-57 (servidor), F-59, F-61 e F-62. Dados de exemplo são fictícios.

## Migrations (única dona do schema da Parte 9)

| Migration | Conteúdo |
|---|---|
| `20261223000000_minuta_autor_origem` | `VersaoRespostaProcesso.autorRef uuid`, `origem` (enum `OrigemMinuta`: `IA`, `GESTOR`). Linhas antigas ficam com origem nula. |
| `20261223010000_preveredito_confirmacao` | `ConteudoProcesso`: `preVereditoTentativas`, `preVereditoProximaEm`, `preVereditoErro`, `vereditoAnalise`, `vereditoConfirmado`, `vereditoConfirmadoPor`, `vereditoConfirmadoEm`, `vereditoConfirmadoFrase`, `vereditoConfirmadoSobre`. `EventoAuditoria.detalhe jsonb`. |

Ambas são aditivas e idempotentes (`BEGIN`, `SET LOCAL ROLE ficdev_app_owner`, `IF NOT EXISTS`). A flag não tem migration: vive em `pre_veredito` no dicionário.

Linhas que `docker/deploy-vps.sh` (trilha D) precisa ganhar, depois de `20261223000000_job_ingestao`:

```
aplicar_migracao 20261223000000_minuta_autor_origem 'operacao."VersaoRespostaProcesso"' origem
aplicar_migracao 20261223010000_preveredito_confirmacao 'operacao."ConteudoProcesso"' vereditoConfirmado
```

O repositório só considera o esquema pronto (`disponivel()`) com as duas colunas novas.

## Contratos para o frontend

Todas as rotas exigem JWT do gestor. `versao` é o `versao` do item (concorrência otimista). Erros têm a forma habitual `{ statusCode, message }`.

### Minuta
- `PUT /painel/itens/:id/minuta` com `{ versao, texto }`. `texto` é HTML restrito a `p, br, strong, em, h2, h3, ul, ol, li` (h1 vira h2; h4 a h6 viram h3; o resto é descartado e atributos somem). Resposta 200: `{ numero, autor, origem, criadaEm, decisao, publicadaEm, conteudo, itemVersao }`. Use `itemVersao` como o próximo `versao`. Texto igual ao atual não cria versão e devolve a última.
  - 409: item mudou (recarregue ou salve como nova versão com o `versao` novo).
  - 422: texto acima de 20.000 caracteres (contados sem marcadores); texto recusado pelo RF10 (e-mail, telefone, nome, trecho do relato, promessa, "apto"/"inapto", orientação clínica); item encerrado, aguardando complemento ou sem protocolo. Nada é gravado.
  - 400: corpo inválido (campo faltando, caractere nulo).
- `GET /painel/itens/:id/minuta/versoes`: lista (mais nova primeiro) de `{ numero, autor (nome ou null), origem ('IA' | 'GESTOR' | null), criadaEm, decisao, publicadaEm }`.
- `GET /painel/itens/:id/minuta/versoes/:n`: o mesmo mais `conteudo` (HTML). 404 se não existir.
- `POST /painel/itens/:id/minuta/restaurar-original` com `{ versao }`: cria versão nova com o texto da primeira versão de origem `IA`. 200 com o mesmo formato do PUT. 422 se o item não tem versão `IA` com texto (botão desabilitado); 409 em conflito. Se o texto atual já é o original, não cria versão.
- `GET /painel/itens/:id` continua devolvendo `textoResposta` (HTML da versão corrente).
- Entrega pública: a consulta devolve o texto da última versão aprovada e vigente, já em formato WhatsApp (título em `*negrito*`, listas como `- item` e `1. item`). Editar um item publicado o tira de "Respondida" até nova aprovação; a versão publicada mantém a própria `publicadaEm`.
- Auditoria: cada edição grava `EventoAuditoria` com `decisao = MINUTA_EDITADA_V<n>` (ou `MINUTA_RESTAURADA_V<n>`), usuário e data. Nenhum conteúdo.

### Pré-veredito (detalhe e lista)
`GET /painel/itens/:id` ganha:

| Campo | Tipo |
|---|---|
| `preVeredito` | `'VIAVEL' \| 'NAO_VIAVEL' \| null` (nulo só enquanto gera ou se a IA falhou) |
| `analise` | texto da IA ou `null` |
| `fontes` | `{ documentoId, titulo, esfera: 'ESTADUAL' \| 'NACIONAL' \| 'NAO_INFORMADA' }[]` |
| `informacoesIncompletas` | boolean |
| `motivosIncompletos` | `('a'..'f')[]` |
| `motivosIncompletosTexto` | `string[]`, mesma ordem, texto legível |
| `preVereditoPendente` | boolean: ainda sem pré-veredito e com tentativas restantes |
| `confirmacao` | `{ veredito, analise, justificativa, confirmadoPor (nome), confirmadoEm } \| null` |

`GET /painel/itens` (lista) ganha `informacoesIncompletas` (boolean) em cada item, junto de `situacao` e `resultadoTriagem`, sem chamada extra.

Motivos: a documento ausente do acervo; b só fonte nacional; c "não sei" em dado que decide; d fontes em conflito; e falha de busca ou da IA; f denúncia (só motor local).

### Confirmar veredito
`POST /painel/itens/:id/veredito/confirmar` com `{ versao, veredito: 'VIAVEL' | 'NAO_VIAVEL', analise?, justificativa?, frase }`. 200 devolve o detalhe do item (com `confirmacao`).
- Frase: "confirmo aptidão" para `VIAVEL`, "confirmo inaptidão" para `NAO_VIAVEL`. O servidor ignora caixa, acentos e espaços repetidos ou nas pontas. Outra frase, a do veredito oposto ou vazia: 422 com mensagem ("Digite \"confirmo aptidão\"..."), item intacto.
- `NAO_VIAVEL` sem `justificativa`: 422 ("Informe justificativa.").
- 409 se `versao` não for a atual. 422 se o item não está aberto para análise (aprovado, respondido, encerrado, aguardando complemento, erro de processamento).
- Vale também para manifestações (P-GP-01, provisório).
- A aprovação (`POST /painel/itens/:id/decisao`, `APROVADA`) de solicitação recusa com 422 se o veredito não estiver confirmado ou for diferente do `resultadoTriagem` enviado.
- Complemento do cidadão apaga a confirmação e refaz o pré-veredito; a versão anterior fica no histórico (`versoes[].dicionario.pre_veredito`).
- Auditoria (`EventoAuditoria`): `decisao = VEREDITO_CONFIRMADO` ou `VEREDITO_CONFIRMADO_INFORMACAO_INCOMPLETA`; `detalhe` com `versaoPreVeredito`, `vereditoSugeridoIa`, `vereditoConfirmado`, `alterouVeredito`, `alterouAnalise`, `flagAtiva`, `motivos`, `confirmadoComInformacaoIncompleta`, `fraseNormalizada`. Sem relato, nome, telefone ou texto.

Dicionário (para a trilha F): chave opcional `pre_veredito` = `{ sugestao, analise, informacoes_incompletas, motivos_incompletos, fontes[{documento_id,titulo,esfera}], origem: 'LOCAL'|'OPENAI', gerado_em }`. Schema em `backend/src/modules/item/dto/dicionario.ts`.

## Como o pré-veredito é gerado
- `PreVereditoService` (`item/`) roda a cada 30 s (desligado com `NODE_ENV=test`) e pega itens abertos sem pré-veredito, ou com falha e tentativas restantes. O item aparece no painel antes.
- Busca no acervo pelo `RagService` (texto: cenário e dado que decide, mascarado). Esfera vem de tags (`estadual`, `nacional`, `federal`) ou do autor do documento.
- Com chave OpenAI e só a fonte nacional faltando (ou nada faltando), a IA sugere (`IaService.preVeredito`: sem relato, nome ou telefone; uso em `UsoOpenAi`). Sem chave, o motor local decide.
- Denúncia: sem busca e sem IA. `NAO_VIAVEL`, motivo f.
- Falha de busca ou da IA: `preVeredito = null`, motivo e, até 3 tentativas com espera de 2, 4 e 8 minutos. Depois o gestor decide manualmente.
- `NAO_VIAVEL` prudente: "Informações insuficientes para concluir." mais os motivos.

## Testes e resultados
Resultados na última execução (Node 24, Postgres de testes descartável e Redis descartável):
- `npx tsc --noEmit`: sem erros.
- `npm run lint` (oxlint com tipos): sem avisos nem erros.
- `npm test` (unitários): 538 passaram, 2 falhas esperadas já existentes.
- `npm run test:e2e`: 61 passaram.
- `npm run test:integracao`: 60 passaram, 7 ignorados. `test/recuperacao-senha.integration.ts` falha só por exigir SMTP e Mailpit (não faz parte desta trilha; falha igual sem as mudanças).
- Novos: `minuta-rica.spec.ts`, `veredito-confirmacao.spec.ts`, `pre-veredito.spec.ts`, `pre-veredito.service.spec.ts`, `ia.service.spec.ts` (pré-veredito) e `test/minuta-preveredito.integration.ts` (10 casos no PostgreSQL).
- `test/operacao.integration.ts`: os 4 pontos que aprovam solicitação agora confirmam o veredito antes (regra RF-GP-33).

`backend/src/generated/prisma` está parcialmente versionado e é regerado por `prisma generate`. A regeneração foi commitada só na fase 1; a fase 2 não inclui essa pasta.

## Pendências e riscos
- `docker/deploy-vps.sh`: incluir as duas linhas acima (trilha D). Tipo `Omit<..., 'autorRef' | 'origem'>` em `prisma/demo.ts` linha 303 (trilha D) foi ajustado só para compilar.
- Não existe PDF da minuta de resposta (o PDF do `backend-python` é a ficha de triagem do cidadão). Quando houver, deve ler o texto da última versão aprovada, convertendo o HTML restrito.
- `origem = IA` é gravada em `criarVersaoResposta` (processo). Nenhum código atual grava texto de IA em item da conversa: itens novos nascem com rascunho vazio e origem nula, então "voltar ao original" fica desabilitado até a IA gravar a minuta.
- Detecção de fontes em conflito (motivo d) depende de a IA sinalizar `conflito`; o motor local não detecta.
- Pré-veredito de manifestação não lê o relato (só acervo): quase sempre sai com flag.
- Evento "resposta publicada" para a trilha E: não implementado (fora da lista desta rodada).
- Itens do seed sem dicionário não recebem pré-veredito.
