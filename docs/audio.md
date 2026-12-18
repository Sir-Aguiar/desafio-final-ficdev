# Áudio no chatbot (WhatsApp e chat web)

O áudio vira mensagem de texto e segue o mesmo fluxo do texto digitado. A resposta mostra o que foi entendido ("Entendi seu áudio: ...") para o cidadão corrigir.

## Limites e formatos
- Até 5 minutos e 50 MB. Formatos: ogg/opus, mp3, m4a, webm, wav. O tipo é conferido pelo conteúdo (cabeçalho), não pelo nome.
- Duração desconhecida (ffprobe sem valor) é recusada no áudio e no vídeo, e vídeo sem resposta do backend-python também (falha fechada, QA-P8-02).
- Duração conferida na entrada pelo backend-python (`POST /audio/duracao` e `/audio/transcrever`, `ffprobe`). Vídeo anexado também é recusado acima de 5 minutos (`POST /midia/duracao`, F-49).
- Teto de 25 MB no caminho da OpenAI (limite do provedor): acima disso o aviso pede um áudio menor.
- No máximo 4 transcrições simultâneas no backend e 4 no Python; acima disso: "Estou com muitos áudios agora".

## Triagem local primeiro
Todo áudio é transcrito antes pelo Whisper local. Com o texto: (a) relato de denúncia (`pareceDenuncia`) fica local e nunca vai à OpenAI, em qualquer passo; vira evidência se a conversa for (ou virar) denúncia; (b) pedido de denúncia só com a frase de pedido ("quero fazer uma denúncia", `pedidoDeDenuncia`, ancorada: qualquer complemento como "contra", "sobre" ou nome de pessoa vira relato) segue com o texto local, abre a coleta e não vira evidência (a OpenAI poderia ouvi-lo, mas o texto local já basta, então ninguém é enviado); os áudios seguintes já seguem as regras de denúncia; (c) demais: tabela abaixo. O segundo passo (OpenAI) só existe no passo de dúvida e só quando o texto local parece pergunta sobre serviços (`consultaAdministrativa`, vocabulário administrativo): relato sem palavra-chave ("o médico me xingou") não passa nesse filtro e fica local (QA-A-02). Serve para melhorar acentos e termos; se falhar, vale o texto local. Custo: transcrever duas vezes só nesse caso.

## Qual motor transcreve
| Contexto da conversa | Motor | O áudio sai da infraestrutura? |
| --- | --- | --- |
| Denúncia em andamento | Whisper local (backend-python) | Não. Fica guardado como evidência. |
| Qualquer passo que não seja o de dúvida (menu, protocolo, coleta, primeira mensagem, "algo mais") | Whisper local | Não. Apagado depois de lido, salvo denúncia. |
| Passo de dúvida (assunto já escolhido, fora de denúncia e de solicitação) | OpenAI (`OPENAI_TRANSCRICAO_MODELO`) | Sim, só o áudio, para transcrever. Apagado depois. |

Menu, protocolo, coleta de nome e telefone e qualquer outro passo usam o Whisper local, porque o áudio ainda não passou por filtro de denúncia ou de dado pessoal (QA-P8-01). Denúncia falada no passo de dúvida não vai à OpenAI: a triagem local a retém (QA-P8-05).

Decisão em `motorDeAudio` (`conversa.service.ts`). Nunca nome, telefone ou protocolo vão junto.

## Registro e privacidade
- Uso da OpenAI em `operacao."UsoOpenAi"` (workflow `CHAT_AUDIO`, etapa `transcrever-audio`): modelo, tokens, custo, duração e sucesso. Sem áudio, sem texto, sem telefone, sem sessão. Logs só com o nome do erro.
- Aviso ao cidadão: `TEXTO_ANEXOS` (ciência da solicitação, WhatsApp e web, igual no WF-06), ciência da denúncia (`CIENCIA_DENUNCIA`) e `AVISO_AUDIO` na tela do Streamlit. Dizem que em denúncia o áudio nunca vai à OpenAI e que nos outros assuntos vai e é apagado.
- Em denúncia, fotos e vídeos continuam recusados; só o áudio é aceito (como evidência, com o texto lido).

## Variáveis (`.env.example`, `compose.yaml`)
`OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_TRANSCRICAO_MODELO` (padrão `gpt-4o-mini-transcribe`), `OPENAI_TRANSCRICAO_PRECO_ENTRADA` e `_SAIDA` (USD por milhão de tokens), `PYTHON_API_URL`, `CHATBOT_API_TOKEN`. Sem chave da OpenAI o áudio fora de denúncia responde que não foi entendido.

## Pontos de entrada
- WhatsApp: `whatsapp.controller.ts` (`audio`/`voice`) baixa da Meta e chama `AudioService.atender`.
- Web: `POST /chatbot/web/audio?sessao&mensagem` (corpo cru, 50 MB). Streamlit: `st.audio_input` (gravar) e anexo de áudio no `st.chat_input` usam esse endpoint.
- Avisos de falha em `AVISOS_AUDIO` (tipo, longo, grande, ocupado, tempo, disco, falhou, vazio); a conversa repete a pergunta atual.

## Testar
Unitários: `audio.service.spec.ts`, `transcricao.service.spec.ts`, `web.controller.spec.ts`, `whatsapp.controller.spec.ts`, `conversa.n8n.spec.ts`, `backend-python/tests/test_audio.py`, `chat-streamlit/tests`. Manual (com OpenAI real, homologação): enviar um áudio curto ("quero tirar uma dúvida") no menu e conferir `UsoOpenAi`; depois iniciar denúncia, enviar áudio e conferir que não há nova linha de uso e que o anexo ficou como evidência.
