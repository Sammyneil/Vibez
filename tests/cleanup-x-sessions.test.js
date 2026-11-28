'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

process.env.CRON_SECRET = 'test-cron-secret';
process.env.VIBEZ_OAUTH_SUPABASE_URL = 'https://example.supabase.co';
process.env.VIBEZ_OAUTH_SUPABASE_SECRET_KEY = 'sb_secret_test';
process.env.X_OAUTH_CLIENT_ID = 'test-client';
process.env.X_OAUTH_CLIENT_SECRET = 'test-client-secret';
process.env.X_OAUTH_SESSION_SECRET = 'a'.repeat(64);

const handler = require('../api/cron/cleanup-x-sessions');

function responseRecorder() {
  return {
    headers: {},
    statusCode: 200,
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}

test('cron cleanup rejects requests without the secret', async () => {
  const res = responseRecorder();
  await handler({ method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 401);
  assert.deepEqual(res.body, { ok: false, error: 'Unauthorized.' });
});

test('cron cleanup only accepts GET', async () => {
  const res = responseRecorder();
  await handler({ method: 'POST', headers: { authorization: 'Bearer test-cron-secret' } }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET');
});

test('cron cleanup deletes only expired OAuth sessions and returns a count', async () => {
  let calledUrl = '';
  let calledOptions;
  global.fetch = async (url, options) => {
    calledUrl = String(url);
    calledOptions = options;
    return {
      ok: true,
      status: 200,
      async text() { return JSON.stringify([{ session_hash: 'one' }, { session_hash: 'two' }]); }
    };
  };

  const res = responseRecorder();
  await handler({
    method: 'GET',
    headers: { authorization: 'Bearer test-cron-secret' }
  }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, deleted: 2 });
  assert.match(calledUrl, /x_oauth_sessions\?expires_at=lt\./);
  assert.equal(calledOptions.method, 'DELETE');
  assert.equal(calledOptions.headers.Prefer, 'return=representation');
});
