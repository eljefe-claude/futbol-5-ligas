/* web.js — Golmetría con datos reales de ESPN.
   Arriba se elige país y, en el abanico, la competición. Secciones: Comparar, Clasificación (no en las copas),
   Calendario, Equipos y Jugadores (rutas #comparar, #clasificacion, #calendario, #equipo, #jugadores).
   Lee data/index.json (catálogo) y, cuando hacen falta, data/<competición>.json y data/<competición>-players.json,
   que genera update-data.cjs cada día. */
(() => {
'use strict';
const D = document, $ = s => D.querySelector(s), $$ = s => [...D.querySelectorAll(s)];
const app = $('#app'), dlg = $('#dlg'), tip = $('#tip');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
const f1 = v => v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = (k, n) => n ? Math.round(100 * k / n) : 0;
const lum = h => { if (!/^#[0-9a-f]{6}$/i.test(h)) return .2; const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const add = (a, b) => a == null || b == null ? null : a + b;
const plural = (n, a, b = a + 's') => `${n} ${n === 1 ? a : b}`;

/* ---------- Países ---------- */
const COUNTRIES = [['es', 'España'], ['en', 'Inglaterra'], ['de', 'Alemania'], ['it', 'Italia'], ['fr', 'Francia'], ['pt', 'Portugal'], ['nl', 'Países Bajos'], ['eu', 'Europa']];
const FLAG = {
  es: '<rect width="30" height="20" fill="#c60b1e"/><rect y="5" width="30" height="10" fill="#ffc400"/>',
  en: '<rect width="30" height="20" fill="#fff"/><rect x="12.5" width="5" height="20" fill="#ce1124"/><rect y="7.5" width="30" height="5" fill="#ce1124"/>',
  de: '<rect width="30" height="20" fill="#000"/><rect y="6.67" width="30" height="6.67" fill="#dd0000"/><rect y="13.33" width="30" height="6.67" fill="#ffce00"/>',
  it: '<rect width="30" height="20" fill="#fff"/><rect width="10" height="20" fill="#009246"/><rect x="20" width="10" height="20" fill="#ce2b37"/>',
  fr: '<rect width="30" height="20" fill="#fff"/><rect width="10" height="20" fill="#0055a4"/><rect x="20" width="10" height="20" fill="#ef4135"/>',
  pt: '<rect width="30" height="20" fill="#f00"/><rect width="12" height="20" fill="#060"/><circle cx="12" cy="10" r="4.4" fill="#fc0"/><circle cx="12" cy="10" r="2.7" fill="#f00"/><circle cx="12" cy="10" r="1.5" fill="#fff"/>',
  nl: '<rect width="30" height="20" fill="#fff"/><rect width="30" height="6.67" fill="#ae1c28"/><rect y="13.33" width="30" height="6.67" fill="#21468b"/>',
  eu: `<rect width="30" height="20" fill="#039"/>${Array.from({ length: 12 }, (_, k) => `<circle cx="${(15 + 6 * Math.cos(k * Math.PI / 6)).toFixed(2)}" cy="${(10 + 6 * Math.sin(k * Math.PI / 6)).toFixed(2)}" r="1" fill="#fc0"/>`).join('')}`,
  xx: '<rect width="30" height="20" fill="#2b6a88"/><circle cx="15" cy="10" r="6.6" fill="none" stroke="#fff" stroke-width="1.3"/><ellipse cx="15" cy="10" rx="2.8" ry="6.6" fill="none" stroke="#fff" stroke-width="1.1"/><path d="M8.4 10h13.2" stroke="#fff" stroke-width="1.1"/>',
};
const flag = (c, w = 24) => `<svg class="flag" width="${w}" height="${Math.round(w * 2 / 3)}" viewBox="0 0 30 20" aria-hidden="true">${FLAG[c] ?? FLAG.xx}</svg>`;

/* ---------- Rondas y zonas de la clasificación ---------- */
const ROUND = {
  'qualifying-round': 'Ronda previa', 'preliminary-round': 'Ronda preliminar',
  'first-round': '1ª ronda', 'second-round': '2ª ronda', 'third-round': '3ª ronda', 'fourth-round': '4ª ronda', 'fifth-round': '5ª ronda',
  '1st-round': '1ª ronda', '2nd-round': '2ª ronda', '3rd-round': '3ª ronda', '4th-round': '4ª ronda', '5th-round': '5ª ronda',
  'round-of-64': 'Treintaidosavos de final', 'round-of-32': 'Dieciseisavos de final', 'round-of-16': 'Octavos de final',
  quarterfinals: 'Cuartos de final', semifinals: 'Semifinales', final: 'Final', finals: 'Final',
  'league-phase': 'Fase liga', 'group-stage': 'Fase de grupos', 'knockout-round-playoffs': 'Play-off de eliminatorias',
  'promotion-preliminary-round': 'Play-off de ascenso · previa', 'promotion-quarterfinals': 'Play-off de ascenso · cuartos',
  'promotion-semifinals': 'Play-off de ascenso · semifinales', 'promotion-finals': 'Play-off de ascenso · final', 'promotion-final': 'Play-off de ascenso · final',
  'relegation-playoff': 'Play-off de descenso', 'relegation-finals': 'Play-off de descenso',
  'playoff-round': 'Segunda fase', 'final-passage': 'Segunda fase', 'european-competition-playoffs': 'Play-off europeo',
};
const roundName = r => !r ? 'Partidos' : ROUND[r] ?? (/^\d{4}-/.test(r) ? 'Final' : /conference/.test(r) ? 'Play-off europeo' : r.replace(/-+/g, ' ').replace(/^./, c => c.toUpperCase()));
const ZONE = {
  'champions league': 'Champions League', 'champions league qualifying': 'Previa de la Champions', 'europa league': 'Europa League',
  'europa league qualifying': 'Previa de la Europa League', 'conference league': 'Conference League', 'conference league qualifying': 'Previa de la Conference',
  relegation: 'Descenso', relegated: 'Descenso', 'relegation playoff': 'Play-off de descenso', 'relegation playoffs': 'Play-off de descenso',
  promotion: 'Ascenso', 'promotion playoff': 'Play-off de ascenso', 'promotion playoffs': 'Play-off de ascenso',
  'qualifies for round of 16': 'Octavos de final', 'knockout phase playoffs - seeded': 'Play-off, cabeza de serie',
  'knockout phase playoffs - unseeded': 'Play-off, sin cabeza de serie', eliminated: 'Eliminado',
  'championship playoffs': 'Play-off por el título', 'european playoffs': 'Play-off europeo',
};
const zone = s => ZONE[String(s).toLowerCase()] ?? s;
const GROUP = { 'league phase': 'Fase liga', 'first phase': 'Primera fase', 'regular season': 'Fase regular' };

/* ---------- Carga de datos ---------- */
let IDX = null, idxErr = null;
const COMP = {};               // competición -> entrada del catálogo
const CACHE = {};
const getJSON = f => CACHE[f] ??= fetch('data/' + f, { cache: 'no-cache' })
  .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
  .catch(e => { delete CACHE[f]; throw e; });
const C = {};        // competiciones ya preparadas
const LOADING = {}, FAILED = {};
const T = {};        // equipos (los mismos ids de ESPN en todas las competiciones)
const LINES = {};    // estadísticas de jugadores por partido
const INFO = {};     // jugador -> [nombre, posición, dorsal, equipo]
const ALLC = {};     // partidos de un equipo en todas las competiciones cargadas

getJSON('index.json').then(d => {
  IDX = d;
  for (const c of d.comps) COMP[c.id] = c;
  if (!COMP[S.lg]) S.lg = d.comps[0]?.id;
  renderNote(); render();
}).catch(e => { idxErr = e.message; render(); });

function loadComp(id) {
  if (C[id]) return Promise.resolve(C[id]);
  return LOADING[id] ??= Promise.all([getJSON(id + '.json'), getJSON(id + '-players.json').catch(() => null)])
    .then(([d, p]) => (C[id] = build(id, d, p)))
    .finally(() => { delete LOADING[id]; });
}

const hexc = s => { const m = /([0-9a-f]{6})$/i.exec(s ?? ''); return m ? '#' + m[1] : ''; };
function teamObj(id, t) {
  const c1 = hexc(t.c) || '#55625a';
  let c2 = hexc(t.c2);
  if (!c2 || c2.toLowerCase() === c1.toLowerCase()) c2 = lum(c1) > .4 ? '#1a1a1a' : '#ffffff';
  return { id, n: t.n, s: t.s || t.n, ab: t.a || t.n.slice(0, 3).toUpperCase(), c1, c2, tx: lum(c1) > .4 ? '#111' : '#fff', logo: t.logo || '' };
}

// partido de data/<competición>.json -> estructura de la interfaz
// ev: [lado, tipo, parte, minuto]  tipo G/P/O = gol (normal, penalti, en propia), Y amarilla, R roja; parte 3 = prórroga
// En los partidos con prórroga las estadísticas son las de los 90 minutos, como en las apuestas.
function conv(r, comp) {
  const ev = r.ev ?? [], et = !!r.et;
  const isG = e => 'GPO'.includes(e[1]), in90 = e => e[2] <= 2;
  const goalsOf = k => ev.filter(e => e[0] === k && isG(e));
  const ok = goalsOf('h').length === r.hg && goalsOf('a').length === r.ag; // minutos de los goles completos
  const side = k => {
    const s = r[k + 's'] ?? {}, mine = ev.filter(e => e[0] === k && in90(e)), ys = mine.filter(e => e[1] === 'Y');
    const v = key => (et ? s[key + '90'] : s[key]) ?? null;
    return {
      g: et && ok ? goalsOf(k).filter(in90).length : k === 'h' ? r.hg : r.ag, g1: ok ? goalsOf(k).filter(e => e[2] === 1).length : null,
      c: v('c'), c1: s.c1 ?? null, f: v('f'), f1: s.f1 ?? null, sot: v('sot'), sot1: s.sot1 ?? null, sh: v('sh'), sh1: s.sh1 ?? null,
      y: ys.length, y1: ys.filter(e => e[2] === 1).length, rd: mine.filter(e => e[1] === 'R').length,
    };
  };
  const st = { h: side('h'), a: side('a') };
  const fg = ok ? ev.find(e => isG(e) && in90(e)) : null;
  return { id: r.id, comp, h: r.h, a: r.a, dt: new Date(r.d), season: r.s, r: r.r, et, ft: [r.hg, r.ag], pen: r.pen, st,
    first: st.h.g + st.a.g === 0 ? null : fg ? (fg[0] === 'h' ? r.h : r.a) : undefined };
}
const per = (m, c) => {
  const hs = m.h === c, F = hs ? m.st.h : m.st.a, A = hs ? m.st.a : m.st.h;
  return { m, c, home: hs, opp: hs ? m.a : m.h, F, A, gf: F.g, ga: A.g, res: F.g > A.g ? 'V' : F.g < A.g ? 'D' : 'E' };
};

function build(id, d, p) {
  const meta = COMP[id] ?? { short: d.short ?? id, name: d.name ?? id, type: d.type ?? 'league', country: d.country ?? 'xx' };
  const L = { id, short: meta.short, name: meta.name, type: meta.type, country: meta.country, season: d.season,
    cal: !/^\d{4}-\d{2}/.test(d.seasonName ?? ''), updated: d.updated, hh: {} };
  for (const [tid, t] of Object.entries(d.teams)) if (!T[tid]) T[tid] = teamObj(tid, t);
  L.ms = d.matches.map(r => conv(r, id)).sort((a, b) => b.dt - a.dt);
  L.first = L.ms.reduce((a, m) => Math.min(a, m.season), L.season);
  L.cur = L.ms.filter(m => m.season === L.season);
  let cur = d.current.filter(t => T[t]);
  if (cur.length < 2 && L.ms.length) { const y = L.ms[0].season; cur = [...new Set(L.ms.filter(m => m.season === y).flatMap(m => [m.h, m.a]))]; }
  L.teams = cur.map(t => T[t]).sort((a, b) => a.n.localeCompare(b.n, 'es'));
  L.tm = {};
  for (const m of L.ms) { (L.tm[m.h] ??= []).push(per(m, m.h)); (L.tm[m.a] ??= []).push(per(m, m.a)); }
  L.next = (d.next ?? []).filter(n => T[n.h] && T[n.a]).map(n => ({ ...n, dt: new Date(n.d) }));
  // calendario completo de la temporada actual (jornadas o fases)
  L.sched = d.cal && d.cal.s === d.season ? { st: d.cal.st, jx: d.cal.jx, fx: d.cal.fx.map(f => ({ ...f, dt: new Date(f.d) })) } : null;
  L.groups = (d.table ?? []).map(g => ({ name: String(g.name ?? '').trim(), rows: g.rows.filter(r => T[r[0]]).map(r => ({
    T: T[r[0]], pos: r[1], pj: r[2], v: r[3], e: r[4], d: r[5], gf: r[6], gc: r[7], pts: r[8], note: r[9], col: hexc(r[10]), ded: r[11] })) })).filter(g => g.rows.length);
  // jugadores: info [nombre, posición, dorsal, equipo] y líneas por partido
  // línea: [id, titular, goles, asistencias, tiros, tiros a puerta, faltas, amarillas, rojas, minutos]
  L.info = p?.info ?? {};
  for (const [pid, i] of Object.entries(L.info)) if (!INFO[pid] || (!INFO[pid][1] && i[1])) INFO[pid] = i;
  for (const [mid, l] of Object.entries(p?.matches ?? {})) if (l) LINES[mid] = l;
  L.hasPlayers = L.cur.some(m => LINES[m.id]);
  for (const k in ALLC) delete ALLC[k];
  return L;
}

/* ---------- Cálculos ---------- */
const DEFAULT_SCOPE = { cup: 'all' };
const scopeOf = L => S.cs[L.id] ?? DEFAULT_SCOPE[L.type] ?? 'this';
const compIds = e => e.map(i => IDX.comps[i]?.id).filter(Boolean);
const teamComps = t => { const e = IDX?.teams[t]; return e ? compIds([...e[1], ...e[2]]) : []; };
const curComps = t => { const e = IDX?.teams[t]; return e ? compIds(e[1]).map(id => COMP[id]) : []; };
// partidos de un equipo en todas las competiciones cargadas, del más reciente al más antiguo
function allOf(t) {
  if (ALLC[t]) return ALLC[t];
  const out = [];
  for (const L of Object.values(C)) for (const x of L.tm[t] ?? []) out.push(x);
  return (ALLC[t] = out.sort((a, b) => b.m.dt - a.m.dt));
}
const isCur = m => m.season === C[m.comp]?.season;
const pick = (L, c, n, v, sc) => {
  let a = sc === 'all' ? allOf(c) : L.tm[c] ?? [];
  if (n === 0) a = a.filter(x => isCur(x.m));
  if (v === 'home') a = a.filter(x => x.home); else if (v === 'away') a = a.filter(x => !x.home);
  return n ? a.slice(0, n) : a;
};
function h2h(L, ca, cb, sc) {
  if (sc === 'all') return allOf(ca).filter(x => x.opp === cb);
  const k = ca < cb ? ca + '|' + cb : cb + '|' + ca;
  L.hh[k] ??= L.ms.filter(m => (m.h === ca && m.a === cb) || (m.h === cb && m.a === ca));
  return L.hh[k].map(m => per(m, ca));
}
// clasificación oficial de ESPN; si no la hay, calculada con los resultados de esta temporada
function table(L) {
  if (L.groups.length) return L.groups;
  const t = {};
  for (const x of L.teams) t[x.id] = { T: x, pj: 0, v: 0, e: 0, d: 0, gf: 0, gc: 0, pts: 0, note: '', col: '', ded: 0 };
  for (const m of L.cur) {
    const H = t[m.h], A = t[m.a]; if (!H || !A) continue;
    const gh = m.ft[0], ga = m.ft[1];
    H.pj++; A.pj++; H.gf += gh; H.gc += ga; A.gf += ga; A.gc += gh;
    if (gh > ga) { H.v++; A.d++; H.pts += 3; } else if (gh < ga) { A.v++; H.d++; A.pts += 3; } else { H.e++; A.e++; H.pts++; A.pts++; }
  }
  const rows = Object.values(t).sort((a, b) => b.pts - a.pts || (b.gf - b.gc) - (a.gf - a.gc) || b.gf - a.gf || a.T.n.localeCompare(b.T.n));
  rows.forEach((r, i) => { r.pos = i + 1; });
  return [{ name: '', rows, calc: true }];
}
const rowOf = (L, c) => { for (const g of table(L)) { const r = g.rows.find(x => x.T.id === c); if (r) return r; } return null; };
const pinfo = id => { const i = INFO[id] ?? ['?', '', '', '']; return { id, name: i[0], pos: i[1], num: i[2], t: i[3] }; };
function aggTeam(L, c, list) {
  const m = new Map();
  const get = id => { let o = m.get(id); if (!o) { o = { p: pinfo(id), pj: 0, tit: 0, min: 0, g: 0, as: 0, sh: 0, sot: 0, f: 0, y: 0, rd: 0 }; m.set(id, o); } return o; };
  for (const [id, i] of Object.entries(L.info)) if (i[3] === c) get(id);
  for (const x of list) {
    const ls = LINES[x.m.id]?.[x.home ? 'h' : 'a']; if (!ls) continue;
    for (const l of ls) { const o = get(l[0]); o.pj++; o.tit += l[1]; o.g += l[2]; o.as += l[3]; o.sh += l[4]; o.sot += l[5]; o.f += l[6]; o.y += l[7]; o.rd += l[8]; o.min += l[9] || 0; }
  }
  return [...m.values()];
}
const withLines = list => list.filter(x => LINES[x.m.id]).length;
function rounds(L, season) {
  const by = new Map();
  for (const m of L.ms) if (m.season === season) { const k = m.r || ''; if (!by.has(k)) by.set(k, []); by.get(k).push(m); }
  return [...by].map(([r, l]) => ({ r, l: l.sort((a, b) => a.dt - b.dt) })).sort((a, b) => b.l[0].dt - a.l[0].dt);
}
const winner = m => m.ft[0] > m.ft[1] ? m.h : m.ft[0] < m.ft[1] ? m.a : m.pen ? (m.pen[0] > m.pen[1] ? m.h : m.a) : null;

/* ---------- Estadísticas ---------- */
// valor de una estadística en el partido completo (ft), 1ª parte (1) o 2ª parte (2); null si ESPN no lo da
const V = (s, k, p) => { const t = s[k]; if (t == null) return null; if (p === 'ft') return t; const h = s[k + '1']; if (h == null) return null; return p === '1' ? h : t - h; };
const MET = [
  { k: 'gf', n: 'Goles marcados', f: (x, p) => V(x.F, 'g', p), th: [.5, 1.5, 2.5], th2: [.5, 1.5] },
  { k: 'ga', n: 'Goles recibidos', f: (x, p) => V(x.A, 'g', p), th: [.5, 1.5, 2.5], th2: [.5, 1.5] },
  { k: 'gt', n: 'Goles en el partido', tot: 1, f: (x, p) => add(V(x.F, 'g', p), V(x.A, 'g', p)), th: [1.5, 2.5, 3.5], th2: [.5, 1.5, 2.5] },
  { k: 'cf', n: 'Córners a favor', f: (x, p) => V(x.F, 'c', p), th: [3.5, 4.5, 5.5, 6.5], th2: [1.5, 2.5, 3.5] },
  { k: 'ca', n: 'Córners en contra', f: (x, p) => V(x.A, 'c', p), th: [3.5, 4.5, 5.5, 6.5], th2: [1.5, 2.5, 3.5] },
  { k: 'ct', n: 'Córners totales', tot: 1, f: (x, p) => add(V(x.F, 'c', p), V(x.A, 'c', p)), th: [7.5, 8.5, 9.5, 10.5, 11.5], th2: [3.5, 4.5, 5.5] },
  { k: 'yf', n: 'Tarjetas amarillas', f: (x, p) => V(x.F, 'y', p), th: [.5, 1.5, 2.5, 3.5], th2: [.5, 1.5] },
  { k: 'yt', n: 'Amarillas en el partido', tot: 1, f: (x, p) => add(V(x.F, 'y', p), V(x.A, 'y', p)), th: [2.5, 3.5, 4.5, 5.5], th2: [.5, 1.5, 2.5] },
  { k: 'ff', n: 'Faltas cometidas', f: (x, p) => V(x.F, 'f', p), th: [9.5, 11.5, 13.5], th2: [4.5, 5.5, 6.5] },
  { k: 'fp', n: 'Faltas en el partido', tot: 1, f: (x, p) => add(V(x.F, 'f', p), V(x.A, 'f', p)), th: [20.5, 23.5, 26.5], th2: [9.5, 11.5, 13.5] },
  { k: 'sf', n: 'Tiros a puerta', f: (x, p) => V(x.F, 'sot', p), th: [2.5, 3.5, 4.5, 5.5], th2: [1.5, 2.5] },
  { k: 'sa', n: 'Tiros a puerta recibidos', f: (x, p) => V(x.A, 'sot', p), th: [2.5, 3.5, 4.5, 5.5], th2: [1.5, 2.5] },
  { k: 'sh', n: 'Tiros totales', f: (x, p) => V(x.F, 'sh', p), th: [8.5, 10.5, 12.5, 14.5], th2: [3.5, 4.5, 5.5, 6.5] },
];
const MK = Object.fromEntries(MET.map(m => [m.k, m]));
const DUEL = ['gf', 'ga', 'cf', 'sf', 'yf', 'ff'];
const FIG = [
  ['Marca primero', x => x.m.first === undefined ? null : x.m.first === x.c],
  ['Ambos marcan', x => x.gf > 0 && x.ga > 0],
  ['Portería a cero', x => x.ga === 0],
  ['Gana al descanso', x => x.F.g1 == null ? null : x.F.g1 > x.A.g1],
];
const PST = [{ k: 'g', n: 'Goles', i: 2, th: [.5, 1.5] }, { k: 'as', n: 'Asistencias', i: 3, th: [.5] }, { k: 'sot', n: 'Tiros a puerta', i: 5, th: [.5, 1.5, 2.5] },
  { k: 'sh', n: 'Tiros', i: 4, th: [.5, 1.5, 2.5, 3.5] }, { k: 'f', n: 'Faltas', i: 6, th: [.5, 1.5, 2.5] }, { k: 'y', n: 'Amarillas', i: 7, th: [.5] }];
const PCOLS = [['pj', 'PJ'], ['min', 'Min'], ['g', 'Goles'], ['as', 'Asist.'], ['sh', 'Tiros'], ['sot', 'A puerta'], ['f', 'Faltas'], ['y', 'Amar.']];
const POS = { POR: 'Portero', DEF: 'Defensa', MED: 'Centrocampista', DEL: 'Delantero' };

/* ---------- Estado ---------- */
const KEY = 'golmetria-espn-v1';
const S = { lg: 'esp.1', lc: {}, ab: {}, t: {}, cs: {}, rs: {}, cj: {}, cv: {}, cl: {}, n: 10, scope: 'all', venue: 'all', show: ['gf', 'ga', 'ct', 'cf', 'yf', 'sf', 'ff'], per: {}, open: null,
  tn: 10, tv: 'all', tm: 'ct', ts: 'min', pn: 0, pt: '', pp: '', ps: 'g', plim: 30, pl: null, dk: 'sot', dx: null };
try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); if (o && typeof o === 'object') Object.assign(S, o); } catch (e) { /* sin localStorage */ }
for (const k of ['lc', 'ab', 't', 'cs', 'rs', 'cj', 'cv', 'cl', 'per']) if (!S[k] || typeof S[k] !== 'object' || Array.isArray(S[k])) S[k] = {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...S, pl: null, open: null })); } catch (e) { /* nada */ } };
S.open = null; S.pl = null;
// parejas por defecto de las grandes ligas; en el resto, el próximo partido
const DEF = { 'esp.1': ['83', '86'], 'eng.1': ['359', '364'], 'ger.1': ['132', '124'], 'ita.1': ['110', '111'], 'fra.1': ['160', '176'] };
function defPair(L) {
  const ok = c => L.teams.some(t => t.id === c);
  if (DEF[L.id]?.every(ok)) return [...DEF[L.id]];
  const n = L.next.find(x => ok(x.h) && ok(x.a)); if (n) return [n.h, n.a];
  const g = L.groups[0]?.rows.filter(r => ok(r.T.id)) ?? []; if (g.length >= 2) return [g[0].T.id, g[1].T.id];
  const m = L.ms.find(x => ok(x.h) && ok(x.a)); if (m) return [m.h, m.a];
  return L.teams.slice(0, 2).map(t => t.id);
}
let CARRY = null; // equipos que se estaban mirando al cambiar de competición
function fix(L) {
  const ok = c => !!c && (L.teams.some(t => t.id === c) || !!L.tm[c]);
  if (CARRY && CARRY.to === L.id) {
    const inn = c => L.teams.some(t => t.id === c);
    if (inn(CARRY.t)) S.t[L.id] = CARRY.t;
    if (Array.isArray(CARRY.ab) && CARRY.ab.length === 2 && CARRY.ab.every(inn)) S.ab[L.id] = [...CARRY.ab];
    CARRY = null;
  }
  const def = defPair(L);
  const ab = S.ab[L.id];
  if (!Array.isArray(ab) || ab.length !== 2 || !ab.every(ok) || ab[0] === ab[1]) S.ab[L.id] = def;
  if (!ok(S.t[L.id])) S.t[L.id] = def[0];
  if (S.pt && !L.teams.some(t => t.id === S.pt)) S.pt = '';
  if (!MK[S.tm]) S.tm = 'ct';
  S.show = (S.show || []).filter(k => MK[k]);
}

/* ---------- Piezas ---------- */
const ICON = {
  swap: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h15l-4-4M20 16H5l4 4"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  pct: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 19L19 5"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/></svg>',
  sun: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>',
  moon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
  bars: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 20V12M12 20V5M19 20v-9M3 20h18"/></svg>',
  cmp: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 20V11M12 20V4M19 20v-6"/></svg>',
};
const TT = id => T[id] ?? { id, n: '?', s: '?', ab: '?', c1: '#55625a', c2: '#ffffff', tx: '#fff', logo: '' };
const badge = (t, s = 40) => `<span class="bdg" style="width:${s}px;height:${s}px;background:${t.c1};border-color:${t.c2};color:${t.tx};font-size:${Math.max(8, Math.round(s * (t.ab.length > 3 ? .25 : .32)))}px" aria-hidden="true">${esc(t.ab)}${t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy" onload="this.classList.add('ok')" onerror="this.remove()">` : ''}</span>`;
const rs = r => `<span class="rs ${r}" title="${{ V: 'Victoria', E: 'Empate', D: 'Derrota' }[r]}">${r}</span>`;
const seg = (k, opts, cur, label, attr = 'k') => `<div class="seg" role="group" aria-label="${esc(label)}">${opts.map(([v, t]) => `<button type="button" data-${attr}="${esc(k)}" data-v="${esc(v)}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join('')}</div>`;
const segCs = L => seg(L.id, [['this', `Solo ${esc(L.short)}`], ['all', 'Todas las competiciones']], scopeOf(L), 'Competiciones', 'cs');
const tOpts = (L, ...extra) => [...L.teams, ...extra.filter(id => id && T[id] && !L.teams.some(t => t.id === id)).map(id => T[id])]
  .map(t => `<option value="${esc(t.id)}">${esc(t.n)}</option>`).join('');
const cnt = l => { const o = { V: 0, E: 0, D: 0 }; for (const x of l) o[x.res]++; return o; };
const sc90 = m => `${m.st.h.g}-${m.st.a.g}`;
// nota de prórroga y penaltis: el marcador principal es el de los 90 minutos
// (rev = true: visto desde el equipo visitante)
const scNote = (m, rev) => {
  if (!m.et) return '';
  const o = (a, b) => rev ? `${b}-${a}` : `${a}-${b}`, p = [];
  if (m.ft[0] !== m.st.h.g || m.ft[1] !== m.st.a.g) p.push(`prórroga ${o(m.ft[0], m.ft[1])}`);
  if (m.pen) p.push(`penaltis ${o(m.pen[0], m.pen[1])}`);
  return p.join(', ') || 'prórroga';
};
const stxt = (L, y) => L.cal ? String(y) : `${y}/${String(y + 1).slice(2)}`;
const ssl = m => C[m.comp]?.cal ? String(m.season) : `${m.season % 100}/${(m.season + 1) % 100}`;
const fd = m => m.dt.toLocaleDateString('es-ES', isCur(m) ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: '2-digit' });
const fdt = d => `${d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
// fecha de un próximo partido: si ESPN no ha confirmado la hora, el día tampoco es seguro
const ndt = n => n.tv === 0 ? `hacia el ${n.dt.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} · hora por confirmar` : fdt(n.dt);
const cshort = m => C[m.comp]?.short ?? '';
const dash = v => v == null ? '—' : v;
const eyebrow = L => `<p class="eyebrow">${flag(L.country, 20)}<span>${esc(L.name)} · temporada ${stxt(L, L.season)}</span></p>`;
const loadingBox = (t = 'Cargando estadísticas…') => `<p class="wrap loading mut">${esc(t)}</p>`;
const errBox = e => `<div class="wrap sec"><p class="empty">No se han podido cargar los datos (${esc(e)}). <button type="button" class="more sm" data-retry>Reintentar</button></p></div>`;
let PEND = [];

function sentence(m, a, b, A, B, na, nb, h) {
  if (!na || !nb) return 'Sin partidos suficientes para comparar.';
  if (h && m.tot) return `En sus enfrentamientos hay ${f1(a)} de media por partido.`;
  if (Math.abs(a - b) < .05) return 'Los dos equipos promedian prácticamente lo mismo.';
  const [hi, lo, H, Lo] = a > b ? [a, b, A, B] : [b, a, B, A];
  if (lo === 0) return `<b>${esc(H.n)}</b> promedia ${f1(hi)} y ${esc(Lo.n)}, 0.`;
  return `<b>${esc(H.n)}</b> promedia un ${Math.round((hi / lo - 1) * 100)}% más que ${esc(Lo.n)}.`;
}

function statCard(L, m, sides, ctx, h, multi) {
  const pk = ctx + m.k;
  const hasHalf = sides.some(s => s.l.some(x => m.f(x, '1') != null));
  const p = hasHalf ? S.per[pk] || 'ft' : 'ft', th = p === 'ft' ? m.th : m.th2;
  const vals = sides.map(s => s.l.map(x => ({ x, v: m.f(x, p) })).filter(o => o.v != null));
  const av = vals.map(a => avg(a.map(o => o.v)));
  let top;
  if (sides.length === 2) {
    const [a, b] = av, t = a + b;
    top = `<div class="avg"><span><i class="dot" style="background:var(--a)"></i><b class="num">${vals[0].length ? f1(a) : '—'}</b></span><div class="split" aria-hidden="true"><i class="s1" style="flex:${t ? a : 1}"></i><i class="s2" style="flex:${t ? b : 1}"></i></div><span><b class="num">${vals[1].length ? f1(b) : '—'}</b><i class="dot" style="background:var(--b)"></i></span></div>
    <p class="sent">${sentence(m, a, b, sides[0].T, sides[1].T, vals[0].length, vals[1].length, h)}</p>`;
  } else {
    const a = av[0], la = sides[0].lav(p), d = la ? Math.round((a / la - 1) * 100) : 0, ln = esc(L.short);
    top = `<div class="avg"><span><b class="num">${vals[0].length ? f1(a) : '—'}</b> <span class="mut">de media</span></span><span></span><span class="mut">Media de ${ln}: <b>${la ? f1(la) : '—'}</b></span></div>
    <p class="sent">${vals[0].length && la ? (Math.abs(d) < 2 ? `<b>${esc(sides[0].T.n)}</b> está en la media de ${ln}.` : `<b>${esc(sides[0].T.n)}</b> está un ${Math.abs(d)}% ${d > 0 ? 'por encima' : 'por debajo'} de la media de ${ln}.`) : vals[0].length ? '' : 'Sin partidos con este dato.'}</p>`;
  }
  // Cada tarjeta se ve como porcentajes (tabla "Más de X") o como gráfica partido a partido.
  // Al pulsar un porcentaje se abre la gráfica con esa línea; en la gráfica se elige la línea y se ve su porcentaje.
  const mode = S.cv[pk] === 'chart' ? 'chart' : 'pct';
  const tabs = `<div class="seg vt" role="group" aria-label="${esc(`Ver ${m.n} como`)}">${[['pct', ICON.pct, 'Porcentajes'], ['chart', ICON.bars, 'Gráfica']].map(([v, ic, t]) =>
    `<button type="button" data-cv="${pk}" data-v="${v}" aria-pressed="${mode === v}">${ic}<span>${t}</span></button>`).join('')}</div>`;
  const cnt2 = (i, x) => { const n = vals[i].length, k = vals[i].filter(o => o.v > x).length; return { n, k, pc: pct(k, n) }; };
  const missN = sides.reduce((a, s, i) => a + s.l.length - vals[i].length, 0);
  const miss = missN ? `<p class="mut miss">ESPN no tiene este dato${p === 'ft' ? '' : ' por partes'} en ${plural(missN, 'partido')}: se cuentan solo los que lo tienen.</p>` : '';
  let body;
  if (mode === 'pct') {
    const rows = th.map(x => `<tr><th scope="row">Más de ${f1(x)}</th>${sides.map((s, i) => {
      const { n, k, pc } = cnt2(i, x);
      return `<td><button type="button" class="cell${pc >= 70 ? ' hi' : ''}" style="--p:${Math.max(pc, 3)}%" data-o="${pk}|${x}" aria-label="${esc(s.T.n)}, más de ${f1(x)}: ${k} de ${n} partidos. Ver gráfica" ${n ? '' : 'disabled'}>${n ? pc + '%' : '—'}<small>${k}/${n}</small></button></td>`;
    }).join('')}</tr>`).join('');
    body = `<table class="thr"><thead><tr><td></td>${sides.map(s => `<th scope="col"><span class="tn">${badge(s.T, 22)}${esc(s.T.ab)}</span></th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    ${miss}<p class="mut hint">Pulsa un porcentaje para ver su gráfica partido a partido.</p>`;
  } else {
    // línea elegida; si no hay, la más cercana a la media
    const mu = avg(av.filter((_, i) => vals[i].length));
    const x = th.includes(S.cl[pk]) ? S.cl[pk] : th.reduce((b, v) => Math.abs(v - mu) < Math.abs(b - mu) ? v : b, th[0]);
    const chips = `<div class="lines" role="group" aria-label="Línea">${th.map(v => `<button type="button" class="lc" data-cl="${pk}" data-v="${v}" aria-pressed="${v === x}" aria-label="${esc(`Más de ${f1(v)}: ${sides.map((s, i) => { const c = cnt2(i, v); return `${s.T.n} ${c.n ? c.pc + '%' : 'sin datos'}`; }).join(', ')}`)}"><b>+${f1(v)}</b><span>${sides.map((s, i) => { const c = cnt2(i, v); return `<i style="color:${s.col}">${c.n ? c.pc + '%' : '—'}</i>`; }).join('')}</span></button>`).join('')}</div>`;
    const charts = sides.map((s, i) => {
      const list = [...vals[i]].reverse(), { n, k, pc } = cnt2(i, x);
      if (!n) return `<div class="ch1"><div class="chh"><span class="tn">${badge(s.T, 22)}<b>${esc(s.T.n)}</b></span></div><p class="empty">Sin partidos con este dato.</p></div>`;
      const items = list.map(({ x: xx, v }) => {
        const O = TT(xx.opp), hn = TT(xx.m.h).n, an = TT(xx.m.a).n, dt = xx.m.dt, nt = scNote(xx.m);
        return { v, ok: v > x, code: h ? `${String(dt.getMonth() + 1).padStart(2, '0')}/${String(dt.getFullYear()).slice(2)}` : O.ab, c1: O.c1, c2: O.c2, logo: O.logo,
          aria: `${fd(xx.m)}, ${xx.home ? 'en casa' : 'fuera'} contra ${O.n}: ${v}`,
          tip: `<b>${esc(fd(xx.m))}</b> · ${esc(cshort(xx.m))}${isCur(xx.m) ? '' : ' · temp. ' + ssl(xx.m)}<br>${esc(hn)} ${sc90(xx.m)} ${esc(an)}${nt ? `<br><small>${esc(nt)}</small>` : ''}<br>${esc(m.n)}: <b>${v}</b>`,
          row: [fd(xx.m), `${hn} ${sc90(xx.m)} ${an}${multi ? ' · ' + cshort(xx.m) : ''}`, v] };
      });
      PEND.push({ items, x, col: s.col, label: `${s.T.n}: ${m.n} por partido, más de ${f1(x)} en ${k} de ${n}` });
      return `<div class="ch1"><div class="chh"><span class="tn">${badge(s.T, 22)}<b>${esc(s.T.n)}</b></span><span class="chp"><b style="color:${s.col}">${pc}%</b> <span class="mut">· ${k} de ${n} con más de ${f1(x)}</span></span></div>
       <div class="chart" data-c="${PEND.length - 1}"></div>
       <details class="rows"><summary>Ver datos de cada partido</summary><div class="scroll"><table class="tbl"><thead><tr><th>Fecha</th><th class="l">Partido</th><th>${esc(m.n)}</th></tr></thead><tbody>${[...items].reverse().map(it => `<tr><td>${esc(it.row[0])}</td><td class="l">${esc(it.row[1])}</td><td>${it.v}${it.ok ? ' ✓' : ''}</td></tr>`).join('')}</tbody></table></div></details></div>`;
    }).join('');
    body = `${chips}${charts}
    <div class="lgd"><span><i style="background:${sides.length > 1 ? 'linear-gradient(90deg,var(--a) 50%,var(--b) 50%)' : sides[0].col}"></i>Supera la línea</span><span><i style="background:var(--sub)"></i>No la supera</span><span><i class="dash"></i>Línea ${f1(x)}</span></div>
    ${miss}<p class="mut hint">Pulsa otra línea para ver su porcentaje, o una barra para ver el partido. Del partido más antiguo (izquierda) al más reciente.</p>`;
  }
  return `<article class="card stat" id="st-${pk}"><div class="hd"><h3>${esc(m.n)}</h3>${tabs}</div>
  ${hasHalf ? `<div class="pseg">${seg(pk, [['ft', 'Partido'], ['1', '1ª parte'], ['2', '2ª parte']], p, 'Periodo de ' + m.n, 'per')}</div>` : '<p class="mut nohalf">ESPN no da este dato por partes en estos partidos.</p>'}${top}${body}</article>`;
}

/* ---------- Gráfico de barras por partido ---------- */
const barPath = (x, y, w, h, r) => `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
function draw(el) {
  const sp = el._spec; if (!sp) return;
  const W2 = el.clientWidth; if (!W2) return;
  const H = el.clientHeight || 236, top = 22, bot = 52, n = sp.items.length, ph = H - top - bot, pad = 4, slot = (W2 - 2 * pad) / n, bw = Math.min(24, slot * .62);
  const max = Math.max(sp.x + 1, ...sp.items.map(i => i.v)) * 1.1, yy = v => top + ph - ph * v / max;
  let s = `<svg width="${W2}" height="${H}" viewBox="0 0 ${W2} ${H}" role="img" aria-label="${esc(sp.label)}">`;
  sp.items.forEach((it, i) => {
    const cx = pad + slot * (i + .5), bh = ph * it.v / max, yb = top + ph - bh;
    s += `<g class="bar" tabindex="0" data-i="${i}" role="img" aria-label="${esc(it.aria)}"><rect class="hit" x="${cx - slot / 2 + 1}" y="2" width="${slot - 2}" height="${H - 4}" rx="6"/>`;
    if (bh > 0) s += `<path d="${barPath(cx - bw / 2, yb, bw, bh, Math.min(4, bh))}" fill="${it.ok ? sp.col : 'var(--sub)'}"/>`;
    if (slot >= 16) s += `<text class="bv" x="${cx}" y="${yb - 6}">${it.v}</text>`;
    // escudo del rival (si no carga, un círculo con sus colores)
    const r = Math.max(4, Math.min(11, slot / 2 - 2)), cy = top + ph + 16;
    if (it.logo && r >= 7) s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="var(--line)" stroke-width="1" data-f="${esc(it.c1)}" data-s="${esc(it.c2)}"/><image href="${esc(it.logo)}" x="${cx - r * .78}" y="${cy - r * .78}" width="${r * 1.56}" height="${r * 1.56}" preserveAspectRatio="xMidYMid meet" onerror="var c=this.previousElementSibling;c.setAttribute('fill',c.dataset.f);c.setAttribute('stroke',c.dataset.s);c.setAttribute('stroke-width','2');this.remove()"/>`;
    else s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${it.c1}" stroke="${it.c2}" stroke-width="2"/>`;
    if (slot >= String(it.code).length * 6.5 + 8) s += `<text class="bx" x="${cx}" y="${top + ph + 44}">${esc(it.code)}</text>`;
    s += '</g>';
  });
  const ty = yy(sp.x);
  s += `<line class="ax" x1="${pad}" x2="${W2 - pad}" y1="${top + ph}" y2="${top + ph}"/><line class="ref" x1="${pad}" x2="${W2 - pad}" y1="${ty}" y2="${ty}"/></svg>`;
  el.innerHTML = s;
}
const ro = new ResizeObserver(es => { for (const e of es) draw(e.target); });
function showTip(g) {
  const ch = g.closest('.chart'), it = ch && ch._spec && ch._spec.items[+g.dataset.i]; if (!it) return;
  const host = dlg.open ? dlg : D.body; if (tip.parentNode !== host) host.appendChild(tip);
  tip.innerHTML = it.tip; tip.hidden = false;
  const r = g.querySelector('.hit').getBoundingClientRect(), w = tip.offsetWidth, hh = tip.offsetHeight;
  tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  tip.style.top = Math.max(8, r.top - hh + 10) + 'px';
}
const hideTip = () => { tip.hidden = true; };

/* ---------- Próximos partidos ---------- */
function nextStrip(L) {
  const l = L.next.slice(0, 12); if (!l.length) return '';
  const [ca, cb] = S.ab[L.id];
  return `<p class="nxl">Próximos partidos · pulsa uno para compararlo</p><div class="nx" role="group" aria-label="Próximos partidos">${l.map(n => {
    const H = TT(n.h), A = TT(n.a);
    return `<button type="button" class="nxi" data-nx="${esc(n.h)}|${esc(n.a)}" aria-pressed="${n.h === ca && n.a === cb}" aria-label="${esc(`${H.n} contra ${A.n}, ${ndt(n)}`)}"><small>${esc(ndt(n))}${n.r && L.type !== 'league' ? ' · ' + esc(roundName(n.r)) : ''}</small><span>${badge(H, 22)}${esc(H.ab)}<i>-</i>${esc(A.ab)}${badge(A, 22)}</span></button>`;
  }).join('')}</div>`;
}
function nextCard(L, max = 10) {
  if (!L.next.length) return '';
  return `<article class="card"><div class="hd"><div><h2>Próximos partidos</h2><p class="mut">Pulsa «Comparar» para ver las estadísticas de los dos equipos.</p></div></div>
  <ol class="ml nl">${L.next.slice(0, max).map(n => `<li><span class="d">${esc(ndt(n).replace(' · ', ', '))}${n.r && L.type !== 'league' ? '<br>' + esc(roundName(n.r)) : ''}</span><span class="tn" style="flex-wrap:wrap;gap:4px 8px">${badge(TT(n.h), 22)}${esc(TT(n.h).n)} <span class="mut">-</span> ${esc(TT(n.a).n)} ${badge(TT(n.a), 22)}</span><button type="button" class="more sm" data-nxc="${esc(n.h)}|${esc(n.a)}">Comparar</button></li>`).join('')}</ol></article>`;
}

/* ---------- Comparar ---------- */
function vCompare(L) {
  if (L.teams.length < 2 || S.ab[L.id].length < 2) { app.innerHTML = `<section class="green"><div class="wrap">${eyebrow(L)}<h1>Comparar</h1></div></section><div class="wrap sec"><p class="empty">Todavía no hay equipos en esta competición.</p></div>`; return; }
  const sc = scopeOf(L), multi = sc === 'all', [ca, cb] = S.ab[L.id], A = TT(ca), B = TT(cb), h = S.scope === 'h2h';
  const first = multi ? Object.values(C).reduce((a, x) => Math.min(a, x.first), L.first) : L.first;
  let la, lb;
  if (h) { let hh = h2h(L, ca, cb, sc); if (S.venue === 'split') hh = hh.filter(x => x.home); if (S.n) hh = hh.slice(0, S.n); la = hh; lb = hh.map(x => per(x.m, cb)); }
  else { la = pick(L, ca, S.n, S.venue === 'split' ? 'home' : 'all', sc); lb = pick(L, cb, S.n, S.venue === 'split' ? 'away' : 'all', sc); }
  const where = multi ? 'de todas las competiciones' : `de ${L.short}`;
  const win = h ? `${S.n ? `Últimos ${S.n} enfrentamientos` : `Todos los enfrentamientos desde la temporada ${stxt(L, first)}`}${multi ? ' en cualquier competición' : ` en ${L.short}`}${S.venue === 'split' ? ` en casa de ${A.n}` : ''} · ${plural(la.length, 'partido')}`
    : `${S.n ? `Últimos ${S.n} partidos ${where} de cada equipo` : `Esta temporada, partidos ${where}`}${S.venue === 'split' ? ` · ${A.n} en casa, ${B.n} fuera` : ''}`;
  const et = [...la, ...lb].some(x => x.m.et);
  const sideH = (t, l, r) => { const c = cnt(l); return `<div class="side${r ? ' r' : ''}">${badge(t, 54)}<div><b>${esc(t.n)}</b><small>${h ? '' : `${plural(l.length, 'partido')} · `}${c.V}V ${c.E}E ${c.D}D</small><div class="form" aria-label="Resultados, del más antiguo al más reciente">${[...l].reverse().map(x => rs(x.res)).join('')}</div></div></div>`; };
  const drows = DUEL.map(k => {
    const m = MK[k], va = la.map(x => m.f(x, 'ft')).filter(v => v != null), vb = lb.map(x => m.f(x, 'ft')).filter(v => v != null), a = avg(va), b = avg(vb), mx = Math.max(a, b) || 1;
    return `<div class="drow"><span class="dv va">${va.length ? f1(a) : '—'}</span><div class="dt ta" aria-hidden="true"><i style="width:${a / mx * 100}%"></i></div><span class="dl">${m.n}</span><div class="dt tb" aria-hidden="true"><i style="width:${b / mx * 100}%"></i></div><span class="dv vb">${vb.length ? f1(b) : '—'}</span></div>`;
  }).join('');
  app.innerHTML = `<section class="green"><div class="wrap">${eyebrow(L)}
    <h1>${esc(A.n)} <span class="vs">vs</span> ${esc(B.n)}</h1>
    ${nextStrip(L)}
    <div class="pick"><label class="fld"><span>Equipo A</span><select id="selA">${tOpts(L, ca)}</select></label>
     <button type="button" class="ic" id="swap" aria-label="Intercambiar equipos">${ICON.swap}</button>
     <label class="fld"><span>Equipo B</span><select id="selB">${tOpts(L, cb)}</select></label></div>
    <div class="ctrls">${seg('n', [[5, 'Últimos 5'], [10, 'Últimos 10'], [0, h ? 'Todos' : 'Temporada']], S.n, 'Partidos')}
     ${seg('scope', [['all', 'Contra cualquiera'], ['h2h', 'Entre ellos']], S.scope, 'Rival')}
     ${seg('venue', [['all', 'Casa y fuera'], ['split', h ? `En casa de ${esc(A.ab)}` : `${esc(A.ab)} en casa · ${esc(B.ab)} fuera`]], S.venue, 'Campo')}
     ${segCs(L)}</div>
    <div class="card"><div class="dh">${sideH(A, la, 0)}${sideH(B, lb, 1)}</div>
     ${(h && !la.length) ? `<p class="empty">${esc(A.n)} y ${esc(B.n)} no se han enfrentado ${multi ? 'en ninguna competición' : `en ${esc(L.short)}`} desde la temporada ${stxt(L, first)}.</p>` : drows}
     <p class="mut foot">Media por partido · ${esc(win)}${et ? '. En los partidos con prórroga solo cuentan los 90 minutos' : ''}</p></div>
  </div></section>
  <section class="wrap sec">${results(L, A, B, la, lb, h, multi, first)}
   <div><h2>Estadísticas</h2><p class="mut" style="margin:4px 0 10px">Elige qué estadísticas quieres ver.</p>
   <div class="chips" role="group" aria-label="Estadísticas a mostrar">${MET.map(m => `<button type="button" class="chip" data-show="${m.k}" aria-pressed="${S.show.includes(m.k)}">${m.n}</button>`).join('')}</div></div>
   <div class="grid">${MET.filter(m => S.show.includes(m.k)).map(m => statCard(L, m, [{ T: A, l: la, col: 'var(--a)' }, { T: B, l: lb, col: 'var(--b)' }], 'c', h, multi)).join('') || '<p class="empty">Elige al menos una estadística.</p>'}</div>
   ${keyPlayers(L, A, B, sc)}</section>`;
  $('#selA').value = ca; $('#selB').value = cb;
}

const mrow = multi => x => `<li><span class="d">${esc(fd(x.m))}${isCur(x.m) ? '' : `<br>Temp. ${ssl(x.m)}`}${multi ? `<br>${esc(cshort(x.m))}` : ''}</span><span class="tn" style="flex-wrap:wrap;gap:4px 8px">${esc(TT(x.m.h).n)}<span class="sc">${sc90(x.m)}</span>${esc(TT(x.m.a).n)}${x.m.et ? `<small class="xt">${esc(scNote(x.m))}</small>` : ''}</span>${rs(x.res)}</li>`;
function results(L, A, B, la, lb, h, multi, first) {
  const one = (l, f) => { const r = l.map(f).filter(v => v != null); return r.length ? pct(r.filter(Boolean).length, r.length) : null; };
  const figs = `<div class="figs">${FIG.map(([n, f]) => {
    const pa = one(la, f), pb = one(lb, f);
    return `<div class="fr"><span>${n}</span><div class="pb"><b>${pa === null ? '—' : pa + '%'}</b><span><i style="width:${pa || 0}%;background:var(--a)"></i></span></div><div class="pb"><b>${pb === null ? '—' : pb + '%'}</b><span><i style="width:${pb || 0}%;background:var(--b)"></i></span></div></div>`;
  }).join('')}</div>`;
  const bar = (segs, tot) => `<div class="stk" role="img" aria-label="${esc(segs.map(s => `${s[2]}: ${s[1]}`).join(', '))}">${segs.filter(s => s[1]).map(s => `<i class="${s[0]}" style="flex:${s[1]}">${s[1] / tot >= .1 ? s[1] + ('VED'.includes(s[0]) ? ' ' + s[0] : '') : ''}</i>`).join('')}</div>`;
  const comps = multi ? 'de todas las competiciones' : `de ${esc(L.short)}`;
  if (h) {
    const c = cnt(la), t = la.length;
    return `<article class="card"><div class="hd"><div><h2>Enfrentamientos directos</h2><p class="mut">Partidos ${comps} desde la temporada ${stxt(L, first)}, vistos desde ${esc(A.n)}</p></div></div>
    ${t ? `${bar([['A', c.V, 'Gana ' + A.n], ['E', c.E, 'Empates'], ['B', c.D, 'Gana ' + B.n]], t)}
    <div class="lgd" style="margin-top:8px"><span><i style="background:var(--a)"></i>${esc(A.n)} ${c.V}</span><span><i style="background:var(--draw)"></i>Empates ${c.E}</span><span><i style="background:var(--b)"></i>${esc(B.n)} ${c.D}</span></div>
    ${figs}<h3 style="margin-top:16px">Partidos</h3><ol class="ml">${la.map(mrow(multi)).join('')}</ol>`
      : `<p class="empty">No hay enfrentamientos ${comps} entre estos equipos desde la temporada ${stxt(L, first)}.</p>`}</article>`;
  }
  const row = (t, l) => { const c = cnt(l), n = l.length || 1; return `<div class="rrow"><span class="tn">${badge(t, 28)}<b>${esc(t.n)}</b></span>${bar([['V', c.V, 'Victorias'], ['E', c.E, 'Empates'], ['D', c.D, 'Derrotas']], n)}</div>`; };
  return `<article class="card"><div class="hd"><div><h2>Resultados</h2><p class="mut">Victorias (V), empates (E) y derrotas (D) en los partidos elegidos</p></div></div>
  ${row(A, la)}${row(B, lb)}${figs}
  <details><summary>Ver los partidos de ${esc(A.n)}</summary><ol class="ml">${la.map(mrow(multi)).join('')}</ol></details>
  <details><summary>Ver los partidos de ${esc(B.n)}</summary><ol class="ml">${lb.map(mrow(multi)).join('')}</ol></details></article>`;
}

function keyPlayers(L, A, B, sc) {
  const v = S.venue === 'split' && S.scope === 'all';
  const cols = [[A, v ? 'home' : 'all'], [B, v ? 'away' : 'all']].map(([t, ven]) => { const list = pick(L, t.id, S.n, ven, sc); return { t, ag: aggTeam(L, t.id, list), n: withLines(list) }; });
  if (!cols.some(c => c.n)) return '';
  const col = ({ t, ag, n }) => `<div><span class="tn">${badge(t, 30)}<b style="font-size:18px">${esc(t.n)}</b></span><p class="mut" style="margin:2px 0 0;font-size:14px">${plural(n, 'partido')} de esta temporada${sc === 'all' ? '' : ` en ${esc(L.short)}`}</p>
    ${[['g', 'Goles'], ['sot', 'Tiros a puerta'], ['y', 'Amarillas']].map(([k, nm]) => {
      const top = ag.filter(o => o[k] > 0).sort((a, b) => b[k] - a[k] || a.min - b.min).slice(0, 3);
      return `<h4>${nm}</h4><ol>${top.length ? top.map(o => `<li><button type="button" class="lk" data-p="${esc(o.p.id)}">${esc(o.p.name)}</button><span><b>${o[k]}</b> <span class="mut">en ${o.pj} PJ</span></span></li>`).join('') : '<li class="mut">Ninguno</li>'}</ol>`;
    }).join('')}</div>`;
  return `<article class="card"><div class="hd"><div><h2>Jugadores clave</h2><p class="mut">${S.n ? `Últimos ${S.n} partidos de cada equipo` : 'Toda la temporada'}${sc === 'all' ? ', en todas las competiciones' : ''}${v ? ', con el mismo filtro de casa y fuera' : ''}. Solo cuentan los partidos de esta temporada. Pulsa un nombre para ver su ficha.</p></div></div>
  <div class="kp">${cols.map(col).join('')}</div></article>`;
}

/* ---------- Clasificación ---------- */
function vTable(L) {
  if (L.type === 'cup') return vCal(L);
  const gs = table(L), j = Math.max(0, ...gs.flatMap(g => g.rows.map(r => r.pj)));
  const zones = new Map(); let ded = false;
  const tbl = g => `${gs.length > 1 || GROUP[g.name.toLowerCase()] ? `<h2 style="margin-bottom:10px">${esc(GROUP[g.name.toLowerCase()] ?? g.name)}</h2>` : ''}<div class="scroll"><table class="tbl"><thead><tr><th class="pos">#</th><th class="l">Equipo</th><th>PJ</th><th>V</th><th>E</th><th>D</th><th>GF</th><th>GC</th><th>DG</th><th>Pts</th><th class="l">Últimos 5</th></tr></thead><tbody>
  ${g.rows.map(r => {
    if (r.note && r.col) zones.set(zone(r.note), r.col);
    if (r.ded) ded = true;
    return `<tr><td class="pos"><span class="zn" style="--z:${r.col || 'transparent'}"${r.note ? ` title="${esc(zone(r.note))}"` : ''}>${r.pos}</span></td><td class="l"><span class="tn">${badge(r.T, 26)}<button type="button" class="lk" data-team="${esc(r.T.id)}">${esc(r.T.n)}</button></span></td><td>${r.pj}</td><td>${r.v}</td><td>${r.e}</td><td>${r.d}</td><td>${r.gf}</td><td>${r.gc}</td><td>${r.gf - r.gc > 0 ? '+' : ''}${r.gf - r.gc}</td><td class="pts">${r.pts}${r.ded ? `<sup title="Sanción de ${r.ded} puntos">*</sup>` : ''}</td><td class="l"><span class="form" style="margin:0;flex-wrap:nowrap">${pick(L, r.T.id, 0, 'all', 'this').slice(0, 5).reverse().map(x => rs(x.res)).join('')}</span></td></tr>`;
  }).join('')}</tbody></table></div>`;
  const body = gs.map(tbl).join('<div style="height:18px"></div>');
  const ko = L.type === 'europe' ? rounds(L, L.season).filter(g => !['league-phase', 'group-stage'].includes(g.r)) : [];
  app.innerHTML = `<section class="green"><div class="wrap">${eyebrow(L)}<h1>Clasificación</h1><p>${plural(j, 'jornada')} jugadas</p></div></section>
  <section class="wrap sec"><div class="card">${body}
  ${zones.size ? `<div class="zl">${[...zones].map(([n, c]) => `<span><i style="background:${c}"></i>${esc(n)}</span>`).join('')}</div>` : ''}
  <p class="mut" style="margin:10px 0 0;font-size:14px">${gs[0]?.calc ? 'Calculada con los resultados de ESPN.' : `Clasificación oficial de ESPN${ded ? ' (* con sanción de puntos)' : ''}.`} Pulsa un equipo para ver su ficha.</p></div>
  ${ko.map(roundCard(L, true)).join('')}${nextCard(L)}</section>`;
}

const roundCard = (L, open) => (g, i) => `<details class="card rd"${open && i < 2 ? ' open' : ''}><summary><h2>${esc(roundName(g.r))}</h2><span class="mut">${plural(g.l.length, 'partido')}</span></summary><ol class="ml rl">${g.l.map(m => {
  const w = winner(m), H = TT(m.h), A = TT(m.a), nt = [m.et && !m.pen ? 'tras prórroga' : '', m.pen ? `penaltis ${m.pen[0]}-${m.pen[1]}` : ''].filter(Boolean).join(' · ');
  return `<li><span class="d">${esc(m.dt.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: '2-digit' }))}</span><span class="tie"><span class="tn${w === m.h ? ' w' : ''}"><button type="button" class="lk" data-team="${esc(m.h)}">${esc(H.n)}</button>${badge(H, 22)}</span><span class="sc">${m.ft[0]}-${m.ft[1]}</span><span class="tn${w === m.a ? ' w' : ''}">${badge(A, 22)}<button type="button" class="lk" data-team="${esc(m.a)}">${esc(A.n)}</button></span>${nt ? `<small class="mut">${esc(nt)}</small>` : ''}</span></li>`;
}).join('')}</ol></details>`;

/* ---------- Calendario ---------- */
// Jornadas (ligas y fase liga europea) o rondas (copas y eliminatorias), con todos los partidos de la temporada.
// ESPN no da el número de jornada: lo calcula update-data.cjs con las fechas (cada equipo juega una vez por jornada).
const DAY = 864e5;
const isTBD = id => !T[id] || /^TBD\b/i.test(T[id].n);
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const dsh = d => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
const dlg2 = d => d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const hhmm = d => d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const dspan = (a, b) => { const x = dsh(a), y = dsh(b); return x === y ? x : a.getMonth() === b.getMonth() ? `${a.getDate()}–${y}` : `${x} – ${y}`; };
const ymdD = s => new Date(s + 'T12:00:00');
const SHORT = { 'qualifying-round': 'Previa', 'preliminary-round': 'Preliminar', 'first-round': '1ª ronda', 'second-round': '2ª ronda', 'third-round': '3ª ronda',
  'fourth-round': '4ª ronda', 'round-of-64': '1/32', 'round-of-32': '1/16', 'round-of-16': 'Octavos', quarterfinals: 'Cuartos', semifinals: 'Semis', final: 'Final', finals: 'Final',
  'knockout-round-playoffs': 'Play-off', 'league-phase': 'Fase liga', 'group-stage': 'Grupos' };
const monday = d => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; };
function calGroups(L) {
  const K = L.sched; if (!K) return [];
  const gs = [], by = new Map();
  const add = (key, o) => { if (!by.has(key)) { const g = { key, fx: [], ...o }; by.set(key, g); gs.push(g); } return by.get(key); };
  const js = [...new Set(K.fx.filter(f => f.j).map(f => f.j))].sort((a, b) => a - b);
  for (const j of js) add('j' + j, { label: `Jornada ${j}`, short: L.type === 'europe' ? `J${j}` : String(j), kind: 'j' });
  const free = [];
  for (const f of K.fx) {
    if (f.j) by.get('j' + f.j).fx.push(f);
    else if (f.k) free.push(f);
    else if (L.type === 'league' && K.jx !== 'ok') { const m = monday(f.dt); add('w' + m.getTime(), { label: `Semana del ${dsh(m)}`, short: dsh(m), kind: 'w' }).fx.push(f); }
    else add('u', { label: 'Sin jornada asignada', short: '?', kind: 'u' }).fx.push(f);
  }
  for (const x of K.st ?? []) if (!(x.k === 'league-phase' && js.length)) add('k' + x.k, { label: roundName(x.k), short: SHORT[x.k] ?? roundName(x.k), kind: 'k', s: x });
  for (const f of free) add('k' + f.k, { label: roundName(f.k), short: SHORT[f.k] ?? roundName(f.k), kind: 'k' }).fx.push(f);
  const u = by.get('u'); if (u) { gs.splice(gs.indexOf(u), 1); gs.push(u); }
  const now = Date.now();
  for (const g of gs) {
    g.fx.sort((a, b) => a.dt - b.dt || (a.i < b.i ? -1 : 1));
    g.med = g.fx.length ? g.fx[Math.floor(g.fx.length / 2)].dt : null;
    // en una jornada, los partidos a más de 4 días de su fecha central se jugaron (o jugarán) fuera de ella
    g.core = g.kind === 'j' ? g.fx.filter(f => Math.abs(f.dt - g.med) <= 4 * DAY) : g.fx;
    const cc = g.core.filter(f => f.tv !== 0);
    g.when = cc.length ? dspan(cc[0].dt, cc.at(-1).dt) : g.core.length ? `hacia el ${dsh(g.core[0].dt)}`
      : g.s?.f ? (g.s.f === g.s.t ? dsh(ymdD(g.s.f)) : dspan(ymdD(g.s.f), ymdD(g.s.t))) : 'fecha por confirmar';
    g.played = g.fx.filter(f => f.g).length;
    g.done = !!g.fx.length && g.fx.every(f => f.g || f.x);
    // sin terminar: le quedan partidos por jugar en su fecha (o es una ronda sin publicar que aún no ha pasado)
    g.open = g.fx.length ? g.core.some(f => !f.g && !f.x) : !g.s || Date.parse(g.s.e) > now;
  }
  return gs;
}
// ida y vuelta: resultado de la ida y global, desde el punto de vista del partido de vuelta
function legNote(g, f) {
  if (g.kind !== 'k') return '';
  const o = g.fx.find(x => x !== f && x.h === f.a && x.a === f.h); if (!o) return '';
  if (o.dt > f.dt) return 'ida';
  if (!o.g) return 'vuelta';
  return f.g ? `ida ${o.g[1]}-${o.g[0]} · global ${f.g[0] + o.g[1]}-${f.g[1] + o.g[0]}` : `vuelta · ida ${o.g[1]}-${o.g[0]}`;
}
const XST = { pp: 'Aplazado', ab: 'Suspendido', su: 'Suspendido', cn: 'Cancelado', in: 'En juego' };
function fxRow(L, g, f, tbc) {
  const H = TT(f.h), A = TT(f.a), th = isTBD(f.h), ta = isTBD(f.a);
  const inC = id => L.teams.some(t => t.id === id) || !!L.tm[id];
  // nombre largo y corto (el corto, en el móvil)
  const nm = (id, t, tb) => tb ? '<span class="tbd">Por decidir</span>'
    : inC(id) ? `<button type="button" class="lk nm" data-team="${esc(id)}" aria-label="${esc(t.n)}"><span class="nl">${esc(t.n)}</span><span class="ns">${esc(t.s)}</span></button>`
    : `<span class="nm" title="${esc(t.n)}"><span class="nl">${esc(t.n)}</span><span class="ns">${esc(t.s)}</span></span>`;
  const w = f.g ? (f.p ? (f.p[0] > f.p[1] ? 'h' : 'a') : f.g[0] > f.g[1] ? 'h' : f.g[0] < f.g[1] ? 'a' : '') : '';
  const moved = g.kind === 'j' && Math.abs(f.dt - g.med) > 4 * DAY ? (f.dt < g.med ? 'adelantado' : 'aplazado') : '';
  const note = [f.x === 'et' ? 'tras prórroga' : '', f.p ? `penaltis ${f.p[0]}-${f.p[1]}` : '', legNote(g, f)].filter(Boolean).join(' · ');
  const act = !f.g && !f.x && !th && !ta && inC(f.h) && inC(f.a) ? `<button type="button" class="more sm" data-nxc="${esc(f.h)}|${esc(f.a)}" aria-label="${esc(`Comparar ${H.n} y ${A.n}`)}">${ICON.cmp}<span class="ct">Comparar</span></button>` : '';
  return `<li class="fx"><span class="t">${tbc ? '<span title="Hora por confirmar">—</span>' : hhmm(f.dt)}${moved ? `<span class="tag">${moved}</span>` : ''}</span>
   <span class="tm h${w === 'h' ? ' w' : ''}">${nm(f.h, H, th)}${th ? '' : badge(H, 22)}</span>
   ${f.g ? `<b class="sc">${f.g[0]}-${f.g[1]}</b>` : `<span class="sc pend">${XST[f.x] ? `<span class="xst">${XST[f.x]}</span>` : '-'}</span>`}
   <span class="tm a${w === 'a' ? ' w' : ''}">${ta ? '' : badge(A, 22)}${nm(f.a, A, ta)}</span>
   <span class="act">${act}</span>${note ? `<small class="fxn">${esc(note)}</small>` : ''}</li>`;
}
function calBody(L, g) {
  const n = g.fx.filter(f => f.x !== 'cn').length;
  const sub = !g.fx.length ? g.when : `${g.when} · ${g.played === n ? `${plural(n, 'partido')} jugados` : g.played ? `${g.played} de ${n} partidos jugados` : plural(n, 'partido')}`;
  let h = `<div class="hd"><div><h2>${esc(g.label)}</h2><p class="mut">${esc(sub)}</p></div></div>`;
  if (!g.fx.length) {
    const when = g.s?.f ? (g.s.f === g.s.t ? ` ESPN la sitúa el ${dlg2(ymdD(g.s.f))}.` : ` ESPN la sitúa entre el ${dsh(ymdD(g.s.f))} y el ${dsh(ymdD(g.s.t))}.`) : '';
    return h + `<p class="empty">Equipos por decidir: ESPN aún no ha publicado los partidos de esta ronda.${when} El calendario se actualiza solo cada día.</p>`;
  }
  const days = new Map(), tbc = [];
  for (const f of g.fx) { if (f.tv === 0) { tbc.push(f); continue; } const k = f.dt.toDateString(); if (!days.has(k)) days.set(k, []); days.get(k).push(f); }
  for (const l of days.values()) h += `<h3 class="fxd">${esc(cap(dlg2(l[0].dt)))}</h3><ol class="fxl">${l.map(f => fxRow(L, g, f)).join('')}</ol>`;
  if (tbc.length) h += `<h3 class="fxd">Día y hora por confirmar</h3><p class="mut tbcn">ESPN aún no ha fijado el día ni la hora${tbc.length > 1 ? ' de estos partidos' : ''}; los sitúa en torno al ${esc(dlg2(tbc[0].dt))}.</p><ol class="fxl">${tbc.map(f => fxRow(L, g, f, true)).join('')}</ol>`;
  return h;
}
const RNOTE = {
  'esp.copa_del_rey': 'Aparecen todos los partidos de la Copa; las estadísticas de la web solo usan los que juega algún equipo de LaLiga (en los demás, ESPN no tiene todos los datos).',
  'esp.super_cup': 'ESPN no da córners, faltas ni tiros por partes de la Supercopa. Al comparar, por defecto se usan también los partidos de LaLiga, Copa y competiciones europeas, que sí los tienen.',
  'ita.coppa_italia': 'Las estadísticas de la web no incluyen la ronda previa entre equipos de Serie C, porque ESPN no tiene sus datos.',
};
let CALG = null; // jornadas o rondas de la vista actual (para los botones anterior y siguiente)
function vCal(L) {
  const cup = L.type === 'cup';
  const seasons = cup ? [...new Set([L.season, ...L.ms.map(m => m.season)])].sort((a, b) => b - a) : [L.season];
  const y = seasons.includes(S.rs[L.id]) ? S.rs[L.id] : L.season;
  const edSeg = seasons.length > 1 ? `<div class="ctrls" style="margin:14px 0 0">${seg(L.id, seasons.slice(0, 6).map(x => [x, stxt(L, x)]), y, 'Edición', 'rs')}</div>` : '';
  const head = (sub, extra = '') => `<section class="green"><div class="wrap">${eyebrow(L)}<h1>Calendario</h1><p>${sub}</p>${edSeg}${extra}</div></section>`;
  CALG = null;
  if (y !== L.season) { // ediciones anteriores de una copa: resultados por ronda
    const rr = rounds(L, y);
    app.innerHTML = head(`Edición ${stxt(L, y)} · resultado final de cada partido`) + `<section class="wrap sec">${rr.length ? rr.map(roundCard(L, true)).join('') : '<p class="empty">No hay partidos guardados de esta edición.</p>'}
     <p class="mut fnote">En negrita, el equipo que ganó el partido. De las ediciones anteriores solo se guardan los partidos con estadísticas.</p></section>`;
    return;
  }
  const gs = calGroups(L);
  if (!gs.length) { app.innerHTML = head(`Temporada ${stxt(L, L.season)}`) + '<section class="wrap sec"><p class="empty">ESPN aún no ha publicado el calendario de esta temporada.</p></section>'; return; }
  const nx = gs.find(g => g.open) ?? gs.at(-1);
  const g = gs.find(x => x.key === S.cj[L.id]) ?? nx, i = gs.indexOf(g);
  CALG = { id: L.id, keys: gs.map(x => x.key), next: nx.key };
  const all = L.sched.fx.filter(f => f.x !== 'cn'), pl = all.filter(f => f.g).length;
  const isJ = x => x.kind === 'j' || x.kind === 'w', word = x => isJ(x) ? (x.kind === 'w' ? 'semana' : 'jornada') : 'ronda';
  const nj = gs.filter(x => x.kind === 'j').length;
  const sub = `Temporada ${stxt(L, L.season)}${nj && L.type === 'league' ? ` · ${nj} jornadas` : ''} · ${pl} de ${plural(all.length, 'partido')} jugados`;
  const arrow = d => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const nowTxt = g.played && !g.done ? `${cap(word(g))} en curso` : `Próxima ${word(g)}`;
  const bar = `<div class="jbar">
    <div class="jnav"><button type="button" data-cj="-1" aria-label="${cap(word(gs[Math.max(0, i - 1)]))} anterior"${i ? '' : ' disabled'}>${arrow('M15 5l-7 7 7 7')}</button>
     <div class="jcur" aria-live="polite"><b>${esc(g.label)}</b><small>${esc(g.when)}</small></div>
     <button type="button" data-cj="+1" aria-label="${cap(word(gs[Math.min(gs.length - 1, i + 1)]))} siguiente"${i < gs.length - 1 ? '' : ' disabled'}>${arrow('M9 5l7 7-7 7')}</button></div>
    ${g === nx ? `<span class="jnow">${nowTxt}</span>` : `<button type="button" class="jgo" data-cj="${esc(nx.key)}">Ir a la próxima ${word(nx)}</button>`}
   </div>
   <div class="jfan" role="group" aria-label="Elige ${gs.every(isJ) ? 'jornada' : 'jornada o ronda'}">${gs.map(x => `<button type="button" data-cj="${esc(x.key)}" aria-pressed="${x === g}" class="${x.done ? 'done' : ''}${x === nx ? ' nxt' : ''}" title="${esc(`${x.label} · ${x.when}`)}" aria-label="${esc(`${x.label}, ${x.when}${x === nx ? ', la próxima' : ''}`)}">${esc(x.short)}</button>`).join('')}</div>`;
  const notes = [];
  if (gs.some(x => x.kind === 'j')) notes.push('ESPN no publica el número de jornada: Golmetría lo calcula con las fechas de los partidos (cada equipo juega una vez por jornada). Los partidos aplazados o adelantados aparecen en su jornada con su fecha real.');
  if (gs.some(x => x.kind === 'w')) notes.push('Con las fechas de ESPN no se pueden calcular las jornadas con seguridad, así que los partidos se agrupan por semanas.');
  if (gs.some(x => x.kind === 'k')) notes.push('Las rondas se rellenan solas a medida que se clasifican los equipos y ESPN publica los cruces.');
  if (RNOTE[L.id]) notes.push(RNOTE[L.id]);
  app.innerHTML = head(sub, bar) + `<section class="wrap sec"><article class="card">${calBody(L, g)}</article><p class="mut fnote">${notes.map(esc).join(' ')}</p></section>`;
  const fan = app.querySelector('.jfan'), b = fan?.querySelector('[aria-pressed=true]');
  if (b) fan.scrollLeft = b.offsetLeft - fan.clientWidth / 2 + b.offsetWidth / 2;
}

/* ---------- Equipo ---------- */
function cupLine(L, c) {
  const nx = L.next.find(n => n.h === c || n.a === c), last = (L.tm[c] ?? []).find(x => isCur(x.m)), p = [];
  if (last) { const O = TT(last.opp), m = last.m; p.push(`${roundName(m.r)}: ${last.home ? `${m.ft[0]}-${m.ft[1]}` : `${m.ft[1]}-${m.ft[0]}`} contra ${O.n}${m.pen ? ` (penaltis ${last.home ? m.pen.join('-') : [...m.pen].reverse().join('-')})` : m.et ? ' (prórroga)' : ''}`); }
  if (nx) p.push(`próximo partido: ${roundName(nx.r)}, ${ndt(nx)}`);
  return p.join(' · ') || 'Sin partidos en esta edición';
}
function vTeam(L) {
  const c = S.t[L.id], t = TT(c), sc = scopeOf(L), list = pick(L, c, S.tn, S.tv, sc), multi = sc === 'all';
  const R = L.type === 'cup' ? null : rowOf(L, c);
  const line = L.type === 'cup' ? cupLine(L, c) : R ? `${R.pos}º en ${L.short} · ${plural(R.pts, 'punto')} · ${R.v}V ${R.e}E ${R.d}D · ${R.gf} goles a favor y ${R.gc} en contra` : `${L.short}`;
  const also = curComps(c).filter(x => x && x.id !== L.id);
  const lavF = m => p => avg(L.teams.map(x => pick(L, x.id, S.tn, S.tv, 'this').map(y => m.f(y, p)).filter(v => v != null)).filter(a => a.length).map(avg));
  const rank = !multi && L.type !== 'cup';
  const tiles = ['gf', 'ga', 'cf', 'ca', 'sf', 'yf', 'ff'].map(k => {
    const m = MK[k], vs = list.map(x => m.f(x, 'ft')).filter(v => v != null), v = avg(vs);
    let sub = `en ${plural(vs.length, 'partido')}`;
    if (rank && vs.length) { const all = L.teams.map(x => avg(pick(L, x.id, S.tn, S.tv, 'this').map(y => m.f(y, 'ft')).filter(z => z != null))).sort((a, b) => b - a); sub = `${all.indexOf(v) + 1}º de ${all.length} en ${L.short}`; }
    return `<div class="tile"><span>${m.n}</span><b class="num">${vs.length ? f1(v) : '—'}</b><small>${esc(sub)}</small></div>`;
  }).join('');
  const ag = aggTeam(L, c, list).filter(o => o.pj || o.p.t === c).sort((a, b) => b[S.ts] - a[S.ts] || b.min - a.min);
  const m = MK[S.tm], np = withLines(list);
  app.innerHTML = `<section class="green"><div class="wrap">${eyebrow(L)}
    <label class="fld" style="max-width:360px"><span>Equipo</span><select id="selT">${tOpts(L, c)}</select></label>
    <div class="thead">${badge(t, 72)}<div><h1>${esc(t.n)}</h1><p>${esc(line)}</p></div></div>
    ${also.length ? `<div class="also"><span>También juega en:</span>${also.map(x => `<button type="button" class="pill" data-go="${esc(x.id)}">${flag(x.country, 18)}${esc(x.short)}</button>`).join('')}</div>` : ''}
    <div class="ctrls">${seg('tn', [[5, 'Últimos 5'], [10, 'Últimos 10'], [0, 'Temporada']], S.tn, 'Partidos')}${seg('tv', [['all', 'Casa y fuera'], ['home', 'En casa'], ['away', 'Fuera']], S.tv, 'Campo')}${segCs(L)}</div>
    <div class="tiles">${tiles}</div><p style="opacity:.85;font-size:14px;margin-top:10px">Medias por partido${multi ? ' en todas las competiciones' : ` en ${esc(L.short)}`}.${rank ? ' La posición ordena a los equipos de más a menos.' : ''}</p>
  </div></section>
  <section class="wrap sec">
   <div class="grid">
    <div><label class="fld" style="display:block;margin-bottom:12px"><span>Estadística</span><select id="selM">${MET.map(x => `<option value="${x.k}">${esc(x.n)}</option>`).join('')}</select></label>
    ${statCard(L, m, [{ T: t, l: list, col: 'var(--a)', lav: lavF(m) }], 't', false, multi)}</div>
    <article class="card"><div class="hd"><div><h2>Partidos</h2><p class="mut">Del más reciente al más antiguo. Córners y tiros a puerta: a favor-en contra${list.some(x => x.m.et) ? '. Con prórroga, datos de los 90 minutos' : ''}</p></div></div>
    <div class="scroll"><table class="tbl"><thead><tr><th>Fecha</th>${multi ? '<th class="l">Competición</th>' : ''}<th class="l">Rival</th><th>Res.</th><th>Córners</th><th>Amar.</th><th>T. puerta</th><th>Faltas</th></tr></thead><tbody>
    ${list.map(x => { const O = TT(x.opp); return `<tr><td>${esc(x.m.dt.toLocaleDateString('es-ES', isCur(x.m) ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: '2-digit' }))}</td>${multi ? `<td class="l">${esc(cshort(x.m))}</td>` : ''}<td class="l"><span class="tn">${badge(O, 22)}${esc(O.n)} <span class="mut">(${x.home ? 'C' : 'F'})</span></span></td><td><span class="tn">${x.gf}-${x.ga} ${rs(x.res)}</span>${x.m.et ? `<small class="xt">${esc(scNote(x.m, !x.home))}</small>` : ''}</td><td>${dash(x.F.c)}-${dash(x.A.c)}</td><td>${x.F.y}</td><td>${dash(x.F.sot)}-${dash(x.A.sot)}</td><td>${dash(x.F.f)}</td></tr>`; }).join('') || `<tr><td colspan="${multi ? 8 : 7}">Sin partidos</td></tr>`}
    </tbody></table></div></article>
   </div>
   ${np || ag.length ? `<article class="card"><div class="hd"><div><h2>Plantilla</h2><p class="mut">Estadísticas de cada jugador en los partidos elegidos de esta temporada (${plural(np, 'partido')}${multi ? ', todas las competiciones' : ''}). Pulsa una columna para ordenar y un nombre para ver su ficha.</p></div></div>
   <div class="scroll"><table class="tbl"><thead><tr><th class="l">Jugador</th><th class="l">Posición</th>${PCOLS.map(([k, n]) => `<th aria-sort="${S.ts === k ? 'descending' : 'none'}"><button type="button" class="sb" data-ts="${k}">${n}</button></th>`).join('')}</tr></thead><tbody>
   ${ag.map(o => `<tr><td class="l"><span class="mut">${esc(o.p.num)}</span> <button type="button" class="lk" data-p="${esc(o.p.id)}">${esc(o.p.name)}</button></td><td class="l">${POS[o.p.pos] ?? '—'}</td>${PCOLS.map(([k]) => `<td>${o[k]}</td>`).join('')}</tr>`).join('')}
   </tbody></table></div></article>` : ''}
  </section>`;
  $('#selT').value = c; $('#selM').value = S.tm;
}

/* ---------- Jugadores ---------- */
function vPlayers(L) {
  let rows = [];
  for (const t of L.teams) {
    if (S.pt && S.pt !== t.id) continue;
    for (const o of aggTeam(L, t.id, pick(L, t.id, S.pn, 'all', 'this'))) if (o.pj) { o.T = t; rows.push(o); }
  }
  if (S.pp) rows = rows.filter(o => o.p.pos === S.pp);
  const k = S.ps, kn = (PCOLS.find(c => c[0] === k) || ['', 'Goles'])[1];
  rows.sort((a, b) => b[k] - a[k] || a.min - b.min);
  app.innerHTML = `<section class="green"><div class="wrap">${eyebrow(L)}<h1>Jugadores</h1><p>Ranking ordenado por ${esc(kn.toLowerCase())}</p>
   <div class="ctrls" style="margin-bottom:0">${seg('pn', [[0, 'Temporada'], [10, 'Últimos 10'], [5, 'Últimos 5']], S.pn, 'Partidos')}${seg('pp', [['', 'Todos'], ['POR', 'Porteros'], ['DEF', 'Defensas'], ['MED', 'Medios'], ['DEL', 'Delanteros']], S.pp, 'Posición')}
   <label class="fld" style="min-width:220px"><span class="sr">Equipo</span><select id="selPT"><option value="">Todos los equipos</option>${tOpts(L)}</select></label></div></div></section>
  <section class="wrap sec"><div class="card">${L.hasPlayers ? `<div class="scroll"><table class="tbl" id="plist"><thead><tr><th class="pos">#</th><th class="l">Jugador</th><th class="l">Equipo</th>${PCOLS.map(([c, n]) => `<th aria-sort="${k === c ? 'descending' : 'none'}"><button type="button" class="sb" data-ps="${c}">${n}</button></th>`).join('')}<th>${esc(kn)} por partido</th></tr></thead><tbody>
  ${rows.slice(0, S.plim).map((o, i) => `<tr><td class="pos">${i + 1}</td><td class="l"><button type="button" class="lk" data-p="${esc(o.p.id)}">${esc(o.p.name)}</button> <span class="mut">${esc(o.p.pos)}</span></td><td class="l"><span class="tn">${badge(o.T, 22)}${esc(o.T.ab)}</span></td>${PCOLS.map(([c]) => `<td${c === k ? ' class="pts"' : ''}>${o[c]}</td>`).join('')}<td>${(o[k] / o.pj).toLocaleString('es-ES', { maximumFractionDigits: 2 })}</td></tr>`).join('') || '<tr><td colspan="12">Sin jugadores</td></tr>'}
  </tbody></table></div>
  ${rows.length > S.plim ? `<button type="button" class="more" data-more>Mostrar 30 más (${rows.length - S.plim} restantes)</button>` : ''}
  <p class="mut" style="margin:10px 0 0;font-size:14px">Partidos de ${esc(L.short)} de esta temporada. Pulsa una columna para ordenar y un nombre para ver la ficha del jugador.</p>`
    : `<p class="empty">ESPN no tiene todavía estadísticas de jugadores de ${esc(L.short)} esta temporada.</p>`}</div></section>`;
  $('#selPT').value = S.pt;
}

/* ---------- Ficha de jugador ---------- */
function dlgRender() {
  if (!INFO[S.pl]) { dlg.close(); return; }
  const p = pinfo(S.pl), apps = [];
  for (const L of Object.values(C)) for (const m of L.cur) {
    const pm = LINES[m.id]; if (!pm) continue;
    for (const s of ['h', 'a']) { const l = pm[s].find(z => z[0] === p.id); if (l) apps.push({ x: per(m, s === 'h' ? m.h : m.a), l }); }
  }
  apps.sort((a, b) => b.x.m.dt - a.x.m.dt);
  const comps = [...new Set(apps.map(a => cshort(a.x.m)))];
  const t = TT(p.t || apps[0]?.x.c);
  const tot = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; for (const a of apps) a.l.forEach((v, i) => { if (i) tot[i] += v || 0; });
  const st = PST.find(s => s.k === S.dk) || PST[2], last = apps.slice(0, 10), vals = last.map(a => a.l[st.i]);
  const x = st.th.includes(S.dx) ? S.dx : st.th[0];
  const rows = st.th.map(v => {
    const n = vals.length, k = vals.filter(z => z > v).length, pc = pct(k, n);
    return `<tr><th scope="row">Más de ${f1(v)}</th><td><button type="button" class="cell${pc >= 70 ? ' hi' : ''}" style="--p:${Math.max(pc, 3)}%" data-dx="${v}" aria-pressed="${v === x}" ${n ? '' : 'disabled'} aria-label="Más de ${f1(v)}: ${k} de ${n} partidos">${n ? pc + '%' : '—'}<small>${k}/${n}</small></button></td></tr>`;
  }).join('');
  const items = [...last].reverse().map(a => {
    const O = TT(a.x.opp), v = a.l[st.i];
    return { v, ok: v > x, code: O.ab, c1: O.c1, c2: O.c2, logo: O.logo, aria: `${fd(a.x.m)} contra ${O.n}: ${v}`,
      tip: `<b>${esc(fd(a.x.m))}</b> · ${esc(cshort(a.x.m))}<br>${esc(TT(a.x.m.h).n)} ${sc90(a.x.m)} ${esc(TT(a.x.m.a).n)}<br>${a.l[1] ? 'Titular' : 'Suplente'} · ${a.l[9] ? a.l[9] + ' minutos · ' : ''}${esc(st.n)}: <b>${v}</b>` };
  });
  dlg.innerHTML = `<div class="dlg"><div class="dhd"><span class="tn">${badge(t, 44)}<span><b style="font-size:26px">${esc(p.name)}</b><br><span class="mut">${esc([p.num, POS[p.pos], t.n].filter(Boolean).join(' · '))}</span></span></span><button type="button" class="x" data-dclose aria-label="Cerrar ficha">${ICON.x}</button></div>
  <div class="tiles" style="margin-top:14px">${[['PJ', apps.length], ['Minutos', tot[9]], ['Goles', tot[2]], ['Asistencias', tot[3]], ['Tiros a puerta', tot[5]], ['Amarillas', tot[7]]].map(([n, v]) => `<div class="tile" style="background:var(--chip)"><span>${n}</span><b class="num">${v}</b></div>`).join('')}</div>
  <p class="mut" style="font-size:14px;margin:6px 0 14px">Totales de esta temporada${comps.length ? ` en ${esc(comps.join(', '))}` : ''}.</p>
  <div class="chips" role="group" aria-label="Estadística">${PST.map(s => `<button type="button" class="chip" data-dk="${s.k}" aria-pressed="${s.k === st.k}">${s.n}</button>`).join('')}</div>
  <h3 style="margin-top:16px">${esc(st.n)} en sus últimos ${plural(last.length, 'partido')}</h3>
  ${last.length ? `<table class="thr" style="max-width:360px"><tbody>${rows}</tbody></table>
  <div class="chart" id="pchart"></div>
  <div class="lgd"><span><i style="background:var(--a)"></i>Supera la línea</span><span><i style="background:var(--sub)"></i>No la supera</span><span><i class="dash"></i>Línea ${f1(x)}</span></div>` : '<p class="empty">No ha jugado todavía.</p>'}</div>`;
  const ch = $('#pchart');
  if (ch) { ch._spec = { items, x, col: 'var(--a)', label: `${p.name}: ${st.n} por partido` }; ro.observe(ch); requestAnimationFrame(() => draw(ch)); }
}
function openP(id) { S.pl = id; S.dx = null; dlgRender(); if (!dlg.open) dlg.showModal(); }

/* ---------- Selector de país y competición ---------- */
const compsOf = co => IDX ? IDX.comps.filter(c => c.country === co) : [];
let lastCo = null;
function renderSel() {
  const cs = $('#countries'), cp = $('#comps');
  if (!IDX) { cs.innerHTML = ''; cp.innerHTML = ''; return; }
  const co = COMP[S.lg]?.country ?? 'es';
  cs.innerHTML = COUNTRIES.filter(([c]) => compsOf(c).length).map(([c, n]) => `<button type="button" data-co="${c}" aria-pressed="${c === co}">${flag(c)}<span>${n}</span></button>`).join('');
  cp.innerHTML = compsOf(co).map((x, i) => `<button type="button" data-lg="${esc(x.id)}" aria-pressed="${x.id === S.lg}" style="--i:${i}">${esc(x.short)}</button>`).join('');
  cp.setAttribute('aria-label', `Competiciones de ${COUNTRIES.find(c => c[0] === co)?.[1] ?? ''}`);
  cp.classList.toggle('fan', lastCo !== null && lastCo !== co);
  if (lastCo !== co) { cp.scrollLeft = 0; const b = cs.querySelector('[aria-pressed=true]'); if (b && lastCo === null) b.scrollIntoView({ block: 'nearest', inline: 'center' }); }
  lastCo = co;
}

/* ---------- Render y eventos ---------- */
const VIEWS = { comparar: vCompare, clasificacion: vTable, calendario: vCal, equipo: vTeam, jugadores: vPlayers };
const view = () => { const h = location.hash.slice(1); return !VIEWS[h] ? 'comparar' : h === 'clasificacion' && COMP[S.lg]?.type === 'cup' ? 'calendario' : h; };
const sig = el => {
  if (!el || el === D.body || !app.contains(el)) return null;
  if (el.id) return '#' + el.id;
  const ds = Object.entries(el.dataset); if (!ds.length) return null;
  return el.tagName.toLowerCase() + ds.map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`).join('');
};
function renderNote() {
  const t = IDX?.updated;
  $('#note').innerHTML = `Datos reales de ESPN. Se actualizan solos cada día${t ? ` · última comprobación: ${esc(new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}` : ''}.`;
}
// competiciones que hay que cargar para la vista (con "Todas las competiciones")
function needed(v, L) {
  if (scopeOf(L) !== 'all') return [];
  const ts = v === 'comparar' ? S.ab[L.id] : v === 'equipo' ? [S.t[L.id]] : [];
  return [...new Set(ts.flatMap(teamComps))].filter(id => !C[id] && !FAILED[id]);
}
function render() {
  const f = sig(D.activeElement);
  hideTip(); ro.disconnect(); PEND = [];
  renderSel();
  const v = view();
  $$('#views a[href^="#"]').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + v ? 'page' : 'false'));
  const ct = $('#views a[href="#clasificacion"]'); if (ct) ct.hidden = COMP[S.lg]?.type === 'cup'; // las copas no tienen clasificación
  if (!IDX) { app.innerHTML = idxErr ? errBox(idxErr) : loadingBox(); return; }
  const id = S.lg, L = C[id];
  if (!L) {
    if (FAILED[id]) { app.innerHTML = errBox(FAILED[id]); return; }
    app.innerHTML = loadingBox();
    loadComp(id).catch(e => { FAILED[id] = e.message; }).then(() => { if (id === S.lg) render(); });
    return;
  }
  fix(L);
  const need = needed(v, L);
  if (need.length) {
    app.innerHTML = loadingBox('Cargando los partidos de estos equipos en sus otras competiciones…');
    Promise.all(need.map(x => loadComp(x).catch(e => { FAILED[x] = e.message; }))).then(() => { if (id === S.lg) render(); });
    return;
  }
  VIEWS[v](L);
  $$('#app .chart').forEach(el => { el._spec = PEND[+el.dataset.c]; ro.observe(el); draw(el); });
  if (f) { const el = D.querySelector(f); if (el) el.focus({ preventScroll: true }); }
}
const go = () => { save(); render(); };
// tras cambiar una tarjeta de porcentajes a gráfica (o al revés), que siga a la vista
const keepCard = (pk, focus) => {
  const c = $('#st-' + pk); if (!c) return;
  if (focus) c.querySelector(focus)?.focus({ preventScroll: true });
  const r = c.getBoundingClientRect(); if (r.top < 70 || r.top > innerHeight - 120) c.scrollIntoView({ block: 'start' });
};
/* ---------- Tema claro u oscuro (por defecto, oscuro) ---------- */
const THEME = 'golmetria-tema', themeBtn = $('#theme');
function paintTheme() {
  const dark = D.documentElement.dataset.theme !== 'light';
  if (themeBtn) { themeBtn.innerHTML = dark ? ICON.sun : ICON.moon; themeBtn.setAttribute('aria-label', dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'); themeBtn.title = dark ? 'Modo claro' : 'Modo oscuro'; }
  $('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b1f15' : '#173f2c');
}
paintTheme();
const num = v => /^-?\d+$/.test(v) ? +v : v;
const setComp = id => { CARRY = { to: id, t: S.t[S.lg], ab: S.ab[S.lg] }; S.lg = id; S.lc[COMP[id].country] = id; S.open = null; S.pt = ''; S.plim = 30; };
D.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (b.id === 'theme') { const t = D.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; D.documentElement.dataset.theme = t; try { localStorage.setItem(THEME, t); } catch (er) { /* nada */ } paintTheme(); return; }
  if (dlg.contains(b)) {
    if ('dclose' in d) dlg.close();
    else if (d.dk) { S.dk = d.dk; S.dx = null; save(); dlgRender(); }
    else if (d.dx) { S.dx = +d.dx; dlgRender(); }
    return;
  }
  if (d.co) {
    if (COMP[S.lg]?.country !== d.co) { const l = S.lc[d.co]; setComp(COMP[l]?.country === d.co ? l : compsOf(d.co)[0].id); go(); }
    return;
  }
  if (d.lg) { if (S.lg !== d.lg) { setComp(d.lg); go(); } return; }
  if (d.go) { setComp(d.go); go(); scrollTo(0, 0); return; }
  if (d.nx) { S.ab[S.lg] = d.nx.split('|'); S.open = null; go(); return; }
  if (d.nxc) { S.ab[S.lg] = d.nxc.split('|'); S.open = null; save(); if (location.hash === '#comparar' || !location.hash) render(); else location.hash = 'comparar'; scrollTo(0, 0); return; }
  if (d.cs) { S.cs[d.cs] = d.v; S.open = null; go(); return; }
  if (d.rs) { S.rs[d.rs] = +d.v; go(); return; }
  if (d.cj) {
    const G = CALG; if (!G || G.id !== S.lg) return;
    const i = G.keys.indexOf(S.cj[S.lg] ?? G.next), k = d.cj === '-1' ? G.keys[Math.max(0, (i < 0 ? G.keys.indexOf(G.next) : i) - 1)]
      : d.cj === '+1' ? G.keys[Math.min(G.keys.length - 1, (i < 0 ? G.keys.indexOf(G.next) : i) + 1)] : d.cj;
    // la próxima jornada no se guarda: así, otro día se abre la que toque
    if (k === G.next) delete S.cj[S.lg]; else S.cj[S.lg] = k;
    go(); if (d.cj === '-1' || d.cj === '+1') $(`[data-cj="${d.cj}"]`)?.focus(); return;
  }
  if ('retry' in d) { for (const k in FAILED) delete FAILED[k]; if (idxErr) { location.reload(); return; } render(); return; }
  if (d.k) { S[d.k] = num(d.v); if (d.k === 'pn' || d.k === 'pp') S.plim = 30; go(); return; }
  if (d.per) { S.per[d.per] = d.v; if (S.open && d.per === S.open.c + S.open.k) S.open = null; go(); return; }
  if (d.o) { const [pk, x] = d.o.split('|'); S.cv[pk] = 'chart'; S.cl[pk] = +x; go(); keepCard(pk, `[data-cl="${pk}"][aria-pressed=true]`); return; }
  if (d.cv) { S.cv[d.cv] = d.v; go(); keepCard(d.cv); return; }
  if (d.cl) { S.cl[d.cl] = +d.v; go(); return; }
  if ('closeOpen' in d) { S.open = null; go(); return; }
  if (d.show) { const k = d.show; S.show = S.show.includes(k) ? S.show.filter(x => x !== k) : MET.map(m => m.k).filter(x => x === k || S.show.includes(x)); go(); return; }
  if (b.id === 'swap') { S.ab[S.lg] = [...S.ab[S.lg]].reverse(); S.open = null; go(); return; }
  if (d.ts) { S.ts = d.ts; go(); return; }
  if (d.ps) { S.ps = d.ps; S.plim = 30; go(); return; }
  if ('more' in d) { S.plim += 30; go(); return; }
  if (d.p) { openP(d.p); return; }
  if (d.team) { S.t[S.lg] = d.team; save(); if (location.hash === '#equipo') render(); else location.hash = 'equipo'; scrollTo(0, 0); }
});
D.addEventListener('change', e => {
  const t = e.target, ab = S.ab[S.lg];
  if (t.id === 'selA' || t.id === 'selB') { const i = t.id === 'selA' ? 0 : 1, j = 1 - i; if (t.value === ab[j]) ab[j] = ab[i]; ab[i] = t.value; S.open = null; go(); }
  else if (t.id === 'selT') { S.t[S.lg] = t.value; S.open = null; go(); }
  else if (t.id === 'selM') { S.tm = t.value; S.open = null; go(); }
  else if (t.id === 'selPT') { S.pt = t.value; S.plim = 30; go(); }
});
D.addEventListener('pointerover', e => { const g = e.target.closest && e.target.closest('g.bar'); if (g) showTip(g); });
D.addEventListener('pointerout', e => { const g = e.target.closest && e.target.closest('g.bar'); if (g && !g.contains(e.relatedTarget)) hideTip(); });
D.addEventListener('focusin', e => { const g = e.target.closest && e.target.closest('g.bar'); if (g) showTip(g); else hideTip(); });
D.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
addEventListener('scroll', hideTip, { passive: true });
dlg.addEventListener('close', () => { S.pl = null; hideTip(); });
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
addEventListener('hashchange', () => { S.open = null; render(); scrollTo(0, 0); });
render();
})();
