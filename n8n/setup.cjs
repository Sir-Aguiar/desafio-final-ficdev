// Monta o n8n sem passos manuais. Roda dentro do contêiner do n8n.
//   montar              credenciais, workflows e publicação (antes do servidor)
//   dono                cria a conta owner, se houver e-mail e senha
//   verificar [--stdin] dono (e-mail, nome e senha por stdin) e teste do webhook
const { execFileSync } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const BASE = 'http://127.0.0.1:5678';
const MARCA = path.join(os.homedir(), '.n8n', 'ficdev-setup.sha256');
const ERRO = '/tmp/ficdev-setup.erro';
// Sub-workflows primeiro, entrada por último.
const ORDEM = ['005', '002', '003', '004', '006', '001'].map((n) => `FicdevSesMtWF${n}`);
const CREDENCIAIS = {
  banco: { id: 'FicdevCredPg0001', name: 'ficdev_chatbot', type: 'postgres' },
  webhook: { id: 'FicdevCredHd0001', name: 'ficdev webhook', type: 'httpHeaderAuth' },
  api: { id: 'FicdevCredHd0002', name: 'ficdev fachada', type: 'httpHeaderAuth' },
};

function exigir(nome) {
  const valor = process.env[nome];
  if (!valor) throw new Error(`${nome} não está definida.`);
  return valor;
}

function n8n(...args) {
  try {
    return execFileSync('n8n', args, {
      encoding: 'utf8',
      timeout: 120_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (erro) {
    const saida = `${erro.stdout ?? ''}${erro.stderr ?? ''}`.trim().slice(-800);
    throw new Error(`n8n ${args[0]} falhou. ${saida}`);
  }
}

const ids = (...filtro) =>
  n8n('list:workflow', '--onlyId', ...filtro)
    .split('\n')
    .map((linha) => linha.trim());

function credencialDoNo(no) {
  if (no.type.endsWith('.postgres')) return CREDENCIAIS.banco;
  if (no.type.endsWith('.webhook')) return CREDENCIAIS.webhook;
  if (no.type.endsWith('.httpRequest')) return CREDENCIAIS.api;
}

function montar() {
  const dados = {
    banco: {
      host: 'postgres',
      port: 5432,
      database: 'ficdev_app',
      user: 'ficdev_chatbot',
      password: exigir('CHATBOT_DB_PASSWORD'),
      ssl: 'disable',
    },
    webhook: { name: 'X-Saude-Hml-Key', value: exigir('WA_N8N_HEADER_KEY') },
    api: { name: 'Authorization', value: `Bearer ${exigir('CHATBOT_API_TOKEN')}` },
  };
  const credenciais = Object.entries(CREDENCIAIS).map(([chave, c]) => ({
    ...c,
    data: dados[chave],
  }));
  const pasta = path.join(__dirname, 'workflows');
  const arquivos = fs.readdirSync(pasta).filter((f) => f.endsWith('.json')).sort();
  const textos = arquivos.map((f) => fs.readFileSync(path.join(pasta, f), 'utf8'));
  const marca = createHash('sha256')
    .update(JSON.stringify([textos, credenciais]))
    .digest('hex');
  const anterior = fs.existsSync(MARCA) ? fs.readFileSync(MARCA, 'utf8') : '';
  const existentes = ids();

  if (marca === anterior && ORDEM.every((id) => existentes.includes(id))) {
    // Nada mudou no repositório: preserva o que foi editado no editor.
    const ativos = ids('--active=true');
    for (const id of ORDEM.filter((id) => !ativos.includes(id)))
      n8n('publish:workflow', `--id=${id}`);
    console.log('[setup] n8n já montado.');
    return;
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ficdev-'));
  try {
    const arquivo = path.join(tmp, 'credenciais.json');
    fs.writeFileSync(arquivo, JSON.stringify(credenciais), { mode: 0o600 });
    n8n('import:credentials', `--input=${arquivo}`);
    const destino = path.join(tmp, 'workflows');
    fs.mkdirSync(destino);
    textos.forEach((texto, i) => {
      const workflow = JSON.parse(texto);
      for (const no of workflow.nodes) {
        const c = credencialDoNo(no);
        if (c) no.credentials = { [c.type]: { id: c.id, name: c.name } };
      }
      fs.writeFileSync(path.join(destino, arquivos[i]), JSON.stringify(workflow));
    });
    n8n('import:workflow', '--separate', `--input=${destino}`);
    for (const id of ORDEM) n8n('publish:workflow', `--id=${id}`);
    fs.writeFileSync(MARCA, marca);
    console.log('[setup] Credenciais e workflows importados e publicados.');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function aguardarServidor() {
  for (let i = 0; i < 120; i++) {
    const ok = await fetch(`${BASE}/healthz/readiness`).then((r) => r.ok, () => false);
    if (ok) return;
    await esperar(2000);
  }
  throw new Error('O n8n não respondeu.');
}

/** Só funciona em instância sem dono; depois disso o n8n recusa. */
async function criarDono(email, nome, senha) {
  if (!email || !senha) return;
  await aguardarServidor();
  const [firstName, ...resto] = (nome || 'Gestor').trim().split(/\s+/);
  const resposta = await fetch(`${BASE}/rest/owner/setup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      firstName,
      lastName: resto.join(' ') || 'Ficdev',
      password: senha,
    }),
  });
  if (resposta.ok) return console.log('[setup] Conta owner do n8n criada.');
  const { message = '' } = await resposta.json().catch(() => ({}));
  console.log(`[setup] Owner do n8n não criado (HTTP ${resposta.status}). ${message}`);
}

async function verificar() {
  const gestor = process.argv.includes('--stdin')
    ? fs.readFileSync(0, 'utf8').split('\n')
    : [];
  await aguardarServidor();
  await criarDono(...gestor);
  const chave = exigir('WA_N8N_HEADER_KEY');
  let ultimo = '';
  for (let i = 0; i < 10; i++) {
    const resposta = await fetch(`${BASE}/webhook/saude-mt-homologacao`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Saude-Hml-Key': chave },
      body: JSON.stringify({
        session_id: randomUUID(),
        message_id: randomUUID(),
        servico_codigo: 'SES04',
        evento: { tipo: 'ORIENTAR' },
      }),
    });
    const corpo = await resposta.json().catch(() => ({}));
    if (resposta.ok && String(corpo.desfecho).startsWith('ORIENTACAO'))
      return verificarConversa(chave);
    ultimo = `HTTP ${resposta.status} ${corpo.desfecho ?? ''}`;
    await esperar(3000);
  }
  throw new Error(`O webhook não respondeu ao evento sintético (${ultimo}).`);
}

/** Uma saudação sintética: nada é registrado nem enviado. */
async function verificarConversa(chave) {
  const resposta = await fetch(`${BASE}/webhook/atendimento-mt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Saude-Hml-Key': chave },
    body: JSON.stringify({
      sessao: randomUUID(),
      texto: 'oi',
      conversa: null,
      novo_id: randomUUID(),
      tipos: { solicitacao: [], manifestacao: [] },
      limite_texto: 500,
      registro_disponivel: false,
    }),
  });
  const corpo = await resposta.json().catch(() => ({}));
  if (!resposta.ok || !String(corpo.resposta).includes('Como posso ajudar?'))
    throw new Error(`A conversa não respondeu (HTTP ${resposta.status}).`);
  console.log('[setup] Webhooks de orientação e conversa responderam.');
}

async function principal(modo) {
  if (modo === 'montar') {
    fs.rmSync(ERRO, { force: true });
    montar();
  } else if (modo === 'dono') {
    await criarDono(
      process.env.DEV_GESTOR_EMAIL,
      process.env.DEV_GESTOR_NOME,
      process.env.DEV_GESTOR_SENHA,
    );
  } else if (modo === 'aguardar') {
    await aguardarServidor();
  } else {
    await verificar();
  }
}

const modo = process.argv[2];
principal(modo).catch((erro) => {
  console.error(`[setup] ERRO: ${erro.message}`);
  if (modo === 'montar') fs.writeFileSync(ERRO, erro.message);
  else if (fs.existsSync(ERRO))
    console.error(`[setup] Falha na montagem: ${fs.readFileSync(ERRO, 'utf8')}`);
  process.exitCode = 1;
});
