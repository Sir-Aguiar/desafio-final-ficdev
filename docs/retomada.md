# Retomada (17/12/2026)

Branch: `feat/chat-streamlit`. Sem merge em develop, sem deploy.

## Estado
- F-43..F-50 entregues (commits anteriores). F-51 feita (limites do Streamlit, `chat-streamlit/tests/carga.py`, docs).
- **Áudio: EM ANDAMENTO, interrompido no meio.** Arquivos novos: `backend-python/audio.py`, `backend/src/infra/openai/transcricao.service.ts`, `backend/src/modules/chatbot/audio.service.ts` (+ specs). Alterados: `conversa.ts`, `conversa.service.ts`, `web.controller.ts`, `whatsapp.controller.ts`, `anexo.service.ts`, `env.schema.ts`, `compose.yaml`, `.env.example`. As specs dos arquivos alterados podem estar incompletas e os testes podem falhar. Não foram feitos: workflows n8n (WF-01/02/06), Streamlit (`st.audio_input`), `docs/audio.md`, `docs/decisoes.md`, aviso de privacidade.
- Integração não rodou (sem acesso ao Docker na máquina anterior).

## Decisões do áudio
- Transcrição LOCAL (Whisper do backend-python) só em denúncia: o áudio fica na infraestrutura, vira evidência e nada vai à OpenAI.
- Demais cenários: transcrição pela OpenAI (`OPENAI_TRANSCRICAO_*`), registrada em `UsoOpenAi` sem conteúdo. Contexto incerto: motor local.
- Limites: 5 min e 50 MB; ogg/opus, mp3, m4a, webm, wav. A checagem de 5 min na entrada ainda NÃO existe (F-49).

## Pendente
1. Terminar o áudio (backend, n8n JSON, Streamlit, testes, docs).
2. Rodar tsc, lint, unit, e2e, integração (Postgres/Redis descartáveis), front tsc/eslint/build.
3. qa-engineer valida Parte 7, áudio e RAG unificado, grava `docs/qa.md` (máx. 2 ciclos).
4. Homologação real (OpenAI + WhatsApp de teste); perguntar qual ambiente.
5. Só com "sim" explícito: push da feat/unifica-rag, merge em develop e deploy.
6. VPS: rodar master na porta principal e develop na 81, com o n8n de ambos expostos. Perguntas abertas: acesso SSH, restrição do n8n e estado da master. Memória da VPS é apertada (~1,4 GB livres).
7. Depois: `docs/plano-daniel.md` (RF08, RF07, PEAS, prompt-injection) e conferir `fix/urgencia-chat-web`.
