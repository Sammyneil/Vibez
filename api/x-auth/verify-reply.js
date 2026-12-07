const x = require('../../lib/x-oauth');

module.exports = async function (req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }
  if (!x.ready()) return res.status(503).json({ ok: false, error: 'X API verification is not configured.' });
  try {
    const allowed = await x.consumeIp(req);
    if (!allowed) return res.status(429).json({ ok: false, error: 'Too many verification attempts. Please try again later.' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const session = await x.loadSession(req);
    if (!session) return res.status(401).json({ ok: false, connected: false, error: 'Connect your X account first.' });
    const result = await x.verifyReply(session, String(body.commentUrl || ''), { postId: body.postId });
    if (!result.ok) return res.status(result.status || 400).json({ ok: false, verified: false, error: result.error || 'X did not verify this comment.' });
    return res.status(200).json({ ok: true, verified: true, username: result.username });
  } catch (error) {
    const status = error.status === 401 ? 401 : error.status === 402 ? 402 : error.status === 429 ? 503 : 502;
    return res.status(status).json({ ok: false, code: error.code || 'X_VERIFICATION_FAILED', error: error.message || 'X comment verification failed.' });
  }
};
