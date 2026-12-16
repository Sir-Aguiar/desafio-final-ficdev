// Cria a conta de um servidor do painel, ou troca a senha de uma existente.
// Uso: node dist/scripts/criar-servidor.js <e-mail> "<nome>"
import { randomBytes } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { gerarHash } from '../modules/item/senha.js';

const [email, nome] = process.argv.slice(2);
const connectionString = process.env.DATABASE_URL;
if (!email?.includes('@') || !nome?.trim() || !connectionString) {
  console.error(
    'Uso: criar-servidor <e-mail> "<nome>" (com DATABASE_URL definida).',
  );
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg(
    { connectionString, password: process.env.PGPASSWORD },
    { schema: 'operacao' },
  ),
});
const senha = randomBytes(12).toString('base64url');
const dados = { nome: nome.trim(), senhaHash: gerarHash(senha), ativo: true };
try {
  await prisma.user.upsert({
    where: { email: email.trim().toLowerCase() },
    create: { email: email.trim().toLowerCase(), ...dados },
    update: dados,
  });
  console.log(`Conta pronta. Senha (exibida somente agora): ${senha}`);
} finally {
  await prisma.$disconnect();
}
