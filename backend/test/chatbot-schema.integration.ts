// QA-CPF-03: a CHECK `*_sem_cpf` do chatbot_hml no PostgreSQL real. Só dados fictícios.
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SCHEMA = readFileSync(
  new URL('../../n8n/schema.sql', import.meta.url),
  'utf8',
).replace(/^\\set .*$/m, '');
const banco = 'chatbotsql_' + randomBytes(6).toString('hex');
let admin: Client;
let db: Client;

const contemCpf = async (json: unknown) =>
  (
    await db.query<{ r: boolean }>(
      'SELECT chatbot_hml.contem_cpf($1::jsonb) AS r',
      [JSON.stringify(json)],
    )
  ).rows[0].r;
const gravar = (state: unknown) =>
  db.query(
    'INSERT INTO chatbot_hml.chat_sessions (session_id, state, revision) VALUES ($1, $2::jsonb, 1)',
    [randomUUID(), JSON.stringify(state)],
  );

describe('chatbot_hml.contem_cpf e CHECK *_sem_cpf (n8n/schema.sql)', () => {
  beforeAll(async () => {
    const url = process.env.TEST_POSTGRES_ADMIN_URL;
    if (!url) throw new Error('Informe TEST_POSTGRES_ADMIN_URL.');
    admin = new Client({ connectionString: url });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${banco}`);
    const alvo = new URL(url);
    alvo.pathname = '/' + banco;
    db = new Client({ connectionString: alvo.href });
    await db.connect();
    // Idempotente: aplicado duas vezes.
    await db.query(SCHEMA);
    await db.query(SCHEMA);
  });

  afterAll(async () => {
    await db?.end();
    await admin?.query(`DROP DATABASE IF EXISTS ${banco} WITH (FORCE)`);
    await admin?.end();
  });

  it('telefone de 11 dígitos com verificadores de CPF passa (QA-CPF-03)', async () => {
    expect(await contemCpf({ telefone: '65900000001' })).toBe(false);
    await expect(
      gravar({ conversa: { telefone: '65900000001' } }),
    ).resolves.toBeDefined();
    expect(await contemCpf({ n: 65900000001 })).toBe(false);
  });

  it('a chave cpf e o CPF com pontuação são recusados, em qualquer nível', async () => {
    expect(await contemCpf({ a: '529.982.247-25' })).toBe(true);
    expect(await contemCpf({ a: { b: [' 529.982.247-25 '] } })).toBe(true);
    expect(await contemCpf({ cpf: 'x' })).toBe(true);
    expect(await contemCpf({ a: [{ cpf: null }] })).toBe(true);
    await expect(gravar({ c: '529.982.247-25' })).rejects.toThrow(
      /chat_sessions_sem_cpf/,
    );
    await expect(gravar({ cpf: '1' })).rejects.toThrow(/chat_sessions_sem_cpf/);
  });

  it('o que não é CPF com pontuação válida não é recusado', async () => {
    expect(await contemCpf({ a: '529.982.247-26' })).toBe(false);
    expect(await contemCpf({ a: '000.000.000-00' })).toBe(false);
    expect(await contemCpf({ a: 'cpf 529.982.247-25 no texto' })).toBe(false);
    expect(await contemCpf({ a: '[CPF]', m: '***.***.***-25' })).toBe(false);
  });
});
