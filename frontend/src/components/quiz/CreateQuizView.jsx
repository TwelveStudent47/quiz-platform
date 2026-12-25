import React, { useState, useMemo } from 'react';
import { Download, Clock, Sparkles, Plus } from 'lucide-react';
import Card, { CardBody } from '../common/Card';
import Button from '../common/Button';
import QuestionDrawer from './QuestionDrawer';
import QuestionListItem from './QuestionListItem';
import AIQuizGenerator from '../ai/AIQuizGenerator';
import { useLeaveGuard } from '../../hooks/useLeaveGuard';
import { API_URL, apiFetch } from '../../utils/constants';
import { exportToMoodleXML, downloadMoodleXML } from '../../utils/moodleXMLExport';
import { confirmDialog } from '../../utils/confirm';
import { getQuestionProblem } from '../../utils/questions';
import { toast } from '../../utils/toast';

const DEFAULT_TIME_LIMIT = 30;

const newQuestion = () => ({
  type: 'single_choice',
  text: '',
  image: null,
  data: { options: ['', '', '', ''], correctIndex: 0 },
  points: 1,
  explanation: ''
});

const toForm = (editQuiz) => {
  const quiz = editQuiz?.quiz || editQuiz || {};
  return {
    title: quiz.title || '',
    topic: quiz.topic || '',
    description: quiz.description || '',
    isTimeLimited: Boolean(quiz.time_limit),
    timeLimit: quiz.time_limit || DEFAULT_TIME_LIMIT,
    questions: (editQuiz?.questions || []).map(q => ({
      type: q.question_type || q.type || 'single_choice',
      text: q.question_text || q.text || '',
      image: q.question_image || q.image || null,
      data: q.question_data || q.data || {},
      points: q.points || 1,
      explanation: q.explanation || ''
    }))
  };
};

const CreateQuizView = ({ onCreateSuccess, onCancel, editQuiz = null }) => {
  const initialForm = useMemo(() => toForm(editQuiz), [editQuiz]);
  const [form, setForm] = useState(initialForm);
  const [editing, setEditing] = useState(null); // { index, question }
  const [showAIGenerator, setShowAIGenerator] = useState(false);
  const [saving, setSaving] = useState(false);

  const { title, topic, description, isTimeLimited, timeLimit, questions } = form;
  const setField = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

  const quizId = editQuiz && !editQuiz.isNew ? editQuiz.quiz?.id || editQuiz.id : null;
  // Az importált, még el nem mentett teszt is elveszne
  const hasChanges = Boolean(editQuiz?.isNew) || JSON.stringify(form) !== JSON.stringify(initialForm);
  useLeaveGuard(hasChanges, 'Mentés nélkül kilépsz?', 'A teszten végzett módosítások elvesznek.');

  const saveQuestion = (question) => {
    const next = [...questions];
    next[editing.index] = question; // új kérdésnél a lista végére kerül
    setField('questions', next);
    setEditing(null);
  };

  const removeQuestion = async (index) => {
    const confirmed = await confirmDialog({
      title: `Törlöd a(z) ${index + 1}. kérdést?`,
      confirmLabel: 'Törlés',
      danger: true
    });
    if (!confirmed) return;
    setForm(prev => ({ ...prev, questions: prev.questions.filter((_, i) => i !== index) }));
    setEditing(null);
  };

  const handleAIGenerate = (aiData) => {
    setForm({ ...toForm({ quiz: { ...aiData, time_limit: aiData.timeLimit }, questions: aiData.questions }) });
    setShowAIGenerator(false);
    toast.success(`${aiData.questions.length} kérdés elkészült. Nézd át, majd mentsd el a tesztet!`);
  };

  // Mentés és export előtt: hiányos kérdést nem hagyunk ki szó nélkül
  const isComplete = () => {
    if (!title.trim()) {
      toast.error('Adj címet a tesztnek!');
      return false;
    }
    if (questions.length === 0) {
      toast.error('Adj hozzá legalább egy kérdést!');
      return false;
    }
    const incomplete = questions.flatMap((q, i) => (getQuestionProblem(q) ? [`${i + 1}.`] : []));
    if (incomplete.length > 0) {
      toast.error(`Hiányos kérdés: ${incomplete.join(', ')} Egészítsd ki vagy töröld!`);
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (!isComplete()) return;

    setSaving(true);
    try {
      await apiFetch(quizId ? `${API_URL}/api/quizzes/${quizId}` : `${API_URL}/api/create-quiz`, {
        method: quizId ? 'PUT' : 'POST',
        body: JSON.stringify({
          title: title.trim(),
          topic: topic.trim(),
          description: description.trim(),
          time_limit: isTimeLimited ? timeLimit : null,
          questions
        })
      });
      toast.success(quizId ? 'Módosítások elmentve' : 'Teszt elmentve');
      onCreateSuccess();
    } catch (err) {
      console.error('❌ Save failed:', err);
      toast.error(`Nem sikerült menteni a tesztet: ${err.message}`);
      setSaving(false);
    }
  };

  const handleExportMoodleXML = () => {
    if (!isComplete()) return;

    try {
      const xml = exportToMoodleXML({ title, topic, description, questions });
      downloadMoodleXML(xml, `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_moodle.xml`);
      const skipped = questions.filter(q => ['cloze', 'essay'].includes(q.type)).length;
      if (skipped > 0) {
        toast.info(`Moodle XML letöltve, de ${skipped} kérdés kimaradt: a kitöltendő és az esszé típus még nem exportálható.`);
      } else {
        toast.success('Moodle XML letöltve');
      }
    } catch (err) {
      console.error('Export failed:', err);
      toast.error('Hiba történt az exportálás során');
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <Card>
        <CardBody className="p-4 sm:p-6 lg:p-8">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800 dark:text-white mb-4 sm:mb-6 transition-colors">
            {quizId ? 'Teszt szerkesztése' : 'Új teszt'}
          </h1>

          {/* Quiz Info */}
          <div className="mb-6 sm:mb-8 transition-colors">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 transition-colors">
                  Teszt címe *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setField('title', e.target.value)}
                  placeholder="pl. Másodfokú egyenletek"
                  className="w-full px-3 py-2 text-sm sm:text-base border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-400 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 transition-colors">
                  Témakör
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setField('topic', e.target.value)}
                  placeholder="pl. Matematika"
                  className="w-full px-3 py-2 text-sm sm:text-base border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-400 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 transition-colors">
                  Leírás
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setField('description', e.target.value)}
                  placeholder="pl. Gyakorlás a dolgozat előtt"
                  className="w-full px-3 py-2 text-sm sm:text-base border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-400 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-500 transition-colors"
                />
              </div>
            </div>

            {/* Time Limit */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 pt-3 border-t border-gray-200 dark:border-gray-700 transition-colors">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isTimeLimited}
                  onChange={(e) => setField('isTimeLimited', e.target.checked)}
                  className="w-4 h-4 text-indigo-600 rounded focus:ring-2 focus:ring-indigo-500"
                />
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300 transition-colors">
                  Időkorlát
                </span>
              </label>
              
              {isTimeLimited && (
                <div className="flex items-center gap-2 ml-6 sm:ml-0">
                  <Clock className="w-4 h-4 text-gray-400 dark:text-gray-500" />
                  <input
                    type="number"
                    min="1"
                    max="300"
                    value={timeLimit}
                    onChange={(e) => setField('timeLimit', parseInt(e.target.value) || 1)}
                    className="w-16 px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded text-center focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-400 bg-white dark:bg-gray-700 text-gray-900 dark:text-white transition-colors"
                  />
                  <span className="text-sm text-gray-600 dark:text-gray-400 transition-colors">perc</span>
                </div>
              )}
            </div>
          </div>

          {/* Questions List */}
          <div className="mb-4">
            <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-gray-200 dark:border-gray-700 transition-colors">
              <h3 className="text-base sm:text-lg font-bold text-gray-800 dark:text-white transition-colors">
                Kérdések <span className="text-indigo-600 dark:text-indigo-400">({questions.length})</span>
              </h3>
            </div>

            {questions.length === 0 ? (
              <div className="grid sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShowAIGenerator(true)}
                  className="p-6 rounded-lg border-2 border-indigo-300 dark:border-indigo-600 bg-indigo-50 dark:bg-indigo-900/30 hover:border-indigo-500 text-center transition"
                >
                  <Sparkles className="w-8 h-8 mx-auto mb-2 text-indigo-600 dark:text-indigo-400" />
                  <span className="block font-semibold text-gray-800 dark:text-white">Kérdések AI-val</span>
                  <span className="block mt-1 text-sm text-gray-600 dark:text-gray-300">Téma vagy tananyag alapján, percek alatt</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditing({ index: 0, question: newQuestion() })}
                  className="p-6 rounded-lg border-2 border-gray-300 dark:border-gray-600 hover:border-indigo-500 text-center transition"
                >
                  <Plus className="w-8 h-8 mx-auto mb-2 text-gray-600 dark:text-gray-300" />
                  <span className="block font-semibold text-gray-800 dark:text-white">Kérdés írása kézzel</span>
                  <span className="block mt-1 text-sm text-gray-600 dark:text-gray-300">Hétféle kérdéstípusból választhatsz</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {questions.map((question, idx) => (
                  <QuestionListItem
                    key={idx}
                    question={question}
                    index={idx}
                    onEdit={() => setEditing({ index: idx, question })}
                    onDelete={() => removeQuestion(idx)}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => setEditing({ index: questions.length, question: newQuestion() })}
                  className="w-full p-4 flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 font-medium text-indigo-600 dark:text-indigo-400 hover:border-indigo-500 transition"
                >
                  <Plus className="w-5 h-5" />
                  Új kérdés
                </button>
              </div>
            )}
          </div>

          {/* Submit Buttons */}
          <div className="mt-4 sm:mt-6 pt-4 border-t-2 border-gray-200 dark:border-gray-700 transition-colors">
            <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
              <Button
                onClick={handleSave}
                disabled={saving}
                variant="primary"
                size="lg"
                className="flex-1 w-full"
              >
                {saving ? 'Mentés...' : 'Teszt mentése'}
              </Button>
              
              <Button
                onClick={handleExportMoodleXML}
                variant="secondary"
                size="lg"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Moodle-export
              </Button>
              
              <Button
                onClick={onCancel}
                variant="secondary"
                size="lg"
                className="w-full sm:w-auto"
              >
                Mégse
              </Button>
            </div>
            
          </div>
        </CardBody>
      </Card>

      {editing && (
        <QuestionDrawer
          isOpen
          key={editing.index}
          question={editing.question}
          questionIndex={editing.index}
          onClose={() => setEditing(null)}
          onSave={saveQuestion}
          onDelete={editing.index < questions.length ? () => removeQuestion(editing.index) : null}
        />
      )}

      {/* AI Generator Modal */}
      {showAIGenerator && (
        <AIQuizGenerator
          onGenerate={handleAIGenerate}
          onClose={() => setShowAIGenerator(false)}
        />
      )}
    </div>
  );
};

export default CreateQuizView;