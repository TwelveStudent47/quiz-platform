const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { startApp, createQuiz, question, SAMPLES } = require('./helpers');

let app, owner, other;
before(async () => {
  app = await startApp();
  owner = await app.login('Tanár Tünde');
  other = await app.login('Idegen Imre');
});
after(() => app?.stop());

test('bejelentkezés nélkül minden API-végpont 401-et ad', async () => {
  const routes = [
    ['GET', '/auth/user'], ['GET', '/api/quizzes'], ['GET', '/api/quizzes/1'], ['GET', '/api/quizzes/1/play'],
    ['POST', '/api/create-quiz'], ['PUT', '/api/quizzes/1'], ['DELETE', '/api/quizzes/1'], ['POST', '/api/submit'],
    ['GET', '/api/history'], ['GET', '/api/attempts/1'], ['GET', '/api/stats/topics'], ['GET', '/api/stats/1'],
    ['PUT', '/api/user/preferences'], ['POST', '/api/upload'], ['POST', '/api/parse-xml'],
    ['POST', '/api/ai/generate-quiz'], ['GET', '/api/ai/usage']
  ];
  for (const [method, route] of routes) {
    assert.equal((await app.request(method, route)).status, 401, `${method} ${route}`);
  }
});

test('hamis aláírású munkamenet-süti nem léptet be', async () => {
  const res = await app.request('GET', '/auth/user', null, { cookie: 'connect.sid=s%3Aabc.hamis' });
  assert.equal(res.status, 401);
});

test('a Google-belépés a Google oldalára irányít, a megfelelő visszatérési címmel', async () => {
  const res = await app.request('GET', '/auth/google');
  assert.equal(res.status, 302);
  const url = new URL(res.headers.get('location'));
  assert.equal(url.hostname, 'accounts.google.com');
  assert.equal(url.searchParams.get('client_id'), 'test-client-id');
  assert.match(url.searchParams.get('redirect_uri'), /\/auth\/google\/callback$/);
});

test('kilépés után a munkamenet érvénytelen', async () => {
  const user = await app.login();
  assert.equal((await user.get('/auth/user')).status, 200);
  assert.equal((await user.get('/auth/logout')).status, 302);
  assert.equal((await user.get('/auth/user')).status, 401);
});

test('CORS: csak a saját frontend kap engedélyt', async () => {
  const res = await app.request('GET', '/auth/user', null, { origin: 'https://gonosz.example' });
  assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:3000');
});

test('kvíz létrehozása: minden mező és a kérdések sorrendje megmarad', async () => {
  const id = await createQuiz(owner, undefined, { title: 'Árvíztűrő', description: 'Leírás', time_limit: 20 });
  const { status, body } = await owner.get(`/api/quizzes/${id}`);
  assert.equal(status, 200);
  assert.equal(body.quiz.title, 'Árvíztűrő');
  assert.equal(body.quiz.time_limit, 20);
  assert.deepEqual(body.questions.map(q => q.question_type), Object.keys(SAMPLES));
  assert.deepEqual(body.questions.map(q => q.question_data), Object.values(SAMPLES).map(q => q.data));
});

test('cím vagy kérdés nélkül nem hozható létre kvíz', async () => {
  assert.equal((await owner.post('/api/create-quiz', { questions: [SAMPLES.numeric] })).status, 400);
  assert.equal((await owner.post('/api/create-quiz', { title: 'x', questions: [] })).status, 400);
  assert.equal((await owner.post('/api/create-quiz', { title: 'x' })).status, 400);
});

test('lista: csak a saját kvízek, kérdésszámmal, kereshetően', async () => {
  const user = await app.login();
  await createQuiz(user, [SAMPLES.numeric, SAMPLES.essay], { title: 'Biológia dolgozat', topic: 'Sejtek' });
  await createQuiz(user, [SAMPLES.numeric], { title: 'Történelem', topic: 'Rómaiak' });
  const all = (await user.get('/api/quizzes')).body;
  assert.deepEqual(all.map(q => q.title), ['Történelem', 'Biológia dolgozat']);
  assert.equal(Number(all[1].question_count), 2);
  const search = async term => (await user.get(`/api/quizzes?search=${encodeURIComponent(term)}`)).body.map(q => q.title);
  assert.deepEqual(await search('biol'), ['Biológia dolgozat']);
  assert.deepEqual(await search('RÓMAI'), ['Történelem']);
  assert.deepEqual(await search(`' OR 1=1 --`), []);
});

test('szerkesztés és törlés', async () => {
  const id = await createQuiz(owner);
  const res = await owner.put(`/api/quizzes/${id}`, { title: 'Új cím', topic: 'Új', questions: [SAMPLES.true_false] });
  assert.equal(res.status, 200);
  assert.equal(res.body.quiz.title, 'Új cím');
  assert.equal(res.body.questions.length, 1);
  assert.equal((await owner.delete(`/api/quizzes/${id}`)).status, 200);
  assert.equal((await owner.get(`/api/quizzes/${id}`)).status, 404);
  const { rows } = await app.pool.query('SELECT 1 FROM questions WHERE quiz_id = $1', [id]);
  assert.equal(rows.length, 0);
});

test('idegen felhasználó semmilyen módon nem fér hozzá a kvízhez', async () => {
  const id = await createQuiz(owner);
  const attempt = (await owner.post('/api/submit', { quizId: id, answers: {}, timeSpent: 1 })).body;
  assert.equal((await other.get(`/api/quizzes/${id}`)).status, 404);
  assert.equal((await other.get(`/api/quizzes/${id}/play`)).status, 404);
  assert.equal((await other.put(`/api/quizzes/${id}`, { title: 'x', questions: [] })).status, 403);
  assert.equal((await other.delete(`/api/quizzes/${id}`)).status, 404);
  assert.equal((await other.post('/api/submit', { quizId: id, answers: {} })).status, 403);
  assert.equal((await other.get(`/api/attempts/${attempt.id}`)).status, 404);
  assert.equal(Number((await other.get(`/api/stats/${id}`)).body.attempt_count), 0);
  assert.equal((await owner.get(`/api/quizzes/${id}`)).body.questions.length, 7, 'a kvíz sértetlen maradt');
});

test('kitöltéskor a megoldókulcs mezői nem jutnak el a klienshez', async () => {
  const id = await createQuiz(owner);
  const { status, body } = await owner.get(`/api/quizzes/${id}/play`);
  assert.equal(status, 200);
  assert.equal(body.questions.length, 7);
  assert.doesNotMatch(JSON.stringify(body.questions), /correct/i);
  assert.deepEqual(body.questions[0].question_data.options, ['Mars', 'Jupiter']);
  assert.equal(body.questions[3].question_data.unit, 'kg');
});

test('szerkesztésnél is kötelező a cím és legalább egy kérdés', async () => {
  const id = await createQuiz(owner);
  for (const body of [{ title: 'x' }, { title: 'x', questions: [] }, { questions: [SAMPLES.numeric] }]) {
    assert.equal((await owner.put(`/api/quizzes/${id}`, body)).status, 400);
  }
  assert.equal((await owner.get(`/api/quizzes/${id}`)).body.questions.length, 7);
});

test('beállítások mentése', async () => {
  assert.equal((await owner.put('/api/user/preferences', { preferences: { showTopicStats: true } })).status, 200);
  assert.deepEqual((await owner.get('/auth/user')).body.preferences, { showTopicStats: true });
});

test('a magyarázat nem juthat el a klienshez kitöltés közben', async () => {
  const id = await createQuiz(owner, [{ ...SAMPLES.single_choice, explanation: 'Mert a Jupiter a legnagyobb.' }]);
  assert.doesNotMatch((await owner.get(`/api/quizzes/${id}/play`)).text, /legnagyobb/);
});

test('párosításnál a jobb oldal külön, kevert listában érkezik', async () => {
  const pairs = Array.from({ length: 8 }, (_, i) => ({ left: `b${i}`, right: `j${i}` }));
  const correctPairs = Object.fromEntries(pairs.map((_, i) => [i, i]));
  const id = await createQuiz(owner, [question('matching', { pairs, correctPairs })]);
  const orders = new Set();
  for (let i = 0; i < 5; i++) {
    const data = (await owner.get(`/api/quizzes/${id}/play`)).body.questions[0].question_data;
    assert.deepEqual(data.pairs, pairs.map(({ left }) => ({ left })));
    assert.deepEqual([...data.rightItems].sort(), pairs.map(p => p.right));
    orders.add(data.rightItems.join());
  }
  assert.ok(orders.size > 1, 'a sorrend betöltésenként változik');
});

test('sikertelen szerkesztés nem törölheti a meglévő kérdéseket', async () => {
  const id = await createQuiz(owner);
  const broken = [SAMPLES.numeric, { ...SAMPLES.numeric, text: null }];
  assert.equal((await owner.put(`/api/quizzes/${id}`, { title: 'x', questions: broken })).status, 500);
  assert.equal((await owner.get(`/api/quizzes/${id}`)).body.questions.length, 7);
});

test('sikertelen létrehozás nem hagyhat maga után félkész kvízt', async () => {
  const user = await app.login();
  const broken = [SAMPLES.numeric, { ...SAMPLES.numeric, text: null }];
  assert.equal((await user.post('/api/create-quiz', { title: 'Félkész', questions: broken })).status, 500);
  assert.equal((await user.get('/api/quizzes')).body.length, 0);
});
