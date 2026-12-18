# Deploy da branch develop em uma VPS

O GitHub Actions valida o Compose, roda os testes do NestJS e constrói as três imagens da aplicação a cada push em `develop`. Com a VPS configurada, o runner envia o código do commit por SSH e as imagens são construídas no runner e enviadas à VPS, que só sobe a stack (sem build). Quando um commit mais recente já está na branch, a execução antiga encerra antes de publicar.

O destino da pipeline é um ambiente Linux com Bash e Docker Engine. Na VPS Windows, identifique primeiro o sistema e a situação do WSL pelo PowerShell.

```powershell
Get-CimInstance Win32_OperatingSystem | Select-Object Caption, Version, BuildNumber, OSArchitecture
wsl --list --verbose
```

As imagens deste projeto são Linux. Para Windows Server, use uma VM ou VPS Linux. O WSL 2 é uma opção se o provedor disponibilizar virtualização aninhada e você puder manter a distribuição e o SSH acessíveis após reinicializações. O Docker Desktop tem suporte para versões cliente do Windows. [WSL no Windows Server](https://learn.microsoft.com/en-us/windows/wsl/install-on-server), [requisitos do Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/).

## Preparar o destino Linux

1. Instale o OpenSSH Server, o Docker Engine, o plugin Compose v2 e o Buildx. Em Ubuntu ou Debian, comece pelos pacotes do sistema e siga o guia correspondente para instalar os pacotes do Docker pelo repositório oficial. O script também usa Bash, GNU tar, os utilitários padrão do Linux e `flock` do pacote `util-linux`.

   ```sh
   sudo apt update
   sudo apt install -y openssh-server ca-certificates curl openssl util-linux
   sudo systemctl enable --now ssh
   ```

   [Docker Engine no Ubuntu](https://docs.docker.com/engine/install/ubuntu/), [Docker Engine no Debian](https://docs.docker.com/engine/install/debian/).

2. Use uma conta SSH dedicada ao deploy. A conta precisa executar Docker e Compose, pois o job faz a atualização sem interação. Em uma VPS de desenvolvimento dedicada com Docker tradicional, o grupo `docker` concede esse acesso e equivale a privilégios de root no host. Execute os testes abaixo conectado como o usuário do deploy. [Permissões do grupo docker](https://docs.docker.com/engine/install/linux-postinstall/).

   ```sh
   docker info --format '{{.ServerVersion}}'
   docker compose version
   docker buildx version
   ```

3. Crie `~/ficdev-develop` na VPS como o usuário de deploy. Transfira uma cópia do [.env.example](../.env.example) para esse diretório, copie para `.env` e preencha as chaves e senhas diretamente no servidor. Em uma instalação existente, preserve os valores e a chave de criptografia do n8n.

   ```sh
   install -d -m 700 "$HOME/ficdev-develop"
   cd "$HOME/ficdev-develop"
   cp -n .env.example .env
   chmod 600 .env
   ```

   O primeiro deploy gera `JWT_SECRET` e o guarda no `.env` da VPS se a variável estiver vazia ou ausente. Um segredo já configurado é preservado. A sessão do gestor dura `8h` por padrão. Defina `JWT_EXPIRES_IN` no `.env` para alterar essa duração.

   O projeto Compose fixo é `ficdev-develop`. Se a VPS já hospedar a aplicação manualmente sob outro nome de projeto, confira seus volumes e portas antes do primeiro deploy automático. Projetos diferentes usam volumes nomeados diferentes.

4. Autorize uma chave SSH dedicada. Adicione a chave pública ao `~/.ssh/authorized_keys` do usuário de deploy e armazene a chave privada no GitHub Actions. Confira a impressão digital da chave de host pelo console da VPS com `sudo ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`. Compare-a com a chave coletada antes de salvar a linha de `known_hosts`.

   ```sh
   ssh-keyscan -p 22 -t ed25519 HOST_DA_VPS > ficdev-vps.known_hosts
   ssh-keygen -lf ficdev-vps.known_hosts
   ```

   Use a porta SSH real se for diferente de 22. O destino precisa ser alcançável pelo runner hospedado no GitHub. Dentro de WSL 2, o destino SSH precisa alcançar o Linux onde o Docker está ativo.

A VPS recebe um arquivo do commit enviado pelo runner. O Git e as credenciais do repositório privado ficam no runner do GitHub. Node.js, Python, PostgreSQL e Redis são fornecidos pelas imagens.

## Configurar o GitHub Actions

Na seção **Settings → Secrets and variables → Actions**, cadastre os valores no repositório. O [GitHub CLI](https://cli.github.com/manual/gh_secret_set) também aceita os arquivos das chaves via entrada padrão.

| Tipo | Nome | Valor |
| --- | --- | --- |
| Secret | `DEV_VPS_SSH_KEY` | Chave privada dedicada e pronta para autenticação sem interação. |
| Secret | `DEV_VPS_KNOWN_HOSTS` | Linha da chave pública de host verificada, com o endereço e a porta usados no SSH. |
| Secret | `OPENAI_API_KEY` | Chave da OpenAI, sem o prefixo `DEV_`. Opcional: sem ela, a busca no acervo responde 503 e a dúvida usa a base anterior. |
| Variable | `DEV_VPS_USER` | Usuário Linux da VPS. |
| Variable | `DEV_VPS_PORT` | Porta SSH, opcional. O padrão é 22. |
| Variable | `DEV_VPS_HOST` | IPv4 ou nome DNS do destino. Configure por último para habilitar o job de deploy. |

Preencha o host depois que o usuário, o `.env` e as chaves estiverem configurados. Até lá a pipeline executa somente a validação. Depois disso, o próximo push em `develop` aciona o deploy. O repositório recebe a chave de acesso à VPS. As senhas do banco, Redis e a chave do n8n ficam no `.env` da VPS. [Secrets do GitHub Actions](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets).

### Chave da OpenAI

O runner grava `OPENAI_API_KEY`, junto das variáveis do WhatsApp, em um arquivo que segue por SSH para a VPS. A chave vai pela entrada padrão, não em argumento de processo. Após um deploy confirmado, o arquivo fica em `~/ficdev-develop/.env.whatsapp`, com modo 600, e vale mais que o `.env`. O Compose recria `backend-node` e `backend-python` quando o valor muda. Se o deploy falhar, a versão anterior volta com o arquivo anterior.

Com o secret vazio ou ausente, o arquivo novo não leva a variável e vale o `OPENAI_API_KEY` do `.env` da VPS, que o deploy não altera. Apagar o secret, portanto, não remove uma chave escrita no `.env`.

## Acesso pelo túnel SSH

O Compose publica frontend e n8n apenas no loopback da VPS. Na máquina de trabalho, abra um túnel para cada porta.

```sh
ssh -N -L 3000:127.0.0.1:3000 -L 5678:127.0.0.1:5678 usuario@host-da-vps
```

Com o Superset habilitado, acrescente `-L 8088:127.0.0.1:8088` para os painéis de indicadores aparecerem nas páginas do sistema (veja [Painéis do Superset](#painéis-do-superset)).

Use `-p PORTA` se o SSH estiver em outra porta. Com as portas padrão, abra <http://localhost:3000> e <http://localhost:5678>. Em caso de conflito local, ajuste a porta do túnel. Para o n8n, mantenha a porta local do túnel igual a `N8N_PORT` da VPS para que o editor e os links configurados usem a mesma origem. Webhooks acessados pela internet exigem um endereço público e configuração adicional de HTTPS. Importe os fluxos de homologação pelo [guia do n8n](../n8n/README.md) se precisar habilitá-los na VPS.

## Imagens no GHCR (build no runner, pull na VPS)

A VPS tem 2 vCPU e 3,9 GB de RAM; `docker compose build` ali esgotou a memória. O envio por `docker save | ssh` também falhou: a imagem do Python tem 1,89 GB (542 MB comprimida) e a banda runner para VPS ficou em ~0,5 MB/s (backend-node levou 13 min, backend-python passou de 15 min). O fluxo atual usa o GitHub Container Registry, sem token novo:

1. Job `construir` (paralelo à validação): `docker buildx bake --push` das imagens `ghcr.io/<dono>/<repo>/<serviço>:<sha>` (tudo em minúsculas). O cache de camadas fica no próprio registro (`.../cache:<serviço>`, `mode=max`), então só muda o que mudou: apt, pip e o modelo Whisper vêm do cache quando `Dockerfile` e `requirements.txt` não mudam. O rótulo `org.opencontainers.image.source` liga o pacote ao repositório.
2. Job `implantar` (depende de `validar` e `construir`): pergunta à VPS quais imagens faltam (`docker image inspect`) e baixa só essas com `docker pull`. O `GITHUB_TOKEN` (`packages: read`) segue pela entrada padrão do SSH e a VPS usa um `DOCKER_CONFIG` temporário, apagado ao fim: nenhuma credencial fica no disco da VPS.
3. `deploy-vps.sh` recebe o prefixo, falha sem tocar na stack se faltar imagem, aplica migrations, roda `up -d --no-build --wait` e mantém o rollback.
4. Depois do sucesso, remove só imagens do projeto que não são da versão nova nem da anterior (prefixo novo e o legado `ficdev-develop/*`). Volumes nunca são removidos.

Na primeira execução com o GHCR, pacotes novos nascem privados e ligados ao repositório pelo rótulo; o `GITHUB_TOKEN` do repositório consegue ler. Se o pull falhar com `denied`, abra Packages do repositório e confira o acesso do repositório ao pacote (Manage Actions access).

Para incluir o Superset, defina a variável de repositório `DEV_COMPOSE_PROFILES=superset` (igual ao `COMPOSE_PROFILES` do `.env` da VPS).

Estimativas de tempo: primeiro deploy, build sem cache ~6 min no runner mais push das camadas e pull na VPS de alguns minutos; deploys seguintes só de código, com cache: validação ~3 min (em paralelo ao build), build 1 a 2 min, pull de poucas camadas (as pesadas ficam em cache), subida ~1 min.

Memória do Python: limite de 1 GB no Compose e Whisper `base` por padrão (`WHISPER_MODELO`, argumento de build). Áudio ou vídeo que estoura memória ou tempo fica como evidência para o gestor. Só uma tarefa pesada roda por vez.

Recomendação (não aplicada): criar 2 GB de swap na VPS (`fallocate -l 2G /swapfile; chmod 600 /swapfile; mkswap /swapfile; swapon /swapfile` e uma linha em `/etc/fstab`).

## Operação

O deploy não constrói nada na VPS. Veja a seção seguinte. Ele confere se as imagens chegaram antes de atualizar os contêineres. Com o PostgreSQL disponível, aplica, antes de iniciar a nova aplicação e o seed, as migrations de `backend/prisma/migrations` cujos objetos ainda não existem. A lista está no `deploy-vps.sh`: toda migration nova precisa ser acrescentada ali. Uma falha de migration impede a troca da aplicação. O diretório `current` passa a apontar para a nova versão só depois dos healthchecks. Se a nova versão falhar, o script tenta reaplicar a última versão saudável com as imagens construídas na publicação anterior. Os volumes e o `.env` são compartilhados entre as versões. Uma atualização pode reiniciar serviços. Migrations e recuperação de dados exigem um plano de backup próprio.

Para conferir o estado na VPS, rode como o usuário de deploy:

```sh
cd "$HOME/ficdev-develop/current"
docker compose -p ficdev-develop --env-file "$HOME/ficdev-develop/.env" -f compose.yaml -f compose.deploy.yaml ps
```

O script guarda as versões e as imagens locais para permitir recuperação. Acompanhe espaço em disco e inclua os volumes e o `.env` no backup. [Operação e restauração da stack](../README.md#operação-backup-e-restauração).

O script de deploy usa Python 3 para ler o Compose resolvido e marcar todas as imagens locais do release.

## Painéis do Superset

O Superset é opcional, mas sem ele as páginas Painel, Solicitações, Manifestações e Informativos mostram o aviso "O painel de indicadores não está configurado neste ambiente". Os painéis aparecem em iframe: o navegador de quem usa o sistema carrega o Superset diretamente, então ele precisa estar acessível pelo mesmo caminho que o frontend.

### 1. Variáveis no `.env` da VPS

Gere cada senha com `openssl rand -hex 32` e use valores diferentes.

| Variável | Uso |
| --- | --- |
| `COMPOSE_PROFILES=superset` | Liga os serviços do Superset no Compose. |
| `SUPERSET_DB_PASSWORD` | Base de metadados do Superset (`ficdev_superset`). |
| `SUPERSET_SECRET_KEY` | Chave da aplicação Superset, com pelo menos 32 caracteres. |
| `SUPERSET_ADMIN_PASSWORD` | Usuário `admin` do Superset. |
| `SUPERSET_READER_DB_PASSWORD` | Login `ficdev_superset_reader`, que só lê as views do schema `analitico`. |
| `SUPERSET_GUEST_TOKEN_SECRET` | Assina os tokens de convidado dos painéis incorporados. Sem ela o Superset não sobe. |
| `SUPERSET_SERVICE_PASSWORD` | Usuário `painel_servico`, que o frontend usa só para pedir tokens de convidado. |
| `SUPERSET_PUBLIC_URL` | Endereço do Superset visto pelo navegador. Padrão `http://localhost:8088`. |
| `SUPERSET_EMBED_ORIGINS` | Endereço do frontend visto pelo navegador, autorizado a mostrar os painéis. Padrão `http://localhost:3000`. Separe vários por vírgula. |

### 2. Endereço do Superset

O Compose publica o Superset só no loopback da VPS (`127.0.0.1:8088`), como o frontend. Use o mesmo caminho do frontend:

- **Pelo túnel SSH:** acrescente `-L 8088:127.0.0.1:8088` ao túnel da seção anterior. Os padrões de `SUPERSET_PUBLIC_URL` e `SUPERSET_EMBED_ORIGINS` já servem.
- **Por endereço público:** um proxy HTTPS da VPS, configurado fora do repositório, publica o frontend na porta 443 e o Superset na 8443, com certificado Let's Encrypt. Exemplo de configuração do `.env`:

  ```env
  SUPERSET_PUBLIC_URL=https://saude-integrada.example:8443
  SUPERSET_EMBED_ORIGINS=https://saude-integrada.example
  ```

  No exemplo, o sistema fica em `https://saude-integrada.example` e o Superset em `https://saude-integrada.example:8443`.

O Superset só aceita aparecer em iframe dentro das origens de `SUPERSET_EMBED_ORIGINS`, e a origem inclui protocolo e porta. Uma origem como `http://saude-integrada.example:1234` precisa de autorização adicional para exibir os painéis. Se o endereço do frontend mudar, atualize a variável e reinicie o serviço `superset`.

O workflow de deploy (`.github/workflows/deploy-develop.yml`) não repassa as variáveis `SUPERSET_*`: elas ficam só no `.env` da VPS.

### 3. Primeira subida

Com as variáveis preenchidas e o deploy já tendo aplicado as migrations (incluindo `analitico_superset`), rode uma vez, como o usuário de deploy:

```sh
cd "$HOME/ficdev-develop/current"
compose="docker compose -p ficdev-develop --env-file $HOME/ficdev-develop/.env -f compose.yaml -f compose.deploy.yaml"
$compose --profile superset run --rm superset-db-init analitico
$compose up -d --wait
```

A primeira linha cria o login de leitura e dá acesso só às views do painel. A segunda sobe o Superset. O serviço `superset-init` importa os painéis de `docker/superset/paineis/`, grava a senha da conexão analítica e roda `docker/superset/provisionar_painel.py`. Repita a primeira linha só ao trocar `SUPERSET_READER_DB_PASSWORD`. Os deploys seguintes reaplicam o restante sozinhos.

Para conferir, veja o fim do log da inicialização. Devem aparecer quatro linhas `painel simt-...: incorporação` e a confirmação do usuário `painel_servico`:

```sh
$compose logs superset-init | tail -15
```

O Superset consome cerca de 1 GB de memória a mais. Confira a folga da VPS antes de habilitá-lo.

### Problemas comuns

| O que aparece na página | Causa provável |
| --- | --- |
| "O painel de indicadores não está configurado neste ambiente" | Faltam `SUPERSET_SERVICE_PASSWORD` ou o perfil `superset` no `.env`. |
| "Não foi possível acessar o painel de indicadores" | O usuário `painel_servico` não existe ou a senha mudou. Confira o log do `superset-init`. |
| Quadro do painel em branco | O navegador não alcança `SUPERSET_PUBLIC_URL`, ou o endereço do frontend não está em `SUPERSET_EMBED_ORIGINS`. |
| Quadro com "não permite que a página seja exibida" | O sistema foi aberto por uma origem fora de `SUPERSET_EMBED_ORIGINS`, por exemplo `http://saude-integrada.example:1234`. Use `https://saude-integrada.example`. |
| "Sessão inválida. Entre de novo." | A sessão do gestor expirou. Entre de novo no sistema. |

Para criar gráficos novos, use a fonte e os datasets descritos no [guia do KEV-12](superset-kev-12.md) e exporte os painéis para `docker/superset/paineis/`, conforme o README.

## Chat web em Streamlit (`/chat/`)

O chat de `/atendimento/conversa` é um serviço Streamlit (`chat-streamlit` no `compose.yaml`, imagem própria, limite de 400 MB e 0,5 CPU). O Next.js repassa `/chat/` (inclusive o websocket `/chat/_stcore/stream`) a ele pela rede interna, então **não é preciso uma regra nova de rota no proxy HTTPS da VPS**, que continua apontando o host inteiro para o frontend (porta 3000). O proxy precisa, porém, de três coisas no host do portal:

1. **Websocket.** Repassar `Upgrade` e `Connection` e não cortar conexão ociosa antes de 10 minutos. Exemplo para nginx:

   ```nginx
   map $http_upgrade $connection_upgrade { default upgrade; '' close; }

   server {
       # ...certificado e server_name do portal...
       location / {
           proxy_pass http://127.0.0.1:3000;
           proxy_http_version 1.1;
           proxy_set_header Host $host;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection $connection_upgrade;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $remote_addr;
           proxy_set_header X-Forwarded-Proto $scheme;
           proxy_read_timeout 900s;
           proxy_send_timeout 900s;
           client_max_body_size 55m;
       }
   }
   ```

   Em Caddy, `reverse_proxy 127.0.0.1:3000` já repassa websocket; falta só `header_up X-Real-IP {remote_host}` e o limite de corpo (`request_body { max_size 55MB }`).
2. **IP real.** `X-Real-IP` com o IP da conexão, **sobrescrevendo** o que o cliente mandar (o exemplo acima faz isso). Sem ele, o backend vê o IP do contêiner e o limite por IP vale para todos juntos. O proxy não pode apenas acrescentar a `X-Forwarded-For`: o cliente poderia forjar o primeiro valor. O backend registra um aviso nos logs na primeira mensagem do chat web que chega sem `X-Cidadao-IP` (`IpCidadao`); procure por ele ao subir a stack.
3. **Upload de anexo.** O teto do chat é 50 MB: `client_max_body_size` (nginx) ou equivalente precisa deixar passar pelo menos 55 MB.

O proxy não deve acrescentar `X-Frame-Options: DENY` nem `Content-Security-Policy` próprios às rotas `/chat/` (o Streamlit já envia `frame-ancestors 'self'`).

Variáveis novas no `.env`: nenhuma obrigatória. O serviço usa `CHATBOT_API_TOKEN`, que já existe. `CHAT_PORT` (padrão 8501) publica o Streamlit só em `127.0.0.1`, para abrir direto por túnel SSH em `http://localhost:8501/chat/`.

Se o Streamlit estiver parado, `/atendimento/conversa` mostra um aviso e o restante do portal segue normal. Se estourar a memória, só ele reinicia.

Cookie do Streamlit no navegador: apenas `_streamlit_xsrf` (`Path=/`, `SameSite=Lax`, primeiro contexto, sem rastreador). O histórico fica no `localStorage` (`atendimento:conversa`).

### Memória e capacidade do chat (F-51)

- **Limites no Compose:** `mem_limit: 400m` com `memswap_limit: 400m` (sem swap), `pids_limit: 200` e `cpus: 0.5`. Estourou a memória, o kernel encerra só o contêiner `chat-streamlit` e o `restart: unless-stopped` o recria; backend, n8n e o resto da stack seguem. Quem estiver no chat perde a sessão do servidor, mas o histórico fica no navegador e a coleta no Redis.
- **Recursos desligados** (`chat-streamlit/.streamlit/config.toml` e `Dockerfile`): estatísticas de uso, observador de arquivos, `runOnSave`, erro detalhado e log abaixo de `warning`. A imagem só instala `streamlit` e `requests` (o pacote já traz `pyarrow`, `pandas` e `numpy` como dependências; não dá para tirá-los).
- **Teste de carga leve:** com o serviço no ar, rode `python chat-streamlit/tests/carga.py --pid <PID do processo do Streamlit> --url http://127.0.0.1:8501 --sessoes 10 --upload-mb 49`. O script abre N websockets (como N abas), dispara o script de cada uma, envia um arquivo pelo endpoint de upload e imprime a memória residente (RSS) do processo. Dentro do contêiner, o PID é o do `python servidor.py` (`docker top`). Acompanhe também `docker stats chat-streamlit`.
- **Medição de referência** (processo local, Python 3.14, Streamlit 1.52.2, sem Docker): ver a seção "Parte 7" em [implementacao.md](implementacao.md). Resumo: cerca de 95 MB em repouso, sem crescimento visível com 10 sessões abertas, e cerca de +45 MB por upload de 49 MB que fica retido até a sessão do servidor ser descartada. Repita a medição no contêiner da VPS antes da homologação; se passar de ~300 MB com 10 conversas, reduza `maxUploadSize` ou suba o limite com cuidado (a VPS tem ~1,4 GB livres).
- **Proxy:** `client_max_body_size` de 55 MB (nginx) deixa passar o teto de 50 MB; um corpo maior é recusado pelo proxy e, depois dele, pelo `maxUploadSize` do Streamlit e pelo backend.

## Chaves do CPF (`CPF_CHAVE` e `CPF_HMAC_CHAVE`)

O CPF do titular é gravado cifrado (AES-256-GCM, com `CPF_CHAVE`) e buscado por hash HMAC (`CPF_HMAC_CHAVE`). Em produção o backend não sobe sem as duas chaves.

- **Geração automática.** `docker/deploy-vps.sh` gera as duas na VPS, uma única vez, com `openssl rand -hex 32` (64 caracteres hexadecimais cada), e as grava em `~/ficdev-develop/.env`, no mesmo laço que já cuida de `JWT_SECRET`, `CHATBOT_API_TOKEN` e `WA_N8N_HEADER_KEY`. Se a variável já existir no `.env`, nada é sobrescrito. O valor nunca é impresso no log. `CPF_CHAVE_VERSAO` é opcional (padrão `1`).
- **Faça backup das chaves.** Perder ou trocar `CPF_CHAVE` torna **irrecuperáveis** os CPFs já gravados: eles continuam no banco, mas não podem mais ser decifrados. Trocar `CPF_HMAC_CHAVE` impede encontrar os titulares já gravados pelo CPF. Guarde uma cópia das duas fora da VPS (cofre de segredos), como as demais chaves do `.env`, e inclua o `.env` no backup junto com o banco.
- **As duas devem ser diferentes.** O backend recusa valores iguais. Não reaproveite uma chave na outra nem em outro segredo.
- **Rotação.** Só com `CPF_CHAVE_VERSAO` nova e recifragem planejada; não edite as chaves à mão em uma VPS que já tenha CPFs gravados.
