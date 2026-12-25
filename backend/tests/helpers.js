// Közös segédek: minden tesztfájl saját, ideiglenes adatbázist és szervert kap.
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { Client, Pool } = require('pg');

const BACKEND = path.join(__dirname, '..');
const SESSION_SECRET = 'test-session-secret';

function adminUrl() {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const envFile = path.join(BACKEND, '..', '.env');
  const env = fs.existsSync(envFile) ? require('dotenv').parse(fs.readFileSync(envFile)) : {};
  if (!env.POSTGRES_PASSWORD) {
    throw new Error('Nincs tesztadatbázis: kell a gyökér .env (POSTGRES_PASSWORD) vagy a TEST_DATABASE_URL.');
  }
  return `postgresql://postgres:${env.POSTGRES_PASSWORD}@127.0.0.1:5432/postgres`;
}

async function admin(sql) {
  const client = new Client({ connectionString: adminUrl(), connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
  } catch (err) {
    throw new Error(`Nem érhető el a PostgreSQL (${err.message}). Indítsd el: docker compose up -d db`);
  }
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

const listen = server => new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => resolve(server.address().port));
});

async function freePort() {
  const server = http.createServer();
  const port = await listen(server);
  await new Promise(resolve => server.close(resolve));
  return port;
}

// A Claude API helyett: a `reply` függvény adja a modell szöveges válaszát.
async function startFakeClaude() {
  const fake = { requests: [], reply: () => '{}' };
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    fake.requests.push(JSON.parse(raw));
    try {
      const text = await fake.reply(fake.requests.at(-1));
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        id: 'msg_test', type: 'message', role: 'assistant', model: 'test', stop_reason: 'end_turn',
        content: [{ type: 'text', text }], usage: { input_tokens: 100, output_tokens: 200 }
      }));
    } catch (err) {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: err.message } }));
    }
  });
  fake.url = `http://127.0.0.1:${await listen(server)}`;
  fake.close = () => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  return fake;
}

async function startApp() {
  const dbName = `quiz_test_${process.pid}_${crypto.randomBytes(4).toString('hex')}`;
  await admin(`CREATE DATABASE ${dbName}`);
  const url = new URL(adminUrl());
  url.pathname = `/${dbName}`;
  const pool = new Pool({ connectionString: url.href });
  let child;
  let claude;
  let log = '';

  const stop = async () => {
    if (child && child.exitCode === null) {
      const exited = new Promise(resolve => child.once('exit', resolve));
      child.kill();
      await exited;
    }
    await claude?.close();
    await pool.end();
    await admin(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  };

  try {
    await pool.query(fs.readFileSync(path.join(BACKEND, 'schema.sql'), 'utf8'));
    claude = await startFakeClaude();
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    child = spawn(process.execPath, [path.join(BACKEND, 'app.js')], {
      cwd: os.tmpdir(), // hogy a dotenv ne olvasson be valódi .env fájlt
      env: {
        ...process.env,
        DATABASE_URL: url.href, PORT: String(port), NODE_ENV: 'test', SESSION_SECRET,
        FRONTEND_URL: 'http://localhost:3000',
        GOOGLE_CLIENT_ID: 'test-client-id', GOOGLE_CLIENT_SECRET: 'test-client-secret',
        ANTHROPIC_API_KEY: 'test-key', ANTHROPIC_BASE_URL: claude.url
      }
    });
    for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { log += data; });

    for (let i = 0; ; i++) {
      if (child.exitCode !== null || i > 100) throw new Error(`A szerver nem indult el:\n${log}`);
      if (await fetch(`${base}/auth/user`).then(() => true, () => false)) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    const request = async (method, route, body, headers = {}) => {
      const isForm = body instanceof FormData;
      const res = await fetch(base + route, {
        method,
        redirect: 'manual',
        headers: { ...(body && !isForm ? { 'content-type': 'application/json' } : {}), ...headers },
        body: isForm ? body : body && JSON.stringify(body)
      });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* nem JSON válasz */ }
      return { status: res.status, body: json, text, headers: res.headers };
    };

    // Bejelentkezett felhasználó a Google megkerülésével: közvetlenül létrehozott munkamenet.
    const login = async (name = 'Teszt Elek') => {
      const key = crypto.randomUUID();
      const { rows: [user] } = await pool.query(
        'INSERT INTO users (google_id, email, name) VALUES ($1, $2, $3) RETURNING *',
        [key, `${key}@example.invalid`, name]
      );
      const sid = crypto.randomBytes(24).toString('hex');
      const sess = { cookie: { originalMaxAge: 3600000, httpOnly: true, path: '/' }, passport: { user: user.id } };
      await pool.query(
        `INSERT INTO session (sid, sess, expire) VALUES ($1, $2, NOW() + INTERVAL '1 hour')`,
        [sid, JSON.stringify(sess)]
      );
      const signature = crypto.createHmac('sha256', SESSION_SECRET).update(sid).digest('base64').replace(/=+$/, '');
      const cookie = `connect.sid=${encodeURIComponent(`s:${sid}.${signature}`)}`;
      const as = method => (route, body) => request(method, route, body, { cookie });
      return { id: user.id, get: as('GET'), post: as('POST'), put: as('PUT'), delete: as('DELETE') };
    };

    return { pool, claude, request, login, stop };
  } catch (err) {
    await stop().catch(() => {});
    throw err;
  }
}

// Ismert, még javítatlan hiba. A törzs a HELYES viselkedést írja le.
// Amíg a hiba él, a teszt zöld; a javítás után pirosra vált: akkor írd át sima test()-re.
// A tényleges hibaüzenetek: KNOWN_BUGS=show npm test
function knownBug(name, fn) {
  test(`[ISMERT HIBA] ${name}`, async t => {
    try {
      await fn(t);
    } catch (err) {
      if (err.code !== 'ERR_ASSERTION') throw err;
      if (process.env.KNOWN_BUGS === 'show') t.diagnostic(err.message);
      return;
    }
    throw new Error('Ez a hiba már javítva van: cseréld a knownBug() hívást test()-re.');
  });
}

const question = (type, data, extra = {}) => ({ type, text: `${type} kérdés`, data, points: 1, ...extra });

const SAMPLES = {
  single_choice: question('single_choice', { options: ['Mars', 'Jupiter'], correctIndex: 1 }),
  multiple_choice: question('multiple_choice', { options: ['a', 'b', 'c'], correctIndices: [0, 2] }, { points: 2 }),
  true_false: question('true_false', { correctAnswer: false }),
  numeric: question('numeric', { correctAnswer: 3.5, unit: 'kg' }),
  matching: question('matching', {
    pairs: [{ left: 'kutya', right: 'dog' }, { left: 'macska', right: 'cat' }], correctPairs: { 0: 0, 1: 1 }
  }),
  cloze: question('cloze', {
    text: 'A {0} partján fekszik {1}.',
    blanks: [
      { type: 'dropdown', options: ['Tisza', 'Duna'], correctIndex: 1 },
      { type: 'text', correctAnswer: 'Budapest', caseSensitive: false }
    ]
  }),
  essay: question('essay', { minWordLimit: 10, maxWordLimit: 100, responseFieldLines: 15 }, { points: 5 })
};

async function createQuiz(user, questions = Object.values(SAMPLES), extra = {}) {
  const res = await user.post('/api/create-quiz', { title: 'Teszt', topic: 'Vegyes', questions, ...extra });
  if (res.status !== 200) throw new Error(`Nem jött létre a kvíz: ${res.status} ${res.text}`);
  return res.body.quizId;
}

module.exports = { startApp, knownBug, createQuiz, question, SAMPLES };
