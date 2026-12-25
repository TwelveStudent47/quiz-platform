import React from 'react';
import { Trash2, Edit, Play, Clock, BookOpen } from 'lucide-react';
import Button from '../common/Button';

const QuizCard = ({ quiz, onStart, onDelete, onEdit }) => (
  <div className="h-full flex flex-col gap-3 border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 rounded-lg p-4 transition-colors">
    <div className="flex-1">
      <h3 className="font-semibold text-gray-800 dark:text-white break-words">{quiz.title}</h3>
      {quiz.description && (
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-300 line-clamp-2">{quiz.description}</p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray-500 dark:text-gray-400">
        {quiz.topic && (
          <span className="bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded">
            {quiz.topic}
          </span>
        )}
        <span className="inline-flex items-center gap-1"><BookOpen className="w-4 h-4" />{quiz.question_count} kérdés</span>
        {quiz.time_limit && (
          <span className="inline-flex items-center gap-1"><Clock className="w-4 h-4" />{quiz.time_limit} perc</span>
        )}
      </div>
    </div>

    <div className="flex items-center gap-2">
      <Button onClick={() => onStart(quiz)} size="sm" className="flex-1 gap-2">
        <Play className="w-4 h-4" />
        Indítás
      </Button>
      <Button onClick={() => onEdit(quiz)} variant="ghost" size="sm" title="Teszt szerkesztése" aria-label="Teszt szerkesztése">
        <Edit className="w-5 h-5" />
      </Button>
      <Button onClick={() => onDelete(quiz)} variant="ghost" size="sm" title="Teszt törlése" aria-label="Teszt törlése" className="hover:text-red-600 dark:hover:text-red-400">
        <Trash2 className="w-5 h-5" />
      </Button>
    </div>
  </div>
);

export default QuizCard;
