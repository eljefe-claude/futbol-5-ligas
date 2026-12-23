// update-nba.cjs — descarga de ESPN los datos de la NBA que usa la web de baloncesto (nba.html).
//
// Genera:
//   data/nba.json          equipos (con su conferencia), clasificación oficial por conferencias, calendario
//                          completo de la temporada actual (cal), próximos partidos (next) y los partidos
//                          jugados de la temporada actual y la anterior (matches): puntos por cuarto (y
//                          prórrogas) y estadísticas de cada equipo (tiros de campo, triples, tiros libres,
//                          rebotes, asistencias, robos, tapones, pérdidas, faltas, puntos en la zona…), y
//                          esas estadísticas cuarto a cuarto (hx/ax), contadas en la jugada a jugada
//   data/nba-players.json  estadísticas de cada jugador en cada partido de la temporada actual y plantilla
//                          oficial de cada equipo (sq)
//
// Solo fase regular, play-in y play-offs (sin pretemporada ni el All-Star). Es incremental: solo baja el
// resumen (box score) de los partidos terminados que aún no están guardados.
// Uso: node update-nba.cjs
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, 'data');
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const STAND = 'https://site.api.espn.com/apis/v2/sports/basketball/nba/standings';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (futbol-5-ligas)', 'Accept': 'application/json' };
const TYPES = [2, 5, 3]; // fase regular, play-in, play-offs
const NEXT_DAYS = 14, NEXT_MAX = 80;
const VERSION = 2; // 2: con las estadísticas de cada cuarto
const DUMP_ODDS = process.env.NBA_ODDS_FILE; // solo para pruebas: guarda en ese archivo las cuotas de DraftKings

let requests = 0;
async function get(url) {
  for (let i = 0; i < 4; i++) {
    try {
      requests++;
      const r = await fetch(url, { headers: HEADERS });
      if (r.status === 404 || r.status === 400) return null;
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) {
      if (i === 3) { console.error('  fallo', url, e.message); return null; }
      await new Promise(res => setTimeout(res, 800 * (i + 1)));
    }
  }
}
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}
const read = f => { try { return JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')); } catch { return null; } };
function writeIfChanged(f, d, prev) {
  const strip = o => JSON.stringify({ ...o, updated: undefined });
  if (prev && strip(prev) === strip(d)) return false;
  fs.writeFileSync(path.join(OUT, f), JSON.stringify(d)); return true;
}
const num = v => { const n = Number(v); return v !== '' && v != null && Number.isFinite(n) ? n : null; };
const pair = v => { const m = /^(\d+)-(\d+)$/.exec(String(v ?? '')); return m ? [+m[1], +m[2]] : [null, null]; };

// equipos
function teamInfo(t) {
  return { n: t.displayName ?? '', s: t.shortDisplayName ?? t.name ?? '', a: t.abbreviation ?? '',
    c: t.color ? '#' + t.color : '', c2: t.alternateColor ? '#' + t.alternateColor : '', logo: t.logos?.[0]?.href ?? t.logo ?? '' };
}

// calendario de un equipo en una temporada y tipo de fase
function fixtureOf(e, t) {
  const c = e.competitions?.[0]; if (!c) return null;
  const H = c.competitors.find(x => x.homeAway === 'home'), A = c.competitors.find(x => x.homeAway === 'away');
  if (!H || !A) return null;
  const st = c.status?.type ?? e.status?.type ?? {};
  const f = { id: String(e.id), d: e.date, h: String(H.team.id), a: String(A.team.id), t,
    st: st.completed ? 'post' : st.state === 'in' ? 'in' : /POSTPONED|CANCELED|SUSPENDED/.test(st.name ?? '') ? 'pp' : 'pre' };
  if (f.st === 'post') { f.hp = num(H.score?.value ?? H.score); f.ap = num(A.score?.value ?? A.score); }
  if (c.neutralSite) f.n = 1;
  return f;
}

// resumen de un partido: puntos por cuarto, estadísticas de equipo y de jugadores
const TKEY = {
  'fieldGoalsMade-fieldGoalsAttempted': ['fg', 'fga'], 'threePointFieldGoalsMade-threePointFieldGoalsAttempted': ['tp', 'tpa'],
  'freeThrowsMade-freeThrowsAttempted': ['ft', 'fta'], totalRebounds: 'reb', offensiveRebounds: 'or', defensiveRebounds: 'dr',
  assists: 'ast', steals: 'stl', blocks: 'blk', turnovers: 'to', fouls: 'pf', pointsInPaint: 'pip', fastBreakPoints: 'fb', turnoverPoints: 'top',
};
// estadísticas de cada cuarto (y prórroga), contadas en la jugada a jugada: hx/ax = [[rebotes por cuarto],
// [asistencias], [triples], [tiros libres anotados], [robos], [tapones], [pérdidas], [faltas personales]].
// Comparado con el box score de 47 partidos: asistencias, triples, tiros libres y faltas cuadran siempre;
// rebotes, robos, tapones y pérdidas, en el 94-97% de los partidos (en el resto, por 1).
const XK = ['reb', 'ast', 'tp', 'ft', 'stl', 'blk', 'to', 'pf'];
const XF = {
  reb: (p, t) => p.team === t && /Rebound/.test(p.ty) && p.pl,
  ast: (p, t) => p.team === t && p.sc && /assists\)/.test(p.tx),
  tp: (p, t) => p.team === t && p.sc && !/^Free Throw/.test(p.ty) && p.v === 3,
  ft: (p, t) => p.team === t && p.sc && /^Free Throw/.test(p.ty),
  stl: (p, t) => p.team && p.team !== t && /steals\)/.test(p.tx), // la jugada es de quien pierde el balón
  blk: (p, t) => p.team && p.team !== t && / blocks /.test(p.tx), // la jugada es del que tira
  to: (p, t) => p.team === t && /Turnover|^Traveling$/.test(p.ty) && p.pl,
  pf: (p, t) => p.team === t && /Foul|Charge/.test(p.ty) && !/Turnover|Technical|Double/.test(p.ty),
};
function periodStats(plays, tid, n) {
  if (!plays?.length) return null;
  const out = XK.map(() => new Array(n).fill(0));
  for (const r of plays) {
    const q = (r.period?.number ?? 0) - 1; if (q < 0 || q >= n) continue;
    const p = { team: String(r.team?.id ?? ''), ty: r.type?.text ?? '', tx: r.text ?? '', sc: !!r.scoringPlay, v: r.scoreValue, pl: !!r.participants?.length };
    XK.forEach((k, i) => { if (XF[k](p, tid)) out[i][q]++; });
  }
  return out;
}
// línea de jugador: [id, titular, min, pts, tc anotados, tc intentados, triples anotados, triples intentados,
// tiros libres anotados, tiros libres intentados, reb. ofensivos, reb. defensivos, rebotes, asistencias,
// robos, tapones, pérdidas, faltas, +/-]
const PLAB = ['MIN', 'PTS', 'FG', '3PT', 'FT', 'OREB', 'DREB', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF', '+/-'];
function parseSummary(sum, f, wantPlayers, info) {
  const comp = sum?.header?.competitions?.[0]; if (!comp) return null;
  const side = id => id === f.h ? 'h' : id === f.a ? 'a' : null;
  const m = { id: f.id, d: f.d, s: f.s, t: f.t, h: f.h, a: f.a };
  if (f.n) m.n = 1;
  for (const c of comp.competitors ?? []) {
    const sd = side(String(c.team?.id)); if (!sd) continue;
    m[sd + 'q'] = (c.linescores ?? []).map(l => num(l.displayValue ?? l.value));
  }
  if (!m.hq || !m.aq || m.hq.length < 4 || m.hq.some(v => v == null) || m.aq.some(v => v == null)) return null;
  for (const t of sum.boxscore?.teams ?? []) {
    const sd = side(String(t.team?.id)); if (!sd) continue;
    const o = {};
    for (const s of t.statistics ?? []) {
      const k = TKEY[s.name]; if (!k) continue;
      if (Array.isArray(k)) { const [x, y] = pair(s.displayValue); o[k[0]] = x; o[k[1]] = y; } else o[k] = num(s.displayValue);
    }
    m[sd + 's'] = o;
  }
  if (!m.hs || !m.as || m.hs.fg == null || m.as.fg == null) return null;
  const hx = periodStats(sum.plays, f.h, m.hq.length), ax = periodStats(sum.plays, f.a, m.hq.length);
  // solo si la jugada a jugada está completa (los puntos de cada cuarto cuadran con el marcador)
  if (hx && ax) {
    const pts = (t, q) => sum.plays.filter(r => r.scoringPlay && String(r.team?.id) === t && r.period?.number === q + 1).reduce((a, r) => a + (r.scoreValue ?? 0), 0);
    if (m.hq.every((v, q) => pts(f.h, q) === v) && m.aq.every((v, q) => pts(f.a, q) === v)) { m.hx = hx; m.ax = ax; }
  }
  let lines = null;
  if (wantPlayers) {
    lines = { h: [], a: [] };
    for (const p of sum.boxscore?.players ?? []) {
      const sd = side(String(p.team?.id)); if (!sd) continue;
      const st = p.statistics?.[0]; if (!st) continue;
      const ix = Object.fromEntries((st.labels ?? []).map((l, i) => [l, i]));
      for (const a of st.athletes ?? []) {
        if (a.didNotPlay || !a.stats?.length) continue;
        const v = l => a.stats[ix[l]], mins = num(v('MIN'));
        if (!mins) continue;
        const [fgm, fga] = pair(v('FG')), [tpm, tpa] = pair(v('3PT')), [ftm, fta] = pair(v('FT'));
        const id = String(a.athlete.id);
        lines[sd].push([id, a.starter ? 1 : 0, mins, num(v('PTS')), fgm, fga, tpm, tpa, ftm, fta, num(v('OREB')), num(v('DREB')), num(v('REB')),
          num(v('AST')), num(v('STL')), num(v('BLK')), num(v('TO')), num(v('PF')), num(String(v('+/-') ?? '').replace('+', ''))]);
        info[id] = [a.athlete.displayName ?? '', a.athlete.position?.abbreviation ?? '', a.athlete.jersey ?? '', sd === 'h' ? f.h : f.a];
      }
    }
    if (!lines.h.length || !lines.a.length) lines = null;
  }
  let odds = null;
  const pc = sum.pickcenter?.find(x => x.provider?.name === 'DraftKings') ?? sum.pickcenter?.[0];
  if (pc && DUMP_ODDS) {
    const hf = pc.homeTeamOdds?.favorite, sp = num(pc.spread);
    odds = { sp: sp == null ? null : (hf ? -Math.abs(sp) : Math.abs(sp)), tot: num(pc.overUnder), ml: [num(pc.homeTeamOdds?.moneyLine), num(pc.awayTeamOdds?.moneyLine)] };
  }
  return { m, lines, odds };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const prev = read('nba.json'), prevP = read('nba-players.json');
  const ver = prev?.v === VERSION;

  // equipos
  const tj = await get(`${BASE}/teams`);
  const tl = tj?.sports?.[0]?.leagues?.[0]?.teams?.map(x => x.team) ?? [];
  if (tl.length < 30) throw new Error('No se pudieron bajar los equipos de la NBA');
  const teams = Object.fromEntries(tl.map(t => [String(t.id), teamInfo(t)]));

  // temporada actual (la que da ESPN en el calendario de un equipo)
  const s0 = await get(`${BASE}/teams/${tl[0].id}/schedule`);
  const season = num(s0?.season?.year) ?? num(s0?.requestedSeason?.year);
  if (!season) throw new Error('No se pudo saber la temporada actual');
  const seasonName = `${season - 1}-${String(season).slice(2)}`;
  const prevSeasonDone = ver && prev?.prevDone === season - 1;
  console.log(`NBA ${seasonName} (temporada ${season})${prevSeasonDone ? ' · la anterior ya está completa' : ''}`);

  // calendario: de cada equipo, fase regular, play-in y play-offs, de esta temporada y (si falta) la anterior
  const fx = new Map();
  const jobs = [];
  for (const t of tl) for (const y of prevSeasonDone ? [season] : [season, season - 1]) for (const ty of TYPES) jobs.push([t.id, y, ty]);
  await pool(jobs, 8, async ([tid, y, ty]) => {
    const j = await get(`${BASE}/teams/${tid}/schedule?season=${y}&seasontype=${ty}`);
    for (const e of j?.events ?? []) { const f = fixtureOf(e, ty); if (f) { f.s = y; fx.set(f.id, f); } }
  });
  console.log(`  calendario: ${fx.size} partidos (${requests} peticiones)`);

  // partidos jugados: los guardados y los nuevos
  const old = new Map((ver ? prev?.matches ?? [] : []).map(m => [m.id, m]));
  const oldLines = ver ? prevP?.matches ?? {} : {};
  const info = ver ? { ...(prevP?.info ?? {}) } : {};
  const done = [...fx.values()].filter(f => f.st === 'post');
  const todo = done.filter(f => !old.has(f.id) || (f.s === season && !oldLines[f.id]));
  console.log(`  partidos terminados: ${done.length} · nuevos por bajar: ${todo.length}`);
  const lines = {}, oddsOut = DUMP_ODDS ? (() => { try { return JSON.parse(fs.readFileSync(DUMP_ODDS, 'utf8')); } catch { return {}; } })() : null;
  let bad = 0;
  await pool(todo, 8, async f => {
    const sum = await get(`${BASE}/summary?event=${f.id}`);
    const r = parseSummary(sum, f, f.s === season, info);
    if (!r) { bad++; return; }
    old.set(f.id, r.m);
    if (r.lines) lines[f.id] = r.lines;
    if (r.odds && oddsOut) oddsOut[f.id] = r.odds;
  });
  if (oddsOut) fs.writeFileSync(DUMP_ODDS, JSON.stringify(oddsOut));
  const matches = [...old.values()].filter(m => m.s >= season - 1).sort((a, b) => a.d.localeCompare(b.d));
  console.log(`  guardados ${matches.length} partidos${bad ? ` · ${bad} sin estadísticas completas` : ''} (${requests} peticiones)`);

  // clasificación por conferencias
  const sj = await get(STAND);
  const CONF = { 'Eastern Conference': ['E', 'Conferencia Este'], 'Western Conference': ['W', 'Conferencia Oeste'] };
  const table = [];
  for (const ch of sj?.children ?? []) {
    const [code, name] = CONF[ch.name] ?? ['', ch.name];
    const rows = (ch.standings?.entries ?? []).map(en => {
      const st = Object.fromEntries((en.stats ?? []).map(x => [x.name ?? x.type, x]));
      const dv = k => st[k]?.displayValue ?? '', nv = k => num(st[k]?.value);
      const tid = String(en.team.id); if (teams[tid]) teams[tid].conf = code;
      return [tid, nv('playoffSeed'), nv('wins'), nv('losses'), nv('winPercent'), dv('gamesBehind'), nv('avgPointsFor'), nv('avgPointsAgainst'),
        dv('Home') || dv('home'), dv('Road') || dv('road'), dv('Last Ten Games') || dv('lasttengames'), dv('streak'), dv('clincher')];
    }).sort((a, b) => (a[1] ?? 99) - (b[1] ?? 99));
    table.push({ name, conf: code, rows });
  }

  // plantillas
  const sq = {};
  await pool(tl, 6, async t => {
    const j = await get(`${BASE}/teams/${t.id}/roster`);
    const l = (j?.athletes ?? []).map(a => [String(a.id), a.displayName ?? a.fullName ?? '', a.jersey ?? '', a.position?.abbreviation ?? '', (a.dateOfBirth ?? '').slice(0, 10)]);
    if (l.length) sq[String(t.id)] = { u: new Date().toISOString().slice(0, 10), l };
    else if (prevP?.sq?.[t.id]) sq[String(t.id)] = prevP.sq[t.id];
  });

  // calendario de la temporada actual y próximos partidos
  const cal = [...fx.values()].filter(f => f.s === season).sort((a, b) => a.d.localeCompare(b.d)).map(({ s, ...f }) => f);
  const now = Date.now();
  const next = cal.filter(f => f.st === 'pre' && Date.parse(f.d) > now - 3 * 3600e3 && Date.parse(f.d) < now + NEXT_DAYS * 864e5).slice(0, NEXT_MAX).map(f => ({ id: f.id, d: f.d, h: f.h, a: f.a }));

  const data = { v: VERSION, league: 'nba', name: 'NBA', short: 'NBA', sport: 'basketball', season, seasonName, updated: new Date().toISOString(),
    prevDone: [...fx.values()].some(f => f.s === season - 1) && ![...fx.values()].some(f => f.s === season - 1 && f.st !== 'post' && f.st !== 'pp') ? season - 1 : prev?.prevDone ?? null,
    teams, table, next, cal, matches };
  // jugadores: solo la temporada actual
  const pm = {};
  for (const m of matches) if (m.s === season) { const l = lines[m.id] ?? oldLines[m.id]; if (l) pm[m.id] = l; }
  const used = new Set(Object.values(pm).flatMap(l => [...l.h, ...l.a].map(x => x[0])));
  const players = { v: VERSION, league: 'nba', season, updated: data.updated, info: Object.fromEntries(Object.entries(info).filter(([id]) => used.has(id))), sq, matches: pm };
  const a = writeIfChanged('nba.json', data, prev), b = writeIfChanged('nba-players.json', players, prevP);
  console.log(`  ${a || b ? 'escrito' : 'sin cambios'} · ${Object.keys(pm).length} partidos con jugadores · ${requests} peticiones en total`);
}
main().catch(e => { console.error(e); process.exit(1); });
