// Vercel Function: aggregate A/B custom events from Vercel Web Analytics.
// GET /api/ab-stats -> { variants: { A:{visit,checkout,purchase}, B:{...}, ... }, since, until }
// ต้องตั้ง env var VA_TOKEN = Vercel access token (read) ใน project settings

const TEAM = 'team_THnTLinkZcYCKhGN27zVntoQ';
const PROJECT = 'prj_s1GoE3qZ8ktNpJU2YRXLVZUbpoL9';
const EVMAP = { usf_visit: 'visit', usf_checkout: 'checkout', usf_purchase: 'purchase' };

export default async function handler(req, res) {
  res.setHeader('cache-control', 'public, max-age=60');
  const token = process.env.VA_TOKEN;
  if (!token) {
    res.status(200).json({ error: 'no_token', message: 'ยังไม่ได้ตั้ง env var VA_TOKEN', variants: {} });
    return;
  }
  try {
    const days = Math.min(parseInt(req.query.days || '30', 10) || 30, 90);
    const since = new Date(Date.now() - days * 864e5).toISOString();
    const until = new Date().toISOString();
    const u = new URL('https://api.vercel.com/v1/query/web-analytics/events/aggregate');
    u.searchParams.set('teamId', TEAM);
    u.searchParams.set('projectId', PROJECT);
    u.searchParams.set('since', since);
    u.searchParams.set('until', until);
    u.searchParams.set('limit', '200');
    u.searchParams.append('by', 'eventName');
    u.searchParams.append('by', 'eventData/variant');

    const r = await fetch(u, { headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json();
    if (!r.ok) { res.status(200).json({ error: 'api', status: r.status, detail: j, variants: {} }); return; }

    const V = {};
    for (const row of (j.data || [])) {
      const key = EVMAP[row.eventName];
      if (!key) continue;
      const variant = (row.eventData && row.eventData.variant) || row['eventData/variant'] || row.variant || '?';
      const n = Number(row.total ?? row.count ?? row.value ?? row.events ?? 0) || 0;
      (V[variant] = V[variant] || { visit: 0, checkout: 0, purchase: 0 })[key] += n;
    }
    res.status(200).json({ variants: V, since, until, days });
  } catch (e) {
    res.status(200).json({ error: 'exception', message: String(e), variants: {} });
  }
}
