// Conversa do chat web guardada só na aba (sessionStorage): some ao fechar a aba.
// O servidor guarda o estado da coleta; aqui fica só o que foi exibido.

export const INATIVIDADE_MS = 10 * 60 * 1000;
export const CHAVE = "atendimento:conversa";

export const ENCERRADO =
  "Encerrei o atendimento por falta de resposta. Os dados não confirmados foram apagados; o que já foi registrado continua.";

export type Mensagem = {
  id: string;
  autor: "cidadao" | "robo";
  texto: string;
  /** A solicitação foi registrada e a minuta pode ser baixada. */
  minuta?: boolean;
};

export type Guardado = {
  sessao: string;
  mensagens: Mensagem[];
  ultimaEm: number;
};

type Leitura = Pick<Storage, "getItem">;
type Escrita = Pick<Storage, "setItem" | "removeItem">;

function valido(valor: unknown): valor is Guardado {
  if (!valor || typeof valor !== "object") return false;
  const { sessao, mensagens, ultimaEm } = valor as Record<string, unknown>;
  return (
    typeof sessao === "string" &&
    typeof ultimaEm === "number" &&
    Array.isArray(mensagens) &&
    mensagens.every(
      (m) =>
        m &&
        typeof m.id === "string" &&
        typeof m.texto === "string" &&
        (m.autor === "cidadao" || m.autor === "robo"),
    )
  );
}

export function ler(storage: Leitura): Guardado | null {
  try {
    const valor: unknown = JSON.parse(storage.getItem(CHAVE) ?? "null");
    return valido(valor) ? valor : null;
  } catch {
    return null;
  }
}

export function gravar(storage: Escrita, guardado: Guardado) {
  try {
    storage.setItem(CHAVE, JSON.stringify(guardado));
  } catch {
    // Armazenamento cheio ou bloqueado: a conversa segue só em memória.
  }
}

export function limpar(storage: Escrita) {
  storage.removeItem(CHAVE);
}

/** Mais de 10 minutos sem resposta: a coleta não confirmada foi descartada. */
export function expirou(guardado: Pick<Guardado, "ultimaEm">, agora = Date.now()) {
  return agora - guardado.ultimaEm > INATIVIDADE_MS;
}
