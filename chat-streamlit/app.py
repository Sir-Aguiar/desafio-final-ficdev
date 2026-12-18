"""Chat web do cidadão (Streamlit). É só tela: toda regra fica no backend NestJS e no n8n."""

import streamlit as st

import armazenamento
import cliente
import logica

AVISO_INICIAL = (
    "Converse com suas palavras, como no WhatsApp. Sou um assistente virtual em protótipo: use somente dados "
    "fictícios. Para entender mensagens curtas que não reconheço, uso um serviço externo de IA (OpenAI): ele "
    "recebe só esse texto, sem e-mails nem números longos. Perguntas sobre serviços também vão a ele, com trechos "
    "de documentos públicos. Para fazer uma denúncia, diga \"denúncia\": aí o relato não vai à IA. Em emergência, "
    "ligue 192 (saúde) ou 190 (polícia). O CPF só é pedido em solicitações e manifestações identificadas, nunca "
    "em denúncia; ele não vai à IA, fica cifrado e aparece aqui só mascarado. Envie \"menu\" para ver as opções."
)
AVISO_AUDIO = (
    "Áudio (até 5 minutos): um programa local o lê primeiro. Relato de denúncia, em qualquer momento da conversa, "
    "nunca vai à OpenAI (se a conversa virar denúncia, o áudio fica guardado como evidência). Só uma pergunta sobre serviços pode ter o áudio enviado "
    "à OpenAI para virar texto, e ele é apagado depois."
)
AVISO_GUARDA = (
    "A conversa fica guardada neste navegador por até 15 minutos depois que você fechar a aba. "
    "\"Apagar esta conversa\" remove tudo. Para acompanhar, envie \"consultar\" e o protocolo."
)
AVISO_SEM_GUARDA = "Este navegador não permite guardar a conversa: ela não volta se você recarregar a página."
ENCERRADO = (
    "Encerrei o atendimento por falta de resposta. Os dados não confirmados foram apagados; "
    "o que já foi registrado continua."
)
MINUTA_INDISPONIVEL = "A minuta não está mais disponível. Guarde o protocolo informado."

st.set_page_config(page_title="Conversa", layout="centered", initial_sidebar_state="collapsed")
estado = st.session_state


def recomecar(mensagens: list[dict] | None = None, sid: str | None = None) -> None:
    estado.sid = sid or logica.nova_sessao()
    estado.mensagens = mensagens or []
    estado.pendente = None


def abrir(lido: dict) -> None:
    """Primeira execução desta aba: retoma o histórico guardado no navegador, se ainda vale."""
    estado.guarda_bloqueada = lido.get("bloqueado") is True
    guardado = logica.historico_valido(lido.get("dado"))
    if not guardado:
        return recomecar()
    sid, mensagens = guardado
    if lido["dado"].get("ocioso_ms", 0) > logica.INATIVIDADE_MS:
        # A coleta não confirmada já foi descartada no servidor (10 min): mostra o histórico e recomeça.
        recomecar(mensagens + [{"a": "r", "t": ENCERRADO, "m": False}])
    else:
        recomecar(mensagens, sid)


def acrescentar(autor: str, texto: str, minuta: bool = False) -> None:
    estado.mensagens.append({"a": autor, "t": texto, "m": minuta})


def mostrar(autor: str, texto: str) -> None:
    with st.chat_message("user" if autor == "c" else "assistant"):
        st.markdown(logica.exibivel(texto))


def ip_atual() -> str | None:
    try:
        return logica.ip_do_cidadao(st.context.headers)
    except Exception:  # sem contexto de requisição (testes): vale o IP do contêiner
        return None


def minuta_da_sessao() -> bytes | None:
    cache = estado.setdefault("minutas", {})
    if estado.sid not in cache:
        cache[estado.sid] = cliente.minuta(estado.sid)
    return cache[estado.sid]


def enviar_texto(texto: str) -> bool:
    pendente = estado.pendente
    if pendente and pendente["texto"] == texto:
        # Reenvio de uma tentativa que falhou: mesmo `mensagem`, o servidor não duplica.
        mensagem = pendente["id"]
    else:
        mensagem = logica.nova_sessao()
        # O CPF digitado nunca entra no histórico, no eco nem no localStorage: só a versão mascarada.
        acrescentar("c", logica.mascarar_cpf(texto))
        mostrar("c", logica.mascarar_cpf(texto))
    estado.pendente = {"id": mensagem, "texto": texto}
    with st.chat_message("assistant"):
        with st.spinner("Digitando..."):
            try:
                resposta = cliente.enviar(estado.sid, mensagem, texto, ip_atual())
            except cliente.Falha as falha:
                if not falha.reenviar:
                    estado.pendente = None
                st.error(falha.mensagem)
                return False
    estado.pendente = None
    acrescentar("r", logica.mascarar_cpf(resposta.texto), resposta.minuta and logica.tem_protocolo(resposta.texto))
    return True


def enviar_voz(arquivo) -> bool:
    """Áudio vira mensagem: mostra o que foi entendido para o cidadão corrigir se foi mal lido."""
    with st.chat_message("assistant"):
        with st.spinner("Lendo o áudio..."):
            try:
                texto, entendido, minuta = cliente.enviar_audio(
                    estado.sid, logica.nova_sessao(), arquivo.getvalue(), ip_atual()
                )
            except cliente.Falha as falha:
                st.error(falha.mensagem)
                return False
    if entendido:
        acrescentar("c", f"Áudio: “{logica.mascarar_cpf(entendido)}”")
    acrescentar("r", logica.mascarar_cpf(texto), minuta and logica.tem_protocolo(texto))
    return True


def enviar_arquivo(arquivo) -> bool:
    categoria = logica.categoria_do_anexo(arquivo.type)
    if not categoria:
        st.warning("Envie uma imagem, um áudio ou um vídeo.")
        return False
    if arquivo.size > logica.MAXIMO_ANEXO_BYTES:
        st.warning("O arquivo passa de 50 MB. Envie um menor.")
        return False
    if categoria == "AUDIO":
        return enviar_voz(arquivo)
    with st.chat_message("assistant"):
        with st.spinner("Enviando o arquivo..."):
            try:
                texto, aceito = cliente.enviar_anexo(
                    estado.sid, logica.nova_sessao(), categoria, arquivo.getvalue(), ip_atual()
                )
            except cliente.Falha as falha:
                st.error(falha.mensagem)
                return False
    if aceito:
        # No histórico guardado fica só a frase, nunca o arquivo.
        acrescentar("c", logica.ANEXO_ENVIADO)
    acrescentar("r", logica.mascarar_cpf(texto))
    return True


if "sid" not in estado:
    lido = armazenamento.ler()
    if lido is None:
        st.caption("Carregando a conversa...")
        st.stop()
    abrir(lido)

st.caption(AVISO_INICIAL)
st.caption(AVISO_SEM_GUARDA if estado.guarda_bloqueada else AVISO_GUARDA)
if st.button("Apagar esta conversa"):
    cliente.apagar(estado.sid)
    recomecar()
    estado.minutas = {}

for posicao, mensagem in enumerate(estado.mensagens):
    mostrar(mensagem["a"], mensagem["t"])
    if mensagem["m"]:
        pdf = minuta_da_sessao()
        if pdf:
            st.download_button("Baixar minuta", pdf, "minuta.pdf", "application/pdf", key=f"minuta_{posicao}")
        else:
            st.caption(MINUTA_INDISPONIVEL)

with st.expander("Gravar um áudio"):
    st.caption(AVISO_AUDIO)
    gravacao = st.audio_input("Fale sua mensagem", key=f"gravacao_{estado.get('gravacoes', 0)}")
    if gravacao is not None and gravacao.file_id != estado.get("gravacao_tentada"):
        # Uma tentativa por gravação, mesmo se falhar: a falha não se repete a cada interação.
        estado.gravacao_tentada = gravacao.file_id
        if enviar_voz(gravacao):
            # Troca a chave do widget: a gravação enviada não aparece mais.
            estado.gravacoes = estado.get("gravacoes", 0) + 1
            st.rerun()
        else:
            st.caption("Não foi enviado. Grave de novo ou escreva em texto.")

entrada = st.chat_input("Escreva sua mensagem", accept_file=True, file_type=logica.EXTENSOES)
if entrada:
    texto = (entrada.text or "").strip()
    if len(texto) > logica.MAXIMO_TEXTO:
        st.warning("A mensagem passa de 4000 caracteres. Resuma e envie de novo.")
        texto = ""
    mudou = [enviar_arquivo(arquivo) for arquivo in entrada.files or []]
    if texto:
        mudou.append(enviar_texto(texto))
    # Redesenha o histórico já com a resposta (e o botão da minuta); falhas ficam na tela.
    if mudou and all(mudou):
        st.rerun()

if not estado.guarda_bloqueada:
    armazenamento.gravar({"sid": estado.sid, "mensagens": estado.mensagens})
