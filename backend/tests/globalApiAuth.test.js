const assert = require('node:assert/strict');
const { test, beforeEach, afterEach } = require('node:test');
const { requireApiKey } = require('../middleware/globalApiAuth');

const original = { key: process.env.API_SECRET_KEY, warn: console.warn, error: console.error };
beforeEach(() => {
  process.env.API_SECRET_KEY = 'jo-kulcs';
  console.warn = console.error = () => {};
});
afterEach(() => {
  if (original.key === undefined) delete process.env.API_SECRET_KEY;
  else process.env.API_SECRET_KEY = original.key;
  console.warn = original.warn;
  console.error = original.error;
});

// Megjegyzés: ezt a middleware-t az app.js jelenleg nem használja.
function call(path, key) {
  let result = 'next';
  const res = { status: code => { result = code; return res; }, json: () => res };
  let nextCalls = 0;
  requireApiKey({ path, ip: '::1', headers: key ? { 'x-api-key': key } : {} }, res, () => { nextCalls++; });
  assert.equal(nextCalls, result === 'next' ? 1 : 0);
  return result;
}

test('API-kulcs ellenőrzése', () => {
  assert.equal(call('/api/quizzes', 'jo-kulcs'), 'next');
  assert.equal(call('/api/quizzes', 'rossz-kulcs'), 403);
  assert.equal(call('/api/quizzes'), 401);
  assert.equal(call('/auth/google'), 'next');
});

test('beállítatlan kulcsnál senkit sem enged be', () => {
  delete process.env.API_SECRET_KEY;
  assert.equal(call('/api/quizzes', 'barmi'), 500);
});
