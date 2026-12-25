import React from 'react';
import { Clock, List, Plus } from 'lucide-react';
import Card, { CardBody } from '../common/Card';
import Button from '../common/Button';
import QuizCard from './QuizCard';

const VISIBLE_COUNT = 5;

const QuizList = ({ quizzes, history, searchTerm, onStartQuiz, onDeleteQuiz, onEditQuiz, onViewAllQuizzes, onCreateQuiz }) => {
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
      <CardBody className="p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-lg sm:text-xl font-bold text-gray-800 dark:text-white flex items-center gap-2 transition-colors">
            <Clock className="w-5 h-5" />
            {searchTerm ? 'Találatok' : 'Legutóbbi tesztek'}
          </h2>
          {quizzes.length > 0 && (
            <Button onClick={onViewAllQuizzes} variant="ghost" size="sm" className="gap-2 whitespace-nowrap">
              <List className="hidden sm:block w-4 h-4" />
              Összes teszt
            </Button>
          )}
        </div>
        {visibleQuizzes.length > 0 ? (
          <div className="space-y-3">
            {visibleQuizzes.map((quiz) => (
              <QuizCard key={quiz.id} quiz={quiz} onStart={onStartQuiz} onDelete={onDeleteQuiz} onEdit={onEditQuiz} />
            ))}
          </div>
        ) : searchTerm ? (
          <p className="text-gray-500 dark:text-gray-400 text-center py-8">Nincs találat erre: „{searchTerm}”</p>
        ) : (
          <div className="text-center py-8">
            <p className="text-gray-600 dark:text-gray-300 mb-4">Még nincs teszted. Készítsd el az elsőt kézzel vagy AI-val!</p>
            <Button onClick={onCreateQuiz} className="gap-2"><Plus className="w-4 h-4" />Első teszt létrehozása</Button>
          </div>
        )}
      </CardBody>
    </Card>
  );
};

export default QuizList;
