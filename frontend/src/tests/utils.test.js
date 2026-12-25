import { getInitials, getAvatarColor, shuffleArray, calculatePercentage } from '../utils/helpers';
import { AVATAR_COLORS, apiFetch, API_URL } from '../utils/constants';
import { quizAPI, authAPI } from '../services/api';
import { markdownToHtml } from '../utils/markdownToHtml';
import { exportToMoodleXML } from '../utils/moodleXMLExport';
import { mockApi, knownBug } from './testUtils';

describe('helpers', () => {
  test('monogram és avatárszín', () => {
    expect(getInitials('Kovács Éva Anna')).toBe('KÉ');
    expect(getInitials('Bob')).toBe('BO');
    expect(AVATAR_COLORS).toContain(getAvatarColor('Éva'));
  });
  knownBug('dupla szóköz a névben nem rontja el a monogramot', () => {
    expect(getInitials('Kovács  Éva')).toBe('KÉ');
  });
  test('a keverés megőrzi az elemeket, és nem módosítja az eredetit', () => {
    const original = [1, 2, 3, 4, 5];
    expect([...shuffleArray(original)].sort()).toEqual(original);
    expect(original).toEqual([1, 2, 3, 4, 5]);
  });
  test('százalék', () => {
    expect(calculatePercentage(2, 3)).toBe(67);
    expect(calculatePercentage(0, 0)).toBe(0);
  });
});

describe('API-kliens', () => {
  test('JSON-kérés: süti és tartalomtípus', async () => {
    const api = mockApi({ 'POST /api/submit': { score: 1 } });
    await expect(quizAPI.submit(3, { 1: 0 }, 10)).resolves.toEqual({ score: 1 });
    const { options, body } = api.find('POST', '/api/submit');
    expect(body).toEqual({ quizId: 3, answers: { 1: 0 }, timeSpent: 10 });
    expect(options.credentials).toBe('include');
    expect(options.headers['Content-Type']).toBe('application/json');
  });
  test('fájlfeltöltésnél a böngészőre hagyja a tartalomtípust', async () => {
    const api = mockApi({ 'POST /api/upload': {} });
    await quizAPI.upload(new FormData());
    expect(api.calls[0].options.headers['Content-Type']).toBeUndefined();
  });
  test('a keresőszót kódolva küldi', async () => {
    const api = mockApi({ 'GET /api/quizzes': [] });
    await quizAPI.getAll('a&b=ő');
    expect(api.calls[0].path).toBe(`/api/quizzes?search=${encodeURIComponent('a&b=ő')}`);
  });
  test('hibánál a szerver üzenetét dobja tovább', async () => {
    mockApi({ 'GET /x': { __status: 429, message: 'Elfogyott' } });
    await expect(apiFetch(`${API_URL}/x`)).rejects.toThrow('Elfogyott');
    await expect(authAPI.checkAuth()).resolves.toBeNull();
  });
});

describe('Markdown → HTML', () => {
  test.each([
    ['**félkövér** és *dőlt*', '<p><strong>félkövér</strong> és <em>dőlt</em></p>'],
    ['# Cím', '<h1>Cím</h1>'],
    ['~~törölt~~ `kód`', '<p><del>törölt</del> <code>kód</code></p>'],
    ['egy\nkettő\n\nhárom', '<p>egy<br>kettő</p>\n<p>három</p>'],
    ['[link](https://exami.hu)', '<p><a href="https://exami.hu">link</a></p>'],
    ['snake_case_nev', '<p>snake_case_nev</p>'],
    ['', '']
  ])('%s', (markdown, html) => expect(markdownToHtml(markdown)).toBe(html));

  knownBug('a felsorolás nem kerülhet egyszerre <ul> és <ol> listába', () => {
    expect(markdownToHtml('- a\n- b')).toBe('<ul><li>a</li>\n<li>b</li></ul>');
  });
  test('kódblokk', () => {
    expect(markdownToHtml('```js\na < b\n```')).toContain('a &lt; b');
  });
  test('veszélyes hivatkozásból csak a szöveg marad', () => {
    expect(markdownToHtml('[katt](javascript:alert)')).toBe('<p>katt</p>');
    expect(markdownToHtml('[katt](data:text/html,x)')).toBe('<p>katt</p>');
  });
});

describe('Moodle XML export', () => {
  const doc = questions => {
    const xml = new DOMParser().parseFromString(
      exportToMoodleXML({ title: 'T', topic: 'A & B', questions }), 'application/xml'
    );
    expect(xml.querySelector('parsererror')).toBeNull();
    return xml;
  };
  const q = (type, data, extra) => ({ type, text: 'K < 1 & "x"', data, points: 2, ...extra });

  test('minden típus érvényes XML-t ad, a megfelelő Moodle-típussal', () => {
    const xml = doc([
      q('single_choice', { options: ['a', 'b'], correctIndex: 1 }, { explanation: 'Mert' }),
      q('multiple_choice', { options: ['a', 'b', 'c'], correctIndices: [0, 2] }),
      q('true_false', { correctAnswer: false }),
      q('numeric', { correctAnswer: 3.5, unit: 'kg' }),
      q('matching', { pairs: [{ left: 'a', right: 'b' }] }),
      q('cloze', { text: 'A {0} és {1}', blanks: [
        { type: 'dropdown', options: ['x', 'y'], correctIndex: 1 }, { type: 'text', correctAnswer: 'z' }] }),
      q('essay', { responseRequired: true })
    ]);
    const nodes = [...xml.querySelectorAll('question')];
    expect(nodes.map(n => n.getAttribute('type'))).toEqual(
      ['category', 'multichoice', 'multichoice', 'truefalse', 'numerical', 'matching', 'cloze', 'essay']
    );
    const fractions = node => [...node.querySelectorAll('answer')].map(a => a.getAttribute('fraction'));
    expect(nodes[0].textContent).toContain('A & B');
    expect(fractions(nodes[1])).toEqual(['0', '100']);
    expect(nodes[1].querySelector('generalfeedback').textContent).toContain('Mert');
    expect(fractions(nodes[2])).toEqual(['50.00000', '0', '50.00000']);
    expect(nodes[4].querySelector('unit_name').textContent).toBe('kg');
    expect(nodes[6].querySelector('questiontext').textContent.trim())
      .toBe('A {1:MULTICHOICE:=y~x} és {1:SHORTANSWER:=z}');
  });
  const correctOf = correctAnswer => doc([q('true_false', { correctAnswer })])
    .querySelector('answer[fraction="100"]').textContent.trim();
  test('igaz válaszú kérdés megoldókulcsa', () => expect(correctOf(true)).toBe('true'));
  test('hamis válaszú kérdésnél nem fordulhat meg a megoldókulcs', () => expect(correctOf(false)).toBe('false'));
  knownBug('a "]]>" a kérdés szövegében nem ronthatja el az XML-t', () => {
    doc([q('true_false', { correctAnswer: true }, { text: 'a[b[0]]> 1' })]);
  });
});
