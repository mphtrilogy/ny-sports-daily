// api/pwhl.js — PWHL scores/schedule via the league's HockeyTech feed (the same one thepwhl.com uses).
// GET /api/pwhl?date=YYYYMMDD  -> { games: [...] } for that day (all PWHL games, Eastern date)
const KEY  = process.env.PWHL_KEY  || '446521baf8c38984';   // public client key used by thepwhl.com
const CODE = process.env.PWHL_CODE || 'pwhl';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=120');

  const slim = g => ({
    id: g.ID, date: g.Date, iso: g.GameDateISO8601,
    status: Number(g.GameStatus), statusText: g.GameStatusStringLong,
    period: g.PeriodNameLong, clock: g.GameClock,
    homeId: g.HomeID, homeName: g.HomeNickname, homeFull: g.HomeLongName, homeGoals: g.HomeGoals, homeLogo: g.HomeLogo,
    awayId: g.VisitorID, awayName: g.VisitorNickname, awayFull: g.VisitorLongName, awayGoals: g.VisitorGoals, awayLogo: g.VisitorLogo,
    venue: (g.venue_name || '').split('|')[0].trim(),
  });

  // mode=standings -> both conferences' tables from the league's statviewfeed
  if (req.query.mode === 'standings') {
    try {
      const base = 'https://lscluster.hockeytech.com/feed/index.php?';
      const get = async u => { const c = new AbortController(); setTimeout(() => c.abort(), 8000); const r = await fetch(u, { signal: c.signal }); return r.ok ? r.text() : ''; };
      // current season id comes from the scorebar's own parameters (so this keeps working next season)
      let season = '11';
      try {
        const sb = JSON.parse(await get(base + 'feed=modulekit&view=scorebar&numberofdaysahead=0&numberofdaysback=0&key=' + KEY + '&client_code=' + CODE + '&fmt=json&lang=en'));
        season = sb?.SiteKit?.Parameters?.season_id || season;
      } catch (e) {}
      const txt = await get(base + 'feed=statviewfeed&view=teams&groupTeamsBy=conference&context=overall&site_id=0&season=' + season
        + '&special=false&key=' + KEY + '&client_code=' + CODE + '&league_id=1&lang=en&fmt=json');
      // response may be wrapped like ([ ... ]) or callback([ ... ])
      const json = JSON.parse(txt.slice(txt.indexOf('['), txt.lastIndexOf(']') + 1));
      const conferences = (json[0]?.sections || []).map(sec => ({
        name: sec.headers?.name?.properties?.label || sec.headers?.team_code?.properties?.title || '',
        teams: (sec.data || []).map(d => ({
          id: d.prop?.name?.teamLink || '',
          rank: d.row.rank, code: d.row.team_code, name: d.row.name,
          gp: d.row.games_played, pts: d.row.points,
          rw: d.row.regulation_wins, otw: d.row.non_reg_wins, otl: d.row.non_reg_losses, l: d.row.losses,
          gf: d.row.goals_for, ga: d.row.goals_against, stk: d.row.streak_wl,
        })),
      }));
      return res.status(200).json({ conferences });
    } catch (e) {
      return res.status(200).json({ conferences: [] });
    }
  }

  // mode=schedule -> the Sirens' next games (feed looks ~60 days ahead)
  if (req.query.mode === 'schedule') {
    try {
      const url = 'https://lscluster.hockeytech.com/feed/index.php?feed=modulekit&view=scorebar'
        + '&numberofdaysahead=60&numberofdaysback=0&key=' + KEY + '&client_code=' + CODE + '&fmt=json&lang=en';
      const ctrl = new AbortController();
      setTimeout(() => ctrl.abort(), 8000);
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) return res.status(200).json({ games: [] });
      const json = await r.json();
      const games = (json?.SiteKit?.Scorebar || [])
        .filter(g => (g.HomeID === '4' || g.VisitorID === '4') && String(g.GameStatus) !== '4')
        .map(slim).slice(0, 8);
      return res.status(200).json({ games });
    } catch (e) {
      return res.status(200).json({ games: [] });
    }
  }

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
      .map(slim);   // status: 1 = scheduled, 4 = final, otherwise in progress
    return res.status(200).json({ games });
  } catch (e) {
    return res.status(200).json({ games: [] });
  }
}
