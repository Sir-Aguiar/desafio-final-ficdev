// Cria a conta de um gestor do painel, ou troca a senha de uma existente.
// Uso: node dist/scripts/criar-gestor.js <e-mail> "<nome>" [--manter-existente]
//      node dist/scripts/criar-gestor.js --stdin [--manter-existente]
// Com --stdin, lê e-mail, nome e senha, um por linha. Sem ele, gera a senha.
import { randomBytes } from 'node:crypto';
import { text } from 'node:stream/consumers';
import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'bcrypt';
import { PrismaClient } from '../generated/prisma/client.js';
import { lerEntrada } from './entrada-gestor.js';

const argumentos = process.argv.slice(2);
const manter = argumentos.includes('--manter-existente');
const porStdin = argumentos.includes('--stdin');
const connectionString = process.env.DATABASE_URL;

let entrada: ReturnType<typeof lerEntrada>;
try {
  const posicionais = argumentos.filter((a) => !a.startsWith('--'));
  entrada = lerEntrada(
    porStdin
      ? await text(process.stdin)
      : [
          ...posicionais.slice(0, 2),
          randomBytes(12).toString('base64url'),
        ].join('\n'),
  );
  if (!connectionString) throw new Error('Defina DATABASE_URL.');
} catch (erro) {
  console.error(erro instanceof Error ? erro.message : 'Entrada inválida.');
  process.exit(1);
}
const { email, nome, senha } = entrada;

const prisma = new PrismaClient({
  adapter: new PrismaPg(
    { connectionString, password: process.env.PGPASSWORD },
    { schema: 'operacao' },
  ),
});
try {
  if (manter && (await prisma.user.findUnique({ where: { email } }))) {
    console.log('A conta já existe e não foi alterada.');
  } else {
    const dados = { nome, senhaHash: await hash(senha, 10), ativo: true };
    await prisma.user.upsert({
      where: { email },
      create: { email, ...dados },
      update: dados,
    });
    console.log(
      porStdin
        ? 'Conta pronta.'
        : `Conta pronta. Senha (exibida somente agora): ${senha}`,
    );
  }
} finally {
  await prisma.$disconnect();
}
