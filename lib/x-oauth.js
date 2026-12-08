'use strict';

const crypto = require('crypto');
const COOKIE = 'vibez_x_session';
const POST_ID = '2125564862365364671';
const SECOND_POST_ID = '2129992951275389336';
const TARGET_USERNAME = 'Vibez_coin';
const API = 'https://api.x.com/2';
// Reuse positive evidence across reloads and align its lifetime with the
// background revalidation cadence. A successful live negative still revokes the task.
const CACHE_TTL_MS = 15 * 60 * 1000;
const NEGATIVE_TTL_MS = 30 * 1000;
const MAX_PAGES = 5;
// Default to $1.20 while the reported external X credit balance is $1.50,
// retaining a 20% safety reserve. Override with VIBEZ_X_BUDGET_USD when credits change.
function verifierBudgetUsd() {
  const value = Number(process.env.VIBEZ_X_BUDGET_USD || 1.2);
  return Number.isFinite(value) && value > 0 ? Math.min(value, 1000) : 1.2;
}
const inflight = new Map();

function config() {
  return {
    clientId: process.env.X_OAUTH_CLIENT_ID || '',
    clientSecret: process.env.X_OAUTH_CLIENT_SECRET || '',
    redirectUri: process.env.X_OAUTH_REDIRECT_URI || 'https://www.vibecoinonsol.online/api/x-auth/callback',
    supabaseUrl: (process.env.VIBEZ_OAUTH_SUPABASE_URL || process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, ''),
    supabaseKey: process.env.VIBEZ_OAUTH_SUPABASE_SECRET_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    encryptionKey: process.env.X_OAUTH_SESSION_SECRET || ''
  };
}
function ready() {
  const c = config();
  return !!(c.clientId && c.clientSecret && c.supabaseUrl && c.supabaseKey && c.encryptionKey);
}
function keyBytes(value) {
  if (/^[a-f0-9]{64}$/i.test(value)) return Buffer.from(value, 'hex');
  const decoded = Buffer.from(value, 'base64');
  return decoded.length === 32 ? decoded : crypto.createHash('sha256').update(value).digest();
}
function getCookie(req, name) {
  const item = (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(name + '='));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : '';
}
function setCookie(res, id, age) {
  const existing = res.getHeader('Set-Cookie');
  const session = COOKIE + '=' + encodeURIComponent(id) + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + age;
  res.setHeader('Set-Cookie', existing ? [].concat(existing, session) : session);
}
function clearCookie(res) {
  res.setHeader('Set-Cookie', COOKIE + '=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
}
function encrypt(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBytes(config().encryptionKey), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((part) => part.toString('base64url')).join('.');
}
function decrypt(value) {
  const parts = String(value).split('.').map((part) => Buffer.from(part, 'base64url'));
  if (parts.length !== 3) throw new Error('Invalid encrypted X session.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBytes(config().encryptionKey), parts[0]);
  decipher.setAuthTag(parts[1]);
  return JSON.parse(Buffer.concat([decipher.update(parts[2]), decipher.final()]).toString('utf8'));
}
async function db(path, options = {}) {
  const c = config();
  const response = await fetch(c.supabaseUrl + '/rest/v1/' + path, {
    ...options,
    headers: {
      apikey: c.supabaseKey,
      ...(c.supabaseKey.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + c.supabaseKey }),
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    console.error('X OAuth storage returned', response.status, detail.slice(0, 300));
    throw Object.assign(new Error('X OAuth session storage failed: ' + response.status), { status: 503, code: 'X_STORAGE_UNAVAILABLE' });
  }
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}
async function storeSession(id, tokens, user) {
  const hash = crypto.createHash('sha256').update(id).digest('hex');
  await db('x_oauth_sessions?on_conflict=session_hash', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      session_hash: hash,
      token_ciphertext: encrypt(tokens),
      x_user_id: user.id,
      x_username: user.username,
      expires_at: new Date(Date.now() + Number(tokens.expires_in || 7200) * 1000).toISOString(),
      updated_at: new Date().toISOString()
    })
  });
}
async function loadSession(req) {
  const id = getCookie(req, COOKIE);
  if (!/^[a-f0-9]{64}$/.test(id)) return null;
  const hash = crypto.createHash('sha256').update(id).digest('hex');
  const rows = await db('x_oauth_sessions?session_hash=eq.' + hash + '&select=session_hash,token_ciphertext,x_user_id,x_username,expires_at&limit=1');
  return Array.isArray(rows) && rows.length
    ? { ...rows[0], sessionId: id, tokens: decrypt(rows[0].token_ciphertext) }
    : null;
}
async function saveTokens(session, tokens) {
  session.tokens = { ...session.tokens, ...tokens };
  await db('x_oauth_sessions?session_hash=eq.' + session.session_hash, {
    method: 'PATCH',
    body: JSON.stringify({
      token_ciphertext: encrypt(session.tokens),
      expires_at: new Date(Date.now() + Number(session.tokens.expires_in || 7200) * 1000).toISOString(),
      updated_at: new Date().toISOString()
    })
  });
}
async function verifierState() {
  const rows = await db('vibez_x_verifier_state?select=spent_usd,budget_spent_usd,account_id,lists,comments,done&singleton=eq.true');
  if (!Array.isArray(rows) || !rows[0]) throw Object.assign(new Error('X verifier state migration is not installed.'), { status: 503, code: 'X_VERIFIER_STATE_MISSING' });
  return rows[0];
}
async function setCacheEntry(field, key, value) {
  const result = await db('rpc/vibez_x_set_cache_entry', {
    method: 'POST',
    body: JSON.stringify({ p_field: field, p_key: key, p_value: value })
  });
  if (result !== true) throw Object.assign(new Error('Could not persist X verification cache.'), { status: 503, code: 'X_CACHE_WRITE_FAILED' });
}
async function charge(amount) {
  const result = await db('rpc/vibez_x_charge', {
    method: 'POST',
    body: JSON.stringify({ p_usd: amount, p_budget_usd: verifierBudgetUsd() })
  });
  if (result !== true) {
    // Record why the atomic reservation was refused without logging any
    // participant identifiers, OAuth tokens, or request headers.
    let observedSpentUsd = null;
    try {
      // Read only the ledger scalar. This is an observation after rejection,
      // not an atomic snapshot of the rejected UPDATE (another request may
      // refund a reservation before this diagnostic read completes).
      const rows = await db('vibez_x_verifier_state?select=budget_spent_usd&singleton=eq.true');
      const parsed = Array.isArray(rows) && rows[0] ? Number(rows[0].budget_spent_usd) : NaN;
      if (Number.isFinite(parsed)) observedSpentUsd = Number(parsed.toFixed(4));
    } catch (diagnosticError) {
      console.error('X budget rejection diagnostic lookup failed:', diagnosticError && diagnosticError.code || 'state_unavailable');
    }
    console.error('X API budget reservation rejected:', JSON.stringify({
      requestedUsd: Number(Number(amount).toFixed(4)),
      observedBudgetSpentUsd: observedSpentUsd,
      limitUsd: verifierBudgetUsd()
    }));
    const error = new Error('The shared X API verification budget has been reached.');
    error.code = 'X_BUDGET';
    error.status = 402;
    throw error;
  }
}
async function refund(amount) {
  if (amount <= 0) return;
  const result = await db('rpc/vibez_x_charge', {
    method: 'POST',
    body: JSON.stringify({ p_usd: -amount, p_budget_usd: verifierBudgetUsd() })
  });
  if (result !== true) throw new Error('Could not reconcile the X API budget reservation.');
}
async function consumeIp(req) {
  const raw = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (!raw) throw Object.assign(new Error('Could not identify this request.'), { status: 400 });
  const secret = process.env.RATE_LIMIT_SECRET || config().supabaseKey;
  const hash = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  const result = await db('rpc/vibez_x_consume_ip', {
    method: 'POST',
    body: JSON.stringify({ p_ip_hash: hash, p_now_ms: Date.now() })
  });
  return result === true;
}
function requestPricing(path) {
  // Reserve the maximum cost for one 99-item page, then reconcile against
  // unique billable resource IDs using X's UTC-day deduplication window.
  if (/\/following(?:\?|$)/.test(path)) return { reserve: 0.99, kind: 'user', unit: 0.01 };
  if (/\/liked_tweets(?:\?|$)/.test(path)) return { reserve: 0.099, kind: 'like', unit: 0.001 };
  if (/\/retweeted_by(?:\?|$)/.test(path)) return { reserve: 0.99, kind: 'user', unit: 0.01 };
  if (/\/users\/by\/username\//.test(path)) return { reserve: 0.01, kind: 'user', unit: 0.01 };
  if (/\/tweets\//.test(path)) return { reserve: 0.005, kind: 'post', unit: 0.005 };
  return { reserve: 0.01, kind: 'user', unit: 0.01 };
}
async function xRequest(path, token) {
  const pricing = requestPricing(path);
  await charge(pricing.reserve);
  let response;
  let payload;
  try {
    response = await fetch(API + path, { headers: { Authorization: 'Bearer ' + token } });
    payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const title = String(payload.title || payload.error || '');
      const detail = String(payload.detail || payload.message || '');
      const type = String(payload.type || '');
      const error = new Error(response.status === 402
        ? 'X API returned HTTP 402. Check that the configured OAuth app is the same X Developer app that holds the available credits.'
        : response.status === 401
          ? 'X authorization expired. Reconnect your X account.'
          : response.status === 403
            ? 'X denied access to the Follow list. Reconnect after the VIBEZ X app has the required follows.read permission.'
            : response.status === 429
              ? 'X API rate limit reached. Try again later.'
              : 'X API verification is temporarily unavailable.');
      error.status = response.status;
      if (response.status === 402) error.code = 'X_CREDITS_OR_APP_MISMATCH';
      if (response.status === 403) error.code = 'X_FOLLOW_PERMISSION_REQUIRED';
      error.xDiagnostic = {
        endpoint: path.split('?')[0],
        status: response.status,
        title: title.slice(0, 120),
        detail: detail.slice(0, 240),
        type: type.slice(0, 160)
      };
      throw error;
    }
  } catch (error) {
    // A failed budget refund must never hide the original X API failure.
    try {
      await refund(pricing.reserve);
    } catch (refundError) {
      console.error('X API budget refund failed:', refundError && refundError.message || 'unknown error');
    }
    if (error && error.xDiagnostic) {
      console.error('X API verification failed:', JSON.stringify(error.xDiagnostic));
    } else {
      console.error('X API verification returned an error:', error && error.status || error && error.message, error && error.code || '');
    }
    throw error;
  }
  const resources = (Array.isArray(payload.data) ? payload.data : (payload.data ? [payload.data] : []))
    .filter((item) => item && item.id)
    .map((item) => ({ id: String(item.id), kind: pricing.kind, cost: pricing.unit }));
  // X deduplicates billable resource IDs within each UTC day. Keep a matching
  // local ledger so repeated pagination and participant checks are not charged
  // again by VIBEZ after X has already billed the resource once.
  try {
    const actualValue = await db('rpc/vibez_x_record_billable_resources', {
      method: 'POST',
      body: JSON.stringify({ p_items: resources })
    });
    const actual = Number(actualValue);
    if (!Number.isFinite(actual) || actual < 0) {
      throw new Error('Invalid billable resource total returned by Supabase.');
    }
    if (actual < pricing.reserve) {
      await refund(pricing.reserve - actual);
    } else if (actual > pricing.reserve) {
      await charge(actual - pricing.reserve);
    }
  } catch (billingError) {
    // Verification results must not be converted into failures by accounting.
    // Retain the reservation conservatively if the ledger cannot reconcile.
    console.error('X API resource billing reconciliation failed:', billingError && billingError.message || 'unknown error');
  }
  return payload;
}
async function accessToken(session) {
  if (Date.parse(session.expires_at) > Date.now() + 60000) return session.tokens.access_token;
  if (!session.tokens.refresh_token) throw Object.assign(new Error('Reconnect your X account.'), { status: 401 });
  const c = config();
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: session.tokens.refresh_token,
    client_id: c.clientId
  });
  const response = await fetch('https://api.x.com/2/oauth2/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: 'Basic ' + Buffer.from(c.clientId + ':' + c.clientSecret).toString('base64')
    },
    body
  });
  const tokens = await response.json().catch(() => ({}));
  if (!response.ok || !tokens.access_token) {
    throw Object.assign(new Error('X session expired. Reconnect your X account.'), { status: 401 });
  }
  await saveTokens(session, tokens);
  return session.tokens.access_token;
}
async function targetAccountId(token) {
  const current = await verifierState();
  if (current.account_id) return current.account_id;
  const result = await xRequest('/users/by/username/' + encodeURIComponent(TARGET_USERNAME) + '?user.fields=id', token);
  if (!result.data || !result.data.id) throw new Error('Could not resolve the official Vibez X account.');
  await db('vibez_x_verifier_state?singleton=eq.true', {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ account_id: result.data.id, updated_at: new Date().toISOString() })
  });
  return result.data.id;
}
async function hasId(path, token, expectedId, cacheKey, options = {}) {
  const now = Date.now();
  const current = await verifierState();
  const cached = current.lists && current.lists[cacheKey];
  const ttl = cached && cached.found ? CACHE_TTL_MS : NEGATIVE_TTL_MS;
  if (!options.forceRefresh && !(options.refreshNegative && cached && cached.found === false) && cached && now - Number(cached.at || 0) < ttl) {
    return !!cached.found;
  }
  if (inflight.has(cacheKey)) return inflight.get(cacheKey);
  const pending = (async () => {
    let next = '';
    let found = false;
    let complete = false;
    let pages = 0;
    while (pages < MAX_PAGES) {
      const separator = path.includes('?') ? '&' : '?';
      const pagePath = path + (next ? separator + 'pagination_token=' + encodeURIComponent(next) : '');
      const payload = await xRequest(pagePath, token);
      const rows = Array.isArray(payload.data) ? payload.data : [];
      if (rows.some((item) => item.id === expectedId)) {
        found = true;
        complete = true;
        break;
      }
      pages++;
      next = payload.meta && payload.meta.next_token || '';
      if (!next) {
        complete = true;
        break;
      }
    }
    // A truncated pagination scan is not evidence that an action was undone.
    // Preserve the previous cache and let the next scheduled check retry.
    if (!complete) {
      throw Object.assign(new Error('X verification could not inspect the complete result list.'), {
        status: 503,
        code: 'X_VERIFICATION_INCOMPLETE'
      });
    }
    await setCacheEntry('lists', cacheKey, { found, at: Date.now(), complete: true });
    return found;
  })();
  inflight.set(cacheKey, pending);
  try {
    return await pending;
  } finally {
    inflight.delete(cacheKey);
  }
}
async function cachedVerifications(session) {
  const current = await verifierState();
  const lists = current.lists || {};
  const result = {};
  for (const task of ['x', 'like', 'repost', 'like2', 'repost2']) {
    const cached = lists['oauth_' + session.x_user_id + '_' + task];
    // A positive verification is a completed airdrop requirement. Keep it
    // sticky across refreshes; submission still performs a forced live check.
    result[task] = !!(cached && cached.found === true);
  }
  const comments = current.comments || {};
  let commentUrl = '';
  for (const [key, cached] of Object.entries(comments)) {
    if (key.startsWith(session.x_user_id + ':') && cached && cached.ok === true) {
      const tweetId = key.slice(session.x_user_id.length + 1);
      if (cached.parentPostId === POST_ID && /^\d{5,25}$/.test(tweetId)) {
        commentUrl = 'https://x.com/' + encodeURIComponent(session.x_username) + '/status/' + tweetId;
        break;
      }
    }
  }
  let commentUrl2 = '';
  for (const [key, cached] of Object.entries(comments)) {
    if (key.startsWith(session.x_user_id + ':') && cached && cached.ok === true && cached.parentPostId === SECOND_POST_ID) {
      const tweetId = key.slice(session.x_user_id.length + 1);
      if (/^\d{5,25}$/.test(tweetId)) { commentUrl2 = 'https://x.com/' + encodeURIComponent(session.x_username) + '/status/' + tweetId; break; }
    }
  }
  return { tasks: result, commentUrl, commentUrl2 };
}
async function verifyTasks(session, requested, options = {}) {
  const token = await accessToken(session);
  const selected = !requested ? ['x', 'like', 'repost', 'like2', 'repost2'] : requested;
  const output = {};
  for (const task of selected) {
    const cacheKey = 'oauth_' + session.x_user_id + '_' + task;
    if (task === 'x') {
      // Only Follow needs the official account ID; Like and Repost do not.
      const targetId = await targetAccountId(token);
      output.x = await hasId(
        '/users/' + encodeURIComponent(session.x_user_id) + '/following?max_results=99',
        token, targetId, cacheKey, options
      );
    } else if (task === 'like') {
      output.like = await hasId(
        '/users/' + encodeURIComponent(session.x_user_id) + '/liked_tweets?max_results=99',
        token, POST_ID, cacheKey, options
      );
    } else if (task === 'repost') {
      output.repost = await hasId(
        '/tweets/' + POST_ID + '/retweeted_by?max_results=99',
        token, session.x_user_id, cacheKey, options
      );
    } else if (task === 'like2') {
      output.like2 = await hasId(
        '/users/' + encodeURIComponent(session.x_user_id) + '/liked_tweets?max_results=99',
        token, SECOND_POST_ID, cacheKey, options
      );
    } else if (task === 'repost2') {
      output.repost2 = await hasId(
        '/tweets/' + SECOND_POST_ID + '/retweeted_by?max_results=99',
        token, session.x_user_id, cacheKey, options
      );
    } else {
      throw new Error('Unknown X verification task.');
    }
  }
  return output;
}
function parseCommentUrl(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^(www|mobile)\./, '');
    const match = url.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/status\/(\d{5,25})(?:\/.*)?$/);
    if ((host !== 'x.com' && host !== 'twitter.com') || !match) return null;
    return { username: match[1], id: match[2] };
  } catch {
    return null;
  }
}
async function verifyReply(session, value, options = {}) {
  const expectedPostId = options.postId === SECOND_POST_ID ? SECOND_POST_ID : POST_ID;
  const parsed = parseCommentUrl(value);
  if (!parsed) return { ok: false, status: 400, error: 'Please provide a valid X comment link.' };
  if (parsed.username.toLowerCase() !== String(session.x_username || '').toLowerCase()) {
    return { ok: false, status: 400, error: 'The comment link must belong to the X account connected to this entry.' };
  }
  const cacheKey = session.x_user_id + ':' + parsed.id;
  const current = await verifierState();
  const cached = current.comments && current.comments[cacheKey];
  if (!options.forceRefresh && cached && cached.parentPostId === expectedPostId && Date.now() - Number(cached.at || 0) < (cached.ok ? CACHE_TTL_MS : NEGATIVE_TTL_MS)) {
    return cached.ok
      ? { ok: true, authorId: cached.authorId, username: session.x_username }
      : { ok: false, status: 400, error: cached.reason || 'That post is not a direct reply to our launch post.' };
  }
  const token = await accessToken(session);
  const payload = await xRequest('/tweets/' + encodeURIComponent(parsed.id) + '?tweet.fields=author_id,conversation_id,referenced_tweets', token);
  const tweet = payload.data;
  const reply = tweet && Array.isArray(tweet.referenced_tweets)
    ? tweet.referenced_tweets.find((reference) => reference.type === 'replied_to')
    : null;
  const ok = !!(tweet && tweet.author_id === session.x_user_id && reply && reply.id === expectedPostId && tweet.conversation_id === expectedPostId);
  const result = {
    ok,
    parentPostId: expectedPostId,
    authorId: tweet && tweet.author_id || '',
    at: Date.now(),
    reason: ok ? '' : 'Your X post must be a direct reply to the official Vibez launch post from your connected X account.'
  };
  await setCacheEntry('comments', cacheKey, result);
  return ok
    ? { ok: true, authorId: tweet.author_id, username: session.x_username }
    : { ok: false, status: 400, error: result.reason };
}
module.exports = {
  config, ready, COOKIE, getCookie, setCookie, clearCookie, encrypt, decrypt, SECOND_POST_ID,
  storeSession, loadSession, accessToken, verifyTasks, cachedVerifications, verifyReply, consumeIp, db
};
