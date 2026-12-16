/** Redis em memória com o que a conversa usa. Não expira chaves. */
export function redisFalso() {
  const dados = new Map<string, string>();
  const conjuntos = new Map<string, Set<string>>();
  const prazos = new Map<string, number>();
  const client = {
    get: async (chave: string) => dados.get(chave) ?? null,
    set: async (chave: string, valor: string, ...op: unknown[]) => {
      if (op.includes('NX') && dados.has(chave)) return null;
      dados.set(chave, valor);
      return 'OK';
    },
    del: async (chave: string) => Number(dados.delete(chave)),
    eval: async (_: string, __: number, chave: string) =>
      Number(dados.delete(chave)),
    incr: async (chave: string) => {
      const total = Number(dados.get(chave) ?? 0) + 1;
      dados.set(chave, String(total));
      return total;
    },
    expire: async () => 1,
    smembers: async (chave: string) => [...(conjuntos.get(chave) ?? [])],
    sadd: async (chave: string, valor: string) => {
      conjuntos.set(chave, (conjuntos.get(chave) ?? new Set()).add(valor));
      return 1;
    },
    zadd: async (_: string, prazo: number, membro: string) => {
      prazos.set(membro, prazo);
      return 1;
    },
    zrem: async (_: string, membro: string) => Number(prazos.delete(membro)),
    zscore: async (_: string, membro: string) =>
      prazos.get(membro)?.toString() ?? null,
    zrangebyscore: async (_: string, min: number, max: number) =>
      [...prazos].filter(([, p]) => p >= min && p <= max).map(([m]) => m),
  };
  return { client, dados };
}
