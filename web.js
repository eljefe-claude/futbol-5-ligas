/* web.js — Golmetría con datos reales de ESPN.
   Secciones: Comparar, Clasificación, Equipos y Jugadores (rutas #comparar, #clasificacion, #equipo, #jugadores).
   Lee data/<liga>.json y data/<liga>-players.json, que genera update-data.cjs cada día. */
(() => {
'use strict';
const D = document, $ = s => D.querySelector(s), $$ = s => [...D.querySelectorAll(s)];
const app = $('#app'), dlg = $('#dlg'), tip = $('#tip');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
const f1 = v => v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = (k, n) => n ? Math.round(100 * k / n) : 0;
const lum = h => { if (!/^#[0-9a-f]{6}$/i.test(h)) return .2; const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const sl = y => `${y % 100}/${(y + 1) % 100}`;
const seasonName = y => `${y}/${String(y + 1).slice(2)}`;
const add = (a, b) => a == null || b == null ? null : a + b;

/* ---------- Ligas ---------- */
// [id ESPN, nombre corto, nombre largo, equipos por defecto en Comparar]
const LGS = [
  ['esp.1', 'LaLiga', 'LaLiga EA Sports', ['83', '89']],
  ['eng.1', 'Premier League', 'Premier League', ['359', '364']],
  ['ger.1', 'Bundesliga', 'Bundesliga', ['132', '124']],
  ['ita.1', 'Serie A', 'Serie A', ['110', '111']],
  ['fra.1', 'Ligue 1', 'Ligue 1', ['160', '176']],
];
const LGM = Object.fromEntries(LGS.map(l => [l[0], l]));

/* ---------- Carga de datos ---------- */
const CACHE = {};
const getJSON = f => CACHE[f] ??= fetch('data/' + f, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
const LB = {};       // ligas ya preparadas
const LOADING = {};  // cargas en curso
let CHECKED = null;  // última comprobación de la tarea diaria
let loadErr = null;
getJSON('index.json').then(d => { CHECKED = d.updated; renderNote(); }).catch(() => {});

function loadLeague(id) {
  if (LB[id]) return Promise.resolve(LB[id]);
  return LOADING[id] ??= Promise.all([getJSON(id + '.json'), getJSON(id + '-players.json').catch(() => null)])
    .then(([d, p]) => (LB[id] = build(id, d, p)))
    .finally(() => { delete LOADING[id]; });
}

// partido de data/<liga>.json -> estructura de la interfaz
// ev: [lado, tipo, parte, minuto]  tipo G/P/O = gol (normal, penalti, en propia), Y amarilla, R roja
function conv(r) {
  const ev = r.ev ?? [];
  const goalsOf = k => ev.filter(e => e[0] === k && 'GPO'.includes(e[1]));
  const ok = goalsOf('h').length === r.hg && goalsOf('a').length === r.ag; // minutos de los goles completos
  const side = k => {
    const s = r[k + 's'] ?? {}, ys = ev.filter(e => e[0] === k && e[1] === 'Y');
    return {
      g: k === 'h' ? r.hg : r.ag, g1: ok ? goalsOf(k).filter(e => e[2] === 1).length : null,
      c: s.c ?? null, c1: s.c1 ?? null, f: s.f ?? null, f1: s.f1 ?? null,
      sot: s.sot ?? null, sot1: s.sot1 ?? null, sh: s.sh ?? null, sh1: s.sh1 ?? null,
      y: ys.length, y1: ys.filter(e => e[2] === 1).length, rd: ev.filter(e => e[0] === k && e[1] === 'R').length,
    };
  };
  const fg = ok ? ev.find(e => 'GPO'.includes(e[1])) : null;
  return { id: r.id, h: r.h, a: r.a, dt: new Date(r.d), season: r.s, st: { h: side('h'), a: side('a') },
    first: r.hg + r.ag === 0 ? null : ok ? (fg[0] === 'h' ? r.h : r.a) : undefined };
}
const per = (m, c) => {
  const hs = m.h === c, F = hs ? m.st.h : m.st.a, A = hs ? m.st.a : m.st.h;
  return { m, c, home: hs, opp: hs ? m.a : m.h, F, A, gf: F.g, ga: A.g, res: F.g > A.g ? 'V' : F.g < A.g ? 'D' : 'E' };
};

function build(id, d, p) {
  const meta = LGM[id];
  const L = { id, short: meta[1], name: meta[2], def: meta[3], season: d.season, updated: d.updated, hh: {} };
  L.T = {};
  for (const [tid, t] of Object.entries(d.teams)) {
    const c1 = /^#[0-9a-f]{6}$/i.test(t.c) ? t.c : '#55625a';
    let c2 = /^#[0-9a-f]{6}$/i.test(t.c2) ? t.c2 : '';
    if (!c2 || c2.toLowerCase() === c1.toLowerCase()) c2 = lum(c1) > .4 ? '#1a1a1a' : '#ffffff';
    L.T[tid] = { id: tid, n: t.n, s: t.s || t.n, ab: t.a || t.n.slice(0, 3).toUpperCase(), c1, c2, tx: lum(c1) > .4 ? '#111' : '#fff', logo: t.logo || '' };
  }
  L.teams = d.current.filter(t => L.T[t]).map(t => L.T[t]).sort((a, b) => a.n.localeCompare(b.n, 'es'));
  L.ms = d.matches.map(conv).sort((a, b) => b.dt - a.dt);
  L.cur = L.ms.filter(m => m.season === L.season);
  L.tm = {};
  for (const t of L.teams) L.tm[t.id] = [];
  for (const m of L.ms) { (L.tm[m.h] ??= []).push(per(m, m.h)); (L.tm[m.a] ??= []).push(per(m, m.a)); }
  // jugadores: info [nombre, posición, dorsal, equipo] y líneas por partido
  // línea: [id, titular, goles, asistencias, tiros, tiros a puerta, faltas, amarillas, rojas, minutos]
  L.info = p?.info ?? {};
  L.lines = p?.matches ?? {};
  L.hasPlayers = !!p;
  return L;
}

/* ---------- Cálculos ---------- */
const pick = (L, c, n, v) => {
  let a = L.tm[c] ?? [];
  if (n === 0) a = a.filter(x => x.m.season === L.season);
  if (v === 'home') a = a.filter(x => x.home); else if (v === 'away') a = a.filter(x => !x.home);
  return n ? a.slice(0, n) : a;
};
function h2h(L, ca, cb) {
  const k = ca < cb ? ca + '|' + cb : cb + '|' + ca;
  L.hh[k] ??= L.ms.filter(m => (m.h === ca && m.a === cb) || (m.h === cb && m.a === ca));
  return L.hh[k].map(m => per(m, ca));
}
function standings(L) {
  const t = {};
  for (const x of L.teams) t[x.id] = { T: x, pj: 0, v: 0, e: 0, d: 0, gf: 0, gc: 0, pts: 0 };
  for (const m of L.cur) {
    const H = t[m.h], A = t[m.a]; if (!H || !A) continue;
    const gh = m.st.h.g, ga = m.st.a.g;
    H.pj++; A.pj++; H.gf += gh; H.gc += ga; A.gf += ga; A.gc += gh;
    if (gh > ga) { H.v++; A.d++; H.pts += 3; } else if (gh < ga) { A.v++; H.d++; A.pts += 3; } else { H.e++; A.e++; H.pts++; A.pts++; }
  }
  return Object.values(t).sort((a, b) => b.pts - a.pts || (b.gf - b.gc) - (a.gf - a.gc) || b.gf - a.gf || a.T.n.localeCompare(b.T.n));
}
const pinfo = (L, id) => { const i = L.info[id] ?? ['?', '', '', '']; return { id, name: i[0], pos: i[1], num: i[2], t: i[3] }; };
function aggTeam(L, c, list) {
  const m = new Map();
  const get = id => { let o = m.get(id); if (!o) { o = { p: pinfo(L, id), pj: 0, tit: 0, min: 0, g: 0, as: 0, sh: 0, sot: 0, f: 0, y: 0, rd: 0 }; m.set(id, o); } return o; };
  for (const [id, i] of Object.entries(L.info)) if (i[3] === c) get(id);
  for (const x of list) {
    const ls = L.lines[x.m.id]?.[x.home ? 'h' : 'a']; if (!ls) continue;
    for (const l of ls) { const o = get(l[0]); o.pj++; o.tit += l[1]; o.g += l[2]; o.as += l[3]; o.sh += l[4]; o.sot += l[5]; o.f += l[6]; o.y += l[7]; o.rd += l[8]; o.min += l[9] || 0; }
  }
  return [...m.values()];
}
const withLines = (L, list) => list.filter(x => L.lines[x.m.id]).length;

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
const S = { lg: 'esp.1', ab: {}, t: {}, n: 10, scope: 'all', venue: 'all', show: ['gf', 'ga', 'ct', 'cf', 'yf', 'sf', 'ff'], per: {}, open: null,
  tn: 10, tv: 'all', tm: 'ct', ts: 'min', pn: 0, pt: '', pp: '', ps: 'g', plim: 30, pl: null, dk: 'sot', dx: null };
try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); if (o && typeof o === 'object') Object.assign(S, o); } catch (e) { /* sin localStorage */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...S, pl: null, open: null })); } catch (e) { /* nada */ } };
S.open = null; S.pl = null;
if (!LGM[S.lg]) S.lg = 'esp.1';
function fix(L) {
  const ok = c => L.teams.some(t => t.id === c);
  const def = L.def.every(ok) ? [...L.def] : L.teams.slice(0, 2).map(t => t.id);
  const ab = S.ab[L.id];
  if (!Array.isArray(ab) || !ab.every(ok) || ab[0] === ab[1]) S.ab[L.id] = def;
  if (!ok(S.t[L.id])) S.t[L.id] = def[0];
  if (S.pt && !ok(S.pt)) S.pt = '';
  if (!MK[S.tm]) S.tm = 'ct';
  S.show = (S.show || []).filter(k => MK[k]);
}

/* ---------- Piezas ---------- */
const ICON = {
  swap: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h15l-4-4M20 16H5l4 4"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
const TT = (L, id) => L.T[id] ?? { id, n: '?', s: '?', ab: '?', c1: '#55625a', c2: '#ffffff', tx: '#fff', logo: '' };
const badge = (T, s = 40) => `<span class="bdg" style="width:${s}px;height:${s}px;background:${T.c1};border-color:${T.c2};color:${T.tx};font-size:${Math.max(8, Math.round(s * (T.ab.length > 3 ? .25 : .32)))}px" aria-hidden="true">${esc(T.ab)}${T.logo ? `<img src="${esc(T.logo)}" alt="" loading="lazy" onload="this.classList.add('ok')" onerror="this.remove()">` : ''}</span>`;
const rs = r => `<span class="rs ${r}" title="${{ V: 'Victoria', E: 'Empate', D: 'Derrota' }[r]}">${r}</span>`;
const seg = (k, opts, cur, label, attr = 'k') => `<div class="seg" role="group" aria-label="${esc(label)}">${opts.map(([v, t]) => `<button type="button" data-${attr}="${esc(k)}" data-v="${esc(v)}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join('')}</div>`;
const tOpts = L => L.teams.map(t => `<option value="${esc(t.id)}">${esc(t.n)}</option>`).join('');
const cnt = l => { const o = { V: 0, E: 0, D: 0 }; for (const x of l) o[x.res]++; return o; };
const score = x => `${x.m.st.h.g}-${x.m.st.a.g}`;
const fd = (L, m) => m.dt.toLocaleDateString('es-ES', m.season < L.season ? { day: 'numeric', month: 'short', year: '2-digit' } : { weekday: 'short', day: 'numeric', month: 'short' });
const dash = v => v == null ? '—' : v;
let PEND = [];

function sentence(m, a, b, A, B, na, nb, h) {
  if (!na || !nb) return 'Sin partidos suficientes para comparar.';
  if (h && m.tot) return `En sus enfrentamientos hay ${f1(a)} de media por partido.`;
  if (Math.abs(a - b) < .05) return 'Los dos equipos promedian prácticamente lo mismo.';
  const [hi, lo, H, Lo] = a > b ? [a, b, A, B] : [b, a, B, A];
  if (lo === 0) return `<b>${esc(H.n)}</b> promedia ${f1(hi)} y ${esc(Lo.n)}, 0.`;
  return `<b>${esc(H.n)}</b> promedia un ${Math.round((hi / lo - 1) * 100)}% más que ${esc(Lo.n)}.`;
}

function statCard(L, m, sides, ctx, h) {
  const pk = ctx + m.k, p = S.per[pk] || 'ft', th = p === 'ft' ? m.th : m.th2;
  const vals = sides.map(s => s.l.map(x => ({ x, v: m.f(x, p) })).filter(o => o.v != null));
  const av = vals.map(a => avg(a.map(o => o.v)));
  let top;
  if (sides.length === 2) {
    const [a, b] = av, t = a + b;
    top = `<div class="avg"><span><i class="dot" style="background:var(--a)"></i><b class="num">${vals[0].length ? f1(a) : '—'}</b></span><div class="split" aria-hidden="true"><i class="s1" style="flex:${t ? a : 1}"></i><i class="s2" style="flex:${t ? b : 1}"></i></div><span><b class="num">${vals[1].length ? f1(b) : '—'}</b><i class="dot" style="background:var(--b)"></i></span></div>
    <p class="sent">${sentence(m, a, b, sides[0].T, sides[1].T, vals[0].length, vals[1].length, h)}</p>`;
  } else {
    const a = av[0], la = sides[0].lav(p), d = la ? Math.round((a / la - 1) * 100) : 0;
    top = `<div class="avg"><span><b class="num">${vals[0].length ? f1(a) : '—'}</b> <span class="mut">de media</span></span><span></span><span class="mut">Media de la liga: <b>${f1(la)}</b></span></div>
    <p class="sent">${vals[0].length ? (Math.abs(d) < 2 ? `<b>${esc(sides[0].T.n)}</b> está en la media de la liga.` : `<b>${esc(sides[0].T.n)}</b> está un ${Math.abs(d)}% ${d > 0 ? 'por encima' : 'por debajo'} de la media de la liga.`) : 'Sin partidos con este dato.'}</p>`;
  }
  const isOpen = (i, x) => S.open && S.open.c === ctx && S.open.k === m.k && S.open.i === i && S.open.x === x;
  const rows = th.map(x => `<tr><th scope="row">Más de ${f1(x)}</th>${sides.map((s, i) => {
    const n = vals[i].length, k = vals[i].filter(o => o.v > x).length, pc = pct(k, n);
    return `<td><button type="button" class="cell${pc >= 70 ? ' hi' : ''}" style="--p:${Math.max(pc, 3)}%" data-o="${ctx}|${m.k}|${i}|${x}" aria-pressed="${isOpen(i, x)}" aria-label="${esc(s.T.n)}, más de ${f1(x)}: ${k} de ${n} partidos" ${n ? '' : 'disabled'}>${n ? pc + '%' : '—'}<small>${k}/${n}</small></button></td>`;
  }).join('')}</tr>`).join('');
  const miss = sides.reduce((a, s, i) => a + s.l.length - vals[i].length, 0);
  let det = '';
  const o = S.open;
  if (o && o.c === ctx && o.k === m.k && th.includes(o.x) && sides[o.i] && vals[o.i].length) {
    const s = sides[o.i], list = [...vals[o.i]].reverse(), k = list.filter(z => z.v > o.x).length;
    const items = list.map(({ x, v }) => {
      const O = TT(L, x.opp), hn = TT(L, x.m.h).n, an = TT(L, x.m.a).n, dt = x.m.dt;
      return { v, ok: v > o.x, code: h ? `${String(dt.getMonth() + 1).padStart(2, '0')}/${String(dt.getFullYear()).slice(2)}` : O.ab, c1: O.c1, c2: O.c2,
        aria: `${fd(L, x.m)}, ${x.home ? 'en casa' : 'fuera'} contra ${O.n}: ${v}`,
        tip: `<b>${esc(fd(L, x.m))}</b>${x.m.season < L.season ? ' · temp. ' + sl(x.m.season) : ''}<br>${esc(hn)} ${score(x)} ${esc(an)}<br>${esc(m.n)}: <b>${v}</b>`,
        row: [fd(L, x.m), `${hn} ${score(x)} ${an}`, v] };
    });
    PEND.push({ items, x: o.x, col: s.col, label: `${s.T.n}: ${m.n} por partido, más de ${f1(o.x)} en ${k} de ${list.length}` });
    det = `<div class="detail"><div class="dhd"><div><span class="tn">${badge(s.T, 26)}<b>${esc(s.T.n)} · más de ${f1(o.x)}</b></span><div class="mut">${k} de ${list.length} partidos (${pct(k, list.length)}%) · del más antiguo al más reciente</div></div><button type="button" class="x" data-close-open aria-label="Cerrar detalle">${ICON.x}</button></div>
    <div class="chart" data-c="${PEND.length - 1}"></div>
    <div class="lgd"><span><i style="background:${s.col}"></i>Supera la línea</span><span><i style="background:var(--sub)"></i>No la supera</span><span><i class="dash"></i>Línea ${f1(o.x)}</span></div>
    <details><summary>Ver datos de cada partido</summary><div class="scroll"><table class="tbl"><thead><tr><th>Fecha</th><th class="l">Partido</th><th>${esc(m.n)}</th></tr></thead><tbody>${items.map(i => `<tr><td>${esc(i.row[0])}</td><td class="l">${esc(i.row[1])}</td><td>${i.v}${i.ok ? ' ✓' : ''}</td></tr>`).join('')}</tbody></table></div></details></div>`;
  }
  return `<article class="card stat"><div class="hd"><h3>${esc(m.n)}</h3>${seg(pk, [['ft', 'Partido'], ['1', '1ª parte'], ['2', '2ª parte']], p, 'Periodo de ' + m.n, 'per')}</div>${top}
  <table class="thr"><thead><tr><td></td>${sides.map(s => `<th scope="col"><span class="tn">${badge(s.T, 22)}${esc(s.T.ab)}</span></th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
  ${miss ? `<p class="mut miss">ESPN no tiene este dato${p === 'ft' ? '' : ' por partes'} en ${miss} partido${miss === 1 ? '' : 's'}${p === 'ft' ? '' : ' (temporadas anteriores o jugadas incompletas)'}: se cuentan solo los que lo tienen.</p>` : ''}
  <p class="mut" style="margin:6px 0 0;font-size:14px">Pulsa un porcentaje para verlo partido a partido.</p>${det}</article>`;
}

/* ---------- Gráfico de barras por partido ---------- */
const barPath = (x, y, w, h, r) => `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
function draw(el) {
  const sp = el._spec; if (!sp) return;
  const W2 = el.clientWidth; if (!W2) return;
  const H = el.clientHeight || 236, top = 22, bot = 46, n = sp.items.length, ph = H - top - bot, pad = 4, slot = (W2 - 2 * pad) / n, bw = Math.min(24, slot * .62);
  const max = Math.max(sp.x + 1, ...sp.items.map(i => i.v)) * 1.1, yy = v => top + ph - ph * v / max;
  let s = `<svg width="${W2}" height="${H}" viewBox="0 0 ${W2} ${H}" role="img" aria-label="${esc(sp.label)}">`;
  sp.items.forEach((it, i) => {
    const cx = pad + slot * (i + .5), bh = ph * it.v / max, yb = top + ph - bh;
    s += `<g class="bar" tabindex="0" data-i="${i}" role="img" aria-label="${esc(it.aria)}"><rect class="hit" x="${cx - slot / 2 + 1}" y="2" width="${slot - 2}" height="${H - 4}" rx="6"/>`;
    if (bh > 0) s += `<path d="${barPath(cx - bw / 2, yb, bw, bh, Math.min(4, bh))}" fill="${it.ok ? sp.col : 'var(--sub)'}"/>`;
    if (slot >= 16) s += `<text class="bv" x="${cx}" y="${yb - 6}">${it.v}</text>`;
    s += `<circle cx="${cx}" cy="${top + ph + 14}" r="${Math.max(3, Math.min(8, slot / 2 - 1))}" fill="${it.c1}" stroke="${it.c2}" stroke-width="2"/>`;
    if (slot >= String(it.code).length * 6.5 + 8) s += `<text class="bx" x="${cx}" y="${top + ph + 39}">${esc(it.code)}</text>`;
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

/* ---------- Comparar ---------- */
function vCompare(L) {
  const [ca, cb] = S.ab[L.id], A = TT(L, ca), B = TT(L, cb), h = S.scope === 'h2h', first = sl(L.season - 5);
  let la, lb;
  if (h) { let hh = h2h(L, ca, cb); if (S.venue === 'split') hh = hh.filter(x => x.home); if (S.n) hh = hh.slice(0, S.n); la = hh; lb = hh.map(x => per(x.m, cb)); }
  else { la = pick(L, ca, S.n, S.venue === 'split' ? 'home' : 'all'); lb = pick(L, cb, S.n, S.venue === 'split' ? 'away' : 'all'); }
  const win = h ? `${S.n ? `Últimos ${S.n} enfrentamientos` : `Todos los enfrentamientos desde la ${first}`}${S.venue === 'split' ? ` en casa de ${A.n}` : ''} · ${la.length} partido${la.length === 1 ? '' : 's'}`
    : `${S.n ? `Últimos ${S.n} partidos de liga de cada equipo` : `Temporada ${seasonName(L.season)}`}${S.venue === 'split' ? ` · ${A.n} en casa, ${B.n} fuera` : ''}`;
  const sideH = (T, l, r) => { const c = cnt(l); return `<div class="side${r ? ' r' : ''}">${badge(T, 54)}<div><b>${esc(T.n)}</b><small>${h ? '' : `${l.length} partidos · `}${c.V}V ${c.E}E ${c.D}D</small><div class="form" aria-label="Resultados, del más antiguo al más reciente">${[...l].reverse().map(x => rs(x.res)).join('')}</div></div></div>`; };
  const drows = DUEL.map(k => {
    const m = MK[k], va = la.map(x => m.f(x, 'ft')).filter(v => v != null), vb = lb.map(x => m.f(x, 'ft')).filter(v => v != null), a = avg(va), b = avg(vb), mx = Math.max(a, b) || 1;
    return `<div class="drow"><span class="dv va">${va.length ? f1(a) : '—'}</span><div class="dt ta" aria-hidden="true"><i style="width:${a / mx * 100}%"></i></div><span class="dl">${m.n}</span><div class="dt tb" aria-hidden="true"><i style="width:${b / mx * 100}%"></i></div><span class="dv vb">${vb.length ? f1(b) : '—'}</span></div>`;
  }).join('');
  app.innerHTML = `<section class="green"><div class="wrap">
    <h1>${esc(A.n)} <span class="vs">vs</span> ${esc(B.n)}</h1>
    <div class="pick"><label class="fld"><span>Equipo A</span><select id="selA">${tOpts(L)}</select></label>
     <button type="button" class="ic" id="swap" aria-label="Intercambiar equipos">${ICON.swap}</button>
     <label class="fld"><span>Equipo B</span><select id="selB">${tOpts(L)}</select></label></div>
    <div class="ctrls">${seg('n', [[5, 'Últimos 5'], [10, 'Últimos 10'], [0, h ? 'Todos' : 'Temporada']], S.n, 'Partidos')}
     ${seg('scope', [['all', 'Contra cualquiera'], ['h2h', 'Entre ellos']], S.scope, 'Rival')}
     ${seg('venue', [['all', 'Casa y fuera'], ['split', h ? `En casa de ${esc(A.ab)}` : `${esc(A.ab)} en casa · ${esc(B.ab)} fuera`]], S.venue, 'Campo')}</div>
    <div class="card"><div class="dh">${sideH(A, la, 0)}${sideH(B, lb, 1)}</div>
     ${(h && !la.length) ? `<p class="empty">${esc(A.n)} y ${esc(B.n)} no se han enfrentado en liga desde la temporada ${first}.</p>` : drows}
     <p class="mut foot">Media por partido · ${esc(win)}</p></div>
  </div></section>
  <section class="wrap sec">${results(L, A, B, la, lb, h)}
   <div><h2>Estadísticas</h2><p class="mut" style="margin:4px 0 10px">Elige qué estadísticas quieres ver.</p>
   <div class="chips" role="group" aria-label="Estadísticas a mostrar">${MET.map(m => `<button type="button" class="chip" data-show="${m.k}" aria-pressed="${S.show.includes(m.k)}">${m.n}</button>`).join('')}</div></div>
   <div class="grid">${MET.filter(m => S.show.includes(m.k)).map(m => statCard(L, m, [{ T: A, l: la, col: 'var(--a)' }, { T: B, l: lb, col: 'var(--b)' }], 'c', h)).join('') || '<p class="empty">Elige al menos una estadística.</p>'}</div>
   ${keyPlayers(L, A, B)}</section>`;
  $('#selA').value = ca; $('#selB').value = cb;
}

function results(L, A, B, la, lb, h) {
  const one = (l, f) => { const r = l.map(f).filter(v => v != null); return r.length ? pct(r.filter(Boolean).length, r.length) : null; };
  const figs = `<div class="figs">${FIG.map(([n, f]) => {
    const pa = one(la, f), pb = one(lb, f);
    return `<div class="fr"><span>${n}</span><div class="pb"><b>${pa === null ? '—' : pa + '%'}</b><span><i style="width:${pa || 0}%;background:var(--a)"></i></span></div><div class="pb"><b>${pb === null ? '—' : pb + '%'}</b><span><i style="width:${pb || 0}%;background:var(--b)"></i></span></div></div>`;
  }).join('')}</div>`;
  const mrow = x => `<li><span class="d">${esc(fd(L, x.m))}${x.m.season < L.season ? `<br>Temp. ${sl(x.m.season)}` : ''}</span><span class="tn" style="flex-wrap:wrap;gap:4px 8px">${esc(TT(L, x.m.h).n)}<span class="sc">${score(x)}</span>${esc(TT(L, x.m.a).n)}</span>${rs(x.res)}</li>`;
  const bar = (segs, tot) => `<div class="stk" role="img" aria-label="${esc(segs.map(s => `${s[2]}: ${s[1]}`).join(', '))}">${segs.filter(s => s[1]).map(s => `<i class="${s[0]}" style="flex:${s[1]}">${s[1] / tot >= .1 ? s[1] + ('VED'.includes(s[0]) ? ' ' + s[0] : '') : ''}</i>`).join('')}</div>`;
  if (h) {
    const c = cnt(la), t = la.length;
    return `<article class="card"><div class="hd"><div><h2>Enfrentamientos directos</h2><p class="mut">Partidos de liga desde la temporada ${sl(L.season - 5)}, vistos desde ${esc(A.n)}</p></div></div>
    ${t ? `${bar([['A', c.V, 'Gana ' + A.n], ['E', c.E, 'Empates'], ['B', c.D, 'Gana ' + B.n]], t)}
    <div class="lgd" style="margin-top:8px"><span><i style="background:var(--a)"></i>${esc(A.n)} ${c.V}</span><span><i style="background:var(--draw)"></i>Empates ${c.E}</span><span><i style="background:var(--b)"></i>${esc(B.n)} ${c.D}</span></div>
    ${figs}<h3 style="margin-top:16px">Partidos</h3><ol class="ml">${la.map(mrow).join('')}</ol>`
      : `<p class="empty">No hay enfrentamientos en liga entre estos equipos desde la temporada ${sl(L.season - 5)}.</p>`}</article>`;
  }
  const row = (T, l) => { const c = cnt(l), t = l.length || 1; return `<div class="rrow"><span class="tn">${badge(T, 28)}<b>${esc(T.n)}</b></span>${bar([['V', c.V, 'Victorias'], ['E', c.E, 'Empates'], ['D', c.D, 'Derrotas']], t)}</div>`; };
  return `<article class="card"><div class="hd"><div><h2>Resultados</h2><p class="mut">Victorias (V), empates (E) y derrotas (D) en los partidos elegidos</p></div></div>
  ${row(A, la)}${row(B, lb)}${figs}
  <details><summary>Ver los partidos de ${esc(A.n)}</summary><ol class="ml">${la.map(mrow).join('')}</ol></details>
  <details><summary>Ver los partidos de ${esc(B.n)}</summary><ol class="ml">${lb.map(mrow).join('')}</ol></details></article>`;
}

function keyPlayers(L, A, B) {
  if (!L.hasPlayers) return '';
  const v = S.venue === 'split' && S.scope === 'all';
  const col = (T, ven) => {
    const list = pick(L, T.id, S.n, ven), ag = aggTeam(L, T.id, list), n = withLines(L, list);
    return `<div><span class="tn">${badge(T, 30)}<b style="font-size:18px">${esc(T.n)}</b></span><p class="mut" style="margin:2px 0 0;font-size:14px">${n} partido${n === 1 ? '' : 's'} de esta temporada</p>
    ${[['g', 'Goles'], ['sot', 'Tiros a puerta'], ['y', 'Amarillas']].map(([k, nm]) => {
      const top = ag.filter(o => o[k] > 0).sort((a, b) => b[k] - a[k] || a.min - b.min).slice(0, 3);
      return `<h4>${nm}</h4><ol>${top.length ? top.map(o => `<li><button type="button" class="lk" data-p="${esc(o.p.id)}">${esc(o.p.name)}</button><span><b>${o[k]}</b> <span class="mut">en ${o.pj} PJ</span></span></li>`).join('') : '<li class="mut">Ninguno</li>'}</ol>`;
    }).join('')}</div>`;
  };
  return `<article class="card"><div class="hd"><div><h2>Jugadores clave</h2><p class="mut">${S.n ? `Últimos ${S.n} partidos de cada equipo` : 'Toda la temporada'}${v ? ', con el mismo filtro de casa y fuera' : ''}. Solo cuentan los partidos de esta temporada. Pulsa un nombre para ver su ficha.</p></div></div>
  <div class="kp">${col(A, v ? 'home' : 'all')}${col(B, v ? 'away' : 'all')}</div></article>`;
}

/* ---------- Clasificación ---------- */
function vTable(L) {
  const st = standings(L), j = Math.max(0, ...st.map(r => r.pj));
  app.innerHTML = `<section class="green"><div class="wrap"><h1>Clasificación</h1><p>${esc(L.name)} · temporada ${seasonName(L.season)} · ${j} jornadas jugadas</p></div></section>
  <section class="wrap sec"><div class="card"><div class="scroll"><table class="tbl"><thead><tr><th class="pos">#</th><th class="l">Equipo</th><th>PJ</th><th>V</th><th>E</th><th>D</th><th>GF</th><th>GC</th><th>DG</th><th>Pts</th><th class="l">Últimos 5</th></tr></thead><tbody>
  ${st.map((r, i) => `<tr><td class="pos">${i + 1}</td><td class="l"><span class="tn">${badge(r.T, 26)}<button type="button" class="lk" data-team="${esc(r.T.id)}">${esc(r.T.n)}</button></span></td><td>${r.pj}</td><td>${r.v}</td><td>${r.e}</td><td>${r.d}</td><td>${r.gf}</td><td>${r.gc}</td><td>${r.gf - r.gc > 0 ? '+' : ''}${r.gf - r.gc}</td><td class="pts">${r.pts}</td><td class="l"><span class="form" style="margin:0;flex-wrap:nowrap">${pick(L, r.T.id, 0, 'all').slice(0, 5).reverse().map(x => rs(x.res)).join('')}</span></td></tr>`).join('')}
  </tbody></table></div><p class="mut" style="margin:10px 0 0;font-size:14px">Calculada con los resultados de liga de ESPN (no incluye sanciones de puntos). Pulsa un equipo para ver su ficha.</p></div></section>`;
}

/* ---------- Equipo ---------- */
function vTeam(L) {
  const c = S.t[L.id], T = TT(L, c), st = standings(L), pos = st.findIndex(x => x.T.id === c), R = st[pos], list = pick(L, c, S.tn, S.tv);
  const lavF = m => p => avg(L.teams.map(t => pick(L, t.id, S.tn, S.tv).map(x => m.f(x, p)).filter(v => v != null)).filter(a => a.length).map(avg));
  const tiles = ['gf', 'ga', 'cf', 'ca', 'sf', 'yf', 'ff'].map(k => {
    const m = MK[k], all = L.teams.map(t => ({ c: t.id, v: avg(pick(L, t.id, S.tn, S.tv).map(x => m.f(x, 'ft')).filter(v => v != null)) })).sort((a, b) => b.v - a.v), i = all.findIndex(x => x.c === c);
    return `<div class="tile"><span>${m.n}</span><b class="num">${list.length ? f1(all[i].v) : '—'}</b><small>${i + 1}º de ${all.length} en la liga</small></div>`;
  }).join('');
  const ag = aggTeam(L, c, list).filter(o => o.pj || o.p.t === c).sort((a, b) => b[S.ts] - a[S.ts] || b.min - a.min);
  const m = MK[S.tm], np = withLines(L, list);
  app.innerHTML = `<section class="green"><div class="wrap">
    <label class="fld" style="max-width:360px"><span>Equipo</span><select id="selT">${tOpts(L)}</select></label>
    <div class="thead">${badge(T, 72)}<div><h1>${esc(T.n)}</h1><p>${pos + 1}º en ${esc(L.short)} · ${R.pts} puntos · ${R.v}V ${R.e}E ${R.d}D · ${R.gf} goles a favor y ${R.gc} en contra</p></div></div>
    <div class="ctrls">${seg('tn', [[5, 'Últimos 5'], [10, 'Últimos 10'], [0, 'Temporada']], S.tn, 'Partidos')}${seg('tv', [['all', 'Casa y fuera'], ['home', 'En casa'], ['away', 'Fuera']], S.tv, 'Campo')}</div>
    <div class="tiles">${tiles}</div><p style="opacity:.85;font-size:14px;margin-top:10px">Medias por partido. La posición ordena a los equipos de más a menos.</p>
  </div></section>
  <section class="wrap sec">
   <div class="grid">
    <div><label class="fld" style="display:block;margin-bottom:12px"><span>Estadística</span><select id="selM">${MET.map(x => `<option value="${x.k}">${esc(x.n)}</option>`).join('')}</select></label>
    ${statCard(L, m, [{ T, l: list, col: 'var(--a)', lav: lavF(m) }], 't', false)}</div>
    <article class="card"><div class="hd"><div><h2>Partidos</h2><p class="mut">Del más reciente al más antiguo. Córners y tiros a puerta: a favor-en contra</p></div></div>
    <div class="scroll"><table class="tbl"><thead><tr><th>Fecha</th><th class="l">Rival</th><th>Res.</th><th>Córners</th><th>Amar.</th><th>T. puerta</th><th>Faltas</th></tr></thead><tbody>
    ${list.map(x => { const O = TT(L, x.opp); return `<tr><td>${esc(x.m.dt.toLocaleDateString('es-ES', x.m.season < L.season ? { day: 'numeric', month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' }))}</td><td class="l"><span class="tn">${badge(O, 22)}${esc(O.n)} <span class="mut">(${x.home ? 'C' : 'F'})</span></span></td><td><span class="tn">${x.gf}-${x.ga} ${rs(x.res)}</span></td><td>${dash(x.F.c)}-${dash(x.A.c)}</td><td>${x.F.y}</td><td>${dash(x.F.sot)}-${dash(x.A.sot)}</td><td>${dash(x.F.f)}</td></tr>`; }).join('') || '<tr><td colspan="7">Sin partidos</td></tr>'}
    </tbody></table></div></article>
   </div>
   ${L.hasPlayers ? `<article class="card"><div class="hd"><div><h2>Plantilla</h2><p class="mut">Estadísticas de cada jugador en los partidos elegidos de esta temporada (${np} partido${np === 1 ? '' : 's'}). Pulsa una columna para ordenar y un nombre para ver su ficha.</p></div></div>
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
    for (const o of aggTeam(L, t.id, pick(L, t.id, S.pn, 'all'))) if (o.pj) { o.T = t; rows.push(o); }
  }
  if (S.pp) rows = rows.filter(o => o.p.pos === S.pp);
  const k = S.ps, kn = (PCOLS.find(c => c[0] === k) || ['', 'Goles'])[1];
  rows.sort((a, b) => b[k] - a[k] || a.min - b.min);
  app.innerHTML = `<section class="green"><div class="wrap"><h1>Jugadores</h1><p>${esc(L.name)} · temporada ${seasonName(L.season)} · ranking ordenado por ${esc(kn.toLowerCase())}</p>
   <div class="ctrls" style="margin-bottom:0">${seg('pn', [[0, 'Temporada'], [10, 'Últimos 10'], [5, 'Últimos 5']], S.pn, 'Partidos')}${seg('pp', [['', 'Todos'], ['POR', 'Porteros'], ['DEF', 'Defensas'], ['MED', 'Medios'], ['DEL', 'Delanteros']], S.pp, 'Posición')}
   <label class="fld" style="min-width:220px"><span class="sr">Equipo</span><select id="selPT"><option value="">Todos los equipos</option>${tOpts(L)}</select></label></div></div></section>
  <section class="wrap sec"><div class="card">${L.hasPlayers ? `<div class="scroll"><table class="tbl" id="plist"><thead><tr><th class="pos">#</th><th class="l">Jugador</th><th class="l">Equipo</th>${PCOLS.map(([c, n]) => `<th aria-sort="${k === c ? 'descending' : 'none'}"><button type="button" class="sb" data-ps="${c}">${n}</button></th>`).join('')}<th>${esc(kn)} por partido</th></tr></thead><tbody>
  ${rows.slice(0, S.plim).map((o, i) => `<tr><td class="pos">${i + 1}</td><td class="l"><button type="button" class="lk" data-p="${esc(o.p.id)}">${esc(o.p.name)}</button> <span class="mut">${esc(o.p.pos)}</span></td><td class="l"><span class="tn">${badge(o.T, 22)}${esc(o.T.ab)}</span></td>${PCOLS.map(([c]) => `<td${c === k ? ' class="pts"' : ''}>${o[c]}</td>`).join('')}<td>${(o[k] / o.pj).toLocaleString('es-ES', { maximumFractionDigits: 2 })}</td></tr>`).join('') || '<tr><td colspan="12">Sin jugadores</td></tr>'}
  </tbody></table></div>
  ${rows.length > S.plim ? `<button type="button" class="more" data-more>Mostrar 30 más (${rows.length - S.plim} restantes)</button>` : ''}
  <p class="mut" style="margin:10px 0 0;font-size:14px">Partidos de liga de esta temporada. Pulsa una columna para ordenar y un nombre para ver la ficha del jugador.</p>`
    : '<p class="empty">Los datos de jugadores no están disponibles ahora mismo.</p>'}</div></section>`;
  $('#selPT').value = S.pt;
}

/* ---------- Ficha de jugador ---------- */
function dlgRender() {
  const L = LB[S.lg]; if (!L || !L.info[S.pl]) { dlg.close(); return; }
  const p = pinfo(L, S.pl), apps = [];
  for (const m of L.cur) {
    const pm = L.lines[m.id]; if (!pm) continue;
    for (const s of ['h', 'a']) { const l = pm[s].find(z => z[0] === p.id); if (l) apps.push({ x: per(m, s === 'h' ? m.h : m.a), l }); }
  }
  const T = TT(L, p.t || apps[0]?.x.c);
  const tot = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; for (const a of apps) a.l.forEach((v, i) => { if (i) tot[i] += v || 0; });
  const st = PST.find(s => s.k === S.dk) || PST[2], last = apps.slice(0, 10), vals = last.map(a => a.l[st.i]);
  const x = st.th.includes(S.dx) ? S.dx : st.th[0];
  const rows = st.th.map(t => {
    const n = vals.length, k = vals.filter(v => v > t).length, pc = pct(k, n);
    return `<tr><th scope="row">Más de ${f1(t)}</th><td><button type="button" class="cell${pc >= 70 ? ' hi' : ''}" style="--p:${Math.max(pc, 3)}%" data-dx="${t}" aria-pressed="${t === x}" ${n ? '' : 'disabled'} aria-label="Más de ${f1(t)}: ${k} de ${n} partidos">${n ? pc + '%' : '—'}<small>${k}/${n}</small></button></td></tr>`;
  }).join('');
  const items = [...last].reverse().map(a => {
    const O = TT(L, a.x.opp), v = a.l[st.i];
    return { v, ok: v > x, code: O.ab, c1: O.c1, c2: O.c2, aria: `${fd(L, a.x.m)} contra ${O.n}: ${v}`,
      tip: `<b>${esc(fd(L, a.x.m))}</b><br>${esc(TT(L, a.x.m.h).n)} ${score(a.x)} ${esc(TT(L, a.x.m.a).n)}<br>${a.l[1] ? 'Titular' : 'Suplente'} · ${a.l[9] ? a.l[9] + ' minutos · ' : ''}${esc(st.n)}: <b>${v}</b>` };
  });
  dlg.innerHTML = `<div class="dlg"><div class="dhd"><span class="tn">${badge(T, 44)}<span><b style="font-size:26px">${esc(p.name)}</b><br><span class="mut">${esc([p.num, POS[p.pos], T.n].filter(Boolean).join(' · '))}</span></span></span><button type="button" class="x" data-dclose aria-label="Cerrar ficha">${ICON.x}</button></div>
  <div class="tiles" style="margin-top:14px">${[['PJ', apps.length], ['Minutos', tot[9]], ['Goles', tot[2]], ['Asistencias', tot[3]], ['Tiros a puerta', tot[5]], ['Amarillas', tot[7]]].map(([n, v]) => `<div class="tile" style="background:var(--chip)"><span>${n}</span><b class="num">${v}</b></div>`).join('')}</div>
  <p class="mut" style="font-size:14px;margin:6px 0 14px">Totales de la temporada ${seasonName(L.season)} en liga.</p>
  <div class="chips" role="group" aria-label="Estadística">${PST.map(s => `<button type="button" class="chip" data-dk="${s.k}" aria-pressed="${s.k === st.k}">${s.n}</button>`).join('')}</div>
  <h3 style="margin-top:16px">${esc(st.n)} en sus últimos ${last.length} partidos</h3>
  ${last.length ? `<table class="thr" style="max-width:360px"><tbody>${rows}</tbody></table>
  <div class="chart" id="pchart"></div>
  <div class="lgd"><span><i style="background:var(--a)"></i>Supera la línea</span><span><i style="background:var(--sub)"></i>No la supera</span><span><i class="dash"></i>Línea ${f1(x)}</span></div>` : '<p class="empty">No ha jugado todavía.</p>'}</div>`;
  const ch = $('#pchart');
  if (ch) { ch._spec = { items, x, col: 'var(--a)', label: `${p.name}: ${st.n} por partido` }; ro.observe(ch); requestAnimationFrame(() => draw(ch)); }
}
function openP(id) { S.pl = id; S.dx = null; dlgRender(); if (!dlg.open) dlg.showModal(); }

/* ---------- Render y eventos ---------- */
const VIEWS = { comparar: vCompare, clasificacion: vTable, equipo: vTeam, jugadores: vPlayers };
const view = () => { const h = location.hash.slice(1); return VIEWS[h] ? h : 'comparar'; };
const sig = el => {
  if (!el || el === D.body || !app.contains(el)) return null;
  if (el.id) return '#' + el.id;
  const ds = Object.entries(el.dataset); if (!ds.length) return null;
  return el.tagName.toLowerCase() + ds.map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`).join('');
};
function renderNote() {
  const L = LB[S.lg], t = CHECKED || L?.updated;
  $('#note').innerHTML = `Datos reales de ESPN, partidos de liga. Se actualizan solos cada día${t ? ` · última comprobación: ${esc(new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}` : ''}.`;
}
function render() {
  const f = sig(D.activeElement);
  hideTip(); ro.disconnect(); PEND = [];
  $('#lgs').innerHTML = LGS.map(([id, short]) => `<button type="button" data-lg="${id}" aria-pressed="${S.lg === id}">${short}</button>`).join('');
  const v = view();
  $$('#views a[href^="#"]').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + v ? 'page' : 'false'));
  const L = LB[S.lg];
  if (!L) {
    app.innerHTML = loadErr ? `<div class="wrap sec"><p class="empty">No se han podido cargar los datos (${esc(loadErr)}). Prueba a recargar la página.</p></div>` : '<p class="wrap loading mut">Cargando estadísticas…</p>';
    if (!loadErr) { const id = S.lg; loadLeague(id).then(() => { if (id === S.lg) { renderNote(); render(); } }).catch(e => { if (id === S.lg) { loadErr = e.message; render(); } }); }
    return;
  }
  fix(L);
  VIEWS[v](L);
  $$('#app .chart').forEach(el => { el._spec = PEND[+el.dataset.c]; ro.observe(el); draw(el); });
  if (f) { const el = D.querySelector(f); if (el) el.focus({ preventScroll: true }); }
}
const go = () => { save(); render(); };
const num = v => /^-?\d+$/.test(v) ? +v : v;
D.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (dlg.contains(b)) {
    if ('dclose' in d) dlg.close();
    else if (d.dk) { S.dk = d.dk; S.dx = null; save(); dlgRender(); }
    else if (d.dx) { S.dx = +d.dx; dlgRender(); }
    return;
  }
  if (d.lg) { if (S.lg !== d.lg) { S.lg = d.lg; S.open = null; S.pt = ''; S.plim = 30; loadErr = null; go(); renderNote(); } return; }
  if (d.k) { S[d.k] = num(d.v); if (d.k === 'pn' || d.k === 'pp') S.plim = 30; go(); return; }
  if (d.per) { S.per[d.per] = d.v; if (S.open && d.per === S.open.c + S.open.k) S.open = null; go(); return; }
  if (d.o) { const [c, k, i, x] = d.o.split('|'), o = { c, k, i: +i, x: +x }, s = S.open; S.open = s && s.c === o.c && s.k === o.k && s.i === o.i && s.x === o.x ? null : o; go(); return; }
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
renderNote();
render();
})();
