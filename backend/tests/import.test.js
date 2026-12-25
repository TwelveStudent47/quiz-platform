const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const { startApp, knownBug } = require('./helpers');
const { parseMoodleXML } = require('../moodleXMLParser');

let app, user;
before(async () => {
  console.log = () => {}; // a parser sokat naplóz
  app = await startApp();
  user = await app.login();
});
after(() => app?.stop());

const txt = value => `<text><![CDATA[${value}]]></text>`;
const q = (type, inner, text = '<p>Kérdés</p>') =>
  `<question type="${type}"><questiontext format="html">${txt(text)}</questiontext><defaultgrade>2</defaultgrade>${inner}</question>`;
const quiz = (...questions) => `<?xml version="1.0"?><quiz>${questions.join('')}</quiz>`;
const parse = async (...questions) => parseMoodleXML(Buffer.from(quiz(...questions)));
const upload = (route, name, content) => {
  const form = new FormData();
  form.append('file', new Blob([content]), name);
  return user.post(route, form);
};

test('Moodle: egy- és többválaszos kérdés', async () => {
  const answers = `<answer fraction="0">${txt('A')}</answer><answer fraction="50">${txt('<b>B</b>')}</answer><answer fraction="50">${txt('C')}</answer>`;
  const { questions: [single, multi] } = await parse(
    q('multichoice', `<single>true</single>${answers}`), q('multichoice', `<single>false</single>${answers}`)
  );
  assert.equal(single.type, 'single_choice');
  assert.deepEqual(single.data, { options: ['A', 'B', 'C'], correctIndex: 1 });
  assert.equal(single.points, 2);
  assert.equal(multi.type, 'multiple_choice');
  assert.deepEqual(multi.data.correctIndices, [1, 2]);
});

test('Moodle: igaz/hamis, numerikus, párosítás, esszé', async () => {
  const { questions } = await parse(
    q('truefalse', '<answer fraction="0"><text>true</text></answer><answer fraction="100"><text>false</text></answer>'),
    q('numerical', '<answer fraction="100"><text>9.81</text><tolerance>0.1</tolerance></answer><units><unit><unit_name>m/s2</unit_name></unit></units>'),
    q('matching', `<subquestion>${txt('kutya')}<answer><text>dog</text></answer></subquestion><subquestion>${txt('macska')}<answer><text>cat</text></answer></subquestion>`),
    q('essay', '<minwordlimit>50</minwordlimit>')
  );
  assert.deepEqual(questions.map(x => x.type), ['true_false', 'numeric', 'matching', 'essay']);
  assert.equal(questions[0].data.correctAnswer, false);
  assert.deepEqual(questions[1].data, { correctAnswer: 9.81, tolerance: 0.1, unit: 'm/s2' });
  assert.deepEqual(questions[2].data.pairs[1], { left: 'macska', right: 'cat' });
  assert.equal(questions[3].data.minWordLimit, 50);
});

test('Moodle: beágyazott (cloze) kérdés', async () => {
  const { questions: [{ data }] } = await parse(q('cloze', '', 'A {1:MULTICHOICE:Tisza~=Duna} partján {1:SHORTANSWER:=Budapest}.'));
  assert.equal(data.text, 'A {0} partján {1}.');
  assert.deepEqual(data.blanks, [
    { type: 'dropdown', options: ['Tisza', 'Duna'], correctIndex: 1 },
    { type: 'text', correctAnswer: 'Budapest', caseSensitive: false }
  ]);
});

test('Moodle: HTML, entitások, kép, magyarázat, kategória', async () => {
  const result = await parse(
    '<question type="category"><category><text>$course$/Kémia/Savak</text></category></question>',
    q('essay', `<generalfeedback>${txt('<i>Mert</i>')}</generalfeedback>`, '<p>A &lt; B<img src="data:image/png;base64,AA"></p>')
  );
  assert.equal(result.topic, 'Savak');
  assert.equal(result.questions.length, 1);
  assert.equal(result.questions[0].text, 'A < B');
  assert.equal(result.questions[0].image, 'data:image/png;base64,AA');
  assert.equal(result.questions[0].explanation, 'Mert');
});

test('hibás XML elutasítása', async () => {
  await assert.rejects(parseMoodleXML(Buffer.from('<quiz><question')));
  assert.equal((await upload('/api/parse-xml', 'a.xml', '<quiz><question')).status, 500);
});

test('JSON-feltöltés: a mellékelt minta minden kérdése bekerül', async () => {
  const raw = fs.readFileSync(path.join(__dirname, '..', 'test.json'), 'utf8');
  const res = await upload('/api/upload', 'test.json', raw);
  assert.equal(res.status, 200);
  const saved = (await user.get(`/api/quizzes/${res.body.quizId}`)).body;
  assert.equal(saved.quiz.title, JSON.parse(raw).title);
  assert.equal(saved.questions.length, JSON.parse(raw).questions.length);
});

test('saját XML-formátum feltöltése', async () => {
  const xml = `<quiz><title>Saját</title><topic>T</topic><questions><question><type>single_choice</type><text>K</text>
    <data><options><option>a</option><option>b</option></options><correctIndex>1</correctIndex></data></question></questions></quiz>`;
  const res = await upload('/api/upload', 'sajat.xml', xml);
  assert.equal(res.status, 200);
  const [saved] = (await user.get(`/api/quizzes/${res.body.quizId}`)).body.questions;
  assert.deepEqual(saved.question_data, { options: ['a', 'b'], correctIndex: 1 });
});

test('hibás feltöltések 400-as hibát adnak', async () => {
  assert.equal((await upload('/api/upload', 'x.json', '{hibás')).status, 400);
  assert.equal((await user.post('/api/upload', new FormData())).status, 400);
  assert.equal((await user.post('/api/parse-xml', new FormData())).status, 400);
  assert.equal((await upload('/api/parse-xml', 'x.txt', 'szöveg')).status, 400);
});

test('parse-xml csak beolvas, nem ment', async () => {
  const count = async () => (await user.get('/api/quizzes')).body.length;
  const previous = await count();
  const res = await upload('/api/parse-xml', 'a.xml', quiz(q('essay', '')));
  assert.equal(res.body.questions.length, 1);
  assert.equal(await count(), previous);
});

test('a 2 MB-nál nagyobb fájl nem kerül be', async () => {
  assert.notEqual((await upload('/api/upload', 'nagy.json', 'x'.repeat(2 * 1024 * 1024 + 1))).status, 200);
});

knownBug('a túl nagy fájl érthető 413-as hibát kap', async () => {
  assert.equal((await upload('/api/upload', 'nagy.json', 'x'.repeat(2 * 1024 * 1024 + 1))).status, 413);
});

test('importált cloze kérdésnél a megoldás nem juthat el a kitöltőhöz', async () => {
  const res = await upload('/api/upload', 'c.xml', quiz(q('cloze', '', 'Főváros: {1:SHORTANSWER:=Budapest}')));
  assert.equal(res.status, 200);
  assert.doesNotMatch((await user.get(`/api/quizzes/${res.body.quizId}/play`)).text, /Budapest/);
});

knownBug('az importált numerikus kérdés tűréshatára számít a javításnál', async () => {
  const res = await upload('/api/upload', 'n.xml', quiz(
    q('numerical', '<answer fraction="100"><text>100</text><tolerance>5</tolerance></answer>')
  ));
  const { quizId } = res.body;
  const [{ id }] = (await user.get(`/api/quizzes/${quizId}/play`)).body.questions;
  assert.equal((await user.post('/api/submit', { quizId, answers: { [id]: '103' }, timeSpent: 1 })).body.score, 2);
});

knownBug('üres párosítási sor nem csúsztathatja el a megoldókulcsot', async () => {
  const sub = (left, right) => `<subquestion>${txt(left)}<answer><text>${right}</text></answer></subquestion>`;
  const { questions: [{ data }] } = await parse(q('matching', sub('', 'x') + sub('a', '1') + sub('b', '2')));
  assert.deepEqual(data.correctPairs, { 0: 0, 1: 1 });
});
