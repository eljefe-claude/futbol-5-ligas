/* web.js — Golmetría.
   Arriba se elige país y, en el abanico, la competición. Secciones: Analizar, Clasificación (no en las copas),
   Calendario, Equipos, Jugadores y Directo (rutas #analizar, #clasificacion, #calendario, #equipo, #jugadores, #directo;
   #comparar, el nombre antiguo de Analizar, sigue funcionando). Arriba a la derecha, el menú del usuario lleva a
   Mis combinadas (#combinadas): los boletos guardados antes de empezar, seguidos en directo.
   Directo consulta ESPN al momento desde el navegador; el resto usa los datos guardados.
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
const sub = (a, b) => a == null || b == null ? null : a - b;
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
const INFO = {};     // jugador -> [nombre, posición, dorsal, equipo] (de las alineaciones)
const SQP = {};      // jugador -> [nombre, dorsal, posición, nacimiento, equipo] (de la plantilla oficial)
const ALLC = {};     // partidos de un equipo en todas las competiciones cargadas
let FODDS = {};      // cuotas reales de las casas de los próximos partidos (data/odds-fb.json): id del partido -> cuotas

Promise.all([getJSON('index.json'), getJSON('odds-fb.json').catch(() => null)]).then(([d, o]) => {
  IDX = d; FODDS = o?.games ?? {};
  for (const c of d.comps) COMP[c.id] = c;
  if (!COMP[S.lg]) S.lg = d.comps[0]?.id;
  render();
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
// ev: [lado, tipo, parte, minuto]  tipo G/P/O = gol (normal, penalti, en propia), M penalti fallado o parado,
// Y amarilla, R roja; parte 3 = prórroga. r.pk > 0: los penaltis fallados del partido están revisados.
// En los partidos con prórroga las estadísticas son las de los 90 minutos, como en las apuestas.
function conv(r, comp) {
  const ev = r.ev ?? [], et = !!r.et;
  // ESPN pone 0 en todo (córners, faltas, tiros y posesión) cuando no tiene las estadísticas del partido: eso es
  // que faltan, no que fueran 0 (un partido sin faltas ni tiros no existe)
  const noSt = ['hs', 'as'].every(k => { const s = r[k] ?? {}; return !s.f && !s.sh && !s.pos; });
  const isG = e => 'GPO'.includes(e[1]), in90 = e => e[2] <= 2;
  const goalsOf = k => ev.filter(e => e[0] === k && isG(e));
  const ok = goalsOf('h').length === r.hg && goalsOf('a').length === r.ag; // minutos de los goles completos
  const side = k => {
    const s = r[k + 's'] ?? {}, mine = ev.filter(e => e[0] === k && in90(e)), ys = mine.filter(e => e[1] === 'Y'), pens = t => mine.filter(e => t.includes(e[1]));
    const v = key => noSt ? null : (et ? s[key + '90'] : s[key]) ?? null;
    return {
      g: et && ok ? goalsOf(k).filter(in90).length : k === 'h' ? r.hg : r.ag, g1: ok ? goalsOf(k).filter(e => e[2] === 1).length : null,
      c: v('c'), c1: noSt ? null : s.c1 ?? null, f: v('f'), f1: noSt ? null : s.f1 ?? null, sot: v('sot'), sot1: noSt ? null : s.sot1 ?? null, sh: v('sh'), sh1: noSt ? null : s.sh1 ?? null,
      y: ys.length, y1: ys.filter(e => e[2] === 1).length, rd: mine.filter(e => e[1] === 'R').length,
      // penaltis: pg goles de penalti; pa penaltis a favor (marcados o fallados)
      pg: ok ? pens('P').length : null, pg1: ok ? pens('P').filter(e => e[2] === 1).length : null,
      pa: ok && r.pk > 0 ? pens('PM').length : null, pa1: ok && r.pk > 0 ? pens('PM').filter(e => e[2] === 1).length : null,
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
  // línea: [id, titular, goles, asistencias, tiros, tiros a puerta, faltas, amarillas, rojas, minutos, faltas recibidas]
  // (faltas recibidas: null si ESPN no las da)
  L.info = p?.info ?? {};
  for (const [pid, i] of Object.entries(L.info)) if (!INFO[pid] || (!INFO[pid][1] && i[1])) INFO[pid] = i;
  for (const [mid, l] of Object.entries(p?.matches ?? {})) if (l) LINES[mid] = l;
  // plantilla oficial de cada equipo (todos los jugadores, hayan jugado o no)
  L.sq = p?.sq ?? {};
  for (const [tid, sq] of Object.entries(L.sq)) for (const [pid, name, num, pos, dob] of sq.l) SQP[pid] = [name, num, pos, dob, tid];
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
const pinfo = id => { const i = INFO[id], q = SQP[id]; return { id, name: q?.[0] || i?.[0] || '?', pos: q?.[2] || i?.[1] || '', num: q?.[1] || i?.[2] || '', t: q?.[4] || i?.[3] || '', dob: q?.[3] || '' }; };
function aggTeam(L, c, list) {
  const m = new Map();
  const get = id => { let o = m.get(id); if (!o) { o = { p: pinfo(id), pj: 0, tit: 0, min: 0, g: 0, as: 0, sh: 0, sot: 0, f: 0, fs: 0, y: 0, rd: 0 }; m.set(id, o); } return o; };
  for (const [id, i] of Object.entries(L.info)) if (i[3] === c) get(id);
  for (const x of list) {
    const ls = LINES[x.m.id]?.[x.home ? 'h' : 'a']; if (!ls) continue;
    for (const l of ls) { const o = get(l[0]); o.pj++; o.tit += l[1]; o.g += l[2]; o.as += l[3]; o.sh += l[4]; o.sot += l[5]; o.f += l[6]; o.fs += l[10] || 0; o.y += l[7]; o.rd += l[8]; o.min += l[9] || 0; }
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
  // penaltis: low = casi nunca pasan, así que «menos de 0,5» no se destaca
  { k: 'pg', n: 'Goles de penalti', low: 1, f: (x, p) => V(x.F, 'pg', p), th: [.5, 1.5], th2: [.5],
    note: 'Penaltis que marca el equipo en los 90 minutos. La tanda de penaltis de las eliminatorias no cuenta.' },
  { k: 'pt', n: 'Penaltis en el partido', tot: 1, low: 1, f: (x, p) => add(V(x.F, 'pa', p), V(x.A, 'pa', p)), th: [.5, 1.5], th2: [.5],
    det: (x, p) => { const a = add(V(x.F, 'pa', p), V(x.A, 'pa', p)), g = add(V(x.F, 'pg', p), V(x.A, 'pg', p)); return a ? `${plural(g, 'marcado')} y ${plural(a - g, 'fallado')}` : ''; },
    note: 'Penaltis pitados a cualquiera de los dos equipos en los 90 minutos, marcados o fallados. La tanda de penaltis de las eliminatorias no cuenta.' },
  { k: 'cf', n: 'Córners a favor', f: (x, p) => V(x.F, 'c', p), th: [3.5, 4.5, 5.5, 6.5], th2: [1.5, 2.5, 3.5] },
  { k: 'ca', n: 'Córners en contra', f: (x, p) => V(x.A, 'c', p), th: [3.5, 4.5, 5.5, 6.5], th2: [1.5, 2.5, 3.5] },
  { k: 'ct', n: 'Córners totales', tot: 1, f: (x, p) => add(V(x.F, 'c', p), V(x.A, 'c', p)), th: [7.5, 8.5, 9.5, 10.5, 11.5], th2: [3.5, 4.5, 5.5] },
  // córners ganados: en cada partido, si el equipo tuvo más córners que su rival, los mismos o menos (valor: la diferencia)
  { k: 'cw', n: 'Córners ganados', dif: 1, f: (x, p) => sub(V(x.F, 'c', p), V(x.A, 'c', p)),
    rows: [['w', 'Más córners que el rival', 'Más', v => v > 0, 'con más córners que su rival'], ['d', 'Los mismos córners', 'Igual', v => v === 0, 'con los mismos córners'], ['l', 'Menos córners que el rival', 'Menos', v => v < 0, 'con menos córners que su rival']],
    shown: (x, p) => `${V(x.F, 'c', p)}-${V(x.A, 'c', p)}` },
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
  { k: 'sh', n: 'Tiros', i: 4, th: [.5, 1.5, 2.5, 3.5] }, { k: 'f', n: 'Faltas cometidas', i: 6, th: [.5, 1.5, 2.5] },
  { k: 'fs', n: 'Faltas recibidas', i: 10, th: [.5, 1.5, 2.5] }, { k: 'y', n: 'Amarillas', i: 7, th: [.5] }];
// [clave, cabecera, nombre]
const PCOLS = [['pj', 'PJ', 'Partidos'], ['min', 'Min', 'Minutos'], ['g', 'Goles', 'Goles'], ['as', 'Asist.', 'Asistencias'], ['sh', 'Tiros', 'Tiros'], ['sot', 'A puerta', 'Tiros a puerta'],
  ['f', 'F. com.', 'Faltas cometidas'], ['fs', 'F. rec.', 'Faltas recibidas'], ['y', 'Amar.', 'Amarillas']];
const POS = { POR: 'Portero', DEF: 'Defensa', MED: 'Centrocampista', DEL: 'Delantero' };

/* ---------- Estado ---------- */
const KEY = 'golmetria-espn-v1';
const S = { lg: 'esp.1', lc: {}, ab: {}, t: {}, cs: {}, rs: {}, cj: {}, cv: {}, cl: {}, cn: {}, cu: {}, n: 10, scope: 'all', venue: 'all', show: ['gf', 'ga', 'pg', 'pt', 'ct', 'cw', 'cf', 'yf', 'sf', 'ff'], per: {}, open: null,
  tn: 10, tv: 'all', tm: 'ct', ts: 'min', pn: 0, pt: '', pp: '', ps: 'g', plim: 30, pl: null, dk: 'sot', dx: null,
  sqt: 0, xp: null, dn: 10, dv: 'pct', ds: 'all', coAll: false, lrow: '*', at: 'st', hid: [],
  slip: [], bm: 'c', bk: 0, bs: 10, bn: 10, bv: 'all', bt: 'main', bpm: 'g', bpx: false, bx: 'm', gl: [], gds: [], gg: [], gn: 10, gp: 90, gt: 'all', gou: 'all', gst: [], gpe: 'all', gav: 'all', gx: [], gord: [], gsig: '' };
try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); if (o && typeof o === 'object') Object.assign(S, o); } catch (e) { /* sin localStorage */ }
for (const k of ['lc', 'ab', 't', 'cs', 'rs', 'cj', 'cv', 'cl', 'cn', 'per', 'cu']) if (!S[k] || typeof S[k] !== 'object' || Array.isArray(S[k])) S[k] = {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...S, pl: null, open: null, xp: null })); } catch (e) { /* nada */ } };
S.open = null; S.pl = null; S.xp = null;
if (![5, 10, 0].includes(S.dn)) S.dn = 10;
if (!['*', 'co'].includes(S.lrow)) S.lrow = '*';
if (!['st', 'pl'].includes(S.at)) S.at = 'st';
// «Entre ellos» (solo los enfrentamientos directos) está quitado por ahora: hay pocos partidos entre dos
// equipos para sacar porcentajes. El código sigue (S.scope 'h2h'); para volver a ponerlo basta con
// devolver su selector a Analizar y quitar esta línea.
S.scope = 'all';
if (!Array.isArray(S.hid)) S.hid = []; // estadísticas destacadas que se han quitado a mano
// boleto de Apuestas: [{ lg, h, a, m (mercado), o (opción), q (cuota escrita a mano, opcional) }]
if (!Array.isArray(S.slip)) S.slip = [];
S.slip = S.slip.filter(b => b && typeof b === 'object' && ['lg', 'h', 'a', 'm', 'o'].every(k => typeof b[k] === 'string')).slice(0, 40);
if (!['c', 's', 'm'].includes(S.bm)) S.bm = 'c';
if (!Number.isInteger(S.bk)) S.bk = 0;
if (![5, 10, 0].includes(S.bn)) S.bn = 10;
if (!['all', 'split'].includes(S.bv)) S.bv = 'all';
if (!['g', 'as', 'sot', 'sh', 'f', 'fs', 'y'].includes(S.bpm)) S.bpm = 'g';
S.bpx = S.bpx === true;
// generador
if (!['m', 'g'].includes(S.bx)) S.bx = 'm';
if (![3, 5, 10, 15, 20].includes(S.gn)) S.gn = 10;
if (![60, 70, 80, 90, 100].includes(S.gp)) S.gp = 90;
delete S.gc; // «Revisar con el cálculo» ya no existe
if (!['all', 'p', 't'].includes(S.gt)) S.gt = 'all';
if (!['all', 'o', 'u'].includes(S.gou)) S.gou = 'all';
if (!['all', 'ft', 'per'].includes(S.gpe)) S.gpe = 'all';
if (!['all', 'ok'].includes(S.gav)) S.gav = 'all';
if (!Array.isArray(S.gst)) S.gst = [];
for (const k of ['gl', 'gds', 'gg', 'gx', 'gord']) if (!Array.isArray(S[k])) S[k] = [];
if (typeof S.gsig !== 'string') S.gsig = '';
// estadísticas nuevas: se enseñan una vez a quien ya tenía elegidas las suyas
if (!Array.isArray(S.nw)) S.nw = [];
for (const k of ['cw', 'pg', 'pt']) if (!S.nw.includes(k)) { if (Array.isArray(S.show) && !S.show.includes(k)) S.show.push(k); S.nw.push(k); }
S.coAll = S.coAll === true;
// Al abrir la web (o pestaña nueva) Analizar empieza en el próximo partido de cada competición;
// los equipos que se elijan se mantienen mientras dure la visita (también al recargar).
try { if (!sessionStorage.getItem(KEY)) { S.ab = {}; sessionStorage.setItem(KEY, '1'); } } catch (e) { /* sin sessionStorage */ }
// pareja de inicio: el próximo partido de la competición (si ya ha pasado la jornada, el que sigue)
function defPair(L) {
  const ok = c => L.teams.some(t => t.id === c), now = Date.now() - 2 * 36e5;
  const n = L.next.find(x => ok(x.h) && ok(x.a) && x.dt >= now) ?? L.next.find(x => ok(x.h) && ok(x.a)); if (n) return [n.h, n.a];
  const g = L.groups[0]?.rows.filter(r => ok(r.T.id)) ?? []; if (g.length >= 2) return [g[0].T.id, g[1].T.id];
  const m = L.ms.find(x => ok(x.h) && ok(x.a)); if (m) return [m.h, m.a];
  return L.teams.slice(0, 2).map(t => t.id);
}
let CARRY = null; // equipo que se estaba mirando (sección Equipos) al cambiar de competición
function fix(L) {
  const ok = c => !!c && (L.teams.some(t => t.id === c) || !!L.tm[c]);
  if (CARRY && CARRY.to === L.id) {
    const inn = c => L.teams.some(t => t.id === c);
    if (inn(CARRY.t)) S.t[L.id] = CARRY.t;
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
  ticket: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/></svg>',
  swap: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h15l-4-4M20 16H5l4 4"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  pct: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 19L19 5"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/></svg>',
  sun: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>',
  moon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
  bars: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 20V12M12 20V5M19 20v-9M3 20h18"/></svg>',
  cal: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  shirt: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 3 3 6l2 5 2.2-1V21h9.6V10l2.2 1 2-5-5.5-3c-.6 1.6-1.9 2.4-3.5 2.4S9.1 4.6 8.5 3z"/></svg>',
  cmp: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 20V11M12 20V4M19 20v-6"/></svg>',
};
const arrowI = d => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const TT = id => T[id] ?? { id, n: '?', s: '?', ab: '?', c1: '#55625a', c2: '#ffffff', tx: '#fff', logo: '' };
const badge = (t, s = 40) => `<span class="bdg" style="width:${s}px;height:${s}px;background:${t.c1};border-color:${t.c2};color:${t.tx};font-size:${Math.max(8, Math.round(s * (t.ab.length > 3 ? .25 : .32)))}px" aria-hidden="true">${esc(t.ab)}${t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy" onload="this.classList.add('ok')" onerror="this.remove()">` : ''}</span>`;
// Cada jugador se dibuja como su camiseta vista por detrás, con los colores del equipo, el apellido y el dorsal.
// apellido para la espalda: sin el nombre de pila; si es muy largo, la última palabra
const backName = n => { const w = String(n || '').trim().split(/\s+/); let x = w.length > 1 ? w.slice(1).join(' ') : w[0] || ''; if (x.length > 13 && w.length > 2) x = w[w.length - 1]; return x.toUpperCase(); };
const shirt = (t, num, name) => {
  const nm = name ? backName(name) : '', n = String(num || '');
  return `<svg class="shirt" viewBox="0 0 100 100" aria-hidden="true"><path d="M33 9Q50 15 67 9L86 16 99 38 86 46 81 41V95Q50 98 19 95V41L14 46 1 38 14 16Z" fill="${t.c1}" stroke="${t.c2}" stroke-width="2.5" stroke-linejoin="round"/>`
    + `<path d="M33 9Q50 15 67 9M99 38 86 46M1 38 14 46" fill="none" stroke="${t.c2}" stroke-width="4.5" stroke-linecap="round"/>`
    + (nm ? `<text x="50" y="${n ? 33 : 56}" text-anchor="middle" font-size="${nm.length > 10 ? 10 : nm.length > 7 ? 12 : 13.5}" font-weight="700" letter-spacing=".6" fill="${t.tx}"${nm.length > 11 ? ' textLength="58" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(nm)}</text>` : '')
    + (n ? `<text x="50" y="${nm ? 81 : 74}" text-anchor="middle" font-size="${n.length > 2 ? 30 : 42}" font-weight="700" fill="${t.tx}">${esc(n)}</text>` : '') + '</svg>';
};
// cls: '' (casilla de la plantilla, con apellido), 'r' (ficha) o 'xs' (ranking): estas dos solo con el dorsal
const pav = (id, t, num, cls = '', name = '') => `<span class="pav${cls ? ' ' + cls : ''}" style="--c1:${t.c1}" aria-hidden="true">${shirt(t, num, cls ? '' : name)}</span>`;
const age = dob => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(dob || ''); if (!m) return null; const n = new Date(); let a = n.getFullYear() - +m[1]; if (n.getMonth() + 1 < +m[2] || (n.getMonth() + 1 === +m[2] && n.getDate() < +m[3])) a--; return a; };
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

// filas de una tarjeta: [id, texto, texto corto, prueba, «con ...»]; las normales son líneas «Más de X»
const rowsOf = (m, th, und) => m.rows ?? th.map(x => und ? [x, `Menos de ${f1(x)}`, `Menos ${f1(x)}`, v => v < x, `con menos de ${f1(x)}`]
  : [x, `Más de ${f1(x)}`, `+${f1(x)}`, v => v > x, `con más de ${f1(x)}`]);
const signed = v => { const t = Number.isInteger(v) ? String(Math.abs(v)) : f1(Math.abs(v)); return v > 0 ? '+' + t : v < 0 ? '−' + t : '0'; };
// win: partidos de esta tarjeta ({ n: 5, 10 o 0, h: entre ellos }), elegidos en la propia tarjeta (Analizar)
const halfOf = (m, sides) => sides.some(s => s.l.some(x => m.f(x, '1') != null));
const perOf = (m, sides, pk) => halfOf(m, sides) ? S.per[pk] || 'ft' : 'ft';
function statCard(L, m, sides, ctx, h, multi, win) {
  const pk = ctx + m.k;
  const hasHalf = halfOf(m, sides);
  // und: la tarjeta cuenta «menos de X» en vez de «más de X» (se elige en la propia tarjeta)
  const und = !m.dif && S.cu[pk] === 1, p = perOf(m, sides, pk), R = rowsOf(m, p === 'ft' ? m.th : m.th2, und);
  // abierta desde «Analizar» del generador: también la línea de la apuesta, si la tarjeta no la tiene
  const G = GX && GX.pk === pk && GX.p === p && GX.ab === sides.map(s => s.T.id).join('|') ? GX : null;
  if (G?.x != null && !m.dif && !R.some(r => r[0] === G.x)) { R.push(rowsOf(m, [G.x], und)[0]); R.sort((a, b) => a[0] - b[0]); }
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
  let top;
  if (m.dif) {
    // córners ganados: porcentaje de partidos con más córners que el rival
    const c = sides.map((_, i) => R.map(r => cnt2(i, r)));
    if (sides.length === 2) {
      const [a, b] = c.map(x => x[0].pc), t = a + b;
      top = `<div class="avg"><span><i class="dot" style="background:var(--a)"></i><b class="num">${c[0][0].n ? a + '%' : '—'}</b></span><div class="split" aria-hidden="true"><i class="s1" style="flex:${t ? a : 1}"></i><i class="s2" style="flex:${t ? b : 1}"></i></div><span><b class="num">${c[1][0].n ? b + '%' : '—'}</b><i class="dot" style="background:var(--b)"></i></span></div>
      <p class="sent">${c[0][0].n && c[1][0].n ? `Más córners que el rival: <b>${esc(sides[0].T.n)}</b> en ${c[0][0].k} de ${plural(c[0][0].n, 'partido')} y <b>${esc(sides[1].T.n)}</b> en ${c[1][0].k} de ${c[1][0].n}.` : 'Sin partidos suficientes para comparar.'}</p>`;
    } else {
      const [w, d, l] = c[0];
      top = `<div class="avg"><span><b class="num">${w.n ? w.pc + '%' : '—'}</b> <span class="mut">con más córners</span></span><span></span><span class="mut">Diferencia media: <b>${w.n ? signed(av[0]) : '—'}</b></span></div>
      <p class="sent">${w.n ? `<b>${esc(sides[0].T.n)}</b> tiene más córners que su rival en ${w.k} de ${plural(w.n, 'partido')}, los mismos en ${d.k} y menos en ${l.k}.` : 'Sin partidos con este dato.'}</p>`;
    }
  } else if (sides.length === 2) {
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
  const missN = sides.reduce((a, s, i) => a + s.l.length - vals[i].length, 0);
  const miss = missN ? `<p class="mut miss">No hay este dato${p === 'ft' ? '' : ' por partes'} en ${plural(missN, 'partido')}: se cuentan solo los que lo tienen.</p>` : '';
  let body;
  if (mode === 'pct') {
    const rows = R.map(r => `<tr><th scope="row">${esc(r[1])}</th>${sides.map((s, i) => {
      const { n, k, pc } = cnt2(i, r);
      return `<td><button type="button" class="cell${pc >= 70 ? ' hi' : ''}" style="--p:${Math.max(pc, 3)}%" data-o="${pk}|${r[0]}" aria-label="${esc(`${s.T.n}, ${r[1].toLowerCase()}: ${k} de ${n} partidos. Ver gráfica`)}" ${n ? '' : 'disabled'}>${n ? pc + '%' : '—'}<small>${k}/${n}</small></button></td>`;
    }).join('')}</tr>`).join('');
    body = `<table class="thr${m.dif ? ' wide' : ''}"><thead><tr><td></td>${sides.map(s => `<th scope="col"><span class="tn">${badge(s.T, 22)}${esc(s.T.ab)}</span></th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    ${miss}<p class="mut hint">Pulsa un porcentaje para ver su gráfica partido a partido.</p>`;
  } else {
    // fila elegida; si no hay, la primera (córners ganados) o la línea más cercana a la media
    const mu = avg(av.filter((_, i) => vals[i].length));
    const r = R.find(o => String(o[0]) === String(S.cl[pk])) ?? (m.dif ? R[0] : R.reduce((b, o) => Math.abs(o[0] - mu) < Math.abs(b[0] - mu) ? o : b, R[0]));
    const chips = `<div class="lines" role="group" aria-label="${m.dif ? 'Ver partidos' : 'Línea'}">${R.map(o => `<button type="button" class="lc" data-cl="${pk}" data-v="${o[0]}" aria-pressed="${o === r}" aria-label="${esc(`${o[1]}: ${sides.map((s, i) => { const c = cnt2(i, o); return `${s.T.n} ${c.n ? c.pc + '%' : 'sin datos'}`; }).join(', ')}`)}"><b>${esc(o[2])}</b><span>${sides.map((s, i) => { const c = cnt2(i, o); return `<i style="color:${s.col}">${c.n ? c.pc + '%' : '—'}</i>`; }).join('')}</span></button>`).join('')}</div>`;
    const charts = sides.map((s, i) => {
      const list = [...vals[i]].reverse(), { n, k, pc } = cnt2(i, r);
      if (!n) return `<div class="ch1"><div class="chh"><span class="tn">${badge(s.T, 22)}<b>${esc(s.T.n)}</b></span></div><p class="empty">Sin partidos con este dato.</p></div>`;
      const items = list.map(({ x: xx, v }) => {
        const O = TT(xx.opp), hn = TT(xx.m.h).n, an = TT(xx.m.a).n, dt = xx.m.dt, nt = scNote(xx.m), sv = m.shown ? m.shown(xx, p) : v;
        return { v, lab: m.dif ? signed(v) : v, ok: r[3](v), code: h ? `${String(dt.getMonth() + 1).padStart(2, '0')}/${String(dt.getFullYear()).slice(2)}` : O.ab, c1: O.c1, c2: O.c2, logo: O.logo,
          aria: `${fd(xx.m)}, ${xx.home ? 'en casa' : 'fuera'} contra ${O.n}: ${m.dif ? `córners ${sv}` : v}`,
          tip: `<b>${esc(fd(xx.m))}</b> · ${esc(cshort(xx.m))}${isCur(xx.m) ? '' : ' · temp. ' + ssl(xx.m)}<br>${esc(hn)} ${sc90(xx.m)} ${esc(an)}${nt ? `<br><small>${esc(nt)}</small>` : ''}<br>${m.dif ? `Córners (${esc(s.T.ab)}-${esc(O.ab)}): <b>${esc(sv)}</b>` : `${esc(m.n)}: <b>${v}</b>${m.det && v ? ` <small>(${esc(m.det(xx, p))})</small>` : ''}`}`,
          row: [fd(xx.m), `${hn} ${sc90(xx.m)} ${an}${multi ? ' · ' + cshort(xx.m) : ''}`, sv] };
      });
      PEND.push({ items, x: m.dif ? 0 : r[0], dif: !!m.dif, col: s.col, label: `${s.T.n}: ${m.n} por partido, ${r[4]} en ${k} de ${n}` });
      return `<div class="ch1"><div class="chh"><span class="tn">${badge(s.T, 22)}<b>${esc(s.T.n)}</b></span><span class="chp"><b style="color:${s.col}">${pc}%</b> <span class="mut">· ${k} de ${n} ${esc(r[4])}</span></span></div>
       <div class="chart" data-c="${PEND.length - 1}"></div>
       <details class="rows"><summary>Ver datos de cada partido</summary><div class="scroll"><table class="tbl"><thead><tr><th>Fecha</th><th class="l">Partido</th><th>${m.dif ? 'Córners' : esc(m.n)}</th></tr></thead><tbody>${[...items].reverse().map(it => `<tr><td>${esc(it.row[0])}</td><td class="l">${esc(it.row[1])}</td><td>${esc(it.row[2])}${it.ok ? ' ✓' : ''}</td></tr>`).join('')}</tbody></table></div></details></div>`;
    }).join('');
    const sw = `<i style="background:${sides.length > 1 ? 'linear-gradient(90deg,var(--a) 50%,var(--b) 50%)' : sides[0].col}"></i>`;
    body = `${chips}${charts}
    <div class="lgd">${m.dif ? `<span>${sw}${esc(r[1])}</span><span><i style="background:var(--sub)"></i>El resto</span>` : `<span>${sw}${und ? 'Por debajo de la línea' : 'Supera la línea'}</span><span><i style="background:var(--sub)"></i>${und ? 'La supera' : 'No la supera'}</span><span><i class="dash"></i>Línea ${f1(r[0])}</span>`}</div>
    ${miss}<p class="mut hint">${m.dif ? 'Cada barra es la diferencia de córners con el rival: hacia arriba, más córners; hacia abajo, menos. Pulsa una barra para ver el partido.' : 'Pulsa otra línea para ver su porcentaje, o una barra para ver el partido.'} Del partido más antiguo (izquierda) al más reciente.</p>`;
  }
  const wseg = win ? seg(pk, [[5, 'Últ. 5'], [10, 'Últ. 10'], [0, win.h ? 'Todos' : 'Temp.']], win.n, `Partidos de ${m.n}`, 'cn') : '';
  const useg = m.dif ? '' : seg(pk, [[0, 'Más de'], [1, 'Menos de']], und ? 1 : 0, `Contar ${m.n} por encima o por debajo de la línea`, 'cu');
  return `<article class="card stat${win?.hot ? ' hot' : ''}" id="st-${pk}"><div class="hd"><h3>${esc(m.n)}${win?.hot ? '<span class="htag">Destacada</span>' : ''}</h3>${tabs}</div>
  <div class="pseg">${hasHalf ? seg(pk, [['ft', 'Partido'], ['1', '1ª parte'], ['2', '2ª parte']], p, 'Periodo de ' + m.n, 'per') : ''}${wseg}${useg}</div>
  ${hasHalf ? '' : '<p class="mut nohalf">Este dato no está por partes en estos partidos.</p>'}${gnote}${top}${m.note ? `<p class="mut snote">${esc(m.note)}</p>` : ''}${body}</article>`;
}

/* ---------- Lo más destacado (Analizar) ---------- */
// Un patrón es una línea («más de X» o «menos de X») que se cumple en al menos el 70% de los partidos elegidos
// y al menos 15 puntos más que lo normal en la competición (el porcentaje de todos sus equipos esta temporada).
// De cada estadística se queda la línea que más destaca (porcentaje más diferencia con lo normal).
// En las del partido (goles, córners… de los dos equipos) cuentan los partidos de los dos equipos juntos y
// cada uno tiene que llegar al 60%; en las demás, cada equipo por su lado. Hacen falta 4 partidos con el dato.
const HOT = 70, HOT1 = 60, LIFT = 15, BV = {};
function baseRate(L, m, p, r, under) {
  const vs = BV[`${L.id}|${m.k}|${p}`] ??= (L.cur.length >= 60 ? L.cur : L.ms.slice(0, 400))
    .flatMap(x => [per(x, x.h), per(x, x.a)]).map(x => m.f(x, p)).filter(v => v != null);
  return vs.length >= 30 ? pct(vs.filter(v => r[3](v) !== under).length, vs.length) : null;
}
function hotPats(L, m, sides, p) {
  const R = rowsOf(m, p === 'ft' ? m.th : m.th2), vals = sides.map(s => s.l.map(x => m.f(x, p)).filter(v => v != null));
  const out = [];
  for (const g of m.tot && sides.length === 2 ? [[0, 1]] : sides.map((_, i) => [i])) {
    if (g.some(i => vals[i].length < 4)) continue;
    const at = (r, under) => {
      const per = g.map(i => { const n = vals[i].length, k = vals[i].filter(v => r[3](v) !== under).length; return { i, n, k, pc: pct(k, n) }; });
      const n = per.reduce((a, o) => a + o.n, 0), k = per.reduce((a, o) => a + o.k, 0);
      const pc = pct(k, n), base = baseRate(L, m, p, r, under);
      return { m, p, r, under, per, n, k, pc, base, lift: base == null ? 0 : pc - base };
    };
    const ok = o => o.pc >= HOT && o.per.every(q => q.pc >= HOT1) && (o.base == null ? o.pc >= 80 : o.lift >= LIFT);
    const cand = [...R.filter(r => r[0] !== 'd').map(r => at(r, false)), ...(m.dif || m.low ? [] : R.map(r => at(r, true)))].filter(ok);
    const best = cand.reduce((b, o) => !b || o.pc + o.lift > b.pc + b.lift ? o : b, null);
    if (best) out.push(best);
  }
  return out;
}
const hotLine = o => o.under ? `Menos de ${f1(o.r[0])}` : o.r[1];
function hotCard(L, list, sides) {
  const head = `<div class="hd"><div><h2>Lo más destacado</h2><p class="mut">${list.length
    ? `Lo que más se repite en los partidos de los dos equipos (70% o más) y se sale de lo normal en ${esc(L.short)}, de mayor a menor porcentaje. Pulsa uno para ver su gráfica.`
    : `Ninguna estadística se repite en el 70% de los partidos elegidos más de lo normal en ${esc(L.short)}. Prueba con otros partidos (últimos 5, 10 o temporada).`}</p></div></div>`;
  if (!list.length) return `<article class="card hotc">${head}</article>`;
  return `<article class="card hotc">${head}<ol class="hl">${list.map((o, j) => {
    const one = o.per.length === 1, T = one ? sides[o.per[0].i].T : null, line = hotLine(o), when = o.p === 'ft' ? '' : ` · ${o.p}ª parte`;
    const who = one ? T.n : 'los dos equipos', col = one ? sides[o.per[0].i].col : 'linear-gradient(90deg,var(--a),var(--b))';
    return `<li><button type="button" class="hli" data-hl="${o.m.k}|${o.r[0]}|${o.under ? 1 : 0}" aria-label="${esc(`${o.m.n}${when}, ${who}: ${line.toLowerCase()} en el ${o.pc}% de los partidos, ${o.k} de ${o.n}${o.base == null ? '' : `; lo normal es un ${o.base}%`}. Ver gráfica`)}">
      <span class="hlr">${j + 1}</span>
      <span class="hlt"><b>${esc(o.m.n)}${when ? `<small>${esc(when)}</small>` : ''}</b><span class="tn">${one ? badge(T, 18) : sides.map(s => badge(s.T, 18)).join('')}${esc(one ? T.ab : 'Los dos')} · ${esc(line)}</span></span>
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
  // con diferencias (córners ganados) el cero va en medio: barras hacia arriba (más) o hacia abajo (menos)
  const vs = sp.items.map(i => i.v), hi = Math.max(sp.dif ? 1 : sp.x + 1, ...vs) * 1.1, lo = sp.dif ? Math.min(0, ...vs) * 1.1 : 0;
  const lh = lo < 0 ? 16 : 0, yy = v => top + (ph - lh) * (hi - v) / (hi - lo), y0 = yy(0); // lh: sitio para el número bajo las barras negativas
  let s = `<svg width="${W2}" height="${H}" viewBox="0 0 ${W2} ${H}" role="img" aria-label="${esc(sp.label)}">`;
  sp.items.forEach((it, i) => {
    const cx = pad + slot * (i + .5), bh = Math.abs(yy(it.v) - y0), yb = it.v >= 0 ? y0 - bh : y0, fill = it.ok ? sp.col : 'var(--sub)';
    s += `<g class="bar" tabindex="0" data-i="${i}" role="img" aria-label="${esc(it.aria)}"><rect class="hit" x="${cx - slot / 2 + 1}" y="2" width="${slot - 2}" height="${H - 4}" rx="6"/>`;
    if (bh > 0 && it.v > 0) s += `<path d="${barPath(cx - bw / 2, yb, bw, bh, Math.min(4, bh))}" fill="${fill}"/>`;
    else if (bh > 0) s += `<path d="${barDown(cx - bw / 2, yb, bw, bh, Math.min(4, bh))}" fill="${fill}"/>`;
    else if (sp.dif) s += `<rect x="${cx - bw / 2}" y="${y0 - 1.5}" width="${bw}" height="3" rx="1.5" fill="${fill}"/>`;
    if (slot >= 16) s += `<text class="bv" x="${cx}" y="${it.v < 0 ? yb + bh + 13 : yb - 6}">${it.lab ?? it.v}</text>`;
    // escudo del rival (si no carga, un círculo con sus colores)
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
function nextStrip(L, what = 'analizarlo') {
  const l = L.next.slice(0, 12); if (!l.length) return '';
  const [ca, cb] = S.ab[L.id];
  return `<p class="nxl">Próximos partidos · pulsa uno para ${what}</p><div class="nx" role="group" aria-label="Próximos partidos">${l.map(n => {
    const H = TT(n.h), A = TT(n.a);
    return `<button type="button" class="nxi" data-nx="${esc(n.h)}|${esc(n.a)}" aria-pressed="${n.h === ca && n.a === cb}" aria-label="${esc(`${H.n} contra ${A.n}, ${ndt(n)}`)}"><small>${esc(ndt(n))}${n.r && L.type !== 'league' ? ' · ' + esc(roundName(n.r)) : ''}</small><span>${badge(H, 22)}${esc(H.ab)}<i>-</i>${esc(A.ab)}${badge(A, 22)}</span></button>`;
  }).join('')}</div>`;
}
function nextCard(L, max = 10) {
  if (!L.next.length) return '';
  return `<article class="card"><div class="hd"><div><h2>Próximos partidos</h2><p class="mut">Pulsa «Analizar» para ver las estadísticas de los dos equipos y de sus jugadores.</p></div></div>
  <ol class="ml nl">${L.next.slice(0, max).map(n => `<li><span class="d">${esc(ndt(n).replace(' · ', ', '))}${n.r && L.type !== 'league' ? '<br>' + esc(roundName(n.r)) : ''}</span><span class="tn" style="flex-wrap:wrap;gap:4px 8px">${badge(TT(n.h), 22)}${esc(TT(n.h).n)} <span class="mut">-</span> ${esc(TT(n.a).n)} ${badge(TT(n.a), 22)}</span><button type="button" class="more sm" data-nxc="${esc(n.h)}|${esc(n.a)}">Analizar</button></li>`).join('')}</ol></article>`;
}

/* ---------- Analizar: estadísticas de los dos equipos y sus jugadores ---------- */
function vCompare(L) {
  if (L.teams.length < 2 || S.ab[L.id].length < 2) { app.innerHTML = `<section class="green"><div class="wrap">${eyebrow(L)}<h1>Analizar</h1></div></section><div class="wrap sec"><p class="empty">Todavía no hay equipos en esta competición.</p></div>`; return; }
  const sc = scopeOf(L), multi = sc === 'all', [ca, cb] = S.ab[L.id], A = TT(ca), B = TT(cb), h = S.scope === 'h2h';
  const first = multi ? Object.values(C).reduce((a, x) => Math.min(a, x.first), L.first) : L.first;
  // partidos de cada equipo para n = 5, 10 o 0 (temporada o todos los enfrentamientos)
  const LS = {}, lists = n => LS[n] ??= h
    ? (() => { let hh = h2h(L, ca, cb, sc); if (S.venue === 'split') hh = hh.filter(x => x.home); if (n) hh = hh.slice(0, n); return [hh, hh.map(x => per(x.m, cb))]; })()
    : [pick(L, ca, n, S.venue === 'split' ? 'home' : 'all', sc), pick(L, cb, n, S.venue === 'split' ? 'away' : 'all', sc)];
  const [la, lb] = lists(S.n);
  const where = multi ? 'de todas las competiciones' : `de ${L.short}`;
  const win = h ? `${S.n ? `Últimos ${S.n} enfrentamientos` : `Todos los enfrentamientos desde la temporada ${stxt(L, first)}`}${multi ? ' en cualquier competición' : ` en ${L.short}`}${S.venue === 'split' ? ` en casa de ${A.n}` : ''} · ${plural(la.length, 'partido')}`
    : `${S.n ? `Últimos ${S.n} partidos ${where} de cada equipo` : `Esta temporada, partidos ${where}`}${S.venue === 'split' ? ` · ${A.n} en casa, ${B.n} fuera` : ''}`;
  const et = [...la, ...lb].some(x => x.m.et);
  const sideH = (t, l, r) => { const c = cnt(l); return `<div class="side${r ? ' r' : ''}">${badge(t, 54)}<div><b>${esc(t.n)}</b><small>${h ? '' : `${plural(l.length, 'partido')} · `}${c.V}V ${c.E}E ${c.D}D</small><div class="form" aria-label="Resultados, del más antiguo al más reciente">${[...l].reverse().map(x => rs(x.res)).join('')}</div></div></div>`; };
  const drows = DUEL.map(k => {
    const m = MK[k], va = la.map(x => m.f(x, 'ft')).filter(v => v != null), vb = lb.map(x => m.f(x, 'ft')).filter(v => v != null), a = avg(va), b = avg(vb), mx = Math.max(a, b) || 1;
    return `<div class="drow"><span class="dv va">${va.length ? f1(a) : '—'}</span><div class="dt ta" aria-hidden="true"><i style="width:${a / mx * 100}%"></i></div><span class="dl">${m.n}</span><div class="dt tb" aria-hidden="true"><i style="width:${b / mx * 100}%"></i></div><span class="dv vb">${vb.length ? f1(b) : '—'}</span></div>`;
  }).join('');
  // partidos de cada tarjeta (puede mirar otros, últimos 5, 10 o temporada, sin cambiar las demás).
  // Lo más destacado se calcula con los partidos de arriba y el partido completo, para que cambiar una tarjeta
  // no la mueva de sitio.
  const CS = {}, hot = [], gen = [{ T: A, l: la, col: 'var(--a)' }, { T: B, l: lb, col: 'var(--b)' }];
  for (const m of MET) {
    const n = [5, 10, 0].includes(S.cn['c' + m.k]) ? S.cn['c' + m.k] : S.n, [xa, xb] = lists(n);
    CS[m.k] = { n, sides: [{ T: A, l: xa, col: 'var(--a)' }, { T: B, l: xb, col: 'var(--b)' }] };
    hot.push(...hotPats(L, m, gen, 'ft'));
  }
  // los 8 que más destacan; sus tarjetas salen primero, en ese orden, y llevan la etiqueta «Destacada»
  hot.sort((x, y) => y.pc - x.pc || y.lift - x.lift || y.n - x.n).splice(8);
  const HOTK = {}; hot.forEach((o, i) => { HOTK[o.m.k] ??= i + 1; });
  const shown = k => (S.show.includes(k) || !!HOTK[k]) && !S.hid.includes(k);
  // dos pestañas: estadísticas de los equipos o sus jugadores
  const at = S.at === 'pl' ? 'pl' : 'st', pn = [5, 10, 0].includes(S.dn) ? S.dn : 10;
  const atabs = `<div class="atabs" role="group" aria-label="Qué analizar">${[['st', ICON.bars, 'Estadísticas', 'De los dos equipos'], ['pl', ICON.shirt, 'Jugadores', 'Sus patrones y fichas']].map(([v, ic, t, x]) => `<button type="button" data-at="${v}" aria-pressed="${at === v}">${ic}<span><b>${t}</b><small>${x}</small></span></button>`).join('')}</div>`;
  const phead = `${eyebrow(L)}
    <h1>${esc(A.n)} <span class="vs">vs</span> ${esc(B.n)}</h1>
    ${nextStrip(L)}
    <div class="pick"><label class="fld"><span>Equipo A</span><select id="selA">${tOpts(L, ca)}</select></label>
     <button type="button" class="ic" id="swap" aria-label="Intercambiar equipos">${ICON.swap}</button>
     <label class="fld"><span>Equipo B</span><select id="selB">${tOpts(L, cb)}</select></label></div>
    <a class="tobet" href="#apuestas">${ICON.ticket}Calcular las cuotas de este partido</a>${atabs}`;
  if (at === 'pl') {
    app.innerHTML = `<section class="green"><div class="wrap">${phead}
    <div class="ctrls"><div class="seg" role="group" aria-label="Partidos de cada jugador">${[[5, 'Últimos 5'], [10, 'Últimos 10'], [0, 'Temporada']].map(([v, t]) => `<button type="button" data-dn="${v}" aria-pressed="${v === pn}">${t}</button>`).join('')}</div></div>
    <p class="atn">Partidos que ha jugado cada jugador esta temporada${multi ? ', en todas sus competiciones' : ` en ${esc(L.short)} y las demás competiciones de la web`}.</p>
  </div></section>
  <section class="wrap sec">${destCard(L, [A, B], pn)}${squadCard(L, [A, B], 'c')}</section>`;
    $('#selA').value = ca; $('#selB').value = cb;
    return;
  }
  app.innerHTML = `<section class="green"><div class="wrap">${phead}
    <div class="ctrls">${seg('n', [[5, 'Últimos 5'], [10, 'Últimos 10'], [0, h ? 'Todos' : 'Temporada']], S.n, 'Partidos')}
     ${seg('venue', [['all', 'Casa y fuera'], ['split', h ? `En casa de ${esc(A.ab)}` : `${esc(A.ab)} en casa · ${esc(B.ab)} fuera`]], S.venue, 'Campo')}
     ${segCs(L)}</div>
    <div class="card"><div class="dh">${sideH(A, la, 0)}${sideH(B, lb, 1)}</div>
     ${(h && !la.length) ? `<p class="empty">${esc(A.n)} y ${esc(B.n)} no se han enfrentado ${multi ? 'en ninguna competición' : `en ${esc(L.short)}`} desde la temporada ${stxt(L, first)}.</p>` : drows}
     <p class="mut foot">Media por partido · ${esc(win)}${et ? '. En los partidos con prórroga solo cuentan los 90 minutos' : ''}</p></div>
  </div></section>
  <section class="wrap sec">${hotCard(L, hot, [{ T: A, col: 'var(--a)' }, { T: B, col: 'var(--b)' }])}${results(L, A, B, la, lb, h, multi, first)}
   <div><h2>Estadísticas</h2><p class="mut" style="margin:4px 0 10px">Las destacadas de este partido (con punto verde) salen siempre las primeras. Con los botones eliges qué más quieres ver o quitas las que no te interesan; en cada una puedes cambiar los partidos (últimos 5, 10 o temporada) sin que cambien las demás.</p>
   <div class="chips" role="group" aria-label="Estadísticas a mostrar">${MET.map(m => `<button type="button" class="chip${HOTK[m.k] ? ' hot' : ''}" data-show="${m.k}" aria-pressed="${shown(m.k)}"${HOTK[m.k] ? ` aria-description="Destacada en este partido"` : ''}>${m.n}</button>`).join('')}</div></div>
   <div class="grid sgrid">${MET.filter(m => shown(m.k)).sort((x, y) => (HOTK[x.k] ?? 99) - (HOTK[y.k] ?? 99))
     .map(m => statCard(L, m, CS[m.k].sides, 'c', h, multi, { n: CS[m.k].n, h, hot: !!HOTK[m.k] })).join('') || '<p class="empty">Elige al menos una estadística.</p>'}</div>
   <button type="button" class="more ato" data-at="pl">${ICON.shirt}Ver los jugadores de los dos equipos</button></section>`;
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
    return `<article class="card" id="an-res"><div class="hd"><div><h2>Enfrentamientos directos</h2><p class="mut">Partidos ${comps} desde la temporada ${stxt(L, first)}, vistos desde ${esc(A.n)}</p></div></div>
    ${t ? `${bar([['A', c.V, 'Gana ' + A.n], ['E', c.E, 'Empates'], ['B', c.D, 'Gana ' + B.n]], t)}
    <div class="lgd" style="margin-top:8px"><span><i style="background:var(--a)"></i>${esc(A.n)} ${c.V}</span><span><i style="background:var(--draw)"></i>Empates ${c.E}</span><span><i style="background:var(--b)"></i>${esc(B.n)} ${c.D}</span></div>
    ${figs}<h3 style="margin-top:16px">Partidos</h3><ol class="ml">${la.map(mrow(multi)).join('')}</ol>`
      : `<p class="empty">No hay enfrentamientos ${comps} entre estos equipos desde la temporada ${stxt(L, first)}.</p>`}</article>`;
  }
  const row = (t, l) => { const c = cnt(l), n = l.length || 1; return `<div class="rrow"><span class="tn">${badge(t, 28)}<b>${esc(t.n)}</b></span>${bar([['V', c.V, 'Victorias'], ['E', c.E, 'Empates'], ['D', c.D, 'Derrotas']], n)}</div>`; };
  return `<article class="card" id="an-res"><div class="hd"><div><h2>Resultados</h2><p class="mut">Victorias (V), empates (E) y derrotas (D) en los partidos elegidos</p></div></div>
  ${row(A, la)}${row(B, lb)}${figs}
  <details><summary>Ver los partidos de ${esc(A.n)}</summary><ol class="ml">${la.map(mrow(multi)).join('')}</ol></details>
  <details><summary>Ver los partidos de ${esc(B.n)}</summary><ol class="ml">${lb.map(mrow(multi)).join('')}</ol></details></article>`;
}

/* ---------- Jugadores: plantilla con fotos y ficha que se abre al pulsar ---------- */
// partidos de un jugador esta temporada en las competiciones cargadas, del más reciente al más antiguo
function apps(pid) {
  const out = [];
  for (const L of Object.values(C)) for (const m of L.cur) {
    const pm = LINES[m.id]; if (!pm) continue;
    for (const sd of ['h', 'a']) { const l = pm[sd].find(z => z[0] === pid); if (l) out.push({ x: per(m, sd === 'h' ? m.h : m.a), l }); }
  }
  return out.sort((a, b) => b.x.m.dt - a.x.m.dt);
}
// Ficha de un jugador (en la plantilla, debajo de su camiseta, y en la ventana de jugador).
// where: 'app' (gráfica por PEND) o 'dlg' (gráfica en #pchart); close: atributo del botón de cerrar.
let DSPEC = null;
function pBody(pid, where, close) {
  const p = pinfo(pid), ap = apps(pid), t = TT(p.t || ap[0]?.x.c), a = age(p.dob);
  const head = `<div class="phd">${pav(pid, t, p.num, 'r')}<div><h3>${esc(p.name)}</h3><p class="mut">${esc([p.num ? 'Nº ' + p.num : '', POS[p.pos], a != null ? a + ' años' : '', t.n].filter(Boolean).join(' · '))}</p></div>
    <button type="button" class="x" ${close} aria-label="Cerrar la ficha de ${esc(p.name)}">${ICON.x}</button></div>`;
  if (!ap.length) return head + '<p class="empty">Aún no ha jugado esta temporada.</p>';
  const tot = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; for (const o of ap) o.l.forEach((v, i) => { if (i) tot[i] += v || 0; });
  const comps = [...new Set(ap.map(o => cshort(o.x.m)))];
  const st = PST.find(z => z.k === S.dk) || PST[2], n = [5, 10, 0].includes(S.dn) ? S.dn : 10;
  const apS = ap.filter(o => o.l[st.i] != null), last = n ? apS.slice(0, n) : apS, vals = last.map(o => o.l[st.i]), mu = avg(vals);
  const x = st.th.includes(S.dx) ? S.dx : st.th.reduce((b, v) => Math.abs(v - mu) < Math.abs(b - mu) ? v : b, st.th[0]);
  const cnt = v => { const k = vals.filter(z => z > v).length; return { k, n: vals.length, pc: pct(k, vals.length) }; };
  const mode = S.dv === 'chart' ? 'chart' : 'pct';
  const tiles = [['Partidos', ap.length], ['Minutos', tot[9]], ['Goles', tot[2]], ['Asistencias', tot[3]], ['Tiros a puerta', tot[5]], ['Amarillas', tot[7] + (tot[8] ? ` · ${tot[8]} roja${tot[8] > 1 ? 's' : ''}` : '')]]
    .map(([k, v]) => `<div class="ptile"><span>${k}</span><b class="num">${v}</b></div>`).join('');
  const ctrls = `<div class="chips" role="group" aria-label="Estadística">${PST.map(z => `<button type="button" class="chip" data-dk="${z.k}" aria-pressed="${z.k === st.k}">${z.n}</button>`).join('')}</div>
    <div class="pctl"><div class="seg" role="group" aria-label="Partidos">${[[5, 'Últimos 5'], [10, 'Últimos 10'], [0, 'Temporada']].map(([v, tx]) => `<button type="button" data-dn="${v}" aria-pressed="${v === n}">${tx}</button>`).join('')}</div>
    <div class="seg vt" role="group" aria-label="Ver como">${[['pct', ICON.pct, 'Porcentajes'], ['chart', ICON.bars, 'Gráfica']].map(([v, ic, tx]) => `<button type="button" data-dv="${v}" aria-pressed="${mode === v}">${ic}<span>${tx}</span></button>`).join('')}</div></div>`;
  let body;
  if (mode === 'pct') {
    body = `<table class="thr pthr"><tbody>${st.th.map(v => { const c = cnt(v); return `<tr><th scope="row">Más de ${f1(v)}</th><td><button type="button" class="cell${c.pc >= 70 ? ' hi' : ''}" style="--p:${Math.max(c.pc, 3)}%" data-dx="${v}" aria-label="Más de ${f1(v)}: ${c.k} de ${c.n} partidos. Ver gráfica">${c.pc}%<small>${c.k}/${c.n}</small></button></td></tr>`; }).join('')}</tbody></table>
      <p class="mut hint">Pulsa un porcentaje para ver su gráfica partido a partido.</p>`;
  } else {
    const items = [...last].reverse().map(o => {
      const O = TT(o.x.opp), v = o.l[st.i];
      return { v, ok: v > x, code: O.ab, c1: O.c1, c2: O.c2, logo: O.logo, aria: `${fd(o.x.m)} contra ${O.n}: ${v}`,
        tip: `<b>${esc(fd(o.x.m))}</b> · ${esc(cshort(o.x.m))}<br>${esc(TT(o.x.m.h).n)} ${sc90(o.x.m)} ${esc(TT(o.x.m.a).n)}<br>${o.l[1] ? 'Titular' : 'Suplente'} · ${o.l[9] ? o.l[9] + ' minutos · ' : ''}${esc(st.n)}: <b>${v}</b>` };
    });
    const spec = { items, x, col: 'var(--a)', label: `${p.name}: ${st.n} por partido, más de ${f1(x)}` };
    let ch; if (where === 'dlg') { DSPEC = spec; ch = '<div class="chart" id="pchart"></div>'; } else { PEND.push(spec); ch = `<div class="chart" data-c="${PEND.length - 1}"></div>`; }
    const c = cnt(x);
    body = `<div class="lines" role="group" aria-label="Línea">${st.th.map(v => { const z = cnt(v); return `<button type="button" class="lc" data-dx="${v}" aria-pressed="${v === x}" aria-label="Más de ${f1(v)}: ${z.pc}%"><b>+${f1(v)}</b><span><i>${z.pc}%</i></span></button>`; }).join('')}</div>
      <p class="chp"><b>${c.pc}%</b> <span class="mut">· ${c.k} de ${c.n} partidos con más de ${f1(x)} ${esc(st.n.toLowerCase())}</span></p>${ch}
      <div class="lgd"><span><i style="background:var(--a)"></i>Supera la línea</span><span><i style="background:var(--sub)"></i>No la supera</span><span><i class="dash"></i>Línea ${f1(x)}</span></div>
      <p class="mut hint">Del partido más antiguo (izquierda) al más reciente. Pulsa una barra para ver el partido.</p>`;
  }
  return `${head}<div class="ptiles">${tiles}</div><p class="mut pnote">Esta temporada${comps.length ? ` en ${esc(comps.join(', '))}` : ''}.</p>
  ${ctrls}<h4 class="pst">${esc(st.n)} · ${n ? `últimos ${plural(last.length, 'partido')}` : `${plural(last.length, 'partido')} de la temporada`}</h4>${body}`;
}
// Patrones de un jugador: para cada estadística, la línea más alta que supera en 7 de cada 10 partidos o más
// (de los que ha jugado). Con pocos partidos no se calcula. score ordena a los destacados.
const PW = { g: 3, as: 3, y: 2, sot: 1.5, sh: 1, f: 1, fs: 1 };
let PATC = {};
function pats(pid, n) {
  const key = pid + '|' + n; if (key in PATC) return PATC[key];
  const ap = apps(pid), last = n ? ap.slice(0, n) : ap, out = [];
  if (last.length >= (n === 5 ? 4 : 5)) for (const st of PST) {
    const apS = ap.filter(o => o.l[st.i] != null), ls = n ? apS.slice(0, n) : apS; if (ls.length < (n === 5 ? 4 : 5)) continue;
    const vals = ls.map(o => o.l[st.i]); let best = null;
    for (const x of st.th) { const k = vals.filter(v => v > x).length, pc = pct(k, vals.length); if (pc >= 70) best = { st, x, k, n: vals.length, pc }; }
    if (best) out.push(best);
  }
  out.sort((a, b) => PW[b.st.k] * (b.x + .5) * b.pc - PW[a.st.k] * (a.x + .5) * a.pc);
  return PATC[key] = { n: last.length, pats: out, score: out.reduce((a, z) => a + PW[z.st.k] * (z.x + .5) * z.pc / 100, 0) };
}
const patTxt = z => `${z.st.n} +${f1(z.x)}`;
function destCard(L, teams, n) {
  if (!Object.values(C).some(x => x.hasPlayers)) return `<article class="card"><p class="empty">Todavía no hay estadísticas de jugadores de ${esc(L.short)} esta temporada.</p></article>`;
  const open = S.xp && S.xp.c === 'd' ? S.xp.id : null;
  const cols = teams.map(t => {
    const ps = squad(L, t.id).map(p => ({ p, q: pats(p.id, n) })).filter(o => o.q.pats.length).sort((a, b) => b.q.score - a.q.score).slice(0, 5);
    const rows = ps.map(({ p, q }) => {
      const on = p.id === open;
      return `<li class="dst${on ? ' on' : ''}"><button type="button" class="dpl" data-xp="d|${esc(p.id)}" aria-expanded="${on}">${pav(p.id, t, p.num, 'm')}<span><b>${esc(p.name)}</b><small>${esc([POS[p.pos], p.num ? 'Nº ' + p.num : '', plural(q.n, 'partido') + ' jugados'].filter(Boolean).join(' · '))}</small></span><span class="chev" aria-hidden="true"></span></button>
      <div class="pats">${q.pats.map(z => `<button type="button" class="pat" data-xpk="d|${esc(p.id)}|${z.st.k}|${z.x}" aria-pressed="${on && S.dv === 'chart' && S.dk === z.st.k && S.dx === z.x}" aria-label="${esc(`${p.name}: más de ${f1(z.x)} en ${z.st.n.toLowerCase()} en ${z.k} de ${z.n} partidos. Ver gráfica`)}"><span>${esc(patTxt(z))}</span><b>${z.pc}%</b><small>${z.k}/${z.n}</small></button>`).join('')}</div>
      ${on ? `<div class="ppanel" role="region" aria-label="${esc('Estadísticas de ' + p.name)}">${pBody(p.id, 'app', 'data-xclose')}</div>` : ''}</li>`;
    }).join('');
    return `<div class="dcol"><h3 class="tn">${badge(t, 24)}${esc(t.n)}</h3>${rows ? `<ol class="dlist">${rows}</ol>` : '<p class="empty">Ningún jugador supera una línea en 7 de cada 10 partidos.</p>'}</div>`;
  }).join('');
  return `<article class="card"><div class="hd"><div><h2>Jugadores destacados</h2><p class="mut">Los que más repiten: cada etiqueta es una línea que el jugador supera en 7 de cada 10 partidos o más (por ejemplo, «Tiros a puerta +0,5 · 80%» es que tiró a puerta en 8 de cada 10). Pulsa una etiqueta para ver su gráfica, o el jugador para ver todas sus estadísticas.</p></div></div>
  <div class="dcols">${cols}</div></article>`;
}
const PGRP = [['POR', 'Porteros'], ['DEF', 'Defensas'], ['MED', 'Centrocampistas'], ['DEL', 'Delanteros'], ['', 'Sin posición']];
const dorsal = p => /^\d+$/.test(p.num) ? +p.num : 999;
// plantilla de un equipo: la oficial de ESPN o, si no la hay, los jugadores que han salido en las alineaciones
function squad(L, c) {
  const l = L.sq?.[c]?.l;
  const ids = l?.length ? l.map(r => r[0]) : Object.entries(L.info).filter(([, i]) => i[3] === c).map(([id]) => id);
  return ids.map(pinfo).sort((a, b) => dorsal(a) - dorsal(b) || a.name.localeCompare(b.name, 'es'));
}
function squadCard(L, teams, ctx) {
  const k = teams.length > 1 && S.sqt === 1 ? 1 : 0, t = teams[k], ps = squad(L, t.id);
  const open = S.xp && S.xp.c === ctx ? S.xp.id : null;
  const n = [5, 10, 0].includes(S.dn) ? S.dn : 10;
  const tile = p => {
    const on = p.id === open, a = age(p.dob), z = pats(p.id, n).pats[0];
    return `<button type="button" class="pt${z ? ' hot' : ''}" data-xp="${ctx}|${esc(p.id)}" aria-expanded="${on}">${pav(p.id, t, p.num, '', p.name)}<span class="pn"><b>${esc(p.name)}</b><small>${esc([p.num ? 'Nº ' + p.num : '', a != null ? a + ' años' : ''].filter(Boolean).join(' · ')) || '&nbsp;'}</small>${z ? `<em>${esc(patTxt(z))} · ${z.pc}%</em>` : ''}</span></button>`
      + (on ? `<div class="ppanel" role="region" aria-label="${esc('Estadísticas de ' + p.name)}">${pBody(p.id, 'app', 'data-xclose')}</div>` : '');
  };
  const groups = PGRP.map(([pos, nm]) => { const g = ps.filter(p => (POS[p.pos] ? p.pos : '') === pos); return g.length ? `<h3 class="sqh">${nm} <span class="mut">${g.length}</span></h3><div class="sqg">${g.map(tile).join('')}</div>` : ''; }).join('');
  return `<article class="card squad"><div class="hd"><div><h2>Jugadores</h2><p class="mut">${L.sq?.[t.id] ? 'Plantilla oficial' : 'Jugadores que han salido en las alineaciones'} de ${esc(t.n)}. Pulsa un jugador para ver sus estadísticas de esta temporada. Los que tienen un patrón llevan el borde verde y debajo su mejor línea.</p></div>
    ${teams.length > 1 ? `<div class="seg sqt" role="group" aria-label="Equipo">${teams.map((x, i) => `<button type="button" data-sqt="${i}" aria-pressed="${i === k}"><span class="tn">${badge(x, 20)}${esc(x.s || x.n)}</span></button>`).join('')}</div>` : ''}</div>
    ${groups || '<p class="empty">No hay plantilla de este equipo.</p>'}</article>`;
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
  <p class="mut" style="margin:10px 0 0;font-size:14px">${gs[0]?.calc ? 'Calculada con los resultados de esta temporada.' : `Clasificación oficial${ded ? ' (* con sanción de puntos)' : ''}.`} Pulsa un equipo para ver su ficha.</p></div>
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
  const act = !f.g && !f.x && !th && !ta && inC(f.h) && inC(f.a) ? `<button type="button" class="more sm" data-nxc="${esc(f.h)}|${esc(f.a)}" aria-label="${esc(`Analizar ${H.n} contra ${A.n}`)}">${ICON.cmp}<span class="ct">Analizar</span></button>` : '';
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
    const when = g.s?.f ? (g.s.f === g.s.t ? ` Está prevista el ${dlg2(ymdD(g.s.f))}.` : ` Está prevista entre el ${dsh(ymdD(g.s.f))} y el ${dsh(ymdD(g.s.t))}.`) : '';
    return h + `<p class="empty">Equipos por decidir: aún no se han publicado los partidos de esta ronda.${when} El calendario se actualiza solo cada día.</p>`;
  }
  const days = new Map(), tbc = [];
  for (const f of g.fx) { if (f.tv === 0) { tbc.push(f); continue; } const k = f.dt.toDateString(); if (!days.has(k)) days.set(k, []); days.get(k).push(f); }
  for (const l of days.values()) h += `<h3 class="fxd">${esc(cap(dlg2(l[0].dt)))}</h3><ol class="fxl">${l.map(f => fxRow(L, g, f)).join('')}</ol>`;
  if (tbc.length) h += `<h3 class="fxd">Día y hora por confirmar</h3><p class="mut tbcn">Aún no se han fijado el día ni la hora${tbc.length > 1 ? ' de estos partidos' : ''}; están previstos en torno al ${esc(dlg2(tbc[0].dt))}.</p><ol class="fxl">${tbc.map(f => fxRow(L, g, f, true)).join('')}</ol>`;
  return h;
}
const RNOTE = {
  'esp.copa_del_rey': 'Aparecen todos los partidos de la Copa; las estadísticas de la web solo usan los que juega algún equipo de LaLiga (en los demás no hay todos los datos).',
  'esp.super_cup': 'No hay córners, faltas ni tiros por partes de la Supercopa. Al analizar, por defecto se usan también los partidos de LaLiga, Copa y competiciones europeas, que sí los tienen.',
  'ita.coppa_italia': 'Las estadísticas de la web no incluyen la ronda previa entre equipos de Serie C, porque no hay datos de esos partidos.',
  'ita.super_cup': 'No hay córners, faltas ni tiros por partes de la Supercoppa. Al analizar, por defecto se usan también los partidos de Serie A, Coppa Italia y competiciones europeas, que sí los tienen.',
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
  if (!gs.length) { app.innerHTML = head(`Temporada ${stxt(L, L.season)}`) + '<section class="wrap sec"><p class="empty">Aún no se ha publicado el calendario de esta temporada.</p></section>'; return; }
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
  if (gs.some(x => x.kind === 'j')) notes.push('El número de cada jornada se calcula con las fechas de los partidos (cada equipo juega una vez por jornada). Los partidos aplazados o adelantados aparecen en su jornada con su fecha real.');
  if (gs.some(x => x.kind === 'w')) notes.push('Con las fechas de los partidos no se pueden calcular las jornadas con seguridad, así que los partidos se agrupan por semanas.');
  if (gs.some(x => x.kind === 'k')) notes.push('Las rondas se rellenan solas a medida que se clasifican los equipos y se publican los cruces.');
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
  // media por partido; en córners ganados, el porcentaje de partidos con más córners que el rival
  const tval = (m, vs) => m.dif ? pct(vs.filter(v => v > 0).length, vs.length) : avg(vs);
  const tiles = ['gf', 'ga', 'cf', 'ca', 'cw', 'sf', 'yf', 'ff'].map(k => {
    const m = MK[k], vs = list.map(x => m.f(x, 'ft')).filter(v => v != null), v = tval(m, vs);
    let sub = m.dif ? `${vs.filter(x => x > 0).length} de ${plural(vs.length, 'partido')}` : `en ${plural(vs.length, 'partido')}`;
    if (rank && vs.length) { const all = L.teams.map(x => tval(m, pick(L, x.id, S.tn, S.tv, 'this').map(y => m.f(y, 'ft')).filter(z => z != null))).sort((a, b) => b - a); sub = `${m.dif ? sub + ' · ' : ''}${all.indexOf(v) + 1}º de ${all.length} en ${L.short}`; }
    return `<div class="tile"><span>${m.n}</span><b class="num">${vs.length ? (m.dif ? v + '%' : f1(v)) : '—'}</b><small>${esc(sub)}</small></div>`;
  }).join('');
  const ag = aggTeam(L, c, list).filter(o => o.pj || o.p.t === c).sort((a, b) => b[S.ts] - a[S.ts] || b.min - a.min);
  const m = MK[S.tm], np = withLines(list);
  app.innerHTML = `<section class="green"><div class="wrap">${eyebrow(L)}
    <label class="fld" style="max-width:360px"><span>Equipo</span><select id="selT">${tOpts(L, c)}</select></label>
    <div class="thead">${badge(t, 72)}<div><h1>${esc(t.n)}</h1><p>${esc(line)}</p></div></div>
    ${also.length ? `<div class="also"><span>También juega en:</span>${also.map(x => `<button type="button" class="pill" data-go="${esc(x.id)}">${flag(x.country, 18)}${esc(x.short)}</button>`).join('')}</div>` : ''}
    <div class="ctrls">${seg('tn', [[5, 'Últimos 5'], [10, 'Últimos 10'], [0, 'Temporada']], S.tn, 'Partidos')}${seg('tv', [['all', 'Casa y fuera'], ['home', 'En casa'], ['away', 'Fuera']], S.tv, 'Campo')}${segCs(L)}</div>
    <div class="tiles">${tiles}</div><p style="opacity:.85;font-size:14px;margin-top:10px">Medias por partido${multi ? ' en todas las competiciones' : ` en ${esc(L.short)}`}. En córners ganados, el porcentaje de partidos con más córners que el rival.${rank ? ' La posición ordena a los equipos de más a menos.' : ''}</p>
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
   ${squadCard(L, [t], 't')}
   ${np || ag.length ? `<details class="card ptab"><summary><h2>Tabla de la plantilla</h2><span class="mut">Estadísticas de cada jugador en los partidos elegidos de esta temporada (${plural(np, 'partido')}${multi ? ', todas las competiciones' : ''})</span></summary>
   <p class="mut" style="font-size:14px;margin:8px 0">Pulsa una columna para ordenar y un nombre para ver su ficha.</p>
   <div class="scroll"><table class="tbl"><thead><tr><th class="l">Jugador</th><th class="l">Posición</th>${PCOLS.map(([k, n, nl]) => `<th aria-sort="${S.ts === k ? 'descending' : 'none'}"><button type="button" class="sb" data-ts="${k}" title="${nl}">${n}</button></th>`).join('')}</tr></thead><tbody>
   ${ag.map(o => `<tr><td class="l"><span class="mut">${esc(o.p.num)}</span> <button type="button" class="lk" data-p="${esc(o.p.id)}">${esc(o.p.name)}</button></td><td class="l">${POS[o.p.pos] ?? '—'}</td>${PCOLS.map(([k]) => `<td>${o[k]}</td>`).join('')}</tr>`).join('')}
   </tbody></table></div></details>` : ''}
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
  const k = S.ps, kn = (PCOLS.find(c => c[0] === k) || ['', '', 'Goles'])[2];
  rows.sort((a, b) => b[k] - a[k] || a.min - b.min);
  app.innerHTML = `<section class="green"><div class="wrap">${eyebrow(L)}<h1>Jugadores</h1><p>Ranking ordenado por ${esc(kn.toLowerCase())}</p>
   <div class="ctrls" style="margin-bottom:0">${seg('pn', [[0, 'Temporada'], [10, 'Últimos 10'], [5, 'Últimos 5']], S.pn, 'Partidos')}${seg('pp', [['', 'Todos'], ['POR', 'Porteros'], ['DEF', 'Defensas'], ['MED', 'Medios'], ['DEL', 'Delanteros']], S.pp, 'Posición')}
   <label class="fld" style="min-width:220px"><span class="sr">Equipo</span><select id="selPT"><option value="">Todos los equipos</option>${tOpts(L)}</select></label></div></div></section>
  <section class="wrap sec"><div class="card">${L.hasPlayers ? `<div class="scroll"><table class="tbl" id="plist"><thead><tr><th class="pos">#</th><th class="l">Jugador</th><th class="l">Equipo</th>${PCOLS.map(([c, n, nl]) => `<th aria-sort="${k === c ? 'descending' : 'none'}"><button type="button" class="sb" data-ps="${c}" title="${nl}">${n}</button></th>`).join('')}<th>${esc(kn)} por partido</th></tr></thead><tbody>
  ${rows.slice(0, S.plim).map((o, i) => `<tr><td class="pos">${i + 1}</td><td class="l"><span class="pnm">${pav(o.p.id, o.T, o.p.num, 'xs')}<button type="button" class="lk" data-p="${esc(o.p.id)}">${esc(o.p.name)}</button> <span class="mut">${esc(o.p.pos)}</span></span></td><td class="l"><span class="tn">${badge(o.T, 22)}${esc(o.T.ab)}</span></td>${PCOLS.map(([c]) => `<td${c === k ? ' class="pts"' : ''}>${o[c]}</td>`).join('')}<td>${(o[k] / o.pj).toLocaleString('es-ES', { maximumFractionDigits: 2 })}</td></tr>`).join('') || '<tr><td colspan="12">Sin jugadores</td></tr>'}
  </tbody></table></div>
  ${rows.length > S.plim ? `<button type="button" class="more" data-more>Mostrar 30 más (${rows.length - S.plim} restantes)</button>` : ''}
  <p class="mut" style="margin:10px 0 0;font-size:14px">Partidos de ${esc(L.short)} de esta temporada. Pulsa una columna para ordenar y un nombre para ver la ficha del jugador.</p>`
    : `<p class="empty">Todavía no hay estadísticas de jugadores de ${esc(L.short)} esta temporada.</p>`}</div></section>`;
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

/* ---------- Selector de país y competición ---------- */
const compsOf = co => IDX ? IDX.comps.filter(c => c.country === co) : [];
// lleva una fila deslizable hasta un botón moviendo solo la fila (scrollIntoView movería también la página)
const rowTo = (row, el, center) => {
  if (!row || !el) return;
  const r = row.getBoundingClientRect(), e = el.getBoundingClientRect();
  if (center) row.scrollLeft += e.left - r.left - (r.width - e.width) / 2;
  else if (e.left < r.left) row.scrollLeft += e.left - r.left - 8;
  else if (e.right > r.right) row.scrollLeft += e.right - r.right + 8;
};
let lastCo = null;
// "Todos" en la fila de países: salen todas las competiciones. Directo guarda su propia elección (de inicio, Todos).
const coAll = () => view() === 'directo' ? S.lrow === '*' : S.coAll;
// Orden de "Todos": primero las competiciones que juegan el día más cercano; después, el resto por prestigio.
const PRESTIGE = ['uefa.champions', 'esp.1', 'eng.1', 'ita.1', 'ger.1', 'fra.1', 'uefa.europa', 'esp.copa_del_rey', 'uefa.europa.conf', 'por.1', 'ned.1', 'esp.super_cup', 'eng.league_cup', 'ita.coppa_italia', 'ita.super_cup', 'eng.2'];
const prestige = c => { const i = PRESTIGE.indexOf(c.id); return i < 0 ? 99 : i; };
const byPrestige = l => [...l].sort((a, b) => prestige(a) - prestige(b));
function compsOrdered() {
  const from = Date.now() - 3 * 36e5, day = c => { const d = (c.nx ?? []).find(x => Date.parse(x) >= from); return d ? ymdL(new Date(d)) : null; };
  const first = IDX.comps.map(day).filter(Boolean).sort()[0];
  return byPrestige(IDX.comps).sort((a, b) => (day(b) === first) - (day(a) === first));
}
const coName = co => COUNTRIES.find(c => c[0] === co)?.[1] ?? '';
function renderSel() {
  const cs = $('#countries'), cp = $('#comps');
  if (!IDX) { cs.innerHTML = ''; cp.innerHTML = ''; return; }
  const co = COMP[S.lg]?.country ?? 'es', all = coAll(), key = all ? '*' : co, live = view() === 'directo';
  cs.innerHTML = `<button type="button" data-co="*" aria-pressed="${all}">${flag('xx')}<span>Todos</span></button>`
    + COUNTRIES.filter(([c]) => compsOf(c).length).map(([c, n]) => `<button type="button" data-co="${c}" aria-pressed="${!all && c === co}">${flag(c)}<span>${n}</span></button>`).join('');
  // en Directo, además, "Todas": los partidos de todas las competiciones de la fila
  const list = all ? compsOrdered() : compsOf(co), one = !live || S.ds === 'this';
  cp.innerHTML = (live ? `<button type="button" data-lg="*" aria-pressed="${!one}" style="--i:0">Todas</button>` : '')
    + list.map((x, i) => `<button type="button" data-lg="${esc(x.id)}" aria-pressed="${one && x.id === S.lg}" style="--i:${i + (live ? 1 : 0)}">${all ? flag(x.country, 16) : ''}${esc(x.short)}</button>`).join('');
  cp.setAttribute('aria-label', all ? 'Todas las competiciones' : `Competiciones de ${coName(co)}`);
  cp.classList.toggle('fan', lastCo !== null && lastCo !== key);
  if (lastCo !== key) { cp.scrollLeft = 0; if (lastCo === null) rowTo(cs, cs.querySelector('[aria-pressed=true]'), true); }
  if (one && all) rowTo(cp, cp.querySelector('[aria-pressed=true]'));
  lastCo = key;
}

/* ---------- Directo: partidos de cada día de todas las competiciones, con sus estadísticas ---------- */
// Se consulta ESPN desde el navegador: el calendario del mes de cada competición y, al abrir un partido,
// su resumen (estadísticas y jugadas clave) y sus jugadas (para separar por partes). Mientras haya partidos
// en juego se actualiza solo cada 30 segundos.
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const LV = { m: {}, busy: {}, err: {}, sum: {}, plays: {}, day: null, auto: true, x: null, p: 'ft' };
const ymdL = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
const dayOf = k => new Date(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8), 12);
const addDays = (k, n) => { const d = dayOf(k); d.setDate(d.getDate() + n); return ymdL(d); };
const getEspn = u => fetch(u).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
const liveTeam = t => T[String(t?.id)] ?? teamObj(String(t?.id ?? ''), { n: t?.displayName ?? t?.name ?? '?', s: t?.shortDisplayName, a: t?.abbreviation, c: t?.color, c2: t?.alternateColor, logo: t?.logo });
const LSTATUS = { STATUS_HALFTIME: 'Descanso', STATUS_FULL_TIME: 'Final', STATUS_FINAL: 'Final', STATUS_FINAL_AET: 'Final (prórroga)', STATUS_FINAL_PEN: 'Final (penaltis)',
  STATUS_POSTPONED: 'Aplazado', STATUS_CANCELED: 'Cancelado', STATUS_SUSPENDED: 'Suspendido', STATUS_ABANDONED: 'Suspendido', STATUS_DELAYED: 'Retrasado',
  STATUS_END_OF_REGULATION: 'Fin de los 90 min', STATUS_END_OF_EXTRATIME: 'Fin de la prórroga', STATUS_SHOOTOUT: 'Penaltis' };
function pEv(e, lg) {
  const c = e.competitions?.[0] ?? {}, st = c.status ?? e.status ?? {}, ty = st.type ?? {}, state = ty.state ?? 'pre';
  const side = ha => { const x = c.competitors?.find(z => z.homeAway === ha) ?? {}; return { T: liveTeam(x.team), sc: state === 'pre' || x.score == null ? null : +x.score, so: x.shootoutScore ?? null, w: !!x.winner }; };
  return { id: String(e.id), lg, dt: new Date(e.date), state, name: ty.name ?? '', clock: st.displayClock ?? '', tv: c.timeValid !== false, h: side('home'), a: side('away'), venue: c.venue?.fullName ?? '' };
}
const monthOf = k => k.slice(0, 6);
// meses que hacen falta para un día (y los de al lado si está en el borde: ESPN agrupa por su hora, no la nuestra)
const monthsFor = k => [...new Set([monthOf(addDays(k, -1)), monthOf(k), monthOf(addDays(k, 1))])];
function loadMonth(lg, ym) {
  const k = lg + '|' + ym; if (LV.m[k]) return Promise.resolve(LV.m[k]);
  return LV.busy[k] ??= getEspn(`${ESPN}/${lg}/scoreboard?dates=${ym}&limit=500`)
    .then(j => { delete LV.err[k]; return (LV.m[k] = { at: Date.now(), ev: (j.events ?? []).map(e => pEv(e, lg)) }); })
    .catch(e => { LV.err[k] = e.message; })
    .finally(() => { delete LV.busy[k]; });
}
// competiciones que se ven en Directo: una, las de un país o todas (según la fila de países y competiciones)
const liveComps = () => S.ds === 'this' && COMP[S.lg] ? [COMP[S.lg]] : coAll() ? compsOrdered() : compsOf(COMP[S.lg]?.country ?? 'es');
const liveScope = () => S.ds === 'this' && COMP[S.lg] ? COMP[S.lg].name : coAll() ? 'Todas las competiciones' : `${coName(COMP[S.lg]?.country ?? 'es')}: todas sus competiciones`;
const liveOf = () => S.ds === 'this' && COMP[S.lg] ? esc(COMP[S.lg].short) : coAll() ? 'estas competiciones' : `las competiciones de ${esc(coName(COMP[S.lg]?.country ?? 'es'))}`;
// partidos de un día (hora local), de las competiciones elegidas, sin repetir
function dayMatches(k, comps) {
  const seen = new Set(), out = [];
  for (const c of comps) for (const ym of monthsFor(k)) for (const m of LV.m[c.id + '|' + ym]?.ev ?? []) if (ymdL(m.dt) === k && !seen.has(m.id)) { seen.add(m.id); out.push(m); }
  return out.sort((a, b) => a.dt - b.dt || a.h.T.n.localeCompare(b.h.T.n, 'es'));
}
function matchDays(k, comps) {
  const s = new Set(); for (const c of comps) for (const ym of monthsFor(k)) for (const m of LV.m[c.id + '|' + ym]?.ev ?? []) s.add(ymdL(m.dt));
  return [...s].sort();
}
const isLive = m => m.state === 'in';
const stTxt = m => m.state === 'pre' ? (LSTATUS[m.name] ?? (m.tv ? m.dt.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : 'Hora por confirmar'))
  : LSTATUS[m.name] ?? (m.state === 'in' ? m.clock || 'En juego' : 'Final');
// resumen y jugadas de un partido (se guardan 25 s si está en juego; si no, toda la visita)
async function espnPlays(lg, id) {
  let items = [];
  for (let p = 1; p <= 4; p++) {
    const j = await getEspn(`https://sports.core.api.espn.com/v2/sports/soccer/leagues/${lg}/events/${id}/competitions/${id}/plays?limit=1000&page=${p}`);
    items = items.concat(j.items ?? []); if (p >= (j.pageCount ?? 1)) break;
  }
  return items;
}
function loadSum(m, force) {
  const o = LV.sum[m.id]; if (o && !force && (o.j || o.busy)) return;
  LV.sum[m.id] = { ...o, busy: 1 };
  Promise.all([getEspn(`${ESPN}/${m.lg}/summary?event=${m.id}`), m.state === 'pre' ? Promise.resolve(null) : espnPlays(m.lg, m.id).catch(() => null)])
    .then(([j, items]) => { LV.sum[m.id] = { j, items, at: Date.now() }; })
    .catch(e => { LV.sum[m.id] = { ...LV.sum[m.id], busy: 0, err: e.message }; })
    .then(() => { if (view() === 'directo' && LV.x === m.lg + '|' + m.id) render(); });
}
// estadísticas del partido: total (resumen de ESPN) y, si las jugadas cuadran con el total, por partes
const LSTATS = [['g', 'Goles'], ['poss', 'Posesión (%)'], ['sh', 'Tiros'], ['sot', 'Tiros a puerta'], ['c', 'Córners'], ['f', 'Faltas'], ['y', 'Amarillas'], ['r', 'Rojas'], ['off', 'Fueras de juego'], ['sv', 'Paradas']];
function liveStats(m, j, items) {
  const hid = m.h.T.id, aid = m.a.T.id, box = {};
  for (const t of j.boxscore?.teams ?? []) {
    const s = Object.fromEntries((t.statistics ?? []).map(x => [x.name, x.displayValue])), k = String(t.team?.id) === hid ? 'h' : String(t.team?.id) === aid ? 'a' : null;
    if (!k) continue;
    const n = v => v == null || v === '' ? null : +v;
    box[k] = { poss: n(s.possessionPct), sh: n(s.totalShots), sot: n(s.shotsOnTarget), c: n(s.wonCorners), f: n(s.foulsCommitted), y: n(s.yellowCards), r: n(s.redCards), off: n(s.offsides), sv: n(s.saves) };
  }
  const z = () => ({ g: [0, 0, 0], y: [0, 0, 0], r: [0, 0, 0], c: [0, 0, 0], f: [0, 0, 0], sot: [0, 0, 0], sh: [0, 0, 0] });
  const half = { h: z(), a: z() }, side = id => id === hid ? 'h' : id === aid ? 'a' : null;
  // goles y tarjetas por parte, de las jugadas clave
  const kev = (j.keyEvents ?? []).filter(k => k.period?.number >= 1 && k.period.number <= 4);
  for (const k of kev) {
    const s = side(String(k.team?.id ?? '')), p = Math.min(k.period.number, 3) - 1, t = k.type?.type ?? ''; if (!s) continue;
    if (k.scoringPlay) { const own = /own/i.test(t) || /own/i.test(k.type?.text ?? ''); half[own ? (s === 'h' ? 'a' : 'h') : s].g[p]++; }
    if (t === 'yellow-card') half[s].y[p]++;
    if (t === 'red-card') half[s].r[p]++;
  }
  // córners, faltas y tiros por parte, de las jugadas (como en update-data.cjs)
  const pl = { h: z(), a: z() };
  for (const it of items ?? []) {
    const s = side(/teams\/(\d+)/.exec(it.team?.$ref ?? '')?.[1]), per = it.period?.number; if (!s || !(per >= 1 && per <= 4)) continue;
    const t = it.type?.type ?? '', p = Math.min(per, 3) - 1, goal = !!it.scoringPlay && !/own/i.test(t);
    if (t === 'corner-awarded') pl[s].c[p]++;
    if (t === 'foul' || t === 'handball') pl[s].f[p]++;
    if (t === 'shot-on-target' || goal) pl[s].sot[p]++;
    if (goal || t.startsWith('shot-')) pl[s].sh[p]++;
  }
  const sum = a => a[0] + a[1] + a[2];
  const val = (k, s, per) => {
    if (k === 'g') { const tot = s === 'h' ? m.h.sc : m.a.sc; if (per === 'ft') return tot; return sum(half[s].g) === tot ? half[s].g[+per - 1] : null; }
    const b = box[s]?.[k]; if (per === 'ft') return b ?? (k === 'y' || k === 'r' ? sum(half[s][k]) : null);
    if (k === 'y' || k === 'r') return b == null || sum(half[s][k]) === b ? half[s][k][+per - 1] : null;
    if (!['c', 'f', 'sot', 'sh'].includes(k) || !items?.length || b == null || sum(pl[s][k]) !== b) return null; // las jugadas no cuadran con el total oficial
    return pl[s][k][+per - 1];
  };
  return { val, has: !!(box.h || box.a), kev };
}
// un partido de Directo se puede analizar si su competición está en la web y sus dos equipos juegan en ella
const canCmp = m => { const inC = id => curComps(id).some(x => x?.id === m.lg); return !!COMP[m.lg] && inC(m.h.T.id) && inC(m.a.T.id); };
function lPanel(m) {
  const o = LV.sum[m.id], cmp = canCmp(m);
  const toCmp = `<button type="button" class="more sm" data-lcmp="${esc(m.lg)}|${esc(m.h.T.id)}|${esc(m.a.T.id)}">${ICON.cmp}Analizar este partido</button>`;
  if (!o?.j) return o?.err ? `<p class="empty">No se han podido cargar las estadísticas de este partido (${esc(o.err)}). <button type="button" class="more sm" data-lretry="${esc(m.id)}">Reintentar</button></p>`
    : '<p class="mut lload">Cargando estadísticas…</p>';
  if (m.state === 'pre') return `<p class="empty">El partido aún no ha empezado${m.tv ? `: empieza a las ${m.dt.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}` : ''}. Las estadísticas aparecerán aquí en cuanto ruede el balón.</p>${m.venue ? `<p class="mut lfoot">${esc(m.venue)}</p>` : ''}${cmp ? `<p class="lact">${toCmp}</p>` : ''}`;
  const { val, has, kev } = liveStats(m, o.j, o.items), per = LV.p;
  // jugadas clave: goles y tarjetas
  const evs = kev.filter(k => k.scoringPlay || k.type?.type === 'yellow-card' || k.type?.type === 'red-card').map(k => {
    const t = k.type?.type ?? '', s = String(k.team?.id) === m.h.T.id ? 'h' : 'a', who = (k.participants ?? []).map(p => p.athlete?.displayName).filter(Boolean)[0] ?? '';
    const kind = k.scoringPlay ? 'goal' : t === 'red-card' ? 'red' : 'yel', extra = k.scoringPlay ? (/own/i.test(t + (k.type?.text ?? '')) ? ' (en propia)' : /penalty/i.test(t) ? ' (penalti)' : '') : '';
    const what = k.scoringPlay ? 'Gol' : t === 'red-card' ? 'Roja' : 'Amarilla';
    return `<li class="${s}"><span class="lmin">${esc(k.clock?.displayValue ?? '')}</span><span class="lwho"><i class="ic-${kind}" aria-hidden="true"></i><span class="sr">${what}: </span>${esc(who)}${esc(extra)}</span></li>`;
  }).join('');
  const rows = LSTATS.filter(([k]) => per === 'ft' || !['poss', 'off', 'sv'].includes(k)).map(([k, n]) => {
    const a = val(k, 'h', per), b = val(k, 'a', per); if (a == null && b == null && per === 'ft') return '';
    const mx = Math.max(a ?? 0, b ?? 0) || 1, fmt = v => v == null ? '—' : k === 'poss' ? Math.round(v) + '%' : v;
    return `<div class="drow"><span class="dv va">${fmt(a)}</span><div class="dt ta" aria-hidden="true"><i style="width:${(a ?? 0) / mx * 100}%"></i></div><span class="dl">${n.replace(' (%)', '')}</span><div class="dt tb" aria-hidden="true"><i style="width:${(b ?? 0) / mx * 100}%"></i></div><span class="dv vb">${fmt(b)}</span></div>`;
  }).join('');
  const noHalf = per !== 'ft' && LSTATS.some(([k]) => ['c', 'f', 'sot', 'sh'].includes(k) && val(k, 'h', per) == null);
  return `<div class="lph"><span class="tn">${badge(m.h.T, 22)}<b>${esc(m.h.T.s)}</b></span>${seg('lp', [['ft', 'Partido'], ['1', '1ª parte'], ['2', '2ª parte']], per, 'Periodo', 'lp')}<span class="tn r"><b>${esc(m.a.T.s)}</b>${badge(m.a.T, 22)}</span></div>
    ${has || rows ? `<div class="lstats">${rows}</div>` : '<p class="empty">Todavía no hay estadísticas de este partido.</p>'}
    ${noHalf ? '<p class="mut lfoot">Córners, faltas y tiros por partes solo aparecen cuando las jugadas registradas cuadran con el total del partido.</p>' : ''}
    ${evs ? `<h3 class="lh3">Goles y tarjetas</h3><ol class="levs">${evs}</ol>` : ''}
    <p class="lact">${cmp ? toCmp : ''}${m.venue ? `<span class="mut">${esc(m.venue)}</span>` : ''}</p>`;
}
function lRow(m) {
  const key = m.lg + '|' + m.id, on = LV.x === key, live = isLive(m), sc = m.h.sc == null ? '' : `${m.h.sc} - ${m.a.sc}`;
  const pen = m.h.so != null && m.a.so != null ? `<small>${m.h.so}-${m.a.so} pen.</small>` : '';
  // a la derecha, «Analizar» lleva a ese partido en Analizar (si no se puede, un hueco igual para que las filas cuadren)
  const an = canCmp(m) ? `<button type="button" class="lan" data-lcmp="${esc(m.lg)}|${esc(m.h.T.id)}|${esc(m.a.T.id)}" aria-label="${esc(`Analizar ${m.h.T.n} - ${m.a.T.n}`)}">${ICON.cmp}<span>Analizar</span></button>`
    : `<span class="lan ph" aria-hidden="true">${ICON.cmp}<span>Analizar</span></span>`;
  return `<li><div class="lmw"><button type="button" class="lm${live ? ' on' : ''}" data-lx="${esc(key)}" aria-expanded="${on}">
    <span class="lst">${live ? '<i class="ldot" aria-hidden="true"></i>' : ''}${esc(stTxt(m))}</span>
    <span class="ltm h${m.h.w ? ' w' : ''}"><span class="nm"><span class="nl">${esc(m.h.T.n)}</span><span class="ns">${esc(m.h.T.s)}</span></span>${badge(m.h.T, 24)}</span>
    <span class="lsc${sc ? '' : ' pend'}">${sc || 'vs'}${pen}</span>
    <span class="ltm a${m.a.w ? ' w' : ''}">${badge(m.a.T, 24)}<span class="nm"><span class="nl">${esc(m.a.T.n)}</span><span class="ns">${esc(m.a.T.s)}</span></span></span>
    <svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>${an}</div>
    ${on ? `<div class="lpanel" role="region" aria-label="${esc(`Estadísticas de ${m.h.T.n} - ${m.a.T.n}`)}">${lPanel(m)}</div>` : ''}</li>`;
}
// calendario de un mes para saltar a cualquier día; marca los días con partidos (y cuántos)
const ymShift = (ym, n) => { const d = new Date(+ym.slice(0, 4), +ym.slice(4, 6) - 1 + n, 1, 12); return ymdL(d).slice(0, 6); };
function calPick(k, today, comps) {
  const cm = LV.cm ?? monthOf(k), around = [ymShift(cm, -1), cm, ymShift(cm, 1)];
  const miss = comps.filter(c => !LV.m[c.id + '|' + cm] && !LV.err[c.id + '|' + cm]);
  if (miss.length) Promise.all(miss.map(c => loadMonth(c.id, cm))).then(() => { if (view() === 'directo' && LV.cal) render(); });
  const cnt = {}, seen = new Set();
  for (const c of comps) for (const ym of around) for (const m of LV.m[c.id + '|' + ym]?.ev ?? []) { const d = ymdL(m.dt); if (monthOf(d) === cm && !seen.has(m.id)) { seen.add(m.id); cnt[d] = (cnt[d] ?? 0) + 1; } }
  const first = dayOf(cm + '01'), n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), lead = (first.getDay() + 6) % 7;
  const cells = Array.from({ length: lead }, () => '<span></span>').join('') + Array.from({ length: n }, (_, i) => {
    const d = cm + String(i + 1).padStart(2, '0'), c = cnt[d] ?? 0, x = dayOf(d);
    return `<button type="button" data-lday="${d}" class="${c ? 'has' : ''}${d === today ? ' tdy' : ''}" aria-pressed="${d === k}" aria-label="${esc(x.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }))}: ${c ? plural(c, 'partido') : 'sin partidos'}"><b>${i + 1}</b>${c ? `<small>${c}</small>` : ''}</button>`;
  }).join('');
  const mn = first.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  return `<div class="lcal"><div class="lcalh"><button type="button" data-lcm="-1" aria-label="Mes anterior">${arrowI('M15 5l-7 7 7 7')}</button><b aria-live="polite">${esc(mn.charAt(0).toUpperCase() + mn.slice(1))}</b><button type="button" data-lcm="1" aria-label="Mes siguiente">${arrowI('M9 5l7 7-7 7')}</button></div>
    <div class="lcalg" role="group" aria-label="Días de ${esc(mn)}">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(w => `<i aria-hidden="true">${w}</i>`).join('')}${cells}</div>
    <p class="lcaln">${miss.length ? 'Cargando los partidos de este mes…' : 'Los días con partidos llevan el número de partidos.'}</p></div>`;
}
function vLive() {
  const today = ymdL(new Date()), comps = liveComps();
  const k0 = LV.day ?? today;
  const head = (extra = '') => `<section class="green"><div class="wrap"><p class="eyebrow"><span class="ldot" aria-hidden="true"></span><span>${esc(liveScope())}</span></p>
    <h1>Directo</h1><p>Los partidos de cada día con sus estadísticas. Pulsa un partido para verlas; mientras se juega, se actualiza solo.</p>${extra}</div></section>`;
  const need = comps.flatMap(c => monthsFor(k0).map(ym => [c.id, ym])).filter(([lg, ym]) => !LV.m[lg + '|' + ym] && !LV.err[lg + '|' + ym]);
  if (need.length) {
    app.innerHTML = head() + loadingBox('Cargando los partidos…');
    Promise.all(need.map(([lg, ym]) => loadMonth(lg, ym))).then(() => { if (view() === 'directo') render(); });
    return;
  }
  // primera vez: hoy si hay partidos; si no, el próximo día con partidos (o el último que hubo)
  let k = k0, moved = false;
  if (LV.day == null) {
    const days = matchDays(today, comps), nx = days.find(d => d >= today), pv = [...days].reverse().find(d => d < today);
    if (!days.includes(today) && (nx || pv)) { k = nx || pv; moved = true; }
    LV.day = k;
    if (k !== k0 && monthsFor(k).some(ym => comps.some(c => !LV.m[c.id + '|' + ym] && !LV.err[c.id + '|' + ym]))) { render(); return; }
  }
  const list = dayMatches(k, comps), days = matchDays(k, comps), errs = comps.filter(c => monthsFor(k).some(ym => LV.err[c.id + '|' + ym]));
  const nLive = list.filter(isLive).length;
  const dl = dayOf(k).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const strip = days.filter(d => monthOf(d) === monthOf(k)).map(d => { const x = dayOf(d); return `<button type="button" data-lday="${d}" aria-pressed="${d === k}"${d === today ? ' class="nxt"' : ''} aria-label="${esc(x.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }))}">${esc(x.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', ''))} ${x.getDate()}</button>`; }).join('');
  const bar = `<div class="jbar"><div class="jnav"><button type="button" data-lday="${addDays(k, -1)}" aria-label="Día anterior">${arrowI('M15 5l-7 7 7 7')}</button>
    <div class="jcur" aria-live="polite"><b>${k === today ? 'Hoy' : esc(dl.charAt(0).toUpperCase() + dl.slice(1))}</b><small>${k === today ? esc(dl) : plural(list.length, 'partido')}</small></div>
    <button type="button" data-lday="${addDays(k, 1)}" aria-label="Día siguiente">${arrowI('M9 5l7 7-7 7')}</button></div>
    ${k !== today ? `<button type="button" class="jgo" data-lday="${today}">Hoy</button>` : ''}
    <button type="button" class="jgo jcal" data-lcal aria-expanded="${!!LV.cal}">${ICON.cal}Calendario</button>
    ${nLive ? `<span class="jnow">${plural(nLive, 'partido')} en juego</span>` : ''}</div>
    ${LV.cal ? calPick(k, today, comps) : ''}
    ${strip ? `<div class="jfan" role="group" aria-label="Días con partidos">${strip}</div>` : ''}`;
  const groups = byPrestige(comps).map(c => ({ c, l: list.filter(m => m.lg === c.id) })).filter(g => g.l.length).sort((a, b) => b.l.some(isLive) - a.l.some(isLive));
  const note = moved ? `<p class="mut lnote">Hoy no hay partidos de ${liveOf()}: ${k > today ? 'estos son los próximos' : 'estos son los últimos'}.</p>` : '';
  app.innerHTML = head(bar) + `<section class="wrap sec">${note}
    ${groups.map(g => `<article class="card lcard"><div class="lch">${flag(g.c.country, 20)}<h2>${esc(g.c.name)}</h2><span class="mut">${plural(g.l.length, 'partido')}</span></div><ol class="lml">${g.l.map(lRow).join('')}</ol></article>`).join('')
      || `<p class="empty">No hay partidos de ${liveOf()} el ${esc(dl)}.</p>`}
    ${errs.length ? `<p class="mut lfoot">No se han podido cargar los partidos de ${esc(errs.map(c => c.short).join(', '))}. <button type="button" class="more sm" data-lreload>Reintentar</button></p>` : ''}</section>`;
  rowTo($('.jfan'), $('.jfan [aria-pressed=true]'), true);
  // el partido abierto: cargar (o refrescar) sus estadísticas
  const open = LV.x && list.find(m => m.lg + '|' + m.id === LV.x); if (open) loadSum(open);
}
// actualización automática: cada 30 s, si se está viendo un día con partidos en juego o a punto de empezar
setInterval(() => {
  if (view() !== 'directo' || D.hidden || !IDX || !LV.day) return;
  const comps = liveComps(), list = dayMatches(LV.day, comps), now = Date.now();
  const act = list.filter(m => m.state === 'in' || (m.state === 'pre' && m.dt - now < 5 * 6e4 && now - m.dt < 3 * 36e5));
  if (!act.length) return;
  const lgs = [...new Set(act.map(m => m.lg))];
  Promise.all(lgs.map(lg => getEspn(`${ESPN}/${lg}/scoreboard?dates=${ymdL(act.find(m => m.lg === lg).dt)}`).then(j => {
    for (const e of j.events ?? []) { const nm = pEv(e, lg); for (const b of Object.keys(LV.m).filter(x => x.startsWith(lg + '|'))) { const ev = LV.m[b].ev, i = ev.findIndex(x => x.id === nm.id); if (i >= 0) ev[i] = nm; } }
  }).catch(() => { /* se reintenta en la siguiente */ }))).then(() => {
    const open = LV.x && dayMatches(LV.day, comps).find(m => m.lg + '|' + m.id === LV.x);
    if (open && open.state !== 'pre') loadSum(open, true);
    if (view() === 'directo' && !dlg.open) render();
  });
}, 30000);

/* ---------- Apuestas: cuota aproximada de cada apuesta y boleto ---------- */
// Probabilidad de una apuesta con los partidos de los dos equipos: a partes iguales, lo que hace uno y lo que
// concede el otro (en las del partido, lo que pasa en los partidos de cada uno). Cada porcentaje se suaviza con
// lo normal en la competición, como si hubiera SHR partidos más con el porcentaje de la liga: así 10 de 10 no
// da una cuota de 1,00. Cuota justa = 1 / probabilidad. Las casas se quedan un margen: la cuota aproximada de
// casa es la justa con el margen que se quedan las casas (ver casa y oddOf).
const SHR = 3, MARGIN = 1.06, BB = {};
const BT = [['main', 'Goles y resultado'], ['cor', 'Córners'], ['tar', 'Tarjetas'], ['mas', 'Faltas, tiros y penaltis'], ['jug', 'Jugadores']];
const BM = [
  { k: 'res', t: 'main', n: 'Resultado', kind: 'res' },
  { k: 'dc', t: 'main', n: 'Doble oportunidad', kind: 'res' },
  { k: 'btts', t: 'main', n: 'Ambos equipos marcan', kind: 'yn', f: x => x.F.g > 0 && x.A.g > 0 },
  { k: 'gt', t: 'main', n: 'Goles en el partido', st: 'g', who: 'tot', th: [.5, 1.5, 2.5, 3.5, 4.5] },
  { k: 'g1', t: 'main', n: 'Goles en la 1ª parte', st: 'g', p: '1', who: 'tot', th: [.5, 1.5, 2.5] },
  { k: 'gA', t: 'main', n: 'Goles de {A}', st: 'g', who: 'A', th: [.5, 1.5, 2.5] },
  { k: 'gB', t: 'main', n: 'Goles de {B}', st: 'g', who: 'B', th: [.5, 1.5, 2.5] },
  { k: 'ct', t: 'cor', n: 'Córners en el partido', st: 'c', who: 'tot', th: [7.5, 8.5, 9.5, 10.5, 11.5] },
  { k: 'cw', t: 'cor', n: 'Quién saca más córners', kind: 'cw' },
  { k: 'cA', t: 'cor', n: 'Córners de {A}', st: 'c', who: 'A', th: [2.5, 3.5, 4.5, 5.5, 6.5] },
  { k: 'cB', t: 'cor', n: 'Córners de {B}', st: 'c', who: 'B', th: [2.5, 3.5, 4.5, 5.5, 6.5] },
  { k: 'c1', t: 'cor', n: 'Córners en la 1ª parte', st: 'c', p: '1', who: 'tot', th: [3.5, 4.5, 5.5] },
  { k: 'yt', t: 'tar', n: 'Amarillas en el partido', st: 'y', who: 'tot', th: [2.5, 3.5, 4.5, 5.5, 6.5] },
  { k: 'yA', t: 'tar', n: 'Amarillas de {A}', st: 'y', who: 'A', th: [.5, 1.5, 2.5, 3.5] },
  { k: 'yB', t: 'tar', n: 'Amarillas de {B}', st: 'y', who: 'B', th: [.5, 1.5, 2.5, 3.5] },
  { k: 'y1', t: 'tar', n: 'Amarillas en la 1ª parte', st: 'y', p: '1', who: 'tot', th: [.5, 1.5, 2.5] },
  { k: 'fp', t: 'mas', n: 'Faltas en el partido', st: 'f', who: 'tot', th: [19.5, 21.5, 23.5, 25.5, 27.5] },
  { k: 'sp', t: 'mas', n: 'Tiros a puerta en el partido', st: 'sot', who: 'tot', th: [6.5, 7.5, 8.5, 9.5, 10.5] },
  { k: 'sA', t: 'mas', n: 'Tiros a puerta de {A}', st: 'sot', who: 'A', th: [2.5, 3.5, 4.5, 5.5] },
  { k: 'sB', t: 'mas', n: 'Tiros a puerta de {B}', st: 'sot', who: 'B', th: [2.5, 3.5, 4.5, 5.5] },
  { k: 'pen', t: 'mas', n: 'Penalti en el partido', kind: 'yn', f: x => { const v = add(V(x.F, 'pa', 'ft'), V(x.A, 'pa', 'ft')); return v == null ? null : v > 0; } },
];
const BMK = Object.fromEntries(BM.map(m => [m.k, m]));
const mName = (m, A, B) => m.n.replace('{A}', A.n).replace('{B}', B.n);
// k: 'n' nombre completo (boleto y lectores de pantalla) o 's' nombre corto (botones)
const betOpts = (m, A, B, k = 'n') => m.isP ? m.opts.map(([o, lab, sh]) => [o, k === 's' ? sh : lab]) : m.k === 'res' ? [['1', `Gana ${A[k]}`], ['X', 'Empate'], ['2', `Gana ${B[k]}`]]
  : m.k === 'dc' ? [['1X', `${A[k]} o empate`], ['X2', `Empate o ${B[k]}`], ['12', `${A[k]} o ${B[k]}`]]
  : m.kind === 'yn' ? [['si', 'Sí'], ['no', 'No']]
  : m.kind === 'cw' ? [['A', A[k]], ['eq', 'Los mismos'], ['B', B[k]]]
  : m.th.flatMap(x => [['o' + x, `Más de ${f1(x)}`], ['u' + x, `Menos de ${f1(x)}`]]);
// en un mismo partido solo cabe una opción de cada mercado (y de cada línea): 1, X o 2; más o menos de 2,5…
const grpOf = (m, o) => m.isP ? m.k : m.k === 'res' || m.k === 'dc' ? 'res' : m.th ? m.k + o.slice(1) : m.k;
const slipKey = b => [b.lg, b.h, b.a, b.m, b.o].join('|');
const baseList = L => L._bl ??= (L.cur.length >= 60 ? L.cur : L.ms.slice(0, 400)).flatMap(x => [per(x, x.h), per(x, x.a)]);
function rate(L, key, l, f) {
  const fr = a => { let n = 0, k = 0; for (const x of a) { const v = f(x); if (v == null) continue; n++; if (v) k++; } return [k, n]; };
  const b = BB[L.id + '|' + key] ??= (([k, n]) => n >= 30 ? k / n : null)(fr(baseList(L)));
  const [k, n] = fr(l);
  if (!n) return null;
  return b == null ? k / n : (k + SHR * b) / (n + SHR);
}
const avg2 = (x, y) => x == null || y == null ? null : (x + y) / 2;
// Goles: se calculan los goles que se esperan de cada equipo y, con la distribución de Poisson, la probabilidad
// de cada marcador. De ahí salen el resultado, la doble oportunidad, los goles y si marcan los dos. Los goles
// esperados mezclan dos cosas:
//  · la fuerza de cada equipo (FORCE, un 75%): cuánto marca y cuánto encaja en esta competición, teniendo en cuenta
//    contra quién jugó, con los partidos del último año pesando más (la mitad a los HL días). Un equipo que solo ha
//    jugado contra los de arriba no sale tan flojo como dicen sus números. A un recién ascendido, con pocos
//    partidos, se le supone de entrada algo más flojo que la media (PROM);
//  · la racha reciente (el 25% restante): sus últimos partidos, los que se eligen arriba.
// Comparado con las cuotas de DraftKings de 105 partidos, este cálculo se queda a unos 4 puntos de su probabilidad
// (contar solo victorias y goles de los 10 últimos partidos se quedaba a unos 8).
// BTTSD: «ambos marcan» pasa algo más de lo que sale suponiendo que los goles de uno y otro van por separado (con 3.306
// partidos: decía 53,4% y pasó un 55,7%); se sube un poco (en logit).
// GSP: la diferencia entre los dos equipos se agranda un poco (el cociente de sus goles esperados, a la 1,15, sin tocar
// el total). Con 3.306 partidos ya jugados, los favoritos ganaban más de lo que decía el cálculo (decía 69% y ganaban
// un 75%; decía 80% y ganaban un 83%), y con las cuotas de DraftKings y Bet365 pasaba lo mismo: a los favoritos les
// dábamos una cuota más alta que las casas y a los que no lo son, más baja.
// DRW: también había más empates de los que decía (24% y hubo un 25,4%); el empate se sube un 7%.
const FORCE = .75, HL = 365, PROM = [.8, 1.2], GSH = .8, BTTSD = .09, GSP = 1.15, DRW = 1.07;
const pois = (l, k) => { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p; };
const pOver = (l, th) => { let c = 0; for (let k = 0; k <= th; k++) c += pois(l, k); return 1 - c; };
function ratings(L) {
  if (L._rt) return L._rt;
  const now = L.ms[0]?.dt?.getTime() ?? Date.now();
  const ms = L.ms.filter(m => m.st.h.g != null && m.st.a.g != null).map(m => ({ h: m.h, a: m.a, hg: m.st.h.g, ag: m.st.a.g, s: m.season, w: Math.exp(-(now - m.dt) / 864e5 / HL) })).filter(m => m.w > .02);
  const att = {}, def = {};
  for (const m of ms) { att[m.h] = att[m.a] = def[m.h] = def[m.a] = 1; }
  let mh = 1.4, ma = 1.1;
  for (let it = 0; it < 30 && ms.length; it++) {
    let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
    for (const m of ms) { a1 += m.w * m.hg; a2 += m.w * att[m.h] * def[m.a]; b1 += m.w * m.ag; b2 += m.w * att[m.a] * def[m.h]; }
    mh = a1 / a2 || 1.4; ma = b1 / b2 || 1.1;
    const gn = {}, gd = {}, cn = {}, cd = {}, ad = (o, k, v) => { o[k] = (o[k] ?? 0) + v; };
    for (const m of ms) {
      ad(gn, m.h, m.w * m.hg); ad(gd, m.h, m.w * mh * def[m.a]); ad(gn, m.a, m.w * m.ag); ad(gd, m.a, m.w * ma * def[m.h]);
      ad(cn, m.a, m.w * m.hg); ad(cd, m.a, m.w * mh * att[m.h]); ad(cn, m.h, m.w * m.ag); ad(cd, m.h, m.w * ma * att[m.a]);
    }
    // +3: como si cada equipo tuviera tres partidos más de un equipo medio (pocos partidos no dan valores extremos)
    for (const t in att) { att[t] = (gn[t] + 3) / (gd[t] + 3); def[t] = (cn[t] + 3) / (cd[t] + 3); }
    const n = Object.keys(att).length, sa = Object.values(att).reduce((x, y) => x + y, 0) / n, sd = Object.values(def).reduce((x, y) => x + y, 0) / n;
    for (const t in att) { att[t] /= sa; def[t] /= sd; }
  }
  // recién ascendidos (solo en las ligas): casi sin partidos la temporada pasada en esta competición
  if (L.type !== 'cup' && ms.some(m => m.s === L.season - 1)) {
    const cnt = y => { const o = {}; for (const m of ms) if (m.s === y) { o[m.h] = (o[m.h] ?? 0) + 1; o[m.a] = (o[m.a] ?? 0) + 1; } return o; };
    const old = cnt(L.season - 1), cur = cnt(L.season);
    for (const t of L.teams.map(x => x.id)) if ((old[t] ?? 0) < 10) {
      const w = (cur[t] ?? 0) / ((cur[t] ?? 0) + 8);
      att[t] = (att[t] ?? 1) * w + PROM[0] * (1 - w); def[t] = (def[t] ?? 1) * w + PROM[1] * (1 - w);
    }
  }
  const g1 = L.ms.filter(m => m.st.h.g1 != null && m.st.a.g1 != null).slice(0, 600);
  const tg = g1.reduce((t, m) => t + m.st.h.g + m.st.a.g, 0);
  return L._rt = { att, def, mh, ma, h1: tg ? g1.reduce((t, m) => t + m.st.h.g1 + m.st.a.g1, 0) / tg : .45 };
}
// En las copas nacionales hay pocos partidos de cada equipo: si los dos juegan la misma liga, su fuerza se mide
// en esa liga (si está cargada). Las supercopas se juegan en campo neutral: sin ventaja de jugar en casa.
const NEUTRAL = id => /super_cup/.test(id);
function rateSrc(L, h, a) {
  if (L.type !== 'cup') return L;
  const ta = teamComps(a), lg = teamComps(h).find(id => ta.includes(id) && COMP[id]?.type === 'league' && C[id] && ratings(C[id]).att[h] != null && ratings(C[id]).att[a] != null);
  return lg ? C[lg] : L;
}
// goles esperados de A (en casa) y de B, para el contexto de apuesta c
function lam(c) {
  if (c._lam !== undefined) return c._lam;
  const { L, la, lb } = c, A = c.h, B = c.a, R = ratings(rateSrc(L, A, B)), neu = NEUTRAL(L.id);
  const mu = L._mu ??= (a => a.reduce((t, x) => t + x.F.g, 0) / (a.length || 1))(baseList(L));
  const sm = (l, own) => { const v = l.map(x => (own ? x.F : x.A).g).filter(z => z != null); return v.length ? (v.reduce((x, y) => x + y, 0) + SHR * mu) / (v.length + SHR) : null; };
  const hs = c.sp || neu ? 1 : L._hs ??= (() => { let h = 0, w = 0; for (const m of L.cur.length >= 60 ? L.cur : L.ms.slice(0, 200)) { h += m.st.h.g; w += m.st.a.g; } return h && w ? Math.sqrt(h / w) : 1; })();
  const fa = avg2(sm(la, true), sm(lb, false)), fb = avg2(sm(lb, true), sm(la, false));
  const mh = neu ? Math.sqrt(R.mh * R.ma) : R.mh, ma = neu ? mh : R.ma;
  const rk = R.att[A] != null && R.att[B] != null, ra = rk ? mh * R.att[A] * R.def[B] : null, rb = rk ? ma * R.att[B] * R.def[A] : null;
  const mix = (r, f) => r == null ? f : f == null ? r : Math.pow(r, FORCE) * Math.pow(f, 1 - FORCE);
  const a0 = mix(ra, fa == null ? null : fa * hs), b0 = mix(rb, fb == null ? null : fb / hs);
  if (a0 == null || b0 == null) return c._lam = null;
  const q = Math.pow(a0 / b0, GSP), a = (a0 + b0) * q / (1 + q), b = (a0 + b0) / (1 + q);
  // el total, un 20% hacia la media de la liga (sin tocar el reparto entre los dos): con 3.306 partidos ya jugados,
  // los partidos que el cálculo veía muy cerrados o muy abiertos lo eran menos (decía 38% en más de 2,5 y pasó un 51%)
  const t = a + b, f = (2 * mu + GSH * (t - 2 * mu)) / t;
  return c._lam = [a * f, b * f, R.h1];
}
function res3(c) {
  const l = lam(c); if (!l) return null;
  let p1 = 0, px = 0;
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) { const q = pois(l[0], i) * pois(l[1], j); if (i > j) p1 += q; else if (i === j) px += q; }
  const p2 = Math.max(0, 1 - p1 - px), x = Math.min(.6, px * DRW), f = (1 - x) / ((p1 + p2) || 1);
  return [p1 * f, x, p2 * f];
}
// fixed: el de las cuotas, que no cambia con los botones de arriba (sus 10 últimos partidos, en casa y fuera, en
// la competición o, en las copas, en todas). Sin fixed: el de los porcentajes, con lo elegido arriba.
function betCtx(lg, h, a, fixed) {
  const L = C[lg]; if (!L) return null;
  const sc = fixed ? DEFAULT_SCOPE[L.type] ?? 'this' : scopeOf(L), sp = !fixed && S.bv === 'split', n = fixed ? 10 : S.bn;
  return { L, h, a, sc, sp, la: pick(L, h, n, sp ? 'home' : 'all', sc), lb: pick(L, a, n, sp ? 'away' : 'all', sc) };
}
// Córners, amarillas, faltas, tiros a puerta y penaltis: como los goles, la fuerza de cada equipo (lo que hace y
// lo que concede, teniendo en cuenta contra quién jugó, con los partidos recientes pesando más) y la binomial
// negativa (como Poisson, pero con más variación de un partido a otro, la que tienen de verdad estos números).
// SRP: [días en que un partido pesa la mitad, partidos de un equipo medio que se suman a cada equipo]. Elegidos
// probando con unos 10.800 partidos ya jugados de 8 ligas (con los datos de antes de cada uno): acierta más que
// contar en cuántos de sus 10 últimos partidos pasó.
const SRP = { c: [120, 3], c1: [240, 6], y: [365, 6], y1: [365, 6], f: [120, 3], sot: [120, 3], pa: [365, 10] };
// SFIT: [sT, kT, s1, k1]. Lo esperado se acerca a la media de la liga (s: 1 = nada, 0 = solo la media) y se le da más
// o menos variación (k: la r de la binomial negativa se multiplica por k), en el total del partido (T) y en lo de cada
// equipo (1). Probado con 3.304 partidos de 8 ligas (oct. 2025 - dic. 2026, cada uno con los datos de antes): el total
// de córners, los córners y las amarillas de la 1ª parte y el penalti se adivinan muy poco (con la fuerza de cada
// equipo tal cual, el cálculo acertaba menos que dar siempre la media de la liga: decía 18% y pasaba un 28%); lo de cada
// equipo sí se adivina mejor, porque el que domina saca más córners y el otro menos, y el total cambia poco.
const SFIT = { c: [.4, .55, .8, .7], c1: [.3, .4], y: [.6, 1, .7, 1], y1: [.2, .4], f: [.9, .7], sot: [.5, 1, .8, .7], pa: [.2] };
const rAdj = (r, k = 1) => r ? r * k : k < 1 ? 60 * k / (1 - k) : null;
const LGC = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, .1208650973866179e-2, -.5395239384953e-5];
const lgam = x => { let y = x, t = x + 5.5, q = 1.000000000190015; t -= (x + .5) * Math.log(t); for (const g of LGC) q += g / ++y; return -t + Math.log(2.5066282746310005 * q / x); };
const nbp = (mu, r, k) => !(mu > 0) ? (k === 0 ? 1 : 0) : r ? Math.exp(lgam(k + r) - lgam(r) - lgam(k + 1) + r * Math.log(r / (r + mu)) + k * Math.log(mu / (r + mu))) : pois(mu, k);
// sin nada esperado (mu 0) no pasa nunca (la fórmula daría 0 × infinito)
const nbOver = (mu, th, r) => { if (!(mu > 0)) return 0; let c = 0; for (let k = 0; k <= th; k++) c += nbp(mu, r, k); return Math.max(0, 1 - c); };
function sRatings(L, k) {
  const cache = L._sr ??= {}; if (k in cache) return cache[k];
  const [HL, K] = SRP[k], now = L.ms[0]?.dt?.getTime() ?? Date.now();
  const rows = L.ms.map(m => ({ h: m.h, a: m.a, x: m.st.h[k], z: m.st.a[k], w: Math.exp(-(now - m.dt) / 864e5 / HL) })).filter(r => r.x != null && r.z != null && r.w > .02);
  if (rows.length < 30) return cache[k] = null;
  const att = {}, def = {}, mu = rows.reduce((t, r) => t + r.w * (r.x + r.z), 0) / rows.reduce((t, r) => t + 2 * r.w, 0) || 1;
  for (const r of rows) att[r.h] = att[r.a] = def[r.h] = def[r.a] = 1;
  let mh = mu, ma = mu;
  for (let it = 0; it < 20; it++) {
    let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
    for (const r of rows) { a1 += r.w * r.x; a2 += r.w * att[r.h] * def[r.a]; b1 += r.w * r.z; b2 += r.w * att[r.a] * def[r.h]; }
    mh = a1 / a2 || mu; ma = b1 / b2 || mu;
    const gn = {}, gd = {}, cn = {}, cd = {}, ad = (o, q, v) => { o[q] = (o[q] ?? 0) + v; };
    for (const r of rows) {
      ad(gn, r.h, r.w * r.x); ad(gd, r.h, r.w * mh * def[r.a]); ad(gn, r.a, r.w * r.z); ad(gd, r.a, r.w * ma * def[r.h]);
      ad(cn, r.a, r.w * r.x); ad(cd, r.a, r.w * mh * att[r.h]); ad(cn, r.h, r.w * r.z); ad(cd, r.h, r.w * ma * att[r.a]);
    }
    for (const t in att) { att[t] = (gn[t] + K * mu) / (gd[t] + K * mu); def[t] = (cn[t] + K * mu) / (cd[t] + K * mu); }
    const n = Object.keys(att).length, sa = Object.values(att).reduce((x, y) => x + y, 0) / n, sd = Object.values(def).reduce((x, y) => x + y, 0) / n;
    for (const t in att) { att[t] /= sa; def[t] /= sd; }
  }
  // variación de más que la de Poisson (var = media + media² / r), del total del partido y de cada equipo
  let sT = 0, sT2 = 0, s1 = 0, s12 = 0;
  for (const r of rows) {
    const eh = mh * att[r.h] * def[r.a], ea = ma * att[r.a] * def[r.h], et = eh + ea;
    sT += r.w * ((r.x + r.z - et) ** 2 - et); sT2 += r.w * et * et; s1 += r.w * ((r.x - eh) ** 2 - eh + (r.z - ea) ** 2 - ea); s12 += r.w * (eh * eh + ea * ea);
  }
  return cache[k] = { att, def, mh, ma, rT: sT > 0 ? sT2 / sT : null, r1: s1 > 0 ? s12 / s1 : null };
}
function sLam(c, k) {
  const R = sRatings(rateSrc(c.L, c.h, c.a), k);
  if (!R || R.att[c.h] == null || R.att[c.a] == null) return null;
  const neu = NEUTRAL(c.L.id), mh = neu ? Math.sqrt(R.mh * R.ma) : R.mh, ma = neu ? mh : R.ma;
  const F = SFIT[k] ?? [1, 1, 1, 1], s1 = F[2] ?? 1, a = mh * R.att[c.h] * R.def[c.a], b = ma * R.att[c.a] * R.def[c.h];
  return { a: mh + s1 * (a - mh), b: ma + s1 * (b - ma), T: mh + ma + F[0] * (a + b - mh - ma), rT: rAdj(R.rT, F[1]), r1: rAdj(R.r1, F[3] ?? 1) };
}
function statP(c, m, o) {
  if (m.kind === 'cw') {
    const l = sLam(c, 'c'); if (!l) return null;
    let pa = 0, pe = 0;
    for (let i = 0; i <= 30; i++) { const qi = nbp(l.a, l.r1, i); for (let j = 0; j <= 30; j++) { const q = qi * nbp(l.b, l.r1, j); if (i > j) pa += q; else if (i === j) pe += q; } }
    return o === 'A' ? pa : o === 'eq' ? pe : Math.max(0, 1 - pa - pe);
  }
  if (m.k === 'pen') { const l = sLam(c, 'pa'); if (!l) return null; const y = 1 - Math.exp(-l.T); return o === 'si' ? y : 1 - y; }
  const k = m.st + (m.p === '1' ? '1' : ''); if (!SRP[k] || !m.th) return null;
  const l = sLam(c, k); if (!l) return null;
  const th = Math.floor(+o.slice(1)), ov = m.who === 'tot' ? nbOver(l.T, th, l.rT) : nbOver(m.who === 'A' ? l.a : l.b, th, l.r1);
  return o[0] === 'o' ? ov : 1 - ov;
}
// porcentaje de lo que pasó en los partidos elegidos arriba (sin suavizar): la media de los dos equipos
function histP(c, m, o) {
  if (!c) return null;
  if (m.isP) return pHist(c, m, o);
  const { la, lb } = c;
  const fr = (l, f) => { let n = 0, k = 0; for (const x of l) { const v = f(x); if (v == null) continue; n++; if (v) k++; } return n ? k / n : null; };
  const both = (fa, fb = fa) => avg2(fr(la, fa), fr(lb, fb));
  if (m.kind === 'res') {
    const p1 = both(x => x.res === 'V', x => x.res === 'D'), px = both(x => x.res === 'E'), p2 = both(x => x.res === 'D', x => x.res === 'V');
    return p1 == null ? null : { 1: p1, X: px, 2: p2, '1X': p1 + px, X2: px + p2, 12: p1 + p2 }[o];
  }
  if (m.kind === 'yn') { const y = both(m.f); return y == null ? null : o === 'si' ? y : 1 - y; }
  if (m.kind === 'cw') {
    const d = g => x => { const v = sub(V(x.F, 'c', 'ft'), V(x.A, 'c', 'ft')); return v == null ? null : g(v); };
    const pa = both(d(v => v > 0), d(v => v < 0)), pe = both(d(v => v === 0)), pb = both(d(v => v < 0), d(v => v > 0));
    return pa == null ? null : o === 'A' ? pa : o === 'eq' ? pe : pb;
  }
  const th = +o.slice(1), per1 = m.p ?? 'ft', own = x => V(x.F, m.st, per1), opp = x => V(x.A, m.st, per1);
  const gt = g => x => { const v = g(x); return v == null ? null : v > th; }, tot = x => add(own(x), opp(x));
  const ov = m.who === 'tot' ? both(gt(tot)) : m.who === 'A' ? both(gt(own), gt(opp)) : both(gt(opp), gt(own));
  return ov == null ? null : o[0] === 'o' ? ov : 1 - ov;
}
// probabilidad de la cuota (con el contexto fijo)
function betP(c, m, o) {
  if (!c) return null;
  if (m.isP) return pProb(c, m, o);
  if (m.kind !== 'res' && m.k !== 'btts' && m.st !== 'g') { const q = statP(c, m, o); if (q != null) return Math.min(.99, Math.max(.01, q)); }
  const { L, la, lb } = c, r = (key, l, f) => rate(L, key, l, f);
  let p;
  if (m.kind === 'res') {
    const R3 = res3(c); if (!R3) return null;
    const [p1, px, p2] = R3;
    p = { 1: p1, X: px, 2: p2, '1X': p1 + px, X2: px + p2, 12: p1 + p2 }[o];
  } else if (m.k === 'btts') {
    const l = lam(c); if (!l) return null;
    const y0 = (1 - Math.exp(-l[0])) * (1 - Math.exp(-l[1])), y = 1 / (1 + Math.exp(-(Math.log(y0 / (1 - y0)) + BTTSD)));
    p = o === 'si' ? y : 1 - y;
  } else if (m.st === 'g') {
    const l = lam(c); if (!l) return null;
    const v = (m.who === 'A' ? l[0] : m.who === 'B' ? l[1] : l[0] + l[1]) * (m.p === '1' ? l[2] : 1), ov = pOver(v, Math.floor(+o.slice(1)));
    p = o[0] === 'o' ? ov : 1 - ov;
  } else if (m.kind === 'yn') {
    const y = avg2(r(m.k, la, m.f), r(m.k, lb, m.f)); if (y == null) return null;
    p = o === 'si' ? y : 1 - y;
  } else if (m.kind === 'cw') {
    const d = g => x => { const v = sub(V(x.F, 'c', 'ft'), V(x.A, 'c', 'ft')); return v == null ? null : g(v); };
    const pa = avg2(r('cw>', la, d(v => v > 0)), r('cw<', lb, d(v => v < 0))), pe = avg2(r('cw=', la, d(v => v === 0)), r('cw=', lb, d(v => v === 0)));
    if (pa == null || pe == null) return null;
    p = o === 'A' ? pa : o === 'eq' ? pe : Math.max(0, 1 - pa - pe);
  } else {
    const th = +o.slice(1), per1 = m.p ?? 'ft', own = x => V(x.F, m.st, per1), opp = x => V(x.A, m.st, per1);
    const gt = g => x => { const v = g(x); return v == null ? null : v > th; }, tot = x => add(own(x), opp(x)), key = `${m.st}|${per1}|${th}|`;
    const ov = m.who === 'tot' ? avg2(r(key + 't', la, gt(tot)), r(key + 't', lb, gt(tot)))
      : m.who === 'A' ? avg2(r(key + 'o', la, gt(own)), r(key + 'c', lb, gt(opp))) : avg2(r(key + 'o', lb, gt(own)), r(key + 'c', la, gt(opp)));
    if (ov == null) return null;
    p = o[0] === 'o' ? ov : 1 - ov;
  }
  return p == null ? null : Math.min(.99, Math.max(.01, p));
}
// Cuota de casa: como hacen las casas, a cada probabilidad se le suma su parte del margen (BMG: el margen de cada
// mercado, repartido entre sus opciones: dos o, en resultado y en quién saca más córners, tres). Los márgenes son los
// que se quedan DraftKings y Bet365 (medidos con sus cuotas de 58 partidos): un 7% en resultado, goles y ambos marcan,
// un 8,5% en córners, un 8% en tarjetas, faltas, tiros y penaltis y un 10% en lo de un solo equipo. El margen pesa más
// en las cuotas altas, como en las casas. En lo muy improbable (menos de lo que se suma) se suma como mucho otro
// tanto: un 0,5% paga 100 y no 20.
// Jugadores (pAdd): las casas se quedan mucho más. Comparado con sus cuotas de 58 partidos y con lo que pasó en unos
// 1.000 ya jugados, nuestro cálculo acierta lo que pasa (decía que marcaría un 9,8% de los jugadores y marcó un 9,5%;
// asistencia, 7,2% y 7,2%; tarjeta, 13,4% y 12,6%), pero las casas pagan bastante menos que eso. Para que las cuotas
// se parezcan a las suyas (con titulares; a los suplentes las casas los cobran como si fueran a jugar de titular):
//  · gol y tarjeta: se suman 6 puntos; asistencia, 5 (como mucho, el doble de la probabilidad);
//  · tiros, tiros a puerta y faltas: más cuanto más dudosa es la apuesta (lo que más cobran las casas):
//    0,5 (tiros), 0,6 (tiros a puerta) u 0,8 (faltas) × p × (1 − p), más 2 puntos (como mucho, la probabilidad), y sin
//    pasar del 70% de lo que le falta para el 100%. Por ejemplo, 1 o más tiros al 53% paga 1,48 (antes 1,74) y 2 o más
//    faltas al 23%, 2,55 (antes 3,64). Así, con los titulares, quedan como las de DraftKings y Bet365 (de media, un 5%
//    por debajo).
const BMG = { res: .07, dc: .07, cw: .085, btts: .07, gt: .07, g1: .07, gA: .1, gB: .1, ct: .085, c1: .085, cA: .1, cB: .1, yt: .08, y1: .08, yA: .1, yB: .1, fp: .08, sp: .08, sA: .1, sB: .1, pen: .08 };
const PEV = { g: .06, as: .05, y: .06 }, PCT = { sh: .5, sot: .6, f: .8, fs: .8 };
const pAdd = (st, p) => PEV[st] != null ? Math.min(2 * p, PEV[st]) : Math.min((PCT[st] ?? .5) * p * (1 - p) + Math.min(p, .02), .7 * (1 - p));
const casa = (p, ad = (MARGIN - 1) / 2) => Math.max(1.01, 1 / Math.min(1, p + Math.min(ad, p)));
const oddOf = (m, p) => m?.isP ? Math.max(1.01, 1 / Math.min(1, p + pAdd(m.st, p))) : casa(p, (BMG[m?.k] ?? MARGIN - 1) / (m?.k === 'res' || m?.kind === 'cw' ? 3 : 2));
const f2 = v => v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const eur = v => f2(v) + ' €';
const qOf = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return n >= 1.01 && n < 10000 ? n : null; };
const stake = () => { const n = parseFloat(String(S.bs ?? '').replace(',', '.')); return n > 0 && n < 1e6 ? n : 0; };
const pTxt = p => Math.round(p * 100) + '%';
/* Apuestas de jugadores */
// Por minuto jugado: lo que hace el jugador en sus últimos PWIN partidos jugados esta temporada, suavizado con lo
// normal en su posición (como si tuviera PKS minutos más de un jugador medio de su posición). La probabilidad es
// la media de las de sus últimos PMIN partidos, cada una con los minutos que jugó (unos días juega 90 y otros
// 20), y en goles, asistencias y tiros se ajusta con lo que concede el rival frente a la media (a la potencia
// 0,6). Se calcula suponiendo que juega. Probado con unos 21.000 partidos de jugadores ya jugados (cada uno con
// los datos de antes del partido): acierta más que contar en cuántos partidos lo hizo, y las probabilidades
// salen como pasan (lo que da un 25% pasa más o menos 1 de cada 4 veces).
// Revisado en dic. 2026 con 26.865 actuaciones de 8 ligas (cada una con los datos de antes): más suavizado en goles,
// asistencias, tiros a puerta, faltas y sobre todo amarillas (una amarilla depende poco del jugador: con 600 minutos
// a quien llevaba varias le daba un 27% y pasaba un 18%), los minutos de sus 10 últimos partidos, la binomial negativa
// en tiros y faltas (PR) y una corrección final (PCAL, [a, b] sobre el logit) donde el cálculo se pasaba de seguro:
// en faltas decía 8% y pasaba un 39%.
// Faltas recibidas (dic. 2026, 38.373 actuaciones de 14 competiciones): igual, con lo que suele hacer de faltas el rival
// (POPF, a la potencia 0,6), binomial negativa (6), 400 minutos de suavizado y la corrección final (PCAL). Lo que da
// un 25% pasa un 26%; un 45%, un 44%.
const PTOP = 10, PWIN = 15, PMIN = 10, PIX = { g: 2, as: 3, sh: 4, sot: 5, f: 6, y: 7, fs: 10 }, PKS = { g: 1200, as: 1800, y: 3600, sot: 600, sh: 300, f: 450, fs: 400 },
  POPP = { g: 'g', as: 'g', sot: 'sot', sh: 'sh' }, POPF = { fs: 'f' };
// PFLOOR: suelo suave [f, k] en lo muy improbable, p → (p^k + f^k)^(1/k): hasta el que casi nunca tira, marca o ve
// tarjeta lo hace a veces. Con 25.398 actuaciones: cuando el cálculo decía un 1,3% de marcar pasó un 2,8%; en «2 o más
// tiros a puerta», 0,3% → 1,1%. En «2 goles o más» no hace falta (0,1% → 0,1%).
const PFLOOR = { 'g0.5': [.03, 4], 'as0.5': [.03, 4], 'sh1.5': [.06, 4], 'sh2.5': [.02, 2], 'sot0.5': [.1, 6], 'sot1.5': [.01, 2], 'f1.5': [.08, 6], 'y0.5': [.08, 6] };
const PR = { sh: 6, sot: 6, f: 6, fs: 6 }, PCAL = { 'f0.5': [.13, .6], 'f1.5': [-.46, .62], 'y0.5': [-.47, .68], 'sh0.5': [.12, .82], 'sh1.5': [-.04, .87], 'sot0.5': [-.11, .84],
  'fs0.5': [.02, .8], 'fs1.5': [-.26, .78], 'fs2.5': [-.46, .8] };
// [opción, texto en el boleto, texto del botón]; «1 o más» es lo mismo que «más de 0,5»
const pl = (x, w) => ['o' + x, `${x + .5} o más ${w}`, `${x + .5} o más`];
const PBM = [
  { k: 'g', n: 'Marca gol', opts: [['o0.5', 'Marca gol', 'Marca'], ['o1.5', 'Marca 2 goles o más', '2 o más']] },
  { k: 'as', n: 'Asistencia', opts: [['o0.5', 'Da una asistencia', 'Asiste']] },
  { k: 'sot', n: 'Tiros a puerta', opts: [pl(.5, 'tiros a puerta'), pl(1.5, 'tiros a puerta')] },
  { k: 'sh', n: 'Tiros', opts: [pl(.5, 'tiros'), pl(1.5, 'tiros'), pl(2.5, 'tiros')] },
  { k: 'f', n: 'Faltas cometidas', opts: [pl(.5, 'faltas cometidas'), pl(1.5, 'faltas cometidas')] },
  { k: 'fs', n: 'Faltas recibidas', opts: [pl(.5, 'faltas recibidas'), pl(1.5, 'faltas recibidas'), pl(2.5, 'faltas recibidas')] },
  { k: 'y', n: 'Tarjeta amarilla', opts: [['o0.5', 'Ve tarjeta amarilla', 'Amarilla']] },
];
const PBMK = Object.fromEntries(PBM.map(z => [z.k, z]));
// mercado de un jugador: p.<estadística>.<A o B>.<id del jugador>
function pmk(k) {
  const [, st, side, pid] = k.split('.'), z = PBMK[st];
  if (!z || !['A', 'B'].includes(side) || !pid) return null;
  return { k, isP: true, st, side, pid, opts: z.opts, n: pinfo(pid).name };
}
const mkOf = k => BMK[k] ?? (String(k).startsWith('p.') ? pmk(k) : null);
/* ---------- cuotas reales de la casa (Bet365 o, si no las da, DraftKings; de ESPN, dos veces al día) ---------- */
// Solo las del partido próximo con estos dos equipos y el primero en casa: resultado, doble oportunidad, goles en el
// partido (la línea que da la casa) y «marca gol» de cada jugador. Las demás son las aproximadas de nuestro cálculo.
const fxOf = (lg, h, a) => C[lg]?.next.find(n => n.h === h && n.a === a) ?? null;
const oddsOf = (lg, h, a) => FODDS[fxOf(lg, h, a)?.id ?? ''] ?? null;
const nrm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// «marca gol» de un jugador: por el nombre, que a veces la casa escribe distinto («Dominic Calvert» y «Dominic
// Calvert-Lewin»): o es el mismo, o uno tiene todas las palabras del otro (al menos dos). Si hay dudas, no se usa.
function scorerOdd(g, pid) {
  if (!g?.sc) return null;
  const me = nrm(pinfo(pid).name);
  if (!me) return null;
  const same = g.sc.filter(x => nrm(x[0]) === me);
  if (same.length) return same.length === 1 ? same[0][1] : null;
  const w = me.split(' '), inn = (a, b) => a.length > 1 && a.every(t => b.includes(t));
  const near = g.sc.filter(x => { const v = nrm(x[0]).split(' '); return inn(v, w) || inn(w, v); });
  return near.length === 1 ? near[0][1] : null;
}
// { odd, by } de una opción, si la casa la da
function realOdd(g, m, o) {
  if (!g || !m) return null;
  let odd = null, by = null;
  if (m.k === 'res' && g.res) [odd, by] = [{ 1: g.res.h, X: g.res.x, 2: g.res.a }[o], g.res.by];
  else if (m.k === 'dc' && g.dc) [odd, by] = [{ '1X': g.dc.hx, X2: g.dc.xa, 12: g.dc.ha }[o], g.dc.by];
  else if (m.k === 'gt' && g.gt && Math.abs(+o.slice(1) - g.gt.line) < .01) [odd, by] = [o[0] === 'o' ? g.gt.over : g.gt.under, g.gt.by];
  else if (m.isP && m.st === 'g' && o === 'o0.5') [odd, by] = [scorerOdd(g, m.pid), 'Bet365'];
  return odd > 1 ? { odd, by } : null;
}
// casas de las que hay cuotas en este partido, para los textos («Bet365» o «Bet365 y DraftKings»)
const booksOf = g => !g ? [] : [...new Set([g.res?.by, g.dc?.by, g.gt?.by, g.sc ? 'Bet365' : null].filter(Boolean))];
// partidos jugados de cada jugador esta temporada en las competiciones cargadas, del más reciente al más antiguo
let PAI = { key: null };
function pIdx() {
  const key = Object.keys(C).sort().join();
  if (PAI.key === key) return PAI;
  const idx = {};
  for (const L of Object.values(C)) for (const m of L.cur) {
    const pm = LINES[m.id]; if (!pm) continue;
    for (const sd of ['h', 'a']) for (const l of pm[sd] ?? []) if (l[9] > 0) (idx[l[0]] ??= []).push({ x: per(m, sd === 'h' ? m.h : m.a), l });
  }
  for (const k in idx) idx[k].sort((a, b) => b.x.m.dt - a.x.m.dt);
  return PAI = { key, idx, pr: {} };
}
// lo normal por minuto en cada posición, siempre con las mismas competiciones (para que la cuota no cambie según
// lo que esté cargado): esta, y en las que cuentan todas, las de los dos equipos
const posIn = (L, pid) => L.info?.[pid]?.[1] || pinfo(pid).pos; // posición según los datos de esa competición
function posPrior(c) {
  const ids = c.sc === 'all' ? [...new Set([c.L.id, ...teamComps(c.h), ...teamComps(c.a)])].filter(id => C[id]).sort() : [c.L.id], key = ids.join();
  const P = pIdx().pr; if (P[key]) return P[key];
  const pr = {};
  for (const id of ids) for (const m of C[id].cur) { const pm = LINES[m.id]; if (!pm) continue;
    for (const sd of ['h', 'a']) for (const l of pm[sd] ?? []) if (l[9] > 0) { const q = pr[posIn(C[id], l[0])] ??= { min: 0 }; q.min += l[9];
      for (const k in PIX) if (l[PIX[k]] != null) { q[k] = (q[k] ?? 0) + l[PIX[k]]; q['m' + k] = (q['m' + k] ?? 0) + l[9]; } } }
  return P[key] = pr;
}
const papps = (L, pid, t, sc) => (pIdx().idx[pid] ?? []).filter(o => o.x.c === t && (sc === 'all' || o.x.m.comp === L.id));
// lo que concede el rival (o, con made, lo que hace: las faltas que comete, para las que recibe) frente a la media
function oppF(L, opp, k, sc, made = false) {
  const v = pick(L, opp, 10, 'all', sc).map(x => (made ? x.F : x.A)[k]).filter(z => z != null);
  const b = (L._ob ??= {})[k] ??= (a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)(baseList(L).map(x => x.F[k]).filter(z => z != null));
  return !b || !v.length ? 1 : Math.pow((v.reduce((x, y) => x + y, 0) + 3 * b) / (v.length + 3) / b, .6);
}
function pProb(c, m, o) {
  const t = m.side === 'A' ? c.h : c.a, opp = m.side === 'A' ? c.a : c.h, i = PIX[m.st], ap = papps(c.L, m.pid, t, c.sc).filter(z => z.l[i] != null);
  if (ap.length < 3) return null;
  const w = ap.slice(0, PWIN), K = PKS[m.st], q = posPrior(c)[posIn(c.L, m.pid)];
  const min = w.reduce((x, z) => x + z.l[9], 0), tot = w.reduce((x, z) => x + z.l[i], 0), prior = q?.['m' + m.st] ? q[m.st] / q['m' + m.st] : tot / min;
  const of = POPP[m.st] ? oppF(c.L, opp, POPP[m.st], c.sc) : POPF[m.st] ? oppF(c.L, opp, POPF[m.st], c.sc, true) : 1;
  const r = (tot + K * prior) / (min + K) * of, th = Math.floor(+o.slice(1)), mm = ap.slice(0, PMIN);
  let p = mm.reduce((x, z) => x + (z.l[9] > 0 ? nbOver(r * z.l[9], th, PR[m.st]) : 0), 0) / mm.length;
  const cal = PCAL[m.st + o.slice(1)];
  if (cal) { const q = Math.min(.999, Math.max(.001, p)); p = 1 / (1 + Math.exp(-(cal[0] + cal[1] * Math.log(q / (1 - q))))); }
  const fl = PFLOOR[m.st + o.slice(1)]; if (fl) p = Math.pow(Math.pow(p, fl[1]) + Math.pow(fl[0], fl[1]), 1 / fl[1]);
  return Math.min(.99, Math.max(.004, p));
}
// jugadores de un equipo con al menos 3 partidos (sin porteros): los habituales (han jugado alguno de los últimos
// 5 partidos del equipo) y el resto
// lo que hizo el jugador en sus últimos partidos jugados elegidos arriba (con su equipo)
function pHist(c, m, o) {
  const i = PIX[m.st], ap = papps(c.L, m.pid, m.side === 'A' ? c.h : c.a, c.sc).filter(z => z.l[i] != null), l = S.bn ? ap.slice(0, S.bn) : ap;
  if (!l.length) return null;
  const ov = l.filter(z => z.l[i] > +o.slice(1)).length / l.length;
  return o[0] === 'u' ? 1 - ov : ov;
}
function betPlayers(L, t, sc) {
  const { idx } = pIdx(), last5 = new Set(pick(L, t, 5, 'all', sc).map(x => x.m.id)), out = [];
  for (const pid in idx) {
    if (idx[pid][0].x.c !== t || pinfo(pid).pos === 'POR') continue; // su último partido, con este equipo
    const ap = papps(L, pid, t, sc); if (ap.length < 3) continue;
    const mm = ap.slice(0, PMIN);
    out.push({ pid, ap, em: mm.reduce((x, z) => x + z.l[9], 0) / mm.length, reg: ap.some(o => last5.has(o.x.m.id)) });
  }
  return out;
}
/* ---------- ¿jugará? Avisos ---------- */
// ESPN no publica partes de lesiones de fútbol. Los avisos salen de nuestros datos (partidos seguidos que se ha perdido
// con su equipo, roja en el último partido) y, cuando ESPN la publica (más o menos una hora antes), de la alineación
// oficial. lv 2: lo más probable es que no juegue; lv 1: conviene mirarlo; lv 0: titular.
const LU = {};
// alineación oficial del partido f de la competición lg: { idEquipo: { sq: convocados, st: titulares } } o null. Se pide
// a ESPN desde 100 minutos antes del inicio (como mucho, una vez cada 4 minutos); cuando llega, se vuelve a dibujar.
function lineup(f, lg) {
  const t = f?.dt?.getTime?.(), now = Date.now();
  if (!f?.id || !lg || !(now > t - 100 * 6e4 && now < t + 15 * 6e4)) return null;
  const o = LU[f.id];
  if (o?.d) return o.d;
  if (o && (o.busy || now - o.at < 4 * 6e4)) return null;
  LU[f.id] = { busy: true, at: now };
  getEspn(`${ESPN}/${lg}/summary?event=${f.id}`).then(j => {
    const d = {};
    for (const r of j.rosters ?? []) {
      const ro = r.roster ?? [], ids = p => String(p.athlete?.id ?? '');
      if (ro.filter(p => p.starter).length >= 11) d[String(r.team?.id)] = { sq: new Set(ro.map(ids)), st: new Set(ro.filter(p => p.starter).map(ids)) };
    }
    LU[f.id] = { at: Date.now(), d: Object.keys(d).length ? d : null };
    if (LU[f.id].d && /^#apuestas/.test(location.hash)) render();
  }).catch(() => { LU[f.id] = { at: Date.now() }; });
  return null;
}
function avail(L, pid, t, sc, f, lg) {
  const lu = lineup(f, lg)?.[String(t)];
  if (lu) {
    if (!lu.sq.has(String(pid))) return { lv: 2, lab: 'No convocado', txt: 'No está convocado (alineación oficial)' };
    if (lu.st.has(String(pid))) return { lv: 0, lab: 'Titular', txt: 'Titular (alineación oficial)' };
  }
  const out = lu ? [{ lv: 1, lab: 'Suplente', txt: 'Empieza en el banquillo (alineación oficial): puede jugar pocos minutos o ninguno' }] : [];
  const tg = pick(L, t, 5, 'all', sc), by = new Map(papps(L, pid, t, sc).map(o => [o.x.m.id, o]));
  let miss = 0; for (const x of tg) { if (by.has(x.m.id)) break; miss++; }
  if (tg[0] && by.get(tg[0].m.id)?.l[8] > 0) out.push({ lv: 2, lab: 'Expulsado', txt: 'Vio la roja en el último partido: puede estar sancionado' });
  const nm = miss >= 5 ? '5 o más' : miss;
  if (miss && !lu) out.push({ lv: miss >= 3 ? 2 : 1, lab: miss === 1 ? 'No jugó el último' : `${nm} sin jugar`, txt: miss === 1 ? 'No jugó el último partido de su equipo (lesión, sanción o descanso)' : `No ha jugado los ${nm} últimos partidos de su equipo` });
  return out.length ? { lv: Math.max(...out.map(x => x.lv)), lab: out.find(x => x.lv === Math.max(...out.map(y => y.lv))).lab, txt: out.map(x => x.txt).join('. ') } : null;
}
// ¿el porcentaje sale de menos partidos de lo normal? (con «Temporada», si ha jugado menos del 70% de los de su equipo)
function playerFew(L, pid, t, sc) {
  const ap = papps(L, pid, t, sc), n = Math.min(S.bn || 999, ap.length);
  if (S.bn && n < S.bn) return `El porcentaje sale de solo ${plural(n, 'partido')} suyo${n === 1 ? '' : 's'} con su equipo (lo normal son ${S.bn})`;
  const tg = pick(L, t, S.bn, 'all', sc), my = new Set(ap.map(o => o.x.m.id)), k = tg.filter(x => my.has(x.m.id)).length;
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
function playersTab(L, c, A, B, btn) {
  const z = PBMK[S.bpm] ?? PBM[0];
  const col = (side, t, T) => {
    const all = betPlayers(L, t, c.sc).map(o => { const m = pmk(`p.${z.k}.${side}.${o.pid}`); return { ...o, m, p0: pProb(c, m, z.opts[0][0]) ?? 0 }; }).sort((a, b) => b.p0 - a.p0);
    const reg = all.filter(o => o.reg), list = S.bpx ? all : (reg.length ? reg : all).slice(0, PTOP);
    const rows = list.map(o => { const p = pinfo(o.pid), av = avail(L, o.pid, t, c.sc, fxOf(L.id, A.id, B.id), L.id);
      return `<li class="bpl">${pav(o.pid, T, p.num, 'm')}<span class="bpn"><b>${esc(p.name)}${avBadge(av)}</b><small>${esc([POS[p.pos], `${Math.round(o.em)} min por partido`, plural(o.ap.length, 'partido')].filter(Boolean).join(' · '))}</small>${avLine(av)}</span>
        <div class="bpb">${z.opts.map(([o2, lab, sh]) => btn(o.m, o2, lab, sh)).join('')}</div></li>`; }).join('');
    return `<div class="card bpc"><h3 class="tn">${badge(T, 24)}${esc(T.n)}</h3>${rows ? `<ol class="bpls">${rows}</ol>` : '<p class="empty">Todavía no hay datos de sus jugadores esta temporada.</p>'}
      ${all.length > list.length || S.bpx ? `<p class="mut snote">${S.bpx ? `Todos los que han jugado 3 partidos o más (${all.length}).` : `Los ${list.length} con más probabilidad de los que han jugado en los 5 últimos partidos.`}</p>` : ''}</div>`;
  };
  return `<div class="chips pbm" role="group" aria-label="Apuesta de jugador">${PBM.map(x => `<button type="button" class="chip" data-k="bpm" data-v="${x.k}" aria-pressed="${x.k === z.k}">${x.n}</button>`).join('')}</div>
    <div class="bpcols">${col('A', c.h, A)}${col('B', c.a, B)}</div>
    <button type="button" class="more sm" data-bpx aria-pressed="${!!S.bpx}">${S.bpx ? 'Ver solo los habituales' : 'Ver todos los jugadores'}</button>
    <p class="mut snote">La cuota sale de sus últimos ${PWIN} partidos jugados esta temporada${c.sc === 'all' ? ' en todas sus competiciones' : ` en ${esc(L.short)}`} (mínimo 3), los minutos que suele jugar y, en goles, asistencias y tiros, lo que concede el rival (en faltas recibidas, las faltas que suele hacer el rival); no cambia con los botones de arriba. El porcentaje es lo que hizo en ${S.bn ? `sus últimos ${S.bn} partidos jugados` : 'sus partidos de esta temporada'}${scopeOf(L) === 'all' ? ' en todas sus competiciones' : ` en ${esc(L.short)}`}. Se calcula suponiendo que juega: en las casas, si el jugador no juega, la apuesta normalmente se anula.</p>`;
}
function slipItems() {
  return S.slip.map(b => {
    const m = mkOf(b.m), A = TT(b.h), B = TT(b.a), key = slipKey(b);
    if (!m || !C[b.lg]) return { b, key, A, B, m, miss: true };
    const c = betCtx(b.lg, b.h, b.a, true), p = betP(c, m, b.o), est = p == null ? null : oddOf(m, p), q = qOf(b.q);
    const nx = fxOf(b.lg, b.h, b.a), ro = realOdd(oddsOf(b.lg, b.h, b.a), m, b.o), real = ro?.odd ?? null;
    const av = m.isP && c ? avail(c.L, m.pid, m.side === 'A' ? b.h : b.a, c.sc, nx, b.lg) : null;
    return { b, key, A, B, m, p, est, real, av, by: ro?.by, fair: p == null ? null : 1 / p, q, odd: q ?? real ?? est, lab: betOpts(m, A, B).find(o => o[0] === b.o)?.[1] ?? b.o,
      when: [C[b.lg].short, nx ? ndt(nx) : ''].filter(Boolean).join(' · ') };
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
// Lo ligadas que están dos apuestas: ajustado con lo que pasó en nuestros partidos de las ligas (cuántas veces salieron
// las dos frente a si fueran independientes). Por ejemplo, si un jugador marca, casi siempre ha tirado a puerta (.95), y
// si un equipo gana, es mucho más fácil que haya marcado 2 o más (.8).
// RPP: mismo jugador, dos estadísticas. RPT: jugador con [goles de su equipo, goles del partido, gana su equipo, ambos
// marcan]. RPS: jugador con una estadística de su equipo. RAB: los dos equipos, misma estadística. RTOT: un equipo con el
// total del partido. RH1: la 1ª parte con el partido entero.
const RPP = { 'g|sot': .95, 'g|sh': .51, 'sh|sot': .7, 'f|y': .6, 'g|as': .02, 'f|fs': .23, 'fs|y': .12, 'fs|sh': .27, 'fs|sot': .23, 'fs|g': .19 };
// faltas recibidas de un jugador y faltas del rival (o del partido)
const RPSO = { fs: ['f', .25, .17] };
const RPT = { g: [.56, .4, .42, .3], as: [.55, .4, .39, .3], sot: [.22, .14, .16, .1], sh: [.12, .04, .08, .05], f: [0, 0, 0, 0], y: [0, 0, -.05, 0] };
const RPS = { sot: ['sot', .41], sh: ['sot', .3], f: ['f', .31], y: ['y', .35] };
const RAB = { g: 0, c: -.28, y: .17, sot: -.03, f: .06 }, RTOT = { g: .62, c: .61, y: .79, sot: .7, f: .7 }, RH1 = { g: .85, c: .7, y: .7 };
// cada apuesta como una variable (P: jugador; T: estadística de un equipo o del partido; W: diferencia de goles;
// D: empate; B: ambos marcan; C: quién saca más córners) y su sentido (s: 1 si es «más», «sí» o a favor del local)
function cvar(m, o) {
  if (m.isP) return { v: { t: 'P', pid: m.pid, st: m.st, side: m.side }, s: o[0] === 'u' ? -1 : 1 };
  if (m.kind === 'res') return o === '1' || o === '1X' ? { v: { t: 'W' }, s: 1 } : o === '2' || o === 'X2' ? { v: { t: 'W' }, s: -1 } : o === 'X' ? { v: { t: 'D' }, s: 1 } : null;
  if (m.k === 'btts') return { v: { t: 'B' }, s: o === 'si' ? 1 : -1 };
  if (m.kind === 'cw') return o === 'eq' ? null : { v: { t: 'C' }, s: o === 'A' ? 1 : -1 };
  if (m.th && m.st) return { v: { t: 'T', st: m.st, who: m.who, per: m.p === '1' ? '1' : 'ft' }, s: o[0] === 'u' ? -1 : 1 };
  return null;
}
function crho(a, b) {
  if (a.t > b.t) [a, b] = [b, a];
  const sd = x => x === 'A' ? 1 : x === 'B' ? -1 : 0, k = a.t + b.t, h1 = x => x.per === '1' ? .7 : 1;
  if (k === 'PP') return a.pid !== b.pid ? 0 : a.st === b.st ? .99 : RPP[a.st + '|' + b.st] ?? RPP[b.st + '|' + a.st] ?? 0;
  if (k === 'PT') {
    if (b.st === 'g') return h1(b) * (b.who === 'tot' ? RPT[a.st]?.[1] ?? 0 : b.who === a.side ? RPT[a.st]?.[0] ?? 0 : 0);
    const zo = RPSO[a.st]; if (zo) return zo[0] !== b.st ? 0 : h1(b) * (b.who === 'tot' ? zo[2] : b.who !== a.side ? zo[1] : 0);
    const z = RPS[a.st]; if (!z || z[0] !== b.st) return 0;
    return h1(b) * (b.who === a.side ? z[1] : b.who === 'tot' ? z[1] * .7 : 0);
  }
  if (k === 'PW') return sd(a.side) * (RPT[a.st]?.[2] ?? 0);
  if (k === 'BP') return RPT[b.st]?.[3] ?? 0;
  if (k === 'DP') return b.st === 'g' || b.st === 'as' ? -.2 : 0;
  if (k === 'TT') {
    if (a.st !== b.st) {
      const pr = [a.st, b.st].sort().join('|'), base = pr === 'g|sot' ? .57 : pr === 'f|y' ? .36 : 0;
      if (!base) return 0;
      return base * (a.who === b.who ? 1 : a.who === 'tot' || b.who === 'tot' ? .7 : 0) * (a.per === b.per ? 1 : .7);
    }
    const w = a.who === b.who ? (a.per === b.per ? .99 : 1) : a.who === 'tot' || b.who === 'tot' ? RTOT[a.st] ?? .7 : RAB[a.st] ?? 0;
    return w * (a.per === b.per ? 1 : RH1[a.st] ?? .7);
  }
  if (k === 'TW') return h1(a) * (a.st === 'g' ? (a.who === 'tot' ? .2 : sd(a.who) * .75) : a.st === 'sot' ? sd(a.who) * .45 : a.st === 'y' ? sd(a.who) * -.09 : 0);
  if (k === 'DT') return b.st === 'g' ? h1(b) * (b.who === 'tot' ? -.5 : -.15) : 0;
  if (k === 'BT') return b.st === 'g' ? h1(b) * (b.who === 'tot' ? .76 : .46) : 0;
  if (k === 'BW') return -.2;
  if (k === 'BD') return .1;
  if (k === 'CT') return b.st === 'c' && b.who !== 'tot' ? sd(b.who) * .6 * h1(b) : 0;
  return 0;
}
const gKey = b => b.lg + '|' + b.h + '|' + b.a;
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
// los números de unas apuestas de fútbol y cómo están atados (para impOf)
function consOf(g) {
  const cs = csNew(), T = (w, st, per = 'ft') => `T|${w}|${st}|${per}`, pl = {}, gA = T('A', 'g'), gB = T('B', 'g');
  for (const x of g) {
    const m = x.m, o = x.b.o;
    if (m.isP) { csLim(cs, `P|${m.pid}|${m.st}`, o); pl[m.pid] = m.side; }
    else if (m.kind === 'res') { if (o === '1') cs.df.push([gA, gB, 1]); else if (o === '2') cs.df.push([gB, gA, 1]); else if (o === 'X') cs.df.push([gA, gB, 0], [gB, gA, 0]); else if (o === '1X') cs.df.push([gA, gB, 0]); else if (o === 'X2') cs.df.push([gB, gA, 0]); }
    else if (m.k === 'btts') { if (o === 'si') cs.b.push([gA, 1, null], [gB, 1, null]); else cs.z1.push([gA, gB]); }
    else if (m.kind === 'cw') { const a = T('A', 'c'), b = T('B', 'c'); if (o === 'A') cs.df.push([a, b, 1]); else if (o === 'B') cs.df.push([b, a, 1]); else cs.df.push([a, b, 0], [b, a, 0]); }
    else if (m.th && m.st) csLim(cs, T(m.who, m.st, m.p === '1' ? '1' : 'ft'), o);
  }
  for (const st of ['g', 'c', 'y', 'sot', 'f']) {
    for (const p of ['ft', '1', '2']) cs.eq.push([T('tot', st, p), [[1, T('A', st, p)], [1, T('B', st, p)]]]);
    for (const w of ['A', 'B', 'tot']) cs.eq.push([T(w, st), [[1, T(w, st, '1')], [1, T(w, st, '2')]]]);
  }
  for (const pid of Object.keys(pl)) { const P = st => `P|${pid}|${st}`; cs.ge.push([P('sh'), [[1, P('sot')]]], [P('sot'), [[1, P('g')]]]); }
  for (const side of ['A', 'B']) for (const st of ['g', 'sot', 'y', 'f']) {
    const ps = Object.keys(pl).filter(pid => pl[pid] === side).map(pid => [1, `P|${pid}|${st}`]); if (ps.length) cs.ge.push([T(side, st), ps]);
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
  if (!n) return `<aside class="card slip" id="boleto">${head}<p class="empty">Pulsa una cuota para añadir la apuesta. Puedes juntar apuestas de partidos y competiciones distintos.</p></aside>`;
  const li = x => {
    if (x.miss) return `<li class="sli"><div class="slt"><b>${esc(x.A.n)} - ${esc(x.B.n)}</b><span class="mut">Cargando…</span></div><button type="button" class="x" data-srm="${esc(x.key)}" aria-label="Quitar">${ICON.x}</button></li>`;
    const val = x.q != null && x.fair != null && x.q > x.fair;
    return `<li class="sli"><div class="slt"><small class="mut">${esc(x.when)}</small><b>${esc(x.A.n)} - ${esc(x.B.n)}</b><span>${esc(mName(x.m, x.A, x.B))}: <b>${esc(x.lab)}</b></span>${tag(x)}${x.av ? `<small class="avt l${x.av.lv}">${esc(x.av.txt)}</small>` : ''}
      <small class="mut">${x.p == null ? 'Sin datos para calcularla' : `Probabilidad ${pTxt(x.p)} · cuota justa ${f2(x.fair)}`}</small>
      <span class="sv" data-sv="${esc(x.key)}">${val ? '<em class="val">Tu cuota paga más que la justa: tiene valor</em>' : ''}</span></div>
      <div class="slq"><label><span>Cuota${x.real != null && x.b.q == null ? ' (casa)' : ''}</span><input type="text" inputmode="decimal" data-sq="${esc(x.key)}" value="${esc(x.b.q ?? '')}" placeholder="${(x.real ?? x.est) == null ? '' : f2(x.real ?? x.est)}" aria-label="${esc(`Cuota de ${x.lab}; si la dejas vacía se usa la ${x.real != null ? `de ${x.by}` : 'aproximada'}, ${(x.real ?? x.est) == null ? 'sin datos' : f2(x.real ?? x.est)}`)}"></label>
      <button type="button" class="x" data-srm="${esc(x.key)}" aria-label="${esc(`Quitar ${x.lab} de ${x.A.n} - ${x.B.n}`)}">${ICON.x}</button></div></li>`;
  };
  return `<aside class="card slip" id="boleto">${head}
    ${seg('bm', [['c', 'Combinada'], ['s', 'Sistema'], ['m', 'Sencillas']], M0, 'Tipo de apuesta')}
    <p class="mut snote">${M0 === 'c' ? 'Combinada: hay que acertarlas todas y las cuotas se multiplican.' : M0 === 's' ? 'Sistema: varias combinadas más pequeñas a la vez.' : 'Sencillas: cada apuesta va por separado, con el mismo importe cada una.'}</p>
    ${relBox(C0)}${sysBox(C0)}
    <ol class="sl">${it.map(li).join('')}</ol>
    <label class="stk2"><span>${M0 === 'c' ? 'Importe' : M0 === 's' ? 'Importe por combinación' : 'Importe por apuesta'}</span><input type="text" inputmode="decimal" id="bstake" value="${esc(String(S.bs ?? ''))}"><b>€</b></label>
    <div id="stot" class="stot" aria-live="polite">${slipTotals(it)}</div>
    <p class="mut snote">Si escribes la cuota de tu casa, se usa esa; si no, la de ${it.some(x => x.real != null) ? 'la casa (o, si no la da, la aproximada)' : 'nuestro cálculo (la gris)'}.</p>
    ${cbSaveBox(it)}</aside>`;
}
function vBets(L) {
  if (S.bx === 'g') { vGen(L); return; }
  if (L.teams.length < 2 || S.ab[L.id].length < 2) { app.innerHTML = `<section class="green"><div class="wrap">${eyebrow(L)}<h1>Apuestas</h1>${modeTabs('m')}</div></section><div class="wrap sec"><p class="empty">Todavía no hay equipos en esta competición.</p></div>${slipCard()}`; return; }
  const [ca, cb] = S.ab[L.id], A = TT(ca), B = TT(cb), cF = betCtx(L.id, ca, cb, true), c = betCtx(L.id, ca, cb), tab = BT.some(t => t[0] === S.bt) ? S.bt : 'main';
  const inSlip = new Set(S.slip.map(slipKey)), few = Math.min(c.la.length, c.lb.length);
  const gO = oddsOf(L.id, ca, cb), books = booksOf(gO);   // cuotas reales de la casa para este partido, si las hay
  // cada botón: la cuota (la de la casa si la da; si no, la aproximada, que es fija) y el porcentaje de veces que pasó
  const btn = (m, o, lab, short) => {
    const p = betP(cF, m, o), h = histP(c, m, o), key = [L.id, ca, cb, m.k, o].join('|');
    const ro = realOdd(gO, m, o), odd = ro?.odd ?? (p == null ? null : oddOf(m, p));
    return `<button type="button" class="bo${ro ? ' real' : ''}" data-bet="${esc(key)}" aria-pressed="${inSlip.has(key)}" ${odd == null ? 'disabled' : ''} aria-label="${esc(`${mName(m, A, B)}: ${lab}. ${odd == null ? 'Sin datos' : `${ro ? `Cuota de ${ro.by}` : 'Cuota aproximada'} ${f2(odd)}`}${h == null ? '' : `. Se dio en el ${pTxt(h)} de los partidos elegidos`}`)}"><span>${esc(short ?? lab)}</span><b class="num">${odd == null ? '—' : f2(odd)}</b><small>${h == null ? (ro ? 'casa' : '') : pTxt(h)}</small></button>`;
  };
  const cards = tab === 'jug' ? playersTab(L, cF, A, B, btn) : BM.filter(m => m.t === tab).map(m => `<article class="card bmk"><h3>${esc(mName(m, A, B))}</h3>${m.th
    ? m.th.map(x => `<div class="bou"><span class="bl num">${f1(x)}</span>${btn(m, 'o' + x, `Más de ${f1(x)}`, 'Más')}${btn(m, 'u' + x, `Menos de ${f1(x)}`, 'Menos')}</div>`).join('')
    : `<div class="brow">${(sh => betOpts(m, A, B).map(([o, lab], i) => btn(m, o, lab, sh[i][1])))(betOpts(m, A, B, 's')).join('')}</div>`}</article>`).join('');
  const win = S.bn ? `sus últimos ${S.bn} partidos` : 'sus partidos de esta temporada';
  const n = S.slip.length, it = n ? slipItems() : [], tot = it.filter(x => x.odd != null);
  app.innerHTML = `<section class="green"><div class="wrap">${eyebrow(L)}
    <h1>${esc(A.n)} <span class="vs">vs</span> ${esc(B.n)}</h1>${modeTabs('m')}
    ${nextStrip(L, 'apostar')}
    <div class="pick"><label class="fld"><span>Equipo A</span><select id="selA">${tOpts(L, ca)}</select></label>
     <button type="button" class="ic" id="swap" aria-label="Intercambiar equipos">${ICON.swap}</button>
     <label class="fld"><span>Equipo B</span><select id="selB">${tOpts(L, cb)}</select></label></div>
    <div class="ctrls">${seg('bn', [[5, 'Últimos 5'], [10, 'Últimos 10'], [0, 'Temporada']], S.bn, 'Partidos con los que se calcula', 'k')}
     ${seg('bv', [['all', 'Casa y fuera'], ['split', `${esc(A.ab)} en casa · ${esc(B.ab)} fuera`]], S.bv, 'Campo', 'k')}${segCs(L)}</div>
    ${books.length ? `<p class="atn">Este partido tiene <b>cuotas reales de ${yJoin(books.map(esc))}</b> (con el borde y un punto azules, y debajo el porcentaje como en las demás): resultado, doble oportunidad, goles y quién marca. Son las que ves en esos botones. En lo demás, la cuota es la <b>aproximada</b> de nuestro cálculo.</p>` : ''}
    <p class="atn">${books.length ? 'El resto de botones tiene' : 'Cada botón tiene'} la <b>cuota aproximada</b>, que es fija (se calcula siempre igual, con la fuerza de cada equipo y sus últimos partidos, y no cambia con estos botones), y al lado el <b>porcentaje</b> de partidos en que se dio en ${win}${scopeOf(L) === 'all' ? ' en todas sus competiciones' : ` en ${esc(L.short)}`}${S.bv === 'split' ? ` (${esc(A.ab)} en casa y ${esc(B.ab)} fuera)` : ''}, la media de los dos equipos. Las cuotas son una estimación, no las de una casa de apuestas.</p>
  </div></section>
  <section class="wrap sec"><div class="bgrid"><div class="bmain">
    ${few < 4 ? `<p class="swarn">${esc(c.la.length < c.lb.length ? A.n : B.n)} solo tiene ${plural(few, 'partido')} con estos filtros: los porcentajes salen de muy pocos partidos.</p>` : ''}
    <div class="seg btabs" role="group" aria-label="Mercados">${BT.map(([v, t]) => `<button type="button" data-k="bt" data-v="${v}" aria-pressed="${tab === v}">${t}</button>`).join('')}</div>
    ${tab === 'jug' ? cards : `<div class="bgr">${cards}</div>`}
    <details class="card bhow"><summary>¿Cómo se calcula la cuota?</summary>
    <p>La cuota es fija: no depende de los botones de arriba. Esos botones solo cambian el porcentaje que sale al lado de cada cuota, que es en cuántos de los partidos elegidos se dio (la media de los dos equipos).</p>
    <p><b>Resultado y goles.</b> Se calculan los goles que se espera que marque cada equipo y, con ellos, la probabilidad de cada marcador (1-0, 1-1, 2-1…). Los goles esperados salen sobre todo (tres cuartas partes) de la fuerza de cada equipo en ${esc(L.short)} durante el último año, teniendo en cuenta contra quién jugó: ganar al líder vale más que ganar al último. El resto sale de sus 10 últimos partidos. Comparado con las cuotas de una casa de apuestas grande en 105 partidos, se queda a unos 4 puntos de su probabilidad.</p>
    <p><b>Córners, tarjetas, faltas, tiros y penaltis.</b> Igual: cuántos saca o hace cada equipo y cuántos concede, teniendo en cuenta contra quién jugó y con los partidos recientes pesando más. En los totales del partido (sobre todo córners, córners y amarillas de la 1ª parte y penaltis) se acerca bastante a lo normal en la liga: probado con 3.304 partidos ya jugados de 8 ligas (con los datos de antes de cada uno), el total cambia mucho menos de un partido a otro de lo que dice la fuerza de cada equipo, porque el que domina saca más córners y el otro menos.</p>
    <p><b>Jugadores.</b> Se mira lo que hace cada jugador por minuto en sus últimos ${PWIN} partidos jugados (suavizado con lo normal en su posición), con los minutos que suele jugar (unos días juega el partido entero y otros sale al final) y, en goles, asistencias y tiros, con lo que concede el rival (en las faltas recibidas, con las faltas que suele hacer el rival). Revisado con 26.865 partidos de jugadores ya jugados de 8 ligas: las probabilidades salen como luego pasan. En amarillas y faltas cuenta poco el jugador y mucho lo normal: un jugador con varias amarillas no ve otra tanto como parece.</p>
    <p><b>Cuotas de la casa.</b> Cuando ESPN publica las de Bet365 (o, si no, las de DraftKings) de un partido, en el resultado, la doble oportunidad, los goles (en la línea que da la casa) y «marca gol» se usan esas, marcadas con el borde y un punto azules. Se actualizan dos veces al día, así que en tu casa pueden haber cambiado un poco.</p>
    <p>La <b>cuota justa</b> es 100 entre la probabilidad (un 50% es una cuota de 2,00). Las casas se quedan un margen, así que la <b>cuota aproximada</b> que ves es la justa con el margen que suelen poner (lo que se quedan DraftKings y Bet365 en cada mercado): a la probabilidad se le suman de 3,5 a 5 puntos en las apuestas de dos opciones (más o menos, sí o no; un 50% sale a entre 1,82 y 1,87) y unos 2,5 en las de tres (resultado, quién saca más córners). En las de jugadores las casas se quedan mucho más, y aquí también: 5 o 6 puntos en gol, asistencia y tarjeta, y en tiros, tiros a puerta y faltas hasta 14, 17 y 22 puntos en las más dudosas (1 o más tiros al 53% paga 1,48). Como en las casas, el margen pesa más en las cuotas altas. En lo muy improbable se suma menos (en las de equipos, como mucho otro tanto: un 1% paga 50; en las de jugadores, entre 33 y 40). Si en tu casa pagan más que la justa, la apuesta tiene valor.</p></details>
    <button type="button" class="more ato" data-nxc="${esc(ca)}|${esc(cb)}">${ICON.bars}Ver las estadísticas de este partido en Analizar</button>
  </div>${slipCard()}</div></section>
  ${n ? `<div class="sbar"><button type="button" data-sgo>${ICON.ticket}<span>Boleto · ${plural(n, 'apuesta')}</span><b>${slipBar(it)}</b></button></div>` : ''}`;
  $('#selA').value = ca; $('#selB').value = cb;
}

/* ---------- Generador: apuestas sueltas de los días, competiciones y partidos que se elijan, con los datos de «Por partido» ---------- */
// Igual que el de la NBA. Recorre todos los botones de «Por partido» de los partidos elegidos (todos los mercados y
// líneas de equipos y las de jugadores) y se queda con los que se dieron en al menos el porcentaje elegido: el mismo
// porcentaje que enseña «Por partido» (lo que pasó en los 5 o 10 últimos partidos o en la temporada, en casa y fuera o
// solo en casa el local y fuera el visitante; en los equipos, la media de los dos). La cuota es la misma (fija). Salen
// las de cuota más alta. Las de 1,01 (más del 96%, GMAX), que las casas casi nunca ofrecen, se quitan.
// GMIN: minutos por partido (media de sus 10 últimos) para que salga un jugador: las casas ofrecen sobre todo titulares.
// GBT: lo que acertaron en la prueba con días ya jugados (cada uno solo con los datos de antes, 10 apuestas al día,
// «Casa y fuera»): [Todo, Jugadores, Equipos][porcentaje] = [últimos 5, últimos 10, temporada].
// La prueba: 73 días de esta temporada de las 8 ligas principales (las de ese día, juntas).
const GMAX = .96, GPCT = [60, 70, 80, 90, 100], GMIN = 45, GDAYS = 73;
const GBT = {"all":{"60":[19,31,34],"70":[37,47,45],"80":[41,55,55],"90":[59,66,68],"100":[60,70,68]},"p":{"60":[23,32,35],"70":[42,46,49],"80":[42,54,56],"90":[59,64,66],"100":[59,68,67]},"t":{"60":[33,44,43],"70":[45,52,51],"80":[51,64,62],"90":[64,78,76],"100":[78,87,84]}};
// GBTOU: lo mismo con solo las de «Más de» (o) o solo las de «Menos de» (u).
const GBTOU = { o: {"all":{"60":[23,31,37],"70":[44,48,47],"80":[42,54,57],"90":[61,65,67],"100":[60,69,69]},"p":{"60":[23,32,35],"70":[42,46,49],"80":[42,54,56],"90":[59,64,66],"100":[59,68,67]},"t":{"60":[39,49,46],"70":[53,60,57],"80":[57,68,66],"90":[69,81,81],"100":[82,89,87]}}, u: {"all":{"60":[39,47,46],"70":[47,54,56],"80":[57,69,68],"90":[69,79,79],"100":[80,87,86]},"t":{"60":[39,47,46],"70":[47,54,56],"80":[57,69,68],"90":[69,79,79],"100":[80,87,86]}} };
const gbt = (type, pct, bn, ou = 'all') => (ou === 'all' ? GBT : GBTOU[ou])?.[type]?.[pct]?.[bn === 5 ? 0 : bn === 10 ? 1 : 2] ?? null;
const modeTabs = bx => `<div class="atabs" role="group" aria-label="Apuestas">${[['m', ICON.ticket, 'Por partido', 'Las cuotas de un partido'], ['g', ICON.pct, 'Generador', 'Apuestas sueltas por porcentaje']].map(([v, ic, t, x]) =>
  `<button type="button" data-k="bx" data-v="${v}" aria-pressed="${bx === v}">${ic}<span><b>${t}</b><small>${x}</small></span></button>`).join('')}</div>`;
const gkey = f => [f.lg, f.h, f.a].join('|');
// competiciones con partidos en los próximos 7 días (según el índice, sin cargar sus datos)
function genComps() {
  const now = Date.now(), lim = now + 7 * 864e5;
  return compsOrdered().filter(c => (c.nx ?? []).some(d => { const t = Date.parse(d); return t > now && t < lim; }));
}
// competiciones elegidas (ninguna: la de arriba si juega esos días; si no, la primera que juega)
function genLgs() {
  const av = genComps(), ids = new Set(av.map(c => c.id)), ch = (S.gl ?? []).filter(id => ids.has(id));
  return { av, lgs: ch.length ? ch : ids.has(S.lg) ? [S.lg] : av.slice(0, 1).map(c => c.id) };
}
// días con partidos por jugar en esas competiciones (día de aquí)
function slates(lgs) {
  const now = Date.now(), by = new Map();
  for (const id of lgs) for (const n of C[id]?.next ?? []) if (n.dt.getTime() > now && n.dt.getTime() < now + 7 * 864e5) { const k = ymdL(n.dt); if (!by.has(k)) by.set(k, []); by.get(k).push({ ...n, lg: id }); }
  const today = ymdL(new Date()), tmr = ymdL(new Date(Date.now() + 864e5));
  return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, fx]) => {
    const d = fx[0].dt;
    return { k, fx, wd: d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }), lab: k === today ? 'Hoy' : k === tmr ? 'Mañana' : cap(d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }).replace('.', '')) };
  });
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
const CST = { g: ['g'], as: ['g'], sot: ['sot'], sh: ['sh'], c: ['c'], fs: ['f'] };
const CSN = { g: 'goles', sot: 'tiros a puerta', sh: 'tiros', c: 'córners', f: 'faltas' };
// en las faltas recibidas, el rival cuenta por las faltas que hace (no por las que permite)
const CMADE = { fs: true };
function ctxKit(L, sc) {
  const K = { al: {}, lg: {}, c: {}, rw: {} };
  // lo que permite un equipo (o, con mk, lo que hace) de una estadística en sus 10 últimos
  K.allowed = (t, st, mk = false) => { const k = (mk ? 'F' : '') + t + st; return k in K.al ? K.al[k] : (K.al[k] = mean(pick(L, t, 10, 'all', sc).map(x => V(mk ? x.F : x.A, st, 'ft')).filter(v => v != null))); };
  K.z = (t, st, mk = false) => {
    const lg = K.lg[(mk ? 'F' : '') + st] ??= (() => { const v = L.teams.map(x => K.allowed(x.id, st, mk)).filter(v => v != null), m = mean(v); return { m, sd: Math.sqrt(mean(v.map(x => (x - m) ** 2)) ?? 0) || 1 }; })();
    const a = K.allowed(t, st, mk); return a == null || lg.m == null ? 0 : clamp1((a - lg.m) / lg.sd / 2);
  };
  K.row = t => t in K.rw ? K.rw[t] : (K.rw[t] = L.type === 'cup' ? null : table(L).flatMap(g => g.rows).find(r => r.T.id === t) ?? null);
  // fuerza: puntos por partido de la temporada (en todas las competiciones), de 0 a 1
  K.str = t => { const l = pick(L, t, 0, 'all', 'all'), u = l.length >= 5 ? l : pick(L, t, 15, 'all', 'all'); return u.length ? u.reduce((s, x) => s + (x.res === 'V' ? 3 : x.res === 'E' ? 1 : 0), 0) / u.length / 3 : .5; };
  K.rank = t => { const r = K.row(t); return r ? `${r.pos}º en la liga` : ''; };
  K.rec = t => { const l = pick(L, t, 5, 'all', 'all'), n = k => l.filter(x => x.res === k).length; return `${TT(t).ab} ${n('V')}V ${n('E')}E ${n('D')}D`; };
  K.cs = (f, n) => K.c[f.id + '|' + n] ??= { L, h: f.h, a: f.a, sc, sp: false, la: pick(L, f.h, n, 'all', sc), lb: pick(L, f.a, n, 'all', sc) };
  return K;
}
function pRate(L, m, o, t, sc, n) {
  const i = PIX[m.st], ap = papps(L, m.pid, t, sc).filter(z => z.l[i] != null).slice(0, n); if (ap.length < 3) return null;
  const ov = ap.filter(z => z.l[i] > +o.slice(1)).length / ap.length;
  return o[0] === 'u' ? 1 - ov : ov;
}
function ctxOf(f, m, o, K, L, sc) {
  const A = f.h, B = f.a, t = m.isP ? (m.side === 'A' ? A : B) : null;
  const h5 = m.isP ? pRate(L, m, o, t, sc, 5) : histP(K.cs(f, 5), m, o), h15 = m.isP ? pRate(L, m, o, t, sc, 15) : histP(K.cs(f, 15), m, o);
  const r = h5 == null || h15 == null ? 0 : clamp1((h5 - h15) / .4);
  // fz: apuestas en las que cuenta sobre todo la fuerza de los dos (resultado y doble oportunidad)
  let side = null, sg = 0, sts = null, cw = false;
  const fz = m.kind === 'res';
  if (m.isP) { side = m.side; sg = 1; sts = CST[m.st] ?? null; }
  else if (m.kind === 'res') side = o === '1' || o === '1X' ? 'A' : o === '2' || o === 'X2' ? 'B' : null;
  else if (m.kind === 'cw') { side = o === 'A' ? 'A' : o === 'B' ? 'B' : null; sg = 1; sts = ['c']; cw = true; }
  else if (m.k === 'btts') { sg = o === 'si' ? 1 : -1; sts = ['g']; }
  else if (m.th) { sg = o[0] === 'o' ? 1 : -1; sts = CST[m.st] ?? null; side = m.who === 'tot' ? null : m.who; }
  const mk = !!(m.isP && CMADE[m.st]), own = side === 'A' ? A : B, opp = side === 'A' ? B : A, zz = tt => mean(sts.map(s => K.z(tt, s, mk)));
  const rk = x => `rival: ${TT(x).ab}${K.rank(x) ? ', ' + K.rank(x) : ''}`;
  let v = 0, rv = '';
  if (side && fz) { v = clamp1((K.str(own) - K.str(opp)) * 2.5); rv = rk(opp); }
  else if (side && sts) {
    // lo que permite el rival de esa estadística y, un poco, lo fuerte que es cada equipo
    const q = cw ? clamp1(zz(opp) - zz(own)) : zz(opp); v = sg * (cw ? q : .7 * q + .3 * clamp1((K.str(own) - K.str(opp)) * 2.5));
    rv = `${rk(opp)}${Math.abs(q) >= .25 ? `, de los que ${q > 0 ? 'más' : 'menos'} ${CSN[sts[0]]} ${mk ? 'hacen' : 'permiten'}` : ''}`;
  } else if (side) {
    // tarjetas y faltas: el más flojo suele hacer más faltas y ver más tarjetas
    v = sg * -.3 * clamp1((K.str(own) - K.str(opp)) * 2.5); rv = rk(opp);
  }
  else if (sts) { const q = (zz(A) + zz(B)) / 2; v = sg * q; if (Math.abs(q) >= .25) rv = `los dos permiten ${q > 0 ? 'más' : 'menos'} ${CSN[sts[0]]} que la media`; }
  const rc = side ? `racha ${K.rec(own)}` : `racha ${K.rec(A)} y ${K.rec(B)}`;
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
  const out = [], KK = {};
  for (const f of fx) {
    const L = C[f.lg], cf = betCtx(f.lg, f.h, f.a, true), ch = betCtx(f.lg, f.h, f.a, false); if (!L || !cf || !ch) continue;
    const A = TT(f.h), B = TT(f.a), g = gkey(f), gO = oddsOf(f.lg, f.h, f.a), K = KK[f.lg] ??= ctxKit(L, ch.sc);
    const add1 = (m, ov, who, lab, ex) => {
      const h = histP(ch, m, ov); if (h == null || h < o.pct - 1e-9) return;
      const p = betP(cf, m, ov); if (p == null || p > GMAX) return;
      const ro = realOdd(gO, m, ov), odd = ro?.odd ?? oddOf(m, p), cx = ctxOf(f, m, ov, K, L, ch.sc);
      out.push({ f, m, o: ov, p, h, who, lab, odd, real: !!ro, cx, sc: odd * (1 + CTXW * cx.v), ...ex });
    };
    const fewT = { few: teamFew(ch, A, B) };
    // resultado y doble oportunidad cuentan como el mismo mercado (en el boleto solo cabe una de las dos)
    for (const m of BM) for (const [ov, t] of betOpts(m, A, B)) add1(m, ov, g + '|' + (m.k === 'dc' ? 'res' : m.k), `${mName(m, A, B)}: ${t}`, fewT);
    // jugadores: los que jugaron el último partido de su equipo (si no, puede que estén lesionados) y suelen jugar
    for (const [side, t, Tm] of [['A', f.h, A], ['B', f.a, B]]) {
      const lastId = pick(L, t, 1, 'all', cf.sc)[0]?.m.id;
      for (const q of betPlayers(L, t, cf.sc)) {
        // los no convocados o que pueden estar sancionados, no; los que no jugaron el último partido, solo si son titulares
        const av = avail(L, q.pid, t, cf.sc, f, f.lg);
        if (av?.lv === 2 || q.em < GMIN || (q.ap[0].x.m.id !== lastId && av?.lv !== 0)) continue;
        const ex = { av, few: playerFew(L, q.pid, t, cf.sc) };
        for (const z of PBM) { const m = pmk(`p.${z.k}.${side}.${q.pid}`); for (const [ov, lab] of z.opts) add1(m, ov, q.pid + '|' + z.k, `${pinfo(q.pid).name} (${Tm.ab}): ${lab}`, ex); }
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
  const games = new Set(l.map(z => gkey(z.f))).size, capG = Math.max(2, Math.ceil(n / Math.max(1, games)));
  // como mucho una de cada jugador: en las casas, dos del mismo jugador no van en la misma combinada
  const out = [], used = new Set(), perG = {};
  for (const lim of [capG, 99]) for (const z of l) {
    if (out.length >= n) break;
    const g = gkey(z.f), pk = z.m.isP ? g + '|P|' + z.m.pid : null;
    if (used.has(z.who) || used.has(pk) || (perG[g] ?? 0) >= lim) continue;
    out.push(z); used.add(z.who); if (pk) used.add(pk); perG[g] = (perG[g] ?? 0) + 1;
  }
  return out.sort(byQ);
}
const genKey = z => [z.f.lg, z.f.h, z.f.a, z.m.k, z.o].join('|');
// el porcentaje, como en «Por partido» (en los jugadores, también cuántos partidos de cuántos)
const genHit = z => {
  if (!z.m.isP) return pTxt(z.h);
  const c = betCtx(z.f.lg, z.f.h, z.f.a, false), n = Math.min(S.bn || 999, papps(c.L, z.m.pid, z.m.side === 'A' ? z.f.h : z.f.a, c.sc).length);
  return `${pTxt(z.h)} (${Math.round(z.h * n)} de ${n})`;
};
// competiciones, días y partidos elegidos (sin ninguno: el primer día y todos sus partidos)
function genSel() {
  const { av, lgs } = genLgs(), sl = slates(lgs), ks = new Set(S.gds.map(String));
  let days = sl.filter(x => ks.has(x.k)); if (!days.length) days = sl.slice(0, 1);
  const fx = days.flatMap(x => x.fx).sort((a, b) => a.dt - b.dt), gs = new Set(S.gg.map(String)), ch = fx.filter(f => gs.has(gkey(f)));
  return { av, lgs, sl, days, fx, games: ch.length ? ch : fx, some: ch.length > 0, gs };
}
const yJoin = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a.at(-1) : a[0] ?? '';
// «Cambiar»: esa apuesta se quita (S.gx guarda su mercado, o la estadística del jugador) y en su sitio entra la siguiente
// de cuota más alta que cumpla lo mismo. La lista recuerda su orden (S.gord) para que la nueva ocupe el hueco. Si se
// cambian los ajustes de arriba, se empieza de cero.
// «Estadísticas» del generador: solo las que ofrecen las casas de apuestas (t: solo equipos, p: solo jugadores, b: las dos)
const GST = [['res', 'Resultado', 't'], ['btts', 'Ambos marcan', 't'], ['g', 'Goles', 'b'], ['c', 'Córners', 't'], ['y', 'Tarjetas', 'b'], ['f', 'Faltas', 'b'], ['fs', 'Faltas recibidas', 'p'], ['sot', 'Tiros a puerta', 'b'], ['sh', 'Tiros', 'p'], ['as', 'Asistencias', 'p'], ['pen', 'Penalti', 't']];
const gStat = m => m.isP ? m.st : m.k === 'res' || m.k === 'dc' ? 'res' : m.k === 'cw' ? 'c' : m.kind === 'yn' ? m.k : m.st;
const gPer = m => m.p === '1', GPE = [['all', 'Todo'], ['ft', 'Partido entero'], ['per', '1ª parte']];
// las que se ven con el «Tipo» elegido y, de ellas, las marcadas (ninguna = todas)
const gStats = () => GST.filter(x => S.gt === 'all' || x[2] === 'b' || x[2] === S.gt);
const gSel = () => { const v = new Set(gStats().map(x => x[0])); return S.gst.filter(k => v.has(k)); };
function gOk() {
  const sel = new Set(gSel()), pe = S.gt === 'p' ? 'all' : S.gpe;
  return z => (!sel.size || sel.has(gStat(z.m))) && (pe === 'all' || (pe === 'per') === gPer(z.m));
}
function genList(G) {
  const sig = JSON.stringify([G.games.map(gkey), S.gn, S.gp, S.bn, S.bv, S.gt, S.gou, gSel().sort(), S.gt === 'p' ? 'all' : S.gpe, S.gav]);
  if (S.gsig !== sig) { S.gsig = sig; S.gx = []; S.gord = []; }
  const ex = new Set(S.gx), ok = gOk(), base = genPick(genCands(G.games, { pct: S.gp / 100 }).filter(z => !ex.has(z.who) && (S.gou === 'all' || z.o[0] === S.gou) && ok(z) && (S.gav === 'all' || !(z.av?.lv || z.few))), S.gn, S.gt);
  const by = new Map(base.map(z => [genKey(z), z])), fresh = base.filter(z => !S.gord.includes(genKey(z))), out = [];
  for (const k of S.gord) { if (by.has(k)) out.push(by.get(k)); else if (fresh.length) out.push(fresh.shift()); }
  out.push(...fresh); S.gord = out.map(genKey);
  return out;
}
let GEN = [];
// «Analizar» de cada apuesta: abre su partido en Analizar con los mismos partidos que el generador («Porcentaje con» y
// «Campo») y baja hasta su estadística, en gráfica y con la línea de la apuesta, o hasta la ficha del jugador.
// Resultado, doble oportunidad y ambos marcan van a «Resultados». GX: la línea de la apuesta (en la tarjeta, aunque
// no sea de las suyas); GOTO: a dónde bajar cuando Analizar esté pintado.
let GX = null, GOTO = null;
const ANK = { gt: 'gt', g1: 'gt', gA: 'gf', gB: 'gf', ct: 'ct', c1: 'ct', cw: 'cw', cA: 'cf', cB: 'cf', yt: 'yt', y1: 'yt', yA: 'yf', yB: 'yf', fp: 'fp', sp: 'sf', sA: 'sf', sB: 'sf', pen: 'pt' };
function genAn(z) {
  const { lg, h, a } = z.f, m = z.m, o = z.o;
  if (S.lg !== lg) setComp(lg);
  S.ab[lg] = [h, a]; S.open = null; S.n = S.bn; S.venue = S.bv; GX = null;
  if (m.isP) {
    S.at = 'pl'; S.dn = S.bn; S.sqt = m.side === 'A' ? 0 : 1; S.xp = { c: 'c', id: m.pid }; S.dk = m.st; S.dx = +o.slice(1); S.dv = 'chart';
    GOTO = [`[data-xp="${CSS.escape('c|' + m.pid)}"]`, '.squad']; return;
  }
  S.at = 'st'; const k = ANK[m.k];
  if (!k) { GOTO = ['#an-res']; return; }
  const pk = 'c' + k;
  if (!S.show.includes(k)) S.show = [...S.show, k]; S.hid = S.hid.filter(x => x !== k);
  delete S.cn[pk]; if (m.p) S.per[pk] = m.p; else delete S.per[pk];
  // GX.sw: en las apuestas de un equipo, el porcentaje del generador mira también a los rivales del otro equipo
  const ab = h + '|' + a, w = { n: S.bn, v: S.bv };
  if (MK[k].dif) { delete S.cu[pk]; S.cv[pk] = 'pct'; GX = { pk, p: 'ft', ab, r: o === 'A' ? ['w', 'l'] : o === 'B' ? ['l', 'w'] : ['d', 'd'], sw: [false, false], u: false, ...w }; }
  else {
    const yn = m.kind === 'yn', x = yn ? .5 : +o.slice(1), u = yn ? o === 'no' : o[0] === 'u';
    if (u) S.cu[pk] = 1; else delete S.cu[pk];
    S.cv[pk] = 'chart'; S.cl[pk] = x; GX = { pk, p: m.p || 'ft', ab, x, sw: [m.who === 'B', m.who === 'A'], u, ...w };
  }
  GOTO = ['#st-' + pk];
}
function vGen(L) {
  const G = genSel(), dsel = new Set(G.days.map(x => x.k)), multi = G.days.length > 1, lsel = new Set(G.lgs), mL = G.lgs.length > 1;
  const opt = (t, inner, cls = '') => `<div class="gopt${cls}"><span>${t}</span>${inner}</div>`;
  const ctr = `<div class="gctl">
    ${opt('Competiciones', `<div class="chips ggames" role="group" aria-label="Competiciones (puedes elegir varias)">${G.av.length > 1 ? `<button type="button" class="chip" data-gla aria-pressed="${G.lgs.length === G.av.length}">Todas</button>` : ''}${G.av.map(c => `<button type="button" class="chip gchip" data-gl="${esc(c.id)}" aria-pressed="${lsel.has(c.id)}">${flag(c.country, 18)}<span>${esc(c.short)}</span></button>`).join('')}</div>`, ' wide')}
    ${G.sl.length ? opt('Días', `<div class="seg" role="group" aria-label="Días (puedes elegir varios)">${G.sl.map(x => `<button type="button" data-gday="${x.k}" aria-pressed="${dsel.has(x.k)}" aria-label="${esc(`${x.lab === 'Hoy' || x.lab === 'Mañana' ? x.lab + ', ' : ''}${x.wd}: ${plural(x.fx.length, 'partido')}`)}">${esc(x.lab)}<small>${x.fx.length}</small></button>`).join('')}</div>`) : ''}
    ${G.fx.length ? opt('Partidos', `<div class="chips ggames" role="group" aria-label="Partidos (puedes elegir varios)"><button type="button" class="chip" data-gga aria-pressed="${!G.some}">Todos</button>${G.fx.map(f => {
      const H = TT(f.h), A = TT(f.a);
      return `<button type="button" class="chip gchip" data-gg="${esc(gkey(f))}" aria-pressed="${G.gs.has(gkey(f))}" aria-label="${esc(`${H.n} - ${A.n}, ${C[f.lg].short}, ${ndt(f)}`)}">${badge(H, 16)}<span>${esc(H.ab)} - ${esc(A.ab)}</span>${badge(A, 16)}<small>${mL ? esc(C[f.lg].short) + ', ' : ''}${multi ? esc(dsh(f.dt)) + ', ' : ''}${f.tv === 0 ? 'hora por confirmar' : hhmm(f.dt)}</small></button>`;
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
  if (!G.av.length) { GEN = []; list = '<p class="empty">No hay partidos por jugar en los próximos días.</p>'; }
  else if (!G.fx.length) { GEN = []; list = `<p class="empty">${G.lgs.length > 1 ? 'Estas competiciones no tienen' : `${esc(COMP[G.lgs[0]]?.short ?? '')} no tiene`} partidos por jugar en los próximos 7 días. Elige otra competición.</p>`; }
  else {
    GEN = genList(G);
    const inSlip = new Set(S.slip.map(slipKey)), gm = G.games, t0 = gm[0].dt, t1 = gm.at(-1).dt, same = t0.toDateString() === t1.toDateString();
    const dTxt = G.some ? plural(gm.length, 'partido elegido', 'partidos elegidos') : yJoin(G.days.map(x => x.lab === 'Hoy' || x.lab === 'Mañana' ? x.lab.toLowerCase() : x.wd));
    const head = `<div class="hd"><div><h2>${GEN.length ? plural(GEN.length, 'apuesta') : 'Sin apuestas'} · ${esc(dTxt)}</h2>
      <p class="mut">${plural(gm.length, 'partido')}${mL ? ` de ${yJoin(G.lgs.map(id => esc(C[id].short)))}` : ` de ${esc(C[G.lgs[0]].short)}`}, ${+t0 === +t1 ? `a las ${hhmm(t0)}` : same ? `de las ${hhmm(t0)} a las ${hhmm(t1)}` : `del ${dsh(t0)}, ${hhmm(t0)}, al ${dsh(t1)}, ${hhmm(t1)}`} (hora de aquí). Todas se dieron en al menos un ${S.gp}% de ${wTxt}, el mismo porcentaje que en «Por partido».</p>
      <p class="gnote">Primero salen las de <b>cuota aproximada más alta</b>, pero también cuenta la <b>racha</b> de cada equipo y jugador y lo fuerte que es el <b>rival</b> (por ejemplo, si juega contra uno de los primeros de la liga): las que van a favor suben en la lista y las que van en contra bajan. Sale <b>como mucho una apuesta de cada jugador</b>, porque las casas no dejan meter dos del mismo jugador en una combinada.</p></div>
      ${GEN.length ? `<div class="gact"><button type="button" class="more sm" data-gcopy>Copiar la lista</button><button type="button" class="more sm" data-gall>Añadir todas al boleto</button>${S.gx.length ? '<button type="button" class="more sm" data-greset>Volver a la lista de antes de cambiar</button>' : ''}</div>` : ''}</div>
      ${GEN.length ? `<p class="gapx">${GEN.some(z => z.real) ? 'Las marcadas «casa» son las cuotas reales de la casa; las demás, una aproximación de lo que suelen pagar.' : 'Las cuotas son una aproximación de lo que suelen pagar las casas de apuestas.'} En la tuya pueden ser algo distintas.</p>` : ''}`;
    const tips = [S.gp > 60 ? 'un porcentaje más bajo' : '', G.some || G.days.length < G.sl.length ? 'más partidos o días' : '', G.lgs.length < G.av.length ? 'más competiciones' : '', S.gt !== 'all' ? '«Todo»' : '', S.gou !== 'all' ? '«Todas» en «Más o menos»' : '', gSel().length ? '«Todas» en «Estadísticas»' : '', S.gpe !== 'all' && S.gt !== 'p' ? '«Todo» en «Parte»' : '', S.gav !== 'all' ? '«Mostrar todas» en «Avisos»' : '', S.bv === 'split' ? '«Casa y fuera»' : ''].filter(Boolean);
    list = head + (GEN.length ? `<ol class="gl">${GEN.map((z, i) => {
      const key = genKey(z), H = TT(z.f.h), A = TT(z.f.a);
      return `<li><span class="gn num">${i + 1}</span><div class="gt"><b>${esc(z.lab)}</b>${gWarn(z)}${gCtx(z)}
        <small><span class="tn">${badge(H, 16)}${esc(H.ab)} - ${esc(A.ab)}${badge(A, 16)}</span> · ${mL ? esc(C[z.f.lg].short) + ' · ' : ''}${esc(ndt(z.f))}</small>
        <span class="gh"><em>${esc(genHit(z))}</em><span>${z.m.isP ? 'en sus partidos' : 'media de los dos equipos'}</span></span></div>
        <div class="gbtn"><button type="button" class="bo${z.real ? ' real' : ''}" data-bet="${esc(key)}" aria-pressed="${inSlip.has(key)}" aria-label="${esc(`${z.lab}, ${H.n} - ${A.n}. ${z.real ? 'Cuota de la casa' : 'Cuota aproximada'} ${f2(z.odd ?? oddOf(z.m, z.p))}. ${inSlip.has(key) ? 'Quitar del' : 'Añadir al'} boleto`)}"><span>${inSlip.has(key) ? 'En el boleto' : 'Añadir'}</span><b class="num">${f2(z.odd ?? oddOf(z.m, z.p))}</b>${z.real ? '<small>casa</small>' : ''}</button>
        <button type="button" class="gsw" data-gsw="${esc(z.who)}" data-gi="${i}" aria-label="${esc(`Cambiar ${z.lab} por la siguiente de cuota más alta`)}">${ICON.swap}<span>Cambiar</span></button>
        <button type="button" class="gsw" data-gan="${esc(key)}" aria-label="${esc(`Ver ${z.lab}, ${H.n} - ${A.n}, en Analizar`)}">${ICON.bars}<span>Analizar</span></button></div></li>`;
    }).join('')}</ol>${GEN.length < S.gn ? `<p class="mut snote">${S.gx.length ? `Has cambiado ${plural(S.gx.length, 'apuesta')}. ` : ''}Solo hay ${plural(GEN.length, 'apuesta')} que ${GEN.length === 1 ? 'llegue' : 'lleguen'} al ${S.gp}%${tips.length ? `. Para que salgan más, prueba con ${yJoin(tips).replace(/ y ([^y]*)$/, ' o $1')}` : ''}.</p>` : ''}`
      : S.gt === 'p' && S.gou === 'u' ? '<p class="empty">En fútbol, las apuestas de jugadores son todas de «1 o más», «2 o más»…: no hay de «Menos de». Elige otra opción en «Más o menos», o «Equipos» en «Tipo».</p>'
      : `<p class="empty">${S.gx.length ? 'Ya no quedan más apuestas que cambiar con estos ajustes. ' : ''}Ninguna apuesta llega al ${S.gp}% en ${wTxt}${tips.length ? `. Prueba con ${yJoin(tips).replace(/ y ([^y]*)$/, ' o $1')}` : ''}.</p>${S.gx.length ? '<button type="button" class="more sm" data-greset>Volver a la lista de antes de cambiar</button>' : ''}`);
  }
  const n = S.slip.length, it = n ? slipItems() : [], tot = it.filter(x => x.odd != null), T0 = GBT?.all;
  app.innerHTML = `<section class="green"><div class="wrap">${eyebrow(L)}<h1>Generador de apuestas</h1>${modeTabs('g')}
    <p class="atn">Elige una o varias competiciones, uno o varios días (y, si quieres, partidos concretos), cuántas apuestas quieres, el porcentaje mínimo de cada una y con qué partidos se calcula ese porcentaje (los mismos botones que en «Por partido»). Salen las de cuota más alta. Si una no te convence, pulsa «Cambiar» y entra la siguiente. Cada apuesta va por separado: con ellas haces la combinada que quieras en tu casa de apuestas.</p>
    ${ctr}</div></section>
  <section class="wrap sec"><div class="bgrid"><div class="bmain"><article class="card gcard">${list}</article>
    <details class="card bhow"><summary>¿Cómo se eligen${GBT ? ' y cuánto aciertan' : ''}?</summary>
    <p>Recorre todos los botones de «Por partido» de los partidos elegidos (resultado, doble oportunidad, goles, ambos marcan, córners, tarjetas, faltas, tiros a puerta, penalti y las apuestas de jugadores, también las faltas recibidas) y se queda con los que tienen un porcentaje igual o mayor que el que eliges. <b>El porcentaje y la cuota son los mismos que en «Por partido»</b>: el porcentaje es lo que pasó en los 5 o 10 últimos partidos o en la temporada (en las de equipo, la media de los dos equipos) y la cuota sale de nuestro cálculo y no cambia. Primero salen las que más pagan: como mucho una de cada estadística de cada jugador y de cada mercado, repartidas entre los partidos. Solo salen jugadores que jugaron el último partido de su equipo y que suelen jugar al menos ${GMIN} minutos.</p>
    <p><b>La racha y el rival.</b> Cada apuesta lleva debajo si va <b>a favor</b>, <b>en contra</b> o es <b>neutral</b>, y por qué. La racha es lo que pasó en los 5 últimos partidos frente a los 15 últimos (del equipo o del jugador). El rival cuenta de dos formas: en las de resultado, lo fuerte que es (sus puntos por partido y su puesto en la liga); en las de más o menos de goles, córners y tiros (también las de jugadores), lo que suele permitir de esa estadística frente al resto de equipos y, un poco, lo fuerte que es cada equipo. En tarjetas y faltas cuenta un poco lo fuerte que es cada equipo (el más flojo suele hacer más faltas y ver más tarjetas). Con todo eso, las que van en contra bajan en la lista aunque paguen más.</p>
    <p>«Cambiar» quita esa apuesta y pone en su sitio la siguiente de cuota más alta que cumpla lo mismo (de otra estadística u otro mercado).</p>
    <p><b>Avisos</b> (en amarillo o en rojo): lo que conviene mirar antes de apostar, según nuestros datos (si se ha perdido partidos o vio la roja en el último) y, cuando se publica, más o menos una hora antes, la alineación oficial: los no convocados no salen y los suplentes llevan aviso. También si el porcentaje sale de menos partidos de lo normal. ESPN no publica partes de lesiones de fútbol: mira las bajas en tu casa de apuestas o en la web del club. Con «Solo sin avisos» se quitan las que tienen aviso.</p>
    <p>«Estadísticas» deja solo las que marques (puedes marcar varias): están las que ofrecen las casas de apuestas. «Parte» deja solo las del partido entero o solo las de la 1ª parte (las de jugadores son todas del partido entero).</p>
    <p>«Más o menos» deja solo las de «Más de» (en los jugadores, las de «1 o más», «2 o más»…) o solo las de «Menos de». Las demás (resultado, doble oportunidad, quién saca más córners, ambos marcan, penalti) solo salen con «Todas».</p>
    ${T0 ? `<p><b>Ojo: lo que pasó no es lo que va a pasar.</b> Con un porcentaje alto, las que más pagan suelen ser rachas: por ejemplo, un jugador que cumplió 9 de sus 10 últimos partidos, pero que normalmente hace menos. Lo hemos probado con ${GDAYS} días de esta temporada ya jugados, como si fuera la víspera de cada uno (solo con los datos de antes), sacando 10 apuestas cada día. Acertaron:</p>
    <table class="gtab"><thead><tr><th>Mínimo elegido</th><th>Porcentaje con<br><small>últimos 5 · 10 · temporada</small></th></tr></thead><tbody>
    ${GPCT.map(v => `<tr><td>${v}%</td><td>${T0[v].map(x => x ?? '–').join(' · ')}</td></tr>`).join('')}</tbody></table>
    <p>Con «Temporada» se acierta más que con los 5 o 10 últimos partidos, porque son más partidos.</p>` : `<p><b>Ojo: lo que pasó no es lo que va a pasar.</b> Con un porcentaje alto, las que más pagan suelen ser rachas.</p>`}
    <p><b>Antes de apostar:</b> la cuota es la de nuestro cálculo; en tu casa de apuestas puede ser distinta. No sabemos si un jugador está lesionado, sancionado o descansa ese día: mira las alineaciones (en las casas, si no juega, normalmente se anula).</p></details>
  </div>${slipCard()}</div></section>
  ${n ? `<div class="sbar"><button type="button" data-sgo>${ICON.ticket}<span>Boleto · ${plural(n, 'apuesta')}</span><b>${slipBar(it)}</b></button></div>` : ''}`;
}

// --- fútbol: de qué partido es cada apuesta y cómo va en directo (los mercados son de los 90 minutos) ---
const CSP = 'fb';
const cbNext = b => C[b.lg]?.next.find(n => n.id && ((n.h === b.h && n.a === b.a) || (n.h === b.a && n.a === b.h)));
const cbLeg = (x, nx) => ({ ev: String(nx.id), lg: x.b.lg, cn: C[x.b.lg]?.short ?? '', dt: nx.dt.getTime(), tv: nx.tv !== 0, A: tSnap(x.A), B: tSnap(x.B),
  m: x.b.m, o: x.b.o, mn: mName(x.m, x.A, x.B), lab: x.lab, q: x.odd });
const cbUrl = l => `${ESPN}/${l.lg}/summary?event=${l.ev}`;
const cbComp = l => COMP[l.lg]?.short ?? l.cn ?? '';
const cbWhen = l => l.tv === false ? `hacia el ${new Date(l.dt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} · hora por confirmar` : fdt(new Date(l.dt));
// las jugadas solo hacen falta para separar por partes córners, faltas y tiros (1ª parte, o los 90 minutos si hubo prórroga)
const CPLAY = new Set(['c', 'f', 'sot']);
async function cbFetch(legs) {
  const l0 = legs[0], j = await getEspn(cbUrl(l0)), c = j.header?.competitions?.[0];
  const per = c?.status?.period ?? 0, state = c?.status?.type?.state;
  const need = (legs.some(l => l.m === 'c1') && (per >= 2 || state === 'post')) || (per >= 3 && legs.some(l => l.m === 'cw' || CPLAY.has(BMK[l.m]?.st)));
  return { j, items: need ? await espnPlays(l0.lg, l0.ev).catch(() => null) : null, at: Date.now() };
}
// más o menos de una línea: s (estado), done (ya no puede cambiar porque acabó su partido o su parte), now (si acabara ahora)
function cbLine(v, o, done, pl) {
  if (v == null) return { s: done ? 'unk' : 'live', done, cur: done ? 'No se ha podido comprobar: mírala en tu casa de apuestas.' : 'Aún sin datos' };
  const x = +o.slice(1), ov = o[0] === 'o', need = Math.floor(x) + 1;
  const s = v > x ? (ov ? 'w' : 'l') : done ? (ov ? 'l' : 'w') : 'live';
  const cur = done ? `Acabó con ${v}` : `${pl ? 'Lleva' : 'Van'} ${v}: ${v > x ? `ya pasa de ${f1(x)}` : ov ? (need - v === 1 ? 'falta 1' : `faltan ${need - v}`) : `como mucho ${need - 1}`}`;
  return { s, done, now: ov ? v > x : v < x, prog: v / need, cur };
}
const PSTAT = { g: 'totalGoals', as: 'goalAssists', sot: 'shotsOnTarget', sh: 'totalShots', f: 'foulsCommitted', fs: 'foulsSuffered', y: 'yellowCards' };
function cbEval(l) {
  const o = CB.sum[l.ev], c = o?.j?.header?.competitions?.[0];
  if (!c) return { s: l.r ?? (l.dt > Date.now() ? 'pre' : 'wait') };
  const j = o.j, ty = c.status?.type ?? {}, state = ty.state ?? 'pre', name = ty.name ?? '', per = c.status?.period ?? 0;
  const m = pEv({ id: l.ev, date: c.date, competitions: [c] }, l.lg), t = m.dt.getTime();
  const base = { fresh: true, dt: Number.isFinite(t) ? t : null, stt: stTxt(m), fin: state === 'post' };
  if (/POSTPONED|CANCELED|ABANDONED/.test(name)) return { ...base, fin: true, s: 'v', done: true, cur: `Partido ${(LSTATUS[name] ?? 'suspendido').toLowerCase()}: la apuesta se anula.` };
  if (state === 'pre') return { ...base, s: 'pre' };
  const sd = id => id === m.h.T.id ? 'h' : id === m.a.T.id ? 'a' : null, sA = sd(String(l.A.id)), sB = sd(String(l.B.id));
  if (!sA || !sB) return { ...base, s: 'unk', done: state === 'post', cur: 'No se encuentran los equipos en el partido.' };
  base.sc = [m[sA].sc, m[sB].sc];
  const LS = liveStats(m, j, o.items), et = per >= 3 || /AET|PEN|EXTRA|SHOOTOUT/.test(name);
  const end90 = state === 'post' || et || name === 'STATUS_END_OF_REGULATION', end1 = end90 || per >= 2 || name === 'STATUS_HALFTIME';
  // una estadística de un equipo en los 90 minutos (p 'ft') o en la 1ª parte (p '1')
  const val = (k, s, p) => {
    if (p === '1' && per <= 1 && !end90) return k === 'g' ? m[s].sc : LS.val(k, s, 'ft'); // aún en la 1ª parte o en el descanso: el total es el de la 1ª parte
    if (p === '1') return LS.val(k, s, '1');
    if (!et) return k === 'g' ? m[s].sc : LS.val(k, s, 'ft');
    return add(LS.val(k, s, '1'), LS.val(k, s, '2')); // hubo prórroga: solo cuentan los 90 minutos
  };
  const unk = { ...base, s: end90 ? 'unk' : 'live', done: end90, cur: end90 ? 'No se ha podido comprobar: mírala en tu casa de apuestas.' : 'Aún sin datos' };
  const k = l.m, mk = BMK[k];
  if (k === 'res' || k === 'dc' || k === 'btts') {
    const a = val('g', sA, 'ft'), b = val('g', sB, 'ft'); if (a == null || b == null) return unk;
    if (k === 'btts') {
      const both = a > 0 && b > 0, si = l.o === 'si';
      return { ...base, s: both ? (si ? 'w' : 'l') : end90 ? (si ? 'l' : 'w') : 'live', done: end90, now: si ? both : !both,
        cur: both ? 'Han marcado los dos' : a || b ? `Solo ha marcado ${a ? l.A.n : l.B.n}` : 'No ha marcado ninguno' };
    }
    const d = a - b, ok = { 1: d > 0, X: d === 0, 2: d < 0, '1X': d >= 0, X2: d <= 0, 12: d !== 0 }[l.o];
    return { ...base, s: end90 ? (ok ? 'w' : 'l') : 'live', done: end90, now: !!ok, cur: et ? `A los 90 minutos: ${a} - ${b}` : '' };
  }
  if (k === 'pen') {
    const has = LS.kev.some(e => (e.period?.number ?? 9) <= 2 && /penalty/i.test((e.type?.type ?? '') + ' ' + (e.type?.text ?? '')) && !e.shootout)
      || (!et && (j.boxscore?.teams ?? []).some(x => +((x.statistics ?? []).find(z => z.name === 'penaltyKickShots')?.displayValue) > 0));
    const si = l.o === 'si';
    return { ...base, s: has ? (si ? 'w' : 'l') : end90 ? (si ? 'l' : 'w') : 'live', done: end90, now: si ? has : !has, cur: has ? 'Ha habido penalti' : end90 ? 'No hubo penaltis' : 'Sin penaltis de momento' };
  }
  if (k === 'cw') {
    const a = val('c', sA, 'ft'), b = val('c', sB, 'ft'); if (a == null || b == null) return unk;
    const ok = l.o === 'A' ? a > b : l.o === 'B' ? b > a : a === b;
    return { ...base, s: end90 ? (ok ? 'w' : 'l') : 'live', done: end90, now: ok, cur: `Córners: ${l.A.ab} ${a} - ${b} ${l.B.ab}` };
  }
  if (mk?.th) {
    const p = mk.p ?? 'ft', a = val(mk.st, sA, p), b = val(mk.st, sB, p);
    return { ...base, ...cbLine(mk.who === 'tot' ? add(a, b) : mk.who === 'A' ? a : b, l.o, p === '1' ? end1 : end90) };
  }
  if (k.startsWith('p.')) { // jugador: si no llega a jugar, la apuesta se anula
    const [, st, , pid] = k.split('.'); let pl = null;
    for (const r of j.rosters ?? []) for (const x of r.roster ?? []) if (String(x.athlete?.id) === pid) pl = x;
    const played = !!(pl && (pl.starter || pl.subbedIn));
    if (end90 && !played) return j.rosters?.length ? { ...base, s: 'v', done: true, cur: 'No ha jugado: la apuesta se anula.' } : unk;
    const r = cbLine(played ? Number((pl.stats ?? []).find(z => z.name === PSTAT[st])?.value) || 0 : 0, l.o, end90, true);
    if (!played) r.cur = j.rosters?.length ? 'Aún no ha salido al campo' : 'Aún no se conocen las alineaciones';
    return { ...base, ...r };
  }
  return unk;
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
if (location.hash === '#comparar') history.replaceState(null, '', '#analizar'); // nombre antiguo
// sin ruta (al abrir la web) o #inicio: la pantalla para elegir deporte
const view = () => { const h = location.hash.slice(1); return !h || h === 'inicio' ? 'inicio' : !VIEWS[h] ? 'analizar' : h === 'clasificacion' && COMP[S.lg]?.type === 'cup' ? 'calendario' : h; };
const SPORT_I = {
  fb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 7.3l4.3 3.1-1.6 5H9.3l-1.6-5z" fill="currentColor"/><path d="M12 7.3V2.2M16.3 10.4l4.9-1.6M14.7 15.4l3 4.1M9.3 15.4l-3 4.1M7.7 10.4 2.8 8.8"/></svg>',
  bk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 2v20M2 12h20M5.1 4.8c3.4 2.8 3.4 11.6 0 14.4M18.9 4.8c-3.4 2.8-3.4 11.6 0 14.4"/></svg>',
};
function vHome() {
  const n = IDX?.comps.length;
  app.innerHTML = `<section class="home"><div class="wrap"><h1>¿Qué quieres analizar?</h1><p class="hsub">Elige un deporte</p>
    <div class="sports"><a class="sport fb" href="#analizar">${SPORT_I.fb}<b>Fútbol</b><span>LaLiga, Premier League, Champions League${n > 3 ? ` y ${n - 3} competiciones más` : ' y muchas más'}</span></a>
    <a class="sport bk" href="nba.html">${SPORT_I.bk}<b>Baloncesto</b><span>NBA: equipos, jugadores, directo y apuestas</span></a></div></div></section>`;
}
const sig = el => {
  if (!el || el === D.body || !app.contains(el)) return null;
  if (el.id) return '#' + el.id;
  const ds = Object.entries(el.dataset); if (!ds.length) return null;
  return el.tagName.toLowerCase() + ds.map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`).join('');
};
// competiciones que hay que cargar para la vista (con "Todas las competiciones")
function needed(v, L) {
  // fix: en Apuestas, las cuotas de las copas usan siempre todas las competiciones de los dos equipos
  const ids = [], add = (lg, ts, fix) => { ids.push(lg); const t = COMP[lg]?.type; if (t && (scopeOf({ id: lg, type: t }) === 'all' || fix && DEFAULT_SCOPE[t] === 'all')) ids.push(...ts.flatMap(teamComps)); };
  if (v === 'analizar' || v === 'apuestas') add(L.id, S.ab[L.id], v === 'apuestas'); else if (v === 'equipo') add(L.id, [S.t[L.id]]);
  if (v === 'apuestas') for (const b of S.slip) if (COMP[b.lg]) add(b.lg, [b.h, b.a], true); // las apuestas del boleto, de cualquier competición
  // generador: las competiciones elegidas y, en las copas, las otras competiciones de los equipos que juegan esos días
  if (v === 'apuestas' && S.bx === 'g') for (const id of genLgs().lgs) { ids.push(id); if (C[id]) add(id, C[id].next.filter(n => n.dt.getTime() < Date.now() + 7 * 864e5).flatMap(n => [n.h, n.a]), true); }
  return [...new Set(ids)].filter(id => !C[id] && !FAILED[id]);
}
// KEEPY: a qué altura de la página volver cuando termine de cargar lo que falta (null: la actual)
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
  const v = view();
  uPaint(); D.body.classList.toggle('cmb', v === 'combinadas');
  D.body.classList.toggle('home', v === 'inicio');
  if (v === 'inicio') { vHome(); return; }
  renderSel();
  $$('#views a[href^="#"], .live').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + v ? 'page' : 'false'));
  const ct = $('#views a[href="#clasificacion"]'); if (ct) ct.hidden = COMP[S.lg]?.type === 'cup'; // las copas no tienen clasificación
  if (v === 'combinadas') { vCombis(); if (f) { const el = D.querySelector(f); if (el) el.focus({ preventScroll: true }); } keepY(y); return; } // no necesita los datos guardados
  if (!IDX) { app.innerHTML = idxErr ? errBox(idxErr) : loadingBox(); KEEPY = y; return; }
  if (v === 'directo') { vLive(); if (f) { const el = D.querySelector(f); if (el) el.focus({ preventScroll: true }); } keepY(y); return; } // no necesita los datos guardados
  const id = S.lg, L = C[id];
  if (!L) {
    if (FAILED[id]) { app.innerHTML = errBox(FAILED[id]); return; }
    app.innerHTML = loadingBox(); KEEPY = y;
    loadComp(id).catch(e => { FAILED[id] = e.message; }).then(() => { if (id === S.lg) render(); });
    return;
  }
  fix(L);
  const need = needed(v, L);
  if (need.length) {
    app.innerHTML = loadingBox('Cargando los partidos de estos equipos en sus otras competiciones…'); KEEPY = y;
    Promise.all(need.map(x => loadComp(x).catch(e => { FAILED[x] = e.message; }))).then(() => { if (id === S.lg) render(); });
    return;
  }
  VIEWS[v](L);
  $$('#app .chart').forEach(el => { el._spec = PEND[+el.dataset.c]; ro.observe(el); draw(el); });
  if (f) { const el = D.querySelector(f); if (el) el.focus({ preventScroll: true }); }
  keepY(y); goTo(v);
}
const go = () => { save(); render(); };
// al abrir la ficha de un jugador, que se vea: si queda por debajo de la pantalla, sube su foto arriba
const showPanel = key => {
  const b = $(`[data-xp="${CSS.escape(key)}"]`), pn = b && (b.closest('.dst')?.querySelector('.ppanel') ?? b.nextElementSibling); if (!pn) return;
  if (pn.getBoundingClientRect().bottom > innerHeight) b.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
};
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
const setComp = id => { CARRY = { to: id, t: S.t[S.lg] }; S.lg = id; S.lc[COMP[id].country] = id; S.open = null; S.pt = ''; S.plim = 30; };
// Pulsar otra vez un botón que ya está marcado lo desmarca: se quita ese filtro o se vuelve a la opción
// de partida (KDEF: la de los selectores generales).
const KDEF = { n: 10, scope: 'all', venue: 'all', tn: 10, tv: 'all', pn: 0, pp: '', bn: 10, bv: 'all', bt: 'main', bm: 'c', bpm: 'g', bx: 'm', gn: 10, gp: 90, gt: 'all', gou: 'all', gpe: 'all', gav: 'all' };
D.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset, on = b.getAttribute('aria-pressed') === 'true';
  if (cbClick(b, d)) return; // menú del usuario y Mis combinadas
  if (b.id === 'theme') { const t = D.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; D.documentElement.dataset.theme = t; try { localStorage.setItem(THEME, t); } catch (er) { /* nada */ } paintTheme(); return; }
  if (dlg.contains(b)) {
    if ('dclose' in d) dlg.close();
    else if (d.dk) { S.dk = on ? 'sot' : d.dk; S.dx = null; save(); dlgRender(); }
    else if (d.dx) { S.dx = on ? null : +d.dx; S.dv = 'chart'; save(); dlgRender(); }
    else if (d.dn) { S.dn = on ? 10 : +d.dn; save(); dlgRender(); }
    else if (d.dv) { S.dv = on ? 'pct' : d.dv; save(); dlgRender(); }
    if (!dlg.contains(D.activeElement)) { const f = dlg.querySelector(`[data-${Object.keys(d)[0]}="${CSS.escape(Object.values(d)[0])}"]`); if (f) f.focus(); }
    return;
  }
  // plantilla: abrir y cerrar la ficha de un jugador, cambiar de equipo y elegir qué ver en la ficha
  if (d.at) { S.at = on ? 'st' : d.at; go(); if (b.classList.contains('ato')) { const t = $('.atabs'); t?.scrollIntoView({ block: 'start' }); t?.querySelector('[data-at="pl"]')?.focus({ preventScroll: true }); } return; }
  // etiqueta de un patrón: abre la ficha en esa gráfica y, si queda por debajo de la pantalla, baja hasta ella
  if (d.xpk) {
    const [c, id, k, x] = d.xpk.split('|');
    if (on) { S.xp = null; go(); return; } // la misma etiqueta otra vez: se cierra la ficha
    S.xp = { c, id }; S.dk = k; S.dx = +x; S.dv = 'chart'; go();
    const h = $(`[data-xp="${CSS.escape(c + '|' + id)}"]`)?.closest('.dst')?.querySelector('.pst');
    if (h && h.getBoundingClientRect().bottom > innerHeight - 220) h.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return;
  }
  if (d.xp) {
    const [c, id] = d.xp.split('|'), was = S.xp && S.xp.c === c && S.xp.id === id; S.xp = was ? null : { c, id }; S.dx = null;
    // destacados: la ficha se abre en su mejor patrón
    if (!was && c === 'd') { const z = pats(id, [5, 10, 0].includes(S.dn) ? S.dn : 10).pats[0]; if (z) { S.dk = z.st.k; S.dx = z.x; } }
    go(); if (!was) showPanel(b.dataset.xp); return;
  }
  if ('xclose' in d) { const o = S.xp; S.xp = null; go(); if (o) $(`[data-xp="${o.c}|${CSS.escape(o.id)}"]`)?.focus(); return; }
  if (d.sqt) { S.sqt = on ? 0 : +d.sqt; S.xp = null; go(); return; }
  if (d.dk) { S.dk = on ? 'sot' : d.dk; S.dx = null; go(); return; }
  if (d.dx) { S.dx = on ? null : +d.dx; S.dv = 'chart'; go(); return; }
  if (d.dn) { S.dn = on ? 10 : +d.dn; go(); return; }
  if (d.dv) { S.dv = on ? 'pct' : d.dv; go(); return; }
  // Directo: día, competiciones, abrir un partido, periodo de sus estadísticas
  // el día marcado otra vez vuelve a hoy
  if (d.lday) { const fromCal = !!b.closest('.lcal'); LV.day = on ? ymdL(new Date()) : d.lday; LV.x = null; if (fromCal) LV.cal = false; render(); if (fromCal) $('[data-lcal]')?.focus(); return; }
  if ('lcal' in d) { LV.cal = !LV.cal; LV.cm = LV.cal ? monthOf(LV.day ?? ymdL(new Date())) : null; render(); return; }
  if (d.lcm) { LV.cm = ymShift(LV.cm ?? monthOf(LV.day), +d.lcm); render(); return; }
  if (d.lx) { LV.x = LV.x === d.lx ? null : d.lx; render(); return; }
  if (d.lp) { LV.p = on ? 'ft' : d.v; render(); return; }
  if (d.lretry) { delete LV.sum[d.lretry]; render(); return; }
  if ('lreload' in d) { for (const k in LV.err) delete LV.err[k]; render(); return; }
  if (d.lcmp) { const [lg, h, a] = d.lcmp.split('|'); if (S.lg !== lg) setComp(lg); S.ab[lg] = [h, a]; S.open = null; S.at = 'st'; save(); location.hash = 'analizar'; top0(); return; }
  // país (o "Todos") y competición; en Directo, el país o "Todos" enseñan todas sus competiciones a la vez
  if (d.co) {
    // marcado otra vez: «Todos» vuelve al país de la competición; un país vuelve a «Todos»
    if (on) {
      if (view() === 'directo') { S.lrow = d.co === '*' ? 'co' : '*'; S.ds = 'all'; } else S.coAll = d.co !== '*';
      go(); return;
    }
    if (view() === 'directo') { S.lrow = d.co === '*' ? '*' : 'co'; S.ds = 'all'; }
    else if (d.co === '*') { if (!S.coAll) { S.coAll = true; const f = compsOrdered()[0]; if (f && f.id !== S.lg) setComp(f.id); } go(); return; }
    else S.coAll = false;
    if (d.co !== '*' && COMP[S.lg]?.country !== d.co) { const l = S.lc[d.co]; setComp(COMP[l]?.country === d.co ? l : compsOf(d.co)[0].id); }
    go(); return;
  }
  // Directo: «Todas» marcada otra vez deja solo la competición elegida; una competición marcada otra vez vuelve a «Todas».
  // En las demás secciones siempre hay una competición elegida.
  if (d.lg === '*') { S.ds = on ? 'this' : 'all'; go(); return; }
  if (d.lg) { const live = view() === 'directo'; if (live && on) { S.ds = 'all'; go(); return; } if (S.lg !== d.lg) setComp(d.lg); else if (!live) return; if (live) S.ds = 'this'; go(); return; }
  if (d.go) { setComp(d.go); go(); top0(); return; }
  if (d.nx) { S.ab[S.lg] = on && C[S.lg] ? defPair(C[S.lg]) : d.nx.split('|'); S.open = null; go(); return; }
  if (d.nxc) { S.ab[S.lg] = d.nxc.split('|'); S.open = null; save(); if (view() === 'analizar') render(); else location.hash = 'analizar'; top0(); return; }
  if (d.cs) { if (on) delete S.cs[d.cs]; else S.cs[d.cs] = d.v; S.open = null; go(); return; }
  if (d.rs) { if (on) delete S.rs[d.rs]; else S.rs[d.rs] = +d.v; go(); return; }
  if (d.cj) {
    const G = CALG; if (!G || G.id !== S.lg) return;
    const i = G.keys.indexOf(S.cj[S.lg] ?? G.next), k = d.cj === '-1' ? G.keys[Math.max(0, (i < 0 ? G.keys.indexOf(G.next) : i) - 1)]
      : d.cj === '+1' ? G.keys[Math.min(G.keys.length - 1, (i < 0 ? G.keys.indexOf(G.next) : i) + 1)] : on ? G.next : d.cj;
    // la próxima jornada no se guarda: así, otro día se abre la que toque
    if (k === G.next) delete S.cj[S.lg]; else S.cj[S.lg] = k;
    go(); if (d.cj === '-1' || d.cj === '+1') $(`[data-cj="${d.cj}"]`)?.focus(); return;
  }
  if ('retry' in d) { for (const k in FAILED) delete FAILED[k]; if (idxErr) { location.reload(); return; } render(); return; }
  if (d.k) { S[d.k] = on && d.k in KDEF ? KDEF[d.k] : num(d.v); if (d.k === 'pn' || d.k === 'pp') S.plim = 30; if (d.k === 'n') S.cn = {}; go(); return; } // los partidos de arriba valen para todas las tarjetas
  if (d.cu) { if (on || d.v === '0') delete S.cu[d.cu]; else S.cu[d.cu] = 1; if (S.open && d.cu === S.open.c + S.open.k) S.open = null; go(); keepCard(d.cu, `[data-cu="${d.cu}"][aria-pressed=true]`); return; }
  if (d.cn) { if (on) delete S.cn[d.cn]; else S.cn[d.cn] = +d.v; if (S.open && d.cn === S.open.c + S.open.k) S.open = null; go(); keepCard(d.cn, `[data-cn="${d.cn}"][aria-pressed=true]`); return; }
  if (d.per) { if (on) delete S.per[d.per]; else S.per[d.per] = d.v; if (S.open && d.per === S.open.c + S.open.k) S.open = null; go(); return; }
  if (d.o) { const [pk, x] = d.o.split('|'); S.cv[pk] = 'chart'; S.cl[pk] = isNaN(+x) ? x : +x; go(); keepCard(pk, `[data-cl="${pk}"][aria-pressed=true]`); return; }
  if (d.cv) { S.cv[d.cv] = on ? 'pct' : d.v; go(); keepCard(d.cv); return; }
  if (d.cl) { if (on) delete S.cl[d.cl]; else S.cl[d.cl] = isNaN(+d.v) ? d.v : +d.v; go(); return; }
  if ('closeOpen' in d) { S.open = null; go(); return; }
  if (d.hl) {
    const [k, x, u] = d.hl.split('|'), pk = 'c' + k;
    if (u === '1') S.cu[pk] = 1; else delete S.cu[pk];
    delete S.per[pk]; delete S.cn[pk]; // la tarjeta, con los mismos partidos que el destacado
    if (!S.show.includes(k)) S.show = MET.map(m => m.k).filter(z => z === k || S.show.includes(z));
    S.hid = S.hid.filter(z => z !== k);
    S.cv[pk] = 'chart'; S.cl[pk] = isNaN(+x) ? x : +x; S.open = null; go();
    const c = $('#st-' + pk);
    c?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    c?.querySelector(`[data-cl="${pk}"][aria-pressed=true]`)?.focus({ preventScroll: true });
    return;
  }
  // estadísticas a la vista: una destacada que se quita se recuerda en S.hid para que no vuelva a salir sola
  // Apuestas: añadir o quitar una apuesta (una sola opción por mercado y partido), quitar, vaciar, ir al boleto
  if (d.bet) {
    const [lg, h, a, m, o] = d.bet.split('|'), mk = mkOf(m); if (!mk) return;
    if (on) S.slip = S.slip.filter(b => slipKey(b) !== d.bet);
    else {
      const g = grpOf(mk, o);
      S.slip = S.slip.filter(b => !(b.lg === lg && b.h === h && b.a === a && mkOf(b.m) && grpOf(mkOf(b.m), b.o) === g));
      if (S.slip.length < 40) S.slip.push({ lg, h, a, m, o });
    }
    go(); return;
  }
  // generador: competiciones (varias), días (varios), partidos concretos (varios; ninguno = todos), cambiar una apuesta
  if (d.gl) { const ks = genLgs().lgs; S.gl = on ? ks.filter(k => k !== d.gl) : [...ks, d.gl]; S.gds = []; S.gg = []; go(); return; }
  if ('gla' in d) { S.gl = on ? [] : genComps().map(c => c.id); S.gds = []; S.gg = []; go(); return; }
  if (d.gday) { const ks = genSel().days.map(x => x.k); S.gds = on ? ks.filter(k => k !== d.gday) : [...ks, d.gday]; go(); return; }
  if (d.gg) { S.gg = on ? S.gg.filter(k => k !== d.gg) : [...S.gg, d.gg]; go(); return; }
  if ('gga' in d) { S.gg = []; go(); return; }
  // generador: estadísticas (varias; ninguna = todas)
  if (d.gst) { const v = gSel(); S.gst = on ? v.filter(k => k !== d.gst) : [...v, d.gst]; go(); return; }
  if ('gsa' in d) { S.gst = []; go(); return; }
  // «Analizar» de una apuesta del generador: su partido en Analizar, en su estadística o en la ficha del jugador
  if (d.gan) { const z = GEN.find(x => genKey(x) === d.gan); if (!z) return; genAn(z); save(); location.hash = 'analizar'; top0(); return; }
  if (d.gsw) { const i = +d.gi; S.gx = [...S.gx, d.gsw]; go(); ($(`[data-gi="${i}"]`) ?? $$('[data-gi]').at(-1) ?? $('.gcard'))?.focus?.(); return; }
  if ('greset' in d) { S.gx = []; S.gord = []; go(); return; }
  if ('gall' in d) {
    for (const z of GEN) {
      const g = grpOf(z.m, z.o);
      S.slip = S.slip.filter(x => !(x.lg === z.f.lg && x.h === z.f.h && x.a === z.f.a && mkOf(x.m) && grpOf(mkOf(x.m), x.o) === g));
      if (S.slip.length < 40) S.slip.push({ lg: z.f.lg, h: z.f.h, a: z.f.a, m: z.m.k, o: z.o });
    }
    go(); return;
  }
  if ('gcopy' in d) {
    const txt = GEN.map((z, i) => `${i + 1}. ${TT(z.f.h).n} - ${TT(z.f.a).n} (${C[z.f.lg]?.short}, ${ndt(z.f)}): ${z.lab} · ${genHit(z)} · ${z.real ? 'cuota casa' : 'cuota aprox.'} ${f2(z.odd ?? oddOf(z.m, z.p))}${z.cx ? ` · ${z.cx.v >= .2 ? 'a favor' : z.cx.v <= -.2 ? 'en contra' : 'neutral'}: ${z.cx.t}` : ''}`).join('\n');
    const done = ok => { b.textContent = ok ? 'Copiada' : 'No se ha podido copiar'; setTimeout(() => { b.textContent = 'Copiar la lista'; }, 2000); };
    (navigator.clipboard?.writeText(txt) ?? Promise.reject()).then(() => done(true), () => done(false));
    return;
  }
  if (d.srm) { S.slip = S.slip.filter(b => slipKey(b) !== d.srm); go(); if (!$(`[data-srm]`)) $('#boleto')?.focus?.(); return; }
  if ('bpx' in d) { S.bpx = !S.bpx; go(); return; }
  if ('sclear' in d) { S.slip = []; go(); return; }
  if ('sgo' in d) { const t = $('#boleto'); t?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); t?.querySelector('input,button')?.focus({ preventScroll: true }); return; }
  if (d.show) {
    const k = d.show;
    if (on) { S.show = S.show.filter(x => x !== k); if (b.classList.contains('hot')) S.hid = [...S.hid.filter(x => x !== k), k]; }
    else { S.show = MET.map(m => m.k).filter(x => x === k || S.show.includes(x)); S.hid = S.hid.filter(x => x !== k); }
    go(); return;
  }
  if (b.id === 'swap') { S.ab[S.lg] = [...S.ab[S.lg]].reverse(); S.open = null; go(); return; }
  if (d.ts) { S.ts = d.ts; go(); return; }
  if (d.ps) { S.ps = d.ps; S.plim = 30; go(); return; }
  if ('more' in d) { S.plim += 30; go(); return; }
  if (d.p) { openP(d.p); return; }
  if (d.team) { S.t[S.lg] = d.team; save(); if (location.hash === '#equipo') render(); else location.hash = 'equipo'; top0(); }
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
addEventListener('hashchange', () => { uClose(); S.open = null; KEEPY = 0; render(); scrollTo(0, 0); });
render();
})();
