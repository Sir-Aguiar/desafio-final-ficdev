# RF10 — Plano de conclusão e roteiro de aceite

Base da análise em 657bfd9 na branch feat/rf10-dicionario-resposta. Referências em [requisitos, seções 63 e 69](requisitos.md), [backlog, consulta web](backlog.md#L1091) e [contrato v1](dicionario-resposta.md). Os quadrados representam verificações a executar na versão candidata à entrega.

## Resultado local em 17/12/2026

Os dez critérios têm cobertura automatizada. O roteiro abaixo continua disponível para o aceite manual em homologação.

| Critérios | Evidência reproduzível | Resultado local |
| --- | --- | --- |
| AC-01, AC-02, AC-03 | [Contrato](../backend/src/modules/item/dicionario.spec.ts) e [operação](../backend/test/operacao.integration.ts) | Criação, origem obrigatória, protocolo ausente, categoria inválida e bloqueio auditado passaram. |
| AC-04, AC-05, AC-06 | [Operação](../backend/test/operacao.integration.ts) e [privacidade](../backend/src/modules/item/publicacao.spec.ts) | Consulta sem dados internos, reprovação, edição e nova publicação passaram. |
| AC-07, AC-08 | [Operação](../backend/test/operacao.integration.ts) e [painel HTTP](../backend/test/painel.e2e-spec.ts) | Transição direta, sessão inválida e publicação sem revisão foram recusadas. |
| AC-09 | [Contrato](../backend/src/modules/item/dicionario.spec.ts) e [operação](../backend/test/operacao.integration.ts) | Leitura de v1 com discriminador de teste v1/v2 e leitura de legado sem JSON passaram. |
| AC-10 | [Cenários de conversa](../backend/test/operacao.integration.ts) | Em PostgreSQL e Redis descartáveis, o serviço de conversa processou os dois canais, recusou outra origem e manteve uma resolução em reenvios concorrentes. |

A execução local teve 329 testes unitários do backend, 38 de integração de operação, 58 HTTP e 6 do frontend aprovados. Dois casos de interpretação de linguagem do chatbot já estavam marcados como falha esperada (QA M-13). TypeScript e lint passaram. O teste no Edge com API simulada exercitou a busca e seleção de fonte, a gravação de minuta, o pedido de complemento, o bloqueio do botão de decisão e a leitura da mensagem no chat. O teste do serviço de conversa usa canais simulados e banco real. O provedor do WhatsApp, o acervo oficial e o ambiente de produção não foram acessados.

## Ordem de implementação

| Etapa | Entrega e ponto de intervenção | Condição para encerrar |
| --- | --- | --- |
| 1 | Definir uma projeção pública por canal em item e chatbot. Centralizar rótulos de estado e data do último andamento. Separar minuta interna de texto liberável. | Web mostra situação, data e apenas o texto aprovado. WhatsApp exige a sessão de origem. Pendências mostram somente orientações autorizadas no canal apropriado. |
| 2 | Ligar a solicitação às fontes efetivamente usadas. Guardar documento, título, versão e referência do trecho. Validar autorização e vigência ao selecionar a fonte. | Um caso com evidência reproduz a fonte real e um caso sem fonte mantém a lista vazia. Alterar o acervo preserva a referência histórica. |
| 3 | Completar o fluxo de pendências no painel, na conversa e no repositório. Vincular a resposta do cidadão à pendência e validar a origem antes de aceitar uma alteração. | O mesmo protocolo volta a EM_ANALISE. A pendência resolvida permanece no histórico. Reenvio não duplica movimentações. |
| 4 | Mostrar no painel os estados internos completos, incluindo aprovação, publicação, correção e erro. Conferir que o conteúdo exibido ao decidir corresponde à versão salva. | O gestor consegue identificar cada decisão, revisor, data, justificativa e versão. O cidadão recebe o rótulo público. |
| 5 | Cobrir leitura de registros legados e evolução do esquema. Exercitar um segundo esquema apenas em teste. Verificar os dois caminhos de gravação em item e processo. | Um registro v1 permanece legível, versões desconhecidas falham e nenhum caminho libera uma resposta sem aprovação da versão exata. |

As etapas 2 e 5 podem avançar em paralelo à primeira. A etapa 3 usa a projeção pública da etapa 1. Veja o [fluxo implementado e os comandos](dicionario-resposta.md#uso-no-painel-e-na-conversa). O aceite exige a execução conjunta dos fluxos. A geração de relatórios gerenciais fica fora deste roteiro.

## Preparação

1. Registrar branch, hash, data e ambiente. Usar dados fictícios e separar uma sessão de gestor, dois navegadores isolados e dois números de teste para WhatsApp.
2. Aplicar as migrações em homologação e preparar uma solicitação e uma manifestação identificada. Usar também uma manifestação anônima para testar a exceção sem protocolo.
3. Inserir os marcadores distintos PRIVADO-RELATO, PRIVADO-CONTATO e PRIVADO-JUSTIFICATIVA nos campos correspondentes, usando um telefone fictício numérico no campo de telefone. Usar PUBLICO-V1 e PUBLICO-V2 como textos aprováveis. Guardar os protocolos e o número de cada versão.
4. Preparar uma fonte de teste vigente e outra inativa. Separar um registro anterior à migração com dicionário nulo. Simular corrupção somente nos testes em banco descartável.

## Suítes reproduzíveis

Na raiz do repositório, com dependências instaladas, Docker disponível e portas 15434 e 16384 livres, executar em PowerShell. As credenciais abaixo são exclusivas do Compose de teste. O teste de operação cria seu próprio banco e aplica as migrações.

```powershell
git branch --show-current
git rev-parse HEAD
docker compose -p simt-rf10-qa -f backend/test/compose.recuperacao.yaml up -d --wait postgres redis
if ($LASTEXITCODE) { throw 'Falha ao iniciar o ambiente de teste' }
try {
  Push-Location backend
  try {
    npm.cmd test
    if ($LASTEXITCODE) { throw 'Falha na suíte do backend' }
    $env:TEST_POSTGRES_ADMIN_URL = 'postgresql://postgres:kev04-local-only@127.0.0.1:15434/postgres'
    $env:TEST_POSTGRES_NODE_URL = 'postgresql://ficdev_node:kev04-node-only@127.0.0.1:15434/ficdev_app'
    $env:TEST_POSTGRES_PYTHON_URL = 'postgresql://ficdev_python:kev04-python-only@127.0.0.1:15434/ficdev_app'
    $env:TEST_REDIS_URL = 'redis://127.0.0.1:16384/14'
    npm.cmd run test:integracao -- test/operacao.integration.ts
    if ($LASTEXITCODE) { throw 'Falha na integração' }
  } finally { Pop-Location }
  npm.cmd --prefix frontend test
  if ($LASTEXITCODE) { throw 'Falha no frontend' }
} finally {
  docker compose -p simt-rf10-qa -f backend/test/compose.recuperacao.yaml down
}
```

Usar uma janela dedicada de PowerShell para as variáveis de teste. Guardar o resumo de cada execução. Inspecionar falhas esperadas e testes ignorados. Os [testes do contrato](../backend/src/modules/item/dicionario.spec.ts) e os [testes de integração](../backend/test/operacao.integration.ts) cobrem parte do aceite. O total de testes aprovados não demonstra a entrega nos canais.

## Checklist de aceite

Para cada linha, registrar resultado, evidência e eventual defeito. Executar os casos de publicação nos dois canais, com itens criados em cada um.

- [ ] **AC-01 — Abertura.** Criar uma manifestação sem minuta. Em GET /painel/itens/{id}, conferir esquema 1, versão 1, protocolo, categoria, serviço, campos completos e valores desconhecidos nulos. Repetir a confirmação e conferir que o item continua único. Na solicitação, validar que a ficha de triagem não preenche a minuta pública.
- [ ] **AC-02 — Validação.** Testar separadamente protocolo ausente e categoria inválida. Confirmar rejeição, ERRO_PROCESSAMENTO, evento DICIONARIO_INVALIDO e ausência de decisão ou publicação.
- [ ] **AC-03 — Origem.** No teste do esquema, preencher um CPF fictício sem origem e esperar rejeição. Repetir com origem válida e com o campo desconhecido nulo.
- [ ] **AC-04 — Sigilo.** Consultar antes da aprovação. Conferir a mensagem e a resposta de rede destinada ao cidadão. Não devem conter minuta interna, dados extraídos, contato, justificativas, revisor ou os marcadores privados. Testar consulta de outro número no WhatsApp e protocolo malformado na web.
- [ ] **AC-05 — Nova aprovação.** Aprovar PUBLICO-V1. Conferir que chega ao cidadão com a data de andamento na web. Salvar PUBLICO-V2 sem aprovar. Conferir incremento da versão da resposta, retirada de V1 e ausência de V2. Tentar aprovar com a versão antiga e esperar conflito. Aprovar V2 e confirmar que somente V2 aparece. Consultar o histórico de V1.
- [ ] **AC-06 — Reprovação.** Reprovar uma manifestação e pedir correção em outra. Conferir que o gestor vê a decisão e o cidadão vê “Em análise”, sem texto nem justificativa.
- [ ] **AC-07 — Transição.** Tentar RECEBIDO diretamente para RESPONDIDO no teste de integração. Esperar rejeição e conferir que estado e histórico permanecem iguais.
- [ ] **AC-08 — Publicação.** Chamar a operação de publicação sem decisão humana, com outra versão e com aprovação antiga. Verificar bloqueio e auditoria. Repetir com aprovação válida e verificar liberação. Testar também a rota do painel sem autenticação.
- [ ] **AC-09 — Evolução.** Ler uma amostra v1 usando o discriminador com v1 e uma v2 de teste. Confirmar que os dados de v1 permanecem iguais e que um esquema desconhecido é rejeitado. Abrir um registro legado sem JSON e conferir que a leitura não inventa decisão.
- [ ] **AC-10 — Complementação.** Abrir uma pendência e consultar a orientação. Tentar responder de outra origem e verificar bloqueio. Complementar pela origem autorizada e reenviar a mesma mensagem. Conferir um único protocolo, retorno à análise, resolução registrada uma vez e histórico preservado.

## Verificações adicionais dos requisitos C10-01 a C10-14

- [ ] Conferir fontes, pendências, verificações, resultado e minuta na tela de revisão. Testar uma fonte vigente, uma inativa e ausência de evidência. A lista vazia é correta somente quando nenhuma fonte foi usada.
- [ ] Confirmar que o painel distingue APROVADO de RESPONDIDO no histórico, inclusive se os dois eventos ocorrerem na mesma transação. Conferir o rótulo de cada estado nos canais.
- [ ] Validar que a manifestação anônima não gera protocolo, resposta ou pedido de complementação e que uma aprovação gerencial não libera resposta individual.
- [ ] Simular dois revisores concorrentes e falha de auditoria. Esperar uma única decisão válida e reversão integral se a auditoria falhar.

## Registro de evidências

| Critério | Commit e ambiente | Canal | Esperado | Observado | Evidência ou defeito | Resultado |
| --- | --- | --- | --- | --- | --- | --- |
| AC-05 | | | V1 retirada após edição, V2 só após aprovação | | | Pendente |

Usar uma linha por cenário e canal. Salvar capturas, saídas de testes e JSON sanitizado, sem tokens, cookies ou dados pessoais. Marcar como aprovado, reprovado ou bloqueado. Encerrar o RF10 quando os dez critérios e as verificações adicionais tiverem evidência de aprovação na versão candidata. Registrar e resolver divergências de escopo antes do aceite.
