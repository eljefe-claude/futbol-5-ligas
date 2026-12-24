// Cuotas reales de DraftKings para los próximos partidos de la NBA (vía la API pública de ESPN: odds/100/propBets).
// Genera data/nba-props.json -> { v: 2, updated, provider, games: { idPartido: { id, name, date, h, a, p, t } } }
//  p: jugadores -> { idJugador: { pts|reb|ast|tp|stl|pra: { l: línea, o: cuota «más», u: cuota «menos», alt: { '19.5': cuota } } } }
//     alt son los escalones de la casa («20 o más» es más de 19,5), que solo existen en «más».
//  t: equipos -> h1t, q1t… { l, o, u } (puntos de la mitad o del cuarto), h1hc, q1hc… { l: línea del local, A, B },
//     pA/pB, h1A/h1B, h2A/h2B, q1A/q1B, q2A/q2B { l, o, u } (puntos de cada equipo) y ot { si, no } (prórroga).
// ESPN da las dos cuotas de cada línea sin decir cuál es «más» y cuál «menos». Casi siempre la primera es «más»; en las
// de jugador se comprueba con su escalón (la cuota de «19 o más» es la de «más de 18,5»). Cuotas en decimal y sin enlaces.
const fs = require('fs'), path = require('path');
const UA = { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' };
const DAYS = 3;
const PT = { 'Total Points': 'pts', 'Total Rebounds': 'reb', 'Total Assists': 'ast', 'Total 3-Point Field Goals': 'tp', 'Total Steals': 'stl', 'Total Points, Rebounds, and Assists': 'pra' };
const PM = { 'Points Milestones': 'pts', 'Rebounds Milestones': 'reb', 'Assists Milestones': 'ast', '3-Point Field Goals Milestones': 'tp', 'Steals Milestones': 'stl', 'Points + Assists + Rebounds Milestones': 'pra' };
const PER = { '1st Half': 'h1', '2nd Half': 'h2', '1st Quarter': 'q1', '2nd Quarter': 'q2', '3rd Quarter': 'q3', '4th Quarter': 'q4' };
const TT = { 'Team Total Points': '', 'Team 1st Half Total Points': 'h1', 'Team Total Points - 2nd Half': 'h2', 'Team Total Points - 1st Quarter': 'q1', 'Team Total Points - 2nd Quarter': 'q2' };

async function getJSON(u) {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(u, { headers: UA }); if (r.ok) return r.json(); if (r.status < 500) throw new Error('HTTP ' + r.status); }
    catch (e) { if (i === 2) throw e; }
    await new Promise(res => setTimeout(res, 1500 * (i + 1)));
  }
}
function am(v) {
  const n = parseInt(String(v ?? '').replace('+', ''), 10);
  if (isNaN(n) || (n > -100 && n < 100)) return null;
  return Math.round((n > 0 ? 1 + n / 100 : 1 + 100 / -n) * 1000) / 1000;
}
const idOf = r => r?.$ref ? r.$ref.split('/').pop().split('?')[0] : null;
const k1 = x => (+x).toFixed(1);

function build(items, h, a) {
  const p = {}, t = {}, pairs = new Map(), alt = {};
  for (const it of items) {
    const ty = it.type?.name, odd = am(it.odds?.american?.value), tv = it.odds?.total?.value;
    if (!ty || odd == null) continue;
    const pid = idOf(it.athlete), team = idOf(it.team);
    if (PM[ty] && pid) { const n = parseInt(tv, 10); if (n > 0) ((alt[pid] ??= {})[PM[ty]] ??= {})[k1(n - .5)] = odd; continue; }
    const key = [ty, pid ?? '', team ?? '', tv ?? ''].join('|');
    if (!pairs.has(key)) pairs.set(key, { ty, pid, team, tv, l: [] });
    pairs.get(key).l.push(odd);
  }
  const ip = d => 1 / d;
  for (const { ty, pid, team, tv, l } of pairs.values()) {
    const x = Number(tv);
    if (PT[ty] && pid && l.length === 2 && isFinite(x)) {
      const st = PT[ty], m = alt[pid]?.[st]?.[k1(x)];
      // «más» es la que se parece a su escalón; si no hay escalón, la primera
      const first = m == null || Math.abs(ip(l[0]) - ip(m)) <= Math.abs(ip(l[1]) - ip(m));
      ((p[pid] ??= {})[st] ??= {}).l = x;
      Object.assign(p[pid][st], { o: first ? l[0] : l[1], u: first ? l[1] : l[0] });
      continue;
    }
    const per = Object.keys(PER).find(s => ty.startsWith(s + ' '));
    if (per && ty.endsWith(' Total') && l.length === 2 && isFinite(x)) { t[PER[per] + 't'] = { l: x, o: l[0], u: l[1] }; continue; }
    if (per && ty.endsWith(' Spread') && l.length === 1 && isFinite(x) && team) {
      const k = PER[per] + 'hc', s = (t[k] ??= {});
      if (team === h) { s.l = x; s.A = l[0]; } else if (team === a) { s.lB = x; s.B = l[0]; }
      continue;
    }
    if (ty in TT && l.length === 2 && isFinite(x) && (team === h || team === a)) { t[(TT[ty] || 'p') + (team === h ? 'A' : 'B')] = { l: x, o: l[0], u: l[1] }; continue; }
    if (ty === 'Will There Be Overtime?' && l.length === 2) { t.ot = { si: Math.max(...l), no: Math.min(...l) }; continue; }
  }
  // hándicap: las dos partes tienen que cuadrar (el local -3,5 y el visitante +3,5)
  for (const k of Object.keys(t)) if (k.endsWith('hc')) {
    const s = t[k];
    if (s.l == null || s.lB == null || Math.abs(s.l + s.lB) > .01 || !s.A || !s.B) delete t[k]; else delete s.lB;
  }
  // escalones de jugadores sin línea principal también valen
  for (const [pid, by] of Object.entries(alt)) for (const [st, ld] of Object.entries(by)) ((p[pid] ??= {})[st] ??= {}).alt = ld;
  return { p, t };
}

(async () => {
  const out = { v: 2, updated: new Date().toISOString(), provider: 'DraftKings', games: {} };
  for (let i = 0; i < DAYS; i++) {
    const d = new Date(Date.now() + i * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
    let sb; try { sb = await getJSON(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${d}`); } catch { continue; }
    for (const e of sb.events ?? []) {
      const c = e.competitions?.[0]; if (c?.status?.type?.state !== 'pre') continue;
      const h = c.competitors?.find(x => x.homeAway === 'home')?.team?.id, a = c.competitors?.find(x => x.homeAway === 'away')?.team?.id;
      const items = [];
      for (let pg = 1; pg <= 3; pg++) {
        let j; try { j = await getJSON(`https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events/${e.id}/competitions/${e.id}/odds/100/propBets?limit=1000&page=${pg}`); } catch { break; }
        items.push(...(j.items ?? [])); if (pg >= (j.pageCount ?? 1)) break;
      }
      if (!items.length) continue;
      const g = build(items, String(h), String(a));
      if (Object.keys(g.p).length || Object.keys(g.t).length) out.games[e.id] = { id: e.id, name: e.name, date: e.date, h: String(h), a: String(a), ...g };
    }
  }
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync(path.join('data', 'nba-props.json'), JSON.stringify(out));
  const G = Object.values(out.games);
  console.error('cuotas de la NBA (jugadores y partes):', G.length, 'partidos |', G.reduce((s, g) => s + Object.keys(g.p).length, 0), 'jugadores |', G.reduce((s, g) => s + Object.keys(g.t).length, 0), 'mercados de equipo');
})().catch(e => { console.error(e.message); process.exit(1); });
