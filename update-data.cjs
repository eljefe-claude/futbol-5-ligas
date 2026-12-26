// update-data.cjs — descarga de ESPN los datos que usa la web.
//
// Por cada competición de COMPS genera:
//   data/<id>.json          partidos jugados (temporada actual y anteriores): marcador, córners, faltas,
//                           tiros, tiros a puerta, posesión, goles y tarjetas con su minuto, ronda;
//                           clasificación oficial de ESPN, próximos partidos y calendario completo de la
//                           temporada actual (cal) con jornadas o fases
//   data/<id>-players.json  estadísticas de cada jugador en cada partido de la temporada actual (también
//                           las faltas que recibe)
//                           y plantilla oficial de cada equipo (sq)
//                           (con minutos jugados y posición según la plantilla de ESPN)
// y además data/index.json: catálogo de competiciones y equipos (en qué competiciones juega cada uno).
//
// En los partidos de la temporada actual añade córners, faltas y tiros de la 1ª parte (c1, f1, sot1, sh1),
// sacados de las jugadas de ESPN. Solo se guardan si la suma de las jugadas coincide con el total oficial.
//
// Calidad: solo se guardan datos completos. Se descartan las temporadas (en las copas, las rondas)
// en las que ESPN no tiene córners, faltas y tiros de al menos la mitad de los partidos (por ejemplo,
// la ronda previa de la Coppa Italia entre equipos de Serie C). En el registro se indica qué parte de
// los partidos de esta temporada tiene córners por partes, para vigilar que ESPN sigue dando el dato.
//
// Es incremental: los años ya cerrados no se vuelven a descargar.
// Uso: node update-data.cjs [id ...]   (sin argumentos, todas las competiciones)
'use strict';
const fs = require('fs');
const path = require('path');

// [id ESPN, nombre, nombre corto, país, tipo, temporadas anteriores que se guardan, liga]
// tipo: league = liga, cup = copa, europe = competición europea
// liga (opcional): solo se guardan los partidos en los que juega algún equipo de esa liga en esa temporada
//
// Solo están las competiciones en las que ESPN tiene todos los datos que usa la web: resultado, córners,
// faltas, tiros, tiros a puerta y tarjetas de cada partido, estadísticas de los jugadores y córners,
// faltas y tiros por partes (jugada a jugada) en la gran mayoría de partidos de la temporada actual.
// Comprobado en diciembre de 2026. Se dejaron fuera por faltarles datos: las segundas divisiones salvo
// la Championship, la Süper Lig, la FA Cup, la DFB-Pokal, las supercopas de Inglaterra, Alemania y
// Francia, la Coupe de France, la Taça de Portugal y las ligas de Bélgica, Escocia, Austria, Grecia,
// Dinamarca, Suecia y Noruega.
// Excepciones:
// - Copa del Rey: solo los partidos con algún equipo de LaLiga (en ellos ESPN tiene los datos por partes
//   en el 98 % de esta temporada; en los partidos entre equipos de categorías inferiores, casi nunca).
// - Supercopa de España: ESPN tiene resultado, córners, faltas, tiros, tarjetas y jugadores de todos sus
//   partidos, pero no la jugada a jugada, así que no hay córners, faltas ni tiros por partes. Se incluye
//   porque se pidió expresamente; al comparar, la web usa también los partidos de las demás competiciones.
// - Supercoppa Italiana: igual que la Supercopa de España (todos los datos del partido, sin jugada a jugada
//   desde la edición de 2024-25). También se incluye porque se pidió expresamente.
const COMPS = [
  ['esp.1', 'LaLiga EA Sports', 'LaLiga', 'es', 'league', 5],
  ['esp.copa_del_rey', 'Copa del Rey', 'Copa del Rey', 'es', 'cup', 5, 'esp.1'],
  ['esp.super_cup', 'Supercopa de España', 'Supercopa', 'es', 'cup', 5],
  ['eng.1', 'Premier League', 'Premier League', 'en', 'league', 5],
  ['eng.2', 'EFL Championship', 'Championship', 'en', 'league', 5],
  ['eng.league_cup', 'Carabao Cup (Copa de la Liga)', 'Carabao Cup', 'en', 'cup', 5],
  ['ger.1', 'Bundesliga', 'Bundesliga', 'de', 'league', 5],
  ['ita.1', 'Serie A', 'Serie A', 'it', 'league', 5],
  ['ita.coppa_italia', 'Coppa Italia', 'Coppa Italia', 'it', 'cup', 5],
  ['ita.super_cup', 'Supercoppa Italiana', 'Supercoppa', 'it', 'cup', 5],
  ['fra.1', 'Ligue 1', 'Ligue 1', 'fr', 'league', 5],
  ['por.1', 'Liga Portugal', 'Liga Portugal', 'pt', 'league', 5],
  ['ned.1', 'Eredivisie', 'Eredivisie', 'nl', 'league', 5],
  ['uefa.champions', 'UEFA Champions League', 'Champions League', 'eu', 'europe', 5],
  ['uefa.europa', 'UEFA Europa League', 'Europa League', 'eu', 'europe', 5],
  ['uefa.europa.conf', 'UEFA Conference League', 'Conference League', 'eu', 'europe', 5],
];
const OUT = path.join(__dirname, 'data');
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (futbol-5-ligas)', 'Accept': 'application/json' };
const NEXT_DAYS = 60, NEXT_MAX = 40; // próximos partidos que se guardan
const VERSION = 2; // si cambia, se vuelven a procesar todos los partidos (conservando los datos por partes)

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
const num = v => { const n = Number(v); return v !== '' && v != null && Number.isFinite(n) ? n : null; };
const isDone = ev => !!(ev.competitions?.[0]?.status?.type ?? ev.status?.type ?? {}).completed;

// "45'+2'" -> parte 1, "90'+5'" -> parte 2, "61'" -> parte 2, "105'" -> prórroga (3)
function half(clock) {
  const m = /^(\d+)/.exec(clock ?? '');
  if (!m) return 2;
  const v = Number(m[1]);
  return v <= 45 ? 1 : v <= 90 ? 2 : 3;
}
const cleanMin = c => String(c ?? '').replace(/'/g, '').trim();

// equipo aún por decidir en una eliminatoria ("TBD Home", "TBD Away")
const isTBD = t => !t || /^TBD\b/i.test(t.n ?? '') || t.a === 'TBD';

function teamInfo(t) {
  return {
    n: t.displayName ?? t.name ?? '', s: t.shortDisplayName ?? t.displayName ?? '',
    a: t.abbreviation ?? '', c: t.color ? '#' + t.color : '', c2: t.alternateColor ? '#' + t.alternateColor : '',
    logo: t.logo ?? t.logos?.[0]?.href ?? '',
  };
}
// ronda: en las ligas solo se guarda si no es la fase regular (play-offs de ascenso, etc.)
function roundOf(ev, type) {
  const slug = ev.season?.slug ?? '';
  if (type !== 'league') return slug || undefined;
  return /promotion|relegation|playoff|play-off|semifinal|final/.test(slug) ? slug : undefined;
}

// ESPN pone 0 en todo (córners, faltas, tiros y posesión) cuando no tiene las estadísticas de un partido: se guardan
// como que faltan (null), porque un partido sin faltas ni tiros no existe
function clearNoStats(m) {
  if (![m.hs, m.as].every(s => s && !s.f && !s.sh && !s.pos)) return false;
  for (const s of [m.hs, m.as]) for (const k in s) s[k] = null;
  return true;
}
// Un partido del scoreboard -> registro compacto
function parseEvent(ev, type, teams) {
  const c = ev.competitions?.[0];
  if (!c || !isDone(ev)) return null;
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
  if (hg == null || ag == null) return null;
  // eventos: [lado, tipo, parte, minuto]  tipo: G gol, P penalti, O en propia, Y amarilla, R roja
  // (M, penalti fallado o parado, sale del resumen del partido: ver missedPens)
  // parte: 1, 2 o 3 (prórroga)
  const ev2 = [];
  for (const d of c.details ?? []) {
    const side = String(d.team?.id) === String(H.team.id) ? 'h' : String(d.team?.id) === String(A.team.id) ? 'a' : null;
    if (!side || d.shootout) continue; // la tanda de penaltis no cuenta
    const clock = d.clock?.displayValue;
    if (d.scoringPlay) ev2.push([side, d.ownGoal ? 'O' : d.penaltyKick ? 'P' : 'G', half(clock), cleanMin(clock)]);
    // tarjetas: solo las de jugadores (ESPN incluye también las de entrenadores y banquillo, sin jugador;
    // la ficha oficial del partido y las casas de apuestas no las cuentan)
    else if ((d.redCard || d.yellowCard) && !(d.athletesInvolved ?? []).length) continue;
    else if (d.redCard) ev2.push([side, 'R', half(clock), cleanMin(clock)]);
    else if (d.yellowCard) ev2.push([side, 'Y', half(clock), cleanMin(clock)]);
  }
  // En algunos partidos ESPN asigna el gol en propia puerta al equipo que lo marca: se corrige
  // comprobando que el número de goles por lado coincide con el marcador.
  const goals = s => ev2.filter(e => e[0] === s && 'GPO'.includes(e[1])).length;
  if ((goals('h') !== hg || goals('a') !== ag) && ev2.some(e => e[1] === 'O')) {
    for (const e of ev2) if (e[1] === 'O') e[0] = e[0] === 'h' ? 'a' : 'h';
  }
  const m = { id: String(ev.id), d: ev.date, s: ev.season?.year, h: String(H.team.id), a: String(A.team.id), hg, ag, hs: st(H), as: st(A), ev: ev2 };
  clearNoStats(m);
  const r = roundOf(ev, type);
  if (r) m.r = r;
  if ((c.status?.period ?? 2) > 2) m.et = 1; // hubo prórroga
  const so = [H, A].map(x => num(x.shootoutScore));
  if (so[0] != null && so[1] != null && so[0] + so[1] > 0) m.pen = so; // tanda de penaltis
  return m;
}

// Penaltis fallados o parados de un partido: el marcador solo trae los que acaban en gol, el resumen del
// partido (keyEvents) trae todos: fallados, parados y al palo. La tanda final no cuenta. null = el resumen no
// tiene esa lista. m.pk: PK_V = revisado con esta versión; 0 = el resumen no tiene la lista (no se vuelve a pedir).
const PK_V = 2, PEN_TYPES = new Set();
function missedPens(sum, m) {
  const K = sum?.keyEvents;
  if (!Array.isArray(K) || !K.length) return null;
  const out = [];
  for (const k of K) {
    const t = k.type?.type ?? '';
    if (/penal/i.test(t)) PEN_TYPES.add(t);
    if (!/^penalty---(missed|saved|hit-woodwork)/.test(t) || k.shootout || (k.period?.number ?? 0) >= 5) continue;
    const tid = String(k.team?.id ?? ''), side = tid === m.h ? 'h' : tid === m.a ? 'a' : null;
    if (!side) continue;
    const clock = k.clock?.displayValue, pn = k.period?.number;
    out.push([side, 'M', pn === 1 || pn === 2 ? pn : pn >= 3 ? 3 : half(clock), cleanMin(clock)]);
  }
  return out;
}
const evAt = e => e[2] * 1000 + (parseInt(e[3], 10) || 0) + (Number(String(e[3]).split('+')[1]) || 0) / 100;

const ROSTER_POS = { G: 'POR', D: 'DEF', M: 'MED', F: 'DEL' };
const POS = p => {
  const a = String(p ?? '').toUpperCase();
  if (!a || a === 'SUB') return '';
  if (a === 'G' || a === 'GK') return 'POR';
  if (a === 'D' || a.startsWith('CD') || /^(L|R)?B$|WB/.test(a)) return 'DEF';
  if (a.includes('M')) return 'MED';
  return 'DEL';
};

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
      // [id, titular, goles, asistencias, tiros, tiros a puerta, faltas, amarillas, rojas, minutos, faltas recibidas]
      // (faltas recibidas: null si ESPN no las da)
      out[side].push([id, p.starter ? 1 : 0, s.totalGoals || 0, s.goalAssists || 0, s.totalShots || 0, s.shotsOnTarget || 0, s.foulsCommitted || 0, s.yellowCards || 0, s.redCards || 0, minutes(p),
        'foulsSuffered' in s ? s.foulsSuffered : null]);
    }
  }
  if (!out.h?.length || !out.a?.length) return null;
  // si ESPN pone 0 faltas recibidas a todos en un partido con faltas, es que no las tiene
  const all = [...out.h, ...out.a];
  if (!all.some(l => l[10] > 0) && all.some(l => l[6] > 0)) for (const l of all) l[10] = null;
  return out;
}

// Córners, faltas y tiros de la 1ª parte a partir de las jugadas (play-by-play) del partido.
// En los partidos con prórroga guarda también los de los 90 minutos (c90, f90, sot90, sh90).
// Devuelve false si no se pudo descargar (se reintenta otro día).
async function halfStats(lg, m) {
  let items = [];
  for (let p = 1; p <= 5; p++) {
    const j = await get(`https://sports.core.api.espn.com/v2/sports/soccer/leagues/${lg}/events/${m.id}/competitions/${m.id}/plays?limit=1000&page=${p}`);
    if (!j) { if (p === 1) return true; break; } // sin jugadas para este partido
    items = items.concat(j.items ?? []);
    if (p >= (j.pageCount ?? 1)) break;
  }
  if (items.length < 400) return true; // sin jugadas detalladas para este partido
  const z = () => ({ c: [0, 0, 0], f: [0, 0, 0], sot: [0, 0, 0], sh: [0, 0, 0] });
  const o = { h: z(), a: z() };
  for (const it of items) {
    const tid = /teams\/(\d+)/.exec(it.team?.$ref ?? '')?.[1];
    const s = tid === m.h ? 'h' : tid === m.a ? 'a' : null;
    if (!s) continue;
    const per = it.period?.number;
    if (!(per >= 1 && per <= 4)) continue; // 3 y 4 = prórroga; 5 = tanda de penaltis (no cuenta)
    const t = it.type?.type ?? '', p = Math.min(per, 3) - 1;
    const goal = !!it.scoringPlay && !/own/i.test(t);
    if (t === 'corner-awarded') o[s].c[p]++;
    if (t === 'foul' || t === 'handball') o[s].f[p]++;
    if (t === 'shot-on-target' || goal) o[s].sot[p]++;
    if (goal || t.startsWith('shot-')) o[s].sh[p]++;
  }
  for (const s of ['h', 'a']) for (const k of ['c', 'f', 'sot', 'sh']) {
    const box = m[s + 's'][k], [a, b, x] = o[s][k];
    if (box == null || a + b + x !== box) continue; // las jugadas no cuadran con el total oficial
    m[s + 's'][k + '1'] = a;
    if (m.et) m[s + 's'][k + '90'] = a + b;
  }
  return true;
}

// Clasificación oficial: [{ name, rows: [[equipo, pos, PJ, V, E, D, GF, GC, Pts, zona, color, sanción]] }]
async function standings(id, season) {
  const j = await get(`https://site.web.api.espn.com/apis/v2/sports/soccer/${id}/standings?season=${season}`);
  const groups = (j?.children ?? []).map(ch => ({
    name: ch.name ?? '',
    rows: (ch.standings?.entries ?? []).map(e => {
      const s = Object.fromEntries((e.stats ?? []).map(x => [x.name, x.value]));
      return [String(e.team?.id), s.rank ?? 0, s.gamesPlayed ?? 0, s.wins ?? 0, s.ties ?? 0, s.losses ?? 0, s.pointsFor ?? 0, s.pointsAgainst ?? 0, s.points ?? 0,
        e.note?.description ?? '', e.note?.color ?? '', s.deductions ?? 0];
    }).sort((a, b) => a[1] - b[1]),
  })).filter(g => g.rows.length);
  return groups.length ? groups : null;
}

const rosterCache = new Map();
function roster(lg, teamId) {
  if (!rosterCache.has(teamId)) rosterCache.set(teamId, get(`${BASE}/${lg}/teams/${teamId}/roster`));
  return rosterCache.get(teamId);
}

// equipos de una liga por temporada (para el filtro "liga" de COMPS)
function leagueTeams(lg) {
  const d = read(`${lg}.json`);
  if (!d) throw new Error(`falta data/${lg}.json`);
  const by = {};
  for (const m of d.matches) { const s = by[m.s] ??= new Set(); s.add(m.h); s.add(m.a); }
  const cur = by[d.season] ??= new Set();
  for (const t of d.current) cur.add(t);
  return { by, season: d.season };
}

// Jornadas a partir de las fechas: ESPN no da el número de jornada, así que se calcula.
// En una liga cada equipo juega una vez por jornada. fx: [{id, t (ms), h, a}] de la temporada entera.
// Devuelve { j: Map id -> jornada, loose, unknown } o { err } si el resultado no cuadra (entonces no se numera).
// Comprobado con aplazamientos reales: Valencia-Real Madrid 24/25 (jornada 12, jugado el 3-1-2025),
// Barcelona-Osasuna 24/25 (jornada 27, jugado el 27-3-2025), Everton-Liverpool 24/25 (jornada 15).
function matchdays(fx, rounds) {
  const teams = [...new Set(fx.flatMap(f => [f.h, f.a]))], N = teams.length, per = N / 2;
  if (N % 2 || fx.length !== rounds * per) return { err: `partidos ${fx.length} ≠ ${rounds}×${per}` };
  const byTeam = new Map(teams.map(t => [t, []]));
  for (const f of fx) { byTeam.get(f.h).push(f); byTeam.get(f.a).push(f); }
  for (const l of byTeam.values()) { if (l.length !== rounds) return { err: 'un equipo no tiene todos los partidos' }; l.sort((x, y) => x.t - y.t); }
  // 1) fecha central de cada jornada: mediana del k-ésimo partido de cada equipo
  //    (el centro es el de la ventana de 3 días con más partidos k-ésimos, no la media: si media jornada
  //    se aplaza, la media se iría a otra fecha)
  const DAY = 864e5, med = a => { a = [...a].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
  const dense = a => { a = [...a].sort((x, y) => x - y); let bi = 0, bn = 0; for (let i = 0, j = 0; i < a.length; i++) { while (a[i] - a[j] > 3 * DAY) j++; if (i - j + 1 > bn) { bn = i - j + 1; bi = j; } } return med(a.slice(bi, bi + bn)); };
  let ctr = Array.from({ length: rounds }, (_, k) => dense(teams.map(t => byTeam.get(t)[k].t)));
  // 2) cada partido a la jornada más cercana si está claramente en su ventana (dos pasadas: la segunda
  //    con los centros recalculados con los partidos ya colocados)
  const near = f => { let b = 0; for (let k = 1; k < rounds; k++) if (Math.abs(f.t - ctr[k]) < Math.abs(f.t - ctr[b])) b = k; return b; };
  let R, loose;
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 1; k < rounds; k++) if (ctr[k] <= ctr[k - 1]) return { err: 'fechas centrales desordenadas' };
    R = Array.from({ length: rounds }, () => []); loose = [];
    for (const f of fx) { const k = near(f); if (Math.abs(f.t - ctr[k]) <= 3.5 * DAY) R[k].push(f); else loose.push(f); }
    if (pass === 0) ctr = R.map((l, k) => l.length >= per / 2 ? dense(l.map(f => f.t)) : ctr[k]);
  }
  // equipos repetidos en una jornada: se queda el partido más cercano a la fecha central
  for (let k = 0; k < rounds; k++) {
    const seen = new Map();
    for (const f of [...R[k]].sort((x, y) => Math.abs(x.t - ctr[k]) - Math.abs(y.t - ctr[k]))) {
      if (seen.has(f.h) || seen.has(f.a)) { R[k].splice(R[k].indexOf(f), 1); loose.push(f); }
      else { seen.set(f.h, f); seen.set(f.a, f); }
    }
  }
  // 3) partidos sueltos: búsqueda exacta (cada uno en una jornada a la que le falten sus dos equipos)
  const has = R.map(l => new Set(l.flatMap(f => [f.h, f.a])));
  const cand = loose.map(f => [...Array(rounds).keys()].filter(k => !has[k].has(f.h) && !has[k].has(f.a)));
  const order = [...loose.keys()].sort((x, y) => cand[x].length - cand[y].length);
  const MAXS = 500, sols = [], pick = new Array(loose.length);
  (function go(i) {
    if (sols.length >= MAXS) return;
    if (i === order.length) { sols.push([...pick]); return; }
    const x = order[i], f = loose[x];
    for (const k of cand[x]) {
      if (has[k].has(f.h) || has[k].has(f.a)) continue;
      has[k].add(f.h).add(f.a); pick[x] = k; go(i + 1); has[k].delete(f.h); has[k].delete(f.a);
    }
  })(0);
  if (!sols.length) return { err: `sin solución (${loose.length} partidos sueltos)` };
  // Desempate por vueltas: si en esta liga cada pareja se enfrenta una vez en cada mitad de la temporada
  // (se comprueba con los partidos ya colocados), se descartan las soluciones que no lo cumplen.
  if (sols.length > 1 && rounds % 2 === 0) {
    const half = rounds / 2, key = f => f.h < f.a ? f.h + '|' + f.a : f.a + '|' + f.h;
    const fixed = new Map(); R.forEach((l, k) => l.forEach(f => fixed.set(f.id, k)));
    const pairs = new Map(); for (const f of fx) (pairs.get(key(f)) ?? pairs.set(key(f), []).get(key(f))).push(f);
    const both = [...pairs.values()].filter(p => p.length === 2 && p.every(f => fixed.has(f.id)));
    const okFix = both.length >= pairs.size * 0.8 && both.every(([x, y]) => (fixed.get(x.id) < half) !== (fixed.get(y.id) < half));
    if (okFix) {
      const okSol = z => { const r = new Map(fixed); loose.forEach((f, x) => r.set(f.id, z[x])); return [...pairs.values()].every(p => p.length !== 2 || (r.get(p[0].id) < half) !== (r.get(p[1].id) < half)); };
      const keep = sols.filter(okSol);
      if (keep.length && sols.length < MAXS) sols.splice(0, sols.length, ...keep);
    }
  }
  // Desempate por cercanía: si una solución deja los partidos sueltos claramente más cerca de las fechas
  // de sus jornadas (al menos 7 días en total), se usa esa.
  if (sols.length > 1 && sols.length < MAXS) {
    const cost = z => loose.reduce((a, f, x) => a + Math.abs(f.t - ctr[z[x]]), 0);
    const c = sols.map(cost), best = c.indexOf(Math.min(...c));
    if (c.every((v, i) => i === best || v - c[best] >= 7 * DAY)) sols.splice(0, sols.length, sols[best]);
  }
  const j = new Map();
  R.forEach((l, k) => l.forEach(f => j.set(f.id, k + 1)));
  if (sols.length === 1) loose.forEach((f, x) => j.set(f.id, sols[0][x] + 1));
  else { // varias soluciones: solo se numeran los partidos que van a la misma jornada en todas
    let un = 0;
    loose.forEach((f, x) => { if (sols.length < MAXS && sols.every(z => z[x] === sols[0][x])) j.set(f.id, sols[0][x] + 1); else un++; });
    return { j, loose: loose.length, unknown: un, ctr };
  }
  // 4) comprobación final
  const cnt = Array(rounds).fill(0), seen = Array.from({ length: rounds }, () => new Set());
  for (const f of fx) { const k = j.get(f.id) - 1; cnt[k]++; if (seen[k].has(f.h) || seen[k].has(f.a)) return { err: 'equipo repetido' }; seen[k].add(f.h).add(f.a); }
  if (cnt.some(c => c !== per)) return { err: 'jornada incompleta' };
  return { j, loose: loose.length, unknown: 0, ctr };
}

/* ---------- Calendario de la temporada ---------- */
// Partido del calendario (jugado o pendiente), en formato compacto:
// i id, d fecha, h/a equipos, g goles, p penaltis, x estado especial, k fase o ronda, j jornada, tv 0 = hora sin confirmar
function fixtureOf(e, type) {
  const c = e.competitions?.[0], st = c?.status?.type ?? {};
  const H = c?.competitors?.find(x => x.homeAway === 'home'), A = c?.competitors?.find(x => x.homeAway === 'away');
  if (!H?.team?.id || !A?.team?.id) return null;
  const f = { i: String(e.id), d: e.date, h: String(H.team.id), a: String(A.team.id) };
  const name = st.name ?? '';
  if (st.completed) {
    f.g = [+H.score || 0, +A.score || 0];
    if (H.shootoutScore != null && A.shootoutScore != null) { f.p = [+H.shootoutScore, +A.shootoutScore]; f.x = 'pen'; }
    else if (/AET/.test(name) || (c.status?.period ?? 0) > 2) f.x = 'et';
  } else if (/POSTPONED/.test(name)) f.x = 'pp';
  else if (/CANCEL/.test(name)) f.x = 'cn';
  else if (/ABANDON/.test(name)) f.x = 'ab';
  else if (/SUSPEND/.test(name)) f.x = 'su';
  else if (st.state === 'in') f.x = 'in';
  if (c.timeValid === false) f.tv = 0;
  const r = roundOf(e, type);
  if (r) f.k = r;
  return f;
}

// Fases de copas y competiciones europeas según el calendario de ESPN: [{k, b, e, f, t}]
// k nombre (como las rondas de los partidos), b/e intervalo de ESPN, f/t fechas que da ESPN para la fase
// ("Feb 15-Mar 7"); si son más de 45 días es un hueco genérico y no se guardan.
const MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
function stagesOf(sb) {
  const entries = sb?.leagues?.[0]?.calendar?.[0]?.entries;
  if (!Array.isArray(entries) || !entries.length) return null;
  return entries.map(x => {
    const o = { k: String(x.label ?? '').toLowerCase().replace(/^rd of/, 'round of').trim().replace(/\s+/g, '-'), b: x.startDate, e: x.endDate };
    const m = /^([A-Z][a-z]{2}) (\d{1,2})(?:-(?:([A-Z][a-z]{2}) )?(\d{1,2}))?$/.exec(String(x.detail ?? '').trim());
    const b = Date.parse(x.startDate);
    if (m && MON[m[1]] != null && b) {
      const at = (mo, d) => { let y = new Date(b).getUTCFullYear(), t = Date.UTC(y, mo, d); if (t < b - 31 * 864e5) t = Date.UTC(y + 1, mo, d); return t; };
      const f = at(MON[m[1]], +m[2]), t = m[4] ? at(m[3] ? MON[m[3]] : MON[m[1]], +m[4]) : f;
      if (t >= f && t - f <= 45 * 864e5) { o.f = new Date(f).toISOString().slice(0, 10); o.t = new Date(t).toISOString().slice(0, 10); }
    }
    return o;
  });
}

// Calendario completo de la temporada actual con jornadas (ligas y fase liga europea) o fases (copas)
function buildCal(id, type, season, fxMap, st) {
  const fx = [...fxMap.values()].sort((a, b) => a.d.localeCompare(b.d) || a.i.localeCompare(b.i));
  for (const f of fx) delete f.j;
  if (st) for (const f of fx) { // fase de cada partido: por su nombre o, si no coincide, por su fecha
    if (f.k && st.some(x => x.k === f.k)) continue;
    const t = Date.parse(f.d), x = st.find(x => Date.parse(x.b) <= t && t < Date.parse(x.e));
    if (x) f.k = x.k;
  }
  // jornadas: liga regular (sin play-offs) o fase liga de las competiciones europeas
  const reg = fx.filter(f => f.x !== 'cn' && (type === 'europe' ? f.k === 'league-phase' : type === 'league' && !f.k));
  let jx = null;
  if (reg.length) {
    const N = new Set(reg.flatMap(f => [f.h, f.a])).size, rounds = reg.length * 2 / N;
    const res = Number.isInteger(rounds) ? matchdays(reg.map(f => ({ id: f.i, t: Date.parse(f.d), h: f.h, a: f.a })), rounds) : { err: 'número de partidos irregular' };
    if (res.err) { jx = res.err; console.error(`  ${id}: no se pueden calcular las jornadas (${res.err}); el calendario se agrupa por semanas`); }
    else {
      jx = 'ok';
      for (const f of reg) { const j = res.j.get(f.i); if (j) f.j = j; }
      if (res.unknown) console.error(`  ${id}: ${res.unknown} partidos sin jornada segura`);
    }
  }
  return { s: season, st: st ?? null, jx, fx };
}

async function updateComp([id, name, short, country, type, past, lg]) {
  const t0 = Date.now(), r0 = requests;
  const prev = read(`${id}.json`) ?? {};
  const have = new Map((prev.matches ?? []).map(m => [m.id, m]));
  for (const m of have.values()) clearNoStats(m);
  const teams = prev.teams ?? {};
  const fresh = prev.v !== VERSION; // formato anterior: se vuelve a procesar todo
  const years = new Set(fresh ? [] : prev.years ?? []);

  const head = await get(`${BASE}/${id}/scoreboard`);
  const sea = head?.leagues?.[0]?.season;
  if (!sea?.year) throw new Error('sin temporada');
  const season = sea.year, seasonName = sea.displayName ?? String(season);
  const first = season - past, nowY = new Date().getUTCFullYear();
  const now = Date.now(), until = now + NEXT_DAYS * 864e5;
  const cur = new Set(), next = [];
  // calendario: se parte del guardado (los años cerrados no se vuelven a pedir) si es de esta temporada
  const sameCal = prev.cal?.s === season;
  const calFx = new Map(sameCal ? prev.cal.fx.map(f => [f.i, f]) : []);

  for (let y = first; y <= Math.max(season + 1, nowY); y++) {
    if (years.has(y) && (sameCal || y < season)) continue;
    const sb = await get(`${BASE}/${id}/scoreboard?dates=${y}&limit=1000`);
    if (!sb) continue;
    for (const e of sb.events ?? []) {
      const sy = e.season?.year;
      if (sy == null || sy < first) continue;
      const comp = e.competitions?.[0];
      if (sy === season) for (const x of comp?.competitors ?? []) { cur.add(String(x.team.id)); if (!teams[x.team.id]) teams[x.team.id] = teamInfo(x.team); }
      if (sy === season) { const f = fixtureOf(e, type); if (f) calFx.set(f.i, f); else calFx.delete(String(e.id)); }
      if (isDone(e)) {
        const old = have.get(String(e.id));
        if (old && !fresh) { const r = roundOf(e, type); if (r && !old.r) old.r = r; continue; }
        const m = parseEvent(e, type, teams);
        if (m && old) { // se conservan los datos sacados de las jugadas
          if (old.hp) m.hp = old.hp;
          if (old.pk != null) { m.pk = old.pk; m.ev = m.ev.concat((old.ev ?? []).filter(e => e[1] === 'M')).sort((a, b) => evAt(a) - evAt(b)); }
          for (const k of ['hs', 'as']) for (const [x, v] of Object.entries(old[k])) if (/(1|90)$/.test(x)) m[k][x] = v;
        }
        if (m) have.set(m.id, m);
      } else if (comp?.status?.type?.state === 'pre') {
        const t = Date.parse(e.date);
        const H = comp.competitors?.find(x => x.homeAway === 'home'), A = comp.competitors?.find(x => x.homeAway === 'away');
        if (H && A && t >= now - 3 * 3600e3 && t <= until) {
          const n = { id: String(e.id), d: e.date, h: String(H.team.id), a: String(A.team.id) };
          if (comp.timeValid === false) n.tv = 0; // ESPN aún no ha fijado día y hora: la fecha es aproximada
          const r = roundOf(e, type); if (r) n.r = r;
          next.push(n);
        }
      }
    }
    if (y < nowY) years.add(y);
  }
  // Calidad: grupos (temporada, o temporada y ronda en las copas) con estadísticas en menos de la mitad
  // de los partidos se descartan. La temporada en curso de una liga nunca se descarta.
  const full = m => ['c', 'f', 'sot', 'sh'].every(k => m.hs[k] != null && m.as[k] != null);
  const gkey = m => type === 'cup' ? m.s + '|' + (m.r ?? '') : String(m.s);
  const grp = {};
  const LT = lg ? leagueTeams(lg) : null;
  const inLg = (s, t) => (LT.by[s] ?? LT.by[LT.season]).has(t);
  const rel = (m, s) => !LT || inLg(s, m.h) || inLg(s, m.a);
  const all = [...have.values()].filter(m => m.s >= first && rel(m, m.s));
  if (LT) { const out = [...have.values()].filter(m => m.s >= first).length - all.length; if (out) console.error(`  ${id}: ${out} partidos sin equipos de ${lg} no se guardan`); }
  for (let i = next.length - 1; i >= 0; i--) if (!rel(next[i], season) || isTBD(teams[next[i].h]) || isTBD(teams[next[i].a])) next.splice(i, 1);
  for (const m of all) { const g = grp[gkey(m)] ??= [0, 0]; g[0]++; if (full(m)) g[1]++; }
  const keep = m => (type !== 'cup' && m.s === season) || grp[gkey(m)][1] * 2 >= grp[gkey(m)][0];
  const matches = all.filter(keep).sort((a, b) => a.d.localeCompare(b.d));
  const dropped = Object.entries(grp).filter(([k, g]) => g[1] * 2 < g[0] && !(type !== 'cup' && k === String(season)));
  if (dropped.length) console.error(`  ${id}: descartados por falta de estadísticas: ${dropped.map(([k, g]) => `${k} (${g[1]}/${g[0]})`).join(', ')}`);
  const kept = new Set(matches.map(m => m.id));
  // hp: 1 = jugadas ya revisadas; 2 = revisadas también para la prórroga
  // jugadores: solo temporada actual
  let pf = read(`${id}-players.json`) ?? {};
  if (pf.v !== 3) pf = {}; // formato anterior: se vuelve a descargar
  const info = pf.info ?? {};
  const lines = pf.matches ?? {};
  // Resumen de cada partido: penaltis fallados (una vez por partido, ver missedPens) y, en la temporada
  // actual, estadísticas de los jugadores.
  // lines: null = ESPN no tiene alineaciones de ese partido (pasa en las primeras rondas de copa): no se vuelve a pedir
  const old = Date.now() - 3 * 864e5, newLines = [];
  const pkOld = m => m.pk == null || (m.pk > 0 && m.pk < PK_V);
  // líneas de antes de guardar las faltas recibidas: se vuelven a pedir (una vez)
  const oldLine = l => !!l && [...(l.h ?? []), ...(l.a ?? [])].some(r => r.length < 11);
  const needLine = m => m.s === season && (!(m.id in lines) || oldLine(lines[m.id]));
  const sums = matches.filter(m => pkOld(m) || needLine(m));
  await pool(sums, 8, async m => {
    const sum = await get(`${BASE}/${id}/summary?event=${m.id}`);
    if (!sum) return; // fallo de red: se reintenta otro día
    if (pkOld(m)) {
      const mp = missedPens(sum, m);
      if (mp) { m.pk = PK_V; m.ev = m.ev.filter(e => e[1] !== 'M').concat(mp).sort((a, b) => evAt(a) - evAt(b)); } else if (Date.parse(m.d) < old) m.pk = 0;
    }
    if (needLine(m)) {
      const had = m.id in lines, p = parsePlayers(sum, info);
      if (p) { lines[m.id] = p; if (!had) newLines.push(m); } else if (!had && Date.parse(m.d) < old) lines[m.id] = null;
    }
  });
  const noHalf = matches.filter(m => m.s === season && (!m.hp || (m.et && m.hp < 2)));
  await pool(noHalf, 8, async m => { if (await halfStats(id, m)) m.hp = m.et ? 2 : 1; });

  const table = type === 'cup' ? null : await standings(id, season);
  next.sort((a, b) => a.d.localeCompare(b.d)).splice(NEXT_MAX);
  // equipos de esta temporada: los de partidos guardados, próximos partidos y clasificación
  // (en las copas no entran los equipos de rondas descartadas)
  if (type === 'cup') cur.clear();
  for (const m of matches) if (m.s === season) { cur.add(m.h); cur.add(m.a); }
  for (const n of next) { cur.add(n.h); cur.add(n.a); }
  for (const g of table ?? []) for (const r of g.rows) cur.add(r[0]);
  for (const t of [...cur]) if (isTBD(teams[t])) cur.delete(t); // los "por decidir" solo están en el calendario
  const cal = buildCal(id, type, season, calFx, type === 'league' ? null : stagesOf(head));
  const used = new Set(cur);
  for (const m of matches) { used.add(m.h); used.add(m.a); }
  for (const f of cal.fx) { used.add(f.h); used.add(f.a); }
  const saveTeams = LT ? Object.fromEntries(Object.entries(teams).filter(([t]) => used.has(t))) : teams;
  const changed = writeIfChanged(`${id}.json`, {
    v: VERSION, league: id, name, short, country, type, season, seasonName, updated: new Date().toISOString(),
    current: [...cur].filter(t => teams[t]), teams: saveTeams, years: [...years].sort(), table, next, cal, matches,
  }, read(`${id}.json`)); // se relee: prev comparte los partidos que se acaban de completar

  for (const k of Object.keys(lines)) if (!kept.has(k) || have.get(k).s !== season) delete lines[k];
  // Plantilla oficial de cada equipo (todos los jugadores, hayan jugado o no) y, con ella, la posición
  // y el equipo actual de cada jugador. Se pide de nuevo cada semana, o antes si el equipo ha jugado
  // un partido nuevo o tiene jugadores sin posición.
  // sq[equipo] = { u: día, l: [[id, nombre, dorsal, posición, nacimiento]] }
  const sq = pf.sq ?? {};
  const day = new Date().toISOString().slice(0, 10), weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const need = new Set(newLines.flatMap(m => [m.h, m.a]));
  for (const i of Object.values(info)) if (!i[1] && i[3]) need.add(i[3]);
  for (const t of cur) if (!sq[t] || sq[t].u < weekAgo) need.add(t);
  const tids = [...need].filter(t => cur.has(t));
  const rs = await pool(tids, 8, t => roster(id, t));
  rs.forEach((r, i) => {
    const list = r?.athletes ?? [];
    for (const a of list) {
      const pid = String(a.id), pos = ROSTER_POS[a.position?.abbreviation];
      if (!info[pid]) continue;
      if (pos) info[pid][1] = pos;
      if (a.jersey) info[pid][2] = a.jersey;
      info[pid][3] = tids[i];
    }
    if (list.length) sq[tids[i]] = { u: day, l: list.filter(a => a.id && a.displayName).map(a =>
      [String(a.id), a.displayName, a.jersey ?? '', ROSTER_POS[a.position?.abbreviation] ?? '', (a.dateOfBirth ?? '').slice(0, 10)]) };
  });
  for (const t of Object.keys(sq)) if (!cur.has(t)) delete sq[t];
  writeIfChanged(`${id}-players.json`, { v: 3, league: id, season, info, sq, matches: lines }, read(`${id}-players.json`));

  const curM = matches.filter(m => m.s === season), hp = curM.filter(m => m.hs.c1 != null && m.as.c1 != null).length;
  console.error(`${name}: ${matches.length} partidos (${curM.length} esta temporada, ${curM.length ? Math.round(100 * hp / curM.length) : 0}% con córners por partes), ${next.length} próximos, ` +
    `${sums.length} resúmenes y ${noHalf.length} jugadas nuevas, ${requests - r0} peticiones, ${Math.round((Date.now() - t0) / 1000)} s${changed ? '' : ' (sin cambios)'}`);
}

// Catálogo de competiciones y equipos.
// teams: id del equipo -> [nombre, [competiciones de esta temporada], [otras competiciones con partidos guardados]]
// (las competiciones van como posición en la lista comps)
function buildIndex() {
  const comps = [], teams = {};
  for (const [id, name, short, country, type] of COMPS) {
    const d = read(`${id}.json`);
    if (!d) continue;
    const i = comps.length;
    // nx: fechas de los próximos partidos (para poner primero las competiciones que juegan antes)
    comps.push({ id, name, short, country, type, season: d.season, seasonName: d.seasonName, matches: d.matches.length, teams: d.current.length, nx: (d.next ?? []).slice(0, 10).map(n => n.d) });
    const seen = new Set(d.current);
    for (const m of d.matches) { seen.add(m.h); seen.add(m.a); }
    for (const t of seen) {
      if (!d.teams[t]) continue;
      const o = teams[t] ??= [d.teams[t].n, [], []];
      o[d.current.includes(t) ? 1 : 2].push(i);
    }
  }
  return { updated: new Date().toISOString(), comps, teams };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const args = process.argv.slice(2);
  const only = args.filter(a => !/^\d+$/.test(a) && !a.startsWith('--'));
  if (!args.includes('--index')) for (const c of COMPS) {
    if (only.length && !only.includes(c[0])) continue;
    try { await updateComp(c); }
    catch (e) { console.error('ERROR', c[0], e.message); process.exitCode = 1; }
  }
  write('index.json', buildIndex());
  console.error(`Total: ${requests} peticiones${PEN_TYPES.size ? ` · penaltis vistos: ${[...PEN_TYPES].join(', ')}` : ''}`);
})();
