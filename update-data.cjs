// update-data.cjs — descarga de ESPN los datos que usa la sección "Comparar".
//
// Genera, por cada liga:
//   data/<liga>.json          partidos jugados de la temporada actual y de las N anteriores
//                              (marcador, córners, faltas, tiros, tiros a puerta, posesión,
//                              y goles y tarjetas con su minuto)
//   data/<liga>-players.json   estadísticas de cada jugador en cada partido de la temporada actual
//                              (con minutos jugados y posición según la plantilla de ESPN)
// En los partidos de la temporada actual añade además córners, faltas y tiros de la 1ª parte
// (c1, f1, sot1, sh1), sacados de las jugadas de ESPN. Solo se guardan si la suma de las jugadas
// coincide con el total oficial del partido.
//   data/index.json            fecha de actualización y resumen
//
// Es incremental: lo que ya está en data/ no se vuelve a descargar. La primera vez tarda
// unos minutos (temporadas anteriores); después solo baja los partidos nuevos.
//
// Uso: node update-data.cjs [temporadasAnteriores=5]
'use strict';
const fs = require('fs');
const path = require('path');

const LEAGUES = [
  { id: 'eng.1', name: 'Premier League' },
  { id: 'esp.1', name: 'LaLiga' },
  { id: 'ita.1', name: 'Serie A' },
  { id: 'ger.1', name: 'Bundesliga' },
  { id: 'fra.1', name: 'Ligue 1' },
];
const PAST = Number(process.argv[2] ?? 5);
const OUT = path.join(__dirname, 'data');
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (futbol-5-ligas)', 'Accept': 'application/json' };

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
const write = (f, d) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(d));
// solo reescribe el archivo si los datos han cambiado (sin contar la fecha), para no hacer commits vacíos
function writeIfChanged(f, d, prev) {
  const strip = o => JSON.stringify({ ...o, updated: undefined });
  if (prev && strip(prev) === strip(d)) return false;
  write(f, d); return true;
}
const ymd = (iso, shift = 0) => {
  const d = new Date(iso.slice(0, 10) + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + shift);
  return d.toISOString().slice(0, 10).replace(/-/g, '');
};
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const done = ev => { const t = ev.competitions?.[0]?.status?.type ?? ev.status?.type ?? {}; return !!t.completed; };

// "45'+2'" -> parte 1, "90'+5'" -> parte 2, "61'" -> parte 2
function half(clock) {
  const m = /^(\d+)/.exec(clock ?? '');
  return m && Number(m[1]) <= 45 ? 1 : 2;
}
const cleanMin = c => String(c ?? '').replace(/'/g, '').trim();

function teamInfo(t) {
  return {
    n: t.displayName ?? t.name ?? '', s: t.shortDisplayName ?? t.displayName ?? '',
    a: t.abbreviation ?? '', c: t.color ? '#' + t.color : '', c2: t.alternateColor ? '#' + t.alternateColor : '',
    logo: t.logo ?? t.logos?.[0]?.href ?? '',
  };
}

// Un partido del scoreboard -> registro compacto
function parseEvent(ev, season, teams) {
  const c = ev.competitions?.[0];
  if (!c || !done(ev)) return null;
  const H = c.competitors?.find(x => x.homeAway === 'home');
  const A = c.competitors?.find(x => x.homeAway === 'away');
  if (!H || !A) return null;
  for (const x of [H, A]) if (!teams[x.team.id]) teams[x.team.id] = teamInfo(x.team);
  const st = x => {
    const o = {};
    for (const s of x.statistics ?? []) o[s.name] = s.displayValue;
    return { c: num(o.wonCorners), f: num(o.foulsCommitted), sot: num(o.shotsOnTarget), sh: num(o.totalShots), pos: num(o.possessionPct) };
  };
  const hg = num(H.score?.value ?? H.score), ag = num(A.score?.value ?? A.score);
  // eventos: [lado, tipo, parte, minuto]  tipo: G gol, P penalti, O en propia, Y amarilla, R roja
  const ev2 = [];
  for (const d of c.details ?? []) {
    const side = String(d.team?.id) === String(H.team.id) ? 'h' : String(d.team?.id) === String(A.team.id) ? 'a' : null;
    if (!side) continue;
    const clock = d.clock?.displayValue;
    if (d.scoringPlay) ev2.push([side, d.ownGoal ? 'O' : d.penaltyKick ? 'P' : 'G', half(clock), cleanMin(clock)]);
    else if (d.redCard) ev2.push([side, 'R', half(clock), cleanMin(clock)]);
    else if (d.yellowCard) ev2.push([side, 'Y', half(clock), cleanMin(clock)]);
  }
  // En algunos partidos ESPN asigna el gol en propia puerta al equipo que lo marca: se corrige
  // comprobando que el número de goles por lado coincide con el marcador.
  const goals = s => ev2.filter(e => e[0] === s && 'GPO'.includes(e[1])).length;
  if ((goals('h') !== hg || goals('a') !== ag) && ev2.some(e => e[1] === 'O')) {
    for (const e of ev2) if (e[1] === 'O') e[0] = e[0] === 'h' ? 'a' : 'h';
  }
  return { id: String(ev.id), d: ev.date, s: season, h: String(H.team.id), a: String(A.team.id), hg, ag, hs: st(H), as: st(A), ev: ev2 };
}

const POS = p => {
  const a = String(p ?? '').toUpperCase();
  if (!a || a === 'SUB') return '';
  if (a === 'G' || a === 'GK') return 'POR';
  if (a === 'D' || a.startsWith('CD') || /^(L|R)?B$|WB/.test(a)) return 'DEF';
  if (a.includes('M')) return 'MED';
  return 'DEL';
};

const ROSTER_POS = { G: 'POR', D: 'DEF', M: 'MED', F: 'DEL' };

// minutos jugados a partir de los cambios y de la roja ("63'", "90'+2'")
function minutes(p) {
  const at = x => parseInt(x.clock?.displayValue, 10) || 0;
  const subs = (p.plays ?? []).filter(x => x.substitution).map(at);
  const red = (p.plays ?? []).find(x => x.redCard);
  const inn = p.starter ? 0 : (subs[0] ?? 90);
  let out = 90;
  if (p.subbedOut) out = (p.starter ? subs[0] : subs[1]) ?? 90;
  if (red) out = Math.min(out, at(red));
  return Math.max(1, out - inn);
}

// Estadísticas de cada jugador desde el summary
function parsePlayers(sum, info) {
  const out = {};
  for (const r of sum?.rosters ?? []) {
    const side = r.homeAway === 'home' ? 'h' : 'a';
    out[side] = [];
    for (const p of r.roster ?? []) {
      if (!p.starter && !p.subbedIn) continue;
      const id = String(p.athlete?.id ?? '');
      if (!id) continue;
      const s = {};
      for (const x of p.stats ?? []) s[x.name] = Number(x.value) || 0;
      const pos = POS(p.position?.abbreviation);
      if (!info[id] || (pos && !info[id][1])) info[id] = [p.athlete.displayName ?? '', pos, p.jersey ?? '', String(r.team?.id ?? '')];
      // [id, titular, goles, asistencias, tiros, tiros a puerta, faltas, amarillas, rojas, minutos]
      out[side].push([id, p.starter ? 1 : 0, s.totalGoals || 0, s.goalAssists || 0, s.totalShots || 0, s.shotsOnTarget || 0, s.foulsCommitted || 0, s.yellowCards || 0, s.redCards || 0, minutes(p)]);
    }
  }
  return out.h && out.a ? out : null;
}

// Córners, faltas y tiros de la 1ª parte a partir de las jugadas (play-by-play) del partido.
// Devuelve false si no se pudo descargar (se reintenta otro día).
async function halfStats(lg, m) {
  let items = [];
  for (let p = 1; p <= 5; p++) {
    const j = await get(`https://sports.core.api.espn.com/v2/sports/soccer/leagues/${lg}/events/${m.id}/competitions/${m.id}/plays?limit=1000&page=${p}`);
    if (!j) return false;
    items = items.concat(j.items ?? []);
    if (p >= (j.pageCount ?? 1)) break;
  }
  if (items.length < 400) return true; // sin jugadas detalladas para este partido
  const z = () => ({ c: [0, 0], f: [0, 0], sot: [0, 0], sh: [0, 0] });
  const o = { h: z(), a: z() };
  for (const it of items) {
    const tid = /teams\/(\d+)/.exec(it.team?.$ref ?? '')?.[1];
    const s = tid === m.h ? 'h' : tid === m.a ? 'a' : null;
    if (!s) continue;
    const t = it.type?.type ?? '', p = it.period?.number === 1 ? 0 : 1;
    const goal = !!it.scoringPlay && !/own/i.test(t);
    if (t === 'corner-awarded') o[s].c[p]++;
    if (t === 'foul' || t === 'handball') o[s].f[p]++;
    if (t === 'shot-on-target' || goal) o[s].sot[p]++;
    if (goal || t.startsWith('shot-')) o[s].sh[p]++;
  }
  for (const s of ['h', 'a']) for (const k of ['c', 'f', 'sot', 'sh']) {
    const box = m[s + 's'][k];
    if (box != null && o[s][k][0] + o[s][k][1] === box) m[s + 's'][k + '1'] = o[s][k][0];
  }
  return true;
}

async function updateLeague(lg) {
  const t0 = Date.now(), r0 = requests;
  const prev = read(`${lg.id}.json`) ?? {};
  const have = new Map((prev.matches ?? []).map(m => [m.id, m]));
  const teams = prev.teams ?? {};
  const backfilled = new Set(prev.backfilled ?? []);

  const tj = await get(`${BASE}/${lg.id}/teams`);
  const cur = (tj?.sports?.[0]?.leagues?.[0]?.teams ?? []).map(x => x.team);
  if (!cur.length) throw new Error('sin equipos');
  for (const t of cur) teams[t.id] = teamInfo(t);

  // temporada actual según ESPN
  const probe = await get(`${BASE}/${lg.id}/teams/${cur[0].id}/schedule`);
  const season = probe?.season?.year ?? new Date().getFullYear();
  const seasons = [];
  for (let y = season - PAST; y <= season; y++) seasons.push(y);

  for (const y of seasons) {
    if (y < season && backfilled.has(y)) continue;
    const scheds = await pool(cur, 6, t => get(`${BASE}/${lg.id}/teams/${t.id}/schedule?season=${y}`));
    const want = new Map(); // id -> fecha
    for (const sc of scheds) for (const e of sc?.events ?? []) if (done(e) && !have.has(String(e.id))) want.set(String(e.id), e.date);
    if (want.size) {
      const byDate = async (dates) => {
        await pool([...dates], 6, async d => {
          const sb = await get(`${BASE}/${lg.id}/scoreboard?dates=${d}`);
          for (const e of sb?.events ?? []) {
            const id = String(e.id);
            if (have.has(id)) continue;
            const m = parseEvent(e, y, teams);
            if (m) { have.set(id, m); want.delete(id); }
          }
        });
      };
      await byDate(new Set([...want.values()].map(d => ymd(d))));
      // los que no aparecen en su fecha (zona horaria): se prueba el día de antes y el de después
      if (want.size) await byDate(new Set([...want.values()].flatMap(d => [ymd(d, -1), ymd(d, 1)])));
      if (want.size) console.error(`  ${lg.id} ${y}: ${want.size} partidos sin datos (otras competiciones o aplazados)`);
    }
    if (y < season) backfilled.add(y);
  }

  const matches = [...have.values()].sort((a, b) => a.d.localeCompare(b.d));
  const noHalf = matches.filter(m => m.s === season && !m.hp);
  await pool(noHalf, 6, async m => { if (await halfStats(lg.id, m)) m.hp = 1; });
  const changed = writeIfChanged(`${lg.id}.json`, {
    league: lg.id, name: lg.name, season, updated: new Date().toISOString(),
    current: cur.map(t => String(t.id)), teams, backfilled: [...backfilled].sort(), matches,
  }, read(`${lg.id}.json`));

  // jugadores: solo temporada actual
  let pf = read(`${lg.id}-players.json`) ?? {};
  if (pf.v !== 3) pf = {}; // formato anterior: se vuelve a descargar
  const info = pf.info ?? {};
  const lines = pf.matches ?? {};
  const todo = matches.filter(m => m.s === season && !lines[m.id]);
  await pool(todo, 6, async m => {
    const sum = await get(`${BASE}/${lg.id}/summary?event=${m.id}`);
    const p = parsePlayers(sum, info);
    if (p) lines[m.id] = p;
  });
  for (const id of Object.keys(lines)) if (!have.has(id) || have.get(id).s !== season) delete lines[id];
  // posición y equipo actual según la plantilla oficial
  const rosters = await pool(cur, 6, t => get(`${BASE}/${lg.id}/teams/${t.id}/roster`));
  rosters.forEach((r, i) => {
    for (const a of r?.athletes ?? []) {
      const id = String(a.id), pos = ROSTER_POS[a.position?.abbreviation];
      if (!info[id]) continue;
      if (pos) info[id][1] = pos;
      if (a.jersey) info[id][2] = a.jersey;
      info[id][3] = String(cur[i].id);
    }
  });
  writeIfChanged(`${lg.id}-players.json`, { v: 3, league: lg.id, season, info, matches: lines }, read(`${lg.id}-players.json`));

  console.error(`${lg.name}: ${matches.length} partidos (${matches.filter(m => m.s === season).length} esta temporada), ` +
    `${todo.length} resúmenes nuevos, ${noHalf.length} con jugadas nuevas, ${requests - r0} peticiones, ${Math.round((Date.now() - t0) / 1000)} s${changed ? '' : ' (sin cambios)'}`);
  return { id: lg.id, name: lg.name, season, matches: matches.length };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const leagues = [];
  for (const lg of LEAGUES) {
    try { leagues.push(await updateLeague(lg)); }
    catch (e) { console.error('ERROR', lg.id, e.message); process.exitCode = 1; }
  }
  write('index.json', { updated: new Date().toISOString(), leagues });
  console.error(`Total: ${requests} peticiones`);
})();
