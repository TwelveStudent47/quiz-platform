import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { useQuizzes } from './hooks/useQuizzes';
import { useHistory } from './hooks/useHistory';
import { canLeave } from './hooks/useLeaveGuard';
import { quizAPI } from './services/api';

import LoginPage from './components/auth/LoginPage';
import Header from './components/layout/Header';
import Dashboard from './components/dashboard/Dashboard';
import UploadView from './components/upload/UploadView';
import CreateQuizView from './components/quiz/CreateQuizView';
import QuizView from './components/quiz/QuizView';
import ReviewView from './components/quiz/ReviewView';
import ConfirmDialog from './components/common/ConfirmDialog';
import ToastContainer from './components/common/ToastContainer';
import LoadingSpinner from './components/common/LoadingSpinner';
import AllQuizzesView from './components/quiz/AllQuizzesView';
import AllResultsView from './components/results/AllResultsView';

import { API_URL, VIEWS, apiFetch } from './utils/constants';
import { toast } from './utils/toast';
import { confirmDialog } from './utils/confirm';

// Ezek a nézetek közvetlen címről és frissítés után is megnyithatók
const VIEW_PATHS = {
  [VIEWS.DASHBOARD]: '#/',
  [VIEWS.ALL_QUIZZES]: '#/tesztek',
  [VIEWS.ALL_RESULTS]: '#/eredmenyek',
  [VIEWS.UPLOAD]: '#/importalas',
  [VIEWS.CREATE]: '#/uj-teszt'
};
const viewFromUrl = () =>
  Object.keys(VIEW_PATHS).find(v => VIEW_PATHS[v] === window.location.hash) || VIEWS.DASHBOARD;

function AppContent() {
  const { user, loading: authLoading } = useAuth();
  const { quizzes, loadQuizzes, deleteQuiz } = useQuizzes();
  const { history, loadHistory } = useHistory();
  
  const [view, setView] = useState(viewFromUrl);
  const viewRef = useRef(view);
  const [currentQuiz, setCurrentQuiz] = useState(null);
  const [reviewAttempt, setReviewAttempt] = useState(null);
  const [editQuiz, setEditQuiz] = useState(null);
  const [editorKey, setEditorKey] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (user) {
      loadQuizzes();
      loadHistory();
    }
  }, [user, loadQuizzes, loadHistory]);

  const showView = useCallback((next) => {
    viewRef.current = next;
    setView(next);
    window.scrollTo(0, 0);
  }, []);

  // Nézetváltás a böngésző előzményeivel együtt
  const goTo = useCallback((next, { replace = false } = {}) => {
    const method = replace ? 'replaceState' : 'pushState';
    window.history[method]({ view: next }, '', VIEW_PATHS[next] || `#/${next}`);
    showView(next);
  }, [showView]);

  // Menüből indított váltás: rákérdez, ha elveszne valami
  const navigate = async (next) => {
    if (!(await canLeave())) return false;
    if (next === VIEWS.CREATE) {
      setEditQuiz(null);
      setEditorKey(key => key + 1);
    }
    goTo(next);
    return true;
  };

  useEffect(() => {
    const handleBack = async (e) => {
      const previous = viewRef.current;
      if (!(await canLeave())) {
        window.history.pushState({ view: previous }, '', VIEW_PATHS[previous] || `#/${previous}`);
        return;
      }
      const target = e.state?.view || viewFromUrl();
      // Kitöltést, visszanézést, szerkesztést nem lehet újranyitni: az adatuk már nem biztos, hogy friss
      if (VIEW_PATHS[target]) {
        if (target === VIEWS.CREATE) setEditQuiz(null);
        showView(target);
      } else goTo(VIEWS.DASHBOARD, { replace: true });
    };
    window.addEventListener('popstate', handleBack);
    return () => window.removeEventListener('popstate', handleBack);
  }, [goTo, showView]);

  const handleSearch = (term) => {
    setSearchTerm(term);
    loadQuizzes(term);
  };

  // Mentés után a keresés törlődik, hogy az új teszt biztosan látszódjon
  const showFreshQuizzes = () => {
    setSearchTerm('');
    loadQuizzes();
  };

  const handleStartQuiz = (quiz) => {
    setCurrentQuiz(quiz);
    goTo(VIEWS.QUIZ);
  };

  const handleQuizComplete = () => {
    goTo(VIEWS.DASHBOARD, { replace: true });
    setCurrentQuiz(null);
    loadHistory();
  };

  const handleReviewAttempt = async (attempt) => {
    try {
      const data = await apiFetch(`${API_URL}/api/attempts/${attempt.id}`);
      
      setReviewAttempt(data);  // ← data = parsed JSON!
      goTo(VIEWS.REVIEW, { replace: viewRef.current === VIEWS.QUIZ });
    } catch (err) {
      console.error('Failed to load attempt for review:', err);
      toast.error('Hiba történt az eredmények betöltése során');
    }
  };

  const handleDeleteQuiz = async (quiz) => {
    const confirmed = await confirmDialog({
      title: `Törlöd ezt a tesztet: ${quiz.title}?`,
      message: 'A hozzá tartozó összes eredmény is véglegesen törlődik.',
      confirmLabel: 'Törlés',
      danger: true
    });
    if (!confirmed) return false;

    const success = await deleteQuiz(quiz.id);
    if (success) {
      toast.success('Teszt törölve');
      loadHistory();
    } else {
      toast.error('Hiba történt a törlés során');
    }
    return success;
  };

  const handleEditQuiz = async (quiz) => {
    try {
      const quizData = await quizAPI.getById(quiz.id);
      setEditQuiz(quizData);
      setEditorKey(key => key + 1);
      goTo(VIEWS.EDIT);
    } catch (err) {
      console.error('Failed to load quiz for editing:', err);
      toast.error('Hiba történt a teszt betöltése során');
    }
  };

  const handleUploadSuccess = () => {
    showFreshQuizzes();
    goTo(VIEWS.DASHBOARD);
  };

  const handleLoadToEditor = (quizData) => {
    console.log('📝 Loading to editor from XML:', quizData);
    
    setEditQuiz({
      isNew: true,
      quiz: {
        title: quizData.title,
        topic: quizData.topic,
        description: quizData.description,
        time_limit: quizData.timeLimit
      },
      questions: quizData.questions
    });
    
    setEditorKey(key => key + 1);
    goTo(VIEWS.CREATE);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 transition-colors">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors">
      <Header currentView={view} onViewChange={navigate} />
      
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-8">
        {view === VIEWS.DASHBOARD && (
          <Dashboard
            quizzes={quizzes}
            history={history}
            searchTerm={searchTerm}
            onSearch={handleSearch}
            onStartQuiz={handleStartQuiz}
            onReviewAttempt={handleReviewAttempt}
            onDeleteQuiz={handleDeleteQuiz}
            onViewAllQuizzes={() => navigate(VIEWS.ALL_QUIZZES)}
            onViewAllResults={() => navigate(VIEWS.ALL_RESULTS)}
            onCreateQuiz={() => navigate(VIEWS.CREATE)}
            onEditQuiz={handleEditQuiz}
          />
        )}

        {view === VIEWS.UPLOAD && (
          <UploadView
            onUploadSuccess={handleUploadSuccess}
            onLoadToEditor={handleLoadToEditor}
          />
        )}

        {(view === VIEWS.CREATE || (view === VIEWS.EDIT && editQuiz)) && (
          <CreateQuizView
            key={editorKey}
            editQuiz={editQuiz}
            onCreateSuccess={() => {
              showFreshQuizzes();
              goTo(VIEWS.DASHBOARD, { replace: true });
              setEditQuiz(null);
            }}
            onCancel={() => navigate(VIEWS.DASHBOARD)}
          />
        )}

        {view === VIEWS.QUIZ && currentQuiz && (
          <QuizView
            quiz={currentQuiz}
            onComplete={handleQuizComplete}
            onSubmitted={loadHistory}
            onReview={handleReviewAttempt}
          />
        )}

        {view === VIEWS.REVIEW && reviewAttempt && (
          <ReviewView
            attempt={reviewAttempt}
            onClose={() => {
              goTo(VIEWS.DASHBOARD);
              setReviewAttempt(null);
            }}
          />
        )}

        {view === VIEWS.ALL_QUIZZES && (
          <AllQuizzesView
            onStartQuiz={handleStartQuiz}
            onEditQuiz={handleEditQuiz}
            onDeleteQuiz={handleDeleteQuiz}
          />
        )}

        {view === VIEWS.ALL_RESULTS && (
          <AllResultsView
            onReviewAttempt={handleReviewAttempt}
          />
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
        <ConfirmDialog />
        <ToastContainer />
      </AuthProvider>
    </ThemeProvider>
  );
}