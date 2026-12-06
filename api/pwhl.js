// api/pwhl.js — PWHL scores/schedule via the league's HockeyTech feed (the same one thepwhl.com uses).
// GET /api/pwhl?date=YYYYMMDD  -> { games: [...] } for that day (all PWHL games, Eastern date)
const KEY  = process.env.PWHL_KEY  || '446521baf8c38984';   // public client key used by thepwhl.com
const CODE = process.env.PWHL_CODE || 'pwhl';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=120');

  const d = String(req.query.date || '');
  if (!/^\d{8}$/.test(d)) return res.status(400).json({ error: 'date=YYYYMMDD required', games: [] });
  const want = d.slice(0,4) + '-' + d.slice(4,6) + '-' + d.slice(6,8);

  try {
    const url = 'https://lscluster.hockeytech.com/feed/index.php?feed=modulekit&view=scorebar'
      + '&numberofdaysahead=14&numberofdaysback=14&key=' + KEY + '&client_code=' + CODE + '&fmt=json&lang=en';
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) return res.status(200).json({ games: [] });
    const json = await r.json();
    const games = (json?.SiteKit?.Scorebar || [])
      .filter(g => g.Date === want)
      .map(g => ({
        id: g.ID,
        date: g.Date,
        iso: g.GameDateISO8601,
        status: Number(g.GameStatus),          // 1 = scheduled, 4 = final, otherwise in progress
        statusText: g.GameStatusStringLong,
        period: g.PeriodNameLong, clock: g.GameClock,
        homeId: g.HomeID, homeName: g.HomeNickname, homeFull: g.HomeLongName, homeGoals: g.HomeGoals, homeLogo: g.HomeLogo,
        awayId: g.VisitorID, awayName: g.VisitorNickname, awayFull: g.VisitorLongName, awayGoals: g.VisitorGoals, awayLogo: g.VisitorLogo,
        venue: (g.venue_name || '').split('|')[0].trim(),
      }));
    return res.status(200).json({ games });
  } catch (e) {
    return res.status(200).json({ games: [] });
  }
}
