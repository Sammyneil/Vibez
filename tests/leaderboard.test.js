'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
process.env.VIBEZ_REFERRALS_ENABLED = 'true';
delete process.env.X_OAUTH_CLIENT_ID;
delete process.env.X_OAUTH_CLIENT_SECRET;
delete process.env.X_OAUTH_SESSION_SECRET;

const handler = require('../api/leaderboard');

function recorder() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}

test('leaderboard accepts GET only', async () => {
  const res = recorder();
  await handler({ method: 'POST' }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET');
});

test('leaderboard ranks verified referrals and does not expose private fields', async () => {
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    const rows = String(url).includes('vibez_referrals')
      ? [{ referrer_x_user_id: 'x-1' }, { referrer_x_user_id: 'x-1' }, { referrer_x_user_id: 'x-2' }]
      : [
          { x_user_id: 'x-1', x_username: 'alpha', created_at: '2026-01-01T00:00:00Z', email: 'private@example.com', wallet_address: 'secret-wallet' },
          { x_user_id: 'x-2', x_username: 'beta', created_at: '2026-01-02T00:00:00Z' },
          { x_user_id: 'x-3', x_username: 'no_verified_referrals', created_at: '2026-01-02T12:00:00Z' },
          { x_user_id: 'x-1', x_username: 'alpha_duplicate', created_at: '2026-01-03T00:00:00Z' }
        ];
    return { ok: true, status: 200, async json() { return rows; } };
  };
  const res = recorder();
  await handler({ method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.total, 2);
  assert.deepEqual(res.body.rows, [{ u: 'alpha', r: 2 }, { u: 'beta', r: 1 }]);
  assert.equal(JSON.stringify(res.body).includes('no_verified_referrals'), false);
  assert.equal(JSON.stringify(res.body).includes('private@example.com'), false);
  assert.equal(JSON.stringify(res.body).includes('secret-wallet'), false);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => call.options.headers.apikey === 'test-service-role-key'));
});

test('leaderboard returns a safe unavailable response when storage fails', async () => {
  global.fetch = async () => ({ ok: false, status: 500, async json() { return {}; } });
  const res = recorder();
  await handler({ method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.body, {
    ok: false,
    rows: [],
    total: 0,
    message: 'Leaderboard is temporarily unavailable.'
  });
});
