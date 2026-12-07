'use strict';

const xOAuth = require('../lib/x-oauth');
const EMAIL_RE = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/;
const MAX_DRAFT_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function validWallet(value) {
  if (!value) return true;
  if (typeof value !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return false;
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let decoded = 0n;
  for (const char of value) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) return false;
    decoded = decoded * 58n + BigInt(digit);
  }
  let bytes = 0;
  while (decoded > 0n) { bytes++; decoded >>= 8n; }
  for (let i = 0; i < value.length && value[i] === '1'; i++) bytes++;
  return bytes === 32;
}

function parseCommentUrl(value, username) {
  if (!value) return true;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^(www|mobile)\\./, '');
    const match = url.pathname.match(/^\\/([A-Za-z0-9_]{1,15})\\/status\\/(\\d{5,25})(?:\\/.*)?$/);
    return (host === 'x.com' || host === 'twitter.com') && !!match && match[1].toLowerCase() === String(username || '').toLowerCase();
  } catch { return false; }
}

function draftDbConfig() {
  return {
    url: (process.env.VIBEZ_STAGING_SUPABASE_URL || '').replace(/\\/$/, ''),
    key: process.env.VIBEZ_STAGING_SUPABASE_SECRET_KEY || ''
  };
}

async function draftDb(path, options = {}) {
  const config = draftDbConfig();
  if (!config.url || !config.key) throw new Error('Branch-scoped draft storage is not configured.');
  const response = await fetch(config.url + '/rest/v1/' + path, {
    ...options,
    headers: {
      apikey: config.key,
      ...(config.key.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + config.key }),
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  if (!response.ok) throw new Error('Draft storage returned HTTP ' + response.status + '.');
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}

function originAllowed(req) {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!origin || !host) return true;
  try { return new URL(origin).host === host; } catch { return false; }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (!['GET', 'PUT', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, PUT, DELETE');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }
  if (!originAllowed(req)) return res.status(403).json({ ok: false, error: 'Cross-origin draft access is not allowed.' });
  if (!xOAuth.ready()) return res.status(503).json({ ok: false, error: 'X session verification is not configured.' });
  if (!draftDbConfig().url || !draftDbConfig().key) return res.status(503).json({ ok: false, error: 'Preview draft storage is not configured.' });

  let session;
  try {
    session = await xOAuth.loadSession(req);
  } catch (error) {
    console.error('Airdrop draft session lookup failed:', error && error.code || 'storage_error');
    return res.status(503).json({ ok: false, error: 'Could not verify your connected X session.' });
  }
  if (!session || !session.x_user_id) return res.status(401).json({ ok: false, error: 'Connect your X account to access your saved draft.' });

  const userId = String(session.x_user_id);
  const table = 'vibez_airdrop_drafts';
  try {
    if (req.method === 'GET') {
      const rows = await draftDb(table + '?x_user_id=eq.' + encodeURIComponent(userId) + '&select=draft_ciphertext,updated_at,expires_at&limit=1');
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row || Date.parse(row.expires_at) <= Date.now()) {
        if (row) await xOAuth.db(table + '?x_user_id=eq.' + encodeURIComponent(userId), { method: 'DELETE' });
        return res.status(200).json({ ok: true, draft: null });
      }
      const draft = xOAuth.decrypt(row.draft_ciphertext);
      if (!draft || draft.version !== 1 || typeof draft !== 'object') throw new Error('Invalid draft payload.');
      return res.status(200).json({
        ok: true,
        draft: {
          email: typeof draft.email === 'string' ? draft.email : '',
          walletAddress: typeof draft.walletAddress === 'string' ? draft.walletAddress : '',
          commentUrl: typeof draft.commentUrl === 'string' ? draft.commentUrl : ''
        },
        updatedAt: row.updated_at,
        expiresAt: row.expires_at
      });
    }

    if (req.method === 'DELETE') {
      await xOAuth.db(table + '?x_user_id=eq.' + encodeURIComponent(userId), { method: 'DELETE' });
      return res.status(200).json({ ok: true });
    }

    const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
    if (JSON.stringify(body).length > 4000) return res.status(413).json({ ok: false, error: 'Draft is too large.' });
    if (body.consent !== true) return res.status(400).json({ ok: false, error: 'Draft-storage consent is required.' });
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const walletAddress = typeof body.walletAddress === 'string' ? body.walletAddress.trim() : '';
    if (email && (email.length > 254 || !EMAIL_RE.test(email))) return res.status(400).json({ ok: false, error: 'Please provide a valid email address.' });
    if (!validWallet(walletAddress)) return res.status(400).json({ ok: false, error: 'Please provide a valid Solana wallet address.' });
    const commentUrl = typeof body.commentUrl === 'string' ? body.commentUrl.trim() : '';
    if (!parseCommentUrl(commentUrl, session.x_username)) return res.status(400).json({ ok: false, error: 'Please provide a valid X reply link from your connected account.' });
    if (!email && !walletAddress) return res.status(400).json({ ok: false, error: 'There is no draft data to save.' });

    const now = new Date();
    const expiresAt = new Date(now.getTime() + MAX_DRAFT_AGE_MS).toISOString();
    const ciphertext = xOAuth.encrypt({ version: 1, email, walletAddress, commentUrl });
    await draftDb(table + '?on_conflict=x_user_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        x_user_id: userId,
        draft_ciphertext: ciphertext,
        updated_at: now.toISOString(),
        expires_at: expiresAt
      })
    });
    return res.status(200).json({ ok: true, expiresAt });
  } catch (error) {
    console.error('Airdrop draft operation failed:', error && error.code || error && error.message || 'unknown');
    return res.status(503).json({ ok: false, error: 'Your draft service is temporarily unavailable. Your current form remains usable.' });
  }
};
