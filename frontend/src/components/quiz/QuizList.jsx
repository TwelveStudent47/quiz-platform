import React from 'react';
import { Clock } from 'lucide-react';
import Card, { CardBody } from '../common/Card';
import QuizCard from './QuizCard';

const VISIBLE_COUNT = 5;

const QuizList = ({ quizzes, history, searchTerm, onStartQuiz, onDeleteQuiz, onEditQuiz }) => {
  // Legfrissebb elöl: a létrehozás, a szerkesztés és a kitöltés is számít
  const lastActivity = (quiz) => Math.max(
    ...[quiz.created_at, quiz.updated_at, ...history.filter(a => a.quiz_id === quiz.id).map(a => a.completed_at)]
      .filter(Boolean)
      .map(date => new Date(date).getTime())
  );

  const sorted = [...quizzes].sort((a, b) => lastActivity(b) - lastActivity(a));
  const visibleQuizzes = searchTerm ? sorted : sorted.slice(0, VISIBLE_COUNT);

  return (
    <Card>
      <CardBody>
        <h2 className="text-xl font-bold text-gray-800 dark:text-white mb-4 flex items-center gap-2 transition-colors">
          <Clock className="w-5 h-5 text-gray-800 dark:text-white" />
          {searchTerm ? 'Találatok' : 'Legutóbbi Tesztek'}
        </h2>
        <div className="space-y-3">
          {visibleQuizzes.length === 0 ? (
            <p className="text-gray-500 dark:text-gray-400 text-center py-8 transition-colors">
              {searchTerm ? 'Nincs találat' : 'Még nincs teszted. A Kérdés Készítőben hozhatsz létre egyet.'}
            </p>
          ) : (
            visibleQuizzes.map((quiz) => (
              <QuizCard
                key={quiz.id}
                quiz={quiz}
                onStart={onStartQuiz}
                onDelete={onDeleteQuiz}
                onEdit={onEditQuiz}
              />
            ))
          )}
        </div>
      </CardBody>
    </Card>
  );
};

export default QuizList;