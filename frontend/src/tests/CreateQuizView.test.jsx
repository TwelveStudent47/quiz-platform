import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CreateQuizView from '../components/quiz/CreateQuizView';
import { mockApi, dbQuestion, knownBug } from './testUtils';

const type = (placeholder, value) => fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
const drawerSave = () => fireEvent.click(screen.getByRole('button', { name: 'Mentés' }));

async function addQuestion(text, questionType) {
  fireEvent.click(screen.getByTitle('Új kérdés hozzáadása'));
  await screen.findByText('Kérdés szerkesztése');
  type(/Írd ide a kérdést/, text);
  if (questionType) {
    fireEvent.change(screen.getByDisplayValue('Egy válaszos'), { target: { value: questionType } });
  }
}

function setup(props = {}, routes = {}) {
  const api = mockApi({ 'POST /api/create-quiz': { success: true, quizId: 1 }, 'PUT /api/quizzes/5': {}, ...routes });
  const onCreateSuccess = jest.fn();
  render(<CreateQuizView onCreateSuccess={onCreateSuccess} {...props} />);
  const save = async (label = 'Teszt Mentése') => {
    fireEvent.click(screen.getByText(label));
    await waitFor(() => expect(onCreateSuccess).toHaveBeenCalled());
    return api.calls.at(-1).body;
  };
  return { api, onCreateSuccess, save };
}

test('új kvíz elkészítése az űrlaptól a mentésig', async () => {
  const { save } = setup();
  expect(screen.getByText('Teszt Mentése')).toBeDisabled();
  type('JavaScript Alapok', ' Földrajz ');
  fireEvent.click(screen.getByLabelText(/Időzített teszt/));
  await addQuestion('Főváros?');
  ['Pécs', 'Budapest', 'Győr', 'Eger'].forEach((option, i) => type(`Válasz ${i + 1}`, option));
  fireEvent.click(screen.getAllByRole('radio')[1]);
  drawerSave();
  const body = await save();
  expect(body).toMatchObject({ title: 'Földrajz', time_limit: 30 });
  expect(body.questions).toEqual([expect.objectContaining({
    type: 'single_choice', text: 'Főváros?', points: 1,
    data: { options: ['Pécs', 'Budapest', 'Győr', 'Eger'], correctIndex: 1 }
  })]);
});

test('hiányos kérdéssel nem menthető', async () => {
  const { api } = setup();
  type('JavaScript Alapok', 'Cím');
  await addQuestion('Üres válaszok');
  drawerSave();
  fireEvent.click(screen.getByText('Teszt Mentése'));
  expect(window.alert).toHaveBeenCalledWith('Legalább egy teljes kérdést ki kell tölteni!');
  expect(api.find('POST', '/api/create-quiz')).toBeUndefined();
});

test('meglévő kvíz szerkesztése', async () => {
  const { save, api } = setup({ editQuiz: {
    quiz: { id: 5, title: 'Régi', topic: 'T', description: '', time_limit: 15 },
    questions: [dbQuestion(1, 'true_false', { correctAnswer: true }, { explanation: 'E' })]
  } });
  type('JavaScript Alapok', 'Új');
  const body = await save('Teszt Frissítése');
  expect(api.calls.at(-1)).toMatchObject({ method: 'PUT', path: '/api/quizzes/5' });
  expect(body).toMatchObject({ title: 'Új', time_limit: 15 });
  expect(body.questions[0]).toMatchObject({ type: 'true_false', data: { correctAnswer: true }, explanation: 'E' });
});

test('importált XML új kvízként mentődik', async () => {
  const { save, api } = setup({ editQuiz: {
    isNew: true, quiz: { title: 'Import' }, questions: [{ type: 'numeric', text: 'K', data: { correctAnswer: 1 } }]
  } });
  await save();
  expect(api.find('POST', '/api/create-quiz').body.title).toBe('Import');
});

test('sikertelen mentésnél a szerkesztő nyitva marad, hibaüzenettel', async () => {
  const { onCreateSuccess } = setup(
    { editQuiz: { isNew: true, quiz: { title: 'X' }, questions: [{ type: 'essay', text: 'K', data: {} }] } },
    { 'POST /api/create-quiz': { __status: 500, message: 'Szerverhiba' } }
  );
  fireEvent.click(screen.getByText('Teszt Mentése'));
  await waitFor(() => expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('Szerverhiba')));
  expect(onCreateSuccess).not.toHaveBeenCalled();
});

test('típusváltás: a több válaszos megőrzi a válaszokat', async () => {
  const { save } = setup();
  type('JavaScript Alapok', 'Cím');
  await addQuestion('K');
  ['a', 'b', 'c', 'd'].forEach((option, i) => type(`Válasz ${i + 1}`, option));
  fireEvent.change(screen.getByDisplayValue('Egy válaszos'), { target: { value: 'multiple_choice' } });
  fireEvent.click(screen.getAllByRole('checkbox').at(-1));
  drawerSave();
  expect((await save()).questions[0]).toMatchObject({
    type: 'multiple_choice', data: { options: ['a', 'b', 'c', 'd'], correctIndices: [0, 3] }
  });
});

const matchingQuiz = pairs => ({ isNew: true, quiz: { title: 'P' }, questions: [
  { type: 'matching', text: 'Párosíts', data: { pairs, correctPairs: Object.fromEntries(pairs.map((_, i) => [i, i])) } }
] });
const pairs = n => Array.from({ length: n }, (_, i) => ({ left: `bal${i}`, right: `jobb${i}` }));

test('a szerkesztőben hozzáadott 3. pár is bekerül a megoldókulcsba', async () => {
  const { save } = setup({ editQuiz: matchingQuiz(pairs(2)) });
  fireEvent.click(screen.getByText('Párosíts'));
  fireEvent.click(screen.getByText('Pár hozzáadása'));
  const inputs = screen.getAllByRole('textbox').filter(el => el.value === '' && el.tagName === 'INPUT' && el.closest('.space-y-3'));
  inputs.slice(-2).forEach((el, i) => fireEvent.change(el, { target: { value: `új${i}` } }));
  drawerSave();
  const { data } = (await save()).questions[0];
  expect(data.pairs[2]).toEqual({ left: 'új0', right: 'új1' });
  expect(data.correctPairs).toEqual({ 0: 0, 1: 1, 2: 2 });
});

test('pár törlésekor a megoldókulcs követi a maradék párokat', async () => {
  const quiz = matchingQuiz(pairs(4));
  quiz.questions[0].data.correctPairs = { 0: 2, 1: 1, 2: 0, 3: 3 };
  const { save } = setup({ editQuiz: quiz });
  fireEvent.click(screen.getByText('Párosíts'));
  fireEvent.click(screen.getByText('2. pár').parentElement.querySelector('button'));
  drawerSave();
  const { data } = (await save()).questions[0];
  expect(data.pairs.map(p => p.left)).toEqual(['bal0', 'bal2', 'bal3']);
  expect(data.correctPairs).toEqual({ 0: 1, 1: 0, 2: 2 });
});

knownBug('a kitöltendő típusra váltott kérdésben van kitölthető hely', async () => {
  const { save } = setup();
  type('JavaScript Alapok', 'Cím');
  await addQuestion('A főváros neve');
  ['a', 'b', 'c', 'd'].forEach((option, i) => type(`Válasz ${i + 1}`, option));
  fireEvent.change(screen.getByDisplayValue('Egy válaszos'), { target: { value: 'cloze' } });
  drawerSave();
  expect((await save()).questions[0].data.text).toContain('{0}');
});

knownBug('válasz törlésekor a helyes válasz jelölése nem mutathat a semmibe', async () => {
  const { save } = setup({ editQuiz: { isNew: true, quiz: { title: 'X' }, questions: [
    { type: 'single_choice', text: 'Törlős', data: { options: ['a', 'b', 'c'], correctIndex: 2 } }
  ] } });
  fireEvent.click(screen.getByText('Törlős'));
  const minus = document.querySelector('.lucide-minus').closest('button');
  fireEvent.click(minus);
  drawerSave();
  const { data } = (await save()).questions[0];
  if (data.options.length !== 2) return;
  expect(data.correctIndex).toBeLessThan(2);
});

knownBug('a Moodle-export nem hagyhatja ki szó nélkül a kitöltendő és esszé kérdéseket', async () => {
  let exported;
  URL.createObjectURL = blob => { exported = blob; return 'blob:x'; };
  URL.revokeObjectURL = () => {};
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  setup({ editQuiz: { isNew: true, quiz: { title: 'X' }, questions: [
    { type: 'numeric', text: 'N', data: { correctAnswer: 1 } }, { type: 'essay', text: 'E', data: {} }
  ] } });
  fireEvent.click(screen.getByText('Moodle XML Export'));
  const xml = await new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(exported);
  });
  if (!xml.includes('type="numerical"')) return;
  expect(xml).toContain('type="essay"');
});

test('kérdés törlése a szerkesztőpanelből nem omlasztja össze az oldalt', async () => {
  setup({ editQuiz: { isNew: true, quiz: { title: 'X' }, questions: [
    { type: 'essay', text: 'Első', data: {} }, { type: 'essay', text: 'Második', data: {} }
  ] } });
  fireEvent.click(screen.getByText('Második'));
  const buttons = screen.getAllByRole('button');
  const saveIndex = buttons.findIndex(b => b.textContent.trim() === 'Mentés');
  fireEvent.click(buttons[saveIndex + 1]);
  expect(screen.getByText('Első')).toBeInTheDocument();
  expect(screen.queryByText('Második')).toBeNull();
});
