import { screen, within, fireEvent } from '@testing-library/react';
import ConfirmDialog from '../components/common/ConfirmDialog';
import ToastContainer from '../components/common/ToastContainer';

// Ál-backend: a kulcs "METÓDUS /útvonal", az érték a válasz vagy egy (body) => válasz függvény.
// Hibaválasz: { __status: 500, message: '...' }
export function mockApi(routes = {}) {
  const calls = [];
  global.fetch = jest.fn(async (url, options = {}) => {
    const { pathname, search } = new URL(url);
    const method = options.method || 'GET';
    const body = typeof options.body === 'string' ? JSON.parse(options.body) : options.body;
    calls.push({ method, path: pathname + search, body, options });
    const route = routes[`${method} ${pathname}`];
    const data = typeof route === 'function' ? await route(body) : route;
    const status = data === undefined ? 404 : data?.__status || 200;
    return { ok: status < 400, status, statusText: String(status), json: async () => data ?? {} };
  });
  return {
    calls,
    find: (method, path) => calls.find(c => c.method === method && c.path === path)
  };
}

// Ismert, még javítatlan hiba. A törzs a HELYES viselkedést írja le.
// Amíg a hiba él, a teszt zöld; a javítás után pirosra vált: akkor írd át sima test()-re.
// A tényleges hibaüzenetek: KNOWN_BUGS=show
export function knownBug(name, fn) {
  test(`[ISMERT HIBA] ${name}`, async () => {
    try {
      await fn();
    } catch (err) {
      if (process.env.KNOWN_BUGS === 'show') process.stderr.write(`\n[ISMERT HIBA] ${name}\n  ${err.message.slice(0, 300)}\n`);
      return;
    }
    throw new Error('Ez a hiba már javítva van: cseréld a knownBug() hívást test()-re.');
  });
}

export const dbQuestion = (id, question_type, question_data, extra = {}) => ({
  id, question_type, question_data, question_text: `${question_type} kérdés`, points: 1, explanation: null, ...extra
});

// A komponens az értesítésekkel és a megerősítő ablakkal együtt
export const withToasts = ui => <>{ui}<ConfirmDialog /><ToastContainer /></>;

// Válasz a megerősítő ablakban
export const answerDialog = async label =>
  fireEvent.click(within(await screen.findByRole('dialog')).getByText(label));
