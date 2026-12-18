# QA integração gestor v1 (branch integracao/gestor-v1, 6d727bd)

Data: 18/12/2026. Gravado em arquivo separado para não sobrescrever `docs/qa.md` (que tinha alterações locais não commitadas). O lead pode anexá-lo ao `docs/qa.md`.

**Aviso: veredito de funcionamento real SÓ na VPS** (WhatsApp, OpenAI, n8n e navegador reais). Tudo abaixo foi local: Postgres 17 + pgvector, Redis e Mailpit descartáveis (portas 35434, 35384, 35025/35825), OpenAI simulada (script local com embeddings constantes e pré-veredito sempre "viável"), n8n e Meta ausentes, dados fictícios. Contêineres e rede removidos ao final; nenhuma imagem nova; `chat-medicao` e `ficdev-rf05-qa-redis-1` intocados.

## Comandos

| Comando | Resultado |
|---|---|
| backend `tsc --noEmit` | ok |
| backend `npm run lint` | ok, sem avisos |
| backend `npm test` | 50 arquivos, 583 passaram, 2 expected fail |
| backend `npm run test:e2e` | 3 arquivos, 61 passaram |
| backend `test:integracao --no-file-parallelism` | 1ª execução 72/73: falhou `recuperacao-senha` "token expirado no limite" (linha 244, flaky de relógio); 2 reexecuções 73/73 |
| backend `test:integracao` (paralelo) | falha `entrega-whatsapp > fora da janela e sem canal` (reproduz a pendência) |
| frontend `tsc`, `eslint`, `next build` | ok |
| frontend `node --test` (Node 24 em contêiner) | 14 passaram |
| backend-python pytest (venv no scratchpad) | 60 passaram |
| chat-streamlit pytest | 31 passaram |
| `python -m unittest docker/test_deploy_master.py` | 11 ok |

## Isolamento de teste (flushdb)
Reproduzido: `test/recuperacao-senha.integration.ts:111` faz `flushdb()` no mesmo Redis db 14 que `entrega-whatsapp`; em paralelo apaga a janela da entrega e o teste falha. O CI (`deploy-develop.yml:75`) já usa `--no-file-parallelism`. Classificação: **Baixo** (só teste, mitigado no CI). Risco residual: `flushdb` apaga dados se alguém apontar o db para um Redis real. Correção sugerida: db/prefixo próprio por suíte.

## Fluxos ponta a ponta (API local)
Passaram:
- Chat web (contingência, n8n fora): menu, solicitação (5 cenários), manifestação, denúncia, consulta por protocolo, complemento, cancelar, apagar/estado, reenvio idempotente, 400 em texto vazio, maior que 4000 e sessão inválida, 403 sem token, limite de 30 por sessão, urgência (192/190, risco à vida 188/192, "urgência" solta) com "coleta interrompida", texto de coleta maior que 500.
- Anexos: recusado sem coleta, antes da ciência, em denúncia, arquivo não imagem e maior que 50 MB; imagem aceita no passo de texto. Áudio sem backend-python: falha fechada (não aceito).
- Pré-veredito: VIAVEL sem flag (fonte estadual); VIAVEL com flag motivo b (só nacional); NAO_VIAVEL motivos a e c; denúncia NAO_VIAVEL motivo f, local, sem chamada à OpenAI. Chamadas à OpenAI simulada inspecionadas: só cenário, dado, indicação e trechos (sem nome, telefone nem relato).
- Minuta: versões (IA v1, gestor, restaurar original), texto igual não cria versão, 409 versão antiga, 422 acima de 20.000 (20.000 exatos ok), 400 acima de 80.000/NUL/campo extra, 422 RF10 (e-mail, telefone, promessa, apto/inapto, nome, trecho do relato), auditoria `MINUTA_EDITADA_Vn`/`MINUTA_RESTAURADA_Vn`. XSS: script, on*, javascript:, iframe, svg, style, comentários, mXSS saem sanitizados; entidades ficam escapadas.
- Veredito: frase oposta, incompleta, vazia: 422; sem frase e veredito inválido: 400; NAO_VIAVEL sem justificativa 422; versão errada 409; "  CONFIRMO   APTIDAO " aceita; auditoria sem relato. Aprovar solicitação sem veredito confirmado, ou com resultado diferente do confirmado: 422. Complemento do cidadão apaga a confirmação e refaz o pré-veredito.
- Aprovação publica a versão; entrega: `SEM_CANAL`, `FORA_DA_JANELA`, e com canal sem credencial `CANAL_NAO_CONFIGURADO` com repetição e `FALHOU` em 3 tentativas; reinício do backend não cria nem reenvia. Painel sem JWT: 401; token do chatbot não abre o painel; listagem resiste a parâmetros hostis. Logs sem nome, telefone, relato nem segredos.
- `ENVIADA`: não testável localmente (URL da Meta fixa em `enviar-texto.ts`); coberto só pelo teste de integração (73 passam). Não verificado de ponta a ponta.
- Webhook do WhatsApp real e paridade web x WhatsApp: só por testes unitários (`whatsapp.controller.spec`, `conversa.*.spec`). Não verificado ao vivo. WF-06/OpenAI de conversa, Whisper e navegador: não verificados.

## Achados

### Alto
**A1. Pré-veredito quase sempre sai "documento ausente" para detalhe real.**
`pre-veredito.service.ts` busca no acervo com `rag.buscar({pergunta: rotulo + detalhe})`; `rag.service.ts` `recuperar` retorna `[]` se `buscaAdministrativa` (`ia/protecao-denuncia.ts:98`) falhar, e esta exige que toda palavra esteja numa lista fixa de vocabulário.
Reproduzir: solicitação "Consulta especializada" com detalhe "Cardiologia" (ou "Losartana", nome real de remédio), acervo estadual cadastrado; aguardar 30 s. Esperado: fonte estadual encontrada, VIAVEL sem flag. Obtido: `NAO_VIAVEL`, motivo a, "Documento necessário ausente do acervo", fontes vazias. Com "especialista" ou "insulina" (no vocabulário) funciona.
Mitigação existente: flag visível e decisão humana. Mas anula o valor da feature com dados reais. Correção sugerida: não filtrar por vocabulário a consulta ao acervo do pré-veredito (a pergunta não vai à OpenAI além do embedding mascarado) ou buscar só por rótulo do serviço.

### Médio
**M1. Contradição de requisito sobre o texto na consulta por protocolo.** `requisitos.md` RF-ST-13, CA-ST-15 e a decisão D-4: "só a situação, nenhum texto de resposta aprovada"; CA-04, C01-03 e F-24: mostra o texto aprovado. Código: mostra o texto da última versão aprovada, para qualquer sessão que tenha o protocolo. Reproduzir: aprovar item e `consultar MT-...` por outra sessão. Decidir e alinhar documento e código.
**M2. Limite por IP sem `X-Cidadao-IP`.** Sem o proxy sobrescrevendo X-Real-IP, todo o chat web divide 150 mensagens por 10 min; uma pessoa trava todos (exceto urgência). Reproduzido localmente (429 em mensagem e áudio). Depende da configuração do proxy da VPS: verificar lá.
**M3. Editar item publicado remove a resposta do cidadão.** Salvar minuta em item RESPONDIDO volta a "Em análise"; a consulta deixa de mostrar o texto, mesmo após o aviso WhatsApp. É o comportamento documentado, mas confunde o cidadão. Considerar aviso ao gestor na tela.

### Baixo
- B1. Isolamento de teste (flushdb), acima.
- B2. Teste flaky `recuperacao-senha` (expiraEm = clock_timestamp() comparado logo depois); falhou 1 de 3 execuções.
- B3. RF10 contornável por entidade HTML: `maria&#64;example.com` e `Maria&#32;Fictícia` são aceitos na minuta e na aprovação, e chegam ao cidadão como texto literal. Autor é o gestor; impacto baixo.
- B4. Versão antiga publicada e substituída continua com aviso pendente: duas versões (8 e 11) do mesmo protocolo tentaram aviso. Em caso de envio real, o cidadão poderia receber dois avisos.
- B5. Confirmar veredito antes de existir pré-veredito é permitido sem alerta.
- B6. Aprovar NAO_VIAVEL exige justificativa também em `/decisao`, além da já dada na confirmação (duplicada).
- B7. Minuta do gestor com paráfrase curta do relato de denúncia ("Houve cobrança de propina no posto") passa no RF10 (compara só trecho literal).
- B8. Aprovar manifestação sem veredito confirmado é aceito (consistente com RF-GP-33, que cobre só solicitação).
- B9. O número do cidadão fica no Redis por 30 dias (`chatbot:wa:janela:*`); conferir se o aviso de privacidade cobre.

Sem achado Crítico.

## Parecer: REPROVADO (condicional)
Há um problema Alto aberto (A1). Todas as suítes passam, as rotas novas exigem JWT, a confirmação, o 409/422, o limite de 20.000, a sanitização, a entrega, a idempotência e a denúncia sem IA funcionam no ambiente local. Com A1 corrigido (ou aceito formalmente pelo PO), e M1 decidido, o parecer passa a APROVADO para ir à VPS. Veredito de funcionamento real: somente na VPS.
