import React, { useState, useEffect } from 'react';
import { BookOpen } from 'lucide-react';
import Card, { CardBody } from '../common/Card';
import SearchBar from '../common/SearchBar';
import LoadingSpinner from '../common/LoadingSpinner';
import QuizCard from './QuizCard';
import { quizAPI } from '../../services/api';
import { toast } from '../../utils/toast';

const AllQuizzesView = ({ onStartQuiz, onEditQuiz, onDeleteQuiz }) => {
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    quizAPI.getAll()
      .then(setQuizzes)
      .catch(() => toast.error('Hiba történt a tesztek betöltése során'))
      .finally(() => setLoading(false));
  }, []);

  const handleDelete = async (quiz) => {
    if (await onDeleteQuiz(quiz)) {
      setQuizzes(prev => prev.filter(q => q.id !== quiz.id));
    }
  };

  if (loading) {
    return <div className="flex justify-center py-24"><LoadingSpinner size="lg" /></div>;
  }

  const term = search.trim().toLowerCase();
  const visible = quizzes.filter(q => `${q.title} ${q.topic || ''}`.toLowerCase().includes(term));

  return (
    <div className="space-y-4 sm:space-y-6">
      <Card>
        <CardBody className="p-4 sm:p-6">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800 dark:text-white">Tesztek</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 mb-4">{quizzes.length} teszt összesen</p>
          <SearchBar value={search} onChange={setSearch} placeholder="Keresés címre vagy témakörre..." />
        </CardBody>
      </Card>

      {visible.length === 0 ? (
        <Card>
          <CardBody className="p-8 sm:p-12 text-center">
            <BookOpen className="w-12 h-12 text-gray-400 dark:text-gray-500 mx-auto mb-4" />
            <p className="text-gray-600 dark:text-gray-400">
              {term ? `Nincs találat erre: „${search}”` : 'Még nincs teszted.'}
            </p>
          </CardBody>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visible.map(quiz => (
            <QuizCard key={quiz.id} quiz={quiz} onStart={onStartQuiz} onEdit={onEditQuiz} onDelete={handleDelete} />
          ))}
        </div>
      )}
    </div>
  );
};

export default AllQuizzesView;
