'use strict';

const CFG = {
  account: 'Vibez_coin',
  postId: '2125564862365364671',
  budget: 5,
  reserve: 0.25,
  price: { post: 0.005, user: 0.01, owned: 0.001 },
  recrawlMs: 10 * 60 * 1000,
  negativeTtlMs: 10 * 60 * 1000,
  maxPages: { followers: 5, reposters: 5, likers: 5, quoters: 3 },
  checks: { follow: true, like: true, repost: true, quote: false },
  ipLimit: 40
};
const memory = { state: null, inflight: {}, comments: {}, ip: {} };
const LISTS = {
  followers: { path: async (s) => '/2/users/' + (await accountId(s)) + '/followers', price: CFG.price.owned, size: 200, incremental: true },
  reposters: { path: async () => '/2/tweets/' + CFG.postId + '/retweeted_by', price: CFG.price.user, size: 100 },
  likers: { path: async () => '/2/tweets/' + CFG.postId + '/liking_users', price: CFG.price.user, size: 100 },
  quoters: { path: async () => '/2/tweets/' + CFG.postId + '/quote_tweets', price: CFG.price.post, size: 100, author: true }
};
class BudgetError extends Error {}

function config() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const token = process.env.X_BEARER_TOKEN || process.env.X_API_BEARER_TOKEN || '';
  if (!url || !key || !token) throw new Error('X verifier is not configured');
  return { url, key, token, secretKey: !!process.env.SUPABASE_SECRET_KEY };
}
function dbHeaders(c) {
  return { apikey: c.key, ...(c.secretKey ? {} : { Authorization: 'Bearer ' + c.key }), 'Content-Type': 'application/json' };
}
async function dbRequest(path, options) {
  const c = config();
  const r = await fetch(c.url + '/rest/v1/' + path, { ...options, headers: { ...dbHeaders(c), ...(options && options.headers || {}) } });
  if (!r.ok) throw new Error('Verifier storage error ' + r.status);
  return r.status === 204 ? null : r.json();
}
async function state() {
  if (memory.state) return memory.state;
  const rows = await dbRequest('vibez_x_verifier_state?select=spent_usd,account_id,lists,comments,done,ip_hits&singleton=eq.true', {});
  if (!rows || !rows[0]) throw new Error('Verifier state migration is not installed');
  memory.state = rows[0];
  return memory.state;
}
async function persist(patch) {
  const s = await state();
  Object.assign(s, patch);
  await dbRequest('vibez_x_verifier_state?singleton=eq.true', {
    method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() })
  });
}
async function setJsonEntry(field, key, value) {
  const result = await dbRequest('rpc/vibez_x_set_cache_entry', {
    method: 'POST', body: JSON.stringify({ p_field: field, p_key: key, p_value: value })
  });
  if (result !== true) throw new Error('Could not persist verifier cache entry');
  const s = await state();
  s[field] = { ...(s[field] || {}), [key]: value };
}
async function consumeIpLimit(ipHash, now) {
  return dbRequest('rpc/vibez_x_consume_ip', {
    method: 'POST', body: JSON.stringify({ p_ip_hash: ipHash, p_now_ms: now })
  });
}
async function charge(amount) {
  const result = await dbRequest('rpc/vibez_x_charge', { method: 'POST', body: JSON.stringify({ p_usd: amount }) });
  if (result !== true) throw new BudgetError('budget');
  memory.state.spent_usd = Number(memory.state.spent_usd || 0) + amount;
}
async function refund(amount) {
  if (amount <= 0) return;
  const result = await dbRequest('rpc/vibez_x_charge', { method: 'POST', body: JSON.stringify({ p_usd: -amount }) });
  if (result !== true) throw new Error('Could not reconcile X API budget reservation');
  memory.state.spent_usd = Math.max(0, Number(memory.state.spent_usd || 0) - amount);
}
async function reservedXGet(path, params, maximumCost, unitCost) {
  if (!canAfford(maximumCost)) throw new BudgetError('budget');
  await charge(maximumCost);
  try {
    const result = await xGet(path, params);
    const actual = (Array.isArray(result.data) ? result.data.length : (result.data ? 1 : 0)) * unitCost;
    await refund(maximumCost - actual);
    return result;
  } catch (error) {
    await refund(maximumCost);
    throw error;
  }
}
function canAfford(amount) {
  const s = memory.state;
  return Number(s.spent_usd || 0) + amount <= CFG.budget - CFG.reserve;
}
async function xGet(path, params) {
  const c = config();
  const url = new URL('https://api.x.com' + path);
  Object.entries(params || {}).forEach(([k, v]) => url.searchParams.set(k, String(v)));
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + c.token } });
    if (r.status === 429) {
      const reset = Number(r.headers.get('x-rate-limit-reset')) * 1000;
      await new Promise((resolve) => setTimeout(resolve, Math.min(Math.max(reset - Date.now(), 1000), 5000)));
      continue;
    }
    const body = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(body.detail || body.title || 'X API error'); e.status = r.status; throw e; }
    return body;
  }
  const e = new Error('X API rate limited'); e.status = 429; throw e;
}
async function accountId(s) {
  if (s.account_id) return s.account_id;
  if (!canAfford(CFG.price.user)) throw new BudgetError('budget');
  const b = await reservedXGet('/2/users/by/username/' + CFG.account, {}, CFG.price.user, CFG.price.user);
  if (!b.data || !b.data.id) throw new Error('X account lookup returned no ID');
  await persist({ account_id: b.data.id });
  return b.data.id;
}
function idSet(s, name) { return new Set((s.lists[name] && s.lists[name].ids) || []); }
function listAge(s, name) { return s.lists[name] ? Date.now() - Number(s.lists[name].at || 0) : Infinity; }
async function crawl(name) {
  const s = await state(), spec = LISTS[name], ids = idSet(s, name), path = await spec.path(s);
  let token = '', pages = 0, complete = true;
  while (true) {
    const maximum = spec.size * spec.price;
    if (!canAfford(maximum)) { complete = false; break; }
    const params = { max_results: spec.size };
    if (spec.author) params['tweet.fields'] = 'author_id';
    if (token) params.pagination_token = token;
    const page = await reservedXGet(path, params, maximum, spec.price), rows = page.data || [];
    let fresh = 0;
    rows.forEach((row) => { const id = spec.author ? row.author_id : row.id; if (id && !ids.has(id)) { ids.add(id); fresh++; } });
    pages++;
    token = page.meta && page.meta.next_token || '';
    if (!token) break;
    if (spec.incremental && fresh === 0) break;
    if (pages >= CFG.maxPages[name]) { complete = false; break; }
  }
  const listValue = { ids: Array.from(ids), at: Date.now(), complete };
  await setJsonEntry('lists', name, listValue);
}
async function refresh(name) {
  if (!memory.inflight[name]) memory.inflight[name] = crawl(name).finally(() => { delete memory.inflight[name]; });
  return memory.inflight[name];
}
async function has(name, id) {
  let s = await state();
  if (idSet(s, name).has(id)) return { found: true };
  if (listAge(s, name) > CFG.recrawlMs) {
    await refresh(name); s = await state();
    if (idSet(s, name).has(id)) return { found: true };
  }
  const list = s.lists[name];
  return { found: false, incomplete: !(list && list.complete), retryAfter: Math.max(0, Math.ceil((CFG.recrawlMs - listAge(s, name)) / 1000)) };
}
async function lookupComment(id) {
  const s = await state(), cached = s.comments[id];
  if (cached && (cached.ok || Date.now() - cached.at < CFG.negativeTtlMs)) return cached;
  if (memory.comments[id]) return memory.comments[id];
  const pending = (async () => {
    const b = await reservedXGet('/2/tweets/' + encodeURIComponent(id), { 'tweet.fields': 'author_id,conversation_id,referenced_tweets' }, CFG.price.post, CFG.price.post);
    const t = b.data;
    const isReply = (t.referenced_tweets || []).some((r) => r.type === 'replied_to' && r.id === CFG.postId);
    const ok = !!(isReply && t.conversation_id === CFG.postId && t.id !== CFG.postId && t.author_id !== (await state()).account_id);
    const result = { ok, authorId: t.author_id, at: Date.now(), reason: ok ? '' : 'That post is not a direct reply to our launch post.' };
    await setJsonEntry('comments', id, result);
    return result;
  })();
  memory.comments[id] = pending;
  try { return await pending; } finally { delete memory.comments[id]; }
}
async function verifyTask(task, commentLink) {
  const match = String(commentLink || '').match(/status\/(\d{5,25})/);
  if (!match) return { verified: false, message: 'Save your comment link first. It identifies the X account to verify.' };
  const s = await state();
  await accountId(s);
  const c = await lookupComment(match[1]);
  if (!c.ok) return { verified: false, message: c.reason };
  const uid = c.authorId, key = uid + ':' + task;
  if (s.done[key]) return { verified: true };
  const required = task === 'comment' ? [] :
    task === 'x' ? (CFG.checks.follow ? ['followers'] : []) :
    task === 'rt' ? [...(CFG.checks.like ? ['likers'] : []), ...(CFG.checks.repost ? ['reposters'] : [])] :
    task === 'quote' ? (CFG.checks.quote ? ['quoters'] : []) : null;
  if (!required) return { verified: false, message: 'Unknown task.' };
  for (const name of required) {
    const result = await has(name, uid);
    if (!result.found) {
      if (result.incomplete) return { verified: false, message: 'Verification is busy right now. Please try again later.' };
      return { verified: false, retryAfter: result.retryAfter, message: 'X has not shown this action yet. Please try again shortly.' };
    }
  }
  await setJsonEntry('done', key, true);
  return { verified: true };
}
function safeParse(body) { try { return typeof body === 'string' ? JSON.parse(body) : body || {}; } catch { return {}; } }
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ verified: false, message: 'Method not allowed.' }); }
  const body = safeParse(req.body);
  if (!body || JSON.stringify(body).length > 5000) return res.status(400).json({ verified: false, message: 'Invalid request.' });
  const rawIp = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (!rawIp) return res.status(400).json({ verified: false, message: 'Could not identify this request.' });
  try {
    const ipSecret = process.env.RATE_LIMIT_SECRET || config().key;
    const ip = require('crypto').createHmac('sha256', ipSecret).update(rawIp).digest('hex');
    const now = Date.now();
    const allowed = await consumeIpLimit(ip, now);
    if (allowed !== true) return res.status(429).json({ verified: false, message: 'Too many attempts. Please try again later.' });
    return res.status(200).json(await verifyTask(String(body.task || ''), String(body.comment || '')));
  } catch (error) {
    if (error instanceof BudgetError) return res.status(200).json({ verified: false, message: 'Verification is paused for now. Please try again later.' });
    console.error('VIBEZ X verifier error:', error && error.message);
    return res.status(200).json({ verified: false, message: 'Something went wrong. Please try again.' });
  }
};
