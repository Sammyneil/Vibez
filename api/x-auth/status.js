const x = require('../../lib/x-oauth');

module.exports = async function (req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false });
  }
  if (!x.ready()) {
    return res.status(503).json({ ok: false, error: 'X OAuth is not configured.' });
  }
  try {
    // The encrypted HttpOnly cookie and its Supabase row are the source of
    // truth. Avoid an extra X API call here: transient API failures must not
    // make an existing login appear disconnected after a page refresh.
    const session = await x.loadSession(req);
    if (!session) return res.status(200).json({ ok: true, connected: false });
    const cached = await x.cachedVerifications(session);
    return res.status(200).json({
      ok: true,
      connected: true,
      username: session.x_username,
      userId: session.x_user_id,
      verifiedTasks: cached.tasks,
      commentUrl: cached.commentUrl,
      commentUrl2: cached.commentUrl2
    });
  } catch (error) {
    console.error('X OAuth session status failed:', error.message);
    return res.status(503).json({ ok: false, error: 'Could not load X account status. Please retry shortly.' });
  }
};
