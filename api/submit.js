const crypto = require('crypto');
const xOAuth = require('../lib/x-oauth');
const MEMBER_STATUSES = new Set(['creator', 'administrator', 'member']);
const MAX_LOGIN_AGE_SECONDS = 24 * 60 * 60;

function isValidTelegramLogin(user, token) {
  if (!user || typeof user !== 'object' || typeof user.hash !== 'string') return false;
  const checkString = Object.keys(user)
    .filter((key) => key !== 'hash' && user[key] !== undefined && user[key] !== null)
    .sort()
    .map((key) => `${key}=${user[key]}`)
    .join('\n');
  const secret = crypto.createHash('sha256').update(token).digest();
  const expected = crypto.createHmac('sha256', secret).update(checkString).digest('hex');
  const given = Buffer.from(user.hash, 'utf8');
  const wanted = Buffer.from(expected, 'utf8');
  if (given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) return false;
  const age = Math.floor(Date.now() / 1000) - Number(user.auth_date);
  return Number.isFinite(age) && age >= 0 && age <= MAX_LOGIN_AGE_SECONDS;
}

async function isTelegramMember(token, chatId, userId) {
  const url = `https://api.telegram.org/bot${token}/getChatMember?chat_id=${encodeURIComponent(chatId)}&user_id=${encodeURIComponent(userId)}`;
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok || !data.ok) return false;
  return MEMBER_STATUSES.has(data.result.status) ||
    (data.result.status === 'restricted' && data.result.is_member === true);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function isSolanaAddress(value) {
  if (typeof value !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return false;
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let decoded = 0n;
  for (const char of value) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) return false;
    decoded = decoded * 58n + BigInt(digit);
  }
  let byteLength = 0;
  while (decoded > 0n) {
    byteLength++;
    decoded >>= 8n;
  }
  for (let i = 0; i < value.length && value[i] === '1'; i++) byteLength++;
  return byteLength === 32;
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


module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }

  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) {
        return res.status(403).json({ ok: false, error: 'Cross-origin submission is not allowed.' });
      }
    } catch {
      return res.status(403).json({ ok: false, error: 'Invalid request origin.' });
    }
  }

  const body = typeof req.body === 'string' ? safeParse(req.body) : req.body || {};
  if (JSON.stringify(body).length > 12000) {
    return res.status(413).json({ ok: false, error: 'Submission is too large.' });
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const walletAddress = typeof body.walletAddress === 'string' ? body.walletAddress.trim() : '';
  const commentUrl = typeof body.commentUrl === 'string' ? body.commentUrl.trim() : '';
  const commentUrl2 = typeof body.commentUrl2 === 'string' ? body.commentUrl2.trim() : '';

  if (!EMAIL_RE.test(email) || email.length > 254) {
    return res.status(400).json({ ok: false, error: 'Please provide a valid email address.' });
  }
  if (!isSolanaAddress(walletAddress)) {
    return res.status(400).json({ ok: false, error: 'Please provide a valid Solana wallet address.' });
  }
  if (body.consent !== true) {
    return res.status(400).json({ ok: false, error: 'Consent is required to submit your entry.' });
  }

  const telegramToken = process.env.TELEGRAM_BOT_TOKEN || '';
  const telegramChatId = process.env.TELEGRAM_CHAT_ID || '@vibecoinonsoll';
  if (!telegramToken || !isValidTelegramLogin(body.telegramAuth, telegramToken)) {
    return res.status(401).json({ ok: false, error: 'Please complete Telegram verification again before submitting.' });
  }
  // Participant entries, rate limits and referrals use isolated preview storage when configured.
  // X OAuth session/cache storage remains on its separate VIBEZ_OAUTH_* configuration.
  const supabaseUrl = (process.env.VIBEZ_STAGING_SUPABASE_URL || process.env.VIBEZ_OAUTH_SUPABASE_URL || process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const secretKey = process.env.VIBEZ_STAGING_SUPABASE_SECRET_KEY || process.env.VIBEZ_OAUTH_SUPABASE_SECRET_KEY || process.env.SUPABASE_SECRET_KEY || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const apiKey = secretKey || serviceRoleKey;
  const rateLimitSecret = process.env.RATE_LIMIT_SECRET || apiKey;
  if (!supabaseUrl || !apiKey || !rateLimitSecret) {
    return res.status(503).json({ ok: false, error: 'Submission protection is not configured. Please try again later.' });
  }

  // Hash identifiers before storage; raw IPs, Telegram IDs and wallets are never persisted.
  const forwardedFor = req.headers['x-forwarded-for'];
  const clientIp = typeof req.headers['x-real-ip'] === 'string'
    ? req.headers['x-real-ip'].trim()
    : (typeof forwardedFor === 'string' ? forwardedFor.split(',')[0].trim() : '');
  if (!clientIp) {
    return res.status(503).json({ ok: false, error: 'Could not establish a trusted client address. Please try again.' });
  }
  const rateKey = (scope, value) => crypto.createHmac('sha256', rateLimitSecret)
    .update(scope + ':' + String(value))
    .digest('hex');
  try {
    const limitResponse = await fetch(supabaseUrl + '/rest/v1/rpc/consume_vibez_rate_limits', {
      method: 'POST',
      headers: {
        apikey: apiKey,
        // New sb_secret_* API keys are not JWTs and must not be sent as Bearer tokens.
        ...(apiKey.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + apiKey }),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        p_ip_key: rateKey('ip', clientIp),
        p_telegram_key: rateKey('telegram', body.telegramAuth.id),
        p_wallet_key: rateKey('wallet', walletAddress.toLowerCase())
      })
    });
    if (!limitResponse.ok) {
      console.error('Submission rate-limit service failed with status:', limitResponse.status);
      return res.status(503).json({ ok: false, error: 'Submission protection is temporarily unavailable. Please try again.' });
    }
    const rows = await limitResponse.json();
    const limit = Array.isArray(rows) ? rows[0] : rows;
    if (!limit || limit.allowed !== true) {
      const retryAfter = Math.max(1, Number(limit && limit.retry_after_seconds) || 60);
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({ ok: false, error: 'Too many submission attempts. Please wait before trying again.', retryAfterSeconds: retryAfter });
    }
  } catch (error) {
    console.error('Submission rate-limit request failed:', error && error.message);
    return res.status(503).json({ ok: false, error: 'Submission protection is temporarily unavailable. Please try again.' });
  }

  try {
    const member = await isTelegramMember(telegramToken, telegramChatId, body.telegramAuth.id);
    if (!member) return res.status(403).json({ ok: false, error: 'Telegram channel membership could not be confirmed.' });
  } catch (error) {
    console.error('Telegram submission verification failed:', error && error.message);
    return res.status(502).json({ ok: false, error: 'Could not verify Telegram membership. Please try again.' });
  }

  // Verify every X task server-side; ignore all client-supplied completion flags.
  if (!xOAuth.ready()) {
    return res.status(503).json({ ok: false, error: 'X account verification is not configured yet.' });
  }
  let xSession;
  let xTasks;
  try {
    xSession = await xOAuth.loadSession(req);
    if (!xSession) {
      return res.status(401).json({ ok: false, error: 'Connect your X account and verify all X tasks before submitting.' });
    }
    // Reuse positive evidence while it is fresh; verifyTasks refreshes stale evidence.
    xTasks = await xOAuth.verifyTasks(xSession, null, { forceRefresh: true });
    if (!xTasks.x || !xTasks.like || !xTasks.repost || !xTasks.like2 || !xTasks.repost2) {
      return res.status(400).json({ ok: false, error: 'X has not confirmed all required follow, like and retweet tasks for both Vibez posts.' });
    }
  } catch (error) {
    console.error('X task verification during submission failed:', error && error.message);
    return res.status(error.status === 401 ? 401 : error.status === 429 ? 503 : 502)
      .json({ ok: false, error: error.message || 'X task verification is temporarily unavailable.' });
  }

  // Keep the original reply-post ownership and parent-post verification.
  // Reuse fresh reply evidence too; stale or missing evidence is checked live.
  const xReply = await xOAuth.verifyReply(xSession, commentUrl, { forceRefresh: true });
  if (!xReply.ok) {
    return res.status(xReply.status).json({ ok: false, error: xReply.error });
  }

  const xReply2 = await xOAuth.verifyReply(xSession, commentUrl2, { postId: xOAuth.SECOND_POST_ID, forceRefresh: true });
  if (!xReply2.ok) {
    return res.status(xReply2.status).json({ ok: false, error: xReply2.error });
  }

  const record = {
    email,
    wallet_address: walletAddress,
    comment_url: commentUrl,
    comment_url2: commentUrl2,
    x_user_id: xSession.x_user_id,
    x_username: xSession.x_username,
    x_follow_verified: true,
    x_like_verified: true,
    x_repost_verified: true,
    x_like2_verified: true,
    x_repost2_verified: true,
    x_comment2_verified: true,
    consent_at: new Date().toISOString()
  };

  try {
    const identityHeaders = {
      apikey: apiKey,
      ...(apiKey.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + apiKey })
    };
    const [walletCheck, xUserCheck] = await Promise.all([
      fetch(supabaseUrl + '/rest/v1/airdrop_entries?select=x_user_id,wallet_address&wallet_address=eq.' + encodeURIComponent(walletAddress) + '&limit=1', { headers: identityHeaders }),
      fetch(supabaseUrl + '/rest/v1/airdrop_entries?select=x_user_id,wallet_address&x_user_id=eq.' + encodeURIComponent(xSession.x_user_id) + '&limit=1', { headers: identityHeaders })
    ]);
    if (!walletCheck.ok || !xUserCheck.ok) {
      console.error('Participant identity preflight failed:', walletCheck.status, xUserCheck.status);
      return res.status(503).json({ ok: false, error: 'We could not safely check your existing entry. Please try again.' });
    }
    const [walletRows, xUserRows] = await Promise.all([walletCheck.json(), xUserCheck.json()]);
    const walletEntry = Array.isArray(walletRows) ? walletRows[0] : null;
    const xEntry = Array.isArray(xUserRows) ? xUserRows[0] : null;
    if ((walletEntry && walletEntry.x_user_id !== xSession.x_user_id) ||
        (xEntry && xEntry.wallet_address !== walletAddress)) {
      return res.status(409).json({ ok: false, error: 'This wallet or X account is already linked to a different entry.' });
    }
  } catch (identityError) {
    console.error('Participant identity preflight failed:', identityError && identityError.message);
    return res.status(503).json({ ok: false, error: 'We could not safely check your existing entry. Please try again.' });
  }

  try {
    const insertResponse = await fetch(supabaseUrl + '/rest/v1/airdrop_entries', {
      method: 'POST',
      headers: {
        apikey: apiKey,
        ...(apiKey.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + apiKey }),
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify(record)
    });

    if (!insertResponse.ok) {
      // Resolve a duplicate only when both the wallet and OAuth X identity
      // already belong to the same participant. Never upsert across identities.
      if (insertResponse.status !== 409) {
        console.error('Airdrop storage request failed with status:', insertResponse.status);
        return res.status(502).json({ ok: false, error: 'We could not save your entry. Please try again later.' });
      }
      const existingResponse = await fetch(
        supabaseUrl + '/rest/v1/airdrop_entries?select=id,x_user_id,wallet_address&or=(wallet_address.eq.' +
          encodeURIComponent(walletAddress) + ',x_user_id.eq.' + encodeURIComponent(xSession.x_user_id) + ')',
        {
          headers: {
            apikey: apiKey,
            ...(apiKey.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + apiKey })
          }
        }
      );
      if (!existingResponse.ok) {
        console.error('Could not resolve duplicate participant entry:', existingResponse.status);
        return res.status(503).json({ ok: false, error: 'We could not safely check your existing entry. Please try again.' });
      }
      const existingRows = await existingResponse.json();
      const existing = Array.isArray(existingRows) ? existingRows : [];
      const sameEntry = existing.find(row =>
        row.x_user_id === xSession.x_user_id && row.wallet_address === walletAddress
      );
      const identityConflict = existing.some(row =>
        row.x_user_id !== xSession.x_user_id || row.wallet_address !== walletAddress
      );
      if (!sameEntry || identityConflict) {
        return res.status(409).json({ ok: false, error: 'This wallet or X account is already linked to a different entry.' });
      }
      const updateResponse = await fetch(
        supabaseUrl + '/rest/v1/airdrop_entries?id=eq.' + encodeURIComponent(sameEntry.id) +
          '&x_user_id=eq.' + encodeURIComponent(xSession.x_user_id) +
          '&wallet_address=eq.' + encodeURIComponent(walletAddress),
        {
          method: 'PATCH',
          headers: {
            apikey: apiKey,
            ...(apiKey.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + apiKey }),
            'Content-Type': 'application/json',
            Prefer: 'return=representation'
          },
          body: JSON.stringify(record)
        }
      );
      if (!updateResponse.ok) {
        console.error('Existing participant update failed:', updateResponse.status);
        return res.status(502).json({ ok: false, error: 'We could not update your existing entry. Please try again later.' });
      }
      const updatedRows = await updateResponse.json();
      if (!Array.isArray(updatedRows) || !updatedRows.length) {
        return res.status(409).json({ ok: false, error: 'Your participant entry changed during submission. Please retry.' });
      }
    }

    // Referral attribution is bound to the authenticated X identity and the
    // already-persisted, server-verified participant entry. First referral wins.
    const referralCode = typeof body.referralCode === 'string' && /^[A-Za-z0-9_]{1,15}$/.test(body.referralCode)
      ? body.referralCode : '';
    let referralCredited = false;
    // The preview branch is enabled by its branch-scoped staging database.
    // Production must explicitly opt in only after its referral migration is applied.
    const referralsEnabled = Boolean(process.env.VIBEZ_STAGING_SUPABASE_URL) ||
      process.env.VIBEZ_REFERRALS_ENABLED === 'true';
    if (referralCode && referralsEnabled) {
      try {
        const referralResponse = await fetch(supabaseUrl + '/rest/v1/rpc/vibez_register_referral', {
          method: 'POST',
          headers: {
            apikey: apiKey,
            ...(apiKey.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + apiKey }),
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            p_referred_x_user_id: xSession.x_user_id,
            p_referrer_username: referralCode
          })
        });
        if (!referralResponse.ok) {
          console.error('Referral attribution failed with status:', referralResponse.status);
          return res.status(503).json({ ok: false, error: 'Your entry was saved, but referral attribution is temporarily unavailable. Please submit again to retry safely.' });
        } else {
          referralCredited = (await referralResponse.json()) === true;
        }
      } catch (referralError) {
        console.error('Referral attribution request failed:', referralError && referralError.message);
        return res.status(503).json({ ok: false, error: 'Your entry was saved, but referral attribution is temporarily unavailable. Please submit again to retry safely.' });
      }
    }
    return res.status(200).json({ ok: true, submittedAt: record.consent_at, referralCredited, referralPending: !!referralCode && !referralCredited });
  } catch (error) {
    console.error('Airdrop storage request failed:', error && error.message);
    return res.status(502).json({ ok: false, error: 'We could not reach participant storage. Please try again later.' });
  }
};

function safeParse(text) {
  try { return JSON.parse(text); } catch { return {}; }
}
