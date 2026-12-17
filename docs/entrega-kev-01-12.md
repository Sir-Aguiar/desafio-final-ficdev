# Implementação e validação KEV-01 a KEV-12

Data: 16/12/2026. Branch local `fix/kev-entrega-validacao`, baseada em `99c28fc`. Os resultados foram obtidos antes de organizar as alterações em commits atômicos e correspondem ao código dessa sequência; revisão de colega e execução remota do Actions permanecem pendentes. O [parecer e plano](plano-entrega-kev-01-12.md) conserva o diagnóstico anterior à correção.

## Alterações

- `ItemService` recuperado como classe única, dependendo de `ItemRepository`; persistência e transação permanecem no repositório. Removidos construtor residual e DTOs duplicados no controller.
- Contrato de escrita e leitura consolidado em `resultadoTriagem` (`VIAVEL` ou `NAO_VIAVEL`). O painel envia a escolha real do gestor, independentemente da aprovação editorial da resposta. `justificativaTriagem` é exclusiva do detalhe autenticado.
- Restaurados os cinco cenários e seus vínculos de catálogo: medicamento/SES01, consulta/SES04, exame/SES05, TFD/SES06 e transplante/SES08. Lista e minuta refletem o cenário registrado; a API aceita filtro por rótulo de cenário.
- Consulta do cidadão libera viabilidade somente junto da resposta publicada. Protocolo de outra sessão e protocolo inexistente continuam indistinguíveis. Contato e justificativa interna ficam fora da consulta.
- Migração `20261218000000_contrato_triagem`: preenche o campo canônico a partir de `veredito` quando ausente. Interrompe a migração se houver valores conflitantes ou legado inválido. Preserva as colunas antigas para compatibilidade e investigação; não altera migrations já aplicadas. O deploy inclui a reconciliação idempotente antes de trocar a aplicação.
- Corrigidos locks de auditoria e relatório: execução de `pg_advisory_xact_lock` usa `$executeRaw`, evitando a desserialização de `void` pelo adaptador Prisma. O defeito foi encontrado pelos novos testes com PostgreSQL real.
- Busca RAG emite automaticamente evento de sucesso/falha, duração, ferramenta e fontes. A versão de cada trecho lido é sua impressão `SHA256_<hex>`; não é um número editorial de versão do documento. O evento usa uma referência opaca de atendimento, sem pergunta, resposta, contato ou conteúdo do erro. Falha na persistência da auditoria impede a entrega do resultado.
- `POST /acervo/documentos/:id/reindexar`, com JWT e resposta 202, reenfileira o original e os metadados atuais. Documento inativo é recusado; falha Redis retorna 503 e permite nova tentativa. Reentregas do mesmo documento são serializadas pelo worker com lock transacional. A substituição dos chunks e seu rollback foram exercitados em banco real.
- Login usa `next/image`; lint do frontend sem o aviso anterior.
- Actions passa a validar PRs para `develop`, build/seed/lint do backend, regressões do frontend e testes Python. Implantação continua restrita à branch `develop`, fora de eventos de PR. Não foi efetuado push ou deploy.
- Corrigida a montagem inicial do n8n 3.5.6: se o banco novo ainda não tem chave ativa para credenciais, o entrypoint inicializa o servidor, aguarda readiness, encerra essa primeira instância e repete a importação antes da subida definitiva. Outros erros interrompem a inicialização. O healthcheck exige montagem concluída, além do HTTP saudável.

## Escopo formal desta entrega

| Card | Entrega considerada nesta implementação | Diferença em relação ao PDF original |
|---|---|---|
| KEV-01 | Modelo, restrições, estados, versões e separação operação/acervo | Mantidos. Campos legados de triagem preservados, com um contrato canônico para o produto. |
| KEV-02 | Migrations, pgvector e seed fictício reproduzível | Mantidos. |
| KEV-03 | Login, JWT, tratamento de falhas e limites de tentativas | Mantidos. |
| KEV-04 | Recuperação segura com Redis/SMTP e revogação após redefinição | Mantidos. |
| KEV-05 | Consulta paginada de usuários internos | Cadastro, edição, ativação e desativação no produto excluídos pela decisão já registrada. |
| KEV-06 | Acesso uniforme de operadores e logout local | Sem matriz por perfil/setor, isolamento de denúncias ou revogação ao sair. |
| KEV-07 | Triagem dos cinco cenários, protocolo, persistência e consulta pela origem | Termina na viabilidade; complementação e trâmite institucional posterior fora da fatia. |
| KEV-08 | Manifestação identificada, classificação, órgão, encaminhamento simulado e consulta | Denúncia sigilosa não faz parte desta fatia. |
| KEV-09 | Revisão humana versionada, concorrência, justificativas e publicação independente de itens/relatórios | Triagem finalizada não reabre; manifestações e relatórios mantêm seus ciclos próprios. |
| KEV-10 | APIs de documentos/serviços, fila e reindexação; integração com worker | Embedding real do provedor não homologado. Testes usam um provedor determinístico local. |
| KEV-11 | Persistência append-only no papel da aplicação; decisões transacionais; eventos de ferramenta/fonte | Modelo/instruções e etapas externas devem ser emitidos pelo produtor via API. Não se afirma cobertura automática de todo workflow externo. |
| KEV-12 | Oito views, leitor analítico, gabaritos e integração Superset | Dashboards e incorporação têm aceite compartilhado com a frente de interfaces. |

As reduções de KEV-05/06 estão em [decisoes.md](decisoes.md) e [kev-05-06.md](kev-05-06.md); a triagem vigente está na Parte 3 do [backlog](backlog.md). Esta implementação não revoga essas decisões e não declara equivalência ao backlog original integral.

## Evidências locais

Executado `powershell -NoProfile -ExecutionPolicy Bypass -File docker/validar-entrega.ps1 -ManterInfra`, com conclusão aprovada. O script interrompe no primeiro comando que falha e restaura as variáveis de ambiente ao terminar.

| Verificação | Resultado |
|---|---|
| Backend build, build:seed e lint | Aprovados |
| Unitários backend | 235 aprovados; 2 falhas esperadas preexistentes; 26 arquivos carregados |
| HTTP | 56 aprovados; 3 arquivos |
| Integração PostgreSQL/pgvector, Redis e SMTP | 45 aprovados; 4 arquivos |
| Frontend regressões de decisão | 3 aprovadas, incluindo NAO_VIAVEL |
| Frontend build e lint | Aprovados, lint sem avisos |
| Python (`unittest discover`) | 16 aprovados |
| Migrations | 11 aplicadas em bancos descartáveis; repetição do deploy sem pendências; seed idempotente |
| Migração de legado | Backfill, repetição e rejeição de conflito aprovados |
| Decisão/concorrência | Um vencedor e um 409; decisão e auditoria revertidas juntas em falha real de INSERT |
| Pipeline em containers | Login/usuários, cinco cenários negativos, consulta pela origem, upload → Redis → worker → pgvector → RAG, reindexação e desativação aprovados |
| Persistência Python em banco real | Falha de INSERT preserva índice anterior; duas substituições concorrentes deixam uma versão completa |
| Superset real | Quatro dashboards e quatro embeds provisionados; oito views consultadas pelo leitor configurado; gabarito de 48 atendimentos confirmado |
| Incorporação pelo frontend | Endpoint autenticado emitiu token de convidado, ID e domínio |
| n8n 3.5.6 real | Workflows importados/publicados; webhooks de orientação e conversa responderam ao verificador |
| Bootstrap n8n em base vazia | Segundo banco/volume isolados: montagem automática dos seis workflows, healthcheck e dois webhooks aprovados |
| Scripts | Gerador de Compose, sintaxe PowerShell, `bash -n` do deploy e sintaxe do ensaio Node verificados |

O primeiro ensaio completo sob carga simultânea de builds teve timeout de um hook unitário. O validador local limita workers a dois e a repetição integral passou. Não houve aumento do timeout ou alteração da asserção para encobrir a falha. Os logs de falhas simuladas de e-mail/conversa nas suítes são esperados; o resultado agregado acima distingue testes aprovados e falhas esperadas.

Os webhooks reais comprovam a montagem e as entradas de orientação/conversa. O ciclo operacional com itens foi comprovado pelo ensaio de API e pelo worker, sem enviar mensagens pela Meta. Isso não equivale a homologar todos os caminhos dos workflows pelo WhatsApp.

Ambiente: Windows/PowerShell, Node 24.11.1 no host, Python 3.11 em ambiente virtual; imagens Node 24.24.0, Python 3.14.11, PostgreSQL 17.12 com pgvector, Redis, Mailpit e Superset 6.1.0. O aviso de detecção de módulo do Node nos três testes do frontend não é um aviso do ESLint nem uma falha de teste.

## Reproduzir os checks

Da raiz, com Node/Python e Docker disponíveis:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File docker/validar-entrega.ps1 -Instalar
```

`-Instalar` executa instalações a partir dos arquivos de dependências. Sem a opção, reutiliza as instalações locais; cria o ambiente virtual Python se necessário. `-ManterInfra` conserva PostgreSQL/Redis/SMTP para investigação. O padrão encerra somente o projeto `kev-delivery-tests`, sem remover volumes de outros projetos. Portas de teste: 15434, 16384, 11025 e 18025; não apontar essas variáveis para produção.

Os testes Python são `unittest`; não precisam de `pytest`. A imagem CI monta a pasta de testes somente durante a execução.

## Reproduzir o ensaio em containers

`python docker/preparar_homologacao.py` gera `backend/.tmp/entrega/smoke.env` e `compose.json` a partir de `.env.example`, sem ler o `.env` pessoal. Usa credenciais sintéticas persistidas nessa pasta ignorada pelo Git, volumes/redes do projeto `kev-delivery-smoke` e portas próprias. Os embeddings são respondidos por `embedding-falso`, sem porta publicada e sem chamada a IA externa.

```powershell
python docker/preparar_homologacao.py
docker compose -p kev-delivery-smoke -f backend/.tmp/entrega/compose.json --profile superset --profile email-local build
docker compose -p kev-delivery-smoke -f backend/.tmp/entrega/compose.json up -d --wait postgres redis-1 redis-2 mailpit
```

Em banco novo, aplicar os arquivos `backend/prisma/migrations/*/migration.sql` em ordem de nome via `psql -X -U postgres -d ficdev_app -v ON_ERROR_STOP=1` dentro do container `postgres`. Cada arquivo abre sua transação. Esse procedimento reproduz a aplicação direta de SQL do deploy; não cria histórico do Prisma. Para bancos administrados pelo Prisma, seguir `prisma migrate deploy` do README. Não reaplicar migrations não idempotentes em banco já populado.

Depois das migrations:

```powershell
docker compose -p kev-delivery-smoke -f backend/.tmp/entrega/compose.json run --rm --no-deps backend-seed
docker compose -p kev-delivery-smoke -f backend/.tmp/entrega/compose.json --profile superset run --rm superset-db-init analitico
docker compose -p kev-delivery-smoke -f backend/.tmp/entrega/compose.json --profile superset --profile email-local up -d --no-build --wait
$OutputEncoding = New-Object System.Text.UTF8Encoding
Get-Content backend/test/entrega.runtime.mjs -Raw -Encoding utf8 | docker compose -p kev-delivery-smoke -f backend/.tmp/entrega/compose.json exec -T -e VALIDAR_ENTREGA_LOCAL=1 backend-node node --input-type=module
Get-Content backend-python/tests/persistencia_runtime.py -Raw -Encoding utf8 | docker compose -p kev-delivery-smoke -f backend/.tmp/entrega/compose.json exec -T -e VALIDAR_ENTREGA_LOCAL=1 backend-python python -
Get-Content docker/superset/validar_paineis.py -Raw -Encoding utf8 | docker compose -p kev-delivery-smoke -f backend/.tmp/entrega/compose.json exec -T superset python -
```

O ensaio cria apenas dados fictícios e modifica o índice do documento de homologação. Executar exclusivamente nesse projeto descartável. Os três scripts de fixture/ensaio são explícitos; não participam da descoberta unitária normal.

Portas: frontend 13000, API 13001, Python 18000, PostgreSQL 15435, Redis 16385, n8n 15678, Superset 18088 e Mailpit 28025/21025. Nesta máquina, o engine deixou de anexar redes previstas na primeira criação de alguns containers; recriação e reconexão aos vínculos ausentes da API/n8n resolveram o problema, sem alterar a segmentação de produção.

O registry `docker.n8n.io` falhou por DNS. A mesma versão 3.5.6 foi obtida pelo Docker Hub oficial; `--dockerhub-n8n` no gerador permite essa alternativa sem trocar a versão do Compose de produção.

Para conferir os webhooks na stack: `docker compose -p kev-delivery-smoke -f backend/.tmp/entrega/compose.json exec -T n8n node /setup/setup.cjs verificar`.

Para encerrar a homologação, usar `docker compose -p kev-delivery-smoke -f backend/.tmp/entrega/compose.json --profile superset --profile email-local down`. Os volumes ficam preservados para investigação.

Ao final desta rodada os containers temporários foram parados, com volumes e configuração local preservados. O segundo banco de prova do bootstrap chama-se `kev_n8n_bootstrap`, exclusivamente dentro do PostgreSQL de homologação. Esse ensaio utilizou as redes API e banco, evitando a falha de anexação de uma terceira rede observada no engine local; a instância principal permaneceu com a segmentação completa do Compose.

## Pendências de aceite

- Revisão de colega e aceite da equipe sobre o escopo reduzido frente ao PDF. Nenhum card do Trello foi consultado ou movido.
- Execução remota do Actions e conferência das regras de proteção de branch. O workflow foi atualizado localmente; isso não comprova que o repositório exige os checks no merge.
- QA M-13: duas frases ambíguas de acompanhamento ainda são interpretadas como novo pedido no chatbot; são as duas falhas esperadas preexistentes, preservadas e identificadas em `conversa.n8n.spec.ts`.
- Ensaio visual e por teclado no navegador, logout nas abas e WhatsApp/Meta reais. Os testes HTTP não substituem esse aceite.
- Homologação institucional de fontes, provedor real de embeddings, retenção e emissão de eventos de todas as etapas externas pelo n8n. O ensaio usa fontes/dados e embeddings fictícios.
- Publicação em VPS não executada. A sequência de commits deve passar pelo CI e pela revisão antes de ser apresentada como release concluída.
