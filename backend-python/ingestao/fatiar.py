TAMANHO = 1800
SOBREPOSICAO = 200


def fatiar(texto: str, tamanho: int = TAMANHO, sobreposicao: int = SOBREPOSICAO) -> list[str]:
    texto = texto.strip()
    if not texto:
        return []
    if len(texto) <= tamanho:
        return [texto]

    fatias: list[str] = []
    inicio = 0
    while inicio < len(texto):
        fim = min(inicio + tamanho, len(texto))
        if fim < len(texto):
            quebra = texto.rfind("\n", inicio + tamanho // 2, fim)
            if quebra == -1:
                quebra = texto.rfind(" ", inicio + tamanho // 2, fim)
            if quebra != -1:
                fim = quebra
        fatia = texto[inicio:fim].strip()
        if fatia:
            fatias.append(fatia)
        if fim >= len(texto):
            break
        proximo = max(fim - sobreposicao, inicio + 1)
        if proximo <= inicio:
            proximo = fim
        inicio = proximo
    return fatias
