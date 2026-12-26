/* nba.js — Golmetría, baloncesto (NBA).
   Las mismas secciones que la web de fútbol: Analizar, Apuestas, Clasificación, Calendario, Equipos, Jugadores y
   Directo (rutas #analizar, #apuestas, #clasificacion, #calendario, #equipo, #jugadores, #directo). Arriba a la
   derecha, el menú del usuario lleva a Mis combinadas (#combinadas): los boletos guardados, seguidos en directo.
   Lee data/nba.json y data/nba-players.json, que genera update-nba.cjs cada día; Directo consulta ESPN al momento. */
(() => {
'use strict';
const D = document, $ = s => D.querySelector(s), $$ = s => [...D.querySelectorAll(s)];
const app = $('#app'), dlg = $('#dlg'), tip = $('#tip');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sum = a => a.reduce((s, v) => s + v, 0);
const avg = a => a.length ? sum(a) / a.length : 0;
const f1 = v => v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = (k, n) => n ? Math.round(100 * k / n) : 0;
const lum = h => { if (!/^#[0-9a-f]{6}$/i.test(h)) return .2; const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const add = (a, b) => a == null || b == null ? null : a + b;
const sub = (a, b) => a == null || b == null ? null : a - b;
const plural = (n, a, b = a + 's') => `${n} ${n === 1 ? a : b}`;

/* ---------- Datos ---------- */
const T = {};        // equipos
const SQP = {};      // jugador -> [nombre, dorsal, posición, nacimiento, equipo] (plantilla oficial)
let L = null, ERR = null, INFO = {}, LINES = {}, ODDS = {}, PROPS = {}, INJ = {};
const getJSON = f => fetch('data/' + f, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
function load() {
  ERR = null;
  Promise.all([getJSON('nba.json'), getJSON('nba-players.json').catch(() => null), getJSON('odds.json').catch(() => null), getJSON('nba-props.json').catch(() => null), getJSON('injuries.json').catch(() => null)])
    .then(([d, p, o, np, ij]) => { L = build(d, p); ODDS = o?.games ?? {}; PROPS = np?.games ?? {}; INJ = ij?.nba ?? {}; }).catch(e => { ERR = e.message; }).then(render);
}
const hexc = s => { const m = /([0-9a-f]{6})$/i.exec(s ?? ''); return m ? '#' + m[1] : ''; };
function teamObj(id, t) {
  const c1 = hexc(t.c) || '#55625a';
  let c2 = hexc(t.c2);
  if (!c2 || c2.toLowerCase() === c1.toLowerCase()) c2 = lum(c1) > .4 ? '#1a1a1a' : '#ffffff';
  return { id, n: t.n, s: t.s || t.n, ab: t.a || t.n.slice(0, 3).toUpperCase(), c1, c2, tx: lum(c1) > .4 ? '#111' : '#fff', logo: t.logo || '', conf: t.conf || '' };
}
// partido guardado -> estructura de la interfaz. p: puntos (con la prórroga), p1: 1ª mitad, pq: 1er cuarto,
// q: puntos de cada cuarto (y prórroga), x: el resto de estadísticas de cada cuarto, si se tienen
const XK = ['reb', 'ast', 'tp', 'ft', 'stl', 'blk', 'to', 'pf'];
function conv(r) {
  const side = k => {
    const q = r[k + 'q'], s = r[k + 's'] ?? {}, hx = r[k + 'x'];
    return { p: sum(q), p1: q[0] + q[1], pq: q[0], q, x: hx ? Object.fromEntries(XK.map((z, i) => [z, hx[i]])) : null, fg: s.fg, fga: s.fga, tp: s.tp, tpa: s.tpa, ft: s.ft, fta: s.fta, reb: s.reb, or: s.or, dr: s.dr,
      ast: s.ast, stl: s.stl, blk: s.blk, to: s.to, pf: s.pf, pip: s.pip, fb: s.fb };
  };
  return { id: r.id, h: r.h, a: r.a, dt: new Date(r.d), season: r.s, t: r.t, ot: Math.max(0, r.hq.length - 4), st: { h: side('h'), a: side('a') } };
}
const per = (m, c) => {
  const hs = m.h === c, F = hs ? m.st.h : m.st.a, A = hs ? m.st.a : m.st.h;
  return { m, c, home: hs, opp: hs ? m.a : m.h, F, A, pf: F.p, pa: A.p, res: F.p > A.p ? 'V' : 'D' };
};
function build(d, p) {
  for (const [tid, t] of Object.entries(d.teams)) T[tid] = teamObj(tid, t);
  const L = { id: 'nba', short: 'NBA', name: 'NBA', season: d.season, sn: d.seasonName, updated: d.updated };
  L.ms = d.matches.map(conv).sort((a, b) => b.dt - a.dt);
  L.byId = Object.fromEntries(L.ms.map(m => [m.id, m]));
  L.cur = L.ms.filter(m => m.season === L.season);
  L.teams = Object.values(T).sort((a, b) => a.n.localeCompare(b.n, 'es'));
  L.tm = {};
  for (const m of L.ms) { (L.tm[m.h] ??= []).push(per(m, m.h)); (L.tm[m.a] ??= []).push(per(m, m.a)); }
  L.next = (d.next ?? []).filter(n => T[n.h] && T[n.a]).map(n => ({ ...n, dt: new Date(n.d) }));
  L.cal = (d.cal ?? []).filter(f => T[f.h] && T[f.a]).map(f => ({ ...f, dt: new Date(f.d) })).sort((a, b) => a.dt - b.dt);
  // clasificación: [equipo, puesto, V, D, %, partidos por detrás, puntos a favor y en contra por partido, casa, fuera, últimos 10, racha]
  L.groups = (d.table ?? []).map(g => ({ name: g.name, conf: g.conf, rows: g.rows.filter(r => T[r[0]]).map((r, i) => ({ T: T[r[0]], seed: r[1] ?? i + 1, v: r[2], d: r[3], wp: r[4], gb: r[5],
    pf: r[6], pa: r[7], home: r[8], road: r[9], l10: r[10], strk: r[11] })) })).filter(g => g.rows.length);
  // jugadores: info [nombre, posición, dorsal, equipo]; línea por partido:
  // [id, titular, min, pts, tc, tc int., triples, triples int., tl, tl int., reb. of., reb. def., rebotes, asist., robos, tapones, pérdidas, faltas, +/-]
  INFO = p?.info ?? {}; LINES = p?.matches ?? {}; L.sq = p?.sq ?? {};
  for (const [tid, sq] of Object.entries(L.sq)) for (const [pid, name, num, pos, dob] of sq.l) SQP[pid] = [name, num, pos, dob, tid];
  L.hasPlayers = L.cur.some(m => LINES[m.id]);
  // partidos de cada jugador esta temporada, del más reciente al más antiguo
  L.pa = {};
  for (const m of L.cur) { const pm = LINES[m.id]; if (!pm) continue; for (const sd of ['h', 'a']) for (const l of pm[sd] ?? []) if (l[2] > 0) (L.pa[l[0]] ??= []).push({ x: per(m, sd === 'h' ? m.h : m.a), l }); }
  for (const k in L.pa) L.pa[k].sort((a, b) => b.x.m.dt - a.x.m.dt);
  return L;
}

/* ---------- Cálculos ---------- */
const isCur = m => m.season === L.season;
// partidos de un equipo: los n últimos (0: esta temporada), en casa, fuera o todos
const pick = (c, n, v) => {
  let a = L.tm[c] ?? [];
  if (n === 0) a = a.filter(x => isCur(x.m));
  if (v === 'home') a = a.filter(x => x.home); else if (v === 'away') a = a.filter(x => !x.home);
  return n ? a.slice(0, n) : a;
};
const POS = { G: 'Base/escolta', F: 'Alero/ala-pívot', C: 'Pívot' };
const pinfo = id => { const i = INFO[id], q = SQP[id]; return { id, name: q?.[0] || i?.[0] || '?', pos: q?.[2] || i?.[1] || '', num: q?.[1] || i?.[2] || '', t: q?.[4] || i?.[3] || '', dob: q?.[3] || '' }; };
const apps = pid => L.pa[pid] ?? [];

/* ---------- Estadísticas ---------- */
// valor de una estadística en el partido (ft, con la prórroga), en una mitad (1, 2) o en un cuarto (q1 a q4).
// La 2ª mitad cuenta la prórroga, si la hubo (como en las casas de apuestas); el 4º cuarto, no.
const PERI = { 1: [0, 2], 2: [2, 99], q1: [0, 1], q2: [1, 2], q3: [2, 3], q4: [3, 4] };
const V = (s, k, p) => {
  if (p === 'ft') return s[k] ?? null;
  const r = PERI[p], a = k === 'p' ? s.q : s.x?.[k];
  return r && a && a.length >= 4 ? sum(a.slice(r[0], r[1])) : null;
};
// líneas de las mitades y de los cuartos: alrededor de lo normal en la NBA esta temporada (las mismas para las dos
// mitades y para los cuatro cuartos, para poder compararlos)
const AUTOTH = {};
function autoTh(m, ps) {
  const key = m.k + ps.join(''); if (AUTOTH[key]) return AUTOTH[key];
  const base = L.cur.length >= 150 ? L.cur : L.ms.slice(0, 600);
  const vs = base.flatMap(z => [per(z, z.h), per(z, z.a)]).flatMap(x => ps.map(p => m.f(x, p))).filter(v => v != null).sort((a, b) => a - b);
  if (vs.length < 30) return AUTOTH[key] = [];
  const md = vs[vs.length >> 1], mu = avg(vs), sd = Math.sqrt(avg(vs.map(v => (v - mu) ** 2)));
  const step = [1, 2, 3, 5, 10].reduce((b, z) => Math.abs(z - sd / 2) < Math.abs(b - sd / 2) ? z : b, 1), c = Math.floor(md) + .5;
  return AUTOTH[key] = [-2, -1, 0, 1, 2].map(k => c + k * step).filter(v => v > 0);
}
const thOf = (m, p) => p === 'ft' ? m.th : autoTh(m, p === '1' || p === '2' ? ['1', '2'] : ['q1', 'q2', 'q3', 'q4']);
const PTS = { per: 1, th: [99.5, 104.5, 109.5, 114.5, 119.5, 124.5] };
// estadística de cada equipo (own) o del partido (los dos), en el periodo p
const own = k => (x, p) => V(x.F, k, p), both = k => (x, p) => add(V(x.F, k, p), V(x.A, k, p));
const MET = [
  { k: 'pt', n: 'Puntos en el partido', tot: 1, per: 1, f: both('p'), th: [209.5, 214.5, 219.5, 224.5, 229.5, 234.5],
    note: 'En el partido cuenta la prórroga, si la hubo (como en las casas de apuestas).' },
  { k: 'pf', n: 'Puntos anotados', ...PTS, f: (x, p) => V(x.F, 'p', p) },
  { k: 'pa', n: 'Puntos recibidos', ...PTS, f: (x, p) => V(x.A, 'p', p) },
  // diferencia de puntos: en cada partido, si ganó o perdió y por cuánto (valor: la diferencia)
  // en los cuartos, por 5 o más en vez de por 10 o más
  { k: 'mg', n: 'Diferencia de puntos', dif: 1, per: 1, f: (x, p) => sub(V(x.F, 'p', p), V(x.A, 'p', p)),
    rows: p => { const b = /^q/.test(p) ? 5 : 10; return [['w10', `Gana por ${b} o más`, `+${b} o más`, v => v >= b, `ganando por ${b} o más`], ['w1', `Gana por 1 a ${b - 1}`, `+1 a ${b - 1}`, v => v > 0 && v < b, `ganando por 1 a ${b - 1}`],
      ...(p === 'ft' ? [] : [['d', 'Empate', 'Empate', v => v === 0, 'empatando']]),
      ['l1', `Pierde por 1 a ${b - 1}`, `−1 a ${b - 1}`, v => v < 0 && v > -b, `perdiendo por 1 a ${b - 1}`], ['l10', `Pierde por ${b} o más`, `−${b} o más`, v => v <= -b, `perdiendo por ${b} o más`]]; },
    shown: (x, p) => `${V(x.F, 'p', p)}-${V(x.A, 'p', p)}` },
  { k: 'rf', n: 'Rebotes', per: 1, f: own('reb'), th: [38.5, 41.5, 44.5, 47.5, 50.5] },
  { k: 'rt', n: 'Rebotes en el partido', tot: 1, per: 1, f: both('reb'), th: [80.5, 84.5, 88.5, 92.5, 96.5] },
  { k: 'af', n: 'Asistencias', per: 1, f: own('ast'), th: [21.5, 24.5, 27.5, 30.5] },
  { k: 'at', n: 'Asistencias en el partido', tot: 1, per: 1, f: both('ast'), th: [46.5, 50.5, 54.5, 58.5] },
  { k: 'tf', n: 'Triples anotados', per: 1, f: own('tp'), th: [9.5, 11.5, 13.5, 15.5, 17.5] },
  { k: 'tt', n: 'Triples en el partido', tot: 1, per: 1, f: both('tp'), th: [21.5, 24.5, 27.5, 30.5] },
  { k: 'ff', n: 'Tiros libres anotados', per: 1, f: own('ft'), th: [13.5, 16.5, 19.5, 22.5] },
  { k: 'sf', n: 'Robos', per: 1, f: own('stl'), th: [5.5, 7.5, 9.5, 11.5] },
  { k: 'bf', n: 'Tapones', per: 1, f: own('blk'), th: [2.5, 4.5, 6.5] },
  { k: 'to', n: 'Pérdidas', per: 1, f: own('to'), th: [11.5, 13.5, 15.5, 17.5] },
  { k: 'fl', n: 'Faltas personales', per: 1, f: own('pf'), th: [17.5, 19.5, 21.5, 23.5] },
  { k: 'pz', n: 'Puntos en la zona', f: x => x.F.pip, th: [41.5, 46.5, 51.5, 56.5] },
];
const MK = Object.fromEntries(MET.map(m => [m.k, m]));
const DUEL = ['pf', 'pa', 'rf', 'af', 'tf', 'ff', 'sf', 'to'];
const FIG = [
  ['Gana el 1er cuarto', x => x.F.pq > x.A.pq],
  ['Va ganando al descanso', x => x.F.p1 > x.A.p1],
  ['Gana por 10 o más', x => x.F.p - x.A.p >= 10],
  ['Partido con prórroga', x => x.m.ot > 0],
];
// jugadores
const PV = { pts: l => l[3], reb: l => l[12], ast: l => l[13], tp: l => l[6], pra: l => l[3] + l[12] + l[13], stl: l => l[14], blk: l => l[15], ft: l => l[8] };
const PST = [
  { k: 'pts', n: 'Puntos', th: [4.5, 9.5, 14.5, 19.5, 24.5, 29.5, 34.5] },
  { k: 'reb', n: 'Rebotes', th: [2.5, 4.5, 6.5, 8.5, 10.5, 12.5] },
  { k: 'ast', n: 'Asistencias', th: [1.5, 3.5, 5.5, 7.5, 9.5] },
  { k: 'tp', n: 'Triples', th: [.5, 1.5, 2.5, 3.5, 4.5] },
  { k: 'pra', n: 'Pts + Reb + Ast', th: [9.5, 14.5, 19.5, 24.5, 29.5, 34.5, 39.5, 44.5] },
  { k: 'stl', n: 'Robos', th: [.5, 1.5, 2.5] },
  { k: 'blk', n: 'Tapones', th: [.5, 1.5, 2.5] },
  { k: 'ft', n: 'Tiros libres', th: [.5, 2.5, 4.5, 6.5] },
];
const PSTK = Object.fromEntries(PST.map(z => [z.k, z]));
const PCOLS = [['pj', 'PJ'], ['min', 'Min'], ['pts', 'Pts'], ['reb', 'Reb'], ['ast', 'Asist.'], ['tp', 'Triples'], ['stl', 'Robos'], ['blk', 'Tap.'], ['to', 'Pérd.'], ['fgp', '% TC']];

/* ---------- Estado ---------- */
const KEY = 'golmetria-nba-v1';
const S = { ab: null, t: null, cn: {}, cv: {}, cl: {}, cu: {}, per: {}, n: 10, venue: 'all', show: ['pt', 'pf', 'pa', 'mg', 'rf', 'af', 'tf', 'ff'], hid: [],
  tn: 10, tv: 'all', tm: 'pt', ts: 'pts', pn: 0, pt: '', pp: '', ps: 'pts', plim: 30, pl: null, dk: 'pts', dx: null, dn: 10, dv: 'pct', sqt: 0, xp: null, at: 'st', cj: null,
  slip: [], bm: 'c', bk: 0, bs: 10, bn: 10, bv: 'all', bt: 'main', bpm: 'pts', bpx: false, bp: 'h1', bx: 'm', gds: [], gg: [], gn: 10, gp: 90, gt: 'all', gou: 'all', gst: [], gpe: 'all', gav: 'all', gx: [], gord: [], gsig: '' };
try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); if (o && typeof o === 'object') Object.assign(S, o); } catch (e) { /* sin localStorage */ }
for (const k of ['cn', 'cv', 'cl', 'cu', 'per']) if (!S[k] || typeof S[k] !== 'object' || Array.isArray(S[k])) S[k] = {};
for (const k in S.per) if (S.per[k] === 'q') S.per[k] = 'q1';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...S, pl: null, xp: null })); } catch (e) { /* nada */ } };
S.pl = null; S.xp = null;
if (![5, 10, 0].includes(S.n)) S.n = 10;
if (![5, 10, 0].includes(S.dn)) S.dn = 10;
if (!['st', 'pl'].includes(S.at)) S.at = 'st';
if (!Array.isArray(S.hid)) S.hid = [];
if (!Array.isArray(S.show)) S.show = [];
// boleto: [{ h, a, m (mercado), o (opción), q (cuota escrita a mano, opcional) }]
if (!Array.isArray(S.slip)) S.slip = [];
S.slip = S.slip.filter(b => b && typeof b === 'object' && ['h', 'a', 'm', 'o'].every(k => typeof b[k] === 'string')).slice(0, 40);
if (!['c', 's', 'm'].includes(S.bm)) S.bm = 'c';
if (!Number.isInteger(S.bk)) S.bk = 0;
if (![5, 10, 0].includes(S.bn)) S.bn = 10;
if (!['all', 'split'].includes(S.bv)) S.bv = 'all';
S.bpx = S.bpx === true;
if (!['m', 'g'].includes(S.bx)) S.bx = 'm';
if (![3, 5, 10, 15, 20].includes(S.gn)) S.gn = 10;
if (![60, 70, 80, 90, 100].includes(S.gp)) S.gp = 90;
delete S.gc; // «Revisar con el cálculo» ya no existe
if (!Array.isArray(S.gds)) S.gds = [];
if (!Array.isArray(S.gg)) S.gg = [];
for (const k of ['gx', 'gord']) if (!Array.isArray(S[k])) S[k] = [];
if (typeof S.gsig !== 'string') S.gsig = '';
delete S.gd; delete S.gk; delete S.gw;
if (!['all', 'p', 't'].includes(S.gt)) S.gt = 'all';
if (!['all', 'o', 'u'].includes(S.gou)) S.gou = 'all';
if (!['all', 'ft', 'per'].includes(S.gpe)) S.gpe = 'all';
if (!['all', 'ok'].includes(S.gav)) S.gav = 'all';
if (!Array.isArray(S.gst)) S.gst = [];
// al abrir la web (o una pestaña nueva) Analizar empieza en el próximo partido
try { if (!sessionStorage.getItem(KEY)) { S.ab = null; sessionStorage.setItem(KEY, '1'); } } catch (e) { /* sin sessionStorage */ }
function defPair() {
  const now = Date.now() - 2 * 36e5, n = L.next.find(x => x.dt >= now) ?? L.next[0]; if (n) return [n.h, n.a];
  const r = L.groups[0]?.rows; if (r?.length >= 2) return [r[0].T.id, r[1].T.id];
  return L.teams.slice(0, 2).map(t => t.id);
}
function fix() {
  const ok = c => !!c && !!T[c];
  if (!Array.isArray(S.ab) || S.ab.length !== 2 || !S.ab.every(ok) || S.ab[0] === S.ab[1]) S.ab = defPair();
  if (!ok(S.t)) S.t = S.ab[0];
  if (S.pt && !T[S.pt]) S.pt = '';
  if (!MK[S.tm]) S.tm = 'pt';
  if (!PSTK[S.dk]) S.dk = 'pts';
  S.show = S.show.filter(k => MK[k]);
}

/* ---------- Piezas ---------- */
const ICON = {
  ticket: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/></svg>',
  swap: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h15l-4-4M20 16H5l4 4"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  pct: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 19L19 5"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/></svg>',
  sun: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>',
  moon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
  bars: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 20V12M12 20V5M19 20v-9M3 20h18"/></svg>',
  cal: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  shirt: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M8 3h2.2a1.8 1.8 0 0 0 3.6 0H16c.2 2.6 1.4 4 3 4.6V21H5V7.6C6.6 7 7.8 5.6 8 3z"/></svg>',
  cmp: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 20V11M12 20V4M19 20v-6"/></svg>',
};
const arrowI = d => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const usFlag = (w = 24) => `<svg class="flag" width="${w}" height="${Math.round(w * 2 / 3)}" viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#fff"/>${[0, 2, 4, 6, 8, 10, 12].map(i => `<rect y="${(i * 20 / 13).toFixed(2)}" width="30" height="${(20 / 13).toFixed(2)}" fill="#b22234"/>`).join('')}<rect width="12" height="${(140 / 13).toFixed(2)}" fill="#3c3b6e"/></svg>`;
const TT = id => T[id] ?? { id, n: '?', s: '?', ab: '?', c1: '#55625a', c2: '#ffffff', tx: '#fff', logo: '' };
const badge = (t, s = 40) => `<span class="bdg" style="width:${s}px;height:${s}px;background:${t.c1};border-color:${t.c2};color:${t.tx};font-size:${Math.max(8, Math.round(s * (t.ab.length > 3 ? .25 : .32)))}px" aria-hidden="true">${esc(t.ab)}${t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy" onload="this.classList.add('ok')" onerror="this.remove()">` : ''}</span>`;
// Cada jugador se dibuja como su camiseta de baloncesto vista por detrás, con los colores del equipo, el apellido y el dorsal.
const backName = n => { const w = String(n || '').trim().split(/\s+/); let x = w.length > 1 ? w.slice(1).join(' ') : w[0] || ''; if (x.length > 13 && w.length > 2) x = w[w.length - 1]; return x.toUpperCase(); };
const shirt = (t, num, name) => {
  const nm = name ? backName(name) : '', n = String(num || '');
  return `<svg class="shirt" viewBox="0 0 100 100" aria-hidden="true"><path d="M27 4H39Q50 13 61 4H73Q73 22 87 29V96Q50 99 13 96V29Q27 22 27 4Z" fill="${t.c1}" stroke="${t.c2}" stroke-width="2.5" stroke-linejoin="round"/>`
    + `<path d="M39 4Q50 13 61 4M73 4Q73 22 87 29M27 4Q27 22 13 29" fill="none" stroke="${t.c2}" stroke-width="4.5" stroke-linecap="round"/>`
    + (nm ? `<text x="50" y="${n ? 38 : 60}" text-anchor="middle" font-size="${nm.length > 10 ? 10 : nm.length > 7 ? 12 : 13.5}" font-weight="700" letter-spacing=".6" fill="${t.tx}"${nm.length > 11 ? ' textLength="60" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(nm)}</text>` : '')
    + (n ? `<text x="50" y="${nm ? 82 : 76}" text-anchor="middle" font-size="${n.length > 2 ? 28 : 40}" font-weight="700" fill="${t.tx}">${esc(n)}</text>` : '') + '</svg>';
};
const pav = (id, t, num, cls = '', name = '') => `<span class="pav${cls ? ' ' + cls : ''}" style="--c1:${t.c1}" aria-hidden="true">${shirt(t, num, cls ? '' : name)}</span>`;
const age = dob => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(dob || ''); if (!m) return null; const n = new Date(); let a = n.getFullYear() - +m[1]; if (n.getMonth() + 1 < +m[2] || (n.getMonth() + 1 === +m[2] && n.getDate() < +m[3])) a--; return a; };
const rs = r => `<span class="rs ${r}" title="${{ V: 'Victoria', D: 'Derrota' }[r]}">${r}</span>`;
const seg = (k, opts, cur, label, attr = 'k') => `<div class="seg" role="group" aria-label="${esc(label)}">${opts.map(([v, t]) => `<button type="button" data-${attr}="${esc(k)}" data-v="${esc(v)}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join('')}</div>`;
const tOpts = () => L.teams.map(t => `<option value="${esc(t.id)}">${esc(t.n)}</option>`).join('');
const cnt = l => { const o = { V: 0, D: 0 }; for (const x of l) o[x.res]++; return o; };
const sc = m => `${m.st.h.p}-${m.st.a.p}`;
const otTxt = m => m.ot ? (m.ot > 1 ? `${m.ot} prórrogas` : 'prórroga') : '';
const ssl = m => `${(m.season - 1) % 100}/${m.season % 100}`;
const fd = m => m.dt.toLocaleDateString('es-ES', isCur(m) ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: '2-digit' });
const fdt = d => `${d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
const dash = v => v == null ? '—' : v;
const signed = v => { const t = Number.isInteger(v) ? String(Math.abs(v)) : f1(Math.abs(v)); return v > 0 ? '+' + t : v < 0 ? '−' + t : '0'; };
const eyebrow = () => `<p class="eyebrow">${usFlag(20)}<span>NBA · temporada ${esc(L.sn)}</span></p>`;
const loadingBox = (t = 'Cargando estadísticas…') => `<p class="wrap loading mut">${esc(t)}</p>`;
const errBox = e => `<div class="wrap sec"><p class="empty">No se han podido cargar los datos (${esc(e)}). <button type="button" class="more sm" data-retry>Reintentar</button></p></div>`;
let PEND = [];

function sentence(m, a, b, A, B, na, nb) {
  if (!na || !nb) return 'Sin partidos suficientes para comparar.';
  if (Math.abs(a - b) < .05) return 'Los dos equipos promedian prácticamente lo mismo.';
  const [hi, lo, H, Lo] = a > b ? [a, b, A, B] : [b, a, B, A];
  if (lo === 0) return `<b>${esc(H.n)}</b> promedia ${f1(hi)} y ${esc(Lo.n)}, 0.`;
  return `<b>${esc(H.n)}</b> promedia un ${Math.round((hi / lo - 1) * 100)}% más que ${esc(Lo.n)}.`;
}
// filas de una tarjeta: [id, texto, texto corto, prueba, «con ...»]; las normales son líneas «Más de X»
const lineRow = (x, und) => und ? [x, `Menos de ${f1(x)}`, `Menos ${f1(x)}`, v => v < x, `con menos de ${f1(x)}`] : [x, `Más de ${f1(x)}`, `+${f1(x)}`, v => v > x, `con más de ${f1(x)}`];
const rowsOf = (m, p, und) => m.rows ? m.rows(p) : thOf(m, p).map(x => lineRow(x, und));
const hasPer = (m, sides) => !!m.per && sides.some(s => s.l.some(x => m.f(x, '1') != null));
const perOf = (m, sides, pk) => hasPer(m, sides) && PERI[S.per[pk]] ? S.per[pk] : 'ft';
const PERN = { 1: '1ª mitad', 2: '2ª mitad', q1: '1er cuarto', q2: '2º cuarto', q3: '3er cuarto', q4: '4º cuarto' };
const perTxt = p => PERN[p] ? ' · ' + PERN[p] : '';
// Partido, 1ª y 2ª mitad y, debajo, los cuatro cuartos
const perSeg = (pk, p, name) => {
  const b = (v, t, lab) => `<button type="button" data-per="${pk}" data-v="${v}" aria-pressed="${p === v}"${lab ? ` aria-label="${lab}"` : ''}>${t}</button>`;
  return `<div class="pers"><div class="seg" role="group" aria-label="${esc('Periodo de ' + name)}">${b('ft', 'Partido')}${b('1', '1ª mitad')}${b('2', '2ª mitad')}</div>
    <div class="qseg"><span>Cuartos</span><div class="seg" role="group" aria-label="${esc('Cuarto de ' + name)}">${['q1', 'q2', 'q3', 'q4'].map((v, i) => b(v, `${i + 1}º`, PERN[v])).join('')}</div></div></div>`;
};
const perNote = p => p === '2' ? 'La 2ª mitad cuenta la prórroga, si la hubo (como en las casas de apuestas).' : p === 'q4' ? 'El 4º cuarto no cuenta la prórroga.' : '';
// win: partidos de esta tarjeta ({ n: 5, 10 o 0 }), elegidos en la propia tarjeta (Analizar)
function statCard(m, sides, ctx, win) {
  const pk = ctx + m.k, hp = hasPer(m, sides);
  const und = !m.dif && S.cu[pk] === 1, p = perOf(m, sides, pk), R = rowsOf(m, p, und);
  // abierta desde «Analizar» del generador: también la línea de la apuesta, si la tarjeta no la tiene
  const G = GX && GX.pk === pk && GX.p === p && GX.ab === sides.map(s => s.T.id).join('|') ? GX : null;
  if (G?.x != null && !m.dif && !R.some(r => r[0] === G.x)) { R.push(lineRow(G.x, und)); R.sort((a, b) => a[0] - b[0]); }
  const vals = sides.map(s => s.l.map(x => ({ x, v: m.f(x, p) })).filter(o => o.v != null));
  const av = vals.map(a => avg(a.map(o => o.v)));
  const cnt2 = (i, r) => { const n = vals[i].length, k = vals[i].filter(o => r[3](o.v)).length; return { n, k, pc: pct(k, n) }; };
  // abierta desde «Analizar» del generador (con sus mismos partidos): de dónde sale el porcentaje de la apuesta.
  // En las de un equipo, el generador mezcla lo de ese equipo y lo de los rivales del otro (sw: mirar al rival).
  let gnote = '';
  if (G && win?.n === G.n && S.venue === G.v && und === G.u) {
    const rr = j => R.find(r => String(r[0]) === String(G.r ? G.r[j] : G.x));
    const one = (i, r, sw) => { const l = sides[i].l.map(x => m.f(sw ? { ...x, F: x.A, A: x.F } : x, p)).filter(v => v != null), k = l.filter(r[3]).length; return { k, n: l.length, pc: pct(k, l.length) }; };
    const ra = rr(0), rb = rr(1), a = ra && one(0, ra, G.sw[0]), b = rb && one(1, rb, G.sw[1]);
    if (a?.n && b?.n) {
      const A = esc(sides[0].T.n), B = esc(sides[1].T.n), f = o => `${o.pc}%, ${o.k} de ${o.n}`;
      gnote = `<p class="gnote">En el generador sale un <b>${Math.round((a.k / a.n + b.k / b.n) * 50)}%</b>: la media de ${G.r ? `${A} ${esc(ra[4])} (${f(a)}) y ${B} ${esc(rb[4])} (${f(b)})`
        : G.sw[0] ? `los rivales de ${A} en sus partidos (${f(a)}) y ${B} (${f(b)})` : G.sw[1] ? `${A} (${f(a)}) y los rivales de ${B} en sus partidos (${f(b)})` : `los dos equipos (${f(a)} y ${f(b)})`}.</p>`;
    }
  }
  const wins = i => cnt2(i, [0, '', '', v => v > 0]);
  let top;
  if (m.dif) {
    const w = sides.map((_, i) => wins(i)), verb = p === 'ft' ? 'Gana' : 'Va ganando';
    if (sides.length === 2) {
      const [a, b] = w.map(x => x.pc), t = a + b;
      top = `<div class="avg"><span><i class="dot" style="background:var(--a)"></i><b class="num">${w[0].n ? a + '%' : '—'}</b></span><div class="split" aria-hidden="true"><i class="s1" style="flex:${t ? a : 1}"></i><i class="s2" style="flex:${t ? b : 1}"></i></div><span><b class="num">${w[1].n ? b + '%' : '—'}</b><i class="dot" style="background:var(--b)"></i></span></div>
      <p class="sent">${w[0].n && w[1].n ? `${verb}${perTxt(p) ? ` (${perTxt(p).slice(3)})` : ''}: <b>${esc(sides[0].T.n)}</b> en ${w[0].k} de ${plural(w[0].n, 'partido')} y <b>${esc(sides[1].T.n)}</b> en ${w[1].k} de ${w[1].n}.` : 'Sin partidos suficientes para comparar.'}</p>`;
    } else {
      top = `<div class="avg"><span><b class="num">${w[0].n ? w[0].pc + '%' : '—'}</b> <span class="mut">${p === 'ft' ? 'ganados' : 'yendo por delante'}</span></span><span></span><span class="mut">Diferencia media: <b>${w[0].n ? signed(Math.round(av[0] * 10) / 10) : '—'}</b></span></div>
      <p class="sent">${w[0].n ? `<b>${esc(sides[0].T.n)}</b> ${p === 'ft' ? 'gana' : 'va por delante'} en ${w[0].k} de ${plural(w[0].n, 'partido')}.` : 'Sin partidos con este dato.'}</p>`;
    }
  } else if (sides.length === 2) {
    const [a, b] = av, t = a + b;
    top = `<div class="avg"><span><i class="dot" style="background:var(--a)"></i><b class="num">${vals[0].length ? f1(a) : '—'}</b></span><div class="split" aria-hidden="true"><i class="s1" style="flex:${t ? a : 1}"></i><i class="s2" style="flex:${t ? b : 1}"></i></div><span><b class="num">${vals[1].length ? f1(b) : '—'}</b><i class="dot" style="background:var(--b)"></i></span></div>
    <p class="sent">${sentence(m, a, b, sides[0].T, sides[1].T, vals[0].length, vals[1].length)}</p>`;
  } else {
    const a = av[0], la = sides[0].lav(p), d = la ? Math.round((a / la - 1) * 100) : 0;
    top = `<div class="avg"><span><b class="num">${vals[0].length ? f1(a) : '—'}</b> <span class="mut">de media</span></span><span></span><span class="mut">Media de la NBA: <b>${la ? f1(la) : '—'}</b></span></div>
    <p class="sent">${vals[0].length && la ? (Math.abs(d) < 2 ? `<b>${esc(sides[0].T.n)}</b> está en la media de la NBA.` : `<b>${esc(sides[0].T.n)}</b> está un ${Math.abs(d)}% ${d > 0 ? 'por encima' : 'por debajo'} de la media de la NBA.`) : vals[0].length ? '' : 'Sin partidos con este dato.'}</p>`;
  }
  // porcentajes (tabla «Más de X») o gráfica partido a partido
  const mode = S.cv[pk] === 'chart' ? 'chart' : 'pct';
  const tabs = `<div class="seg vt" role="group" aria-label="${esc(`Ver ${m.n} como`)}">${[['pct', ICON.pct, 'Porcentajes'], ['chart', ICON.bars, 'Gráfica']].map(([v, ic, t]) =>
    `<button type="button" data-cv="${pk}" data-v="${v}" aria-pressed="${mode === v}">${ic}<span>${t}</span></button>`).join('')}</div>`;
  const missN = sides.reduce((a, s, i) => a + s.l.length - vals[i].length, 0);
  const miss = missN ? `<p class="mut miss">No hay este dato en ${plural(missN, 'partido')}: se cuentan solo los que lo tienen.</p>` : '';
  let body;
  if (mode === 'pct') {
    const rows = R.map(r => `<tr><th scope="row">${esc(r[1])}</th>${sides.map((s, i) => {
      const { n, k, pc } = cnt2(i, r);
      return `<td><button type="button" class="cell${pc >= 70 ? ' hi' : ''}" style="--p:${Math.max(pc, 3)}%" data-o="${pk}|${r[0]}" aria-label="${esc(`${s.T.n}, ${r[1].toLowerCase()}: ${k} de ${n} partidos. Ver gráfica`)}" ${n ? '' : 'disabled'}>${n ? pc + '%' : '—'}<small>${k}/${n}</small></button></td>`;
    }).join('')}</tr>`).join('');
    body = `<table class="thr${m.dif ? ' wide' : ''}"><thead><tr><td></td>${sides.map(s => `<th scope="col"><span class="tn">${badge(s.T, 22)}${esc(s.T.ab)}</span></th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    ${miss}<p class="mut hint">Pulsa un porcentaje para ver su gráfica partido a partido.</p>`;
  } else {
    const mu = avg(av.filter((_, i) => vals[i].length));
    const r = R.find(o => String(o[0]) === String(S.cl[pk])) ?? (m.dif ? R[0] : R.reduce((b, o) => Math.abs(o[0] - mu) < Math.abs(b[0] - mu) ? o : b, R[0]));
    const chips = `<div class="lines" role="group" aria-label="${m.dif ? 'Ver partidos' : 'Línea'}">${R.map(o => `<button type="button" class="lc" data-cl="${pk}" data-v="${o[0]}" aria-pressed="${o === r}" aria-label="${esc(`${o[1]}: ${sides.map((s, i) => { const c = cnt2(i, o); return `${s.T.n} ${c.n ? c.pc + '%' : 'sin datos'}`; }).join(', ')}`)}"><b>${esc(o[2])}</b><span>${sides.map((s, i) => { const c = cnt2(i, o); return `<i style="color:${s.col}">${c.n ? c.pc + '%' : '—'}</i>`; }).join('')}</span></button>`).join('')}</div>`;
    const charts = sides.map((s, i) => {
      const list = [...vals[i]].reverse(), { n, k, pc } = cnt2(i, r);
      if (!n) return `<div class="ch1"><div class="chh"><span class="tn">${badge(s.T, 22)}<b>${esc(s.T.n)}</b></span></div><p class="empty">Sin partidos con este dato.</p></div>`;
      const items = list.map(({ x: xx, v }) => {
        const O = TT(xx.opp), hn = TT(xx.m.h).n, an = TT(xx.m.a).n, nt = otTxt(xx.m), sv = m.shown ? m.shown(xx, p) : v;
        return { v, lab: m.dif ? signed(v) : v, ok: r[3](v), code: O.ab, c1: O.c1, c2: O.c2, logo: O.logo,
          aria: `${fd(xx.m)}, ${xx.home ? 'en casa' : 'fuera'} contra ${O.n}: ${m.dif ? `${sv}` : v}`,
          tip: `<b>${esc(fd(xx.m))}</b>${isCur(xx.m) ? '' : ' · temp. ' + ssl(xx.m)}<br>${esc(hn)} ${sc(xx.m)} ${esc(an)}${nt ? `<br><small>${esc(nt)}</small>` : ''}<br>${m.dif ? `Puntos${perTxt(p)} (${esc(s.T.ab)}-${esc(O.ab)}): <b>${esc(sv)}</b>` : `${esc(m.n)}${perTxt(p)}: <b>${v}</b>`}`,
          row: [fd(xx.m), `${hn} ${sc(xx.m)} ${an}`, sv] };
      });
      PEND.push({ items, x: m.dif ? 0 : r[0], dif: !!m.dif, col: s.col, label: `${s.T.n}: ${m.n} por partido, ${r[4]} en ${k} de ${n}` });
      return `<div class="ch1"><div class="chh"><span class="tn">${badge(s.T, 22)}<b>${esc(s.T.n)}</b></span><span class="chp"><b style="color:${s.col}">${pc}%</b> <span class="mut">· ${k} de ${n} ${esc(r[4])}</span></span></div>
       <div class="chart" data-c="${PEND.length - 1}"></div>
       <details class="rows"><summary>Ver datos de cada partido</summary><div class="scroll"><table class="tbl"><thead><tr><th>Fecha</th><th class="l">Partido</th><th>${m.dif ? 'Puntos' : esc(m.n)}</th></tr></thead><tbody>${[...items].reverse().map(it => `<tr><td>${esc(it.row[0])}</td><td class="l">${esc(it.row[1])}</td><td>${esc(it.row[2])}${it.ok ? ' ✓' : ''}</td></tr>`).join('')}</tbody></table></div></details></div>`;
    }).join('');
    const sw = `<i style="background:${sides.length > 1 ? 'linear-gradient(90deg,var(--a) 50%,var(--b) 50%)' : sides[0].col}"></i>`;
    body = `${chips}${charts}
    <div class="lgd">${m.dif ? `<span>${sw}${esc(r[1])}</span><span><i style="background:var(--sub)"></i>El resto</span>` : `<span>${sw}${und ? 'Por debajo de la línea' : 'Supera la línea'}</span><span><i style="background:var(--sub)"></i>${und ? 'La supera' : 'No la supera'}</span><span><i class="dash"></i>Línea ${f1(r[0])}</span>`}</div>
    ${miss}<p class="mut hint">${m.dif ? 'Cada barra es la diferencia de puntos con el rival: hacia arriba, ganando; hacia abajo, perdiendo. Pulsa una barra para ver el partido.' : 'Pulsa otra línea para ver su porcentaje, o una barra para ver el partido.'} Del partido más antiguo (izquierda) al más reciente.</p>`;
  }
  const wseg = win ? seg(pk, [[5, 'Últ. 5'], [10, 'Últ. 10'], [0, 'Temp.']], win.n, `Partidos de ${m.n}`, 'cn') : '';
  const useg = m.dif ? '' : seg(pk, [[0, 'Más de'], [1, 'Menos de']], und ? 1 : 0, `Contar ${m.n} por encima o por debajo de la línea`, 'cu');
  return `<article class="card stat${win?.hot ? ' hot' : ''}" id="st-${pk}"><div class="hd"><h3>${esc(m.n)}${win?.hot ? '<span class="htag">Destacada</span>' : ''}</h3>${tabs}</div>
  ${hp ? perSeg(pk, p, m.n) : ''}<div class="pseg">${wseg}${useg}</div>
  ${gnote}${top}${m.note && p === 'ft' ? `<p class="mut snote">${esc(m.note)}</p>` : perNote(p) ? `<p class="mut snote">${perNote(p)}</p>` : ''}${body}</article>`;
}

/* ---------- Lo más destacado (Analizar) ---------- */
// Una línea («más de X» o «menos de X») que se cumple en al menos el 70% de los partidos elegidos y al menos 15 puntos
// más que lo normal en la NBA esta temporada. De cada estadística se queda la línea que más destaca. En las del
// partido cuentan los partidos de los dos equipos juntos y cada uno tiene que llegar al 60%. Hacen falta 4 partidos.
const HOT = 70, HOT1 = 60, LIFT = 15, BV = {};
function baseRate(m, p, r, under) {
  const vs = BV[`${m.k}|${p}`] ??= (L.cur.length >= 150 ? L.cur : L.ms.slice(0, 600)).flatMap(x => [per(x, x.h), per(x, x.a)]).map(x => m.f(x, p)).filter(v => v != null);
  return vs.length >= 30 ? pct(vs.filter(v => r[3](v) !== under).length, vs.length) : null;
}
function hotPats(m, sides, p) {
  const R = rowsOf(m, p), vals = sides.map(s => s.l.map(x => m.f(x, p)).filter(v => v != null));
  const out = [];
  for (const g of m.tot && sides.length === 2 ? [[0, 1]] : sides.map((_, i) => [i])) {
    if (g.some(i => vals[i].length < 4)) continue;
    const at = (r, under) => {
      const pp = g.map(i => { const n = vals[i].length, k = vals[i].filter(v => r[3](v) !== under).length; return { i, n, k, pc: pct(k, n) }; });
      const n = sum(pp.map(o => o.n)), k = sum(pp.map(o => o.k)), pc = pct(k, n), base = baseRate(m, p, r, under);
      return { m, p, r, under, per: pp, n, k, pc, base, lift: base == null ? 0 : pc - base };
    };
    const ok = o => o.pc >= HOT && o.per.every(q => q.pc >= HOT1) && (o.base == null ? o.pc >= 80 : o.lift >= LIFT);
    const cand = [...R.filter(r => r[0] !== 'd').map(r => at(r, false)), ...(m.dif ? [] : R.map(r => at(r, true)))].filter(ok);
    const best = cand.reduce((b, o) => !b || o.pc + o.lift > b.pc + b.lift ? o : b, null);
    if (best) out.push(best);
  }
  return out;
}
const hotLine = o => o.under ? `Menos de ${f1(o.r[0])}` : o.r[1];
function hotCard(list, sides) {
  const head = `<div class="hd"><div><h2>Lo más destacado</h2><p class="mut">${list.length
    ? 'Lo que más se repite en los partidos de los dos equipos (70% o más) y se sale de lo normal en la NBA, de mayor a menor porcentaje. Pulsa uno para ver su gráfica.'
    : 'Ninguna estadística se repite en el 70% de los partidos elegidos más de lo normal en la NBA. Prueba con otros partidos (últimos 5, 10 o temporada).'}</p></div></div>`;
  if (!list.length) return `<article class="card hotc">${head}</article>`;
  return `<article class="card hotc">${head}<ol class="hl">${list.map((o, j) => {
    const one = o.per.length === 1, Tm = one ? sides[o.per[0].i].T : null, line = hotLine(o);
    const who = one ? Tm.n : 'los dos equipos', col = one ? sides[o.per[0].i].col : 'linear-gradient(90deg,var(--a),var(--b))';
    return `<li><button type="button" class="hli" data-hl="${o.m.k}|${o.r[0]}|${o.under ? 1 : 0}" aria-label="${esc(`${o.m.n}, ${who}: ${line.toLowerCase()} en el ${o.pc}% de los partidos, ${o.k} de ${o.n}${o.base == null ? '' : `; lo normal es un ${o.base}%`}. Ver gráfica`)}">
      <span class="hlr">${j + 1}</span>
      <span class="hlt"><b>${esc(o.m.n)}</b><span class="tn">${one ? badge(Tm, 18) : sides.map(s => badge(s.T, 18)).join('')}${esc(one ? Tm.ab : 'Los dos')} · ${esc(line)}</span></span>
      <span class="hlp"><b class="num">${o.pc}%</b><small>${o.per.map(q => `${one ? '' : esc(sides[q.i].T.ab) + ' '}${q.k}/${q.n}`).join(' · ')}</small>${o.base == null ? '' : `<small>Lo normal: ${o.base}%</small>`}</span>
      <span class="hlb" aria-hidden="true"><i style="width:${o.pc}%;background:${col}"></i></span></button></li>`;
  }).join('')}</ol></article>`;
}

/* ---------- Gráfico de barras por partido ---------- */
const barDown = (x, y, w, h, r) => `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`;
const barPath = (x, y, w, h, r) => `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
function draw(el) {
  const sp = el._spec; if (!sp) return;
  const W2 = el.clientWidth; if (!W2) return;
  const H = el.clientHeight || 236, top = 22, bot = 52, n = sp.items.length, ph = H - top - bot, pad = 4, slot = (W2 - 2 * pad) / n, bw = Math.min(24, slot * .62);
  const vs = sp.items.map(i => i.v), hi = Math.max(sp.dif ? 1 : sp.x + 1, ...vs) * 1.1, lo = sp.dif ? Math.min(0, ...vs) * 1.1 : 0;
  const lh = lo < 0 ? 16 : 0, yy = v => top + (ph - lh) * (hi - v) / (hi - lo), y0 = yy(0);
  let s = `<svg width="${W2}" height="${H}" viewBox="0 0 ${W2} ${H}" role="img" aria-label="${esc(sp.label)}">`;
  sp.items.forEach((it, i) => {
    const cx = pad + slot * (i + .5), bh = Math.abs(yy(it.v) - y0), yb = it.v >= 0 ? y0 - bh : y0, fill = it.ok ? sp.col : 'var(--sub)';
    s += `<g class="bar" tabindex="0" data-i="${i}" role="img" aria-label="${esc(it.aria)}"><rect class="hit" x="${cx - slot / 2 + 1}" y="2" width="${slot - 2}" height="${H - 4}" rx="6"/>`;
    if (bh > 0 && it.v > 0) s += `<path d="${barPath(cx - bw / 2, yb, bw, bh, Math.min(4, bh))}" fill="${fill}"/>`;
    else if (bh > 0) s += `<path d="${barDown(cx - bw / 2, yb, bw, bh, Math.min(4, bh))}" fill="${fill}"/>`;
    else if (sp.dif) s += `<rect x="${cx - bw / 2}" y="${y0 - 1.5}" width="${bw}" height="3" rx="1.5" fill="${fill}"/>`;
    if (slot >= 16) s += `<text class="bv" x="${cx}" y="${it.v < 0 ? yb + bh + 13 : yb - 6}">${it.lab ?? it.v}</text>`;
    const r = Math.max(4, Math.min(11, slot / 2 - 2)), cy = top + ph + 16;
    if (it.logo && r >= 7) s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="var(--line)" stroke-width="1" data-f="${esc(it.c1)}" data-s="${esc(it.c2)}"/><image href="${esc(it.logo)}" x="${cx - r * .78}" y="${cy - r * .78}" width="${r * 1.56}" height="${r * 1.56}" preserveAspectRatio="xMidYMid meet" onerror="var c=this.previousElementSibling;c.setAttribute('fill',c.dataset.f);c.setAttribute('stroke',c.dataset.s);c.setAttribute('stroke-width','2');this.remove()"/>`;
    else s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${it.c1}" stroke="${it.c2}" stroke-width="2"/>`;
    if (slot >= String(it.code).length * 6.5 + 8) s += `<text class="bx" x="${cx}" y="${top + ph + 44}">${esc(it.code)}</text>`;
    s += '</g>';
  });
  const ty = yy(sp.x);
  s += `<line class="ax" x1="${pad}" x2="${W2 - pad}" y1="${y0}" y2="${y0}"/>${sp.dif ? '' : `<line class="ref" x1="${pad}" x2="${W2 - pad}" y1="${ty}" y2="${ty}"/>`}</svg>`;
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
function nextStrip(what = 'analizarlo') {
  const l = L.next.slice(0, 15); if (!l.length) return '';
  const [ca, cb] = S.ab;
  return `<p class="nxl">Próximos partidos · pulsa uno para ${what}</p><div class="nx" role="group" aria-label="Próximos partidos">${l.map(n => {
    const H = TT(n.h), A = TT(n.a);
    return `<button type="button" class="nxi" data-nx="${esc(n.h)}|${esc(n.a)}" aria-pressed="${n.h === ca && n.a === cb}" aria-label="${esc(`${H.n} contra ${A.n}, ${fdt(n.dt)}`)}"><small>${esc(fdt(n.dt))}</small><span>${badge(H, 22)}${esc(H.ab)}<i>-</i>${esc(A.ab)}${badge(A, 22)}</span></button>`;
  }).join('')}</div>`;
}
function nextCard(max = 10) {
  if (!L.next.length) return '';
  return `<article class="card"><div class="hd"><div><h2>Próximos partidos</h2><p class="mut">Pulsa «Analizar» para ver las estadísticas de los dos equipos y de sus jugadores. Primero, el equipo que juega en casa.</p></div></div>
  <ol class="ml nl">${L.next.slice(0, max).map(n => `<li><span class="d">${esc(fdt(n.dt).replace(' · ', ', '))}</span><span class="tn" style="flex-wrap:wrap;gap:4px 8px">${badge(TT(n.h), 22)}${esc(TT(n.h).n)} <span class="mut">-</span> ${esc(TT(n.a).n)} ${badge(TT(n.a), 22)}</span><button type="button" class="more sm" data-nxc="${esc(n.h)}|${esc(n.a)}">Analizar</button></li>`).join('')}</ol></article>`;
}

/* ---------- Analizar: estadísticas de los dos equipos y sus jugadores ---------- */
const pickHead = what => `${eyebrow()}
    <h1>${esc(TT(S.ab[0]).n)} <span class="vs">vs</span> ${esc(TT(S.ab[1]).n)}</h1>
    ${nextStrip(what)}
    <div class="pick"><label class="fld"><span>Equipo local</span><select id="selA">${tOpts()}</select></label>
     <button type="button" class="ic" id="swap" aria-label="Intercambiar equipos">${ICON.swap}</button>
     <label class="fld"><span>Equipo visitante</span><select id="selB">${tOpts()}</select></label></div>`;
function vCompare() {
  const [ca, cb] = S.ab, A = TT(ca), B = TT(cb);
  const LS = {}, lists = n => LS[n] ??= [pick(ca, n, S.venue === 'split' ? 'home' : 'all'), pick(cb, n, S.venue === 'split' ? 'away' : 'all')];
  const [la, lb] = lists(S.n);
  const win = `${S.n ? `Últimos ${S.n} partidos de cada equipo` : 'Esta temporada'}${S.venue === 'split' ? ` · ${A.n} en casa, ${B.n} fuera` : ''}`;
  const sideH = (t, l, r) => { const c = cnt(l); return `<div class="side${r ? ' r' : ''}">${badge(t, 54)}<div><b>${esc(t.n)}</b><small>${plural(l.length, 'partido')} · ${c.V}V ${c.D}D</small><div class="form" aria-label="Resultados, del más antiguo al más reciente">${[...l].reverse().map(x => rs(x.res)).join('')}</div></div></div>`; };
  const drows = DUEL.map(k => {
    const m = MK[k], va = la.map(x => m.f(x, 'ft')).filter(v => v != null), vb = lb.map(x => m.f(x, 'ft')).filter(v => v != null), a = avg(va), b = avg(vb), mx = Math.max(a, b) || 1;
    return `<div class="drow"><span class="dv va">${va.length ? f1(a) : '—'}</span><div class="dt ta" aria-hidden="true"><i style="width:${a / mx * 100}%"></i></div><span class="dl">${m.n}</span><div class="dt tb" aria-hidden="true"><i style="width:${b / mx * 100}%"></i></div><span class="dv vb">${vb.length ? f1(b) : '—'}</span></div>`;
  }).join('');
  const CS = {}, hot = [], gen = [{ T: A, l: la, col: 'var(--a)' }, { T: B, l: lb, col: 'var(--b)' }];
  for (const m of MET) {
    const n = [5, 10, 0].includes(S.cn['c' + m.k]) ? S.cn['c' + m.k] : S.n, [xa, xb] = lists(n);
    CS[m.k] = { n, sides: [{ T: A, l: xa, col: 'var(--a)' }, { T: B, l: xb, col: 'var(--b)' }] };
    hot.push(...hotPats(m, gen, 'ft'));
  }
  hot.sort((x, y) => y.pc - x.pc || y.lift - x.lift || y.n - x.n).splice(8);
  const HOTK = {}; hot.forEach((o, i) => { HOTK[o.m.k] ??= i + 1; });
  const shown = k => (S.show.includes(k) || !!HOTK[k]) && !S.hid.includes(k);
  const at = S.at === 'pl' ? 'pl' : 'st', pn = [5, 10, 0].includes(S.dn) ? S.dn : 10;
  const atabs = `<div class="atabs" role="group" aria-label="Qué analizar">${[['st', ICON.bars, 'Estadísticas', 'De los dos equipos'], ['pl', ICON.shirt, 'Jugadores', 'Sus patrones y fichas']].map(([v, ic, t, x]) => `<button type="button" data-at="${v}" aria-pressed="${at === v}">${ic}<span><b>${t}</b><small>${x}</small></span></button>`).join('')}</div>`;
  const phead = `${pickHead('analizarlo')}<a class="tobet" href="#apuestas">${ICON.ticket}Calcular las cuotas de este partido</a>${atabs}`;
  if (at === 'pl') {
    app.innerHTML = `<section class="green"><div class="wrap">${phead}
    <div class="ctrls"><div class="seg" role="group" aria-label="Partidos de cada jugador">${[[5, 'Últimos 5'], [10, 'Últimos 10'], [0, 'Temporada']].map(([v, t]) => `<button type="button" data-dn="${v}" aria-pressed="${v === pn}">${t}</button>`).join('')}</div></div>
    <p class="atn">Partidos que ha jugado cada jugador esta temporada.</p>
  </div></section>
  <section class="wrap sec">${destCard([A, B], pn)}${squadCard([A, B], 'c')}</section>`;
    $('#selA').value = ca; $('#selB').value = cb;
    return;
  }
  app.innerHTML = `<section class="green"><div class="wrap">${phead}
    <div class="ctrls">${seg('n', [[5, 'Últimos 5'], [10, 'Últimos 10'], [0, 'Temporada']], S.n, 'Partidos')}
     ${seg('venue', [['all', 'Casa y fuera'], ['split', `${esc(A.ab)} en casa · ${esc(B.ab)} fuera`]], S.venue, 'Campo')}</div>
    <div class="card"><div class="dh">${sideH(A, la, 0)}${sideH(B, lb, 1)}</div>${drows}
     <p class="mut foot">Media por partido · ${esc(win)}. Los puntos cuentan la prórroga, si la hubo</p></div>
  </div></section>
  <section class="wrap sec">${hotCard(hot, [{ T: A, col: 'var(--a)' }, { T: B, col: 'var(--b)' }])}${results(A, B, la, lb)}
   <div><h2>Estadísticas</h2><p class="mut" style="margin:4px 0 10px">Las destacadas de este partido (con punto verde) salen siempre las primeras. Con los botones eliges qué más quieres ver o quitas las que no te interesan; en cada una puedes cambiar los partidos (últimos 5, 10 o temporada) sin que cambien las demás. Cada una se puede ver también por mitades (1ª y 2ª) y por cuartos.</p>
   <div class="chips" role="group" aria-label="Estadísticas a mostrar">${MET.map(m => `<button type="button" class="chip${HOTK[m.k] ? ' hot' : ''}" data-show="${m.k}" aria-pressed="${shown(m.k)}"${HOTK[m.k] ? ` aria-description="Destacada en este partido"` : ''}>${m.n}</button>`).join('')}</div></div>
   <div class="grid sgrid">${MET.filter(m => shown(m.k)).sort((x, y) => (HOTK[x.k] ?? 99) - (HOTK[y.k] ?? 99))
     .map(m => statCard(m, CS[m.k].sides, 'c', { n: CS[m.k].n, hot: !!HOTK[m.k] })).join('') || '<p class="empty">Elige al menos una estadística.</p>'}</div>
   <button type="button" class="more ato" data-at="pl">${ICON.shirt}Ver los jugadores de los dos equipos</button></section>`;
  $('#selA').value = ca; $('#selB').value = cb;
}
const mrow = x => `<li><span class="d">${esc(fd(x.m))}${isCur(x.m) ? '' : `<br>Temp. ${ssl(x.m)}`}</span><span class="tn" style="flex-wrap:wrap;gap:4px 8px">${esc(TT(x.m.h).n)}<span class="sc">${sc(x.m)}</span>${esc(TT(x.m.a).n)}${x.m.ot ? `<small class="xt">${esc(otTxt(x.m))}</small>` : ''}</span>${rs(x.res)}</li>`;
function results(A, B, la, lb) {
  const one = (l, f) => { const r = l.map(f).filter(v => v != null); return r.length ? pct(r.filter(Boolean).length, r.length) : null; };
  const figs = `<div class="figs">${FIG.map(([n, f]) => {
    const pa = one(la, f), pb = one(lb, f);
    return `<div class="fr"><span>${n}</span><div class="pb"><b>${pa === null ? '—' : pa + '%'}</b><span><i style="width:${pa || 0}%;background:var(--a)"></i></span></div><div class="pb"><b>${pb === null ? '—' : pb + '%'}</b><span><i style="width:${pb || 0}%;background:var(--b)"></i></span></div></div>`;
  }).join('')}</div>`;
  const bar = (segs, tot) => `<div class="stk" role="img" aria-label="${esc(segs.map(s => `${s[2]}: ${s[1]}`).join(', '))}">${segs.filter(s => s[1]).map(s => `<i class="${s[0]}" style="flex:${s[1]}">${s[1] / tot >= .1 ? s[1] + ' ' + s[0] : ''}</i>`).join('')}</div>`;
  const row = (t, l) => { const c = cnt(l), n = l.length || 1; return `<div class="rrow"><span class="tn">${badge(t, 28)}<b>${esc(t.n)}</b></span>${bar([['V', c.V, 'Victorias'], ['D', c.D, 'Derrotas']], n)}</div>`; };
  return `<article class="card" id="an-res"><div class="hd"><div><h2>Resultados</h2><p class="mut">Victorias (V) y derrotas (D) en los partidos elegidos</p></div></div>
  ${row(A, la)}${row(B, lb)}${figs}
  <details><summary>Ver los partidos de ${esc(A.n)}</summary><ol class="ml">${la.map(mrow).join('')}</ol></details>
  <details><summary>Ver los partidos de ${esc(B.n)}</summary><ol class="ml">${lb.map(mrow).join('')}</ol></details></article>`;
}

/* ---------- Jugadores: plantilla y ficha que se abre al pulsar ---------- */
let DSPEC = null;
function pBody(pid, where, close) {
  const p = pinfo(pid), ap = apps(pid), t = TT(p.t || ap[0]?.x.c), a = age(p.dob);
  const head = `<div class="phd">${pav(pid, t, p.num, 'r')}<div><h3>${esc(p.name)}</h3><p class="mut">${esc([p.num ? 'Nº ' + p.num : '', POS[p.pos], a != null ? a + ' años' : '', t.n].filter(Boolean).join(' · '))}</p></div>
    <button type="button" class="x" ${close} aria-label="Cerrar la ficha de ${esc(p.name)}">${ICON.x}</button></div>`;
  if (!ap.length) return head + '<p class="empty">Aún no ha jugado esta temporada.</p>';
  const st = PSTK[S.dk] ?? PST[0], n = [5, 10, 0].includes(S.dn) ? S.dn : 10;
  const last = n ? ap.slice(0, n) : ap, vals = last.map(o => PV[st.k](o.l)), mu = avg(vals);
  // S.dx: la línea elegida (una de las suyas o, desde «Analizar» del generador, la de la apuesta)
  const x = Number.isFinite(S.dx) ? S.dx : st.th.reduce((b, v) => Math.abs(v - mu) < Math.abs(b - mu) ? v : b, st.th[0]), ths = st.th.includes(x) ? st.th : [...st.th, x].sort((a, b) => a - b);
  const cn = v => { const k = vals.filter(z => z > v).length; return { k, n: vals.length, pc: pct(k, vals.length) }; };
  const mode = S.dv === 'chart' ? 'chart' : 'pct', pg = f => f1(avg(ap.map(o => f(o.l))));
  const tiles = [['Partidos', ap.length], ['Minutos', pg(l => l[2])], ['Puntos', pg(PV.pts)], ['Rebotes', pg(PV.reb)], ['Asistencias', pg(PV.ast)], ['Triples', pg(PV.tp)]]
    .map(([k, v]) => `<div class="ptile"><span>${k}</span><b class="num">${v}</b></div>`).join('');
  const ctrls = `<div class="chips" role="group" aria-label="Estadística">${PST.map(z => `<button type="button" class="chip" data-dk="${z.k}" aria-pressed="${z.k === st.k}">${z.n}</button>`).join('')}</div>
    <div class="pctl"><div class="seg" role="group" aria-label="Partidos">${[[5, 'Últimos 5'], [10, 'Últimos 10'], [0, 'Temporada']].map(([v, tx]) => `<button type="button" data-dn="${v}" aria-pressed="${v === n}">${tx}</button>`).join('')}</div>
    <div class="seg vt" role="group" aria-label="Ver como">${[['pct', ICON.pct, 'Porcentajes'], ['chart', ICON.bars, 'Gráfica']].map(([v, ic, tx]) => `<button type="button" data-dv="${v}" aria-pressed="${mode === v}">${ic}<span>${tx}</span></button>`).join('')}</div></div>`;
  let body;
  if (mode === 'pct') {
    body = `<table class="thr pthr"><tbody>${st.th.map(v => { const c = cn(v); return `<tr><th scope="row">Más de ${f1(v)}</th><td><button type="button" class="cell${c.pc >= 70 ? ' hi' : ''}" style="--p:${Math.max(c.pc, 3)}%" data-dx="${v}" aria-label="Más de ${f1(v)}: ${c.k} de ${c.n} partidos. Ver gráfica">${c.pc}%<small>${c.k}/${c.n}</small></button></td></tr>`; }).join('')}</tbody></table>
      <p class="mut hint">Pulsa un porcentaje para ver su gráfica partido a partido.</p>`;
  } else {
    const items = [...last].reverse().map(o => {
      const O = TT(o.x.opp), v = PV[st.k](o.l);
      return { v, ok: v > x, code: O.ab, c1: O.c1, c2: O.c2, logo: O.logo, aria: `${fd(o.x.m)} contra ${O.n}: ${v}`,
        tip: `<b>${esc(fd(o.x.m))}</b><br>${esc(TT(o.x.m.h).n)} ${sc(o.x.m)} ${esc(TT(o.x.m.a).n)}<br>${o.l[1] ? 'Titular' : 'Suplente'} · ${o.l[2]} minutos · ${esc(st.n)}: <b>${v}</b>` };
    });
    const spec = { items, x, col: 'var(--a)', label: `${p.name}: ${st.n} por partido, más de ${f1(x)}` };
    let ch; if (where === 'dlg') { DSPEC = spec; ch = '<div class="chart" id="pchart"></div>'; } else { PEND.push(spec); ch = `<div class="chart" data-c="${PEND.length - 1}"></div>`; }
    const c = cn(x), gu = GX && GX.pid === pid && GX.k === st.k && GX.x === x && GX.n === n && c.n ? `<p class="gnote">La apuesta es de «Menos de ${f1(x)}»: no la superó en <b>${c.n - c.k} de ${c.n} partidos (${pct(c.n - c.k, c.n)}%)</b>.</p>` : '';
    body = `<div class="lines" role="group" aria-label="Línea">${ths.map(v => { const z = cn(v); return `<button type="button" class="lc" data-dx="${v}" aria-pressed="${v === x}" aria-label="Más de ${f1(v)}: ${z.pc}%"><b>+${f1(v)}</b><span><i>${z.pc}%</i></span></button>`; }).join('')}</div>
      ${gu}<p class="chp"><b>${c.pc}%</b> <span class="mut">· ${c.k} de ${c.n} partidos con más de ${f1(x)} ${esc(st.n.toLowerCase())}</span></p>${ch}
      <div class="lgd"><span><i style="background:var(--a)"></i>Supera la línea</span><span><i style="background:var(--sub)"></i>No la supera</span><span><i class="dash"></i>Línea ${f1(x)}</span></div>
      <p class="mut hint">Del partido más antiguo (izquierda) al más reciente. Pulsa una barra para ver el partido.</p>`;
  }
  return `${head}<div class="ptiles">${tiles}</div><p class="mut pnote">Esta temporada; minutos, puntos, rebotes, asistencias y triples son la media por partido.</p>
  ${ctrls}<h4 class="pst">${esc(st.n)} · ${n ? `últimos ${plural(last.length, 'partido')}` : `${plural(last.length, 'partido')} de la temporada`}</h4>${body}`;
}
// Patrones de un jugador: para cada estadística, la línea más alta que supera en 7 de cada 10 partidos o más.
// score ordena a los destacados (PW iguala las escalas: 20 puntos pesan como 9 rebotes o 3 triples).
const PW = { pts: .2, pra: .12, reb: .45, ast: .45, tp: 1.2, stl: 1.5, blk: 1.5, ft: .4 };
let PATC = {};
function pats(pid, n) {
  const key = pid + '|' + n; if (key in PATC) return PATC[key];
  const ap = apps(pid), last = n ? ap.slice(0, n) : ap, out = [];
  if (last.length >= (n === 5 ? 4 : 5)) for (const st of PST) {
    const vals = last.map(o => PV[st.k](o.l) || 0); let best = null;
    for (const x of st.th) { const k = vals.filter(v => v > x).length, pc = pct(k, vals.length); if (pc >= 70) best = { st, x, k, n: vals.length, pc }; }
    if (best) out.push(best);
  }
  out.sort((a, b) => PW[b.st.k] * (b.x + .5) * b.pc - PW[a.st.k] * (a.x + .5) * a.pc);
  return PATC[key] = { n: last.length, pats: out, score: sum(out.map(z => PW[z.st.k] * (z.x + .5) * z.pc / 100)) };
}
const patTxt = z => `${z.st.n} +${f1(z.x)}`;
function destCard(teams, n) {
  if (!L.hasPlayers) return '<article class="card"><p class="empty">Todavía no hay estadísticas de jugadores esta temporada.</p></article>';
  const open = S.xp && S.xp.c === 'd' ? S.xp.id : null;
  const cols = teams.map(t => {
    const ps = squad(t.id).map(p => ({ p, q: pats(p.id, n) })).filter(o => o.q.pats.length).sort((a, b) => b.q.score - a.q.score).slice(0, 5);
    const rows = ps.map(({ p, q }) => {
      const on = p.id === open;
      return `<li class="dst${on ? ' on' : ''}"><button type="button" class="dpl" data-xp="d|${esc(p.id)}" aria-expanded="${on}">${pav(p.id, t, p.num, 'm')}<span><b>${esc(p.name)}</b><small>${esc([POS[p.pos], p.num ? 'Nº ' + p.num : '', plural(q.n, 'partido') + ' jugados'].filter(Boolean).join(' · '))}</small></span><span class="chev" aria-hidden="true"></span></button>
      <div class="pats">${q.pats.slice(0, 5).map(z => `<button type="button" class="pat" data-xpk="d|${esc(p.id)}|${z.st.k}|${z.x}" aria-pressed="${on && S.dv === 'chart' && S.dk === z.st.k && S.dx === z.x}" aria-label="${esc(`${p.name}: más de ${f1(z.x)} en ${z.st.n.toLowerCase()} en ${z.k} de ${z.n} partidos. Ver gráfica`)}"><span>${esc(patTxt(z))}</span><b>${z.pc}%</b><small>${z.k}/${z.n}</small></button>`).join('')}</div>
      ${on ? `<div class="ppanel" role="region" aria-label="${esc('Estadísticas de ' + p.name)}">${pBody(p.id, 'app', 'data-xclose')}</div>` : ''}</li>`;
    }).join('');
    return `<div class="dcol"><h3 class="tn">${badge(t, 24)}${esc(t.n)}</h3>${rows ? `<ol class="dlist">${rows}</ol>` : '<p class="empty">Ningún jugador supera una línea en 7 de cada 10 partidos.</p>'}</div>`;
  }).join('');
  return `<article class="card"><div class="hd"><div><h2>Jugadores destacados</h2><p class="mut">Los que más repiten: cada etiqueta es una línea que el jugador supera en 7 de cada 10 partidos o más (por ejemplo, «Puntos +19,5 · 80%» es que anotó 20 o más en 8 de cada 10). Pulsa una etiqueta para ver su gráfica, o el jugador para ver todas sus estadísticas.</p></div></div>
  <div class="dcols">${cols}</div></article>`;
}
const PGRP = [['G', 'Bases y escoltas'], ['F', 'Aleros y ala-pívots'], ['C', 'Pívots'], ['', 'Sin posición']];
const dorsal = p => /^\d+$/.test(p.num) ? +p.num : 999;
function squad(c) {
  const l = L.sq?.[c]?.l;
  const ids = l?.length ? l.map(r => r[0]) : Object.entries(INFO).filter(([, i]) => i[3] === c).map(([id]) => id);
  return ids.map(pinfo).sort((a, b) => dorsal(a) - dorsal(b) || a.name.localeCompare(b.name, 'es'));
}
function squadCard(teams, ctx) {
  const k = teams.length > 1 && S.sqt === 1 ? 1 : 0, t = teams[k], ps = squad(t.id);
  const open = S.xp && S.xp.c === ctx ? S.xp.id : null, n = [5, 10, 0].includes(S.dn) ? S.dn : 10;
  const tile = p => {
    const on = p.id === open, a = age(p.dob), z = pats(p.id, n).pats[0];
    return `<button type="button" class="pt${z ? ' hot' : ''}" data-xp="${ctx}|${esc(p.id)}" aria-expanded="${on}">${pav(p.id, t, p.num, '', p.name)}<span class="pn"><b>${esc(p.name)}</b><small>${esc([p.num ? 'Nº ' + p.num : '', a != null ? a + ' años' : ''].filter(Boolean).join(' · ')) || '&nbsp;'}</small>${z ? `<em>${esc(patTxt(z))} · ${z.pc}%</em>` : ''}</span></button>`
      + (on ? `<div class="ppanel" role="region" aria-label="${esc('Estadísticas de ' + p.name)}">${pBody(p.id, 'app', 'data-xclose')}</div>` : '');
  };
  const groups = PGRP.map(([pos, nm]) => { const g = ps.filter(p => (POS[p.pos] ? p.pos : '') === pos); return g.length ? `<h3 class="sqh">${nm} <span class="mut">${g.length}</span></h3><div class="sqg">${g.map(tile).join('')}</div>` : ''; }).join('');
  return `<article class="card squad"><div class="hd"><div><h2>Jugadores</h2><p class="mut">${L.sq?.[t.id] ? 'Plantilla oficial' : 'Jugadores que han jugado'} de ${esc(t.n)}. Pulsa un jugador para ver sus estadísticas de esta temporada. Los que tienen un patrón llevan el borde verde y debajo su mejor línea.</p></div>
    ${teams.length > 1 ? `<div class="seg sqt" role="group" aria-label="Equipo">${teams.map((x, i) => `<button type="button" data-sqt="${i}" aria-pressed="${i === k}"><span class="tn">${badge(x, 20)}${esc(x.s || x.n)}</span></button>`).join('')}</div>` : ''}</div>
    ${groups || '<p class="empty">No hay plantilla de este equipo.</p>'}</article>`;
}
// estadísticas de cada jugador de un equipo en sus partidos (media por partido)
function aggTeam(c, list) {
  const m = new Map();
  const get = id => { let o = m.get(id); if (!o) { o = { p: pinfo(id), pj: 0, tit: 0, min: 0, pts: 0, reb: 0, ast: 0, tp: 0, stl: 0, blk: 0, to: 0, fgm: 0, fga: 0 }; m.set(id, o); } return o; };
  for (const x of list) {
    const ls = LINES[x.m.id]?.[x.home ? 'h' : 'a']; if (!ls) continue;
    for (const l of ls) { const o = get(l[0]); o.pj++; o.tit += l[1]; o.min += l[2]; o.pts += l[3]; o.fgm += l[4]; o.fga += l[5]; o.tp += l[6]; o.reb += l[12]; o.ast += l[13]; o.stl += l[14]; o.blk += l[15]; o.to += l[16]; }
  }
  return [...m.values()];
}
const colV = (o, k) => k === 'pj' ? o.pj : k === 'fgp' ? (o.fga ? o.fgm / o.fga : 0) : o.pj ? o[k] / o.pj : 0;
const colTxt = (o, k) => k === 'pj' ? o.pj : k === 'fgp' ? (o.fga ? Math.round(100 * o.fgm / o.fga) + '%' : '—') : o.pj ? f1(o[k] / o.pj) : '—';

/* ---------- Clasificación ---------- */
const ZONES = [[6, '#1a7f37', 'Play-offs'], [10, '#c99a06', 'Play-in']];
const zoneOf = seed => ZONES.find(z => seed <= z[0]);
const strk = s => { const m = /^([WL])(\d+)$/.exec(s || ''); return m ? `${m[1] === 'W' ? 'V' : 'D'}${m[2]}` : esc(s || '—'); };
function vTable() {
  const gs = L.groups;
  const tbl = g => `<h2 style="margin-bottom:10px">${esc(g.name)}</h2><div class="scroll"><table class="tbl"><thead><tr><th class="pos">#</th><th class="l">Equipo</th><th>V</th><th>D</th><th>%</th><th title="Partidos por detrás del primero">Dif.</th><th>Casa</th><th>Fuera</th><th>Últ. 10</th><th>Racha</th><th title="Puntos a favor por partido">PF</th><th title="Puntos en contra por partido">PC</th><th class="l">Últimos 5</th></tr></thead><tbody>
  ${g.rows.map(r => { const z = zoneOf(r.seed);
    return `<tr><td class="pos"><span class="zn" style="--z:${z ? z[1] : 'transparent'}"${z ? ` title="${z[2]}"` : ''}>${r.seed}</span></td><td class="l"><span class="tn">${badge(r.T, 26)}<button type="button" class="lk" data-team="${esc(r.T.id)}">${esc(r.T.n)}</button></span></td><td class="pts">${r.v}</td><td>${r.d}</td><td>${r.wp == null ? '—' : Math.round(r.wp * 100) + '%'}</td><td>${r.gb && r.gb !== '-' ? esc(r.gb) : '—'}</td><td>${esc(r.home || '—')}</td><td>${esc(r.road || '—')}</td><td>${esc(r.l10 || '—')}</td><td>${strk(r.strk)}</td><td>${r.pf == null ? '—' : f1(r.pf)}</td><td>${r.pa == null ? '—' : f1(r.pa)}</td><td class="l"><span class="form" style="margin:0;flex-wrap:nowrap">${pick(r.T.id, 0, 'all').slice(0, 5).reverse().map(x => rs(x.res)).join('')}</span></td></tr>`;
  }).join('')}</tbody></table></div>`;
  const pj = Math.max(0, ...gs.flatMap(g => g.rows.map(r => r.v + r.d)));
  app.innerHTML = `<section class="green"><div class="wrap">${eyebrow()}<h1>Clasificación</h1><p>Por conferencias · hasta ${plural(pj, 'partido')} jugados</p></div></section>
  <section class="wrap sec"><div class="card cf2">${gs.map(tbl).join('') || '<p class="empty">Aún no hay clasificación.</p>'}
  <div class="zl">${ZONES.map(z => `<span><i style="background:${z[1]}"></i>${z[0] === 6 ? '1º a 6º' : '7º a 10º'}: ${z[2]}</span>`).join('')}</div>
  <p class="mut" style="margin:0;font-size:14px">Clasificación oficial. Los 6 primeros de cada conferencia van directos a los play-offs; del 7º al 10º juegan el play-in por los dos últimos puestos. Racha: V victorias seguidas, D derrotas. Pulsa un equipo para ver su ficha.</p></div>
  ${nextCard()}</section>`;
}

/* ---------- Calendario ---------- */
// La NBA no tiene jornadas: el calendario se agrupa por semanas (de lunes a domingo).
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const dsh = d => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
const dlg2 = d => d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const hhmm = d => d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const dspan = (a, b) => { const x = dsh(a), y = dsh(b); return x === y ? x : a.getMonth() === b.getMonth() ? `${a.getDate()}–${y}` : `${x} – ${y}`; };
const monday = d => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; };
const PHASE = { 5: 'Play-in', 3: 'Play-offs' };
const fin = f => f.st === 'post' || f.st === 'pp';
function weeks() {
  if (L._wk) return L._wk;
  const by = new Map(), gs = [];
  for (const f of L.cal) { const mo = monday(f.dt), key = 'w' + mo.getTime(); if (!by.has(key)) { const g = { key, mon: mo, fx: [] }; by.set(key, g); gs.push(g); } by.get(key).fx.push(f); }
  gs.sort((a, b) => a.mon - b.mon).forEach((g, i) => {
    const ph = [...new Set(g.fx.map(f => PHASE[f.t]).filter(Boolean))];
    g.label = `Semana ${i + 1}${ph.length ? ' · ' + ph.join(' y ') : ''}`; g.short = String(i + 1);
    g.when = dspan(g.fx[0].dt, g.fx.at(-1).dt); g.played = g.fx.filter(f => f.st === 'post').length;
    g.done = g.fx.every(fin); g.open = !g.done;
  });
  return L._wk = gs;
}
function fxRow(f) {
  const H = TT(f.h), A = TT(f.a), m = L.byId[f.id];
  const nm = (id, t) => `<button type="button" class="lk nm" data-team="${esc(id)}" aria-label="${esc(t.n)}"><span class="nl">${esc(t.n)}</span><span class="ns">${esc(t.s)}</span></button>`;
  const g = f.hp != null && f.ap != null, w = g ? (f.hp > f.ap ? 'h' : 'a') : '';
  const note = [PHASE[f.t] ?? '', m?.ot ? 'tras ' + otTxt(m) : '', f.n ? 'campo neutral' : ''].filter(Boolean).join(' · ');
  const act = f.st === 'pre' ? `<button type="button" class="more sm" data-nxc="${esc(f.h)}|${esc(f.a)}" aria-label="${esc(`Analizar ${H.n} contra ${A.n}`)}">${ICON.cmp}<span class="ct">Analizar</span></button>` : '';
  return `<li class="fx"><span class="t">${hhmm(f.dt)}</span>
   <span class="tm h${w === 'h' ? ' w' : ''}">${nm(f.h, H)}${badge(H, 22)}</span>
   ${g ? `<b class="sc">${f.hp}-${f.ap}</b>` : `<span class="sc pend">${f.st === 'pp' ? '<span class="xst">Aplazado</span>' : f.st === 'in' ? '<span class="xst">En juego</span>' : '-'}</span>`}
   <span class="tm a${w === 'a' ? ' w' : ''}">${badge(A, 22)}${nm(f.a, A)}</span>
   <span class="act">${act}</span>${note ? `<small class="fxn">${esc(note)}</small>` : ''}</li>`;
}
function vCal() {
  const gs = weeks();
  const head = (s, extra = '') => `<section class="green"><div class="wrap">${eyebrow()}<h1>Calendario</h1><p>${s}</p>${extra}</div></section>`;
  if (!gs.length) { app.innerHTML = head(`Temporada ${esc(L.sn)}`) + '<section class="wrap sec"><p class="empty">Aún no se ha publicado el calendario de esta temporada.</p></section>'; return; }
  const nx = gs.find(g => g.open) ?? gs.at(-1), g = gs.find(x => x.key === S.cj) ?? nx, i = gs.indexOf(g);
  const all = L.cal.filter(f => f.st !== 'pp'), pl = all.filter(f => f.st === 'post').length;
  const nowTxt = g.played && !g.done ? 'Semana en curso' : 'Próxima semana';
  const bar = `<div class="jbar">
    <div class="jnav"><button type="button" data-cj="-1" aria-label="Semana anterior"${i ? '' : ' disabled'}>${arrowI('M15 5l-7 7 7 7')}</button>
     <div class="jcur" aria-live="polite"><b>${esc(g.label)}</b><small>${esc(g.when)}</small></div>
     <button type="button" data-cj="+1" aria-label="Semana siguiente"${i < gs.length - 1 ? '' : ' disabled'}>${arrowI('M9 5l7 7-7 7')}</button></div>
    ${g === nx ? `<span class="jnow">${nowTxt}</span>` : `<button type="button" class="jgo" data-cj="${esc(nx.key)}">Ir a la semana actual</button>`}
   </div>
   <div class="jfan" role="group" aria-label="Elige semana">${gs.map(x => `<button type="button" data-cj="${esc(x.key)}" aria-pressed="${x === g}" class="${x.done ? 'done' : ''}${x === nx ? ' nxt' : ''}" title="${esc(`${x.label} · ${x.when}`)}" aria-label="${esc(`${x.label}, ${x.when}${x === nx ? ', la actual' : ''}`)}">${esc(x.short)}</button>`).join('')}</div>`;
  const n = g.fx.filter(f => f.st !== 'pp').length;
  let body = `<div class="hd"><div><h2>${esc(g.label)}</h2><p class="mut">${esc(g.when)} · ${g.played === n ? `${plural(n, 'partido')} jugados` : g.played ? `${g.played} de ${n} partidos jugados` : plural(n, 'partido')}</p></div></div>`;
  const days = new Map(); for (const f of g.fx) { const k = f.dt.toDateString(); if (!days.has(k)) days.set(k, []); days.get(k).push(f); }
  for (const l of days.values()) body += `<h3 class="fxd">${esc(cap(dlg2(l[0].dt)))}</h3><ol class="fxl">${l.map(fxRow).join('')}</ol>`;
  app.innerHTML = head(`Temporada ${esc(L.sn)} · ${pl} de ${plural(all.length, 'partido')} jugados`, bar) + `<section class="wrap sec"><article class="card">${body}</article>
    <p class="mut fnote">La NBA no juega por jornadas, así que el calendario va por semanas, de lunes a domingo, con la hora de aquí. En cada partido, primero el equipo que juega en casa. El play-in y los play-offs aparecen cuando se conocen los cruces.</p></section>`;
  const fan = app.querySelector('.jfan'), b = fan?.querySelector('[aria-pressed=true]');
  if (b) fan.scrollLeft = b.offsetLeft - fan.clientWidth / 2 + b.offsetWidth / 2;
}

/* ---------- Equipo ---------- */
function vTeam() {
  const c = S.t, t = TT(c), list = pick(c, S.tn, S.tv);
  const R = L.groups.flatMap(g => g.rows.map(r => ({ ...r, g }))).find(r => r.T.id === c);
  const line = R ? `${R.seed}º en la ${R.g.name} · ${R.v} victorias y ${R.d} derrotas · ${R.pf == null ? '' : `${f1(R.pf)} puntos a favor y ${f1(R.pa)} en contra por partido`}` : 'NBA';
  const lavF = m => p => avg(L.teams.map(x => pick(x.id, S.tn, S.tv).map(y => m.f(y, p)).filter(v => v != null)).filter(a => a.length).map(avg));
  const tval = (m, vs) => m.dif ? pct(vs.filter(v => v > 0).length, vs.length) : avg(vs);
  const tiles = ['pf', 'pa', 'mg', 'rf', 'af', 'tf', 'ff', 'to'].map(k => {
    const m = MK[k], vs = list.map(x => m.f(x, 'ft')).filter(v => v != null), v = tval(m, vs);
    let s = m.dif ? `${vs.filter(x => x > 0).length} de ${plural(vs.length, 'partido')}` : `en ${plural(vs.length, 'partido')}`;
    if (vs.length) { const all = L.teams.map(x => tval(m, pick(x.id, S.tn, S.tv).map(y => m.f(y, 'ft')).filter(z => z != null))).sort((a, b) => b - a); s = `${m.dif ? s + ' · ' : ''}${all.indexOf(v) + 1}º de ${all.length}`; }
    return `<div class="tile"><span>${m.dif ? 'Victorias' : m.n}</span><b class="num">${vs.length ? (m.dif ? v + '%' : f1(v)) : '—'}</b><small>${esc(s)}</small></div>`;
  }).join('');
  const ag = aggTeam(c, list).filter(o => o.pj).sort((a, b) => colV(b, S.ts) - colV(a, S.ts) || b.min - a.min);
  const m = MK[S.tm];
  app.innerHTML = `<section class="green"><div class="wrap">${eyebrow()}
    <label class="fld" style="max-width:360px"><span>Equipo</span><select id="selT">${tOpts()}</select></label>
    <div class="thead">${badge(t, 72)}<div><h1>${esc(t.n)}</h1><p>${esc(line)}</p></div></div>
    <div class="ctrls">${seg('tn', [[5, 'Últimos 5'], [10, 'Últimos 10'], [0, 'Temporada']], S.tn, 'Partidos')}${seg('tv', [['all', 'Casa y fuera'], ['home', 'En casa'], ['away', 'Fuera']], S.tv, 'Campo')}</div>
    <div class="tiles">${tiles}</div><p style="opacity:.85;font-size:14px;margin-top:10px">Medias por partido; en victorias, el porcentaje de partidos ganados. La posición ordena a los 30 equipos de más a menos.</p>
  </div></section>
  <section class="wrap sec">
   <div class="grid">
    <div><label class="fld" style="display:block;margin-bottom:12px"><span>Estadística</span><select id="selM">${MET.map(x => `<option value="${x.k}">${esc(x.n)}</option>`).join('')}</select></label>
    ${statCard(m, [{ T: t, l: list, col: 'var(--a)', lav: lavF(m) }], 't')}</div>
    <article class="card"><div class="hd"><div><h2>Partidos</h2><p class="mut">Del más reciente al más antiguo. C: en casa, F: fuera${list.some(x => x.m.ot) ? '. Los puntos cuentan la prórroga' : ''}</p></div></div>
    <div class="scroll"><table class="tbl"><thead><tr><th>Fecha</th><th class="l">Rival</th><th>Res.</th><th>Reb.</th><th>Asist.</th><th>Triples</th><th>T. libres</th><th>Pérd.</th></tr></thead><tbody>
    ${list.map(x => { const O = TT(x.opp); return `<tr><td>${esc(x.m.dt.toLocaleDateString('es-ES', isCur(x.m) ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: '2-digit' }))}</td><td class="l"><span class="tn">${badge(O, 22)}${esc(O.n)} <span class="mut">(${x.home ? 'C' : 'F'})</span></span></td><td><span class="tn">${x.pf}-${x.pa} ${rs(x.res)}</span>${x.m.ot ? `<small class="xt">${esc(otTxt(x.m))}</small>` : ''}</td><td>${dash(x.F.reb)}</td><td>${dash(x.F.ast)}</td><td>${dash(x.F.tp)}</td><td>${dash(x.F.ft)}</td><td>${dash(x.F.to)}</td></tr>`; }).join('') || '<tr><td colspan="8">Sin partidos</td></tr>'}
    </tbody></table></div></article>
   </div>
   ${squadCard([t], 't')}
   ${ag.length ? `<details class="card ptab"><summary><h2>Tabla de la plantilla</h2><span class="mut">Media por partido de cada jugador en los partidos elegidos de esta temporada</span></summary>
   <p class="mut" style="font-size:14px;margin:8px 0">Pulsa una columna para ordenar y un nombre para ver su ficha. % TC: porcentaje de tiros de campo anotados.</p>
   <div class="scroll"><table class="tbl"><thead><tr><th class="l">Jugador</th><th class="l">Posición</th>${PCOLS.map(([k, n]) => `<th aria-sort="${S.ts === k ? 'descending' : 'none'}"><button type="button" class="sb" data-ts="${k}">${n}</button></th>`).join('')}</tr></thead><tbody>
   ${ag.map(o => `<tr><td class="l"><span class="mut">${esc(o.p.num)}</span> <button type="button" class="lk" data-p="${esc(o.p.id)}">${esc(o.p.name)}</button></td><td class="l">${POS[o.p.pos] ?? '—'}</td>${PCOLS.map(([k]) => `<td>${colTxt(o, k)}</td>`).join('')}</tr>`).join('')}
   </tbody></table></div></details>` : ''}
  </section>`;
  $('#selT').value = c; $('#selM').value = S.tm;
}

/* ---------- Jugadores ---------- */
function vPlayers() {
  let rows = [];
  for (const t of L.teams) {
    if (S.pt && S.pt !== t.id) continue;
    for (const o of aggTeam(t.id, pick(t.id, S.pn, 'all'))) if (o.pj) { o.T = t; rows.push(o); }
  }
  if (S.pp) rows = rows.filter(o => o.p.pos === S.pp);
  // en la media por partido, solo los que han jugado al menos el 30% de los partidos (como mínimo 3)
  const most = Math.max(0, ...rows.map(o => o.pj)), minPj = S.ps === 'pj' ? 0 : Math.max(Math.min(3, most), Math.ceil(most * .3));
  rows = rows.filter(o => o.pj >= minPj);
  const k = PCOLS.some(c => c[0] === S.ps) ? S.ps : 'pts', kn = PCOLS.find(c => c[0] === k)[1];
  rows.sort((a, b) => colV(b, k) - colV(a, k) || b.min - a.min);
  app.innerHTML = `<section class="green"><div class="wrap">${eyebrow()}<h1>Jugadores</h1><p>Ranking por ${esc(k === 'pj' ? 'partidos jugados' : kn.toLowerCase() + (k === 'fgp' ? '' : ' por partido'))}</p>
   <div class="ctrls" style="margin-bottom:0">${seg('pn', [[0, 'Temporada'], [10, 'Últimos 10'], [5, 'Últimos 5']], S.pn, 'Partidos')}${seg('pp', [['', 'Todos'], ['G', 'Bases y escoltas'], ['F', 'Aleros'], ['C', 'Pívots']], S.pp, 'Posición')}
   <label class="fld" style="min-width:220px"><span class="sr">Equipo</span><select id="selPT"><option value="">Todos los equipos</option>${tOpts()}</select></label></div></div></section>
  <section class="wrap sec"><div class="card">${L.hasPlayers ? `<div class="scroll"><table class="tbl" id="plist"><thead><tr><th class="pos">#</th><th class="l">Jugador</th><th class="l">Equipo</th>${PCOLS.map(([c, n]) => `<th aria-sort="${k === c ? 'descending' : 'none'}"><button type="button" class="sb" data-ps="${c}">${n}</button></th>`).join('')}</tr></thead><tbody>
  ${rows.slice(0, S.plim).map((o, i) => `<tr><td class="pos">${i + 1}</td><td class="l"><span class="pnm">${pav(o.p.id, o.T, o.p.num, 'xs')}<button type="button" class="lk" data-p="${esc(o.p.id)}">${esc(o.p.name)}</button> <span class="mut">${esc(o.p.pos)}</span></span></td><td class="l"><span class="tn">${badge(o.T, 22)}${esc(o.T.ab)}</span></td>${PCOLS.map(([c]) => `<td${c === k ? ' class="pts"' : ''}>${colTxt(o, c)}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="13">Sin jugadores</td></tr>'}
  </tbody></table></div>
  ${rows.length > S.plim ? `<button type="button" class="more" data-more>Mostrar 30 más (${rows.length - S.plim} restantes)</button>` : ''}
  <p class="mut" style="margin:10px 0 0;font-size:14px">Media por partido en los partidos elegidos de esta temporada${minPj > 1 ? ` (solo los que han jugado ${minPj} partidos o más)` : ''}. % TC: porcentaje de tiros de campo anotados. Pulsa una columna para ordenar y un nombre para ver la ficha del jugador.</p>`
    : '<p class="empty">Todavía no hay estadísticas de jugadores esta temporada.</p>'}</div></section>`;
  $('#selPT').value = S.pt;
}

/* ---------- Ficha de jugador ---------- */
function dlgRender() {
  if (!INFO[S.pl] && !SQP[S.pl]) { dlg.close(); return; }
  DSPEC = null;
  dlg.innerHTML = `<div class="dlg">${pBody(S.pl, 'dlg', 'data-dclose')}</div>`;
  const ch = $('#pchart');
  if (ch && DSPEC) { ch._spec = DSPEC; ro.observe(ch); requestAnimationFrame(() => draw(ch)); }
}
function openP(id) { S.pl = id; S.dx = null; dlgRender(); if (!dlg.open) dlg.showModal(); }

/* ---------- País y competición (por ahora solo la NBA) ---------- */
function renderSel() {
  $('#countries').innerHTML = `<button type="button" data-co="us" aria-pressed="true">${usFlag()}<span>Estados Unidos</span></button>`;
  $('#comps').innerHTML = '<button type="button" data-lg="nba" aria-pressed="true" style="--i:0">NBA</button>';
}

/* ---------- Directo: partidos de cada día, con sus estadísticas ---------- */
// Se consulta ESPN desde el navegador: los partidos de cada día y, al abrir uno, su resumen (cuartos, estadísticas
// de los dos equipos y de sus jugadores). Mientras haya partidos en juego se actualiza solo cada 30 segundos.
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const LV = { d: {}, busy: {}, err: {}, sum: {}, day: null, x: null, cal: false, cm: null, moved: false };
const ymdL = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
const dayOf = k => new Date(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8), 12);
const addDays = (k, n) => { const d = dayOf(k); d.setDate(d.getDate() + n); return ymdL(d); };
const monthOf = k => k.slice(0, 6);
const getEspn = u => fetch(u).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
const liveTeam = t => T[String(t?.id)] ?? teamObj(String(t?.id ?? ''), { n: t?.displayName ?? t?.name ?? '?', s: t?.shortDisplayName, a: t?.abbreviation, c: t?.color, c2: t?.alternateColor, logo: t?.logo });
const LSTATUS = { STATUS_HALFTIME: 'Descanso', STATUS_POSTPONED: 'Aplazado', STATUS_CANCELED: 'Cancelado', STATUS_SUSPENDED: 'Suspendido', STATUS_DELAYED: 'Retrasado' };
const perName = n => n <= 4 ? `${n}º cuarto` : n === 5 ? 'Prórroga' : `${n - 4}ª prórroga`;
function pEv(e) {
  const c = e.competitions?.[0] ?? {}, st = c.status ?? e.status ?? {}, ty = st.type ?? {}, state = ty.state ?? 'pre';
  const side = ha => { const x = c.competitors?.find(z => z.homeAway === ha) ?? {}; return { T: liveTeam(x.team), sc: state === 'pre' || x.score == null ? null : +x.score, w: !!x.winner }; };
  return { id: String(e.id), dt: new Date(e.date), state, name: ty.name ?? '', clock: st.displayClock ?? '', period: st.period ?? 0, h: side('home'), a: side('away'), venue: c.venue?.fullName ?? '' };
}
// ESPN agrupa los partidos por el día de allí: para un día de aquí hacen falta el anterior, ese y el siguiente
const daysFor = k => [addDays(k, -1), k, addDays(k, 1)];
function loadDay(k, force) {
  if (LV.d[k] && !force) return Promise.resolve(LV.d[k]);
  return LV.busy[k] ??= getEspn(`${ESPN}/scoreboard?dates=${k}`)
    .then(j => { delete LV.err[k]; return (LV.d[k] = (j.events ?? []).map(pEv)); })
    .catch(e => { LV.err[k] = e.message; })
    .finally(() => { delete LV.busy[k]; });
}
function dayMatches(k) {
  const seen = new Set(), out = [];
  for (const d of daysFor(k)) for (const m of LV.d[d] ?? []) if (ymdL(m.dt) === k && !seen.has(m.id)) { seen.add(m.id); out.push(m); }
  return out.sort((a, b) => a.dt - b.dt || a.h.T.n.localeCompare(b.h.T.n, 'es'));
}
// partidos de cada día (hora de aquí) según el calendario guardado
const calDays = () => L._cd ??= L.cal.reduce((o, f) => { const k = ymdL(f.dt); o[k] = (o[k] ?? 0) + 1; return o; }, {});
const isLive = m => m.state === 'in';
const stTxt = m => m.state === 'pre' ? (LSTATUS[m.name] ?? m.dt.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }))
  : m.state === 'post' ? (LSTATUS[m.name] ?? (m.period > 4 ? 'Final (prórroga)' : 'Final'))
  : LSTATUS[m.name] ?? (m.name === 'STATUS_END_PERIOD' ? (m.period <= 4 ? `Fin del ${m.period}º cuarto` : 'Fin de la prórroga') : `${perName(m.period)} · ${m.clock}`);
function loadSum(m, force) {
  const o = LV.sum[m.id]; if (o && !force && (o.j || o.busy)) return;
  LV.sum[m.id] = { ...o, busy: 1 };
  getEspn(`${ESPN}/summary?event=${m.id}`)
    .then(j => { LV.sum[m.id] = { j, at: Date.now() }; })
    .catch(e => { LV.sum[m.id] = { ...LV.sum[m.id], busy: 0, err: e.message }; })
    .then(() => { if (view() === 'directo' && LV.x === m.id) render(); });
}
const LST = [['fieldGoalsMade-fieldGoalsAttempted', 'Tiros de campo', 1], ['threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'Triples', 1], ['freeThrowsMade-freeThrowsAttempted', 'Tiros libres', 1],
  ['totalRebounds', 'Rebotes'], ['offensiveRebounds', 'Rebotes ofensivos'], ['assists', 'Asistencias'], ['steals', 'Robos'], ['blocks', 'Tapones'], ['turnovers', 'Pérdidas'],
  ['fouls', 'Faltas'], ['pointsInPaint', 'Puntos en la zona'], ['fastBreakPoints', 'Puntos al contraataque'], ['largestLead', 'Máxima ventaja']];
const canCmp = m => !!T[m.h.T.id] && !!T[m.a.T.id];
function lPanel(m) {
  const o = LV.sum[m.id], cmp = canCmp(m);
  const toCmp = `<button type="button" class="more sm" data-lcmp="${esc(m.h.T.id)}|${esc(m.a.T.id)}">${ICON.cmp}Analizar este partido</button>`;
  if (!o?.j) return o?.err ? `<p class="empty">No se han podido cargar las estadísticas de este partido (${esc(o.err)}). <button type="button" class="more sm" data-lretry="${esc(m.id)}">Reintentar</button></p>`
    : '<p class="mut lload">Cargando estadísticas…</p>';
  if (m.state === 'pre') return `<p class="empty">El partido aún no ha empezado: empieza a las ${m.dt.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}. Las estadísticas aparecerán aquí en cuanto empiece.</p>${m.venue ? `<p class="mut lfoot">${esc(m.venue)}</p>` : ''}${cmp ? `<p class="lact">${toCmp}</p>` : ''}`;
  const j = o.j, hid = m.h.T.id, sideOf = id => String(id) === hid ? 'h' : 'a', box = {}, qs = { h: [], a: [] };
  for (const t of j.boxscore?.teams ?? []) box[sideOf(t.team?.id)] = Object.fromEntries((t.statistics ?? []).map(x => [x.name, x.displayValue]));
  for (const c of j.header?.competitions?.[0]?.competitors ?? []) qs[sideOf(c.team?.id)] = (c.linescores ?? []).map(l => l.displayValue ?? l.value ?? '');
  const nq = Math.max(4, qs.h.length, qs.a.length), qh = i => i < 4 ? `${i + 1}º` : i === 4 ? 'Pr.' : `${i - 3}ª pr.`;
  const qtab = `<div class="scroll"><table class="tbl qtab"><thead><tr><th class="l">Equipo</th>${Array.from({ length: nq }, (_, i) => `<th scope="col" title="${esc(perName(i + 1))}">${qh(i)}</th>`).join('')}<th>Total</th></tr></thead><tbody>
    ${['h', 'a'].map(s => { const tm = m[s].T; return `<tr><td class="l"><span class="tn">${badge(tm, 20)}${esc(tm.ab)}</span></td>${Array.from({ length: nq }, (_, i) => `<td>${esc(qs[s][i] ?? '')}</td>`).join('')}<td class="tot">${m[s].sc ?? ''}</td></tr>`; }).join('')}</tbody></table></div>`;
  const rows = LST.map(([k, n, made]) => {
    const raw = s => box[s]?.[k], num = s => { const v = raw(s); if (v == null || v === '') return null; return made ? +String(v).split('-')[0] : +v; };
    const a = num('h'), b = num('a'); if (a == null && b == null) return '';
    const fmt = s => { const v = raw(s); if (v == null || v === '') return '—'; if (!made) return esc(v); const [x, y] = String(v).split('-').map(Number); return `${x}/${y}${y ? ` <small>${Math.round(100 * x / y)}%</small>` : ''}`; };
    const mx = Math.max(a ?? 0, b ?? 0) || 1;
    return `<div class="drow"><span class="dv va">${fmt('h')}</span><div class="dt ta" aria-hidden="true"><i style="width:${(a ?? 0) / mx * 100}%"></i></div><span class="dl">${n}</span><div class="dt tb" aria-hidden="true"><i style="width:${(b ?? 0) / mx * 100}%"></i></div><span class="dv vb">${fmt('a')}</span></div>`;
  }).join('');
  // los 5 que más puntos llevan de cada equipo
  const pls = s => {
    const p = (j.boxscore?.players ?? []).find(x => sideOf(x.team?.id) === s), st = p?.statistics?.[0]; if (!st) return '';
    const ix = Object.fromEntries((st.labels ?? []).map((l, i) => [l, i]));
    const l = (st.athletes ?? []).filter(a => a.stats?.length && !a.didNotPlay).map(a => ({ id: String(a.athlete?.id), n: a.athlete?.shortName ?? a.athlete?.displayName ?? '', v: k => a.stats[ix[k]] ?? '' }))
      .sort((x, y) => (+y.v('PTS') || 0) - (+x.v('PTS') || 0)).slice(0, 5);
    if (!l.length) return '';
    return `<div><h4 class="tn">${badge(m[s].T, 20)}${esc(m[s].T.n)}</h4><table class="tbl"><thead><tr><th class="l">Jugador</th><th title="Minutos">Min</th><th title="Puntos">Pts</th><th title="Rebotes">Reb</th><th title="Asistencias">Ast</th></tr></thead><tbody>
      ${l.map(x => `<tr><td class="l">${INFO[x.id] || SQP[x.id] ? `<button type="button" class="lk" data-p="${esc(x.id)}">${esc(x.n)}</button>` : esc(x.n)}</td><td>${esc(x.v('MIN'))}</td><td class="pts">${esc(x.v('PTS'))}</td><td>${esc(x.v('REB'))}</td><td>${esc(x.v('AST'))}</td></tr>`).join('')}</tbody></table></div>`;
  };
  const pl = pls('h') + pls('a');
  return `<div class="lph"><span class="tn">${badge(m.h.T, 22)}<b>${esc(m.h.T.s)}</b></span><span class="tn r"><b>${esc(m.a.T.s)}</b>${badge(m.a.T, 22)}</span></div>
    ${qtab}${rows ? `<div class="lstats">${rows}</div>` : '<p class="empty">Todavía no hay estadísticas de este partido.</p>'}
    ${pl ? `<h3 class="lh3">Los que más puntos llevan</h3><div class="lpl">${pl}</div>` : ''}
    <p class="lact">${cmp ? toCmp : ''}${m.venue ? `<span class="mut">${esc(m.venue)}</span>` : ''}</p>`;
}
function lRow(m) {
  const on = LV.x === m.id, live = isLive(m), s = m.h.sc == null ? '' : `${m.h.sc} - ${m.a.sc}`;
  const an = canCmp(m) ? `<button type="button" class="lan" data-lcmp="${esc(m.h.T.id)}|${esc(m.a.T.id)}" aria-label="${esc(`Analizar ${m.h.T.n} - ${m.a.T.n}`)}">${ICON.cmp}<span>Analizar</span></button>`
    : `<span class="lan ph" aria-hidden="true">${ICON.cmp}<span>Analizar</span></span>`;
  return `<li><div class="lmw"><button type="button" class="lm${live ? ' on' : ''}" data-lx="${esc(m.id)}" aria-expanded="${on}">
    <span class="lst">${live ? '<i class="ldot" aria-hidden="true"></i>' : ''}${esc(stTxt(m))}</span>
    <span class="ltm h${m.h.w ? ' w' : ''}"><span class="nm"><span class="nl">${esc(m.h.T.n)}</span><span class="ns">${esc(m.h.T.s)}</span></span>${badge(m.h.T, 24)}</span>
    <span class="lsc${s ? '' : ' pend'}">${s || 'vs'}</span>
    <span class="ltm a${m.a.w ? ' w' : ''}">${badge(m.a.T, 24)}<span class="nm"><span class="nl">${esc(m.a.T.n)}</span><span class="ns">${esc(m.a.T.s)}</span></span></span>
    <svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>${an}</div>
    ${on ? `<div class="lpanel" role="region" aria-label="${esc(`Estadísticas de ${m.h.T.n} - ${m.a.T.n}`)}">${lPanel(m)}</div>` : ''}</li>`;
}
const ymShift = (ym, n) => { const d = new Date(+ym.slice(0, 4), +ym.slice(4, 6) - 1 + n, 1, 12); return ymdL(d).slice(0, 6); };
function calPick(k, today) {
  const cm = LV.cm ?? monthOf(k), CD = calDays();
  const first = dayOf(cm + '01'), n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), lead = (first.getDay() + 6) % 7;
  const cells = Array.from({ length: lead }, () => '<span></span>').join('') + Array.from({ length: n }, (_, i) => {
    const d = cm + String(i + 1).padStart(2, '0'), c = CD[d] ?? 0, x = dayOf(d);
    return `<button type="button" data-lday="${d}" class="${c ? 'has' : ''}${d === today ? ' tdy' : ''}" aria-pressed="${d === k}" aria-label="${esc(x.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }))}: ${c ? plural(c, 'partido') : 'sin partidos'}"><b>${i + 1}</b>${c ? `<small>${c}</small>` : ''}</button>`;
  }).join('');
  const mn = first.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  return `<div class="lcal"><div class="lcalh"><button type="button" data-lcm="-1" aria-label="Mes anterior">${arrowI('M15 5l-7 7 7 7')}</button><b aria-live="polite">${esc(cap(mn))}</b><button type="button" data-lcm="1" aria-label="Mes siguiente">${arrowI('M9 5l7 7-7 7')}</button></div>
    <div class="lcalg" role="group" aria-label="Días de ${esc(mn)}">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(w => `<i aria-hidden="true">${w}</i>`).join('')}${cells}</div>
    <p class="lcaln">Los días con partidos llevan el número de partidos.</p></div>`;
}
function vLive() {
  const today = ymdL(new Date()), CD = calDays();
  const head = (extra = '') => `<section class="green"><div class="wrap"><p class="eyebrow"><span class="ldot" aria-hidden="true"></span><span>NBA</span></p>
    <h1>Directo</h1><p>Los partidos de cada día con sus estadísticas. Pulsa un partido para verlas; mientras se juega, se actualiza solo.</p>${extra}</div></section>`;
  // primera vez: hoy si hay partidos; si no, el próximo día con partidos (o el último que hubo)
  if (LV.day == null) {
    const ds = Object.keys(CD).sort(), nx = ds.find(d => d >= today), pv = [...ds].reverse().find(d => d < today);
    LV.day = CD[today] || !(nx || pv) ? today : nx || pv; LV.moved = LV.day !== today;
  }
  const k = LV.day, need = daysFor(k).filter(d => !LV.d[d] && !LV.err[d]);
  if (need.length) {
    app.innerHTML = head() + loadingBox('Cargando los partidos…');
    Promise.all(need.map(d => loadDay(d))).then(() => { if (view() === 'directo') render(); });
    return;
  }
  const list = dayMatches(k), errs = daysFor(k).some(d => LV.err[d]), nLive = list.filter(isLive).length;
  const dl = dayOf(k).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const strip = Object.keys(CD).filter(d => monthOf(d) === monthOf(k)).sort().map(d => { const x = dayOf(d); return `<button type="button" data-lday="${d}" aria-pressed="${d === k}"${d === today ? ' class="nxt"' : ''} aria-label="${esc(x.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }))}">${esc(x.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', ''))} ${x.getDate()}</button>`; }).join('');
  const bar = `<div class="jbar"><div class="jnav"><button type="button" data-lday="${addDays(k, -1)}" aria-label="Día anterior">${arrowI('M15 5l-7 7 7 7')}</button>
    <div class="jcur" aria-live="polite"><b>${k === today ? 'Hoy' : esc(cap(dl))}</b><small>${k === today ? esc(dl) : plural(list.length, 'partido')}</small></div>
    <button type="button" data-lday="${addDays(k, 1)}" aria-label="Día siguiente">${arrowI('M9 5l7 7-7 7')}</button></div>
    ${k !== today ? `<button type="button" class="jgo" data-lday="${today}">Hoy</button>` : ''}
    <button type="button" class="jgo jcal" data-lcal aria-expanded="${!!LV.cal}">${ICON.cal}Calendario</button>
    ${nLive ? `<span class="jnow">${plural(nLive, 'partido')} en juego</span>` : ''}</div>
    ${LV.cal ? calPick(k, today) : ''}
    ${strip ? `<div class="jfan" role="group" aria-label="Días con partidos">${strip}</div>` : ''}`;
  const note = LV.moved && k !== today ? `<p class="mut lnote">Hoy no hay partidos de la NBA: ${k > today ? 'estos son los próximos' : 'estos son los últimos'}.</p>` : '';
  app.innerHTML = head(bar) + `<section class="wrap sec">${note}
    ${list.length ? `<article class="card lcard"><div class="lch">${usFlag(20)}<h2>NBA</h2><span class="mut">${plural(list.length, 'partido')}</span></div><ol class="lml">${list.map(lRow).join('')}</ol></article>`
      : `<p class="empty">No hay partidos de la NBA el ${esc(dl)}.</p>`}
    ${errs ? '<p class="mut lfoot">No se han podido cargar todos los partidos. <button type="button" class="more sm" data-lreload>Reintentar</button></p>' : ''}
    <p class="mut lfoot">Horas de aquí. Primero, el equipo que juega en casa.</p></section>`;
  const fan = $('.jfan'), b = $('.jfan [aria-pressed=true]');
  if (fan && b) fan.scrollLeft += b.getBoundingClientRect().left - fan.getBoundingClientRect().left - (fan.clientWidth - b.offsetWidth) / 2;
  const open = LV.x && list.find(m => m.id === LV.x); if (open) loadSum(open);
}
// actualización automática cada 30 s, si se está viendo un día con partidos en juego o a punto de empezar
setInterval(() => {
  if (view() !== 'directo' || D.hidden || !L || !LV.day) return;
  const now = Date.now(), act = dayMatches(LV.day).filter(m => m.state === 'in' || (m.state === 'pre' && m.dt - now < 5 * 6e4 && now - m.dt < 3 * 36e5));
  if (!act.length) return;
  Promise.all(daysFor(LV.day).map(d => loadDay(d, true))).then(() => {
    const open = LV.x && dayMatches(LV.day).find(m => m.id === LV.x);
    if (open && open.state !== 'pre') loadSum(open, true);
    if (view() === 'directo' && !dlg.open) render();
  });
}, 30000);

/* ---------- Apuestas: cuota aproximada de cada apuesta y boleto ---------- */
// Puntos (ganador, hándicap, totales, 1ª mitad, 1er cuarto, prórroga): los puntos que se esperan de cada equipo
// salen de su fuerza en ataque y en defensa (cuántos mete y cuántos encaja, teniendo en cuenta contra quién jugó,
// con los partidos recientes pesando más: la mitad a los HLP días), de la ventaja de jugar en casa y de si juega
// dos días seguidos (B2B puntos menos). Con eso, la diferencia y el total siguen una normal con las desviaciones de
// SIG, medidas con los partidos ya jugados. Comparado con las cuotas de DraftKings de 1.464 partidos, el hándicap
// se queda a unos 3 puntos del suyo y el total, a unos 4.
// Rebotes, asistencias, triples, robos y tapones: igual, la fuerza de cada equipo y la distribución de Poisson
// (o la binomial negativa si varían más). Probado con unos 1.400 partidos: acierta más que contar los 10 últimos.
const HLP = 90, KP = 4, B2B = 1.5, OTC = .0456, MUHL = 20;
const SIG = { m: 13.5, t: 18.5, team: 12 };
// mitades y cuartos: desviación típica de la diferencia (m), del total (t) y de los puntos de un equipo (team),
// medidas con 1.464 partidos y la fuerza de los equipos de antes de cada uno. La 2ª mitad cuenta la prórroga.
const SIGP = { 1: { m: 11.45, t: 12.2, team: 8.4 }, 2: { m: 11, t: 13.8, team: 8.8 }, q1: { m: 8.57, t: 8.2, team: 5.93 },
  q2: { m: 8.36, t: 8.4, team: 5.93 }, q3: { m: 8.41, t: 8.76, team: 6.07 }, q4: { m: 8.11, t: 8.71, team: 5.95 } };
const sigOf = (per, k) => (SIGP[per] ?? SIG)[k];
const Phi = x => { const t = 1 / (1 + .2316419 * Math.abs(x)), y = .3989423 * Math.exp(-x * x / 2) * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - y : y; };
const LGC = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, .1208650973866179e-2, -.5395239384953e-5];
const lgam = x => { let y = x, t = x + 5.5, q = 1.000000000190015; t -= (x + .5) * Math.log(t); for (const g of LGC) q += g / ++y; return -t + Math.log(2.5066282746310005 * q / x); };
const pois = (l, k) => l > 0 ? Math.exp(-l + k * Math.log(l) - lgam(k + 1)) : k === 0 ? 1 : 0;
const nbp = (mu, r, k) => !(mu > 0) ? (k === 0 ? 1 : 0) : r ? Math.exp(lgam(k + r) - lgam(r) - lgam(k + 1) + r * Math.log(r / (r + mu)) + k * Math.log(mu / (r + mu))) : pois(mu, k);
const nbOver = (mu, th, r) => { if (!(mu > 0)) return 0; let c = 0; for (let k = 0; k <= th; k++) c += nbp(mu, r, k); return Math.max(0, 1 - c); };
function ratings() {
  if (L._rt) return L._rt;
  const now = L.ms[0]?.dt.getTime() ?? Date.now();
  const rows = L.ms.map(m => ({ h: m.h, a: m.a, hp: m.st.h.p, ap: m.st.a.p, t: m.dt.getTime(), w: Math.exp(-(now - m.dt) / 864e5 / HLP) })).filter(r => r.w > .01);
  const W = sum(rows.map(r => r.w)) || 1, mu = sum(rows.map(r => r.w * (r.hp + r.ap))) / (2 * W);
  let H = sum(rows.map(r => r.w * (r.hp - r.ap))) / W / 2;
  const o = {}, df = {}; for (const r of rows) { o[r.h] = o[r.a] = df[r.h] = df[r.a] = 0; }
  for (let i = 0; i < 15; i++) {
    const on = {}, od = {}, dn = {}, dd = {}, ad = (x, k, v) => { x[k] = (x[k] ?? 0) + v; };
    for (const r of rows) {
      ad(on, r.h, r.w * (r.hp - mu - H - df[r.a])); ad(od, r.h, r.w); ad(on, r.a, r.w * (r.ap - mu + H - df[r.h])); ad(od, r.a, r.w);
      ad(dn, r.a, r.w * (r.hp - mu - H - o[r.h])); ad(dd, r.a, r.w); ad(dn, r.h, r.w * (r.ap - mu + H - o[r.a])); ad(dd, r.h, r.w);
    }
    // KP: como si cada equipo tuviera unos partidos más de un equipo medio (pocos partidos no dan valores extremos)
    for (const t in o) { o[t] = on[t] / (od[t] + KP); df[t] = dn[t] / (dd[t] + KP); }
    H = sum(rows.map(r => r.w * ((r.hp - r.ap) - (o[r.h] + df[r.a]) + (o[r.a] + df[r.h])))) / W / 2;
  }
  // qué parte de los puntos del partido (con la prórroga) llega en cada mitad y en cada cuarto
  // por separado para el de casa y el de fuera: el de casa saca su ventaja en el 1er y el 3er cuarto (con los titulares) y
  // casi nada en el 2º (en 1.669 partidos, +0,7 y +0,6 puntos frente a 0,0 en el 2º)
  const last = L.ms.filter(m => m.st.h.q.length >= 4 && m.st.a.q.length >= 4).slice(0, 1200), sh = {};
  const th = sum(last.map(m => m.st.h.p)) || 1, ta = sum(last.map(m => m.st.a.p)) || 1;
  for (const p in PERI) sh[p] = [sum(last.map(m => V(m.st.h, 'p', p))) / th, sum(last.map(m => V(m.st.a, 'p', p))) / ta];
  // lo normal en la NBA cambia a lo largo de la temporada: se mide con los partidos más recientes (media vida MUHL días).
  // Con 1.359 partidos ya jugados, con 90 días el cálculo se pasaba en 1 punto por partido (2,2 esta temporada) y
  // fallaba algo más (error de 18,97 puntos en el total frente a 18,89).
  const w2 = rows.map(r => Math.exp(-(now - r.t) / 864e5 / MUHL)), mu2 = sum(rows.map((r, i) => w2[i] * (r.hp + r.ap))) / (2 * sum(w2) || 1);
  return L._rt = { mu: mu2, H, o, df, sh };
}
// día de un partido según la hora de allí (para saber si un equipo juega dos días seguidos)
const usDay = d => Math.floor(d.getTime() / 864e5 - .3);
const b2b = (t, dt) => { const k = usDay(dt) - 1; return L.cal.some(f => (f.h === t || f.a === t) && usDay(f.dt) === k); };
const nextOf = (h, a) => L.cal.find(f => f.h === h && f.a === a && f.st !== 'post' && f.dt.getTime() > Date.now() - 3 * 36e5);
function expect(c) {
  if (c._e !== undefined) return c._e;
  const R = ratings(); if (R.o[c.h] == null || R.o[c.a] == null) return c._e = null;
  const nx = nextOf(c.h, c.a), bh = !!nx && b2b(c.h, nx.dt), ba = !!nx && b2b(c.a, nx.dt);
  const eh = R.mu + R.H + R.o[c.h] + R.df[c.a] - (bh ? B2B : 0), ea = R.mu - R.H + R.o[c.a] + R.df[c.h] - (ba ? B2B : 0);
  return c._e = { eh, ea, mg: eh - ea, tot: eh + ea, sh: R.sh, bh, ba, nx };
}
// rebotes, asistencias, triples…: fuerza de cada equipo (lo que hace y lo que concede) con Poisson o binomial negativa
function sRatings(k) {
  const cache = L._sr ??= {}; if (k in cache) return cache[k];
  const now = L.ms[0]?.dt.getTime() ?? Date.now(), K = 5;
  const rows = L.ms.map(m => ({ h: m.h, a: m.a, x: m.st.h[k], z: m.st.a[k], w: Math.exp(-(now - m.dt) / 864e5 / HLP) })).filter(r => r.x != null && r.z != null && r.w > .01);
  if (rows.length < 30) return cache[k] = null;
  const att = {}, def = {}, mu = sum(rows.map(r => r.w * (r.x + r.z))) / sum(rows.map(r => 2 * r.w)) || 1;
  for (const r of rows) att[r.h] = att[r.a] = def[r.h] = def[r.a] = 1;
  let mh = mu, ma = mu;
  for (let it = 0; it < 15; it++) {
    let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
    for (const r of rows) { a1 += r.w * r.x; a2 += r.w * att[r.h] * def[r.a]; b1 += r.w * r.z; b2 += r.w * att[r.a] * def[r.h]; }
    mh = a1 / a2 || mu; ma = b1 / b2 || mu;
    const gn = {}, gd = {}, cn = {}, cd = {}, ad = (o, q, v) => { o[q] = (o[q] ?? 0) + v; };
    for (const r of rows) {
      ad(gn, r.h, r.w * r.x); ad(gd, r.h, r.w * mh * def[r.a]); ad(gn, r.a, r.w * r.z); ad(gd, r.a, r.w * ma * def[r.h]);
      ad(cn, r.a, r.w * r.x); ad(cd, r.a, r.w * mh * att[r.h]); ad(cn, r.h, r.w * r.z); ad(cd, r.h, r.w * ma * att[r.a]);
    }
    for (const t in att) { att[t] = (gn[t] + K * mu) / (gd[t] + K * mu); def[t] = (cn[t] + K * mu) / (cd[t] + K * mu); }
    const n = Object.keys(att).length, sa = sum(Object.values(att)) / n, sd = sum(Object.values(def)) / n;
    for (const t in att) { att[t] /= sa; def[t] /= sd; }
  }
  let sT = 0, sT2 = 0, s1 = 0, s12 = 0;
  for (const r of rows) {
    const eh = mh * att[r.h] * def[r.a], ea = ma * att[r.a] * def[r.h], et = eh + ea;
    sT += r.w * ((r.x + r.z - et) ** 2 - et); sT2 += r.w * et * et; s1 += r.w * ((r.x - eh) ** 2 - eh + (r.z - ea) ** 2 - ea); s12 += r.w * (eh * eh + ea * ea);
  }
  return cache[k] = { att, def, mh, ma, rT: sT > 0 ? sT2 / sT : null, r1: s1 > 0 ? s12 / s1 : null };
}
function sLam(c, k) {
  const R = sRatings(k); if (!R || R.att[c.h] == null || R.att[c.a] == null) return null;
  return { a: R.mh * R.att[c.h] * R.def[c.a], b: R.ma * R.att[c.a] * R.def[c.h], rT: R.rT, r1: R.r1 };
}
// mercados. Las líneas se colocan alrededor de lo esperado, como hacen las casas: la del medio es la más pareja.
// kind: ml ganador, hc hándicap, line más/menos de, yn sí/no, w3 ganador con empate posible (mitad y cuarto)
const BT = [['main', 'Ganador y puntos'], ['half', 'Mitades y cuartos'], ['mas', 'Rebotes, asistencias y triples'], ['jug', 'Jugadores']];
// mitades y cuartos: [código, periodo, nombre, «de la» / «del», paso del hándicap, del total y de los puntos de cada equipo]
const BPER = [['h1', '1', '1ª mitad', 'de la', 3, 4, 3], ['h2', '2', '2ª mitad', 'de la', 3, 4, 3], ['q1', 'q1', '1er cuarto', 'del', 2, 3, 2],
  ['q2', 'q2', '2º cuarto', 'del', 2, 3, 2], ['q3', 'q3', '3er cuarto', 'del', 2, 3, 2], ['q4', 'q4', '4º cuarto', 'del', 2, 3, 2]];
const BM = [
  { k: 'ml', t: 'main', n: 'Ganador (con prórroga)', kind: 'ml' },
  { k: 'hc', t: 'main', n: 'Hándicap (con prórroga)', kind: 'hc', step: 4 },
  { k: 'pt', t: 'main', n: 'Puntos en el partido (con prórroga)', kind: 'line', st: 'p', who: 'tot', step: 5, nl: 2 },
  { k: 'pA', t: 'main', n: 'Puntos de {A}', kind: 'line', st: 'p', who: 'A', step: 4 },
  { k: 'pB', t: 'main', n: 'Puntos de {B}', kind: 'line', st: 'p', who: 'B', step: 4 },
  { k: 'ot', t: 'main', n: '¿Habrá prórroga?', kind: 'yn' },
  // ganador, hándicap, puntos del partido y de cada equipo en cada mitad y en cada cuarto (h1w, h1hc, h1t, h1A, h1B…)
  ...BPER.flatMap(([pc, per, pn, de, shc, st, s1]) => {
    const en = `en ${de === 'del' ? 'el' : 'la'} ${pn}`, ot = per === '2' ? ' (con prórroga)' : '';
    return [{ k: pc + 'w', t: 'half', pc, n: `Ganador ${de} ${pn}${ot}`, kind: 'w3', per },
      { k: pc + 'hc', t: 'half', pc, n: `Hándicap ${de} ${pn}${ot}`, kind: 'hc', per, step: shc },
      { k: pc + 't', t: 'half', pc, n: `Puntos ${en}${ot}`, kind: 'line', st: 'p', per, who: 'tot', step: st },
      { k: pc + 'A', t: 'half', pc, n: `Puntos de {A} ${en}${ot}`, kind: 'line', st: 'p', per, who: 'A', step: s1 },
      { k: pc + 'B', t: 'half', pc, n: `Puntos de {B} ${en}${ot}`, kind: 'line', st: 'p', per, who: 'B', step: s1 }];
  }),
  { k: 'rT', t: 'mas', n: 'Rebotes en el partido', kind: 'line', st: 'reb', who: 'tot', step: 4 },
  { k: 'aT', t: 'mas', n: 'Asistencias en el partido', kind: 'line', st: 'ast', who: 'tot', step: 3 },
  { k: 'tT', t: 'mas', n: 'Triples en el partido', kind: 'line', st: 'tp', who: 'tot', step: 3 },
  { k: 'tA', t: 'mas', n: 'Triples de {A}', kind: 'line', st: 'tp', who: 'A', step: 2 },
  { k: 'tB', t: 'mas', n: 'Triples de {B}', kind: 'line', st: 'tp', who: 'B', step: 2 },
];
const BMK = Object.fromEntries(BM.map(m => [m.k, m]));
const mName = (m, A, B) => m.n.replace('{A}', A.n).replace('{B}', B.n);
// parte de los puntos de cada equipo [casa, fuera] que llega en ese periodo
const shareOf = (e, per) => per && per !== 'ft' ? e.sh[per] ?? [.25, .25] : [1, 1];
const perE = (e, per) => { const [x, y] = shareOf(e, per); return { a: e.eh * x, b: e.ea * y, mg: e.eh * x - e.ea * y }; };
// lo esperado de un mercado de líneas (puntos con la normal; el resto con la fuerza de cada equipo)
function muOf(c, m) {
  if (m.st === 'p') { const e = expect(c); if (!e) return null; const q = perE(e, m.per); return m.who === 'A' ? q.a : m.who === 'B' ? q.b : q.a + q.b; }
  const l = sLam(c, m.st); return l ? (m.who === 'A' ? l.a : m.who === 'B' ? l.b : l.a + l.b) : null;
}
function linesOf(c, m) {
  if (m.kind === 'hc') { const e = expect(c); if (!e) return []; const x = Math.floor(-perE(e, m.per).mg) + .5; return [x - m.step, x, x + m.step]; }
  const mu = muOf(c, m); if (mu == null) return [];
  const x = Math.floor(mu) + .5, n = m.nl ?? 1, out = [];
  for (let i = -n; i <= n; i++) if (x + i * m.step > 0) out.push(x + i * m.step);
  return out;
}
// opciones: [código, texto completo, texto corto]. k: 'n' nombre completo o 's' corto (botones)
function optLab(m, o, A, B, k = 'n') {
  if (m.isP) { const x = +o.slice(1), w = PBMK[m.st].w; return o[0] === 'o' ? (k === 's' ? `Más ${f1(x)}` : `Más de ${f1(x)} ${w}`) : (k === 's' ? `Menos ${f1(x)}` : `Menos de ${f1(x)} ${w}`); }
  if (m.kind === 'ml' || m.kind === 'w3') return o === '1' ? (k === 's' ? A.s : `Gana ${A.n}`) : o === '2' ? (k === 's' ? B.s : `Gana ${B.n}`) : 'Empate';
  if (m.kind === 'yn') return o === 'si' ? 'Sí' : 'No';
  if (m.kind === 'hc') { const x = +o.slice(1); return o[0] === 'A' ? `${A[k]} ${signed(x)}` : `${B[k]} ${signed(-x)}`; }
  const x = +o.slice(1); return o[0] === 'o' ? (k === 's' ? 'Más' : `Más de ${f1(x)}`) : (k === 's' ? 'Menos' : `Menos de ${f1(x)}`);
}
// en un mismo partido solo cabe una opción de cada mercado (y de cada línea)
const grpOf = (m, o) => m.isP || m.kind === 'line' || m.kind === 'hc' ? m.k + '|' + o.slice(1) : m.k;
const slipKey = b => [b.h, b.a, b.m, b.o].join('|');
// fixed: el contexto de las cuotas (no cambia con los botones de arriba). Sin fixed: el de los porcentajes.
function betCtx(h, a, fixed) {
  if (!T[h] || !T[a]) return null;
  const sp = !fixed && S.bv === 'split', n = fixed ? 10 : S.bn;
  return { h, a, sp, la: pick(h, n, sp ? 'home' : 'all'), lb: pick(a, n, sp ? 'away' : 'all') };
}
function betP(c, m, o) {
  if (!c) return null;
  if (m.isP) return pProb(c, m, o);
  let p;
  if (m.kind === 'line' && m.st !== 'p') {
    const l = sLam(c, m.st); if (!l) return null;
    const th = Math.floor(+o.slice(1)), ov = m.who === 'tot' ? nbOver(l.a + l.b, th, l.rT) : nbOver(m.who === 'A' ? l.a : l.b, th, l.r1);
    p = o[0] === 'o' ? ov : 1 - ov;
  } else {
    const e = expect(c); if (!e) return null;
    const mg = perE(e, m.per).mg;
    if (m.kind === 'ml') { const pa = Phi(e.mg / SIG.m); p = o === '1' ? pa : 1 - pa; }
    else if (m.kind === 'hc') { const pa = Phi((mg + +o.slice(1)) / sigOf(m.per, 'm')); p = o[0] === 'A' ? pa : 1 - pa; }
    else if (m.kind === 'yn') { const y = OTC * Math.exp(-e.mg * e.mg / (2 * SIG.m * SIG.m)); p = o === 'si' ? y : 1 - y; }
    else if (m.kind === 'w3') {
      const s = sigOf(m.per, 'm'), pa = 1 - Phi((.5 - mg) / s), pb = Phi((-.5 - mg) / s);
      p = o === '1' ? pa : o === '2' ? pb : 1 - pa - pb;
    } else {
      const mu = muOf(c, m), s = sigOf(m.per, m.who === 'tot' ? 't' : 'team'), ov = 1 - Phi((+o.slice(1) - mu) / s);
      p = o[0] === 'o' ? ov : 1 - ov;
    }
  }
  return p == null || !isFinite(p) ? null : Math.min(.99, Math.max(.01, p));
}
// porcentaje de lo que pasó en los partidos elegidos arriba (sin suavizar): la media de los dos equipos
const avg2 = (x, y) => x == null || y == null ? null : (x + y) / 2;
function histP(c, m, o) {
  if (!c) return null;
  if (m.isP) return pHist(c, m, o);
  const { la, lb } = c;
  const fr = (l, f) => { let n = 0, k = 0; for (const x of l) { const v = f(x); if (v == null) continue; n++; if (v) k++; } return n ? k / n : null; };
  const both = (fa, fb = fa) => avg2(fr(la, fa), fr(lb, fb));
  const per1 = m.per ?? 'ft', dif = x => sub(V(x.F, 'p', per1), V(x.A, 'p', per1));
  if (m.kind === 'ml' || m.kind === 'w3') {
    const g = t => x => { const v = dif(x); return v == null ? null : t(v); };
    const pa = both(g(v => v > 0), g(v => v < 0)), pe = both(g(v => v === 0)), pb = both(g(v => v < 0), g(v => v > 0));
    return pa == null ? null : o === '1' ? pa : o === '2' ? pb : pe;
  }
  if (m.kind === 'yn') { const y = both(x => x.m.ot > 0); return y == null ? null : o === 'si' ? y : 1 - y; }
  const x0 = +o.slice(1);
  if (m.kind === 'hc') {
    const y = both(x => { const v = dif(x); return v == null ? null : v + x0 > 0; }, x => { const v = dif(x); return v == null ? null : v < x0; });
    return y == null ? null : o[0] === 'A' ? y : 1 - y;
  }
  const val = (s, x) => m.st === 'p' ? V(s, 'p', per1) : s[m.st] ?? null;
  const own = x => val(x.F), opp = x => val(x.A), gt = g => x => { const v = g(x); return v == null ? null : v > x0; }, tot = x => add(own(x), opp(x));
  const ov = m.who === 'tot' ? both(gt(tot)) : m.who === 'A' ? both(gt(own), gt(opp)) : both(gt(opp), gt(own));
  return ov == null ? null : o[0] === 'o' ? ov : 1 - ov;
}
/* ---------- cuotas reales de una casa (DraftKings, de ESPN) ---------- */
// Las cuotas americanas ('-110', '+149') pasan a decimal (1.91, 2.49) y a probabilidad con el margen de la casa.
const am2dec = v => v == null ? null : (v > 0 ? 1 + v / 100 : 1 + 100 / -v);
// probabilidad "justa" quitando el margen: cada una se divide por la suma de las del mismo mercado
function fairP(pair){
  const [a, b] = pair.map(am2dec);
  if(a == null || b == null) return null;
  const s = 1 / a + 1 / b;
  return [1 / a / s, 1 / b / s];
}
const oddsOf = (h, a) => ODDS[nextOf(h, a)?.id ?? ''] ?? null;
// ¿esta opción es del partido entero y del mercado que la casa publica?
function realOdd(g, m, o){
  if(!g) return null;
  if(m.k === 'ml'){
    const p = fairP([g.ml?.h, g.ml?.a]); if(!p) return null;
    return { p: o === '1' ? p[0] : p[1], odd: am2dec(o === '1' ? g.ml.h : g.ml.a) };
  }
  if(m.k === 'hc'){
    const x = +o.slice(1), l = g.spread?.line;
    if(l == null || Math.abs(x - l) > .01) return null;   // la línea de la casa es la del local (+4,5: el local empieza con 4,5 puntos)
    const p = fairP([g.spread.hOdds, g.spread.aOdds]); if(!p) return null;
    return { p: o[0] === 'A' ? p[0] : p[1], odd: am2dec(o[0] === 'A' ? g.spread.hOdds : g.spread.aOdds) };
  }
  if(m.k === 'pt'){
    const x = +o.slice(1), l = g.total?.line;
    if(l == null || Math.abs(x - l) > .01) return null;
    const p = fairP([g.total.over, g.total.under]); if(!p) return null;
    return { p: o[0] === 'o' ? p[0] : p[1], odd: am2dec(o[0] === 'o' ? g.total.over : g.total.under) };
  }
  return null;
}
const hasReal = g => !!(g && (g.ml || g.spread || g.total));
// nuestras líneas y, si no está entre ellas, la que da la casa (g: partido entero; gp: mitades, cuartos y cada equipo)
function linesFor(c, m, g, gp) {
  const l = linesOf(c, m), x = m.k === 'hc' ? g?.spread?.line : m.k === 'pt' ? g?.total?.line : gp?.t?.[m.k]?.l;
  if (x == null || !isFinite(x) || Math.abs(x % 1) !== .5 || l.some(y => Math.abs(y - x) < .01)) return l;
  return [...l, x].sort((a, b) => a - b);
}

/* ---------- cuotas reales de DraftKings en el resto de mercados (data/nba-props.json, de ESPN) ---------- */
// Mitades, cuartos, puntos de cada equipo, prórroga y jugadores: la línea de la casa, con «más» y «menos», y en jugadores
// también sus escalones («20 o más» es más de 19,5). Las baja update-nba-props.cjs varias veces al día; las casas las
// publican el mismo día del partido.
const propGameOf = (h, a) => { const g = PROPS[nextOf(h, a)?.id ?? '']; return g && (g.p || g.t) ? g : null; };
// mercado de equipo: { l, o, u } (más y menos de l), { l, A, B } (hándicap, l es la línea del local) o { si, no }
function realTeamOdd(g, m, o) {
  const r = !m || m.isP ? null : g?.t?.[m.k]; if (!r) return null;
  let odd = null;
  if (m.kind === 'yn') odd = r[o];
  else if (m.kind === 'line' && Math.abs(+o.slice(1) - r.l) < .01) odd = o[0] === 'o' ? r.o : r.u;
  else if (m.kind === 'hc' && Math.abs(+o.slice(1) - r.l) < .01) odd = o[0] === 'A' ? r.A : r.B;
  return odd > 1 ? { odd } : null;
}
// jugador: en su línea, «más» y «menos»; en otra, solo «más», si la casa tiene ese escalón
function realPropOdd(g, m, o) {
  const r = m?.isP ? g?.p?.[m.pid]?.[m.st] : null; if (!r) return null;
  const x = +o.slice(1), odd = r.l != null && Math.abs(x - r.l) < .01 ? (o[0] === 'o' ? r.o : r.u) : o[0] === 'o' ? r.alt?.[x.toFixed(1)] : null;
  return odd > 1 ? { odd } : null;
}
// la cuota de la casa de una opción, si la hay
const bookOdd = (h, a, m, o) => realOdd(oddsOf(h, a), m, o) ?? realTeamOdd(propGameOf(h, a), m, o) ?? realPropOdd(propGameOf(h, a), m, o);
// opciones de un jugador: si la casa tiene su línea, esa en el medio (más y menos) y, arriba y abajo, «más de» sus
// escalones más cercanos (si no los tiene, los nuestros)
function playerOpts(c, m, M, z, gp) {
  const r = gp?.p?.[m.pid]?.[m.st]; if (r?.l == null) return pOpts(c, m, M, z);
  const L = r.l, alt = Object.keys(r.alt ?? {}).map(Number), ok = x => { const p = betP(c, m, 'o' + x); return x > 0 && p != null && oddOf(m, p) <= 26 && oddOf(m, p) >= 1.02; };
  const near = (t, f) => alt.filter(f).sort((a, b) => Math.abs(a - t) - Math.abs(b - t))[0];
  const lo = near(L - z.step, x => x < L - .01) ?? (ok(L - z.step) ? L - z.step : null), hi = near(L + z.step, x => x > L + .01) ?? (ok(L + z.step) ? L + z.step : null);
  return [lo != null ? 'o' + lo : null, 'o' + L, 'u' + L, hi != null ? 'o' + hi : null].filter(Boolean);
}

// Cuota de casa: a la probabilidad se le suma el margen, como hacen las casas que quieren ganar dinero. Es mayor donde
// el cálculo es menos seguro (en el medio) y algo más en lo muy probable: p + k·√(p·(1-p)) + h·(p - 0,5 si pasa del 50%).
// Al 50%, 1,82 en equipos y 1,75 en jugadores; un 80% paga 1,17 y 1,14; un 20%, 4,17 y 3,91. Revisado en dic. 2026 con
// 2.346 cuotas de DraftKings (5 partidos: ganador, hándicap, puntos, mitades, cuartos, puntos de cada equipo y 2.266 de
// jugadores, con sus escalones): con el margen de antes, las nuestras quedaban algo por debajo de media pero por encima
// en un 35-45% de las apuestas, que son justo las que salen arriba en el generador (las de cuota más alta). Ahora quedan
// unos 0,10 por debajo de DraftKings entre 1,60 y 2,60 (como las casas españolas, que pagan menos) y por encima en un 25-33%.
const MK_T = [.10, .04], MK_P = [.14, .08];
const casa = (p, [k, h] = MK_T) => Math.max(1.01, 1 / Math.min(.995, p + k * Math.sqrt(p * (1 - p)) + h * Math.max(0, p - .5)));
const oddOf = (m, p) => casa(p, m?.isP ? MK_P : MK_T);
const f2 = v => v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const eur = v => f2(v) + ' €';
const qOf = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return n >= 1.01 && n < 10000 ? n : null; };
const stake = () => { const n = parseFloat(String(S.bs ?? '').replace(',', '.')); return n > 0 && n < 1e6 ? n : 0; };
const pTxt = p => Math.round(p * 100) + '%';
/* Apuestas de jugadores */
// Lo que hace el jugador por minuto en sus últimos partidos jugados esta temporada (win en PBM), suavizado con lo
// normal en su posición (como si tuviera pk minutos más de un jugador medio de su posición) y ajustado con lo que
// concede el rival frente a la media (a la potencia op). La probabilidad es la media de las de sus últimos PMIN partidos, cada
// una con los minutos que jugó, con la binomial negativa (PR: cuánto varía cada estadística de un partido a otro).
// Probado con unos 17.000 partidos de jugadores ya jugados: acierta más que contar en cuántos partidos lo hizo.
// PROT: minutos por partido (media de sus 10 últimos) para salir en la lista y en el generador: las casas solo ofrecen
// jugadores que juegan, y el cálculo se probó con ellos (a los que juegan poco los acerca demasiado a lo normal).
const PTOP = 10, PWIN = 15, PMIN = 10, PK = 100, PROT = 15;
// win: partidos que se miran; pk: minutos «de lo normal en su posición» con los que se suaviza; op: cuánto pesa lo que
// concede el rival. Elegidos con 5.687 actuaciones de esta temporada (cada una con los datos de antes): con 25 partidos
// se acierta algo más que con 15 en todo menos puntos y tapones; en triples, además, poco suavizado y sin rival (a los
// grandes tiradores los rebajaba demasiado: Klay Thompson, 3,6 triples por partido, se quedaba en 2,7).
const PBM = [
  { k: 'pts', n: 'Puntos', w: 'puntos', step: 5, r: 5, win: 15, pk: 100, op: .6, opp: t => t.p },
  { k: 'reb', n: 'Rebotes', w: 'rebotes', step: 2, r: 20, win: 25, pk: 100, op: 0, opp: t => t.reb },
  { k: 'ast', n: 'Asistencias', w: 'asistencias', step: 2, r: 20, win: 25, pk: 100, op: .3, opp: t => t.ast },
  { k: 'tp', n: 'Triples', w: 'triples', step: 1, r: 10, win: 25, pk: 30, op: 0, opp: t => t.tp },
  { k: 'pra', n: 'Pts + Reb + Ast', w: 'puntos, rebotes y asistencias', step: 5, r: 10, win: 25, pk: 100, op: .6, opp: t => add(add(t.p, t.reb), t.ast) },
  { k: 'stl', n: 'Robos', w: 'robos', step: 1, r: 10, win: 25, pk: 100, op: 0 },
];
const PBMK = Object.fromEntries(PBM.map(z => [z.k, z]));
if (!PBMK[S.bpm]) S.bpm = 'pts';
// Tapones y robos del equipo: no se apuesta (las casas casi nunca los ofrecen); siguen en las estadísticas. Los robos
// de cada jugador sí (DraftKings y Bet365 los tienen: más de 0,5, 1,5…). Las apuestas que ya no existen se quitan del boleto.
S.slip = S.slip.filter(b => !['sT', 'bT'].includes(b.m) && !/^p\.blk\./.test(String(b.m)));
// mercado de un jugador: p.<estadística>.<A o B>.<id del jugador>
function pmk(k) {
  const [, st, side, pid] = String(k).split('.'), z = PBMK[st];
  if (!z || !['A', 'B'].includes(side) || !pid) return null;
  return { k, isP: true, st, side, pid, n: pinfo(pid).name };
}
const mkOf = k => BMK[k] ?? (String(k).startsWith('p.') ? pmk(k) : null);
const papps = (pid, t) => apps(pid).filter(o => o.x.c === t);
// lo normal por minuto en cada posición esta temporada
function posPrior() {
  if (L._pp) return L._pp;
  const pr = {};
  for (const ap of Object.values(L.pa)) for (const { l } of ap) { const q = pr[pinfo(l[0]).pos] ??= { min: 0 }; q.min += l[2]; for (const k in PV) q[k] = (q[k] ?? 0) + PV[k](l); }
  return L._pp = pr;
}
// lo que concede el rival en sus 10 últimos partidos frente a la media de la NBA
function oppF(opp, z) {
  if (!z.opp || !z.op) return 1;
  const v = pick(opp, 10, 'all').map(x => z.opp(x.A)).filter(q => q != null);
  const b = (L._ob ??= {})[z.k] ??= avg(L.cur.flatMap(m => [z.opp(m.st.h), z.opp(m.st.a)]).filter(q => q != null));
  return !b || !v.length ? 1 : Math.pow((sum(v) + 3 * b) / (v.length + 3) / b, z.op);
}
function pModel(c, m) {
  const t = m.side === 'A' ? c.h : c.a, opp = m.side === 'A' ? c.a : c.h, ap = papps(m.pid, t);
  if (ap.length < 3) return null;
  const z = PBMK[m.st], w = ap.slice(0, z.win ?? PWIN), q = posPrior()[pinfo(m.pid).pos], pk = z.pk ?? PK;
  const min = sum(w.map(o => o.l[2])), tot = sum(w.map(o => PV[m.st](o.l))), prior = q?.min ? q[m.st] / q.min : tot / min;
  const rate = (tot + pk * prior) / (min + pk) * oppF(opp, z), mm = ap.slice(0, PMIN);
  return { rate, mm, mu: rate * avg(mm.map(o => o.l[2])), r: z.r, ap };
}
// Puntos y P+R+A: la varianza crece como PPHI veces la media (con r fijo, a las figuras les daba demasiados partidos
// flojos: en sus líneas por debajo de lo normal el cálculo decía 79% y pasó un 90%) y se mezcla un PLAM (30%) de lo que
// pasó en sus 10 últimos partidos con el equipo (el cálculo tardaba en ver las rachas: decía 68% y pasó un 79%).
// Probado con 5.687 actuaciones de esta temporada, cada una con los datos de antes: ahora dice 87% en las figuras y 79%
// en las rachas, y en general acierta más (logloss 0,4368 → 0,4295 en puntos y 0,4572 → 0,4515 en P+R+A). En rebotes,
// asistencias y triples el cálculo de siempre ya era el mejor.
const PPHI = { pts: 2.5, pra: 2.5 }, PLAM = { pts: .3, pra: .3 };
function pProb(c, m, o) {
  const M = pModel(c, m); if (!M) return null;
  const x = +o.slice(1), th = Math.floor(x), phi = PPHI[m.st], lam = PLAM[m.st];
  let ov = avg(M.mm.map(z => { const mu = M.rate * z.l[2]; return nbOver(mu, th, phi ? mu / (phi - 1) : M.r); }));
  if (lam) { const l10 = M.ap.slice(0, 10), h = l10.filter(z => PV[m.st](z.l) > x).length; ov = (1 - lam) * ov + lam * (h + 1) / (l10.length + 2); }
  return Math.min(.99, Math.max(.01, o[0] === 'o' ? ov : 1 - ov));
}
// líneas de un jugador: la del medio, cerca de lo que se espera que haga, y una por debajo y otra por encima
function pLines(M, z) { const x = Math.max(.5, Math.floor(M.mu) + .5); return [x - z.step, x, x + z.step].filter(v => v > 0); }
function pHist(c, m, o) {
  const ap = papps(m.pid, m.side === 'A' ? c.h : c.a), l = S.bn ? ap.slice(0, S.bn) : ap;
  if (!l.length) return null;
  const ov = l.filter(z => PV[m.st](z.l) > +o.slice(1)).length / l.length;
  return o[0] === 'o' ? ov : 1 - ov;
}
// opciones de un jugador: más de la línea de abajo, más y menos de la del medio y más de la de arriba. Las de arriba y
// abajo, solo si una casa las ofrecería (cuota entre 1,02 y 26).
function pOpts(c, m, M, z) {
  const ls = pLines(M, z), [lo, mid, hi] = ls.length === 3 ? ls : [null, ...ls], ok = x => { const p = betP(c, m, 'o' + x); return p != null && oddOf(m, p) <= 26 && oddOf(m, p) >= 1.02; };
  return [lo != null && ok(lo) ? 'o' + lo : null, 'o' + mid, 'u' + mid, hi != null && ok(hi) ? 'o' + hi : null].filter(Boolean);
}
function betPlayers(t) {
  const last5 = new Set(pick(t, 5, 'all').map(x => x.m.id)), out = [];
  for (const pid in L.pa) {
    if (L.pa[pid][0].x.c !== t) continue; // su último partido, con este equipo
    const ap = papps(pid, t); if (ap.length < 3) continue;
    out.push({ pid, ap, em: avg(ap.slice(0, PMIN).map(o => o.l[2])), reg: ap.some(o => last5.has(o.x.m.id)) });
  }
  return out;
}
/* ---------- ¿jugará? Avisos de bajas y dudas ---------- */
// El parte de lesiones de la NBA (de ESPN, data/injuries.json, varias veces al día) y lo que dicen nuestros datos: los
// partidos seguidos que se ha perdido con su equipo. lv 2: lo más probable es que no juegue; lv 1: conviene mirarlo.
const INJS = { O: [2, 'Baja'], S: [2, 'Sancionado'], D: [2, 'Duda: poco probable que juegue'], Q: [1, 'Duda'], G: [1, 'Duda: se decide el día del partido'], P: [1, 'Tocado, pero probable que juegue'] };
const INJZ = { Knee: 'rodilla', Ankle: 'tobillo', Hamstring: 'isquiotibiales', Foot: 'pie', Achilles: 'tendón de Aquiles', Calf: 'gemelo', Back: 'espalda', Groin: 'ingle', Shoulder: 'hombro', Illness: 'enfermedad', Toe: 'dedo del pie', Concussion: 'conmoción', Hip: 'cadera', Personal: 'motivos personales', Teeth: 'dientes', Hand: 'mano', Heel: 'talón', Finger: 'dedo', Thumb: 'pulgar', Quadriceps: 'cuádriceps', Wrist: 'muñeca', Leg: 'pierna', 'Lower Leg': 'pierna', Pectoral: 'pectoral', Nose: 'nariz', Oblique: 'oblicuos', Elbow: 'codo', Neck: 'cuello', Abdomen: 'abdomen', Chest: 'pecho', Thigh: 'muslo', Shin: 'espinilla', Head: 'cabeza', Eye: 'ojo', Face: 'cara', Rib: 'costillas', Rest: 'descanso', Suspension: 'sanción' };
const dmy = s => s ? new Date(s + 'T12:00Z').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '') : '';
function avail(pid, t) {
  const out = [], i = INJ[pid];
  if (i && (!i[1] || i[1] === String(t))) {
    const [lv, lab] = INJS[i[0]] ?? [1, 'Tocado'], z = INJZ[i[4]] ?? '';
    out.push({ lv, lab, txt: `${lab}${z ? ` (${z})` : ''}${i[0] === 'O' && i[3] ? `, vuelta prevista: ${dmy(i[3])}` : ''}` });
  }
  const my = new Set(papps(pid, t).map(o => o.x.m.id)); let miss = 0;
  for (const x of pick(t, 5, 'all')) { if (my.has(x.m.id)) break; miss++; }
  const nm = miss >= 5 ? '5 o más' : miss;
  if (miss) out.push({ lv: miss >= 3 ? 2 : 1, lab: miss === 1 ? 'No jugó el último' : `${nm} sin jugar`, txt: miss === 1 ? 'No jugó el último partido de su equipo' : `No ha jugado los ${nm} últimos partidos de su equipo` });
  return out.length ? { lv: Math.max(...out.map(x => x.lv)), lab: out[0].lab, txt: out.map(x => x.txt).join('. ') } : null;
}
// ¿el porcentaje sale de menos partidos de lo normal? (con «Temporada», si ha jugado menos del 70% de los de su equipo)
function playerFew(pid, t) {
  const ap = papps(pid, t), n = Math.min(S.bn || 999, ap.length);
  if (S.bn && n < S.bn) return `El porcentaje sale de solo ${plural(n, 'partido')} suyo${n === 1 ? '' : 's'} con su equipo (lo normal son ${S.bn})`;
  const tg = pick(t, S.bn, 'all'), my = new Set(ap.map(o => o.x.m.id)), k = tg.filter(x => my.has(x.m.id)).length;
  return tg.length && k < .7 * tg.length ? `Ha jugado ${k} de los ${tg.length} ${S.bn ? 'últimos partidos' : 'partidos de esta temporada'} de su equipo` : '';
}
const teamFew = (c, A, B) => { const n = Math.min(c.la.length, c.lb.length); return n < (S.bn || 10) ? `El porcentaje sale de solo ${plural(n, 'partido')} de ${(c.la.length <= c.lb.length ? A : B).n}` : ''; };
// avisos de una apuesta del generador: si el jugador puede no jugar, o si el porcentaje sale de menos partidos de lo normal
const gWarn = z => {
  const w = [z.av?.lv ? z.av.txt : '', z.few].filter(Boolean);
  return (z.av && !z.av.lv ? `<span class="gok">${esc(z.av.txt)}</span>` : '') + (w.length ? `<span class="gwn${z.av?.lv === 2 ? ' l2' : ''}">${esc(w.join('. '))}</span>` : '');
};
const avBadge = a => a ? `<span class="avis l${a.lv}">${esc(a.lab)}</span>` : '';
const avLine = a => a && a.lv ? `<small class="avt l${a.lv}">${esc(a.txt)}</small>` : '';
function playersTab(c, A, B, btn, gP) {
  const z = PBMK[S.bpm] ?? PBM[0];
  const col = (side, t, Tm) => {
    const all = betPlayers(t).map(o => { const m = pmk(`p.${z.k}.${side}.${o.pid}`), M = pModel(c, m); return { ...o, m, M }; }).filter(o => o.M).sort((a, b) => b.M.mu - a.M.mu);
    const reg = all.filter(o => o.reg && o.em >= PROT), list = S.bpx ? all : (reg.length ? reg : all).slice(0, PTOP);
    const rows = list.map(o => {
      const p = pinfo(o.pid), opts = playerOpts(c, o.m, o.M, z, gP), av = avail(o.pid, t);
      return `<li class="bpl">${pav(o.pid, Tm, p.num, 'm')}<span class="bpn"><b>${esc(p.name)}${avBadge(av)}</b><small>${esc([POS[p.pos], `${Math.round(o.em)} min por partido`, `espera ${f1(o.M.mu)}`].filter(Boolean).join(' · '))}</small>${avLine(av)}</span>
        <div class="bpb">${opts.map(o2 => btn(o.m, o2, optLab(o.m, o2, A, B), optLab(o.m, o2, A, B, 's'))).join('')}</div></li>`;
    }).join('');
    return `<div class="card bpc"><h3 class="tn">${badge(Tm, 24)}${esc(Tm.n)}</h3>${rows ? `<ol class="bpls">${rows}</ol>` : '<p class="empty">Todavía no hay datos de sus jugadores esta temporada.</p>'}
      ${all.length > list.length || S.bpx ? `<p class="mut snote">${S.bpx ? `Todos los que han jugado 3 partidos o más con el equipo (${all.length}). En los que juegan menos de ${PROT} minutos el cálculo es menos fiable y las casas no suelen ofrecerlos.` : `Los ${list.length} que más ${esc(z.w)} se espera que hagan, de los que han jugado en los 5 últimos partidos y juegan ${PROT} minutos o más.`}</p>` : ''}</div>`;
  };
  return `<div class="chips pbm" role="group" aria-label="Apuesta de jugador">${PBM.map(x => `<button type="button" class="chip" data-k="bpm" data-v="${x.k}" aria-pressed="${x.k === z.k}">${x.n}</button>`).join('')}</div>
    <div class="bpcols">${col('A', c.h, A)}${col('B', c.a, B)}</div>
    <button type="button" class="more sm" data-bpx aria-pressed="${!!S.bpx}">${S.bpx ? 'Ver solo los habituales' : 'Ver todos los jugadores'}</button>
    <p class="mut snote">${gP?.p ? `<b>Este partido tiene las cuotas reales de jugador de DraftKings</b> (con el borde y un punto azules): la línea del medio es la de la casa y, arriba y abajo, sus escalones («30 o más» es más de 29,5), si los tiene.` : ''} Junto a cada jugador, lo que se espera que haga. Sus líneas se colocan alrededor de eso: la del medio es la más pareja. La cuota sale de sus últimos 15 a 25 partidos con el equipo esta temporada (mínimo 3), los minutos que suele jugar y lo que concede el rival (en puntos y en puntos + rebotes + asistencias, también un 30% de lo que hizo en sus 10 últimos), con el margen que suelen poner las casas en jugadores; no cambia con los botones de arriba. El porcentaje de cada botón es el de sus partidos: en «Menos», las veces que se quedó por debajo. El porcentaje es lo que hizo en ${S.bn ? `sus últimos ${S.bn} partidos jugados` : 'sus partidos de esta temporada'}. Se calcula suponiendo que juega: en las casas, si el jugador no juega, la apuesta normalmente se anula.</p>`;
}
function slipItems() {
  return S.slip.map(b => {
    const m = mkOf(b.m), A = TT(b.h), B = TT(b.a), key = slipKey(b);
    if (!m || !T[b.h] || !T[b.a]) return { b, key, A, B, m, miss: true };
    const p = betP(betCtx(b.h, b.a, true), m, b.o), est = p == null ? null : oddOf(m, p), q = qOf(b.q), nx = nextOf(b.h, b.a);
    const ro = bookOdd(b.h, b.a, m, b.o), real = ro?.odd ?? null;
    const av = m.isP ? avail(m.pid, m.side === 'A' ? b.h : b.a) : null;
    return { b, key, A, B, m, p, est, real, av, fair: p == null ? null : 1 / p, q, odd: q ?? real ?? est, lab: optLab(m, b.o, A, B), when: ['NBA', nx ? fdt(nx.dt) : ''].filter(Boolean).join(' · ') };
  });
}
/* ---------- Boleto: apuestas del mismo jugador ---------- */
// En las casas no se pueden meter en la misma combinada dos apuestas de un mismo jugador (sus triples y sus
// asistencias, por ejemplo) ni dos líneas de la misma apuesta: el cupón lo pasa a sistema (combinadas más pequeñas, con
// como mucho una de cada jugador o apuesta) o a sencillas. Las de un mismo partido sí se pueden combinar. Con «Crear apuesta» (Bet Builder), si la casa
// lo tiene para ese partido, sí se juntan las de un jugador, con una cuota propia, más baja que multiplicarlas porque
// dependen unas de otras: aquí se da como referencia.
// Esa cuota se calcula así: cada apuesta, con la probabilidad que da su cuota (1 / cuota, con el margen de la casa), y la
// de que salgan todas a la vez con una cópula normal (cada apuesta es una variable normal y cada dos, tan ligadas como en
// nuestros partidos: ver RPP y las demás); la cuota es 1 / esa probabilidad. Sin ligar, es multiplicarlas.
const nCdf = x => { const t = 1 / (1 + .3275911 * Math.abs(x) / Math.SQRT2), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x / 2); return x >= 0 ? (1 + y) / 2 : (1 - y) / 2; };
function nInv(p) {
  if (p <= 0) return -9; if (p >= 1) return 9;
  if (p > .97575) return -nInv(1 - p);
  if (p < .02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((-.007784894002430293 * q - .3223964580411365) * q - 2.400758277161838) * q - 2.549732539343734) * q + 4.374664141464968) * q + 2.938163982698783) / ((((.007784695709041462 * q + .3224671290700398) * q + 2.445134137142996) * q + 3.754408661907416) * q + 1); }
  const q = p - .5, r = q * q;
  return (((((-39.69683028665376 * r + 220.9460984245205) * r - 275.9285104469687) * r + 138.357751867269) * r - 30.66479806614716) * r + 2.506628277459239) * q / (((((-54.47609879822406 * r + 161.5858368580409) * r - 155.6989798598866) * r + 66.80131188771972) * r - 13.28068155288572) * r + 1);
}
function chol(A) {
  const n = A.length, L = A.map(() => new Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = A[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
    if (i === j) { if (s <= 1e-9) return null; L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j];
  }
  return L;
}
// probabilidad de que salgan todas: ps, la de cada una; R, la correlación de cada dos (ya con el signo de cada una)
const JPC = new Map();
function jointP(ps, R) {
  const k = ps.length; if (!k) return 1; if (k === 1) return ps[0];
  const key = ps.map(p => p.toFixed(4)).join(',') + '|' + R.map(r => r.map(v => v.toFixed(3)).join(',')).join(';');
  if (JPC.has(key)) return JPC.get(key);
  const c = ps.map(p => nInv(1 - p));
  let v;
  if (k === 2) {
    // dos: exacta (integral de la primera por la probabilidad de la segunda, con Simpson)
    const r = Math.max(-.999, Math.min(.999, R[0][1])), s = Math.sqrt(1 - r * r), n = 400, hi = Math.max(c[0] + 1, 8.5), h = (hi - c[0]) / n;
    let acc = 0;
    for (let i = 0; i <= n; i++) { const x = c[0] + i * h; acc += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * Math.exp(-x * x / 2) * (1 - nCdf((c[1] - r * x) / s)); }
    v = acc * h / 3 / Math.sqrt(2 * Math.PI);
  } else {
    // más: por sorteo, siempre con la misma semilla (así no cambia al volver a pintar)
    let L = null;
    for (let i = 0, f = 1; !L && i < 60; i++, f *= .95) L = chol(R.map((r, a) => r.map((x, b) => a === b ? 1 : x * f)));
    L ??= R.map((r, a) => r.map((x, b) => +(a === b)));
    let sd = 20261225;
    const rnd = () => { sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const N = 40000, z = new Float64Array(k + 1);
    let hit = 0;
    for (let n = 0; n < N; n++) {
      for (let i = 0; i < k; i += 2) { const u = rnd() || 1e-12, w = 2 * Math.PI * rnd(), m = Math.sqrt(-2 * Math.log(u)); z[i] = m * Math.cos(w); z[i + 1] = m * Math.sin(w); }
      let ok = true;
      for (let i = 0; i < k && ok; i++) { let s = 0; for (let j = 0; j <= i; j++) s += L[i][j] * z[j]; ok = s > c[i]; }
      if (ok) hit++;
    }
    v = hit / N;
  }
  v = Math.max(0, Math.min(Math.min(...ps), v));
  JPC.set(key, v);
  return v;
}
// Lo ligadas que están dos apuestas: ajustado con lo que pasó en nuestros partidos de la NBA (con la línea en la media de
// cada jugador o equipo, cuántas veces salieron las dos frente a si fueran independientes). Por ejemplo, más puntos y más
// «puntos + rebotes + asistencias» del mismo jugador salieron juntas el 40% de las veces, no el 22%.
// RPP: mismo jugador, dos estadísticas. RPT: jugador con [puntos de su equipo, puntos del partido, gana su equipo].
// RPS: jugador con la misma estadística de su equipo. RAB: los dos equipos, misma estadística.
const RPP = { 'pts|reb': .23, 'pts|ast': .13, 'pts|tp': .73, 'pts|stl': .13, 'pts|pra': .93, 'reb|ast': .17, 'reb|tp': .06, 'reb|stl': .06, 'reb|pra': .54,
  'ast|tp': .1, 'ast|stl': .1, 'ast|pra': .41, 'tp|stl': .05, 'tp|pra': .64, 'stl|pra': .16 };
const RPT = { pts: [.18, .14, .15], reb: [.02, -.06, .09], ast: [.16, .12, .13], tp: [.17, .12, .11], pra: [.2, .11, .18], stl: [.02, 0, .05] };
const RPS = { reb: .27, ast: .28, tp: .29 }, RAB = { p: .24, reb: -.01, ast: .07, tp: .01 };
// cuartos de cada periodo; dos periodos se parecen según los cuartos que comparten (c: lo que se parecen dos cuartos)
const PQ = { ft: [1, 2, 3, 4], 1: [1, 2], 2: [3, 4], q1: [1], q2: [2], q3: [3], q4: [4] };
function rPer(a = 'ft', b = 'ft', c = 0) {
  if (a === b) return 1;
  const A = PQ[a] ?? PQ.ft, B = PQ[b] ?? PQ.ft, n = A.filter(x => B.includes(x)).length, va = A.length * (1 + c * (A.length - 1)), vb = B.length * (1 + c * (B.length - 1));
  return (n + c * (A.length * B.length - n)) / Math.sqrt(va * vb);
}
// cada apuesta como una variable (P: jugador; T: estadística de un equipo o del partido; W: diferencia de puntos) y su
// sentido (s: 1 si es «más» o gana el local; -1 si es «menos» o gana el visitante)
function cvar(m, o) {
  if (m.isP) return { v: { t: 'P', pid: m.pid, st: m.st, side: m.side }, s: o[0] === 'u' ? -1 : 1 };
  if (m.kind === 'line') return { v: { t: 'T', st: m.st, who: m.who, per: m.per ?? 'ft' }, s: o[0] === 'u' ? -1 : 1 };
  if (m.kind === 'ml' || m.kind === 'w3') return o === 'X' ? null : { v: { t: 'W', per: m.per ?? 'ft' }, s: o === '2' ? -1 : 1 };
  if (m.kind === 'hc') return { v: { t: 'W', per: m.per ?? 'ft' }, s: o[0] === 'B' ? -1 : 1 };
  return null;
}
function crho(a, b) {
  if (a.t > b.t) [a, b] = [b, a];
  const sd = x => x === 'A' ? 1 : x === 'B' ? -1 : 0, k = a.t + b.t;
  if (k === 'PP') {
    if (a.pid === b.pid) return a.st === b.st ? .99 : RPP[a.st + '|' + b.st] ?? RPP[b.st + '|' + a.st] ?? 0;
    return a.st === b.st && (a.st === 'pts' || a.st === 'pra') ? (a.side === b.side ? -.08 : .01) : 0;
  }
  if (k === 'PT') {
    const r = RPT[a.st] ?? [0, 0, 0], f = rPer(b.per, 'ft', .08);
    if (b.st === 'p') return f * (b.who === 'tot' ? r[1] : b.who === a.side ? r[0] : a.st === 'pts' ? .03 : 0);
    if (b.st === a.st) return f * (b.who === a.side ? RPS[a.st] ?? 0 : b.who === 'tot' ? (RPS[a.st] ?? 0) * .7 : 0);
    return 0;
  }
  if (k === 'PW') return sd(a.side) * (RPT[a.st]?.[2] ?? 0) * rPer(b.per, 'ft', -.03);
  if (k === 'TT') {
    if (a.st !== b.st) return 0;
    const r = RAB[a.st] ?? 0, w = a.who === b.who ? (a.per === b.per ? .99 : 1) : a.who === 'tot' || b.who === 'tot' ? Math.sqrt((1 + r) / 2) : r;
    return w * rPer(a.per, b.per, a.st === 'p' ? .08 : 0);
  }
  if (k === 'TW') return a.st === 'p' && a.who !== 'tot' ? sd(a.who) * .64 * rPer(a.per, b.per, .03) : 0;
  if (k === 'WW') return a.per === b.per ? .99 : rPer(a.per, b.per, -.03);
  return 0;
}
const gKey = b => b.h + '|' + b.a;
// apuestas que no pueden salir a la vez por pura cuenta (no por probabilidad): cada una pone un mínimo o un máximo a un
// número (los puntos de un jugador, los goles de un equipo…) y esos números están atados (el total es la suma de los dos
// equipos; un equipo mete al menos lo de sus jugadores; para ganar hay que meter más…). Si un mínimo pasa de su máximo, no.
// cs: { b: [número, mínimo, máximo], eq: [número, [[veces, parte]…]] (igual a la suma), ge: (al menos la suma),
// df: [a, b, d] (a - b ≥ d), z1: [a, b] (uno de los dos es 0) }
function impOf(cs) {
  const lb = {}, ub = {}, L = k => lb[k] ?? 0, U = k => ub[k] ?? Infinity;
  let ch = true;
  const lo = (k, v) => { v = Math.ceil(v - 1e-9); if (v > L(k)) { lb[k] = v; ch = true; } }, hi = (k, v) => { v = Math.floor(v + 1e-9); if (v < U(k)) { ub[k] = v; ch = true; } };
  const bad = () => [...Object.keys(lb), ...Object.keys(ub)].some(k => L(k) > U(k));
  // dos diferencias que se contradicen (gana por más de 10 y pierde por menos de 6…)
  const dl = {};
  for (const [a, b, d] of cs.df) dl[a + '>' + b] = Math.max(dl[a + '>' + b] ?? -Infinity, d);
  for (const k in dl) { const [a, b] = k.split('>'); if (dl[b + '>' + a] != null && dl[k] + dl[b + '>' + a] > 0) return true; }
  for (const [k, l, h] of cs.b) { if (l != null) lo(k, l); if (h != null) hi(k, h); }
  for (let it = 0; ch && it < 12; it++) {
    ch = false;
    for (const [k, ps] of cs.eq) {
      lo(k, ps.reduce((s, [f, p]) => s + f * L(p), 0)); hi(k, ps.reduce((s, [f, p]) => s + f * U(p), 0));
      ps.forEach(([f, p], j) => {
        const oL = ps.reduce((s, [g, q], i) => i === j ? s : s + g * L(q), 0), oU = ps.reduce((s, [g, q], i) => i === j ? s : s + g * U(q), 0);
        lo(p, (L(k) - oU) / f); hi(p, (U(k) - oL) / f);
      });
    }
    for (const [k, ps] of cs.ge) {
      lo(k, ps.reduce((s, [f, p]) => s + f * L(p), 0));
      ps.forEach(([f, p], j) => hi(p, (U(k) - ps.reduce((s, [g, q], i) => i === j ? s : s + g * L(q), 0)) / f));
    }
    for (const [a, b, d] of cs.df) { lo(a, L(b) + d); hi(b, U(a) - d); }
    for (const [a, b] of cs.z1) { if (L(a) >= 1) hi(b, 0); if (L(b) >= 1) hi(a, 0); }
    if (bad()) return true;
  }
  return bad();
}
const csNew = () => ({ b: [], eq: [], ge: [], df: [], z1: [] });
const csLim = (cs, k, o) => cs.b.push(o[0] === 'o' ? [k, Math.floor(+o.slice(1)) + 1, null] : [k, null, Math.floor(+o.slice(1))]);
// los números de unas apuestas de la NBA y cómo están atados (para impOf)
function consOf(g) {
  const cs = csNew(), T = (w, st, per = 'ft') => `T|${w}|${st}|${per}`, pl = {};
  for (const x of g) {
    const m = x.m, o = x.b.o, p = m.per ?? 'ft', a = T('A', 'p', p), b = T('B', 'p', p);
    if (m.isP) { csLim(cs, `P|${m.pid}|${m.st}`, o); pl[m.pid] = m.side; }
    else if (m.kind === 'line') csLim(cs, T(m.who, m.st, p), o);
    else if (m.kind === 'ml' || m.kind === 'w3') { if (o === '1') cs.df.push([a, b, 1]); else if (o === '2') cs.df.push([b, a, 1]); else cs.df.push([a, b, 0], [b, a, 0]); }
    else if (m.kind === 'hc') { const h = +o.slice(1); if (o[0] === 'A') cs.df.push([a, b, Math.floor(-h) + 1]); else cs.df.push([b, a, Math.floor(h) + 1]); }
  }
  for (const st of ['p', 'reb', 'ast', 'tp']) for (const p of st === 'p' ? ['ft', '1', '2', 'q1', 'q2', 'q3', 'q4'] : ['ft']) cs.eq.push([T('tot', st, p), [[1, T('A', st, p)], [1, T('B', st, p)]]]);
  for (const w of ['A', 'B', 'tot']) {
    cs.eq.push([T(w, 'p'), [[1, T(w, 'p', '1')], [1, T(w, 'p', '2')]]], [T(w, 'p', '1'), [[1, T(w, 'p', 'q1')], [1, T(w, 'p', 'q2')]]]);
    cs.ge.push([T(w, 'p', '2'), [[1, T(w, 'p', 'q3')], [1, T(w, 'p', 'q4')]]]); // la 2ª mitad lleva la prórroga
  }
  for (const pid of Object.keys(pl)) { const P = st => `P|${pid}|${st}`; cs.eq.push([P('pra'), [[1, P('pts')], [1, P('reb')], [1, P('ast')]]]); cs.ge.push([P('pts'), [[3, P('tp')]]]); }
  for (const side of ['A', 'B']) for (const [st, ts] of [['pts', 'p'], ['reb', 'reb'], ['ast', 'ast'], ['tp', 'tp']]) {
    const ps = Object.keys(pl).filter(pid => pl[pid] === side).map(pid => [1, `P|${pid}|${st}`]); if (ps.length) cs.ge.push([T(side, ts), ps]);
  }
  return cs;
}
// apuestas que no pueden ir en la misma combinada: las de un mismo jugador en un partido y dos líneas de la misma apuesta
// (en fútbol, «doble oportunidad» es la misma que el resultado)
const cKey = x => gKey(x.b) + '|' + (x.m.isP ? 'P|' + x.m.pid : 'M|' + (x.b.m === 'dc' ? 'res' : x.b.m));
const relW = gs => gs.every(g => g[0].m.isP) ? 'del mismo jugador' : gs.every(g => !g[0].m.isP) ? 'de la misma apuesta' : 'del mismo jugador o de la misma apuesta';
function slipGroups(it, key) {
  const by = new Map();
  for (const x of it) { if (x.miss) continue; const k = key(x); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  return [...by.values()];
}
// «Crear apuesta» con las de un mismo jugador (si la casa lo tiene): cuota aproximada
function bbOf(g) {
  // con la probabilidad que da la cuota de cada una (1 / cuota): así, sin ligar, sale lo mismo que multiplicarlas, y una
  // apuesta casi segura si salen las demás apenas cambia la cuota
  const L = g.map(x => ({ c: cvar(x.m, x.b.o), p: x.odd ? Math.min(.995, 1 / x.odd) : null })), all = L.every(l => l.p != null);
  const R = L.map(a => L.map(b => a === b ? 1 : a.c && b.c ? a.c.s * b.c.s * crho(a.c.v, b.c.v) : 0));
  const pi = all ? L.reduce((s, l) => s * l.p, 1) : null, pj = all ? jointP(L.map(l => l.p), R) : null;
  const imp = impOf(consOf(g)) || (all && (pj < .001 || pj / pi < .05));
  return { g, prod: all ? g.reduce((s, x) => s * x.odd, 1) : null, est: !all || imp ? null : Math.max(1.01, 1 / pj), imp };
}
// el boleto: la combinada (si se puede), el sistema y lo que no puede salir a la vez
function slipCalc(it) {
  const ok = it.filter(x => !x.miss), gs = slipGroups(ok, cKey), same = gs.filter(g => g.length > 1), rel = same.length > 0;
  // apuestas de un mismo partido que no pueden salir a la vez (gana y no marca…)
  const imp = slipGroups(ok, x => gKey(x.b)).filter(g => g.length > 1 && impOf(consOf(g)));
  const all = ok.length > 0 && ok.every(x => x.odd != null), tot = all && !rel && !imp.length ? ok.reduce((a, x) => a * x.odd, 1) : null;
  // sistema: combinadas de k apuestas, con como mucho una de cada jugador
  const G = gs.length, k = G < 2 ? 0 : S.bk >= 2 && S.bk <= G ? S.bk : rel ? G : Math.max(2, G - 1);
  const esym = (v, k) => { const e = [1, ...new Array(k).fill(0)]; for (const x of v) for (let j = k; j >= 1; j--) e[j] += e[j - 1] * x; return e[k]; };
  const nSys = k ? esym(gs.map(g => g.length), k) : 0, rSys = k && all ? esym(gs.map(g => g.reduce((a, x) => a + x.odd, 0)), k) : null;
  // con dos del mismo jugador no hay combinada: va como sistema, como en las casas (y si no hay con qué, como sencillas)
  const mode = (S.bm === 'c' && rel) || S.bm === 's' ? (G >= 2 ? 's' : 'm') : S.bm;
  // «Crear apuesta» con las de un mismo jugador (no con dos líneas de la misma estadística)
  return { ok, gs, same, rel, imp, G, tot, k, nSys, rSys, mode, bb: same.filter(g => g[0].m.isP && new Set(g.map(x => x.b.m)).size === g.length).map(bbOf) };
}
// lo que se ve en la barra de abajo (móvil)
function slipBar(it) {
  const c = slipCalc(it); if (!c.ok.length) return '';
  if (c.mode === 'c') return c.tot == null ? '' : 'Cuota ' + f2(c.tot);
  if (c.mode === 's') return c.nSys ? 'Sistema · ' + plural(c.nSys, 'combinación', 'combinaciones') : '';
  const v = c.ok.filter(x => x.odd != null); return v.length ? eur(v.reduce((a, x) => a + stake() * x.odd, 0)) : '';
}
// dos del mismo jugador y apuestas que no pueden salir a la vez
function relBox(C0) {
  const out = [], pn = x => mName(x.m, x.A, x.B);
  if (C0.rel) {
    const who = esc(yJoin(C0.same.map(g => g[0].m.isP ? pn(g[0]) : `«${pn(g[0])}»`))), w = relW(C0.same), forced = S.bm === 'c';
    out.push(`<p class="swarn"><b>Dos apuestas ${w} (${who}).</b> En las casas no se pueden meter en la misma combinada${forced ? `: el cupón la pasa a ${C0.mode === 's' ? `<b>sistema</b>, y aquí también. Cada combinación lleva como mucho una apuesta ${w === 'del mismo jugador' ? 'de cada jugador' : 'de cada jugador o apuesta'}` : '<b>sencillas</b>, y aquí también'}. Si quitas las que sobran, vuelve a ser combinada.` : '.'}</p>`);
    const bb = C0.bb.filter(b => b.est != null);
    if (bb.length) out.push(`<p class="mut snote">${bb.map(b => `Con «Crear apuesta», si tu casa lo tiene para ese partido, sí se pueden juntar las de ${esc(pn(b.g[0]))}: cuota aprox. <b class="num">${f2(b.est)}</b> (multiplicándolas, ${f2(b.prod)}), ${b.est < b.prod ? 'más baja porque unas ayudan a otras' : 'algo más alta porque unas estorban a otras'}.`).join(' ')}</p>`);
  }
  for (const g of C0.imp) out.push(`<p class="swarn">En ${esc(g[0].A.n)} - ${esc(g[0].B.n)}, ${esc(yJoin(g.map(x => `«${pn(x)}: ${x.lab}»`)))} no pueden salir todas a la vez${C0.mode === 'c' ? ': con ellas no hay combinada. Quita la que sobra.' : '.'}</p>`);
  return out.length ? `<div class="relb">${out.join('')}</div>` : '';
}
// sistema: de cuántas apuestas es cada combinación
function sysBox(C0) {
  if (S.bm === 's' && C0.G < 2) return `<p class="swarn">Con una sola apuesta, o todas ${C0.rel ? relW(C0.same) : 'iguales'}, no se puede hacer un sistema: van como sencillas.</p>`;
  if (C0.mode !== 's') return '';
  const ks = Array.from({ length: C0.G - 1 }, (_, i) => i + 2);
  return `<div class="sysb"><span class="mut">Cada combinación, de</span>${seg('bk', ks.map(v => [v, `${v} apuestas`]), C0.k, 'Apuestas de cada combinación')}</div>
    <p class="mut snote">${C0.rel ? `Las ${relW(C0.same)} no van juntas en ninguna combinación. ` : ''}${C0.k === C0.G && !C0.rel ? 'Con todas a la vez es lo mismo que la combinada. ' : ''}Cobras por cada combinación que aciertes, aunque falles alguna apuesta.</p>`;
}
function slipTotals(it) {
  const C0 = slipCalc(it), ok = C0.ok.filter(x => x.odd != null), st = stake();
  if (!ok.length) return '';
  const row = (k, v, cls = '') => `<div class="str${cls}"><span>${k}</span><b class="num">${v}</b></div>`;
  if (C0.mode === 'c') {
    if (C0.tot == null) return '';
    const win = st * C0.tot;
    return `${row('Cuota total', f2(C0.tot), ' big')}${row('Si aciertas todas', eur(win))}${row('Beneficio', eur(win - st))}`;
  }
  if (C0.mode === 's') {
    if (!C0.k) return '';
    const bet = st * C0.nSys;
    return `${row('Combinaciones', `${C0.nSys} de ${C0.k} apuestas`)}${row('Total apostado', `${eur(bet)} <small>(${eur(st)} × ${C0.nSys})</small>`)}${C0.rSys == null ? '' : row('Si aciertas todas', eur(st * C0.rSys), ' big') + row('Beneficio si aciertas todas', eur(st * C0.rSys - bet))}
      ${row('Para cobrar algo', `acertar las ${C0.k} de una combinación`)}`;
  }
  const tot = st * ok.length, all = ok.reduce((a, x) => a + st * x.odd, 0), rets = ok.map(x => st * x.odd).sort((a, b) => a - b);
  let k = 0, sum = 0; while (k < rets.length && sum < tot - 1e-9) sum += rets[k++];
  return `${row('Total apostado', eur(tot))}${row('Si aciertas todas', eur(all), ' big')}${row('Beneficio si aciertas todas', eur(all - tot))}
    ${row('Para no perder dinero', `acertar ${k} de ${ok.length}`)}<p class="mut snote">En el peor caso, si las que aciertas son las de cuota más baja.</p>`;
}
function slipCard() {
  const it = slipItems(), n = S.slip.length;
  const C0 = slipCalc(it), M0 = C0.mode;
  // otra apuesta del mismo jugador en el boleto
  const tag = x => C0.same.some(g => g.includes(x)) ? `<small class="rtag">${x.m.isP ? 'Mismo jugador' : 'Misma apuesta'} que otra: no van juntas</small>` : '';
  const head = `<div class="hd"><h2>${ICON.ticket} Boleto${n ? ` <span class="sn">${n}</span>` : ''}</h2>${n ? '<button type="button" class="more sm" data-sclear>Vaciar</button>' : ''}</div>`;
  if (!n) return `<aside class="card slip" id="boleto">${head}<p class="empty">Pulsa una cuota para añadir la apuesta. Puedes juntar apuestas de partidos distintos.</p></aside>`;
  const li = x => {
    if (x.miss) return `<li class="sli"><div class="slt"><b>${esc(x.A.n)} - ${esc(x.B.n)}</b><span class="mut">Sin datos</span></div><button type="button" class="x" data-srm="${esc(x.key)}" aria-label="Quitar">${ICON.x}</button></li>`;
    const val = x.q != null && x.fair != null && x.q > x.fair;
    return `<li class="sli"><div class="slt"><small class="mut">${esc(x.when)}</small><b>${esc(x.A.n)} - ${esc(x.B.n)}</b><span>${esc(mName(x.m, x.A, x.B))}: <b>${esc(x.lab)}</b></span>${tag(x)}${x.av ? `<small class="avt l${x.av.lv}">${esc(x.av.txt)}</small>` : ''}
      <small class="mut">${x.p == null ? 'Sin datos para calcularla' : `Probabilidad ${pTxt(x.p)} · cuota justa ${f2(x.fair)}`}</small>
      <span class="sv" data-sv="${esc(x.key)}">${val ? '<em class="val">Tu cuota paga más que la justa: tiene valor</em>' : ''}</span></div>
      <div class="slq"><label><span>Cuota${x.real != null && x.b.q == null ? ' (casa)' : ''}</span><input type="text" inputmode="decimal" data-sq="${esc(x.key)}" value="${esc(x.b.q ?? '')}" placeholder="${(x.real ?? x.est) == null ? '' : f2(x.real ?? x.est)}" aria-label="${esc(`Cuota de ${x.lab}; si la dejas vacía se usa ${x.real != null ? 'la de la casa' : 'la aproximada'}, ${(x.real ?? x.est) == null ? 'sin datos' : f2(x.real ?? x.est)}`)}"></label>
      <button type="button" class="x" data-srm="${esc(x.key)}" aria-label="${esc(`Quitar ${x.lab} de ${x.A.n} - ${x.B.n}`)}">${ICON.x}</button></div></li>`;
  };
  return `<aside class="card slip" id="boleto">${head}
    ${seg('bm', [['c', 'Combinada'], ['s', 'Sistema'], ['m', 'Sencillas']], M0, 'Tipo de apuesta')}
    <p class="mut snote">${M0 === 'c' ? 'Combinada: hay que acertarlas todas y las cuotas se multiplican.' : M0 === 's' ? 'Sistema: varias combinadas más pequeñas a la vez.' : 'Sencillas: cada apuesta va por separado, con el mismo importe cada una.'}</p>
    ${relBox(C0)}${sysBox(C0)}
    <ol class="sl">${it.map(li).join('')}</ol>
    <label class="stk2"><span>${M0 === 'c' ? 'Importe' : M0 === 's' ? 'Importe por combinación' : 'Importe por apuesta'}</span><input type="text" inputmode="decimal" id="bstake" value="${esc(String(S.bs ?? ''))}"><b>€</b></label>
    <div id="stot" class="stot" aria-live="polite">${slipTotals(it)}</div>
    <p class="mut snote">Si escribes la cuota de tu casa, se usa esa; si no, la de ${it.some(x => x.real != null) ? 'la casa (o, si el partido no tiene, la aproximada)' : 'nuestro cálculo (la gris)'}.</p>
    ${cbSaveBox(it)}</aside>`;
}
/* ---------- Generador: apuestas sueltas de los días y partidos que se elijan, con los datos de «Por partido» ---------- */
// Recorre todos los botones de «Por partido» de los partidos elegidos (todos los mercados y líneas de equipos, mitades y
// cuartos, y las de jugadores) y se queda con los que se dieron en al menos el porcentaje elegido: el mismo porcentaje que
// enseña «Por partido» (lo que pasó en los 5 o 10 últimos partidos o en la temporada, en casa y fuera o solo en casa el
// local y fuera el visitante; en los equipos, la media de los dos). La cuota es la misma (fija). Salen las de cuota más
// alta. Las de 1,01 (más del 96%, GMAX), que las casas casi nunca ofrecen, se quitan.
// GBT: lo que acertaron en la prueba con 39 días ya jugados (cada uno solo con los datos de antes, 10 apuestas al día,
// «Casa y fuera»): [Todo, Jugadores, Equipos][porcentaje] = [últimos 5, últimos 10, temporada].
// Solo con lo que pasó, las que más pagan suelen ser rachas y aciertan bastante menos de lo que dice su porcentaje.
const GMAX = .96, GPCT = [60, 70, 80, 90, 100];
const GBT = {"all":{"60":[26,38,47],"70":[37,48,56],"80":[36,57,70],"90":[54,62,72],"100":[57,73,83]},"p":{"60":[24,42,46],"70":[38,51,52],"80":[37,57,69],"90":[57,62,72],"100":[57,73,83]},"t":{"60":[39,44,54],"70":[45,53,68],"80":[56,63,78],"90":[60,79,96],"100":[75,null,null]}};
// GBTOU: lo mismo con solo las de «Más de» (o) o solo las de «Menos de» (u).
const GBTOU = { o: {"all":{"60":[25,44,50],"70":[37,49,59],"80":[38,58,74],"90":[58,68,75],"100":[58,77,83]},"p":{"60":[25,42,48],"70":[39,50,59],"80":[39,58,71],"90":[58,66,75],"100":[58,77,83]},"t":{"60":[42,49,59],"70":[47,55,68],"80":[57,71,80],"90":[66,75,null],"100":[72,null,null]}}, u: {"all":{"60":[39,42,51],"70":[48,52,57],"80":[55,60,72],"90":[60,68,86],"100":[64,88,93]},"p":{"60":[43,53,51],"70":[56,58,56],"80":[56,60,69],"90":[65,69,87],"100":[65,89,93]},"t":{"60":[40,45,58],"70":[50,53,66],"80":[55,64,72],"90":[64,72,null],"100":[64,null,null]}} };
const gbt = (type, pct, bn, ou = 'all') => (ou === 'all' ? GBT : GBTOU[ou])?.[type]?.[pct]?.[bn === 5 ? 0 : bn === 10 ? 1 : 2] ?? null;
const modeTabs = bx => `<div class="atabs" role="group" aria-label="Apuestas">${[['m', ICON.ticket, 'Por partido', 'Las cuotas de un partido'], ['g', ICON.pct, 'Generador', 'Apuestas sueltas por porcentaje']].map(([v, ic, t, x]) =>
  `<button type="button" data-k="bx" data-v="${v}" aria-pressed="${bx === v}">${ic}<span><b>${t}</b><small>${x}</small></span></button>`).join('')}</div>`;
// días con partidos por jugar (día de allí: la jornada del miércoles se juega aquí de madrugada)
function slates() {
  const now = Date.now(), by = new Map();
  for (const f of L.cal) if (f.st === 'pre' && f.dt.getTime() > now) { const k = usDay(f.dt); if (!by.has(k)) by.set(k, []); by.get(k).push(f); }
  const today = usDay(new Date());
  return [...by.entries()].sort((a, b) => a[0] - b[0]).slice(0, 7).map(([k, fx]) => {
    const d = new Date((k + .5) * 864e5), wd = d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    return { k: String(k), fx, wd, lab: k === today ? 'Hoy' : k === today + 1 ? 'Mañana' : cap(d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }).replace('.', '')) };
  });
}
// las opciones de un mercado de equipo, como en «Por partido»
function optsOf(c, m, g, gp) {
  if (m.kind === 'line') return linesFor(c, m, g, gp).flatMap(x => ['o' + x, 'u' + x]);
  if (m.kind === 'hc') return linesFor(c, m, g, gp).flatMap(x => ['A' + x, 'B' + x]);
  return m.kind === 'yn' ? ['si', 'no'] : m.kind === 'w3' ? ['1', 'X', '2'] : ['1', '2'];
}
/* ---------- Generador: la racha y el rival ---------- */
// Además del porcentaje y la cuota, el generador mira dos cosas de cada apuesta:
//  · la racha: lo que pasó en los 5 últimos partidos frente a los 15 últimos (del equipo, o del jugador, de la apuesta);
//  · el rival: lo fuerte que es (en las de ganador y hándicap) o lo que suele permitir de esa estadística frente al
//    resto de la liga (en las de más o menos, también las de jugadores).
// Las dos se juntan en un número de -1 (todo en contra) a +1 (todo a favor), y la lista se ordena por la cuota por
// (1 + CTXW·ese número): con CTXW = 0,2, una cuota de 3,00 con todo en contra (2,40) queda por detrás de una de 2,50
// sin nada en contra. Así siguen saliendo primero las de cuota más alta, pero las que van en contra bajan.
const CTXW = .2, clamp1 = v => Math.max(-1, Math.min(1, v));
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const CST = { pts: ['p'], reb: ['reb'], ast: ['ast'], tp: ['tp'], stl: ['stl'], pra: ['p', 'reb', 'ast'] };
const CSN = { p: 'puntos', reb: 'rebotes', ast: 'asistencias', tp: 'triples', stl: 'robos' };
function ctxKit() {
  const K = { al: {}, lg: {}, c: {}, rw: {} };
  const val = (s, st) => s?.[st] ?? null;
  // lo que permite un equipo de una estadística (lo que le hacen sus rivales) en sus 10 últimos partidos
  K.allowed = (t, st) => t + st in K.al ? K.al[t + st] : (K.al[t + st] = mean(pick(t, 10, 'all').map(x => val(x.A, st)).filter(v => v != null)));
  // lo mismo frente al resto de la liga: de -1 (de los que menos permiten) a +1 (de los que más)
  K.z = (t, st) => {
    const lg = K.lg[st] ??= (() => { const v = L.teams.map(x => K.allowed(x.id, st)).filter(v => v != null), m = mean(v); return { m, sd: Math.sqrt(mean(v.map(x => (x - m) ** 2)) ?? 0) || 1 }; })();
    const a = K.allowed(t, st); return a == null || lg.m == null ? 0 : clamp1((a - lg.m) / lg.sd / 2);
  };
  K.row = t => t in K.rw ? K.rw[t] : K.rw[t] = L.groups.flatMap(g => g.rows.map(r => ({ ...r, g }))).find(r => r.T.id === t) ?? null;
  // fuerza: porcentaje de victorias de la temporada
  K.str = t => { const r = K.row(t); if (r?.wp != null) return +r.wp; const l = pick(t, 0, 'all'); return l.length ? l.filter(x => x.res === 'V').length / l.length : .5; };
  K.rank = t => { const r = K.row(t); return r ? `${r.seed}º del ${r.g.conf === 'E' ? 'Este' : 'Oeste'} (${r.v}-${r.d})` : ''; };
  K.rec = t => { const l = pick(t, 5, 'all'), v = l.filter(x => x.res === 'V').length; return `${TT(t).ab} ${v}-${l.length - v}`; };
  K.cs = (f, n) => K.c[f.id + '|' + n] ??= { h: f.h, a: f.a, sp: false, la: pick(f.h, n, 'all'), lb: pick(f.a, n, 'all') };
  return K;
}
// porcentaje de un jugador en sus n últimos partidos con el equipo
function pRate(m, o, t, n) {
  const ap = papps(m.pid, t).slice(0, n); if (ap.length < 3) return null;
  const ov = ap.filter(z => PV[m.st](z.l) > +o.slice(1)).length / ap.length;
  return o[0] === 'o' ? ov : 1 - ov;
}
function ctxOf(f, m, o, K) {
  const A = f.h, B = f.a, t = m.isP ? (m.side === 'A' ? A : B) : null;
  // la racha
  const h5 = m.isP ? pRate(m, o, t, 5) : histP(K.cs(f, 5), m, o), h15 = m.isP ? pRate(m, o, t, 15) : histP(K.cs(f, 15), m, o);
  const r = h5 == null || h15 == null ? 0 : clamp1((h5 - h15) / .4);
  // el rival
  let side = null, sg = 0, sts = null;
  if (m.isP) { side = m.side; sg = o[0] === 'o' ? 1 : -1; sts = CST[m.st]; }
  else if (m.kind === 'ml' || m.kind === 'w3') side = o === '1' ? 'A' : o === '2' ? 'B' : null;
  else if (m.kind === 'hc') side = o[0];
  else if (m.kind === 'line') { sg = o[0] === 'o' ? 1 : -1; sts = [m.st]; side = m.who === 'tot' ? null : m.who; }
  const own = side === 'A' ? A : B, opp = side === 'A' ? B : A, zz = tt => mean(sts.map(s => K.z(tt, s)));
  let v = 0, rv = '';
  if (side && !sts) { v = clamp1((K.str(own) - K.str(opp)) * 2.5); rv = `rival: ${TT(opp).ab}${K.rank(opp) ? ', ' + K.rank(opp) : ''}`; }
  else if (side && sts) {
    // lo que permite el rival de esa estadística y, un poco, lo fuerte que es cada equipo
    const q = zz(opp); v = sg * (.7 * q + .3 * clamp1((K.str(own) - K.str(opp)) * 2.5));
    rv = `rival: ${TT(opp).ab}${K.rank(opp) ? ', ' + K.rank(opp) : ''}${Math.abs(q) >= .25 && sts.length === 1 ? `, de los que ${q > 0 ? 'más' : 'menos'} ${CSN[sts[0]]} permiten` : ''}`;
  } else if (sts) { const q = (zz(A) + zz(B)) / 2; v = sg * q; if (Math.abs(q) >= .25) rv = `los dos permiten ${q > 0 ? 'más' : 'menos'} ${CSN[sts[0]]} que la media`; }
  const fz = m.kind === 'ml' || m.kind === 'w3' || m.kind === 'hc', rc = side ? `racha ${K.rec(own)}` : `racha ${K.rec(A)} y ${K.rec(B)}`;
  // en las de estadísticas de equipo, también cómo le fue a esa apuesta en los 5 últimos (en las de ganador, ya es la racha)
  const rt = m.isP ? (h5 == null ? '' : `en sus 5 últimos, ${pTxt(h5)}`) : fz || h5 == null ? rc : `${rc} · esta apuesta, ${pTxt(h5)} en los 5 últimos`;
  return { v: clamp1(.5 * r + .5 * v), t: [rt, rv].filter(Boolean).join(' · ') };
}
// texto de la racha y el rival de una apuesta, para la lista
const gCtx = z => {
  const x = z.cx; if (!x) return '';
  const w = x.v >= .2 ? ['fav', 'A favor'] : x.v <= -.2 ? ['con', 'En contra'] : ['neu', 'Neutral'];
  return `<span class="gcx ${w[0]}"><b>${w[1]}</b> · ${esc(x.t)}</span>`;
};
// o: { pct: lo mínimo (0,9 = 90%) del porcentaje de «Por partido» }
function genCands(fx, o) {
  const out = [], K = ctxKit();
  for (const f of fx) {
    const cf = betCtx(f.h, f.a, true), ch = betCtx(f.h, f.a, false); if (!cf || !ch) continue;
    const A = TT(f.h), B = TT(f.a);
    const gO = oddsOf(f.h, f.a), gP = propGameOf(f.h, f.a);
    const add1 = (m, ov, who, lab, ex) => {
      const h = histP(ch, m, ov); if (h == null || h < o.pct - 1e-9) return;
      const p = betP(cf, m, ov); if (p == null || p > GMAX) return;
      const ro = bookOdd(f.h, f.a, m, ov), odd = ro?.odd ?? oddOf(m, p), cx = ctxOf(f, m, ov, K);
      out.push({ f, m, o: ov, p, h, who, lab, odd, real: !!ro, cx, sc: odd * (1 + CTXW * cx.v), ...ex });
    };
    const fewT = { few: teamFew(ch, A, B) };
    for (const m of BM) for (const ov of optsOf(cf, m, gO, gP)) add1(m, ov, f.id + m.k, `${mName(m, A, B)}: ${optLab(m, ov, A, B)}`, fewT);
    // jugadores: los que jugaron el último partido de su equipo (si no, puede que estén lesionados)
    for (const [side, t, Tm] of [['A', f.h, A], ['B', f.a, B]]) {
      const lastId = pick(t, 1, 'all')[0]?.m.id;
      for (const q of betPlayers(t)) {
        if (q.ap[0].x.m.id !== lastId || q.em < PROT) continue;
        // los de baja, sancionados o con pocas opciones de jugar, no
        const av = avail(q.pid, t); if (av?.lv === 2) continue;
        const ex = { av, few: playerFew(q.pid, t) };
        for (const z of PBM) {
          const m = pmk(`p.${z.k}.${side}.${q.pid}`), M = pModel(cf, m); if (!M) continue;
          for (const ov of playerOpts(cf, m, M, z, gP)) add1(m, ov, q.pid + z.k, `${pinfo(q.pid).name} (${Tm.ab}): ${optLab(m, ov, A, B)}`, ex);
        }
      }
    }
  }
  return out;
}
// n apuestas, las de cuota más alta, repartidas entre los partidos: una por estadística de cada jugador y por mercado y,
// mientras se pueda, pocas por partido. En la lista, las de cuota más alta arriba.
function genPick(cands, n, type) {
  const qz = z => z.sc ?? z.odd ?? oddOf(z.m, z.p);
  const byQ = (a, b) => qz(b) - qz(a) || b.h - a.h, l = cands.filter(z => type === 'all' || (type === 'p') === !!z.m.isP).sort(byQ);
  const games = new Set(l.map(z => z.f.id)).size, capG = Math.max(2, Math.ceil(n / Math.max(1, games)));
  // como mucho una de cada jugador: en las casas, dos del mismo jugador no van en la misma combinada
  const out = [], used = new Set(), perG = {}, pk = z => z.m.isP ? z.f.id + '|' + z.m.pid : null;
  for (const lim of [capG, 99]) for (const z of l) {
    if (out.length >= n) break;
    if (used.has(z.who) || used.has(pk(z)) || (perG[z.f.id] ?? 0) >= lim) continue;
    out.push(z); used.add(z.who); if (pk(z)) used.add(pk(z)); perG[z.f.id] = (perG[z.f.id] ?? 0) + 1;
  }
  return out.sort(byQ);
}
const genKey = z => [z.f.h, z.f.a, z.m.k, z.o].join('|');
// «Cambiar»: esa apuesta se quita (S.gx guarda su mercado, o la estadística del jugador) y en su sitio entra la siguiente
// de cuota más alta que cumpla lo mismo. La lista recuerda su orden (S.gord) para que la nueva ocupe el hueco. Si se
// cambian los ajustes de arriba, se empieza de cero.
// «Estadísticas» del generador: solo las que ofrecen las casas de apuestas (t: solo equipos, p: solo jugadores, b: las dos)
const GST = [['ml', 'Ganador', 't'], ['hc', 'Hándicap', 't'], ['p', 'Puntos', 'b'], ['reb', 'Rebotes', 'b'], ['ast', 'Asistencias', 'b'], ['tp', 'Triples', 'b'], ['pra', 'Pts + Reb + Ast', 'p'], ['stl', 'Robos', 'p'], ['ot', 'Prórroga', 't']];
const gStat = m => m.isP ? (m.st === 'pts' ? 'p' : m.st) : ({ ml: 'ml', w3: 'ml', hc: 'hc', yn: 'ot' })[m.kind] ?? m.st;
const gPer = m => !!m.per, GPE = [['all', 'Todo'], ['ft', 'Partido entero'], ['per', 'Mitades y cuartos']];
// las que se ven con el «Tipo» elegido y, de ellas, las marcadas (ninguna = todas)
const gStats = () => GST.filter(x => S.gt === 'all' || x[2] === 'b' || x[2] === S.gt);
const gSel = () => { const v = new Set(gStats().map(x => x[0])); return S.gst.filter(k => v.has(k)); };
function gOk() {
  const sel = new Set(gSel()), pe = S.gt === 'p' ? 'all' : S.gpe;
  return z => (!sel.size || sel.has(gStat(z.m))) && (pe === 'all' || (pe === 'per') === gPer(z.m));
}
function genList(G) {
  const sig = JSON.stringify([G.games.map(f => f.id), S.gn, S.gp, S.bn, S.bv, S.gt, S.gou, gSel().sort(), S.gt === 'p' ? 'all' : S.gpe, S.gav]);
  if (S.gsig !== sig) { S.gsig = sig; S.gx = []; S.gord = []; }
  const ex = new Set(S.gx), ok = gOk(), base = genPick(genCands(G.games, { pct: S.gp / 100 }).filter(z => !ex.has(z.who) && (S.gou === 'all' || z.o[0] === S.gou) && ok(z) && (S.gav === 'all' || !(z.av?.lv || z.few))), S.gn, S.gt);
  const by = new Map(base.map(z => [genKey(z), z])), fresh = base.filter(z => !S.gord.includes(genKey(z))), out = [];
  for (const k of S.gord) { if (by.has(k)) out.push(by.get(k)); else if (fresh.length) out.push(fresh.shift()); }
  out.push(...fresh); S.gord = out.map(genKey);
  return out;
}
// el porcentaje, como en «Por partido» (en los jugadores, también cuántos partidos de cuántos)
const genHit = z => {
  if (!z.m.isP) return pTxt(z.h);
  const n = Math.min(S.bn || 999, papps(z.m.pid, z.m.side === 'A' ? z.f.h : z.f.a).length);
  return `${pTxt(z.h)} (${Math.round(z.h * n)} de ${n})`;
};
// días y partidos elegidos (sin ninguno: el primer día y todos sus partidos)
function genSel() {
  const sl = slates(), ks = new Set(S.gds.map(String));
  let days = sl.filter(x => ks.has(x.k)); if (!days.length) days = sl.slice(0, 1);
  const fx = days.flatMap(x => x.fx).sort((a, b) => a.dt - b.dt), gs = new Set(S.gg.map(String)), ch = fx.filter(f => gs.has(String(f.id)));
  return { sl, days, fx, games: ch.length ? ch : fx, some: ch.length > 0, gs };
}
const yJoin = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a.at(-1) : a[0] ?? '';
let GEN = [];
// «Analizar» de cada apuesta: abre su partido en Analizar con los mismos partidos que el generador («Porcentaje con» y
// «Campo») y baja hasta su estadística (en su periodo, en gráfica y con la línea de la apuesta) o hasta la ficha del
// jugador. Ganador y prórroga van a «Resultados»; los hándicaps y el ganador de una mitad o un cuarto, a «Diferencia
// de puntos». GX: la línea de la apuesta (en la tarjeta, aunque no sea de las suyas); GOTO: a dónde bajar.
let GX = null, GOTO = null;
const anKey = m => m.kind === 'w3' || m.kind === 'hc' ? 'mg' : m.kind !== 'line' ? null
  : m.st === 'p' ? (m.who === 'tot' ? 'pt' : 'pf') : m.st === 'reb' ? (m.who === 'tot' ? 'rt' : 'rf') : m.st === 'ast' ? (m.who === 'tot' ? 'at' : 'af') : m.who === 'tot' ? 'tt' : 'tf';
function genAn(z) {
  const m = z.m, o = z.o, { h, a } = z.f;
  S.ab = [h, a]; S.n = S.bn; S.venue = S.bv; GX = null;
  if (m.isP) {
    S.at = 'pl'; S.dn = S.bn; S.sqt = m.side === 'A' ? 0 : 1; S.xp = { c: 'c', id: m.pid }; S.dk = m.st; S.dx = +o.slice(1); S.dv = 'chart';
    // la ficha cuenta «Más de»; en las de «Menos de», una nota con lo de la apuesta
    if (o[0] === 'u') GX = { pid: m.pid, k: m.st, x: S.dx, n: S.bn };
    GOTO = [`[data-xp="${CSS.escape('c|' + m.pid)}"]`, '.squad']; return;
  }
  S.at = 'st'; const k = anKey(m);
  if (!k || !MK[k]) { GOTO = ['#an-res']; return; }
  const pk = 'c' + k;
  if (!S.show.includes(k)) S.show = [...S.show, k]; S.hid = S.hid.filter(x => x !== k);
  delete S.cn[pk]; if (m.per) S.per[pk] = m.per; else delete S.per[pk];
  // GX.sw: en las apuestas de un equipo, el porcentaje del generador mira también a los rivales del otro equipo
  if (MK[k].dif) { delete S.cu[pk]; S.cv[pk] = 'pct'; }
  else {
    const x = +o.slice(1), u = o[0] === 'u';
    if (u) S.cu[pk] = 1; else delete S.cu[pk];
    S.cv[pk] = 'chart'; S.cl[pk] = x; GX = { pk, p: m.per || 'ft', ab: h + '|' + a, x, sw: [m.who === 'B', m.who === 'A'], u, n: S.bn, v: S.bv };
  }
  GOTO = ['#st-' + pk];
}
function vGen() {
  const G = genSel(), dsel = new Set(G.days.map(x => x.k)), multi = G.days.length > 1;
  const opt = (t, inner, cls = '') => `<div class="gopt${cls}"><span>${t}</span>${inner}</div>`;
  const ctr = `<div class="gctl">
    ${G.sl.length ? opt('Días', `<div class="seg" role="group" aria-label="Días (puedes elegir varios)">${G.sl.map(x => `<button type="button" data-gday="${x.k}" aria-pressed="${dsel.has(x.k)}" aria-label="${esc(`${x.lab === 'Hoy' || x.lab === 'Mañana' ? x.lab + ', ' : ''}${x.wd}: ${plural(x.fx.length, 'partido')}`)}">${esc(x.lab)}<small>${x.fx.length}</small></button>`).join('')}</div>`) : ''}
    ${G.fx.length ? opt('Partidos', `<div class="chips ggames" role="group" aria-label="Partidos (puedes elegir varios)"><button type="button" class="chip" data-gga aria-pressed="${!G.some}">Todos</button>${G.fx.map(f => {
      const H = TT(f.h), A = TT(f.a);
      return `<button type="button" class="chip gchip" data-gg="${f.id}" aria-pressed="${G.gs.has(String(f.id))}" aria-label="${esc(`${H.n} - ${A.n}, ${fdt(f.dt)}`)}">${badge(H, 16)}<span>${esc(H.ab)} - ${esc(A.ab)}</span>${badge(A, 16)}<small>${multi ? esc(dsh(f.dt)) + ', ' : ''}${hhmm(f.dt)}</small></button>`;
    }).join('')}</div>`, ' wide') : ''}
    ${opt('Apuestas', seg('gn', [3, 5, 10, 15, 20].map(v => [v, String(v)]), S.gn, 'Cuántas apuestas'))}
    ${opt('Mínimo en cada una', seg('gp', GPCT.map(v => [v, v + '%']), S.gp, 'Porcentaje mínimo de cada apuesta'))}
    ${opt('Porcentaje con', seg('bn', [[5, 'Últimos 5'], [10, 'Últimos 10'], [0, 'Temporada']], S.bn, 'Partidos con los que se calcula el porcentaje'))}
    ${opt('Campo', seg('bv', [['all', 'Casa y fuera'], ['split', 'Local en casa · visitante fuera']], S.bv, 'Campo'))}
    ${opt('Tipo', seg('gt', [['all', 'Todo'], ['p', 'Jugadores'], ['t', 'Equipos']], S.gt, 'Tipo de apuesta'))}
    ${opt('Más o menos', seg('gou', [['all', 'Todas'], ['o', 'Solo «Más de»'], ['u', 'Solo «Menos de»']], S.gou, 'Más de o menos de'))}
    ${S.gt !== 'p' ? opt('Parte', seg('gpe', GPE, S.gpe, 'Parte del partido')) : ''}
    ${opt('Avisos', seg('gav', [['all', 'Mostrar todas'], ['ok', 'Solo sin avisos']], S.gav, 'Apuestas con aviso'))}
    ${opt('Estadísticas', `<div class="chips gstats" role="group" aria-label="Estadísticas (puedes elegir varias)"><button type="button" class="chip" data-gsa aria-pressed="${!gSel().length}">Todas</button>${gStats().map(([k, t]) => `<button type="button" class="chip" data-gst="${k}" aria-pressed="${gSel().includes(k)}">${t}</button>`).join('')}</div>`, ' wide')}</div>`;
  const wTxt = (S.bn ? `sus ${S.bn} últimos partidos` : 'sus partidos de esta temporada') + (S.bv === 'split' ? ' (el local en casa y el visitante fuera)' : '');
  let list;
  if (!G.fx.length) { GEN = []; list = '<p class="empty">No hay partidos por jugar en los próximos días.</p>'; }
  else {
    GEN = genList(G);
    const inSlip = new Set(S.slip.map(slipKey)), gm = G.games, t0 = gm[0].dt, t1 = gm.at(-1).dt, same = t0.toDateString() === t1.toDateString();
    const dTxt = G.some ? plural(gm.length, 'partido elegido', 'partidos elegidos') : yJoin(G.days.map(x => x.lab === 'Hoy' || x.lab === 'Mañana' ? x.lab.toLowerCase() : x.wd));
    const head = `<div class="hd"><div><h2>${GEN.length ? plural(GEN.length, 'apuesta') : 'Sin apuestas'} · ${esc(dTxt)}</h2>
      <p class="mut">${plural(gm.length, 'partido')}, ${+t0 === +t1 ? `a las ${hhmm(t0)}` : same ? `de las ${hhmm(t0)} a las ${hhmm(t1)}` : `del ${dsh(t0)}, ${hhmm(t0)}, al ${dsh(t1)}, ${hhmm(t1)}`} (hora de aquí). Todas se dieron en al menos un ${S.gp}% de ${wTxt}, el mismo porcentaje que en «Por partido».</p>
      <p class="gnote">Primero salen las de <b>cuota aproximada más alta</b>, pero también cuenta la <b>racha</b> de cada equipo y jugador y lo fuerte que es el <b>rival</b> (por ejemplo, si juega contra los primeros de la conferencia): las que van a favor suben en la lista y las que van en contra bajan. Sale <b>como mucho una apuesta de cada jugador</b>, porque las casas no dejan meter dos del mismo jugador en una combinada.</p></div>
      ${GEN.length ? `<div class="gact"><button type="button" class="more sm" data-gcopy>Copiar la lista</button><button type="button" class="more sm" data-gall>Añadir todas al boleto</button>${S.gx.length ? '<button type="button" class="more sm" data-greset>Volver a la lista de antes de cambiar</button>' : ''}</div>` : ''}</div>
      ${GEN.length ? `<p class="gapx">${GEN.some(z => z.real) ? 'Las marcadas «casa» son las cuotas reales de la casa; las demás, una aproximación de lo que suelen pagar.' : 'Las cuotas son una aproximación de lo que suelen pagar las casas de apuestas.'} En la tuya pueden ser algo distintas.</p>` : ''}`;
    const tips = [S.gp > 60 ? 'un porcentaje más bajo' : '', G.some || G.days.length < G.sl.length ? 'más partidos o días' : '', S.gt !== 'all' ? '«Todo»' : '', S.gou !== 'all' ? '«Todas» en «Más o menos»' : '', gSel().length ? '«Todas» en «Estadísticas»' : '', S.gpe !== 'all' && S.gt !== 'p' ? '«Todo» en «Parte»' : '', S.gav !== 'all' ? '«Mostrar todas» en «Avisos»' : '', S.bv === 'split' ? '«Casa y fuera»' : ''].filter(Boolean);
    list = head + (GEN.length ? `<ol class="gl">${GEN.map((z, i) => {
      const key = genKey(z), H = TT(z.f.h), A = TT(z.f.a);
      return `<li><span class="gn num">${i + 1}</span><div class="gt"><b>${esc(z.lab)}</b>${gWarn(z)}${gCtx(z)}
        <small><span class="tn">${badge(H, 16)}${esc(H.ab)} - ${esc(A.ab)}${badge(A, 16)}</span> · ${esc(fdt(z.f.dt))}</small>
        <span class="gh"><em>${esc(genHit(z))}</em><span>${z.m.isP ? 'en sus partidos' : 'media de los dos equipos'}</span></span></div>
        <div class="gbtn"><button type="button" class="bo" data-bet="${esc(key)}" aria-pressed="${inSlip.has(key)}" aria-label="${esc(`${z.lab}, ${H.n} - ${A.n}. ${z.real ? 'Cuota de la casa' : 'Cuota aproximada'} ${f2(z.odd ?? oddOf(z.m, z.p))}. ${inSlip.has(key) ? 'Quitar del' : 'Añadir al'} boleto`)}"><span>${inSlip.has(key) ? 'En el boleto' : 'Añadir'}</span><b class="num">${f2(z.odd ?? oddOf(z.m, z.p))}</b>${z.real ? '<small>casa</small>' : ''}</button>
        <button type="button" class="gsw" data-gsw="${esc(z.who)}" data-gi="${i}" aria-label="${esc(`Cambiar ${z.lab} por la siguiente de cuota más alta`)}">${ICON.swap}<span>Cambiar</span></button>
        <button type="button" class="gsw" data-gan="${esc(key)}" aria-label="${esc(`Ver ${z.lab}, ${H.n} - ${A.n}, en Analizar`)}">${ICON.bars}<span>Analizar</span></button></div></li>`;
    }).join('')}</ol>${GEN.length < S.gn ? `<p class="mut snote">${S.gx.length ? `Has cambiado ${plural(S.gx.length, 'apuesta')}. ` : ''}Solo hay ${plural(GEN.length, 'apuesta')} que ${GEN.length === 1 ? 'llegue' : 'lleguen'} al ${S.gp}%${tips.length ? `. Para que salgan más, prueba con ${yJoin(tips).replace(/ y ([^y]*)$/, ' o $1')}` : ''}.</p>` : ''}`
      : `<p class="empty">${S.gx.length ? 'Ya no quedan más apuestas que cambiar con estos ajustes. ' : ''}Ninguna apuesta llega al ${S.gp}% en ${wTxt}${tips.length ? `. Prueba con ${yJoin(tips).replace(/ y ([^y]*)$/, ' o $1')}` : ''}.</p>${S.gx.length ? '<button type="button" class="more sm" data-greset>Volver a la lista de antes de cambiar</button>' : ''}`);
  }
  const n = S.slip.length, it = n ? slipItems() : [], tot = it.filter(x => x.odd != null);
  app.innerHTML = `<section class="green"><div class="wrap">${eyebrow()}<h1>Generador de apuestas</h1>${modeTabs('g')}
    <p class="atn">Elige uno o varios días (y, si quieres, partidos concretos), cuántas apuestas quieres, el porcentaje mínimo de cada una y con qué partidos se calcula ese porcentaje (los mismos botones que en «Por partido»). Salen las de cuota más alta. Si una no te convence, pulsa «Cambiar» y entra la siguiente. Cada apuesta va por separado: con ellas haces la combinada que quieras en tu casa de apuestas.</p>
    ${ctr}</div></section>
  <section class="wrap sec"><div class="bgrid"><div class="bmain"><article class="card gcard">${list}</article>
    <details class="card bhow"><summary>¿Cómo se eligen y cuánto aciertan?</summary>
    <p>Recorre todos los botones de «Por partido» de los partidos elegidos (ganador, hándicap, puntos, rebotes, asistencias, triples, prórroga, mitades y cuartos, y las apuestas de jugadores) y se queda con los que tienen un porcentaje igual o mayor que el que eliges. <b>El porcentaje y la cuota son los mismos que en «Por partido»</b>: el porcentaje es lo que pasó en los 5 o 10 últimos partidos o en la temporada (en las de equipo, la media de los dos equipos) y la cuota sale de nuestro cálculo y no cambia. Primero salen las que más pagan: como mucho una de cada estadística de cada jugador y de cada mercado, repartidas entre los partidos. Solo salen jugadores que jugaron el último partido de su equipo.</p>
    <p><b>La racha y el rival.</b> Cada apuesta lleva debajo si va <b>a favor</b>, <b>en contra</b> o es <b>neutral</b>, y por qué. La racha es lo que pasó en los 5 últimos partidos frente a los 15 últimos (del equipo o del jugador). El rival cuenta de dos formas: en las de ganador y hándicap, lo fuerte que es (su porcentaje de victorias y su puesto en la conferencia); en las de más o menos (también las de jugadores), lo que suele permitir de esa estadística frente al resto de equipos (por ejemplo, si es de los que menos puntos encajan) y, un poco, lo fuerte que es cada equipo. Con todo eso, las que van en contra bajan en la lista aunque paguen más. Hay estadísticas a las que el rival casi no les cambia nada, pero se tiene en cuenta igual.</p>
    <p>«Cambiar» quita esa apuesta y pone en su sitio la siguiente de cuota más alta que cumpla lo mismo (de otra estadística u otro mercado).</p>
    <p><b>Avisos</b> (en amarillo o en rojo): un jugador en duda en el parte de lesiones de la NBA, o un porcentaje que sale de menos partidos de lo normal (porque el jugador lleva pocos partidos con su equipo o se ha perdido varios). Los jugadores de baja, sancionados o con pocas opciones de jugar no salen. Con «Solo sin avisos» se quitan las que tienen aviso.</p>
    <p>«Estadísticas» deja solo las que marques (puedes marcar varias): están las que ofrecen las casas de apuestas. «Parte» deja solo las del partido entero o solo las de mitades y cuartos (las de jugadores son todas del partido entero).</p>
    <p>«Más o menos» deja solo las de «Más de» o solo las de «Menos de». Las demás (ganador, hándicap, prórroga) solo salen con «Todas».</p>
    <p><b>Ojo: lo que pasó no es lo que va a pasar.</b> Con un porcentaje alto, las que más pagan suelen ser rachas: por ejemplo, un jugador que cumplió 9 de sus 10 últimos partidos, pero que normalmente hace menos. Lo hemos probado con 39 días de esta temporada ya jugados, como si fuera la víspera de cada uno (solo con los datos de antes), sacando 10 apuestas cada día. Acertaron:</p>
    <table class="gtab"><thead><tr><th>Mínimo elegido</th><th>Porcentaje con<br><small>últimos 5 · 10 · temporada</small></th></tr></thead><tbody>
    ${GPCT.map(v => `<tr><td>${v}%</td><td>${GBT.all[v].join(' · ')}</td></tr>`).join('')}</tbody></table>
    <p>Con «Temporada» se acierta más que con los 5 o 10 últimos partidos, porque son más partidos.</p>
    <p><b>Antes de apostar:</b> la cuota es la de nuestro cálculo; en tu casa de apuestas puede ser distinta. No sabemos si un jugador está lesionado o descansa ese día: mira las bajas (en la prueba, cerca de un 8% de las apuestas de jugadores se quedaron sin jugar; en las casas, normalmente se anulan).</p></details>
  </div>${slipCard()}</div></section>
  ${n ? `<div class="sbar"><button type="button" data-sgo>${ICON.ticket}<span>Boleto · ${plural(n, 'apuesta')}</span><b>${slipBar(it)}</b></button></div>` : ''}`;
}
function vBets() {
  if (S.bx === 'g') { vGen(); return; }
  const [ca, cb] = S.ab, A = TT(ca), B = TT(cb), cF = betCtx(ca, cb, true), c = betCtx(ca, cb), tab = BT.some(t => t[0] === S.bt) ? S.bt : 'main';
  const inSlip = new Set(S.slip.map(slipKey)), few = Math.min(c.la.length, c.lb.length), e = expect(cF);
  const gO = oddsOf(ca, cb), gP = propGameOf(ca, cb);   // cuotas reales de la casa para este partido, si las hay
  // cada botón: la cuota (real si la casa la publica; si no, la aproximada) y el porcentaje de veces que pasó
  const btn = (m, o, lab, short) => {
    const p = betP(cF, m, o), h = histP(c, m, o), key = [ca, cb, m.k, o].join('|');
    const ro = bookOdd(ca, cb, m, o), odd = ro?.odd ?? (p == null ? null : oddOf(m, p)), real = !!ro;
    return `<button type="button" class="bo${real ? ' real' : ''}" data-bet="${esc(key)}" aria-pressed="${inSlip.has(key)}" ${odd == null ? 'disabled' : ''} aria-label="${esc(`${mName(m, A, B)}: ${lab}. ${odd == null ? 'Sin datos' : `${real ? 'Cuota de la casa' : 'Cuota aproximada'} ${f2(odd)}`}${h == null ? '' : `. Se dio en el ${pTxt(h)} de los partidos elegidos`}`)}"><span>${esc(short ?? lab)}</span><b class="num">${odd == null ? '—' : f2(odd)}</b><small>${h == null ? (real ? 'casa' : '') : pTxt(h)}</small></button>`;
  };
  const card = m => {
    let inner;
    if (m.kind === 'line') inner = linesFor(cF, m, gO, gP).map(x => `<div class="bou"><span class="bl num">${f1(x)}</span>${btn(m, 'o' + x, `Más de ${f1(x)}`, 'Más')}${btn(m, 'u' + x, `Menos de ${f1(x)}`, 'Menos')}</div>`).join('');
    else if (m.kind === 'hc') inner = linesFor(cF, m, gO, gP).map(x => `<div class="bou hc">${btn(m, 'A' + x, optLab(m, 'A' + x, A, B), optLab(m, 'A' + x, A, B, 's'))}${btn(m, 'B' + x, optLab(m, 'B' + x, A, B), optLab(m, 'B' + x, A, B, 's'))}</div>`).join('');
    else inner = `<div class="brow">${(m.kind === 'yn' ? ['si', 'no'] : m.kind === 'w3' ? ['1', 'X', '2'] : ['1', '2']).map(o => btn(m, o, optLab(m, o, A, B), optLab(m, o, A, B, 's'))).join('')}</div>`;
    return `<article class="card bmk"><h3>${esc(mName(m, A, B))}</h3>${inner || '<p class="empty">Sin datos.</p>'}</article>`;
  };
  const bp = BPER.some(x => x[0] === S.bp) ? S.bp : 'h1';
  const pb = (v, t, lab) => `<button type="button" data-k="bp" data-v="${v}" aria-pressed="${bp === v}"${lab ? ` aria-label="${lab}"` : ''}>${t}</button>`;
  const perPick = `<div class="pers bper"><div class="qseg"><span>Mitades</span><div class="seg" role="group" aria-label="Mitad">${pb('h1', '1ª mitad')}${pb('h2', '2ª mitad')}</div></div>
    <div class="qseg"><span>Cuartos</span><div class="seg" role="group" aria-label="Cuarto">${['q1', 'q2', 'q3', 'q4'].map((v, i) => pb(v, `${i + 1}º`, PERN[v])).join('')}</div></div>
    ${bp === 'h2' ? '<p class="mut snote">La 2ª mitad cuenta la prórroga, si la hubo (como en las casas de apuestas).</p>' : bp === 'q4' ? '<p class="mut snote">El 4º cuarto no cuenta la prórroga.</p>' : ''}</div>`;
  const cards = tab === 'jug' ? playersTab(cF, A, B, btn, gP) : BM.filter(m => m.t === tab && (tab !== 'half' || m.pc === bp)).map(card).join('');
  const win = S.bn ? `sus últimos ${S.bn} partidos` : 'sus partidos de esta temporada';
  const n = S.slip.length, it = n ? slipItems() : [], tot = it.filter(x => x.odd != null);
  const exp = e ? `<p class="atn">Lo esperado: <b>${esc(A.ab)} ${Math.round(e.eh)} - ${Math.round(e.ea)} ${esc(B.ab)}</b>${e.nx ? ` · ${esc(fdt(e.nx.dt))}` : ''}${e.bh || e.ba ? ` · ${[e.bh ? A.n : '', e.ba ? B.n : ''].filter(Boolean).map(esc).join(' y ')} ${e.bh && e.ba ? 'juegan' : 'juega'} dos días seguidos` : ''}.</p>` : '';
  app.innerHTML = `<section class="green"><div class="wrap">${pickHead('apostar')}${modeTabs('m')}
    <div class="ctrls">${seg('bn', [[5, 'Últimos 5'], [10, 'Últimos 10'], [0, 'Temporada']], S.bn, 'Partidos con los que se calcula el porcentaje', 'k')}
     ${seg('bv', [['all', 'Casa y fuera'], ['split', `${esc(A.ab)} en casa · ${esc(B.ab)} fuera`]], S.bv, 'Campo', 'k')}</div>
    ${exp}<p class="atn">${hasReal(gO) || gP ? `Este partido tiene las <b>cuotas reales de DraftKings</b> (con el borde y un punto azules, y debajo el porcentaje como en las demás) en lo que publica: ${gP?.t && Object.keys(gP.t).length ? 'ganador, hándicap y puntos, también en mitades y cuartos, puntos de cada equipo, prórroga' : 'ganador, hándicap y puntos del partido'}${gP?.p ? ' y jugadores' : ''}. En el resto, la cuota es la <b>aproximada</b> de nuestro cálculo.` : `Cada botón tiene la <b>cuota aproximada</b>, que es fija (se calcula siempre igual, con la fuerza de cada equipo, y no cambia con estos botones). En los partidos con cuotas reales de una casa, se usa la de la casa.`} Al lado, el <b>porcentaje</b> de partidos en que se dio en ${win}${S.bv === 'split' ? ` (${esc(A.ab)} en casa y ${esc(B.ab)} fuera)` : ''}, la media de los dos equipos.</p>
  </div></section>
  <section class="wrap sec"><div class="bgrid"><div class="bmain">
    ${few < 4 ? `<p class="swarn">${esc(c.la.length < c.lb.length ? A.n : B.n)} solo tiene ${plural(few, 'partido')} con estos filtros: los porcentajes salen de muy pocos partidos.</p>` : ''}
    ${hasReal(gO) || gP ? `<p class="mut snote">Las cuotas con el borde y el punto azules son las reales de DraftKings y se actualizan varias veces al día: en tu casa pueden ser algo distintas. Las demás son aproximadas de nuestro cálculo.</p>` : ''}
    <div class="seg btabs" role="group" aria-label="Mercados">${BT.map(([v, t]) => `<button type="button" data-k="bt" data-v="${v}" aria-pressed="${tab === v}">${t}</button>`).join('')}</div>
    ${tab === 'half' ? perPick : ''}
    ${tab === 'jug' ? cards : `<div class="bgr">${cards}</div>`}
    <details class="card bhow"><summary>¿Cómo se calcula la cuota?</summary>
    <p>La cuota es fija: no depende de los botones de arriba. Esos botones solo cambian el porcentaje que sale al lado de cada cuota, que es en cuántos de los partidos elegidos se dio (la media de los dos equipos).</p>
    <p><b>Ganador y puntos.</b> Se calculan los puntos que se espera que haga cada equipo con su fuerza en ataque y en defensa (cuánto mete y cuánto encaja, teniendo en cuenta contra quién jugó, con los partidos recientes pesando más), la ventaja de jugar en casa y si juega dos días seguidos. De ahí sale la probabilidad de cada resultado, de cada hándicap y de cada total, también de la 1ª mitad y del 1er cuarto. Comparado con las cuotas de una casa de apuestas grande en 1.464 partidos, el hándicap se queda a unos 3 puntos del suyo y el total de puntos, a unos 4. Las líneas se colocan alrededor de lo esperado, como hacen las casas: la del medio es la más pareja.</p>
    <p><b>Mitades y cuartos.</b> Los puntos que se esperan del partido se reparten entre las mitades y los cuartos como lo hacen en la NBA (cada cuarto, alrededor de un 25%), y de ahí sale la probabilidad de cada resultado, hándicap y total. Probado con 1.464 partidos ya jugados (con los datos de antes de cada uno): en todas las mitades y todos los cuartos acierta más que contar lo que pasó en los 10 últimos partidos de cada equipo. La 2ª mitad cuenta la prórroga y el 4º cuarto no, como en las casas de apuestas.</p>
    <p><b>Rebotes, asistencias y triples.</b> Igual: cuántos hace cada equipo y cuántos concede, teniendo en cuenta contra quién jugó. Probado con unos 1.400 partidos ya jugados (con los datos de antes de cada uno): acierta más que contar en cuántos de los 10 últimos partidos pasó.</p>
    <p><b>Jugadores.</b> Se mira lo que hace cada jugador por minuto en sus últimos 15 a 25 partidos (según la estadística, suavizado con lo normal en su posición), con los minutos que suele jugar y con lo que concede el rival. Solo salen los que juegan ${PROT} minutos o más, como en las casas. Probado con unos 17.000 partidos de jugadores ya jugados: acierta más que contar en cuántos partidos lo hizo. En puntos y en puntos + rebotes + asistencias se mezcla además un 30% de lo que hizo en sus 10 últimos partidos y se tiene en cuenta que las figuras son más regulares: antes, en sus líneas por debajo de lo normal, el cálculo decía 79% y pasó un 90%, y sus cuotas salían más altas que las de las casas.</p>
    <p><b>Lo que no sabe:</b> si una estrella está lesionada o descansa ese día. Las casas sí lo tienen en cuenta, así que mira las bajas antes de apostar.</p>
    <p>La <b>cuota justa</b> es 100 entre la probabilidad (un 50% es una cuota de 2,00). Las casas se quedan un margen, así que la <b>cuota aproximada</b> que ves es la justa con el margen que suelen poner: más margen donde el cálculo es menos seguro, como haría una casa que quiere ganar dinero (un 50% sale a 1,82 en las de equipos y a 1,75 en las de jugadores; un 80%, a 1,17 y 1,14; un 20%, a 4,17 y 3,91). Comparado con miles de cuotas de DraftKings, las nuestras quedan de media unos 0,10 por debajo, como en las casas españolas. Si en tu casa pagan más que la justa, la apuesta tiene valor.</p></details>
    <button type="button" class="more ato" data-nxc="${esc(ca)}|${esc(cb)}">${ICON.bars}Ver las estadísticas de este partido en Analizar</button>
  </div>${slipCard()}</div></section>
  ${n ? `<div class="sbar"><button type="button" data-sgo>${ICON.ticket}<span>Boleto · ${plural(n, 'apuesta')}</span><b>${slipBar(it)}</b></button></div>` : ''}`;
  $('#selA').value = ca; $('#selB').value = cb;
}

// --- NBA: de qué partido es cada apuesta y cómo va en directo ---
const CSP = 'nba';
const cbNext = b => L.cal.find(f => f.id && f.st !== 'post' && f.dt.getTime() > Date.now() - 3 * 36e5 && ((f.h === b.h && f.a === b.a) || (f.h === b.a && f.a === b.h)));
const cbLeg = (x, nx) => ({ ev: String(nx.id), lg: 'nba', dt: nx.dt.getTime(), A: tSnap(x.A), B: tSnap(x.B), m: x.b.m, o: x.b.o, mn: mName(x.m, x.A, x.B), lab: x.lab, q: x.odd });
const cbUrl = l => `${ESPN}/summary?event=${l.ev}`;
const cbComp = () => 'NBA';
const cbWhen = l => fdt(new Date(l.dt));
const cbFetch = async legs => ({ j: await getEspn(cbUrl(legs[0])), at: Date.now() });
// más o menos de una línea: s (estado), done (ya no puede cambiar porque acabó su partido o su periodo), now (si acabara ahora)
function cbLine(v, o, done, pl) {
  if (v == null) return { s: done ? 'unk' : 'live', done, cur: done ? 'No se ha podido comprobar: mírala en tu casa de apuestas.' : 'Aún sin datos' };
  const x = +o.slice(1), ov = o[0] === 'o', need = Math.floor(x) + 1;
  const s = v > x ? (ov ? 'w' : 'l') : done ? (ov ? 'l' : 'w') : 'live';
  const cur = done ? `Acabó con ${v}` : `${pl ? 'Lleva' : 'Van'} ${v}: ${v > x ? `ya pasa de ${f1(x)}` : ov ? (need - v === 1 ? 'falta 1' : `faltan ${need - v}`) : `como mucho ${need - 1}`}`;
  return { s, done, now: ov ? v > x : v < x, prog: v / need, cur };
}
const PCOL = { pts: ['PTS'], reb: ['REB'], ast: ['AST'], tp: ['3PT'], stl: ['STL'], pra: ['PTS', 'REB', 'AST'] };
function cbEval(l) {
  const o = CB.sum[l.ev], c = o?.j?.header?.competitions?.[0];
  if (!c) return { s: l.r ?? (l.dt > Date.now() ? 'pre' : 'wait') };
  const j = o.j, m = pEv({ id: l.ev, date: c.date, competitions: [c] }), state = m.state, per = m.period, t = m.dt.getTime(), fin = state === 'post';
  const base = { fresh: true, dt: Number.isFinite(t) ? t : null, stt: stTxt(m), fin };
  if (/POSTPONED|CANCELED/.test(m.name)) return { ...base, fin: true, s: 'v', done: true, cur: `Partido ${(LSTATUS[m.name] ?? 'aplazado').toLowerCase()}: la apuesta se anula.` };
  if (state === 'pre') return { ...base, s: 'pre' };
  const sd = id => id === m.h.T.id ? 'h' : id === m.a.T.id ? 'a' : null, sA = sd(String(l.A.id)), sB = sd(String(l.B.id));
  if (!sA || !sB) return { ...base, s: 'unk', done: fin, cur: 'No se encuentran los equipos en el partido.' };
  const tot = { h: m.h.sc ?? 0, a: m.a.sc ?? 0 }, qs = { h: [], a: [] };
  base.sc = [tot[sA], tot[sB]];
  for (const x of c.competitors ?? []) qs[x.homeAway === 'home' ? 'h' : 'a'] = (x.linescores ?? []).map(z => +(z.displayValue ?? z.value) || 0);
  // puntos de un equipo en el cuarto n (el que se juega, si ESPN aún no lo trae: lo que falta hasta el total)
  const q = (s, n) => qs[s][n - 1] ?? (n === per ? Math.max(0, tot[s] - qs[s].slice(0, n - 1).reduce((a, b) => a + b, 0)) : 0);
  const endQ = n => fin || per > n || (per === n && m.name === 'STATUS_END_PERIOD') || (n <= 2 && m.name === 'STATUS_HALFTIME');
  const PQ = { 1: [1, 2], q1: [1], q2: [2], q3: [3], q4: [4] };
  // puntos en el partido (con prórroga), en una mitad ('1', '2' con prórroga) o en un cuarto; y si ese periodo ya acabó
  const pts = (s, p) => !p ? tot[s] : p === '2' ? tot[s] - q(s, 1) - q(s, 2) : PQ[p].reduce((a, n) => a + q(s, n), 0);
  const pend = p => !p || p === '2' ? fin : endQ(p === '1' ? 2 : +p.slice(1));
  const k = l.m, mk = BMK[k];
  if (mk && (mk.kind === 'ml' || mk.kind === 'w3' || mk.kind === 'hc')) {
    const d = pts(sA, mk.per) - pts(sB, mk.per), done = pend(mk.per), x = mk.kind === 'hc' ? +l.o.slice(1) : 0;
    const ok = mk.kind === 'hc' ? (l.o[0] === 'A' ? d + x > 0 : d + x < 0) : l.o === '1' ? d > 0 : l.o === '2' ? d < 0 : d === 0;
    return { ...base, s: done ? (ok ? 'w' : 'l') : 'live', done, now: ok, cur: mk.per ? `${PERN[mk.per] ? PERN[mk.per][0].toUpperCase() + PERN[mk.per].slice(1) : ''}: ${l.A.ab} ${pts(sA, mk.per)} - ${pts(sB, mk.per)} ${l.B.ab}` : mk.kind === 'hc' ? `Diferencia: ${l.A.ab} ${signed(d)}` : '' };
  }
  if (mk?.kind === 'yn') { // ¿habrá prórroga?
    const has = per >= 5, si = l.o === 'si';
    return { ...base, s: has ? (si ? 'w' : 'l') : fin ? (si ? 'l' : 'w') : 'live', done: has || fin, now: si ? has : !has, cur: has ? 'Hay prórroga' : fin ? 'No hubo prórroga' : '' };
  }
  if (mk?.kind === 'line') {
    let a, b;
    if (mk.st === 'p') { a = pts(sA, mk.per); b = pts(sB, mk.per); }
    else {
      const box = {};
      for (const x of j.boxscore?.teams ?? []) {
        const s = sd(String(x.team?.id)), g = n => (x.statistics ?? []).find(z => z.name === n)?.displayValue;
        if (s) box[s] = { reb: +g('totalRebounds'), ast: +g('assists'), tp: parseInt(g('threePointFieldGoalsMade-threePointFieldGoalsAttempted'), 10) };
      }
      const v = s => Number.isFinite(box[s]?.[mk.st]) ? box[s][mk.st] : null;
      a = v(sA); b = v(sB);
    }
    return { ...base, ...cbLine(mk.who === 'tot' ? add(a, b) : mk.who === 'A' ? a : b, l.o, pend(mk.per)) };
  }
  if (k.startsWith('p.')) { // jugador: si no llega a jugar, la apuesta se anula
    const [, st, , pid] = k.split('.'); let v = null, dnp = false, seen = false;
    for (const tm of j.boxscore?.players ?? []) {
      const S0 = tm.statistics?.[0], ix = Object.fromEntries((S0?.labels ?? []).map((x, i) => [x, i]));
      const a = (S0?.athletes ?? []).find(z => String(z.athlete?.id) === pid); if (!a) continue;
      seen = true; dnp = !!a.didNotPlay || !a.stats?.length;
      if (!dnp) v = (PCOL[st] ?? []).reduce((s, c) => s + (parseInt(a.stats[ix[c]], 10) || 0), 0);
    }
    if (fin && (dnp || !seen)) return { ...base, s: 'v', done: true, cur: 'No ha jugado: la apuesta se anula.' };
    const r = cbLine(v ?? 0, l.o, fin, true);
    if (v == null) r.cur = 'Aún no ha jugado';
    return { ...base, ...r };
  }
  return { ...base, s: fin ? 'unk' : 'live', done: fin, cur: fin ? 'No se ha podido comprobar: mírala en tu casa de apuestas.' : '' };
}
/* ---------- Menú de usuario y Mis combinadas ---------- */
// Arriba a la derecha, el botón del usuario abre un menú: iniciar sesión, registrarse y el plan llegarán más adelante
// (harán falta cuentas en un servidor); Mis combinadas ya funciona. Las combinadas se guardan en este dispositivo
// (localStorage, una sola lista para fútbol y NBA) y solo antes de que empiece el primero de sus partidos. Después,
// cada apuesta se sigue con el resumen del partido en ESPN: mientras haya alguno en juego se actualiza cada 30 segundos.
// Una apuesta se da por acertada o fallada en cuanto ya no puede cambiar (más de 2,5 goles con 3 goles en el marcador),
// pero el resultado solo se guarda cuando acaba su partido (o su parte).
const CKEY = 'golmetria-combis-v1', CMAX = 60, CLOG = 60;
const UI = {
  user: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>',
  login: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/></svg>',
  reg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5M19 8v6M16 11h6"/></svg>',
  plan: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>',
  save: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8"/></svg>',
  trash: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>',
  ok: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  no: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  clock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  void: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg>',
};
const cbAll = () => { try { const a = JSON.parse(localStorage.getItem(CKEY) ?? '[]'); return Array.isArray(a) ? a.filter(c => c && typeof c.id === 'string' && Array.isArray(c.legs) && c.legs.length && c.legs.every(l => l && l.ev && l.A && l.B)) : []; } catch (e) { return []; } };
const cbPut = a => { try { localStorage.setItem(CKEY, JSON.stringify(a.slice(0, CMAX))); return true; } catch (e) { return false; } };
const cbMine = () => cbAll().filter(c => c.sp === CSP);
const tSnap = t => ({ id: t.id, n: t.n, s: t.s, ab: t.ab, c1: t.c1, c2: t.c2, tx: t.tx, logo: t.logo });
const CB = { sum: {}, busy: {}, err: {}, msg: null, saving: false, log: new Set(), at: 0 };
const DONE = new Set(['w', 'l', 'v']), FIN = new Set(['w', 'l', 'v', 'unk']); // unk: el partido acabó, pero no se pudo comprobar
// estado de una combinada o múltiple a partir del de sus apuestas (s: w acertada, l fallada, v anulada; el resto, sin decidir)
// sistema guardado: cada combinación (c.sk apuestas, como mucho una de cada jugador; c.k es otra cosa: cómo acabó) cobra
// si acierta todas las suyas
function cbSys(c, legs) {
  const ck = x => { const m = String(x.l.m); return x.l.ev + '|' + (m.startsWith('p.') ? 'P|' + m.split('.')[3] : 'M|' + (m === 'dc' ? 'res' : m)); };
  const by = [...legs.reduce((mp, x) => mp.set(ck(x), [...(mp.get(ck(x)) ?? []), x]), new Map()).values()], fin = x => FIN.has(x.s), combos = [];
  const rec = (i, left, cur) => { if (!left) { combos.push(cur); return; } if (by.length - i < left) return; for (const x of by[i]) rec(i + 1, left - 1, [...cur, x]); rec(i + 1, left, cur); };
  rec(0, c.sk, []);
  let won = 0, open = 0, now = 0;
  for (const cb of combos) {
    if (cb.some(x => x.s === 'l' || x.s === 'unk')) continue;
    const r = c.st * cb.reduce((a, x) => a * (x.s === 'v' ? 1 : x.l.q), 1);
    if (cb.every(fin)) won += r; else { open += r; if (cb.every(x => fin(x) || x.now)) now += r; }
  }
  const s = legs.some(x => !fin(x)) ? (legs.some(x => x.s !== 'pre') ? 'live' : 'pre') : legs.some(x => x.s === 'unk') ? 'unk' : won > 0 ? 'w' : 'l';
  return { s, bet: c.st * combos.length, won, max: won + open, nowW: won + now, nw: legs.filter(x => x.s === 'w').length, n: legs.length, nc: combos.length,
    npre: legs.filter(x => x.s === 'pre' || x.s === 'wait').length };
}
function cbTot(c, st) {
  const legs = c.legs.map((l, i) => ({ l, s: st[i].s, now: st[i].now })), q = x => x.s === 'v' ? 1 : x.l.q, fin = x => FIN.has(x.s);
  const go = () => legs.some(x => x.s !== 'pre') ? 'live' : 'pre';
  if (c.bm === 's') return cbSys(c, legs);
  if (c.bm === 'm') {
    const won = legs.reduce((a, x) => a + (x.s === 'w' ? c.st * x.l.q : x.s === 'v' ? c.st : 0), 0);
    const open = legs.filter(x => !fin(x)), max = won + open.reduce((a, x) => a + c.st * x.l.q, 0);
    const nowW = won + open.reduce((a, x) => a + (x.now ? c.st * x.l.q : 0), 0), nw = legs.filter(x => x.s === 'w').length;
    const s = open.length ? go() : legs.some(x => x.s === 'unk') ? 'unk' : won > 0 ? 'w' : 'l';
    return { s, bet: c.st * legs.length, won, max, nowW, nw, n: legs.length, npre: legs.filter(x => x.s === 'pre' || x.s === 'wait').length };
  }
  const odd = legs.reduce((a, x) => a * q(x), 1), max = c.st * odd;
  const s = legs.some(x => x.s === 'l') ? 'l' : legs.every(fin) ? (legs.some(x => x.s === 'unk') ? 'unk' : legs.every(x => x.s === 'v') ? 'v' : 'w') : go();
  const nowOk = legs.every(x => x.s === 'w' || x.s === 'v' || x.s === 'pre' || x.s === 'wait' || (!fin(x) && x.now));
  return { s, bet: c.st, max, odd, nowOk, npre: legs.filter(x => x.s === 'pre' || x.s === 'wait').length, nw: legs.filter(x => x.s === 'w').length, n: legs.length };
}
// combinada terminada según lo guardado (para el número del botón del usuario)
const cbDone = c => c.bm !== 'c' ? c.legs.every(l => FIN.has(l.r)) : c.legs.some(l => l.r === 'l') || c.legs.every(l => FIN.has(l.r));
function uPaint() {
  const el = $('#ubn'), b = $('#ubtn'); if (!el || !b) return;
  const n = cbMine().filter(c => !cbDone(c)).length;
  el.hidden = !n; el.textContent = n;
  b.setAttribute('aria-label', n ? `Tu cuenta y tus combinadas: ${plural(n, 'combinada')} sin terminar` : 'Tu cuenta y tus combinadas');
}
const USOON = {
  login: 'Muy pronto podrás iniciar sesión y ver tus combinadas en cualquier dispositivo. Por ahora se guardan en este.',
  reg: 'Muy pronto podrás crear tu cuenta. Por ahora no hace falta: todo se guarda en este dispositivo.',
  plan: 'Ahora tienes el plan Gratis, con todo incluido. Más adelante habrá planes con más funciones.',
};
function uOpen() {
  const m = $('#umenu'), all = cbAll(), n = all.filter(c => c.sp === CSP).length;
  m.innerHTML = `<div class="uhd"><span class="uav" aria-hidden="true">${UI.user}</span><div><b>Invitado</b><small>No has iniciado sesión</small></div></div>
    <div class="uls">
    <button type="button" class="uit" data-usoon="login" style="--i:0">${UI.login}<span>Iniciar sesión</span><em>Pronto</em></button>
    <button type="button" class="uit" data-usoon="reg" style="--i:1">${UI.reg}<span>Registrarse</span><em>Pronto</em></button>
    <a class="uit" href="#combinadas" style="--i:2">${ICON.ticket}<span>Mis combinadas</span>${n ? `<b class="ucn">${n}</b>` : ''}</a>
    <button type="button" class="uit" data-usoon="plan" style="--i:3">${UI.plan}<span>Mi plan</span><em>Gratis</em></button></div>
    <p class="unote" id="unote" aria-live="polite"></p>`;
  m.hidden = false; $('#ubtn').setAttribute('aria-expanded', 'true');
  // que no se salga de la pantalla (si el botón no está pegado al borde derecho)
  m.style.right = ''; m.style.removeProperty('--ar');
  const r = m.getBoundingClientRect(), sh = r.left < 8 ? 8 - r.left : r.right > innerWidth - 8 ? innerWidth - 8 - r.right : 0;
  if (sh) { m.style.right = -sh + 'px'; m.style.setProperty('--ar', 11 + sh + 'px'); }
}
function uClose(focus) {
  const m = $('#umenu'); if (!m || m.hidden) return;
  m.hidden = true; $('#ubtn').setAttribute('aria-expanded', 'false');
  if (focus) $('#ubtn').focus();
}
// un toque fuera del menú (o en un enlace del menú) lo cierra
D.addEventListener('click', e => { const m = $('#umenu'); if (m && !m.hidden && (!e.target.closest('.user') || e.target.closest('.umenu a'))) uClose(); }, true);
D.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#umenu') && !$('#umenu').hidden) uClose(true); });
// si otra pestaña cambia las combinadas
addEventListener('storage', e => { if (e.key !== CKEY) return; uPaint(); if (view() === 'combinadas') render(); });
// el boleto, como se va a guardar: firma para no guardar dos veces lo mismo
const cbSig = c => [c.bm, c.st, c.sk ?? '', ...c.legs.map(l => [l.ev, l.m, l.o, l.q].join('|'))].join(';');
const slipSig = () => S.bm + '|' + S.bk + '|' + S.slip.map(slipKey).join(';');
// partido de ESPN de cada apuesta del boleto y hora del primero
function cbInfo(it) {
  const nx = it.map(x => x.miss ? null : cbNext(x.b) ?? null), miss = nx.some(n => !n);
  const first = miss ? null : Math.min(...nx.map(n => n.dt.getTime()));
  return { nx, miss, first, started: first != null && first <= Date.now() };
}
function cbSaveBox(it) {
  const { miss, first, started } = cbInfo(it), msg = CB.msg && CB.msg.sig === slipSig() ? CB.msg : null;
  const dis = CB.saving || miss || started;
  return `<div class="cbsv">
    ${started ? '<p class="swarn">Ya ha empezado el primer partido de este boleto: las combinadas solo se pueden guardar antes de que empiece.</p>'
      : miss ? '<p class="mut snote">Para guardarla, todas las apuestas tienen que ser de partidos que aún no se han jugado (los de la lista de próximos partidos).</p>' : ''}
    <button type="button" class="more cbsb" data-cbsave${dis ? ' disabled' : ''}>${UI.save}<span>${CB.saving ? 'Comprobando los partidos…' : 'Guardar en Mis combinadas'}</span></button>
    ${!miss && !started ? `<p class="mut snote">Puedes guardarla hasta que empiece el primer partido (${esc(fdt(new Date(first)))}). Luego podrás seguirla en directo.</p>` : ''}
    ${msg ? (msg.ok ? `<p class="cbok" role="status">${UI.ok}<span>${esc(msg.txt)} <a href="#combinadas">Ver Mis combinadas</a></span></p>` : `<p class="swarn" role="alert">${esc(msg.txt)}</p>`) : ''}</div>`;
}
const cbMsg = (ok, txt) => { CB.msg = { ok, txt, sig: slipSig() }; CB.saving = false; render(); };
async function cbSave() {
  const it = slipItems(), st = stake();
  if (it.some(x => x.miss)) return cbMsg(false, 'Espera a que se carguen todas las apuestas del boleto.');
  if (it.some(x => x.odd == null)) return cbMsg(false, 'Hay apuestas sin cuota: escribe la cuota de tu casa de apuestas.');
  if (!(st > 0)) return cbMsg(false, 'Escribe el importe que quieres apostar.');
  const C0 = slipCalc(it);
  if (C0.mode === 'c' && C0.tot == null) return cbMsg(false, 'Hay apuestas que no pueden salir a la vez: quita la que sobra.');
  const { nx, miss } = cbInfo(it);
  if (miss) return cbMsg(false, 'Hay apuestas de partidos que no están en la lista de próximos partidos.');
  const legs = it.map((x, i) => cbLeg(x, nx[i]));
  CB.saving = true; render();
  // se comprueba en ESPN que ningún partido ha empezado y se coge la hora buena
  const evs = [...new Map(legs.map(l => [l.ev, l])).values()];
  const got = await Promise.all(evs.map(l => getEspn(cbUrl(l)).then(j => [l.ev, j]).catch(() => [l.ev, null])));
  let gone = null;
  for (const [ev, j] of got) {
    const c = j?.header?.competitions?.[0]; if (!c) continue;
    const t = Date.parse(c.date), state = c.status?.type?.state;
    for (const l of legs) if (l.ev === ev) { if (Number.isFinite(t)) l.dt = t; if (state && state !== 'pre') gone = l; }
  }
  if (!gone) gone = legs.find(l => l.dt <= Date.now());
  else gone = legs.filter(l => l.ev === gone.ev || l.dt <= Date.now()).sort((a, b) => a.dt - b.dt)[0];
  if (gone) return cbMsg(false, `${gone.A.n} - ${gone.B.n} ya ha empezado: las combinadas solo se pueden guardar antes de que empiece el primer partido.`);
  const c = { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), sp: CSP, at: Date.now(), bm: C0.mode, st, legs, log: [] };
  if (c.bm === 's') c.sk = C0.k;
  const all = cbAll();
  if (all.some(x => cbSig(x) === cbSig(c))) return cbMsg(true, 'Esta combinada ya estaba guardada.');
  c.log.push({ t: c.at, x: `Guardada: ${plural(legs.length, 'apuesta')}, ${c.bm === 'c' ? `cuota ${f2(C0.tot)}` : c.bm === 's' ? `sistema de ${plural(C0.nSys, 'combinación', 'combinaciones')} de ${c.sk}` : 'sencillas'}, ${eur(st)}${c.bm === 'c' ? '' : c.bm === 's' ? ' cada combinación' : ' cada una'}.` });
  if (!cbPut([c, ...all])) return cbMsg(false, 'No se ha podido guardar: el navegador no deja guardar datos en este dispositivo.');
  uPaint();
  cbMsg(true, `Guardada (${plural(legs.length, 'apuesta')}).`);
}
// carga (o recarga) los resúmenes de los partidos que hacen falta; al acabar, se vuelve a pintar
function cbLoad(force) {
  const now = Date.now(), want = new Map();
  for (const c of cbMine()) for (const l of c.legs) {
    if (l.fin || CB.busy[l.ev] || want.has(l.ev) || (CB.err[l.ev] && !force)) continue; // ya acabó (y está guardado), se está cargando o falló
    const o = CB.sum[l.ev], age = o ? now - o.at : Infinity, live = l.dt <= now + 6e4;
    if (force === 2 || (live ? age > (force ? 5e3 : 25e3) : age > 6e5)) want.set(l.ev, c.legs.filter(x => x.ev === l.ev)); // 2: botón «Actualizar»
  }
  for (const [ev, legs] of want) {
    CB.busy[ev] = 1;
    cbFetch(legs).then(o => { CB.sum[ev] = o; delete CB.err[ev]; }).catch(e => { CB.err[ev] = e.message || 'error'; })
      .finally(() => { delete CB.busy[ev]; if (view() === 'combinadas' && !Object.keys(CB.busy).length) render(); });
  }
  return want.size > 0;
}
// ¿hay que seguir actualizando? (algún partido empezado y sin acabar)
const cbActive = () => cbMine().some(c => c.legs.some(l => !l.fin && l.dt <= Date.now() + 6e4));
setInterval(() => { if (view() === 'combinadas' && !D.hidden && cbActive()) cbLoad(true); }, 30e3);
// pasa lo nuevo a las combinadas guardadas: estado de cada apuesta, marcador, resultado final y lo que va pasando
function cbUpdate(all) {
  let ch = false;
  for (const c of all) {
    if (c.sp !== CSP) continue;
    const st = c.legs.map(l => cbEval(l));
    c.legs.forEach((l, i) => {
      const e = st[i]; if (!e.fresh) return;
      if (e.dt && e.dt !== l.dt) { l.dt = e.dt; ch = true; }
      if (e.sc && String(e.sc) !== String(l.sc)) { l.sc = e.sc; ch = true; }
      if (e.stt !== l.stt) { l.stt = e.stt; ch = true; }
      if (e.fin && !l.fin) { l.fin = 1; ch = true; }
      const k = e.s + '|' + (e.cur ?? '');
      if (k !== l.k) {
        const was = l.k?.split('|')[0], tag = `${l.lab} (${l.mn})`;
        const x = e.s === 'pre' ? null : e.s === 'w' ? `${tag}: acertada${e.cur ? `. ${e.cur}` : ''}.` : e.s === 'l' ? `${tag}: fallada${e.cur ? `. ${e.cur}` : ''}.`
          : e.s === 'v' ? `${tag}: anulada. ${e.cur ?? ''}` : e.s === 'unk' ? `${tag}: no se ha podido comprobar.` : was == null || was === 'pre' ? `Empieza ${l.A.n} - ${l.B.n}.` : e.cur ? `${tag}: ${e.cur}.` : null;
        if (x && !c.log.slice(-c.legs.length).some(y => y.x === x)) c.log.push({ t: Date.now(), x });
        l.k = k; ch = true;
      }
      if (e.done && FIN.has(e.s) && l.r !== e.s) { l.r = e.s; l.fv = e.cur ?? ''; ch = true; }
    });
    const t = cbTot(c, c.legs.map((l, i) => ({ s: l.r ?? st[i].s, now: st[i].now })));
    if (FIN.has(t.s) && cbDone(c) && c.k !== t.s) {
      c.log.push({ t: Date.now(), x: t.s === 'unk' ? 'Terminada, pero hay apuestas que no se han podido comprobar: míralas en tu casa de apuestas.' : c.bm !== 'c' ? `Terminada: ${t.nw} de ${t.n} acertadas, cobras ${eur(t.won)}.` : t.s === 'w' ? `¡Combinada acertada! Cobras ${eur(t.max)}.` : t.s === 'v' ? 'Combinada anulada: te devuelven el importe.' : 'Combinada perdida.' });
      c.k = t.s; ch = true;
    }
    if (c.log.length > CLOG) c.log = c.log.slice(-CLOG);
  }
  if (ch) cbPut(all);
}
const ST_TXT = { pre: 'Sin empezar', wait: 'Comprobando…', live: 'En juego', w: 'Acertada', l: 'Fallada', v: 'Anulada', unk: 'Sin comprobar' };
const ST_I = { pre: UI.clock, wait: UI.clock, live: '<span class="ldot" aria-hidden="true"></span>', w: UI.ok, l: UI.no, v: UI.void, unk: UI.clock };
// apuestas de un mismo partido, juntas bajo el marcador
function cbGroupHtml(g) {
  const { l, e } = g[0], sc = g.map(x => x.e.sc).find(Boolean) ?? l.sc, stt = g.map(x => x.e.stt).find(Boolean) ?? l.stt ?? '';
  const ss = g.map(x => x.l.r ?? x.e.s), live = ss.some(s => s === 'live' || s === 'wait') && !l.fin;
  const when = !sc ? cbWhen(l) : stt;
  const score = sc ? `<span class="cbsc num">${esc(sc[0])} - ${esc(sc[1])}</span>` : '<span class="cbsc cbvs">-</span>';
  const bet = ({ l, e }) => {
    const s = l.r ?? e.s, cur = l.r ? l.fv : e.cur;
    const bar = !l.r && e.prog != null && s === 'live' ? `<div class="cbbar${e.now ? ' ok' : ''}" aria-hidden="true"><i style="width:${Math.round(Math.min(1, e.prog) * 100)}%"></i></div>` : '';
    const hint = s === 'live' && e.now != null ? `<small class="cbnow ${e.now ? 'ok' : 'ko'}">${e.now ? 'Si acabara ahora, la acertarías' : 'Si acabara ahora, la fallarías'}</small>` : '';
    return `<li class="cbleg s-${s}"><div class="cbm"><span class="cbw">${esc(l.mn)}: <b>${esc(l.lab)}</b> <span class="mut">· cuota ${f2(l.q)}</span></span>
      ${cur ? `<small class="cbcur">${esc(cur)}</small>` : ''}${bar}${hint}</div>
      <span class="cbst st-${s}">${ST_I[s] ?? ''}<span>${ST_TXT[s] ?? ''}</span></span></li>`;
  };
  return `<li class="cbg${live ? ' cbon' : ''}"><div class="cbgh"><small class="mut">${live ? ST_I.live : ''}${esc(cbComp(l))}${when ? ` · ${esc(when)}` : ''}</small>
    <div class="cbt"><span class="tn">${badge(l.A, 22)}<b>${esc(l.A.n)}</b></span>${score}<span class="tn r"><b>${esc(l.B.n)}</b>${badge(l.B, 22)}</span></div></div>
    <ul class="cbbets">${g.map(bet).join('')}</ul></li>`;
}
function cbCard(c) {
  const st = c.legs.map(l => cbEval(l)), ss = c.legs.map((l, i) => ({ s: l.r ?? st[i].s, now: st[i].now })), t = cbTot(c, ss);
  const n = c.legs.length, kind = c.bm === 'm' ? 'Sencillas' : c.bm === 's' ? 'Sistema' : n === 1 ? 'Apuesta' : 'Combinada';
  const pill = { pre: 'Sin empezar', live: 'En juego', w: c.bm !== 'c' ? 'Terminada' : 'Acertada', l: c.bm !== 'c' ? 'Terminada' : 'Perdida', v: 'Anulada', unk: 'Sin comprobar' }[t.s] ?? '';
  const row = (k, v, cls = '') => `<div class="str${cls}"><span>${k}</span><b class="num">${v}</b></div>`;
  const sum = c.bm !== 'c'
    ? `${row('Apostado', `${eur(t.bet)} <small>(${eur(c.st)} × ${c.bm === 's' ? t.nc : n})</small>`)}${row(t.s === 'live' || t.s === 'pre' ? 'Ganado hasta ahora' : 'Cobras', eur(t.won))}${t.s === 'live' || t.s === 'pre' ? row('Si aciertas las que quedan', eur(t.max), ' big') : row('Resultado', `${t.won - t.bet >= 0 ? '+' : '−'}${eur(Math.abs(t.won - t.bet))}`, ' big')}`
    : `${row('Importe', eur(c.st))}${row('Cuota total', f2(t.odd))}${row(t.s === 'w' ? 'Cobras' : t.s === 'v' ? 'Te devuelven' : t.s === 'l' ? 'Habrías cobrado' : 'Si aciertas todas', eur(t.s === 'v' ? c.st : t.max), ' big')}`;
  const pend = t.npre ? ` (${plural(t.npre, 'apuesta')} sin empezar)` : '';
  const nowTxt = t.s !== 'live' ? '' : c.bm !== 'c'
    ? `<p class="cbsim">${ST_I.live}<span>Si ${t.npre ? 'los partidos en juego acabaran' : 'todo acabara'} ahora: <b>cobrarías ${eur(t.nowW)}</b> de ${eur(t.bet)} apostados${pend}.</span></p>`
    : `<p class="cbsim ${t.nowOk ? 'ok' : 'ko'}">${ST_I.live}<span>${t.nowOk ? (t.npre ? `De momento, <b>vas bien</b>${pend}.` : `Si todo acabara ahora: <b>ganarías ${eur(t.max)}</b>.`) : `Si acabara ahora: <b>la perderías</b>${pend}.`}</span></p>`;
  const lo = CB.log.has(c.id), log = c.log ?? [];
  return `<article class="card cbc t-${t.s}" id="cb-${esc(c.id)}">
    <div class="hd"><div><h2>${c.bm === 's' ? `Sistema · ${plural(t.nc, 'combinación', 'combinaciones')} de ${c.sk}` : c.bm === 'm' ? `${n} ${n === 1 ? 'sencilla' : 'sencillas'}` : `${kind}${n > 1 ? ` de ${n}` : ''}`}</h2><small class="mut">Guardada el ${esc(fdt(new Date(c.at)))}</small></div><span class="cbpill p-${t.s}">${t.s === 'live' ? ST_I.live : ''}${pill}</span></div>
    ${nowTxt}
    <ol class="cbl">${[...c.legs.reduce((mp, l, i) => mp.set(l.ev, [...(mp.get(l.ev) ?? []), { l, e: st[i] }]), new Map()).values()].map(cbGroupHtml).join('')}</ol>
    <div class="stot">${sum}</div>
    <div class="cbft"><button type="button" class="more sm" data-cblog="${esc(c.id)}" aria-expanded="${lo}">${lo ? 'Ocultar' : 'Ver'} cómo ha ido (${log.length})</button>
      <button type="button" class="more sm cbdel" data-cbdel="${esc(c.id)}" aria-label="Borrar esta ${kind.toLowerCase()}">${UI.trash}<span>Borrar</span></button></div>
    ${lo ? `<ol class="cblog" aria-label="Lo que ha pasado">${[...log].reverse().map(x => `<li><time>${esc(fdt(new Date(x.t)))}</time><span>${esc(x.x)}</span></li>`).join('')}</ol>` : ''}
  </article>`;
}
function vCombis() {
  const all = cbAll();
  cbUpdate(all); uPaint();
  const mine = all.filter(c => c.sp === CSP), other = all.length - mine.length;
  const loading = cbLoad(false), live = mine.some(c => c.legs.some(l => !l.fin && l.dt <= Date.now()));
  const errs = Object.keys(CB.err).filter(ev => mine.some(c => c.legs.some(l => l.ev === ev && !l.fin)));
  const tab = (href, txt, n, cur) => `<a href="${href}"${cur ? ' aria-current="page"' : ''}>${txt}${n ? ` <b>${n}</b>` : ''}</a>`;
  const tabs = `<nav class="cbsp" aria-label="Deporte">${CSP === 'fb' ? tab('#combinadas', 'Fútbol', mine.length, true) + tab('nba.html#combinadas', 'NBA', other, false) : tab('index.html#combinadas', 'Fútbol', other, false) + tab('#combinadas', 'NBA', mine.length, true)}</nav>`;
  const order = c => cbDone(c) ? 2 : c.legs.some(l => l.dt <= Date.now()) ? 0 : 1; // en juego, sin empezar, terminadas
  const list = [...mine].sort((a, b) => order(a) - order(b) || b.at - a.at);
  const done = mine.filter(cbDone).length;
  app.innerHTML = `<section class="green"><div class="wrap"><p class="eyebrow">${UI.user}<span>Tu cuenta · se guarda en este dispositivo</span></p>
    <h1>Mis combinadas</h1><p>Guarda tu boleto en Apuestas antes de que empiece el primer partido y aquí verás cómo va cada apuesta, en directo.</p>${tabs}</div></section>
    <div class="wrap sec cbsec">
    ${mine.length ? `<div class="cbbar0"><p class="mut" aria-live="polite">${live ? `${ST_I.live} Se actualiza sola cada 30 segundos mientras haya partidos en juego.` : mine.every(cbDone) ? 'Todas tus combinadas han terminado.' : 'Cuando empiece un partido, se actualiza sola cada 30 segundos.'}${loading ? ' Cargando…' : ''}</p>
      <div class="cbtools"><button type="button" class="more sm" data-cbref>Actualizar</button>${done ? `<button type="button" class="more sm" data-cbclr>Borrar las terminadas (${done})</button>` : ''}</div></div>` : ''}
    ${errs.length ? `<p class="swarn">No se han podido cargar ${plural(errs.length, 'partido')} de ESPN. Se volverá a intentar en la próxima actualización.</p>` : ''}
    ${list.length ? list.map(cbCard).join('') : `<div class="card"><p class="empty">Aún no tienes ${CSP === 'fb' ? 'combinadas de fútbol' : 'combinadas de la NBA'} guardadas. En <a href="#apuestas">Apuestas</a>, añade tus apuestas al boleto y pulsa «Guardar en Mis combinadas» antes de que empiece el primer partido.</p></div>`}
    </div>`;
}
// clics del menú de usuario y de Mis combinadas (true si era uno de ellos)
function cbClick(b, d) {
  if (b.id === 'ubtn') { $('#umenu').hidden ? uOpen() : uClose(); return true; }
  if (d.usoon) { const n = $('#unote'); if (n) n.textContent = USOON[d.usoon] ?? ''; return true; }
  if ('cbsave' in d) { if (!CB.saving) cbSave(); return true; }
  if ('cbref' in d) { cbLoad(2); render(); return true; }
  if (d.cblog) { CB.log.has(d.cblog) ? CB.log.delete(d.cblog) : CB.log.add(d.cblog); render(); return true; }
  if (d.cbdel) {
    const c = cbAll().find(x => x.id === d.cbdel); if (!c) return true;
    if (!confirm(`¿Borrar ${c.bm === 'm' ? 'estas sencillas' : c.bm === 's' ? 'este sistema' : 'esta combinada'} de ${plural(c.legs.length, 'apuesta')}?`)) return true;
    cbPut(cbAll().filter(x => x.id !== d.cbdel)); uPaint(); render(); ($('[data-cbdel]') ?? $('.cbsec a'))?.focus(); return true;
  }
  if ('cbclr' in d) {
    const n = cbMine().filter(cbDone).length;
    if (n && confirm(`¿Borrar ${n === 1 ? 'la combinada terminada' : `las ${n} combinadas terminadas`}?`)) { cbPut(cbAll().filter(x => x.sp !== CSP || !cbDone(x))); uPaint(); render(); }
    return true;
  }
  return false;
}

/* ---------- Render y eventos ---------- */
const VIEWS = { analizar: vCompare, apuestas: vBets, clasificacion: vTable, calendario: vCal, equipo: vTeam, jugadores: vPlayers, directo: vLive, combinadas: vCombis };
const view = () => { const h = location.hash.slice(1); return VIEWS[h] ? h : 'analizar'; };
const sig = el => {
  if (!el || el === D.body || !app.contains(el)) return null;
  if (el.id) return '#' + el.id;
  const ds = Object.entries(el.dataset); if (!ds.length) return null;
  return el.tagName.toLowerCase() + ds.map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`).join('');
};
let KEEPY = null;
const top0 = () => { if (KEEPY != null) KEEPY = 0; scrollTo(0, 0); };
// «Analizar» del generador: cuando Analizar ya está pintado (con todos sus datos), baja hasta la tarjeta de la
// estadística o la ficha del jugador de la apuesta, la marca un momento y le pasa el foco (a la tarjeta o al jugador)
const goTo = v => {
  const g = GOTO; GOTO = null; if (!g || v !== 'analizar') return;
  const el = g.map(s => $(s)).find(Boolean); if (!el) return;
  requestAnimationFrame(() => {
    el.scrollIntoView({ block: 'start' });
    // jugador: si su gráfica queda por debajo de la pantalla (en el móvil), baja hasta ella
    const pn = el.matches('.pt') ? el.nextElementSibling : null, h = pn?.querySelector('.pst');
    if (h && h.getBoundingClientRect().bottom > innerHeight - 220) h.scrollIntoView({ block: 'start' });
    (pn ?? el).classList.add('gfl');
    if (!el.matches('button')) el.tabIndex = -1;
    el.focus({ preventScroll: true });
  });
};
const keepY = y => { if ($('#app .loading')) KEEPY = y; else if (Math.abs(scrollY - y) > 1) scrollTo(0, y); };
function render() {
  const y = KEEPY ?? scrollY; KEEPY = null; PATC = {};
  const f = sig(D.activeElement);
  hideTip(); ro.disconnect(); PEND = [];
  renderSel();
  const v = view();
  uPaint(); D.body.classList.toggle('cmb', v === 'combinadas');
  $$('#views a[href^="#"], .live').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + v ? 'page' : 'false'));
  if (v === 'combinadas') { vCombis(); if (f) { const el = D.querySelector(f); if (el) el.focus({ preventScroll: true }); } keepY(y); return; } // no necesita los datos guardados
  if (!L) { app.innerHTML = ERR ? errBox(ERR) : loadingBox(); KEEPY = y; return; }
  fix();
  VIEWS[v]();
  $$('#app .chart').forEach(el => { el._spec = PEND[+el.dataset.c]; ro.observe(el); draw(el); });
  if (f) { const el = D.querySelector(f); if (el) el.focus({ preventScroll: true }); }
  keepY(y); goTo(v);
}
const go = () => { save(); render(); };
const showPanel = key => {
  const b = $(`[data-xp="${CSS.escape(key)}"]`), pn = b && (b.closest('.dst')?.querySelector('.ppanel') ?? b.nextElementSibling); if (!pn) return;
  if (pn.getBoundingClientRect().bottom > innerHeight) b.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
};
const keepCard = (pk, focus) => {
  const c = $('#st-' + pk); if (!c) return;
  if (focus) c.querySelector(focus)?.focus({ preventScroll: true });
  const r = c.getBoundingClientRect(); if (r.top < 70 || r.top > innerHeight - 120) c.scrollIntoView({ block: 'start' });
};
/* ---------- Tema claro u oscuro (por defecto, oscuro; el mismo que en fútbol) ---------- */
const THEME = 'golmetria-tema', themeBtn = $('#theme');
function paintTheme() {
  const dark = D.documentElement.dataset.theme !== 'light';
  if (themeBtn) { themeBtn.innerHTML = dark ? ICON.sun : ICON.moon; themeBtn.setAttribute('aria-label', dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'); themeBtn.title = dark ? 'Modo claro' : 'Modo oscuro'; }
  $('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b1f15' : '#173f2c');
}
paintTheme();
const num = v => /^-?\d+$/.test(v) ? +v : v;
// pulsar otra vez un botón marcado lo desmarca: se vuelve a la opción de partida (KDEF)
const KDEF = { n: 10, venue: 'all', tn: 10, tv: 'all', pn: 0, pp: '', bn: 10, bv: 'all', bt: 'main', bm: 'c', bpm: 'pts', bp: 'h1', bx: 'm', gn: 10, gp: 90, gt: 'all', gou: 'all', gpe: 'all', gav: 'all' };
D.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset, on = b.getAttribute('aria-pressed') === 'true';
  if (cbClick(b, d)) return; // menú del usuario y Mis combinadas
  if (b.id === 'theme') { const t = D.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; D.documentElement.dataset.theme = t; try { localStorage.setItem(THEME, t); } catch (er) { /* nada */ } paintTheme(); return; }
  if (dlg.contains(b)) {
    if ('dclose' in d) dlg.close();
    else if (d.dk) { S.dk = on ? 'pts' : d.dk; S.dx = null; save(); dlgRender(); }
    else if (d.dx) { S.dx = on ? null : +d.dx; S.dv = 'chart'; save(); dlgRender(); }
    else if (d.dn) { S.dn = on ? 10 : +d.dn; save(); dlgRender(); }
    else if (d.dv) { S.dv = on ? 'pct' : d.dv; save(); dlgRender(); }
    if (!dlg.contains(D.activeElement)) { const f = dlg.querySelector(`[data-${Object.keys(d)[0]}="${CSS.escape(Object.values(d)[0])}"]`); if (f) f.focus(); }
    return;
  }
  if (!L) { if ('retry' in d) load(); return; }
  if (d.co || d.lg) return; // por ahora solo hay una competición
  if (d.at) { S.at = on ? 'st' : d.at; go(); if (b.classList.contains('ato')) { const t = $('.atabs'); t?.scrollIntoView({ block: 'start' }); t?.querySelector('[data-at="pl"]')?.focus({ preventScroll: true }); } return; }
  if (d.xpk) {
    const [c, id, k, x] = d.xpk.split('|');
    if (on) { S.xp = null; go(); return; }
    S.xp = { c, id }; S.dk = k; S.dx = +x; S.dv = 'chart'; go();
    const h = $(`[data-xp="${CSS.escape(c + '|' + id)}"]`)?.closest('.dst')?.querySelector('.pst');
    if (h && h.getBoundingClientRect().bottom > innerHeight - 220) h.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return;
  }
  if (d.xp) {
    const [c, id] = d.xp.split('|'), was = S.xp && S.xp.c === c && S.xp.id === id; S.xp = was ? null : { c, id }; S.dx = null;
    if (!was && c === 'd') { const z = pats(id, [5, 10, 0].includes(S.dn) ? S.dn : 10).pats[0]; if (z) { S.dk = z.st.k; S.dx = z.x; } }
    go(); if (!was) showPanel(b.dataset.xp); return;
  }
  if ('xclose' in d) { const o = S.xp; S.xp = null; go(); if (o) $(`[data-xp="${o.c}|${CSS.escape(o.id)}"]`)?.focus(); return; }
  if (d.sqt) { S.sqt = on ? 0 : +d.sqt; S.xp = null; go(); return; }
  if (d.dk) { S.dk = on ? 'pts' : d.dk; S.dx = null; go(); return; }
  if (d.dx) { S.dx = on ? null : +d.dx; S.dv = 'chart'; go(); return; }
  if (d.dn) { S.dn = on ? 10 : +d.dn; go(); return; }
  if (d.dv) { S.dv = on ? 'pct' : d.dv; go(); return; }
  // Directo: el día marcado otra vez vuelve a hoy
  if (d.lday) { const fromCal = !!b.closest('.lcal'); LV.day = on ? ymdL(new Date()) : d.lday; LV.x = null; if (fromCal) LV.cal = false; render(); if (fromCal) $('[data-lcal]')?.focus(); return; }
  if ('lcal' in d) { LV.cal = !LV.cal; LV.cm = LV.cal ? monthOf(LV.day ?? ymdL(new Date())) : null; render(); return; }
  if (d.lcm) { LV.cm = ymShift(LV.cm ?? monthOf(LV.day), +d.lcm); render(); return; }
  if (d.lx) { LV.x = LV.x === d.lx ? null : d.lx; render(); return; }
  if (d.lretry) { delete LV.sum[d.lretry]; render(); return; }
  if ('lreload' in d) { for (const k in LV.err) delete LV.err[k]; render(); return; }
  if (d.lcmp) { S.ab = d.lcmp.split('|'); S.at = 'st'; save(); location.hash = 'analizar'; top0(); return; }
  if (d.nx) { S.ab = on ? defPair() : d.nx.split('|'); go(); return; }
  if (d.nxc) { S.ab = d.nxc.split('|'); save(); if (view() === 'analizar') render(); else location.hash = 'analizar'; top0(); return; }
  if (d.cj) {
    const gs = weeks(), keys = gs.map(x => x.key), nx = (gs.find(g => g.open) ?? gs.at(-1))?.key, i0 = keys.indexOf(S.cj ?? nx), i = i0 < 0 ? keys.indexOf(nx) : i0;
    const k = d.cj === '-1' ? keys[Math.max(0, i - 1)] : d.cj === '+1' ? keys[Math.min(keys.length - 1, i + 1)] : on ? nx : d.cj;
    S.cj = k === nx ? null : k; // la semana actual no se guarda: otro día se abre la que toque
    go(); if (d.cj === '-1' || d.cj === '+1') $(`[data-cj="${d.cj}"]`)?.focus(); return;
  }
  if ('retry' in d) { load(); return; }
  if (d.k) { S[d.k] = on && d.k in KDEF ? KDEF[d.k] : num(d.v); if (d.k === 'pn' || d.k === 'pp') S.plim = 30; if (d.k === 'n') S.cn = {}; go(); return; }
  if (d.cu) { if (on || d.v === '0') delete S.cu[d.cu]; else S.cu[d.cu] = 1; go(); keepCard(d.cu, `[data-cu="${d.cu}"][aria-pressed=true]`); return; }
  if (d.cn) { if (on) delete S.cn[d.cn]; else S.cn[d.cn] = +d.v; go(); keepCard(d.cn, `[data-cn="${d.cn}"][aria-pressed=true]`); return; }
  if (d.per) { if (on) delete S.per[d.per]; else S.per[d.per] = d.v; go(); return; }
  if (d.o) { const [pk, x] = d.o.split('|'); S.cv[pk] = 'chart'; S.cl[pk] = isNaN(+x) ? x : +x; go(); keepCard(pk, `[data-cl="${pk}"][aria-pressed=true]`); return; }
  if (d.cv) { S.cv[d.cv] = on ? 'pct' : d.v; go(); keepCard(d.cv); return; }
  if (d.cl) { if (on) delete S.cl[d.cl]; else S.cl[d.cl] = isNaN(+d.v) ? d.v : +d.v; go(); return; }
  if (d.hl) {
    const [k, x, u] = d.hl.split('|'), pk = 'c' + k;
    if (u === '1') S.cu[pk] = 1; else delete S.cu[pk];
    delete S.per[pk]; delete S.cn[pk];
    if (!S.show.includes(k)) S.show = MET.map(m => m.k).filter(z => z === k || S.show.includes(z));
    S.hid = S.hid.filter(z => z !== k);
    S.cv[pk] = 'chart'; S.cl[pk] = isNaN(+x) ? x : +x; go();
    const c = $('#st-' + pk);
    c?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    c?.querySelector(`[data-cl="${pk}"][aria-pressed=true]`)?.focus({ preventScroll: true });
    return;
  }
  // Apuestas: añadir o quitar una apuesta (una sola opción por mercado, línea y partido), quitar, vaciar, ir al boleto
  if (d.bet) {
    const [h, a, m, o] = d.bet.split('|'), mk = mkOf(m); if (!mk) return;
    if (on) S.slip = S.slip.filter(x => slipKey(x) !== d.bet);
    else {
      const g = grpOf(mk, o);
      S.slip = S.slip.filter(x => !(x.h === h && x.a === a && mkOf(x.m) && grpOf(mkOf(x.m), x.o) === g));
      if (S.slip.length < 40) S.slip.push({ h, a, m, o });
    }
    go(); return;
  }
  if (d.srm) { S.slip = S.slip.filter(x => slipKey(x) !== d.srm); go(); return; }
  // generador: días (varios), partidos concretos (varios; ninguno = todos)
  if (d.gday) { const ks = genSel().days.map(x => x.k); S.gds = on ? ks.filter(k => k !== d.gday) : [...ks, d.gday]; go(); return; }
  if (d.gg) { S.gg = on ? S.gg.filter(k => k !== d.gg) : [...S.gg, d.gg]; go(); return; }
  if ('gga' in d) { S.gg = []; go(); return; }
  // generador: estadísticas (varias; ninguna = todas)
  if (d.gst) { const v = gSel(); S.gst = on ? v.filter(k => k !== d.gst) : [...v, d.gst]; go(); return; }
  if ('gsa' in d) { S.gst = []; go(); return; }
  // «Analizar» de una apuesta del generador: su partido en Analizar, en su estadística o en la ficha del jugador
  if (d.gan) { const z = GEN.find(x => genKey(x) === d.gan); if (!z) return; genAn(z); save(); location.hash = 'analizar'; top0(); return; }
  if (d.gsw) { const i = +d.gi; S.gx = [...S.gx, d.gsw]; go(); (D.querySelector(`[data-gi="${i}"]`) ?? [...D.querySelectorAll('[data-gi]')].at(-1) ?? D.querySelector('.gcard'))?.focus?.(); return; }
  if ('greset' in d) { S.gx = []; S.gord = []; go(); return; }
  if ('gall' in d) {
    for (const z of GEN) {
      const g = grpOf(z.m, z.o);
      S.slip = S.slip.filter(x => !(x.h === z.f.h && x.a === z.f.a && mkOf(x.m) && grpOf(mkOf(x.m), x.o) === g));
      if (S.slip.length < 40) S.slip.push({ h: z.f.h, a: z.f.a, m: z.m.k, o: z.o });
    }
    go(); return;
  }
  if ('gcopy' in d) {
    const txt = GEN.map((z, i) => `${i + 1}. ${TT(z.f.h).n} - ${TT(z.f.a).n} (${fdt(z.f.dt)}): ${z.lab} · ${genHit(z)} · ${z.real ? 'cuota casa' : 'cuota aprox.'} ${f2(z.odd ?? oddOf(z.m, z.p))}${z.cx ? ` · ${z.cx.v >= .2 ? 'a favor' : z.cx.v <= -.2 ? 'en contra' : 'neutral'}: ${z.cx.t}` : ''}`).join('\n');
    const done = ok => { b.textContent = ok ? 'Copiada' : 'No se ha podido copiar'; setTimeout(() => { b.textContent = 'Copiar la lista'; }, 2000); };
    (navigator.clipboard?.writeText(txt) ?? Promise.reject()).then(() => done(true), () => done(false));
    return;
  }
  if ('bpx' in d) { S.bpx = !S.bpx; go(); return; }
  if ('sclear' in d) { S.slip = []; go(); return; }
  if ('sgo' in d) { const t = $('#boleto'); t?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); t?.querySelector('input,button')?.focus({ preventScroll: true }); return; }
  if (d.show) {
    const k = d.show;
    if (on) { S.show = S.show.filter(x => x !== k); if (b.classList.contains('hot')) S.hid = [...S.hid.filter(x => x !== k), k]; }
    else { S.show = MET.map(m => m.k).filter(x => x === k || S.show.includes(x)); S.hid = S.hid.filter(x => x !== k); }
    go(); return;
  }
  if (b.id === 'swap') { S.ab = [...S.ab].reverse(); go(); return; }
  if (d.ts) { S.ts = d.ts; go(); return; }
  if (d.ps) { S.ps = d.ps; S.plim = 30; go(); return; }
  if ('more' in d) { S.plim += 30; go(); return; }
  if (d.p) { openP(d.p); return; }
  if (d.team) { S.t = d.team; save(); if (location.hash === '#equipo') render(); else location.hash = 'equipo'; top0(); }
});
D.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset?.sq == null && t.id !== 'bstake') return;
  if (t.id === 'bstake') S.bs = t.value;
  else { const b = S.slip.find(x => slipKey(x) === t.dataset.sq); if (b) { if (t.value.trim()) b.q = t.value.trim(); else delete b.q; } }
  save();
  const it = slipItems(), tot = $('#stot'); if (tot) tot.innerHTML = slipTotals(it);
  for (const x of it) { const v = $(`[data-sv="${CSS.escape(x.key)}"]`); if (v) v.innerHTML = x.q != null && x.fair != null && x.q > x.fair ? '<em class="val">Tu cuota paga más que la justa: tiene valor</em>' : ''; }
  const sb = $('.sbar b'); if (sb) sb.textContent = slipBar(it);
});
D.addEventListener('change', e => {
  const t = e.target, ab = S.ab;
  if (t.id === 'selA' || t.id === 'selB') { const i = t.id === 'selA' ? 0 : 1, j = 1 - i; if (t.value === ab[j]) ab[j] = ab[i]; ab[i] = t.value; go(); }
  else if (t.id === 'selT') { S.t = t.value; go(); }
  else if (t.id === 'selM') { S.tm = t.value; go(); }
  else if (t.id === 'selPT') { S.pt = t.value; S.plim = 30; go(); }
});
D.addEventListener('pointerover', e => { const g = e.target.closest && e.target.closest('g.bar'); if (g) showTip(g); });
D.addEventListener('pointerout', e => { const g = e.target.closest && e.target.closest('g.bar'); if (g && !g.contains(e.relatedTarget)) hideTip(); });
D.addEventListener('focusin', e => { const g = e.target.closest && e.target.closest('g.bar'); if (g) showTip(g); else hideTip(); });
D.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
addEventListener('scroll', hideTip, { passive: true });
dlg.addEventListener('close', () => { S.pl = null; hideTip(); });
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
addEventListener('hashchange', () => { uClose(); KEEPY = 0; render(); scrollTo(0, 0); });
render();
load();
})();
