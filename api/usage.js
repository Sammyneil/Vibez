'use strict';

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  const adminKey = process.env.ADMIN_KEY || '';
  if (!adminKey || req.headers['x-admin-key'] !== adminKey) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const secretKey = process.env.SUPABASE_SECRET_KEY || '';
  const key = secretKey || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!supabaseUrl || !key) return res.status(503).json({ error: 'usage_unavailable' });
  try {
    const response = await fetch(supabaseUrl + '/rest/v1/vibez_x_verifier_state?select=spent_usd,budget_spent_usd,lists,comments,done&singleton=eq.true', {
      headers: { apikey: key, ...(secretKey ? {} : { Authorization: 'Bearer ' + key }) }
    });
    if (!response.ok) throw new Error('state lookup failed');
    const rows = await response.json();
    const current = rows[0];
    if (!current) throw new Error('state row missing');
    const lists = {};
    ['followers', 'reposters', 'likers', 'quoters'].forEach((name) => {
      const list = current.lists && current.lists[name];
      lists[name] = list ? {
        size: Array.isArray(list.ids) ? list.ids.length : 0,
        ageMin: Math.round((Date.now() - Number(list.at || 0)) / 60000),
        complete: !!list.complete
      } : null;
    });
    const spent = Number(current.spent_usd || 0);
    const budgetSpent = Number(current.budget_spent_usd || 0);
    const budget = Number(process.env.VIBEZ_X_BUDGET_USD || 1.2);
    return res.status(200).json({
      spentUSD: Number(spent.toFixed(3)),
      budgetSpentUSD: Number(budgetSpent.toFixed(3)),
      budgetUSD: Number(budget.toFixed(3)),
      remainingUSD: Number(Math.max(0, budget - budgetSpent).toFixed(3)),
      lists,
      commentsCached: Object.keys(current.comments || {}).length,
      verifiedChecks: Object.keys(current.done || {}).length
    });
  } catch (error) {
    console.error('VIBEZ usage report failed:', error && error.message);
    return res.status(503).json({ error: 'usage_unavailable' });
  }
};
