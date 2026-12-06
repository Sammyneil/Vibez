'use strict';
const x = require('../lib/x-oauth');
const EMAIL_RE = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/;
function config() {
  return {
    url: (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\\/$/, ''),
    key: process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  };
}
async function db(path, options = {}) {
  const c = config();
  const r = await fetch(c.url + '/rest/v1/' + path, {
    ...options,
    headers: { apikey: c.key, ...(c.key.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + c.key }), 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  if (!r.ok) throw new Error('Participant storage unavailable (' + r.status + ').');
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow','POST'); return res.status(405).json({ok:false}); }
  if (!x.ready()) return res.status(503).json({ok:false,message:'X account verification is unavailable.'});
  try {
    const session = await x.loadSession(req);
    if (!session) return res.status(401).json({ok:false,message:'Connect your X account first.'});
    const entries = await db('airdrop_entries?x_user_id=eq.' + encodeURIComponent(session.x_user_id) + '&select=id,x_username,x_follow_verified,x_like_verified,x_repost_verified&limit=1');
    const entry = Array.isArray(entries) && entries[0];
    if (!entry || !entry.x_follow_verified || !entry.x_like_verified || !entry.x_repost_verified) {
      return res.status(403).json({ok:false,message:'Complete and submit all verified tasks before joining the leaderboard.'});
    }
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const ref = typeof body.ref === 'string' && /^[A-Za-z0-9_]{1,15}$/.test(body.ref) ? body.ref : '';
    let credited = false;
    if (ref) {
      const result = await db('rpc/vibez_register_referral', {method:'POST',body:JSON.stringify({p_referred_x_user_id:session.x_user_id,p_referrer_username:ref})});
      credited = result === true;
    }
    return res.status(200).json({ok:true,username:session.x_username,credited});
  } catch (e) {
    console.error('Leaderboard join failed:', e.message);
    return res.status(503).json({ok:false,message:'Could not join the leaderboard right now. Please retry.'});
  }
};
