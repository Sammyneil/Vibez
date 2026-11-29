'use strict';

const x = require('../../lib/x-oauth');

module.exports = async function (req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false });
  }

  try {
    const session = await x.loadSession(req);
    if (session) {
      await x.db('x_oauth_sessions?session_hash=eq.' + session.session_hash, {
        method: 'DELETE',
        headers: { Prefer: 'return=minimal' }
      });
    }
  } catch (error) {
    // Do not clear the participant cookie or report success when server-side
    // revocation failed. Keeping the cookie lets the participant retry.
    console.error('X disconnect failed:', error && error.code || error && error.message || 'unknown error');
    return res.status(503).json({
      ok: false,
      error: 'Could not securely disconnect your X account. Please try again.'
    });
  }

  x.clearCookie(res);
  return res.status(200).json({ ok: true });
};
