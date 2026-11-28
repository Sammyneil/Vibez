'use strict';

const crypto = require('crypto');
const xOAuth = require('../../lib/x-oauth');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }

  const expected = process.env.CRON_SECRET || '';
  const supplied = String(req.headers.authorization || '');
  const expectedHeader = 'Bearer ' + expected;
  const given = Buffer.from(supplied);
  const wanted = Buffer.from(expectedHeader);
  if (!expected || given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) {
    return res.status(401).json({ ok: false, error: 'Unauthorized.' });
  }

  if (!xOAuth.ready()) {
    return res.status(503).json({ ok: false, error: 'X OAuth storage is not configured.' });
  }

  try {
    const cutoff = encodeURIComponent(new Date().toISOString());
    const deleted = await xOAuth.db(
      'x_oauth_sessions?expires_at=lt.' + cutoff,
      {
        method: 'DELETE',
        headers: { Prefer: 'return=representation' }
      }
    );
    const deletedCount = Array.isArray(deleted) ? deleted.length : 0;
    // Emit a non-sensitive success event so scheduled execution can be
    // confirmed from Vercel runtime logs, including runs deleting zero rows.
    console.info('Expired X OAuth session cleanup completed:', JSON.stringify({
      deleted: deletedCount
    }));
    return res.status(200).json({
      ok: true,
      deleted: deletedCount
    });
  } catch (error) {
    console.error('Expired X OAuth session cleanup failed:', error && error.message || 'unknown error');
    return res.status(503).json({ ok: false, error: 'Could not clean expired X OAuth sessions.' });
  }
};
