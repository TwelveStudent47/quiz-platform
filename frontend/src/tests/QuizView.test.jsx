import { Component } from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import QuizView from '../components/quiz/QuizView';
import { mockApi, dbQuestion, withToasts, answerDialog } from './testUtils';

// Az oldal összeomlását elkapja, hogy a teszt ellenőrizni tudja.
class Boundary extends Component {
  state = { crashed: false };
  static getDerivedStateFromError() { return { crashed: true }; }
  render() { return this.state.crashed ? 'ÖSSZEOMLOTT' : this.props.children; }
}

const RESULT = { percentage: '100.00', score: 1, total_points: 1, time_spent: 65 };
const quiz = { id: 7 };

async function setup(questions, { time_limit = null, submit = RESULT } = {}) {
  const api = mockApi({
    'GET /api/quizzes/7/play': { quiz: { id: 7, title: 'Próba', time_limit }, questions },
    'POST /api/submit': submit
  });
  const onComplete = jest.fn();
  const onReview = jest.fn();
  const onSubmitted = jest.fn();
  render(withToasts(<Boundary><QuizView {...{ quiz, onComplete, onReview, onSubmitted }} /></Boundary>));
  await screen.findByText('Próba');
  const submitted = async () => {
    fireEvent.click(screen.getByText('Beküldés'));
    await waitFor(() => expect(api.find('POST', '/api/submit')).toBeTruthy());
    return api.find('POST', '/api/submit').body.answers;
  };
  return { api, onComplete, onReview, onSubmitted, submitted };
}

afterEach(() => { jest.useRealTimers(); });

test('kevert válaszoknál is az eredeti sorszámot küldi be', async () => {
  jest.spyOn(Math, 'random').mockReturnValue(0);
  const { submitted } = await setup([dbQuestion(1, 'single_choice', { options: ['alma', 'körte', 'szilva'] })]);
  const shown = screen.getAllByRole('button').map(b => b.textContent).filter(t => /^[ABC]\./.test(t));
  expect(shown[0]).not.toContain('alma');
  fireEvent.click(screen.getByRole('button', { name: /szilva/ }));
  expect(await submitted()).toEqual({ 1: 2 });
  Math.random.mockRestore();
});

test('több válasz jelölése és visszavonása', async () => {
  const { submitted } = await setup([dbQuestion(1, 'multiple_choice', { options: ['alma', 'körte', 'szilva'] })]);
  for (const name of [/alma/, /körte/, /szilva/, /körte/]) fireEvent.click(screen.getByText(name));
  expect((await submitted())[1].sort()).toEqual([0, 2]);
});

test('párosítás', async () => {
  const { submitted } = await setup([dbQuestion(1, 'matching', {
    pairs: [{ left: 'kutya' }, { left: 'macska' }], rightItems: ['cat', 'dog']
  })]);
  const [first, second] = screen.getAllByRole('combobox');
  fireEvent.change(first, { target: { value: 'dog' } });
  fireEvent.change(second, { target: { value: 'cat' } });
  expect(await submitted()).toEqual({ 1: { kutya: 'dog', macska: 'cat' } });
});

test('kitöltendő szöveg', async () => {
  const { submitted } = await setup([dbQuestion(1, 'cloze', {
    text: 'A {0} partján: {1}', blanks: [{ type: 'dropdown', options: ['Tisza', 'Duna'] }, { type: 'text' }]
  })]);
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Budapest' } });
  expect(await submitted()).toEqual({ 1: { 0: 1, 1: 'Budapest' } });
});

test('esszé: szószámlálás és korlátok jelzése', async () => {
  const { submitted } = await setup([dbQuestion(1, 'essay', { minWordLimit: 3, maxWordLimit: 4 })]);
  const area = screen.getByRole('textbox');
  fireEvent.change(area, { target: { value: 'csak kettő' } });
  expect(screen.getByText(/Minimum 3 szó szükséges/)).toBeInTheDocument();
  fireEvent.change(area, { target: { value: 'ez már pont öt szó' } });
  expect(screen.getByText(/Maximum 4 szó engedélyezett/)).toBeInTheDocument();
  expect(await submitted()).toEqual({ 1: { text: 'ez már pont öt szó', wordCount: 5 } });
});

test('lapozás megőrzi a választ; üresen nem küldhető be', async () => {
  jest.spyOn(Math, 'random').mockReturnValue(0.99);
  const { api } = await setup([
    dbQuestion(1, 'numeric', { unit: 'kg' }), dbQuestion(2, 'numeric', {})
  ]);
  fireEvent.click(screen.getByText('Következő'));
  expect(screen.getByText('Beküldés')).toBeDisabled();
  fireEvent.click(screen.getByText('Előző'));
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '3.5' } });
  fireEvent.click(screen.getByText('Következő'));
  fireEvent.click(screen.getByText('Előző'));
  expect(screen.getByRole('spinbutton')).toHaveValue(3.5);
  fireEvent.click(screen.getByText('Következő'));
  expect(screen.getByText('1 / 2 megválaszolva')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('1. kérdés, megválaszolva'));
  expect(screen.getByRole('spinbutton')).toHaveValue(3.5);
  fireEvent.click(screen.getByLabelText('2. kérdés, nincs megválaszolva'));
  // Hiányos beküldésnél rákérdez
  fireEvent.click(screen.getByText('Beküldés'));
  expect(await screen.findByText(/1 kérdésre még nem adtál/)).toBeInTheDocument();
  await answerDialog('Még megnézem');
  expect(api.find('POST', '/api/submit')).toBeUndefined();
  fireEvent.click(screen.getByText('Beküldés'));
  await answerDialog('Beküldöm');
  await waitFor(() => expect(api.find('POST', '/api/submit')).toBeTruthy());
  expect(Number(api.find('POST', '/api/submit').body.answers[1])).toBe(3.5);
  Math.random.mockRestore();
});

test('eredményoldal: visszanézés és visszalépés', async () => {
  const { submitted, onComplete, onReview, onSubmitted } = await setup([dbQuestion(1, 'essay', {})]);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'x' } });
  await submitted();
  expect(await screen.findByText('100%')).toBeInTheDocument();
  expect(screen.getByText(/1 perc 5 másodperc/)).toBeInTheDocument();
  expect(onSubmitted).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Válaszok megtekintése'));
  expect(onReview).toHaveBeenCalledWith(RESULT);
  fireEvent.click(screen.getByText(/Vissza a kezdőlapra/));
  expect(onComplete).toHaveBeenCalled();
});

test('sikertelen beküldés után a válasz megmarad', async () => {
  const { submitted } = await setup([dbQuestion(1, 'essay', {})], { submit: { __status: 500 } });
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'fontos válasz' } });
  await submitted();
  expect(await screen.findByRole('alert')).toHaveTextContent('Hiba történt a beküldés során');
  expect(screen.getByRole('textbox')).toHaveValue('fontos válasz');
});

test('az idő lejártakor magától beküldi a válaszokat', async () => {
  jest.useFakeTimers();
  const { api } = await setup([dbQuestion(1, 'essay', {})], { time_limit: 1 });
  expect(screen.getByText('1:00')).toBeInTheDocument();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'kész' } });
  for (let i = 0; i < 61; i++) await act(async () => { jest.advanceTimersByTime(1000); });
  expect(api.find('POST', '/api/submit').body.answers[1].text).toBe('kész');
});

test('üres kvíz megnyitása nem omlasztja össze az oldalt', async () => {
  mockApi({ 'GET /api/quizzes/7/play': { quiz: { id: 7, title: 'Üres' }, questions: [] } });
  const onComplete = jest.fn();
  render(<Boundary><QuizView quiz={quiz} onComplete={onComplete} /></Boundary>);
  expect(await screen.findByText(/még nincsenek kérdések/)).toBeInTheDocument();
  fireEvent.click(screen.getByText(/Vissza a kezdőlapra/));
  expect(onComplete).toHaveBeenCalled();
});

test('sikertelen betöltésnél hibaüzenet jelenik meg összeomlás helyett', async () => {
  mockApi({ 'GET /api/quizzes/7/play': { __status: 500 } });
  render(<Boundary><QuizView quiz={quiz} onComplete={() => {}} /></Boundary>);
  await screen.findByText(/hiba/i);
});
