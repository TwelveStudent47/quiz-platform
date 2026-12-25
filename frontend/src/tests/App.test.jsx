import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../App';
import AIQuizGenerator from '../components/ai/AIQuizGenerator';
import { mockApi, dbQuestion, withToasts, answerDialog } from './testUtils';

const user = { id: 1, name: 'Kiss Anna', preferences: { showTopicStats: false } };
const quiz = { id: 5, title: 'Biológia', topic: 'Sejtek', question_count: '1', created_at: '2026-01-01T00:00:00Z' };
const attempt = {
  id: 9, quiz_id: 5, quiz_title: 'Biológia', score: 1, total_points: 2, percentage: '50.00',
  time_spent: 65, completed_at: '2026-01-02T00:00:00Z'
};
const routes = {
  'GET /auth/user': user,
  'GET /api/quizzes': [quiz],
  'GET /api/history': [attempt],
  'GET /api/ai/usage': { plan: 'free', quota_limit: 3, quota_used: 1, remaining: 2, reset_date: '2026-02-01' }
};

beforeEach(() => window.history.replaceState(null, '', '#/'));

async function openApp(extra = {}) {
  const api = mockApi({ ...routes, ...extra });
  render(<App />);
  await screen.findByText('Legutóbbi eredmények');
  await screen.findAllByTitle('Teszt törlése');
  return api;
}

test('belépés nélkül a bejelentkezőoldal jelenik meg', async () => {
  const api = mockApi({});
  render(<App />);
  expect(await screen.findByText(/Belépés Google-fiókkal/)).toBeInTheDocument();
  expect(api.find('GET', '/api/quizzes')).toBeUndefined();
});

test('kezdőlap: kvízek és eredmények', async () => {
  await openApp();
  expect(screen.getByText('50%')).toBeInTheDocument();
  expect(screen.getByText('1/2 pont')).toBeInTheDocument();
  expect(screen.getAllByText('Kiss Anna').length).toBeGreaterThan(0);
});

test('keresés', async () => {
  const api = await openApp();
  fireEvent.change(screen.getByPlaceholderText(/Keresés címre/), { target: { value: 'bio' } });
  await waitFor(() => expect(api.find('GET', '/api/quizzes?search=bio')).toBeTruthy());
});

test('a friss, még ki nem töltött teszt is látszik a kezdőlapon, legelöl', async () => {
  const fresh = { ...quiz, id: 6, title: 'Friss teszt', created_at: '2026-01-03T00:00:00Z' };
  const older = Array.from({ length: 6 }, (_, i) => ({ ...quiz, id: 10 + i, title: `Régi ${i}`, created_at: `2025-01-0${i + 1}T00:00:00Z` }));
  mockApi({ ...routes, 'GET /api/quizzes': [...older, quiz, fresh] });
  render(<App />);
  await screen.findByText('Friss teszt');
  const titles = screen.getAllByTitle('Teszt törlése').map(b => b.closest('.h-full').querySelector('h3').textContent);
  expect(titles).toEqual(['Friss teszt', 'Biológia', 'Régi 5', 'Régi 4', 'Régi 3']);
  fireEvent.change(screen.getByPlaceholderText(/Keresés címre/), { target: { value: 'x' } });
  await waitFor(() => expect(screen.getAllByTitle('Teszt törlése')).toHaveLength(8));
});

test('kitöltés után azonnal megnézhetők a válaszok', async () => {
  const api = await openApp({
    'GET /api/quizzes/5/play': { quiz, questions: [dbQuestion(1, 'essay', {})] },
    'POST /api/submit': attempt,
    'GET /api/attempts/9': { ...attempt, answers: {}, questions: [dbQuestion(1, 'essay', {}, { question_text: 'Visszanézett kérdés' })] }
  });
  fireEvent.click(screen.getByText('Indítás'));
  fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'válasz' } });
  fireEvent.click(screen.getByText('Beküldés'));
  fireEvent.click(await screen.findByText('Válaszok megtekintése'));
  expect(await screen.findByText('Visszanézett kérdés')).toBeInTheDocument();
  expect(api.calls.filter(c => c.path === '/api/history')).toHaveLength(2);
});

test('törlés csak megerősítés után', async () => {
  const api = await openApp({ 'DELETE /api/quizzes/5': { success: true } });
  fireEvent.click(screen.getByTitle('Teszt törlése'));
  await answerDialog('Mégse');
  expect(api.find('DELETE', '/api/quizzes/5')).toBeUndefined();
  fireEvent.click(screen.getByTitle('Teszt törlése'));
  await answerDialog('Törlés');
  await waitFor(() => expect(screen.queryByTitle('Teszt törlése')).toBeNull());
  expect(api.find('DELETE', '/api/quizzes/5')).toBeTruthy();
});

test('kvíz indítása a kezdőlapról', async () => {
  await openApp({ 'GET /api/quizzes/5/play': { quiz, questions: [dbQuestion(1, 'essay', {})] } });
  fireEvent.click(screen.getByText('Indítás'));
  expect(await screen.findByText('Beküldés')).toBeInTheDocument();
});

test('eredmény visszanézése', async () => {
  await openApp({ 'GET /api/attempts/9': {
    ...attempt, answers: { 1: true }, questions: [dbQuestion(1, 'true_false', { correctAnswer: true }, { question_text: 'A sejt él?' })]
  } });
  fireEvent.click(screen.getByText('Visszanézés'));
  expect(await screen.findByText('A sejt él?')).toBeInTheDocument();
});

test('szerkesztés megnyitása betölti a kvízt', async () => {
  await openApp({ 'GET /api/quizzes/5': { quiz, questions: [dbQuestion(1, 'essay', {})] } });
  fireEvent.click(screen.getByTitle('Teszt szerkesztése'));
  expect(await screen.findByText('Teszt szerkesztése', { selector: 'h1' })).toBeInTheDocument();
  expect(await screen.findByDisplayValue('Biológia')).toBeInTheDocument();
});

test('összes teszt és összes eredmény nézet', async () => {
  await openApp();
  fireEvent.click(screen.getByText('Összes teszt'));
  expect(await screen.findByText('1 teszt összesen')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Kezdőlap'));
  fireEvent.click(await screen.findByText('Összes eredmény'));
  expect(await screen.findByText('1 próbálkozás összesen')).toBeInTheDocument();
  expect(screen.getByText('👍 Átlagos')).toBeInTheDocument();
  expect(screen.getByText('1:05')).toBeInTheDocument();
});

test('témaköri statisztika bekapcsolása és mentése', async () => {
  const api = await openApp({
    'PUT /api/user/preferences': { success: true },
    'GET /api/stats/topics': [{ topic: 'Genetika', attempt_count: 2, avg_percentage: 55, best_percentage: 80 }]
  });
  fireEvent.click(document.querySelector('.lucide-settings').closest('button'));
  fireEvent.click(await screen.findByRole('checkbox'));
  expect(await screen.findByText('Genetika')).toBeInTheDocument();
  expect(api.find('PUT', '/api/user/preferences').body).toEqual({ preferences: { showTopicStats: true } });
});

describe('navigáció', () => {
  const play = { 'GET /api/quizzes/5/play': { quiz, questions: [dbQuestion(1, 'essay', {})] } };

  test('félbehagyott kitöltésből csak megerősítés után lép ki', async () => {
    await openApp(play);
    fireEvent.click(screen.getByText('Indítás'));
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'fontos' } });
    fireEvent.click(screen.getByText('Tesztek'));
    await answerDialog('Maradok');
    expect(screen.getByRole('textbox')).toHaveValue('fontos');
    fireEvent.click(screen.getByText('Tesztek'));
    await answerDialog('Kilépés');
    expect(await screen.findByText('1 teszt összesen')).toBeInTheDocument();
  });

  test('a böngésző Vissza gombja az előző oldalra visz', async () => {
    await openApp();
    fireEvent.click(screen.getByText('Tesztek'));
    await screen.findByText('1 teszt összesen');
    fireEvent.click(screen.getByText('Eredmények'));
    await screen.findByText('1 próbálkozás összesen');
    window.history.back();
    expect(await screen.findByText('1 teszt összesen')).toBeInTheDocument();
  });

  test('a Vissza gomb sem dobja el kérdés nélkül a válaszokat', async () => {
    await openApp(play);
    fireEvent.click(screen.getByText('Indítás'));
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'fontos' } });
    window.history.back();
    await answerDialog('Maradok');
    expect(screen.getByRole('textbox')).toHaveValue('fontos');
    await waitFor(() => expect(window.location.hash).toBe('#/quiz'));
  });

  test('szerkesztés után az Új teszt üres űrlapot nyit', async () => {
    await openApp({ 'GET /api/quizzes/5': { quiz, questions: [dbQuestion(1, 'essay', {})] } });
    fireEvent.click(screen.getByTitle('Teszt szerkesztése'));
    await screen.findByDisplayValue('Biológia');
    fireEvent.click(screen.getByText('Új teszt'));
    expect(await screen.findByText('Kérdések AI-val')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Biológia')).toBeNull();
  });

  test('keresés és törlés a Tesztek oldalon', async () => {
    const api = await openApp({ 'GET /api/quizzes': [quiz, { ...quiz, id: 6, title: 'Törik', topic: 'Matek' }], 'DELETE /api/quizzes/6': { success: true } });
    fireEvent.click(screen.getByText('Tesztek'));
    await screen.findByText('2 teszt összesen');
    fireEvent.change(screen.getByPlaceholderText(/Keresés címre/), { target: { value: 'matek' } });
    await waitFor(() => expect(screen.queryByText('Biológia')).toBeNull());
    fireEvent.click(screen.getByTitle('Teszt törlése'));
    await answerDialog('Törlés');
    await waitFor(() => expect(screen.queryByText('Törik')).toBeNull());
    expect(api.find('DELETE', '/api/quizzes/6')).toBeTruthy();
  });
});

describe('feltöltés', () => {
  const pick = async name => {
    fireEvent.click(screen.getByText('Importálás'));
    await screen.findByText('Teszt importálása');
    fireEvent.change(document.querySelector('input[type=file]'), { target: { files: [new File(['x'], name)] } });
  };
  test('nem támogatott fájl nem választható ki', async () => {
    await openApp();
    await pick('kep.png');
    expect(await screen.findByText(/Csak JSON vagy Moodle XML/)).toBeInTheDocument();
    expect(screen.queryByText('kep.png')).toBeNull();
  });
  test('JSON mentése', async () => {
    const api = await openApp({ 'POST /api/upload': { success: true } });
    await pick('kviz.json');
    expect(screen.queryByText('Megnyitás a szerkesztőben')).toBeNull();
    fireEvent.click(screen.getByText('Importálás és mentés'));
    expect(await screen.findByText('Legutóbbi eredmények')).toBeInTheDocument();
    expect(api.find('POST', '/api/upload').body.get('file').name).toBe('kviz.json');
  });
  test('Moodle XML betöltése a szerkesztőbe', async () => {
    await openApp({ 'POST /api/parse-xml': {
      title: 'Importált', topic: '', description: '', timeLimit: null, questions: [{ type: 'essay', text: 'Fejtsd ki', data: {} }]
    } });
    await pick('moodle.xml');
    fireEvent.click(screen.getByText('Megnyitás a szerkesztőben'));
    expect(await screen.findByDisplayValue('Importált')).toBeInTheDocument();
    expect(screen.getByText('Fejtsd ki')).toBeInTheDocument();
  });
});

describe('AI-generálás', () => {
  const setup = reply => {
    const api = mockApi({ ...routes, 'POST /api/ai/generate-quiz': reply });
    const onGenerate = jest.fn();
    render(withToasts(<AIQuizGenerator onGenerate={onGenerate} onClose={() => {}} />));
    fireEvent.change(screen.getByPlaceholderText(/pl. Biológia/), { target: { value: 'Bolygók' } });
    return { api, onGenerate, start: () => fireEvent.click(screen.getByText('Teszt Generálása')) };
  };
  test('a beállításokat elküldi, a kérdéseket továbbadja', async () => {
    const data = { title: 'AI', questions: [{ type: 'essay', text: 'K', data: {} }] };
    const { api, onGenerate, start } = setup(data);
    fireEvent.click(screen.getByText(/Nehéz$/));
    fireEvent.click(screen.getByLabelText('Számos'));
    start();
    await waitFor(() => expect(onGenerate).toHaveBeenCalledWith(data), { timeout: 2000 });
    expect(api.find('POST', '/api/ai/generate-quiz').body).toMatchObject({
      topic: 'Bolygók', questionCount: 10, difficulty: 'hard',
      questionTypes: ['single_choice', 'multiple_choice', 'true_false', 'numeric']
    });
  });
  test('kérdéstípus nélkül nem indul el', async () => {
    const { api, start } = setup({});
    ['Egy válaszos', 'Több válaszos', 'Igaz/Hamis'].forEach(l => fireEvent.click(screen.getByLabelText(l)));
    start();
    expect(await screen.findByText('Válassz ki legalább egy kérdés típust!')).toBeInTheDocument();
    expect(api.find('POST', '/api/ai/generate-quiz')).toBeUndefined();
  });
  test('hibánál üzenetet mutat, és újra próbálható', async () => {
    const { onGenerate, start } = setup({ __status: 500 });
    start();
    expect(await screen.findByText(/Hiba történt a generálás során/)).toBeInTheDocument();
    expect(onGenerate).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText('Teszt Generálása')).toBeEnabled());
  });
  test('elfogyott kvótánál a kvótáról szóló üzenet jelenik meg', async () => {
    const { start } = setup({ __status: 429, error: 'AI Quota Exceeded', message: 'Elérted a havi 3 ingyenes AI teszt limitet.' });
    start();
    expect(await screen.findByText(/^Elérted a havi 3 ingyenes/)).toBeInTheDocument();
  });
});
