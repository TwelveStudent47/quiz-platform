import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CreateQuizView from '../components/quiz/CreateQuizView';
import { compressImage } from '../utils/image';
import { mockApi, dbQuestion, withToasts, answerDialog } from './testUtils';

const type = (placeholder, value) => fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
const drawerSave = () => fireEvent.click(screen.getByRole('button', { name: 'Mentés' }));

async function addQuestion(text, questionType) {
  fireEvent.click(screen.queryByText('Kérdés írása kézzel') || screen.getByText('Új kérdés'));
  await screen.findByText('Kérdés szerkesztése');
  type(/Írd ide a kérdést/, text);
  if (questionType) {
    fireEvent.change(screen.getByDisplayValue('Egy válaszos'), { target: { value: questionType } });
  }
}

function setup(props = {}, routes = {}) {
  const api = mockApi({ 'POST /api/create-quiz': { success: true, quizId: 1 }, 'PUT /api/quizzes/5': {}, ...routes });
  const onCreateSuccess = jest.fn();
  render(withToasts(<CreateQuizView onCreateSuccess={onCreateSuccess} {...props} />));
  const save = async (label = 'Teszt mentése') => {
    fireEvent.click(screen.getByText(label));
    await waitFor(() => expect(onCreateSuccess).toHaveBeenCalled());
    return api.calls.at(-1).body;
  };
  return { api, onCreateSuccess, save };
}

test('új kvíz elkészítése az űrlaptól a mentésig', async () => {
  const { save } = setup();
  type('pl. Másodfokú egyenletek', ' Földrajz ');
  fireEvent.click(screen.getByLabelText(/Időkorlát/));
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
  type('pl. Másodfokú egyenletek', 'Cím');
  await addQuestion('Üres válaszok');
  drawerSave();
  fireEvent.click(screen.getByText('Teszt mentése'));
  expect(await screen.findByText(/^Hiányos kérdés: 1\./)).toBeInTheDocument();
  expect(screen.getByText('Hiányos: van üres válaszlehetőség')).toBeInTheDocument();
  expect(api.find('POST', '/api/create-quiz')).toBeUndefined();
});

test('a második kérdés is felvehető az alsó sávból, a lista végére kerül', async () => {
  const { save } = setup();
  type('pl. Másodfokú egyenletek', 'Cím');
  await addQuestion('Első', 'essay');
  drawerSave();
  await addQuestion('Második', 'essay');
  drawerSave();
  expect(await screen.findByText('2. kérdés hozzáadva')).toBeInTheDocument();
  expect((await save()).questions.map(q => q.text)).toEqual(['Első', 'Második']);
});

test('egy hiányos kérdés is megállítja a mentést, nem marad ki szó nélkül', async () => {
  const { api } = setup({ editQuiz: { isNew: true, quiz: { title: 'X' }, questions: [
    { type: 'essay', text: 'Jó', data: {} }, { type: 'numeric', text: 'Megoldás nélküli', data: {} }
  ] } });
  fireEvent.click(screen.getByText('Teszt mentése'));
  expect(await screen.findByText(/^Hiányos kérdés: 2\./)).toBeInTheDocument();
  expect(api.find('POST', '/api/create-quiz')).toBeUndefined();
});

test('a szerkesztőpanel bezárása rákérdez a módosításokra, és elvetéskor nem ment', async () => {
  setup({ editQuiz: { isNew: true, quiz: { title: 'X' }, questions: [{ type: 'essay', text: 'Eredeti', data: {} }] } });
  fireEvent.click(screen.getByText('Eredeti'));
  type(/Írd ide a kérdést/, 'Átírt');
  fireEvent.click(screen.getByLabelText('Bezárás'));
  await answerDialog('Elvetés');
  await waitFor(() => expect(screen.queryByText('Kérdés szerkesztése')).toBeNull());
  expect(screen.getByText('Eredeti')).toBeInTheDocument();
});

test('meglévő kvíz szerkesztése', async () => {
  const { save, api } = setup({ editQuiz: {
    quiz: { id: 5, title: 'Régi', topic: 'T', description: '', time_limit: 15 },
    questions: [dbQuestion(1, 'true_false', { correctAnswer: true }, { explanation: 'E' })]
  } });
  type('pl. Másodfokú egyenletek', 'Új');
  const body = await save();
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
  fireEvent.click(screen.getByText('Teszt mentése'));
  expect(await screen.findByText(/Szerverhiba/)).toBeInTheDocument();
  expect(onCreateSuccess).not.toHaveBeenCalled();
});

test('típusváltás: a több válaszos megőrzi a válaszokat', async () => {
  const { save } = setup();
  type('pl. Másodfokú egyenletek', 'Cím');
  await addQuestion('K');
  ['a', 'b', 'c', 'd'].forEach((option, i) => type(`Válasz ${i + 1}`, option));
  fireEvent.change(screen.getByDisplayValue('Egy válaszos'), { target: { value: 'multiple_choice' } });
  fireEvent.click(screen.getAllByRole('checkbox').at(-1));
  drawerSave();
  expect((await save()).questions[0]).toMatchObject({
    type: 'multiple_choice', data: { options: ['a', 'b', 'c', 'd'], correctIndices: [0, 3] }
  });
});

describe('kép feltöltése', () => {
  const file = (size, mime = 'image/png') => {
    const f = new File(['x'], 'kep', { type: mime });
    Object.defineProperty(f, 'size', { value: size });
    return f;
  };
  const MB = 1024 * 1024;

  test.each([
    ['túl nagy', file(11 * MB), 'A kép mérete maximum 10 MB lehet!'],
    ['nem kép', file(10, 'text/plain'), 'Csak képfájlokat tölthetsz fel!']
  ])('%s fájl nem kerül a kérdésbe', async (_, bad, message) => {
    setup();
    await addQuestion('Képes');
    fireEvent.change(document.querySelector('input[type=file]'), { target: { files: [bad] } });
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByAltText('Preview')).toBeNull();
  });

  test('a 3 MB-os képet lekicsinyíti, az arányokat megtartja', async () => {
    const original = global.Image;
    URL.createObjectURL = () => 'blob:kep';
    URL.revokeObjectURL = jest.fn();
    global.Image = class { width = 3200; height = 1800; set src(_) { setTimeout(() => this.onload()); } };
    const ctx = { fillRect: jest.fn(), drawImage: jest.fn() };
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
    jest.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,kicsi');
    try {
      await expect(compressImage(file(3 * MB))).resolves.toBe('data:image/jpeg;base64,kicsi');
      expect(ctx.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 800, 450);
      const { save } = setup();
      type('pl. Másodfokú egyenletek', 'Cím');
      await addQuestion('Képes', 'essay');
      fireEvent.change(document.querySelector('input[type=file]'), { target: { files: [file(3 * MB)] } });
      expect(await screen.findByAltText('Preview')).toBeInTheDocument();
      drawerSave();
      expect((await save()).questions[0].image).toBe('data:image/jpeg;base64,kicsi');
    } finally {
      global.Image = original;
      jest.restoreAllMocks();
    }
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

test('a kitöltendő típusra váltott kérdésben van kitölthető hely', async () => {
  const { save } = setup();
  type('pl. Másodfokú egyenletek', 'Cím');
  await addQuestion('A főváros neve');
  ['a', 'b', 'c', 'd'].forEach((option, i) => type(`Válasz ${i + 1}`, option));
  fireEvent.change(screen.getByDisplayValue('Egy válaszos'), { target: { value: 'cloze' } });
  drawerSave();
  expect((await save()).questions[0].data.text).toContain('{0}');
});

test('válasz törlésekor a helyes válasz jelölése nem mutathat a semmibe', async () => {
  const { save } = setup({ editQuiz: { isNew: true, quiz: { title: 'X' }, questions: [
    { type: 'single_choice', text: 'Törlős', data: { options: ['a', 'b', 'c'], correctIndex: 2 } }
  ] } });
  fireEvent.click(screen.getByText('Törlős'));
  const minus = document.querySelector('.lucide-minus').closest('button');
  fireEvent.click(minus);
  drawerSave();
  const { data } = (await save()).questions[0];
  expect(data.options).toHaveLength(2);
  expect(data.correctIndex).toBeLessThan(2);
});

test('a Moodle-export nem hagyhatja ki szó nélkül a kitöltendő és esszé kérdéseket', async () => {
  let exported;
  URL.createObjectURL = blob => { exported = blob; return 'blob:x'; };
  URL.revokeObjectURL = () => {};
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  setup({ editQuiz: { isNew: true, quiz: { title: 'X' }, questions: [
    { type: 'numeric', text: 'N', data: { correctAnswer: 1 } }, { type: 'essay', text: 'E', data: {} }
  ] } });
  fireEvent.click(screen.getByText('Moodle-export'));
  const xml = await new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(exported);
  });
  expect(xml).toContain('type="numerical"');
  expect(await screen.findByText(/1 kérdés kimaradt/)).toBeInTheDocument();
});

test('kérdés törlése a szerkesztőpanelből nem omlasztja össze az oldalt', async () => {
  setup({ editQuiz: { isNew: true, quiz: { title: 'X' }, questions: [
    { type: 'essay', text: 'Első', data: {} }, { type: 'essay', text: 'Második', data: {} }
  ] } });
  fireEvent.click(screen.getByText('Második'));
  const buttons = screen.getAllByRole('button');
  const saveIndex = buttons.findIndex(b => b.textContent.trim() === 'Mentés');
  fireEvent.click(buttons[saveIndex + 1]);
  await answerDialog('Törlés');
  await waitFor(() => expect(screen.queryByText('Második')).toBeNull());
  expect(screen.getByText('Első')).toBeInTheDocument();
});
