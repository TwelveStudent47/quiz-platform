import React from 'react';
import { Edit3, Trash2, Image as ImageIcon, AlertCircle } from 'lucide-react';
import { QUESTION_TYPE_LABELS, getQuestionProblem, plainText } from '../../utils/questions';

const BADGE = 'px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap';

const QuestionListItem = ({ question, index, onEdit, onDelete }) => {
  const problem = getQuestionProblem(question);
  const preview = question.type === 'cloze'
    ? (question.data?.text || '').replace(/\{\d+\}/g, '___')
    : plainText(question.text);

  return (
    <div className={`flex items-start gap-2 sm:gap-3 border-2 rounded-lg p-3 sm:p-4 bg-white dark:bg-gray-800 transition-colors ${problem
      ? 'border-yellow-400 dark:border-yellow-600'
      : 'border-gray-200 dark:border-gray-700 hover:border-indigo-300 dark:hover:border-indigo-600'}`}
    >
      <button type="button" onClick={onEdit} className="flex-1 min-w-0 flex items-start gap-3 text-left">
        <span className="flex-shrink-0 flex items-center justify-center w-7 h-7 rounded-full bg-indigo-600 dark:bg-indigo-500 text-white text-sm font-bold">
          {index + 1}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-medium text-gray-800 dark:text-white break-words line-clamp-2">
            {preview || 'Nincs kérdés szöveg'}
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`${BADGE} bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300`}>
              {QUESTION_TYPE_LABELS[question.type] || question.type}
            </span>
            <span className={`${BADGE} bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300`}>{question.points || 1} pont</span>
            {question.image && (
              <span className={`${BADGE} inline-flex items-center gap-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300`}>
                <ImageIcon className="w-3 h-3" />Kép
              </span>
            )}
          </span>
          {problem && (
            <span className="mt-2 flex items-center gap-1 text-sm text-yellow-700 dark:text-yellow-400">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              Hiányos: {problem}
            </span>
          )}
        </span>
      </button>
      <button type="button" onClick={onEdit} title="Szerkesztés" aria-label="Kérdés szerkesztése" className="p-2 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 rounded-lg transition">
        <Edit3 className="w-5 h-5" />
      </button>
      <button type="button" onClick={onDelete} title="Törlés" aria-label="Kérdés törlése" className="p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition">
        <Trash2 className="w-5 h-5" />
      </button>
    </div>
  );
};

export default QuestionListItem;
