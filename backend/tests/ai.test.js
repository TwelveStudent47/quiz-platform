const assert = require('node:assert/strict');
const { test, before, after, beforeEach } = require('node:test');
const { startApp, SAMPLES } = require('./helpers');

let app, user;
before(async () => { app = await startApp(); });
after(() => app?.stop());

const answer = (questions, extra = {}) => JSON.stringify({ title: 'AI-teszt', description: 'Leírás', questions, ...extra });
const config = { topic: 'Bolygók', questionCount: 5, difficulty: 'easy', questionTypes: ['single_choice'] };
const generate = (extra = {}) => user.post('/api/ai/generate-quiz', { ...config, ...extra });

beforeEach(async () => {
  user = await app.login();
  app.claude.requests.length = 0;
  app.claude.reply = () => answer([SAMPLES.single_choice]);
});

test('sikeres generálás: kvíz a válaszban, használat a naplóban', async () => {
  app.claude.reply = () => answer(Object.values(SAMPLES));
  const { status, body } = await generate();
  assert.equal(status, 200);
  assert.equal(body.title, 'AI-teszt');
  assert.equal(body.questions.length, 7);
  assert.equal(body.timeLimit, 11);
  const usage = (await user.get('/api/ai/usage')).body;
  assert.equal(usage.quota_used, 1);
  assert.equal(usage.remaining, 2);
  assert.equal(Number(usage.total_tokens), 300);
});

test('a kérés adatai bekerülnek a promptba', async () => {
  await generate({ documentation: 'A Szaturnusznak gyűrűi vannak.' });
  const prompt = app.claude.requests[0].messages[0].content;
  assert.match(prompt, /Bolygók/);
  assert.match(prompt, /exactly 5 questions/);
  assert.match(prompt, /Szaturnusznak gyűrűi/);
});

test('hibás kérés nem jut el az AI-ig és nem fogyaszt kvótát', async () => {
  for (const bad of [
    { topic: '' }, { questionTypes: [] }, { questionCount: 0 }, { questionCount: 51 }, { questionCount: 2.5 },
    { questionCount: '5' }, { documentation: 'x'.repeat(20001) }
  ]) {
    assert.equal((await generate(bad)).status, 400, JSON.stringify(bad).slice(0, 60));
  }
  assert.equal(app.claude.requests.length, 0);
  assert.equal((await user.get('/api/ai/usage')).body.quota_used, 0);
});

test('a hibás kérdéseket kiszűri, a jókat megtartja', async () => {
  const s = SAMPLES;
  app.claude.reply = () => answer([
    s.single_choice,
    { ...s.single_choice, data: { options: ['a', 'b'], correctIndex: 7 } },
    { ...s.multiple_choice, data: { options: ['a', 'b'], correctIndices: [] } },
    { ...s.true_false, data: { correctAnswer: 'igen' } },
    { ...s.cloze, data: { text: '{0}', blanks: [] } },
    { ...s.numeric, data: { correctAnswer: 'sok' } },
    { type: 'ismeretlen', text: 'x', data: {} },
    { type: 'essay' }
  ]);
  const { status, body } = await generate();
  assert.equal(status, 200);
  assert.deepEqual(body.questions.map(q => q.type), ['single_choice']);
});

test('a kódblokkba csomagolt JSON-t is feldolgozza', async () => {
  app.claude.reply = () => `Íme:\n\`\`\`json\n${answer([SAMPLES.numeric])}\n\`\`\`\nSok sikert!`;
  assert.equal((await generate()).status, 200);
});

test('használhatatlan válasz vagy API-hiba: 500, kvóta és belső részletek nélkül', async () => {
  const replies = [() => 'nem JSON', () => answer([]), () => { throw new Error('titkos részlet'); }];
  for (const reply of replies) {
    app.claude.reply = reply;
    const res = await generate();
    assert.equal(res.status, 500);
    assert.deepEqual(res.body, { error: 'AI generation failed' });
  }
  assert.equal((await user.get('/api/ai/usage')).body.quota_used, 0);
});

test('a negyedik generálás 429-et kap, a hónapfordulón újraindul a kvóta', async () => {
  for (let i = 0; i < 3; i++) assert.equal((await generate()).status, 200);
  const blocked = await generate();
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.details.limit, 3);
  assert.equal(app.claude.requests.length, 3);

  await app.pool.query('UPDATE user_subscriptions SET quota_reset_date = CURRENT_DATE WHERE user_id = $1', [user.id]);
  assert.equal((await generate()).status, 200);
  assert.equal((await user.get('/api/ai/usage')).body.quota_used, 1);
});

test('párhuzamos kérésekkel sem léphető túl a havi kvóta', async () => {
  app.claude.reply = async () => {
    await new Promise(resolve => setTimeout(resolve, 300));
    return answer([SAMPLES.numeric]);
  };
  const results = await Promise.all(Array.from({ length: 6 }, () => generate()));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 200, 200, 429, 429, 429]);
  assert.equal(app.claude.requests.length, 3);
  assert.equal((await user.get('/api/ai/usage')).body.quota_used, 3);
});
