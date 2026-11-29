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
    return fail('Invalid X login session.');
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
    return fail('X login session expired. Connect again.');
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

  if (
    !validStatePayload ||
    typeof code !== 'string' ||
    code.length === 0 ||
    code.length > 4096 ||
    typeof returnedState !== 'string' ||
    returnedState !== statePayload.state
  ) {
    return fail('X login session expired or did not match.');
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
