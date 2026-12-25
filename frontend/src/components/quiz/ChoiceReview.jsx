import React from 'react';

const GREEN = 'bg-green-200 dark:bg-green-800 text-green-800 dark:text-green-200';
const RED = 'bg-red-200 dark:bg-red-800 text-red-800 dark:text-red-200';

// Egy- és többválaszos kérdés visszanézése. A kihagyott helyes válasz kerete szaggatott,
// hogy ránézésre is elváljon attól, amit a kitöltő megjelölt.
const ChoiceReview = ({ options, selected, correct, multiple = false }) => {
  const missedLabel = multiple
    ? '✓ Helyes, de nem jelölted be'
    : selected.length > 0 ? '✓ Ez a helyes, de nem ezt választottad' : '✓ Ez a helyes válasz';

  return (
    <div className="space-y-2">
      {selected.length === 0 && (
        <p className="text-sm font-medium text-red-700 dark:text-red-400">Nem jelöltél meg választ.</p>
      )}
      {options.map((option, idx) => {
        const isSelected = selected.includes(idx);
        const isCorrect = correct.includes(idx);

        let box = 'bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600';
        let text = 'text-gray-700 dark:text-gray-300';
        let badge = null;
        if (isCorrect) {
          box = isSelected
            ? 'bg-green-100 dark:bg-green-900/30 border-2 border-green-400 dark:border-green-600'
            : 'bg-white dark:bg-gray-800 border-2 border-dashed border-green-400 dark:border-green-600';
          text = 'font-semibold text-green-800 dark:text-green-300';
          badge = { style: GREEN, label: isSelected ? '✓ Ezt jelölted, helyes' : missedLabel };
        } else if (isSelected) {
          box = 'bg-red-100 dark:bg-red-900/30 border-2 border-red-300 dark:border-red-600';
          text = 'font-semibold text-red-800 dark:text-red-300';
          badge = { style: RED, label: '✗ Ezt jelölted, helytelen' };
        }

        return (
          <div key={idx} className={`p-3 rounded-lg transition-colors ${box}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-gray-700 dark:text-gray-300">{String.fromCharCode(65 + idx)}.</span>
              <span className={`flex-1 transition-colors ${text}`}>{option}</span>
              {badge && (
                <span className={`text-xs px-2 py-1 rounded-full font-medium ${badge.style}`}>{badge.label}</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default ChoiceReview;
