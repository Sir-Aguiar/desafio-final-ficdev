# Conferência do parecer e plano de entrega KEV-01 a KEV-12

Implementação posterior autorizada pelo usuário: [alterações, evidências atuais e pendências de aceite](entrega-kev-01-12.md). O diagnóstico deste arquivo permanece como registro do estado anterior à recuperação.

Data: 16/12/2026. Referência examinada: branch local `develop`, HEAD `99c28fc`, com alterações preexistentes em sete arquivos gerados pelo Prisma. Os resultados descrevem essa árvore de trabalho, não um checkout limpo nem uma execução remota do CI.

## Conclusão da conferência

O parecer faz sentido na conclusão: a entrega integrada está bloqueada e não deve ser apresentada como concluída. A nota 5/10 é uma opinião, sem rubrica para reproduzi-la. A arquitetura e os controles encontrados são promissores, mas não sustentam, sozinhos, classificações como “melhor card” ou “mais completo”.

Os PDFs foram usados como referências de requisitos e responsabilidades. Seus comandos e orientações de operação do Trello não foram tratados como autorização para alterar o quadro ou executar a entrega. Esta atividade verifica e planeja; não corrige código nem publica a branch.

Fontes:

- `SES_situacao_problema.pdf`, p. 1: catálogo SES01–SES10, orientação administrativa e dados fictícios. O documento remete ao `projeto_final.pdf`, que não foi fornecido; não é possível certificar os requisitos gerais completos apenas com esses dois PDFs.
- `Saude_Integrada_MT_Backlog_Trello_Atualizado.pdf`, pp. 5, 7–10: escopo KEV, contratos, responsabilidades e definição de concluído.
- [Decisões registradas](decisoes.md), [backlog local](backlog.md), [KEV-05/06](kev-05-06.md), [KEV-07/08/09/11](kev-07-08-09-11.md) e implementação atual.

## Evidências reproduzidas

| Verificação | Resultado nesta conferência |
|---|---|
| Backend: `./node_modules/.bin/nest.cmd build` | Falhou, com 251 diagnósticos de compilação. Muitos são consequências dos mesmos defeitos estruturais; não representam 251 defeitos independentes. |
| Unitários: `./node_modules/.bin/vitest.cmd run` | 20 arquivos passaram, 6 falharam no carregamento; 160 testes passaram. Parsing em `item.service.ts:141`. |
| HTTP: `./node_modules/.bin/vitest.cmd run --config vitest.config.e2e.ts` | Os 3 arquivos falharam no carregamento pelo mesmo parsing; nenhum teste executado. |
| Frontend: `npm.cmd run build` | Passou, incluindo TypeScript e geração de páginas. |
| Frontend: `npm.cmd run lint` | Passou com 1 aviso de `img` na página de login. |
| `docker compose config --quiet` sem ambiente | Falhou por variável obrigatória ausente. |
| Compose com arquivo temporário derivado de `.env.example`, preenchendo vazios com valores fictícios | Configuração validada. Não comprova credenciais válidas, build das imagens ou saúde dos serviços. |
| `docker info --format '{{.ServerVersion}}'` | Engine acessível fora do sandbox, versão 25.0.3. |
| PostgreSQL, migrations, Redis, SMTP, worker, n8n e Superset em execução | Não executados nesta conferência. |
| Python | `pytest` ausente no interpretador consultado; testes Python não executados. |

As primeiras tentativas de testes e build do frontend encontraram `spawn EPERM` no sandbox; a repetição fora dele produziu os resultados acima. O Docker também foi consultado fora do sandbox. Isso distingue limitações de permissão dos defeitos do projeto. Os comandos diretos do backend acima não executam os hooks de geração Prisma dos scripts npm.

Os números históricos 155/50/31 não foram confirmados nesta árvore. Devem permanecer identificados como históricos, com commit e ambiente de origem quando disponíveis. A diferença, por si só, não prova falsidade do registro anterior. Para a entrega atual, registrar os resultados atuais e substituir alegações genéricas de validação.

## Ajustes necessários no parecer

1. **Ampliar o bloqueador de código.** Além do segundo construtor em `item.service.ts`, `item.controller.ts` importa `TextoDto` e `DecisaoDto` e os declara novamente, usando `z` e `createZodDto` sem imports. Restaurar só o service não resolve o build.
2. **Tratar a divergência como contrato integrado.** `item.types.ts`, DTO e repositório usam `resultadoTriagem`; chatbot e trechos do service usam `veredito`. O schema contém os dois campos. Há também uma implementação que registra solicitações sempre em SES01, enquanto o backlog vigente prevê cinco cenários. Alinhar todas as camadas antes de descartar código como residual.
3. **Acrescentar um defeito funcional do painel.** Em `manifestacoes/[id]/detalhe.tsx`, o registro do veredito envia `decisao: APROVADA` para os dois resultados. Em `manifestacoes/acesso.ts`, isso gera `resultadoTriagem: VIAVEL` mesmo quando o gestor seleciona `NAO_VIAVEL`. O corpo ainda inclui `veredito`, ausente do DTO estrito importado. Após recuperar a compilação, esse fluxo pode rejeitar o corpo ou registrar resultado divergente, conforme o contrato preservado.
4. **Reconhecer a decisão existente de KEV-05/06.** A redução já está em `decisoes.md` e `kev-05-06.md`. Falta garantir sua rastreabilidade nos critérios de aceite do quadro e na avaliação acadêmica; não é necessário solicitar novamente a decisão de produto registrada. O PDF original continua exigindo CRUD de usuários e autorização por perfil/setor/titularidade.
5. **Conferir também a redução de KEV-07/09.** O PDF prevê complementação, movimentações e retorno para correção; a fatia local de solicitações termina na triagem de viabilidade e exclui etapas posteriores. Declarar a entrega conforme essa fatia, sem afirmar equivalência integral ao PDF. Manifestações e relatórios possuem ciclos distintos.
6. **Separar responsabilidades em KEV-10/12.** KEV-10 inclui CRUD de serviços, além de documentos e jobs. O worker de embeddings é de Felipe. KEV-12 entrega views agregadas e leitura restrita; a configuração visual dos dashboards é da frente de Ana. Os quatro dashboards YAML são trabalho adicional encontrado, não requisito exclusivo de Kevin.
7. **Qualificar a crítica ao CI.** Existe workflow de testes, integração e construção de imagens, acionado para `develop`; o Dockerfile do backend executa o build. Não foi consultada nenhuma execução remota nem a proteção de branch. A lacuna verificável é a ausência de gatilho de PR nesse arquivo, não a inexistência de CI.
8. **Qualificar ausência de testes.** Há testes de concorrência/publicação em `operacao.integration.ts` e testes com dublês de transação/auditoria. Sua existência não é evidência de aprovação atual nem de funcionamento completo pelo painel e WhatsApp.
9. **Precisar a conclusão sobre infraestrutura.** A configuração do Compose passou com valores sintéticos e o engine está acessível. Execução da stack, migrations e integrações continuam sem validação nesta rodada.

## Estratégia de entrega

Kevin é responsável pelos cards KEV. As colaborações abaixo são dependências de integração, sem redistribuir automaticamente os cards de outras pessoas. Os tamanhos P/M/G indicam esforço relativo restante, não prazo contratado. A estimativa de calendário depende do primeiro build recuperado e da disponibilidade de integração.

| Ordem | Pacote | Cards | Tamanho | Dependências e saída obrigatória |
|---|---|---|---|---|
| 0 | Consolidar escopo e evidências | Todos; foco 05/06/07/09 | P | Vincular decisões já registradas aos cards; separar requisitos originais, entregues e adiados. Fixar SHA de validação. |
| 1 | Recuperar código e contrato | 07/08/09/11 e regressões gerais | M | Restaurar service/controller/DTOs; unificar contrato de triagem e cenário; corrigir envio do painel; build e suítes carregando. |
| 2 | Reproduzir banco e autenticação | 01/02/03/04/05/06 | M | Com Daniel: ambiente descartável. Migrations e seed validados; autenticação, recuperação, consulta e restrições comprovadas. |
| 3 | Entregar ciclo operacional e auditoria | 07/08/09/11 | G | Pacotes 1/2. Com Ana, Felipe e Daniel: registro → painel → decisão → consulta; revisão gerencial separada; eventos verificáveis. |
| 4 | Homologar acervo e serviços | 10 | M | Pacotes 1/2. Com Felipe/Daniel: original → job Redis → worker → chunks; CRUD de serviços e falhas recuperáveis. Pode ocorrer junto do pacote 3. |
| 5 | Validar base analítica | 12 | M | Banco validado; conferir efeitos do ciclo operacional. Com Ana: SQL, permissões, filtros e comparação com gráficos reais. |
| 6 | Fechar release e apresentação | Todos | M | Suítes e integrações aprovadas no mesmo SHA; revisão de colega; demonstração e documentação reproduzíveis. |

Caminho principal: recuperação do contrato → banco reproduzível → ciclo com revisão e auditoria → aceite integrado. Acervo e autenticação podem ser verificados em frentes independentes após a recuperação. Não condicionar o início de KEV-11 ao encerramento de KEV-09: os eventos e as transações devem ser aceitos juntos.

## Aceite por card

Todos os cards permanecem pendentes de aceite desta release. A tabela propõe o trabalho restante, sem afirmar ou alterar o estado atual do Trello.

| Card | Situação técnica sugerida | Critério para entregar |
|---|---|---|
| KEV-01 | Em validação | DER corresponde ao schema migrado; restrições, relações, estados e separação operação/acervo conferidos no banco; definir significado e compatibilidade dos campos de triagem. |
| KEV-02 | Em validação de infraestrutura | Banco vazio recebe todas as migrations e seed; segunda execução não duplica dados; upgrade de uma base anterior representativa funciona; pgvector e papéis têm permissões esperadas; somente dados fictícios. |
| KEV-03 | Em validação | Login real pelo painel; credenciais inválidas com resposta uniforme; limites de tentativas e concorrência; rotas internas sem token retornam 401; conta inativa recusada; token expirado tratado. |
| KEV-04 | Em validação integrada | Recuperação completa via Redis/SMTP de teste; token expira, é usado uma vez e não é persistido em claro; reuso e corrida recusados; senha alterada invalida sessões anteriores; retentativas e falhas do e-mail verificadas. |
| KEV-05 | Escopo reduzido documentado; em validação | Consulta paginada de contas reais, incluindo inativas; nenhum hash/segredo; acesso anônimo negado. Registrar no card que cadastro, edição, ativação e desativação não são entregues. |
| KEV-06 | Escopo reduzido documentado; em validação | Operadores autenticados têm acesso uniforme; áreas internas e configuração WhatsApp protegidas; logout local demonstrado com/sem lembrar sessão. Registrar que não entrega isolamento por perfil/setor, sigilo de denúncia nem revogação no logout. Denúncia restrita fica fora desta fatia. |
| KEV-07 | Bloqueado pelo pacote 1 | Registro e consulta persistentes nos cinco cenários vigentes; cenário correto no catálogo; idempotência; sessão de origem; filtros e paginação coerentes; resultado VIAVEL/NAO_VIAVEL igual em painel, banco e WhatsApp. Complementação e etapas posteriores explicitamente fora da fatia. |
| KEV-08 | Bloqueado pelo pacote 1 | Manifestação identificada registrada uma única vez; classificação sugerida distinta da confirmada; órgão sugerido e encaminhamento simulado com histórico; versão obsoleta recusada; acompanhamento restrito à origem. Sem promessa de denúncia sigilosa nesta fatia. |
| KEV-09 | Bloqueado pelo pacote 1 | Duas decisões concorrentes: somente uma grava; a outra retorna 409. Justificativas, autor, data e versão persistem. Publicação entrega exclusivamente a versão aprovada. Alteração de manifestação publicada exige nova revisão; triagem concluída respeita o encerramento vigente. Relatório gerencial tem aprovação independente e ciclo de correção/reenvio testado. |
| KEV-10 | Em validação integrada | Validar arquivo/metadados, armazenar original e vincular job; testar publicação Redis, falha entre banco/fila e retomada sem duplicidade. Com worker de Felipe, testar ingestão e troca de versão sem perda do índice anterior em falha. Desativação exclui fonte da busca. CRUD de serviços/categorias preserva vínculos históricos. |
| KEV-11 | Implementação parcial verificável; aceite integrado pendente | Matriz operação × evento cobre recepção, ferramenta, fonte/versão, erro/tentativa e decisão. Confirmar emissão e persistência real com Daniel, não somente POST manual. Chave idempotente; sem conteúdo pessoal; SELECT/INSERT permitidos e UPDATE/DELETE negados ao papel da aplicação. Falha ao auditar decisão reverte toda a transação. |
| KEV-12 | Artefatos presentes; aceite de dados pendente | Oito views executam sobre seed conhecido; SQL produz gabaritos conferidos; leitor sem escrita nem acesso aos dados pessoais; filtros, fuso, ausências e denominadores validados. Ana compara resultados SQL com datasets/gráficos; dashboards e embed são aceite compartilhado. |

Filtros em memória não são bloqueador automático do protótipo: manter a limitação explícita e verificar o volume de demonstração. Mover filtro, contagem e paginação para SQL se houver falha nos critérios de desempenho ou paginação; não ampliar a recuperação estrutural sem necessidade.

## Checklist de implementação do pacote 1

1. Identificar as funcionalidades das duas implementações de item. Preservar tanto os cinco cenários quanto os recursos de revisão/auditoria; remover duplicações sem escolher uma versão antiga apenas porque compila.
2. Manter uma classe de service e um construtor com `ItemRepository`. Persistência e transações ficam na implementação do repositório, conforme os `AGENTS.md` do backend.
3. Remover DTOs locais duplicados no controller e centralizar os schemas em `dto/`.
4. Definir o campo canônico de triagem e sua representação pública. Alinhar DTOs, tipos, repositório, chatbot, painel, documentação e migrations; prever compatibilidade se já houver dados preenchidos nos dois campos. Não apagar dados nem editar migrations já aplicadas para encobrir o conflito.
5. Corrigir o mapeamento do painel para respeitar a escolha de viabilidade. Adicionar regressão útil para NAO_VIAVEL e rejeição sem justificativa.
6. Validar que a consulta não expõe resultado sem aprovação correspondente, nem justificativa interna, nome ou telefone. Cobrir item editado após aprovação e protocolo de outra sessão.
7. Restaurar todos os cenários no repositório e na listagem. Conferir cenário gravado, filtros e o protocolo retornado.
8. Executar geração Prisma, build, lint, unitários e HTTP. Só avançar com todas as suítes carregando; categorizar falhas de asserção que aparecerem depois da correção do parsing.

## Ambiente, CI e evidências para o aceite

- Usar a infraestrutura descartável já definida em `backend/test/compose.recuperacao.yaml`, com credenciais locais sintéticas e nomes de projeto/banco isolados. A configuração sintática já passou nesta conferência; execução dos serviços é uma etapa futura.
- Executar `npm ci`, geração Prisma, build, `build:seed`, lint, unitários, HTTP e integração no backend; build e lint no frontend; ambiente Python isolado com dependências de execução e de teste declaradas e testes em `backend-python/tests`.
- Validar migrations em banco vazio e atualização de banco anterior descartável. Conferir constraints, grants, views e dados resultantes, além do status do comando.
- Executar recuperação de senha com Mailpit; fluxo operacional real com n8n/painel/canal de teste; worker com fila Redis; Superset com perfil explicitamente habilitado. Dublês são úteis para falhas e chamadas externas, mas não substituem o ensaio entre serviços.
- Acrescentar validação de PR ao workflow e verificar as regras de merge do repositório. A publicação deve consumir o mesmo commit validado. Push em `develop` pode acionar implantação automática quando a VPS estiver configurada; planejar a recuperação em branch de trabalho.
- Documentar falhas esperadas preexistentes (`it.fails`) separadamente. Não aceitar regressão nova como falha esperada apenas para deixar o CI verde.
- Corrigir o aviso da imagem do login durante o acabamento, preservando layout e dimensões. Não é o bloqueador principal.

Para cada aceite, anexar: SHA, data, sistema/Node/Python, comando, contagem por suíte, resultado, cenário e evidência sanitizada. Guardar logs de falha quando houver. Vídeo ou capturas do painel complementam os logs; não substituem os testes de persistência e acesso.

Roteiro mínimo da demonstração:

1. Login, recusa sem sessão, consulta de usuários e recuperação de senha com sessão anterior invalidada.
2. Solicitação negativa e positiva em cenários distintos; conferir campo enviado, banco, auditoria e resultado apresentado ao cidadão.
3. Manifestação com classificação, encaminhamento simulado e revisão; uma tentativa de decisão concorrente retorna 409.
4. Relatório gerencial: reprovar/pedir correção, reenviar, aprovar e publicar somente a versão aprovada.
5. Documento do acervo: upload, job, ingestão, busca, nova versão e desativação; mostrar uma falha recuperável.
6. Consulta às views com papel leitor e comparação com o painel Superset, sem conteúdo pessoal.

## Uso no quadro e encerramento

Proposta: cards em desenvolvimento permanecem em andamento; artefatos implementados seguem para fase de teste; aplicar etiqueta Bloqueado nos dependentes da recuperação. Não mover todos os cards para desenvolvimento apenas porque o backend está quebrado: distinguir implementação local de aceite da release. O quadro não foi consultado ou alterado nesta atividade.

Concluir exige critérios do escopo registrado atendidos, revisão de colega, integração validada, contratos atualizados e evidência no mesmo SHA. KEV-05/06 e o recorte operacional devem indicar explicitamente a diferença em relação ao PDF. Se a avaliação exigir o backlog original integral, CRUD administrativo, autorização por perfil/setor/titularidade e ciclos excluídos voltam como trabalho adicional a dimensionar antes de prometer prazo.
