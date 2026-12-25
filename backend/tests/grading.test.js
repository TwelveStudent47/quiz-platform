const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { startApp, knownBug, createQuiz, question, SAMPLES } = require('./helpers');

let app, user;
before(async () => {
  app = await startApp();
  user = await app.login();
});
after(() => app?.stop());

// Egykérdéses kvízt hoz létre, és megadja, hány pontot ér rá az adott válasz.
async function grader(q) {
  const quizId = await createQuiz(user, [q]);
  const [{ id }] = (await user.get(`/api/quizzes/${quizId}/play`)).body.questions;
  return async answer => {
    const res = await user.post('/api/submit', { quizId, answers: { [id]: answer }, timeSpent: 5 });
    assert.equal(res.status, 200);
    return res.body.score;
  };
}

const cases = {
  single_choice: { right: [1], wrong: [0, 5, null, '1'] },
  multiple_choice: { right: [[0, 2], [2, 0]], wrong: [[0], [0, 1, 2], [], null, 'x'] },
  true_false: { right: [false], wrong: [true, null, 'false'] },
  numeric: { right: [3.5, '3.5', '3.505'], wrong: ['3.52', '', 'abc', null] },
  matching: { right: [{ kutya: 0, macska: 1 }], wrong: [{ kutya: 1, macska: 0 }, { kutya: 0 }, {}, null] },
  cloze: {
    right: [{ 0: 1, 1: 'Budapest' }, { 0: 1, 1: 'BUDAPEST' }],
    wrong: [{ 0: 0, 1: 'Budapest' }, { 0: 1, 1: 'Pest' }, { 0: 1 }, {}, null]
  }
};
for (const [type, { right, wrong }] of Object.entries(cases)) {
  test(`javítás: ${type}`, async () => {
    const score = await grader(SAMPLES[type]);
    for (const answer of right) assert.equal(await score(answer), SAMPLES[type].points, `jó: ${JSON.stringify(answer)}`);
    for (const answer of wrong) assert.equal(await score(answer), 0, `rossz: ${JSON.stringify(answer)}`);
  });
}

test('javítás: párosítás szöveges válasszal, sorszámként tárolva', async () => {
  // Nem sorrendben lévő kulcs, két azonos szövegű jobb oldallal
  const pairs = [{ left: 'a', right: 'X' }, { left: 'b', right: 'Y' }, { left: 'c', right: 'X' }];
  const quizId = await createQuiz(user, [question('matching', { pairs, correctPairs: { 0: 1, 1: 0, 2: 2 } })]);
  const [{ id }] = (await user.get(`/api/quizzes/${quizId}/play`)).body.questions;
  const submit = async answer =>
    (await user.post('/api/submit', { quizId, answers: { [id]: answer }, timeSpent: 1 })).body;
  const good = await submit({ a: 'Y', b: 'X', c: 'X' });
  assert.equal(good.score, 1);
  assert.deepEqual(good.answers[id], { a: 1, b: 0, c: 2 });
  assert.equal((await submit({ a: 'X', b: 'Y', c: 'X' })).score, 0);
  assert.equal((await submit({ a: 'Y', b: 'X', c: 'nincs ilyen' })).score, 0);
});

test('javítás: a korábban hiányos kulccsal mentett párosítás is pontot ér', async () => {
  const pairs = [{ left: 'a', right: '1' }, { left: 'b', right: '2' }, { left: 'c', right: '3' }];
  const score = await grader(question('matching', { pairs, correctPairs: { 0: 0, 1: 1 } }));
  assert.equal(await score({ a: '1', b: '2', c: '3' }), 1);
  assert.equal(await score({ a: '1', b: '3', c: '2' }), 0);
});

test('javítás: kis- és nagybetűre érzékeny kitöltendő kérdés', async () => {
  const score = await grader(question('cloze', {
    text: '{0}', blanks: [{ type: 'text', correctAnswer: 'NaCl', caseSensitive: true }]
  }));
  assert.equal(await score({ 0: 'NaCl' }), 1);
  assert.equal(await score({ 0: 'nacl' }), 0);
});

test('összesített pontszám és százalék', async () => {
  const quizId = await createQuiz(user, [SAMPLES.single_choice, SAMPLES.multiple_choice, SAMPLES.true_false]);
  const ids = (await user.get(`/api/quizzes/${quizId}/play`)).body.questions.map(q => q.id);
  const { body } = await user.post('/api/submit', {
    quizId, answers: { [ids[0]]: 1, [ids[1]]: [0, 2], [ids[2]]: true }, timeSpent: 42
  });
  assert.equal(body.score, 3);
  assert.equal(body.total_points, 4);
  assert.equal(body.total_questions, 3);
  assert.equal(Number(body.percentage), 75);
  assert.equal(body.time_spent, 42);
});

test('előzmények, visszanézés és statisztika', async () => {
  const student = await app.login();
  const quizId = await createQuiz(student, [SAMPLES.true_false], { title: 'Stat', topic: 'Fizika' });
  const [{ id }] = (await student.get(`/api/quizzes/${quizId}/play`)).body.questions;
  const submit = answer => student.post('/api/submit', { quizId, answers: { [id]: answer }, timeSpent: 1 });
  await submit(true);
  const last = (await submit(false)).body;

  const history = (await student.get('/api/history')).body;
  assert.deepEqual(history.map(a => a.score), [1, 0], 'a legújabb van elöl');
  assert.equal(history[0].quiz_title, 'Stat');

  const review = (await student.get(`/api/attempts/${last.id}`)).body;
  assert.equal(review.answers[id], false);
  assert.equal(review.questions[0].question_data.correctAnswer, false);

  assert.deepEqual((await student.get('/api/stats/topics')).body, [
    { topic: 'Fizika', attempt_count: 2, avg_percentage: 50, best_percentage: 100, quiz_count: 1 }
  ]);
  const stats = (await student.get(`/api/stats/${quizId}`)).body;
  assert.equal(Number(stats.best_score), 100);
  assert.equal(Number(stats.worst_score), 0);
});

knownBug('az időkorláton túli beküldést a szervernek kell elutasítania', async () => {
  const quizId = await createQuiz(user, [SAMPLES.true_false], { time_limit: 1 });
  const res = await user.post('/api/submit', { quizId, answers: {}, timeSpent: 99999 });
  assert.notEqual(res.status, 200);
});

knownBug('szerkesztés után a régi eredmény válaszai a kérdésekhez tartoznak', async () => {
  const quizId = await createQuiz(user, [SAMPLES.true_false]);
  const [{ id }] = (await user.get(`/api/quizzes/${quizId}/play`)).body.questions;
  const attempt = (await user.post('/api/submit', { quizId, answers: { [id]: false }, timeSpent: 1 })).body;
  await user.put(`/api/quizzes/${quizId}`, { title: 'Javított cím', questions: [SAMPLES.true_false] });
  const review = (await user.get(`/api/attempts/${attempt.id}`)).body;
  assert.ok(review.questions[0].id in review.answers);
});

knownBug('a kézzel értékelendő esszé nem ronthatja le az automatikus százalékot', async () => {
  const quizId = await createQuiz(user, [SAMPLES.true_false, SAMPLES.essay]);
  const [tf, essay] = (await user.get(`/api/quizzes/${quizId}/play`)).body.questions;
  const { body } = await user.post('/api/submit', {
    quizId, answers: { [tf.id]: false, [essay.id]: { text: 'Kidolgozott válasz.', wordCount: 2 } }, timeSpent: 1
  });
  assert.equal(Number(body.percentage), 100);
});

knownBug('válaszok nélküli beküldés 400-as hibát ad, nem szerverhibát', async () => {
  const quizId = await createQuiz(user, [SAMPLES.true_false]);
  assert.equal((await user.post('/api/submit', { quizId })).status, 400);
});
