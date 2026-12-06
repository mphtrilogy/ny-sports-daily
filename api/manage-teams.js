// api/manage-teams.js — lets a subscriber view/update the teams on their daily email.
// The link in each digest carries the subscriber's email; only the teams column is touched.
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;

const ALLOWED = ['Yankees','Mets','Knicks','Nets','Rangers','Islanders','Devils','Giants','Jets',
                 'Liberty','Sirens','NYCFC','Red Bulls','Gotham'];

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const headers = {
    'Content-Type':  'application/json',
    'apikey':        SUPABASE_KEY,
    'Authorization': 'Bearer ' + SUPABASE_KEY,
  };
  const src = req.method === 'GET' ? req.query : (req.body || {});
  const email = String(src.email || '').toLowerCase().trim();
  if (!email || !email.includes('@')) return res.status(400).json({ error: 'Valid email required' });
  const filter = '?email=eq.' + encodeURIComponent(email);

  try {
    if (req.method === 'GET') {
      const r = await fetch(SUPABASE_URL + '/rest/v1/ny_subscribers' + filter + '&select=teams&limit=1', { headers });
      const rows = r.ok ? await r.json() : [];
      if (!rows.length) return res.status(404).json({ error: 'Subscriber not found' });
      return res.status(200).json({ teams: rows[0].teams || [] });
    }
    if (req.method === 'POST') {
      const teams = Array.isArray(src.teams) ? src.teams.filter(t => ALLOWED.includes(t)) : null;
      if (!teams) return res.status(400).json({ error: 'teams must be an array' });
      const r = await fetch(SUPABASE_URL + '/rest/v1/ny_subscribers' + filter, {
        method: 'PATCH',
        headers: { ...headers, 'Prefer': 'return=representation' },
        body: JSON.stringify({ teams }),
      });
      const rows = r.ok ? await r.json() : [];
      if (!rows.length) return res.status(404).json({ error: 'Subscriber not found' });
      return res.status(200).json({ ok: true, teams });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error('manage-teams error:', e);
    return res.status(500).json({ error: 'Server error' });
  }
}
