import React, { useState } from 'react';
import { X, Save, Image as ImageIcon, Trash2, HelpCircle } from 'lucide-react';
import Button from '../common/Button';
import SingleChoiceEditor from './creator/SingleChoiceEditor';
import MultipleChoiceEditor from './creator/MultipleChoiceEditor';
import TrueFalseEditor from './creator/TrueFalseEditor';
import NumericEditor from './creator/NumericEditor';
import MatchingEditor from './creator/MatchingEditor';
import ClozeEditor from './creator/ClozeEditor';
import EssayEditor from './creator/EssayEditor';
import MarkdownRenderer from '../common/MarkdownRenderer';
import Modal from '../common/Modal';
import MarkdownCheatSheet from '../common/MarkdownCheatSheet';
import { compressImage } from '../../utils/image';
import { confirmDialog } from '../../utils/confirm';
import { QUESTION_TYPE_LABELS } from '../../utils/questions';
import { toast } from '../../utils/toast';

const QuestionDrawer = ({
  isOpen,
  onClose,
  question,
  questionIndex,
  onSave,
  onDelete,
  // Editor helper functions
  updateQuestionData,
  updateOption,
  addOption,
  removeOption,
  toggleMultipleChoice,
  addMatchingPair,
  removeMatchingPair,
  updateMatchingPair
}) => {
  // Másolaton dolgozik, így a Mégse tényleg eldobja a módosításokat
  const [localQuestion, setLocalQuestion] = useState(() => JSON.parse(JSON.stringify(question)));
  const [showPreview, setShowPreview] = useState(false);
  const [showCheatSheet, setShowCheatSheet] = useState(false);

  const handleLocalUpdate = (field, value) => {
    setLocalQuestion({ ...localQuestion, [field]: value });
  };

  const handleLocalDataUpdate = (field, value) => {
    setLocalQuestion({
      ...localQuestion,
      data: { ...localQuestion.data, [field]: value }
    });
  };

  // A párok és a megoldókulcs (bal sorszám → jobb sorszám) mindig együtt változik
  const updatePairs = (pairs, correctPairs) => {
    setLocalQuestion({ ...localQuestion, data: { ...localQuestion.data, pairs, correctPairs } });
  };

  const correctPairOf = (index) => localQuestion.data.correctPairs?.[index] ?? index;

  const handleImageSelect = async (file) => {
    try {
      const image = await compressImage(file);
      setLocalQuestion(prev => ({ ...prev, image }));
    } catch (err) {
      toast.error(err.message);
    }
  };

  const requestClose = async () => {
    const changed = JSON.stringify(localQuestion) !== JSON.stringify(question);
    if (!changed || await confirmDialog({
      title: 'Elveted a módosításokat?',
      message: 'A kérdésen végzett változtatások elvesznek.',
      confirmLabel: 'Elvetés',
      danger: true
    })) onClose();
  };

  const handleSave = () => {
    onSave(localQuestion);
  };

  const changeQuestionType = (newType) => {
    const oldType = localQuestion.type;
    const oldData = localQuestion.data;

    // Ha ugyanaz a típus, ne csinálj semmit
    if (oldType === newType) return;

    console.log('🔄 Converting question type:', oldType, '→', newType);

    let newData = {};

    // ========================================
    // INTELLIGENS KONVERZIÓ
    // ========================================

    if (newType === 'single_choice') {
      // → Single Choice
      if (oldType === 'multiple_choice') {
        newData = {
          options: oldData.options || ['', '', '', ''],
          correctIndex: oldData.correctIndices?.[0] ?? 0
        };
      } else if (oldType === 'true_false') {
        newData = {
          options: ['Igaz', 'Hamis'],
          correctIndex: oldData.correctAnswer ? 0 : 1
        };
      } else if (oldType === 'numeric') {
        const answer = oldData.correctAnswer || '';
        newData = {
          options: [answer.toString(), '', '', ''],
          correctIndex: 0
        };
      } else if (oldType === 'matching') {
        const opts = oldData.pairs?.map(p => p.left) || [];
        newData = {
          options: opts.length > 0 ? [...opts, ...Array(Math.max(0, 4 - opts.length)).fill('')] : ['', '', '', ''],
          correctIndex: 0
        };
      } else if (oldType === 'cloze') {
        const firstBlank = oldData.blanks?.[0];
        if (firstBlank?.type === 'dropdown') {
          newData = {
            options: firstBlank.options || ['', '', '', ''],
            correctIndex: firstBlank.correctIndex || 0
          };
        } else {
          newData = {
            options: ['', '', '', ''],
            correctIndex: 0
          };
        }
      } else {
        newData = {
          options: ['', '', '', ''],
          correctIndex: 0
        };
      }
    }

    else if (newType === 'multiple_choice') {
      // → Multiple Choice
      if (oldType === 'single_choice') {
        newData = {
          options: oldData.options || ['', '', '', ''],
          correctIndices: [oldData.correctIndex ?? 0]
        };
      } else if (oldType === 'true_false') {
        newData = {
          options: ['Igaz', 'Hamis'],
          correctIndices: [oldData.correctAnswer ? 0 : 1]
        };
      } else if (oldType === 'numeric') {
        const answer = oldData.correctAnswer || '';
        newData = {
          options: [answer.toString(), '', '', ''],
          correctIndices: [0]
        };
      } else if (oldType === 'matching') {
        const opts = oldData.pairs?.map(p => p.left) || [];
        newData = {
          options: opts.length > 0 ? [...opts, ...Array(Math.max(0, 4 - opts.length)).fill('')] : ['', '', '', ''],
          correctIndices: [0]
        };
      } else if (oldType === 'cloze') {
        const firstBlank = oldData.blanks?.[0];
        if (firstBlank?.type === 'dropdown') {
          newData = {
            options: firstBlank.options || ['', '', '', ''],
            correctIndices: [firstBlank.correctIndex || 0]
          };
        } else {
          newData = {
            options: ['', '', '', ''],
            correctIndices: [0]
          };
        }
      } else {
        newData = {
          options: ['', '', '', ''],
          correctIndices: [0]
        };
      }
    }

    else if (newType === 'true_false') {
      // → True/False
      if (oldType === 'single_choice' || oldType === 'multiple_choice') {
        const options = oldData.options || [];

        if (oldType === 'single_choice') {
          const correctOpt = options[oldData.correctIndex] || '';
          newData = {
            correctAnswer: correctOpt.toLowerCase().includes('igaz') || correctOpt.toLowerCase() === 'true'
          };
        } else {
          const firstCorrect = options[oldData.correctIndices?.[0]] || '';
          newData = {
            correctAnswer: firstCorrect.toLowerCase().includes('igaz') || firstCorrect.toLowerCase() === 'true'
          };
        }
      } else if (oldType === 'numeric') {
        newData = {
          correctAnswer: (oldData.correctAnswer || 0) > 0
        };
      } else {
        newData = {
          correctAnswer: true
        };
      }
    }

    else if (newType === 'numeric') {
      // → Numeric
      if (oldType === 'single_choice' || oldType === 'multiple_choice') {
        const options = oldData.options || [];
        let correctOpt = '';
        if (oldType === 'single_choice') {
          correctOpt = options[oldData.correctIndex] || '';
        } else {
          correctOpt = options[oldData.correctIndices?.[0]] || '';
        }
        const num = parseFloat(correctOpt);
        newData = {
          correctAnswer: isNaN(num) ? 0 : num,
          unit: oldData.unit || ''
        };
      } else if (oldType === 'true_false') {
        newData = {
          correctAnswer: oldData.correctAnswer ? 1 : 0,
          unit: ''
        };
      } else {
        newData = {
          correctAnswer: 0,
          unit: ''
        };
      }
    }

    else if (newType === 'matching') {
      // → Matching
      if (oldType === 'single_choice' || oldType === 'multiple_choice') {
        const options = oldData.options || [];
        const pairs = [];
        for (let i = 0; i < Math.min(options.length, 4); i++) {
          if (options[i]?.trim()) {
            pairs.push({
              left: options[i],
              right: ''
            });
          }
        }
        if (pairs.length < 2) {
          pairs.push({ left: '', right: '' });
          pairs.push({ left: '', right: '' });
        }

        const correctPairs = {};
        pairs.forEach((_, idx) => {
          correctPairs[idx] = idx;
        });

        newData = { pairs, correctPairs };
      } else {
        newData = {
          pairs: [
            { left: '', right: '' },
            { left: '', right: '' }
          ],
          correctPairs: { 0: 0, 1: 1 }
        };
      }
    }

    else if (newType === 'cloze') {
      // → Cloze
      if (oldType === 'single_choice') {
        newData = {
          text: localQuestion.text || 'Töltsd ki a _____ helyet.',
          blanks: [
            {
              type: 'dropdown',
              options: oldData.options || ['', '', '', ''],
              correctIndex: oldData.correctIndex ?? 0
            }
          ]
        };
      } else if (oldType === 'multiple_choice') {
        newData = {
          text: localQuestion.text || 'Töltsd ki a _____ helyet.',
          blanks: [
            {
              type: 'dropdown',
              options: oldData.options || ['', '', '', ''],
              correctIndex: oldData.correctIndices?.[0] ?? 0
            }
          ]
        };
      } else if (oldType === 'true_false') {
        newData = {
          text: localQuestion.text || 'A válasz _____.',
          blanks: [
            {
              type: 'dropdown',
              options: ['Igaz', 'Hamis'],
              correctIndex: oldData.correctAnswer ? 0 : 1
            }
          ]
        };
      } else if (oldType === 'numeric') {
        newData = {
          text: localQuestion.text || 'A válasz: _____',
          blanks: [
            {
              type: 'text',
              correctAnswer: (oldData.correctAnswer || 0).toString(),
              caseSensitive: false
            }
          ]
        };
      } else {
        newData = {
          text: 'Töltsd ki a _____ helyet.',
          blanks: [
            {
              type: 'text',
              correctAnswer: '',
              caseSensitive: false
            }
          ]
        };
      }
    }

    else if (newType === 'essay') {
      // → Essay
      newData = {
        responseFormat: 'editor',
        responseRequired: true,
        responseFieldLines: 15,
        minWordLimit: null,
        maxWordLimit: null
      };
    }

    // A szövegben jelölni kell az üres helyet, különben nem lehetne kitölteni
    if (newType === 'cloze' && !newData.text.includes('{0}')) {
      newData.text = newData.text.includes('_____')
        ? newData.text.replace('_____', '{0}')
        : `${newData.text} {0}`;
    }

    // ========================================
    // FRISSÍTÉS
    // ========================================

    setLocalQuestion({
      ...localQuestion,
      type: newType,
      data: newData
    });

    console.log('✅ Converted data:', newData);
  };

  if (!isOpen) return null;

  return (
    <>
      <Modal
        isOpen={showCheatSheet}
        onClose={() => setShowCheatSheet(false)}
        title="Formázási segédlet"
        size="lg"
      >
        <MarkdownCheatSheet />
      </Modal>

      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 z-40 transition-opacity"
        onClick={requestClose}
      />

      {/* Drawer */}
      <div className="fixed right-0 top-0 h-full w-full md:w-3/4 lg:w-2/3 xl:w-1/2 bg-white dark:bg-gray-800 z-50 shadow-2xl overflow-hidden flex flex-col transition-transform">
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200 dark:border-gray-700 bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-900/30 dark:to-purple-900/30">
          <div className="flex items-center gap-3">
            <span className="flex items-center justify-center w-10 h-10 bg-indigo-600 dark:bg-indigo-500 text-white rounded-full text-lg font-bold">
              {questionIndex + 1}
            </span>
            <div>
              <h2 className="text-xl font-bold text-gray-800 dark:text-white">
                Kérdés szerkesztése
              </h2>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {QUESTION_TYPE_LABELS[localQuestion.type]}
              </p>
            </div>
          </div>
          <button
            onClick={requestClose}
            aria-label="Bezárás"
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition"
          >
            <X className="w-6 h-6 text-gray-600 dark:text-gray-400" />
          </button>
        </div>

        {/* Content - Scrollable */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="space-y-4 max-w-3xl mx-auto">
            {/* Question Text */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Kérdés szövege *
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCheatSheet(true)}
                    className="flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-indigo-600 dark:text-gray-400 dark:hover:text-indigo-400 transition-colors"
                    title="Formázási segédlet"
                  >
                    <HelpCircle className="w-4 h-4" />
                    <span className="hidden sm:inline">Formázás</span>
                  </button>
                  {localQuestion.text && (
                    <button
                      type="button"
                      onClick={() => setShowPreview(!showPreview)}
                      className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 transition-colors"
                    >
                      {showPreview ? 'Előnézet elrejtése' : 'Előnézet mutatása'}
                    </button>
                  )}
                </div>
              </div>
              <textarea
                value={localQuestion.text}
                onChange={(e) => handleLocalUpdate('text', e.target.value)}
                placeholder="Írd ide a kérdést... (Markdown támogatott)"
                rows={4}
                className="w-full px-4 py-3 text-base border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-400 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-500 transition-colors font-mono text-sm"
              />
              {showPreview && localQuestion.text && (
                <div className="mt-3 p-4 bg-gray-50 dark:bg-gray-900/50 rounded-lg border border-gray-200 dark:border-gray-700">
                  <p className="text-xs font-bold text-gray-500 dark:text-gray-400 mb-2 uppercase tracking-wider">
                    Előnézet
                  </p>
                  <div className="text-gray-800 dark:text-gray-200">
                    <MarkdownRenderer content={localQuestion.text} />
                  </div>
                </div>
              )}
            </div>

            {/* Type and Points */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Kérdés típusa *
                </label>
                <select
                  value={localQuestion.type}
                  onChange={(e) => changeQuestionType(e.target.value)}
                  className="w-full px-4 py-3 text-base border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-400 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white transition-colors"
                >
                  <option value="single_choice">Egy válaszos</option>
                  <option value="multiple_choice">Több válaszos</option>
                  <option value="true_false">Igaz/Hamis</option>
                  <option value="numeric">Számos</option>
                  <option value="matching">Illesztéses</option>
                  <option value="cloze">Kitöltendő</option>
                  <option value="essay">Esszé</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Pontérték *
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={localQuestion.points}
                  onChange={(e) => handleLocalUpdate('points', parseInt(e.target.value) || 1)}
                  className="w-full px-4 py-3 text-base border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-400 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white transition-colors"
                />
              </div>
            </div>

            {/* Image Upload */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Kép (opcionális)
              </label>
              <div className="flex gap-2">
                <label className="flex-1 flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg cursor-pointer hover:border-indigo-400 dark:hover:border-indigo-500 transition bg-white dark:bg-gray-700">
                  <ImageIcon className="w-5 h-5 text-gray-400 dark:text-gray-500" />
                  <span className="text-gray-600 dark:text-gray-400">
                    {localQuestion.image ? 'Kép kiválasztva ✓' : 'Kép feltöltése'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files[0];
                      e.target.value = ''; // ugyanaz a fájl újra kiválasztható legyen
                      if (file) handleImageSelect(file);
                    }}
                    className="hidden"
                  />
                </label>
                {localQuestion.image && (
                  <button
                    onClick={() => handleLocalUpdate('image', null)}
                    className="px-4 py-3 bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/50 transition"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                )}
              </div>
              {localQuestion.image && (
                <img
                  src={localQuestion.image}
                  alt="Preview"
                  className="mt-3 w-full max-h-64 object-contain rounded-lg border border-gray-200 dark:border-gray-600"
                />
              )}
            </div>

            {/* Explanation */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Magyarázat (opcionális)
              </label>
              <textarea
                value={localQuestion.explanation}
                onChange={(e) => handleLocalUpdate('explanation', e.target.value)}
                placeholder="Miért ez a helyes válasz? (Markdown támogatott)"
                rows={2}
                className="w-full px-4 py-3 text-base border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-400 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-500 transition-colors"
              />
              {localQuestion.explanation && (
                <div className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                  <details>
                    <summary className="cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400">Előnézet mutatása</summary>
                    <div className="mt-2 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800 rounded-lg">
                      <MarkdownRenderer content={localQuestion.explanation} />
                    </div>
                  </details>
                </div>
              )}
            </div>

            {/* Divider */}
            <hr className="border-gray-200 dark:border-gray-700 my-6" />

            {/* Type-Specific Editor */}
            <div>
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white mb-4">
                Válaszlehetőségek
              </h3>

              {localQuestion.type === 'single_choice' && (
                <SingleChoiceEditor
                  question={localQuestion}
                  qIndex={questionIndex}
                  updateQuestionData={(idx, field, value) => handleLocalDataUpdate(field, value)}
                  updateOption={(idx, optIdx, value) => {
                    const newOptions = [...localQuestion.data.options];
                    newOptions[optIdx] = value;
                    handleLocalDataUpdate('options', newOptions);
                  }}
                  addOption={() => {
                    const newOptions = [...localQuestion.data.options, ''];
                    handleLocalDataUpdate('options', newOptions);
                  }}
                  removeOption={() => {
                    if (localQuestion.data.options.length > 2) {
                      const options = localQuestion.data.options.slice(0, -1);
                      const correctIndex = Math.min(localQuestion.data.correctIndex, options.length - 1);
                      setLocalQuestion({ ...localQuestion, data: { ...localQuestion.data, options, correctIndex } });
                    }
                  }}
                  pasteFromClipboard={(options) => {
                    setLocalQuestion({
                      ...localQuestion,
                      data: {
                        ...localQuestion.data,
                        options: options,
                        correctIndex: 0
                      }
                    });
                  }}
                />
              )}

              {localQuestion.type === 'multiple_choice' && (
                <MultipleChoiceEditor
                  question={localQuestion}
                  qIndex={questionIndex}
                  updateOption={(idx, optIdx, value) => {
                    const newOptions = [...localQuestion.data.options];
                    newOptions[optIdx] = value;
                    handleLocalDataUpdate('options', newOptions);
                  }}
                  addOption={() => {
                    const newOptions = [...localQuestion.data.options, ''];
                    handleLocalDataUpdate('options', newOptions);
                  }}
                  removeOption={() => {
                    if (localQuestion.data.options.length > 2) {
                      const options = localQuestion.data.options.slice(0, -1);
                      const correctIndices = (localQuestion.data.correctIndices || []).filter(i => i < options.length);
                      setLocalQuestion({ ...localQuestion, data: { ...localQuestion.data, options, correctIndices } });
                    }
                  }}
                  toggleMultipleChoice={(idx, optIdx) => {
                    const indices = localQuestion.data.correctIndices || [];
                    const idxPos = indices.indexOf(optIdx);
                    const newIndices = idxPos > -1
                      ? indices.filter(i => i !== optIdx)
                      : [...indices, optIdx];
                    handleLocalDataUpdate('correctIndices', newIndices);
                  }}
                  pasteFromClipboard={(options) => {
                    setLocalQuestion({
                      ...localQuestion,
                      data: {
                        ...localQuestion.data,
                        options: options,
                        correctIndices: [0]
                      }
                    });
                  }}
                />
              )}

              {localQuestion.type === 'true_false' && (
                <TrueFalseEditor
                  question={localQuestion}
                  qIndex={questionIndex}
                  updateQuestionData={(idx, field, value) => handleLocalDataUpdate(field, value)}
                />
              )}

              {localQuestion.type === 'numeric' && (
                <NumericEditor
                  question={localQuestion}
                  qIndex={questionIndex}
                  updateQuestionData={(idx, field, value) => handleLocalDataUpdate(field, value)}
                />
              )}

              {localQuestion.type === 'matching' && (
                <MatchingEditor
                  question={localQuestion}
                  qIndex={questionIndex}
                  updateQuestionData={(idx, field, value) => handleLocalDataUpdate(field, value)}
                  addMatchingPair={() => {
                    const { pairs } = localQuestion.data;
                    const correctPairs = Object.fromEntries(pairs.map((_, i) => [i, correctPairOf(i)]));
                    updatePairs([...pairs, { left: '', right: '' }], { ...correctPairs, [pairs.length]: pairs.length });
                  }}
                  removeMatchingPair={(idx, pairIdx) => {
                    if (localQuestion.data.pairs.length > 2) {
                      const { pairs } = localQuestion.data;
                      const correctPairs = {};
                      pairs.forEach((_, i) => {
                        if (i === pairIdx) return;
                        const left = i > pairIdx ? i - 1 : i;
                        const right = correctPairOf(i);
                        // Ha épp a hozzá tartozó jobb oldal törlődött, a saját sorának párja lesz a helyes
                        correctPairs[left] = right === pairIdx ? left : right > pairIdx ? right - 1 : right;
                      });
                      updatePairs(pairs.filter((_, i) => i !== pairIdx), correctPairs);
                    }
                  }}
                  updateMatchingPair={(idx, pairIdx, side, value) => {
                    const newPairs = [...localQuestion.data.pairs];
                    newPairs[pairIdx][side] = value;
                    handleLocalDataUpdate('pairs', newPairs);
                  }}
                />
              )}

              {localQuestion.type === 'cloze' && (
                <ClozeEditor
                  question={localQuestion}
                  onUpdate={(field, value) => handleLocalUpdate(field, value)}
                  onUpdateData={(field, value) => handleLocalDataUpdate(field, value)}
                />
              )}

              {localQuestion.type === 'essay' && (
                <EssayEditor
                  question={localQuestion}
                  qIndex={questionIndex}
                  updateQuestionData={(idx, field, value) => handleLocalDataUpdate(field, value)}
                />
              )}
            </div>
          </div>
        </div>

        {/* Footer - Actions */}
        <div className="border-t border-gray-200 dark:border-gray-700 p-3 sm:p-4 bg-gray-50 dark:bg-gray-800/50">
          <div className="flex gap-2 sm:gap-3 max-w-3xl mx-auto">
            <Button
              onClick={handleSave}
              variant="primary"
              size="lg"
              className="flex-1 flex items-center justify-center gap-2"
            >
              <Save className="w-5 h-5" />
              Mentés
            </Button>

            {onDelete && (
              <Button
                onClick={onDelete}
                aria-label="Kérdés törlése"
                variant="danger"
                size="lg"
                className="sm:w-auto"
              >
                <Trash2 className="w-5 h-5" />
              </Button>
            )}

            <Button
              onClick={requestClose}
              variant="secondary"
              size="lg"
              className="sm:w-auto"
            >
              Mégse
            </Button>
          </div>
        </div>
      </div>
    </>
  );
};

export default QuestionDrawer;