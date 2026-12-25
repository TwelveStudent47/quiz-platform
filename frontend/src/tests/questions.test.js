import { getQuestionProblem, isAnswered, plainText } from '../utils/questions';

describe('hiányos kérdés felismerése', () => {
  const q = (type, data, text = 'Kérdés') => ({ type, text, data });

  test.each([
    ['egy válaszos', q('single_choice', { options: ['a', 'b'], correctIndex: 0 })],
    ['több válaszos', q('multiple_choice', { options: ['a', 'b'], correctIndices: [1] })],
    ['igaz/hamis, hamis megoldással', q('true_false', { correctAnswer: false })],
    ['számos, 0 megoldással', q('numeric', { correctAnswer: 0 })],
    ['illesztéses', q('matching', { pairs: [{ left: 'a', right: 'b' }, { left: 'c', right: 'd' }] })],
    ['kitöltendő', q('cloze', { text: 'A {0}', blanks: [{ type: 'text', correctAnswer: 'x' }] }, '')],
    ['esszé', q('essay', {})]
  ])('teljes: %s', (_, question) => expect(getQuestionProblem(question)).toBeNull());

  test.each([
    ['szöveg nélkül', q('essay', {}, ' '), /szövege/],
    ['üres válasz', q('single_choice', { options: ['a', ''], correctIndex: 0 }), /üres válaszlehetőség/],
    ['nem létező megoldás', q('single_choice', { options: ['a', 'b'], correctIndex: 5 }), /helyes válasz/],
    ['nincs jó válasz', q('multiple_choice', { options: ['a', 'b'], correctIndices: [] }), /helyes válasz/],
    ['nincs szám', q('numeric', { correctAnswer: '' }), /helyes válasz/],
    ['fél pár', q('matching', { pairs: [{ left: 'a', right: 'b' }, { left: 'c', right: '' }] }), /hiányos pár/],
    ['jel nélküli hely', q('cloze', { text: 'A', blanks: [{ type: 'text', correctAnswer: 'x' }] }), /\{0\}/]
  ])('hiányos: %s', (_, question, problem) => expect(getQuestionProblem(question)).toMatch(problem));
});

test('megválaszolt-e a kérdés', () => {
  const q = (question_type, question_data = {}) => ({ question_type, question_data });
  const matching = q('matching', { pairs: [{ left: 'a' }, { left: 'b' }] });
  const cloze = q('cloze', { blanks: [{}, {}] });
  expect(isAnswered(q('single_choice'), 0)).toBe(true);
  expect(isAnswered(q('true_false'), false)).toBe(true);
  expect(isAnswered(q('single_choice'), undefined)).toBe(false);
  expect(isAnswered(q('multiple_choice'), [])).toBe(false);
  expect(isAnswered(q('numeric'), '')).toBe(false);
  expect(isAnswered(matching, { a: 'x' })).toBe(false);
  expect(isAnswered(matching, { a: 'x', b: 'y' })).toBe(true);
  expect(isAnswered(cloze, { 0: 0 })).toBe(false);
  expect(isAnswered(cloze, { 0: 0, 1: 'x' })).toBe(true);
  expect(isAnswered(q('essay'), { text: ' ' })).toBe(false);
});

test('a listában nem látszanak a Markdown-jelek, a szorzás és az aláhúzás megmarad', () => {
  expect(plainText('**Mi** a `kód` és a [link](http://x)?')).toBe('Mi a kód és a link?');
  expect(plainText('2 * 3 * 4 és snake_case')).toBe('2 * 3 * 4 és snake_case');
});
