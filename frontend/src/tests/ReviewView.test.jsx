import { render, screen, fireEvent } from '@testing-library/react';
import ReviewView from '../components/quiz/ReviewView';
import { dbQuestion } from './testUtils';

const attempt = (questions, answers) => ({
  id: 1, quiz_title: 'Földrajz', score: 1, total_points: 2, total_questions: questions.length,
  percentage: '50.00', time_spent: 65, completed_at: '2026-01-02T10:00:00Z', questions, answers
});

test('összegzés, válaszok és bezárás', () => {
  const onClose = jest.fn();
  render(<ReviewView onClose={onClose} attempt={attempt([
    dbQuestion(1, 'single_choice', { options: ['Pécs', 'Budapest'], correctIndex: 1 }, { question_text: 'Főváros?' }),
    dbQuestion(2, 'numeric', { correctAnswer: 42, unit: 'km' })
  ], { 1: 0, 2: '40' })} />);
  expect(screen.getByText(/Földrajz/)).toBeInTheDocument();
  expect(screen.getByText('Főváros?')).toBeInTheDocument();
  expect(screen.getByText(/Budapest/)).toBeInTheDocument();
  expect(screen.getByText(/42 km/)).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button').at(-1));
  expect(onClose).toHaveBeenCalled();
});

test('minden kérdéstípus megjelenik válasz nélkül is', () => {
  const questions = [
    dbQuestion(1, 'single_choice', { options: ['a', 'b'], correctIndex: 0 }),
    dbQuestion(2, 'multiple_choice', { options: ['a', 'b'], correctIndices: [0] }),
    dbQuestion(3, 'true_false', { correctAnswer: true }),
    dbQuestion(4, 'numeric', { correctAnswer: 1 }),
    dbQuestion(5, 'matching', { pairs: [{ left: 'l', right: 'r' }], correctPairs: { 0: 0 } }),
    dbQuestion(6, 'cloze', { text: '{0}', blanks: [{ type: 'text', correctAnswer: 'megoldás' }] }),
    dbQuestion(7, 'essay', {})
  ];
  render(<ReviewView onClose={() => {}} attempt={attempt(questions, {})} />);
  for (const q of questions.filter(x => x.question_type !== 'cloze')) {
    expect(screen.getByText(q.question_text)).toBeInTheDocument();
  }
  expect(screen.getByText(/helyes: megoldás/)).toBeInTheDocument();
});

test('egyértelmű, mit jelölt a kitöltő és mi volt a helyes', () => {
  const single = dbQuestion(1, 'single_choice', { options: ['a', 'b', 'c'], correctIndex: 1 });
  const multi = dbQuestion(2, 'multiple_choice', { options: ['d', 'e', 'f'], correctIndices: [0, 1] });
  const labels = () => screen.queryAllByText(/jelölted|választottad|helyes válasz$/).map(el => el.textContent);
  const show = answers => render(<ReviewView onClose={() => {}} attempt={attempt([single, multi], answers)} />);

  let view = show({ 1: 0, 2: [0, 2] });
  expect(labels()).toEqual([
    '✗ Ezt jelölted, helytelen', '✓ Ez a helyes, de nem ezt választottad',
    '✓ Ezt jelölted, helyes', '✓ Helyes, de nem jelölted be', '✗ Ezt jelölted, helytelen'
  ]);
  view.unmount();
  show({ 1: 1 });
  expect(labels()).toEqual(['✓ Ezt jelölted, helyes', '✓ Helyes, de nem jelölted be', '✓ Helyes, de nem jelölted be']);
  expect(screen.getAllByText('Nem jelöltél meg választ.')).toHaveLength(1);
});

test('a magyarázat megjelenik a visszanézésnél', () => {
  render(<ReviewView onClose={() => {}} attempt={attempt(
    [dbQuestion(1, 'true_false', { correctAnswer: true }, { explanation: 'Mert így van.' })], { 1: true }
  )} />);
  expect(screen.getByText('Mert így van.')).toBeInTheDocument();
});
