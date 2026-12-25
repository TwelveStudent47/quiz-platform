import React, { useState, useEffect } from 'react';
import Card, { CardBody } from '../common/Card';
import { Settings } from 'lucide-react';
import Button from '../common/Button';
import SearchBar from '../common/SearchBar';
import QuizList from '../quiz/QuizList';
import RecentResults from './RecentResults';
import TopicStats from './TopicStats';
import SettingsModal from './SettingsModal';

const Dashboard = ({ 
  quizzes, 
  history, 
  searchTerm, 
  onSearch, 
  onStartQuiz, 
  onReviewAttempt, 
  onDeleteQuiz,
  onViewAllQuizzes,
  onViewAllResults,
  onEditQuiz,
  onCreateQuiz
}) => {
  const [showSettings, setShowSettings] = useState(false);
  const [preferences, setPreferences] = useState({ showTopicStats: false });

  useEffect(() => {
    // Felhasználói beállítások betöltése
    const fetchUserPrefs = async () => {
      try {
        const res = await fetch(`${process.env.REACT_APP_API_URL || 'http://localhost:5000'}/auth/user`, { credentials: 'include' });
        if (res.ok) {
          const user = await res.json();
          if (user.preferences) setPreferences(user.preferences);
        }
      } catch (err) { console.error(err); }
    };
    fetchUserPrefs();
  }, []);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header with "View All" button */}
      <Card>
        <CardBody className="p-4 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h1 className="text-xl sm:text-2xl font-bold text-gray-800 dark:text-white transition-colors">
              Kezdőlap
            </h1>
            <Button onClick={() => setShowSettings(true)} variant="ghost" size="sm" className="gap-2">
              <Settings className="w-5 h-5" />
              Beállítások
            </Button>
          </div>

          <SearchBar
            value={searchTerm}
            onChange={onSearch}
            placeholder="Keresés címre vagy témakörre..."
          />
        </CardBody>
      </Card>

      <SettingsModal 
        isOpen={showSettings} 
        onClose={() => setShowSettings(false)}
        preferences={preferences}
        onUpdate={setPreferences}
      />

      <div className="grid lg:grid-cols-2 gap-4 sm:gap-6 items-start">
        <QuizList
          quizzes={quizzes}
          history={history}
          searchTerm={searchTerm}
          onStartQuiz={onStartQuiz}
          onDeleteQuiz={onDeleteQuiz}
          onEditQuiz={onEditQuiz}
          onViewAllQuizzes={onViewAllQuizzes}
          onCreateQuiz={onCreateQuiz}
        />
        
        <RecentResults
          history={history}
          onReviewAttempt={onReviewAttempt}
          onViewAllResults={onViewAllResults}
        />
      </div>

      {(preferences.showTopicStats ?? false) && <TopicStats />}
    </div>
  );
};

export default Dashboard;