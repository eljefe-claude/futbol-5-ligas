// Cuotas reales de jugador de la NBA (DraftKings, vía la API pública de ESPN: odds/100/propBets).
// Genera data/nba-props.json -> { updated, provider, games: { eventId: { name, date, props: [...] } } }
// Cada prop: { pid, market, line, o1, o2 } (las dos cuotas del mismo "más/menos"; ESPN no dice cuál es cuál).
const fs = require('fs'), path = require('path');
const out = { updated: new Date().toISOString(), provider: 'DraftKings', games: {} };
const MK = { 'Total Points': 'pts', 'Total Rebounds': 'reb', 'Total Assists': 'ast', 'Total 3-Point Field Goals': 'tp', 'Total Steals': 'stl' };

async function getJSON(u) {
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
function am(v) {
  if (v == null) return null;
  const n = parseInt(String(v).replace('+', ''), 10);
  if (isNaN(n)) return null;
  return Math.round((n > 0 ? 1 + n / 100 : 1 + 100 / -n) * 1000) / 1000;
}
const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');

async function propsOf(eid) {
  const items = [];
  for (const p of [1, 2]) {
    try { items.push(...(await getJSON(`https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events/${eid}/competitions/${eid}/odds/100/propBets?limit=1000&page=${p}`)).items); }
    catch (e) { break; }
  }
  const by = new Map();
  for (const it of items) {
    const t = it.type && it.type.name;
    if (!MK[t] || !it.athlete) continue;
    const pid = it.athlete.$ref.split('/').pop().split('?')[0];
    const line = it.odds && it.odds.total && it.odds.total.value;
    const o = am(it.odds && it.odds.american && it.odds.american.value);
    if (line == null || o == null) continue;
    const k = pid + '|' + MK[t] + '|' + line;
    if (!by.has(k)) by.set(k, { pid, market: MK[t], line: Number(line), odds: [] });
    by.get(k).odds.push(o);
  }
  const res = [];
  for (const v of by.values()) {
    if (v.odds.length === 2) res.push({ pid: v.pid, market: v.market, line: v.line, o1: Math.min(...v.odds), o2: Math.max(...v.odds) });
  }
  return res;
}

(async () => {
  const now = new Date();
  for (let i = 0; i < 3; i++) {
    const d = new Date(now.getTime() + i * 864e5);
    let sb;
    try { sb = await getJSON(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${ymd(d)}`); }
    catch (e) { continue; }
    for (const e of (sb.events || [])) {
      try {
        const props = await propsOf(e.id);
        if (props.length) out.games[e.id] = { id: e.id, name: e.name, date: e.date, props };
      } catch (e2) { /* sin cuotas de jugador para este partido */ }
    }
  }
  fs.writeFileSync(path.join('data', 'nba-props.json'), JSON.stringify(out));
  console.error('partidos con props:', Object.keys(out.games).length, '| props:', Object.values(out.games).reduce((a, g) => a + g.props.length, 0));
})();
