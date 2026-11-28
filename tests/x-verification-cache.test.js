'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

process.env.VIBEZ_OAUTH_SUPABASE_URL = 'https://example.supabase.co';
process.env.VIBEZ_OAUTH_SUPABASE_SECRET_KEY = 'sb_secret_test';
process.env.X_OAUTH_SESSION_SECRET = 'a'.repeat(64);

const x = require('../lib/x-oauth');

function response(status, value) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() { return value; },
    async text() { return JSON.stringify(value); }
  };
}

function session() {
  return {
    x_user_id: '123456',
    x_username: 'participant',
    expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    tokens: { access_token: 'test-token' }
  };
}

function installFetch({ lists = {}, xResponse = { data: [] } } = {}) {
  const calls = { x: 0, cacheWrites: 0, charges: 0 };
  global.fetch = async (url, options = {}) => {
    const value = String(url);
    if (value.includes('/rest/v1/vibez_x_verifier_state?')) {
      return response(200, [{ lists, comments: {}, account_id: 'official-account-id', spent_usd: 0 }]);
    }
    if (value.includes('/rest/v1/rpc/vibez_x_charge')) {
      calls.charges++;
      return response(200, true);
    }
    if (value.includes('/rest/v1/rpc/vibez_x_set_cache_entry')) {
      calls.cacheWrites++;
      return response(200, true);
    }
    if (value.includes('/rest/v1/rpc/vibez_x_record_billable_resources')) {
      return response(200, 0);
    }
    if (value.startsWith('https://api.x.com/2/')) {
      calls.x++;
      return response(200, xResponse);
    }
    throw new Error('Unexpected test fetch: ' + value);
  };
  return calls;
}

test('fresh positive evidence is reused without an X API request', async () => {
  const calls = installFetch({
    lists: {
      oauth_123456_like: { found: true, at: Date.now(), complete: true }
    }
  });
  const result = await x.verifyTasks(session(), ['like']);
  assert.equal(result.like, true);
  assert.equal(calls.x, 0);
  assert.equal(calls.charges, 0);
});

test('a fresh live negative result revokes previously positive evidence', async () => {
  const calls = installFetch({
    lists: {
      oauth_123456_like: { found: true, at: Date.now() - 16 * 60 * 1000, complete: true }
    },
    xResponse: { data: [] }
  });
  const result = await x.verifyTasks(session(), ['like']);
  assert.equal(result.like, false);
  assert.equal(calls.x, 1);
  assert.equal(calls.cacheWrites, 1);
});

test('incomplete pagination is an error and never writes a false negative', async () => {
  const calls = installFetch({
    xResponse: { data: [], meta: { next_token: 'more' } }
  });
  await assert.rejects(
    x.verifyTasks(session(), ['like']),
    (error) => error.code === 'X_VERIFICATION_INCOMPLETE' && error.status === 503
  );
  assert.equal(calls.x, 5);
  assert.equal(calls.cacheWrites, 0);
});
