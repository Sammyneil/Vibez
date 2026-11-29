'use strict';

const crypto = require('crypto');
const x = require('../../lib/x-oauth');

module.exports = async function (req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const fail = (message) => res.redirect('/#tasks?x_error=' + encodeURIComponent(message));

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }
  if (!x.ready()) return res.status(503).send('X OAuth is not configured yet.');

  let raw = '';
  try {
    raw = x.getCookie(req, 'vibez_x_oauth_state');
  } catch {
    console.warn('X OAuth callback rejected state cookie:', 'cookie_decode_failed');
    return fail('X login cookie could not be read. Restart Connect X.');
  }
  if (!raw) {
    console.warn('X OAuth callback rejected state cookie:', 'cookie_missing');
    return fail('X login cookie was not returned by your browser. Restart Connect X.');
  }

  res.setHeader(
    'Set-Cookie',
    'vibez_x_oauth_state=; Path=/api/x-auth/callback; HttpOnly; Secure; SameSite=Lax; Max-Age=0'
  );

  if (req.query.error) return fail('X authorization was not completed.');

  // The state cookie is exactly "<signed-payload>.<base64url-hmac>".
  // Reject extra segments and malformed MACs before constant-time comparison.
  const parts = raw.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return fail('X login session expired. Connect again.');
  }

  const [signed, mac] = parts;
  const expected = crypto
    .createHmac('sha256', x.config().encryptionKey)
    .update(signed)
    .digest('base64url');
  const providedBytes = Buffer.from(mac);
  const expectedBytes = Buffer.from(expected);

  if (
    providedBytes.length !== expectedBytes.length ||
    !crypto.timingSafeEqual(providedBytes, expectedBytes)
  ) {
    console.warn('X OAuth callback rejected state cookie:', 'signature_mismatch');
    return fail('X login session could not be validated. Restart Connect X.');
  }

  let statePayload;
  try {
    statePayload = JSON.parse(Buffer.from(signed, 'base64url').toString('utf8'));
  } catch {
    return fail('Invalid X login session.');
  }

  const now = Date.now();
  const code = req.query.code;
  const returnedState = req.query.state;
  const validStatePayload = statePayload &&
    typeof statePayload.state === 'string' &&
    /^[a-f0-9]{64}$/.test(statePayload.state) &&
    typeof statePayload.verifier === 'string' &&
    /^[A-Za-z0-9._~-]{43,128}$/.test(statePayload.verifier) &&
    Number.isFinite(statePayload.createdAt) &&
    now - statePayload.createdAt <= 600000 &&
    now >= statePayload.createdAt - 30000;

  if (!validStatePayload) {
    const reason = !statePayload || typeof statePayload !== 'object'
      ? 'payload_invalid'
      : !Number.isFinite(statePayload.createdAt)
        ? 'created_at_invalid'
        : now - statePayload.createdAt > 600000
          ? 'state_expired'
          : now < statePayload.createdAt - 30000
            ? 'state_from_future'
            : 'state_payload_fields_invalid';
    console.warn('X OAuth callback rejected state payload:', reason);
    return fail('X login session expired or is invalid. Restart Connect X.');
  }
  if (typeof code !== 'string' || code.length === 0 || code.length > 4096) {
    console.warn('X OAuth callback rejected authorization code:', 'code_missing_or_invalid');
    return fail('X did not return a valid authorization code. Restart Connect X.');
  }
  if (typeof returnedState !== 'string' || returnedState !== statePayload.state) {
    console.warn('X OAuth callback rejected OAuth state:', 'state_mismatch');
    return fail('X login state did not match. Restart Connect X.');
  }

  try {
    const form = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: x.config().redirectUri,
      code_verifier: statePayload.verifier,
      client_id: x.config().clientId
    });
    const tokenResponse = await fetch('https://api.x.com/2/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: 'Basic ' + Buffer.from(
          x.config().clientId + ':' + x.config().clientSecret
        ).toString('base64')
      },
      body: form
    });
    const tokens = await tokenResponse.json();

    if (!tokenResponse.ok || !tokens.access_token) {
      return fail('X could not authorize this account. Check app permissions.');
    }

    const userResponse = await fetch(
      'https://api.x.com/2/users/me?user.fields=id,username',
      { headers: { Authorization: 'Bearer ' + tokens.access_token } }
    );
    const user = await userResponse.json();

    if (!userResponse.ok || !user.data || !user.data.id) {
      return fail('Could not identify the authorized X account.');
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    await x.storeSession(sessionId, tokens, user.data);
    x.setCookie(res, sessionId, 2592000);
    return res.redirect('/#tasks?x_connected=1');
  } catch (error) {
    console.error('X OAuth callback failed:', error && error.message || 'unknown error');
    return fail('X connection failed. Please try again.');
  }
};
