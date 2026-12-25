export const QUESTION_TYPE_LABELS = {
  single_choice: 'Egy válaszos',
  multiple_choice: 'Több válaszos',
  true_false: 'Igaz/Hamis',
  numeric: 'Számos',
  matching: 'Illesztéses',
  cloze: 'Kitöltendő',
  essay: 'Esszé'
};

const filled = (value) => String(value ?? '').trim() !== '';

// Megmondja, mi hiányzik a kérdésből; ha minden rendben, null.
export function getQuestionProblem({ type, text, data = {} }) {
  if (type !== 'cloze' && !filled(text)) return 'hiányzik a kérdés szövege';

  switch (type) {
    case 'single_choice':
      if (!data.options?.every(filled)) return 'van üres válaszlehetőség';
      return data.options[data.correctIndex] === undefined ? 'nincs megjelölve a helyes válasz' : null;
    case 'multiple_choice':
      if (!data.options?.every(filled)) return 'van üres válaszlehetőség';
      return data.correctIndices?.length ? null : 'nincs megjelölve helyes válasz';
    case 'true_false':
      return typeof data.correctAnswer === 'boolean' ? null : 'nincs megadva a helyes válasz';
    case 'numeric':
      return Number.isFinite(parseFloat(data.correctAnswer)) ? null : 'nincs megadva a helyes válasz';
    case 'matching':
      if (!(data.pairs?.length >= 2)) return 'legalább két pár kell';
      return data.pairs.every(p => filled(p.left) && filled(p.right)) ? null : 'van hiányos pár';
    case 'cloze':
      if (!filled(data.text)) return 'hiányzik a kérdés szövege';
      if (!data.blanks?.length) return 'nincs üres hely megadva';
      if (!data.blanks.every((_, i) => data.text.includes(`{${i}}`))) return 'a szövegből hiányzik egy üres hely jele, pl. {0}';
      return data.blanks.every(b => (b.type === 'dropdown' ? b.options.every(filled) : filled(b.correctAnswer)))
        ? null : 'van üres válasz';
    case 'essay':
      return null;
    default:
      return 'ismeretlen kérdéstípus';
  }
}

// A kitöltő válasza teljes-e (a kérdés `play` alakjához)
export function isAnswered({ question_type: type, question_data: data }, answer) {
  if (answer === undefined || answer === null) return false;
  switch (type) {
    case 'multiple_choice': return answer.length > 0;
    case 'numeric': return filled(answer);
    case 'matching': return data.pairs.every(p => filled(answer[p.left]));
    case 'cloze': return data.blanks.every((_, i) => filled(answer[i]));
    case 'essay': return filled(answer.text);
    default: return true;
  }
}

// Listákhoz: a Markdown-jelek nélküli szöveg
export const plainText = (markdown = '') => markdown
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/(\*\*|__|~~|`)/g, '')
  .replace(/(^|\s)\*(\S[^*]*)\*/g, '$1$2')
  .replace(/^(#{1,6}|>|[-*])\s+/gm, '')
  .trim();
