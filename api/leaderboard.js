'use strict';

const x = require('../lib/x-oauth');
const PAGE_SIZE = 1000;
const MAX_PAGES = 20;

function config() {
  return {
    // Isolated participant/leaderboard storage for this preview branch; production keeps its existing variables.
    url: (process.env.VIBEZ_STAGING_SUPABASE_URL || process.env.VIBEZ_OAUTH_SUPABASE_URL || process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, ''),
    key: process.env.VIBEZ_STAGING_SUPABASE_SECRET_KEY || process.env.VIBEZ_OAUTH_SUPABASE_SECRET_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  };
}

async function dbAll(path) {
  const c = config();
  if (!c.url || !c.key) throw new Error('Leaderboard storage is not configured.');
  const all = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const start = page * PAGE_SIZE;
    const response = await fetch(c.url + '/rest/v1/' + path, {
      headers: {
        apikey: c.key,
        ...(c.key.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + c.key }),
        'Range-Unit': 'items',
        Range: start + '-' + (start + PAGE_SIZE - 1)
      }
    });
    if (!response.ok) throw new Error('Leaderboard storage unavailable (' + response.status + ').');
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Leaderboard storage returned an invalid response.');
    all.push(...rows);
    if (rows.length < PAGE_SIZE) return all;
  }
  throw new Error('Leaderboard dataset exceeded the safe pagination limit.');
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }
  // Preview uses its isolated branch-scoped staging database. Production stays
  // safely disabled until the referral migration is intentionally applied and
  // VIBEZ_REFERRALS_ENABLED=true is set in the production environment.
  const referralsEnabled = Boolean(process.env.VIBEZ_STAGING_SUPABASE_URL) ||
    process.env.VIBEZ_REFERRALS_ENABLED === 'true';
  if (!referralsEnabled) {
    return res.status(503).json({
      ok: false,
      rows: [],
      total: 0,
      message: 'Leaderboard is temporarily unavailable.'
    });
  }
  try {
    const [entries, referrals] = await Promise.all([
      dbAll('airdrop_entries?select=x_user_id,x_username,created_at&x_follow_verified=eq.true&x_like_verified=eq.true&x_repost_verified=eq.true&order=created_at.asc'),
      dbAll('vibez_referrals?select=referrer_x_user_id')
    ]);
    const counts = Object.create(null);
    for (const referral of referrals) {
      const id = referral.referrer_x_user_id;
      if (id) counts[id] = (counts[id] || 0) + 1;
    }
    const unique = new Map();
    for (const entry of entries) {
      if (entry.x_user_id && entry.x_username && !unique.has(entry.x_user_id)) {
        unique.set(entry.x_user_id, entry);
      }
    }
    // Only participants with at least one successfully verified referral qualify
    // for the public leaderboard. Referral rows are created server-side only
    // after the referred participant completes the verified entry flow.
    const ranked = Array.from(unique.values()).map(entry => ({
      id: entry.x_user_id,
      username: entry.x_username,
      referrals: counts[entry.x_user_id] || 0,
      joinedAt: entry.created_at || ''
    })).filter(entry => entry.referrals > 0);
    ranked.sort((a, b) =>
      b.referrals - a.referrals ||
      String(a.joinedAt).localeCompare(String(b.joinedAt)) ||
      a.id.localeCompare(b.id)
    );
    const session = x.ready() ? await x.loadSession(req) : null;
    const myRank = session ? ranked.findIndex(entry => entry.id === session.x_user_id) : -1;
    const eligible = Boolean(session && unique.has(session.x_user_id));
    return res.status(200).json({
      ok: true,
      total: ranked.length,
      rows: ranked.slice(0, 300).map(({ username, referrals }) => ({ u: username, r: referrals })),
      eligible,
      me: myRank < 0 ? null : { rank: myRank + 1, refs: ranked[myRank].referrals }
    });
  } catch (error) {
    console.error('Leaderboard fetch failed:', error && error.message);
    return res.status(503).json({
      ok: false,
      rows: [],
      total: 0,
      message: 'Leaderboard is temporarily unavailable.'
    });
  }
};
