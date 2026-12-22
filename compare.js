/* compare.js — sección "Comparar"
   Dos equipos de la misma liga: últimos 5 / 10 partidos o toda la temporada, contra cualquier rival
   o en sus enfrentamientos directos (desde la 21/22). Tablas "Más de X", gráficos partido a partido
   y jugadores clave.
   Lee data/<liga>.json y data/<liga>-players.json, que genera update-data.cjs cada día. */
(() => {
'use strict';
const D = document, q = s => D.querySelector(s), qa = s => [...D.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
const f1 = v => v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = (k, n) => n ? Math.round(100 * k / n) : 0;
const sl = y => `${y % 100}/${(y + 1) % 100}`;

const LGS = [['esp.1', 'LaLiga'], ['eng.1', 'Premier League'], ['ita.1', 'Serie A'], ['ger.1', 'Bundesliga'], ['fra.1', 'Ligue 1']];
const DEF = { 'esp.1': ['83', '89'], 'eng.1': ['359', '364'], 'ita.1': ['110', '111'], 'ger.1': ['132', '124'], 'fra.1': ['160', '176'] };
const KEY = 'cmp-v1';

/* ---------- estado ---------- */
const S = { lg: 'esp.1', ab: {}, n: 10, scope: 'all', venue: 'all', show: ['gf', 'ga', 'ct', 'cf', 'yf', 'sf', 'ff'], per: {}, open: null, dk: 'sot', dx: null, pl: null };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* sin localStorage */ }
S.open = null; S.pl = null;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...S, open: null, pl: null })); } catch (e) { /* nada */ } };

/* ---------- datos ---------- */
const CACHE = {};
const load = f => CACHE[f] ??= fetch(`data/${f}`, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
let L = null, P = null, loadErr = null, CHECKED = null;
load('index.json').then(d => { CHECKED = d.updated; if (L) render(); }).catch(() => {});

function per(m, c) {
  const h = m.h === c;
  return { m, c, home: h, opp: h ? m.a : m.h, F: h ? m.hs : m.as, A: h ? m.as : m.hs, gf: h ? m.hg : m.ag, ga: h ? m.ag : m.hg,
    me: h ? 'h' : 'a', op: h ? 'a' : 'h', res: (h ? m.hg - m.ag : m.ag - m.hg) > 0 ? 'V' : m.hg === m.ag ? 'E' : 'D' };
}
const teamMatches = c => L.matches.filter(m => m.h === c || m.a === c).sort((x, y) => y.d.localeCompare(x.d)).map(m => per(m, c));
function pick(c, n, venue) {
  let a = teamMatches(c);
  if (n === 0) a = a.filter(x => x.m.s === L.season);
  if (venue === 'home') a = a.filter(x => x.home); else if (venue === 'away') a = a.filter(x => !x.home);
  return n ? a.slice(0, n) : a;
}
const h2h = (a, b) => L.matches.filter(m => (m.h === a && m.a === b) || (m.h === b && m.a === a)).sort((x, y) => y.d.localeCompare(x.d)).map(m => per(m, a));

/* ---------- estadísticas ---------- */
// eventos del partido: [lado, tipo, parte, minuto]  tipo G/P/O = gol, Y amarilla, R roja
const evc = (x, side, types, p) => x.m.ev.filter(e => e[0] === side && types.includes(e[1]) && (p === 'ft' || String(e[2]) === p)).length;
const goalsOK = x => evc(x, 'h', 'GPO', 'ft') === x.m.hg && evc(x, 'a', 'GPO', 'ft') === x.m.ag;
const G = (x, side, p) => p === 'ft' ? (side === x.me ? x.gf : x.ga) : goalsOK(x) ? evc(x, side, 'GPO', p) : null;
const Y = (x, side, p) => evc(x, side, 'Y', p);
const st = (o, k) => o && o[k] != null ? o[k] : null;
const add = (a, b) => a == null || b == null ? null : a + b;
const MET = [
  { k: 'gf', n: 'Goles marcados', per: 1, f: (x, p) => G(x, x.me, p), th: [.5, 1.5, 2.5], th2: [.5, 1.5] },
  { k: 'ga', n: 'Goles recibidos', per: 1, f: (x, p) => G(x, x.op, p), th: [.5, 1.5, 2.5], th2: [.5, 1.5] },
  { k: 'gt', n: 'Goles en el partido', per: 1, tot: 1, f: (x, p) => add(G(x, x.me, p), G(x, x.op, p)), th: [1.5, 2.5, 3.5], th2: [.5, 1.5, 2.5] },
  { k: 'cf', n: 'Córners a favor', f: x => st(x.F, 'c'), th: [3.5, 4.5, 5.5, 6.5] },
  { k: 'ca', n: 'Córners en contra', f: x => st(x.A, 'c'), th: [3.5, 4.5, 5.5, 6.5] },
  { k: 'ct', n: 'Córners totales', tot: 1, f: x => add(st(x.F, 'c'), st(x.A, 'c')), th: [7.5, 8.5, 9.5, 10.5, 11.5] },
  { k: 'yf', n: 'Tarjetas amarillas', per: 1, f: (x, p) => Y(x, x.me, p), th: [.5, 1.5, 2.5, 3.5], th2: [.5, 1.5] },
  { k: 'yt', n: 'Amarillas en el partido', per: 1, tot: 1, f: (x, p) => Y(x, 'h', p) + Y(x, 'a', p), th: [2.5, 3.5, 4.5, 5.5], th2: [.5, 1.5, 2.5] },
  { k: 'ff', n: 'Faltas cometidas', f: x => st(x.F, 'f'), th: [9.5, 11.5, 13.5] },
  { k: 'fp', n: 'Faltas en el partido', tot: 1, f: x => add(st(x.F, 'f'), st(x.A, 'f')), th: [20.5, 23.5, 26.5] },
  { k: 'sf', n: 'Tiros a puerta', f: x => st(x.F, 'sot'), th: [2.5, 3.5, 4.5, 5.5] },
  { k: 'sa', n: 'Tiros a puerta recibidos', f: x => st(x.A, 'sot'), th: [2.5, 3.5, 4.5, 5.5] },
  { k: 'sh', n: 'Tiros totales', f: x => st(x.F, 'sh'), th: [8.5, 10.5, 12.5, 14.5] },
];
const MK = Object.fromEntries(MET.map(m => [m.k, m]));
const DUEL = ['gf', 'ga', 'cf', 'sf', 'yf', 'ff'];
const firstGoal = x => x.m.ev.find(e => 'GPO'.includes(e[1]));
const FIG = [
  ['Marca primero', x => x.gf + x.ga === 0 ? false : goalsOK(x) ? firstGoal(x)[0] === x.me : null],
  ['Ambos marcan', x => x.gf > 0 && x.ga > 0],
  ['Portería a cero', x => x.ga === 0],
  ['Gana al descanso', x => goalsOK(x) ? evc(x, x.me, 'GPO', '1') > evc(x, x.op, 'GPO', '1') : null],
];
const PST = [{ k: 'g', n: 'Goles', i: 2, th: [.5, 1.5] }, { k: 'as', n: 'Asistencias', i: 3, th: [.5] }, { k: 'sot', n: 'Tiros a puerta', i: 5, th: [.5, 1.5, 2.5] },
  { k: 'sh', n: 'Tiros', i: 4, th: [.5, 1.5, 2.5, 3.5] }, { k: 'f', n: 'Faltas', i: 6, th: [.5, 1.5, 2.5] }, { k: 'y', n: 'Amarillas', i: 7, th: [.5] }];
const POSN = { POR: 'Portero', DEF: 'Defensa', MED: 'Centrocampista', DEL: 'Delantero' };

/* ---------- piezas ---------- */
const T = id => L.teams[id] ?? { n: '?', s: '?', a: '?', c: '#555' };
const tname = id => T(id).s || T(id).n;
function badge(id, s = 36) {
  const t = T(id), lum = (() => { const h = (t.c || '#555555').replace('#', ''); if (h.length !== 6) return 0; const v = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); return (v[0] * 299 + v[1] * 587 + v[2] * 114) / 1000; })();
  return `<span class="cmp-bdg" style="width:${s}px;height:${s}px;--bc:${esc(t.c || '#555')};color:${lum > 150 ? '#111' : '#fff'};font-size:${Math.round(s * .3)}px" aria-hidden="true"><b>${esc(t.a)}</b>${t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy" onload="this.classList.add('ok')" onerror="this.remove()">` : ''}</span>`;
}
const rs = r => `<span class="cmp-rs ${r}" title="${{ V: 'Victoria', E: 'Empate', D: 'Derrota' }[r]}">${r}</span>`;
const seg = (k, opts, cur, label, attr = 'k') => `<div class="cmp-seg" role="group" aria-label="${esc(label)}">${opts.map(([v, t]) => `<button type="button" data-cmp-${attr}="${esc(k)}" data-v="${esc(v)}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join('')}</div>`;
const fd = m => new Date(m.d).toLocaleDateString('es-ES', m.s < L.season ? { day: 'numeric', month: 'short', year: '2-digit' } : { weekday: 'short', day: 'numeric', month: 'short' });
const score = x => `${x.m.hg}-${x.m.ag}`;
const cntR = l => { const o = { V: 0, E: 0, D: 0 }; for (const x of l) o[x.res]++; return o; };

function sentence(m, a, b, A, B, na, nb, h) {
  if (!na || !nb) return 'Sin partidos suficientes para comparar.';
  if (h && m.tot) return `En sus enfrentamientos hay ${f1(a)} de media por partido.`;
  if (Math.abs(a - b) < .05) return 'Los dos equipos promedian prácticamente lo mismo.';
  const [hi, lo, H, Lo] = a > b ? [a, b, A, B] : [b, a, B, A];
  if (lo === 0) return `<b>${esc(tname(H))}</b> promedia ${f1(hi)} y ${esc(tname(Lo))}, 0.`;
  return `<b>${esc(tname(H))}</b> promedia un ${Math.round((hi / lo - 1) * 100)}% más que ${esc(tname(Lo))}.`;
}

let PEND = [];
function statCard(m, sides, h) {
  const p = m.per ? (S.per[m.k] || 'ft') : 'ft', th = p === 'ft' ? m.th : m.th2;
  const vals = sides.map(s => s.l.map(x => ({ x, v: m.f(x, p) })).filter(o => o.v != null));
  const av = vals.map(a => avg(a.map(o => o.v)));
  const [a, b] = av, t = a + b;
  const top = `<div class="cmp-avg"><span><i class="cmp-dot" style="background:var(--cmp-a)"></i><b>${vals[0].length ? f1(a) : '—'}</b></span>
    <div class="cmp-split" aria-hidden="true"><i class="cmp-s1" style="flex:${t ? a : 1}"></i><i class="cmp-s2" style="flex:${t ? b : 1}"></i></div>
    <span><b>${vals[1].length ? f1(b) : '—'}</b><i class="cmp-dot" style="background:var(--cmp-b)"></i></span></div>
    <p class="cmp-sent">${sentence(m, a, b, sides[0].c, sides[1].c, vals[0].length, vals[1].length, h)}</p>`;
  const isOpen = (i, x) => S.open && S.open.k === m.k && S.open.i === i && S.open.x === x;
  const rows = th.map(x => `<tr><th scope="row">Más de ${f1(x)}</th>${sides.map((s, i) => {
    const n = vals[i].length, k = vals[i].filter(o => o.v > x).length, pc = pct(k, n);
    return `<td><button type="button" class="cmp-cell${pc >= 70 ? ' hi' : ''}" style="--p:${Math.max(pc, 3)}%" data-cmp-o="${m.k}|${i}|${x}" aria-pressed="${isOpen(i, x)}" aria-label="${esc(tname(s.c))}, más de ${f1(x)}: ${k} de ${n} partidos" ${n ? '' : 'disabled'}>${n ? pc + '%' : '—'}<small>${k}/${n}</small></button></td>`;
  }).join('')}</tr>`).join('');
  let det = '';
  const o = S.open;
  if (o && o.k === m.k && th.includes(o.x) && sides[o.i] && vals[o.i].length) {
    const s = sides[o.i], list = [...vals[o.i]].reverse(), k = list.filter(z => z.v > o.x).length;
    const items = list.map(({ x, v }) => {
      const O = T(x.opp);
      const dd = new Date(x.m.d);
      return { v, ok: v > o.x, code: h ? `${String(dd.getMonth() + 1).padStart(2, '0')}/${String(dd.getFullYear()).slice(2)}` : O.a, col: O.c || '#555', aria: `${fd(x.m)}, ${x.home ? 'en casa' : 'fuera'} contra ${O.n}: ${v}`,
        tip: `<b>${esc(fd(x.m))}</b>${x.m.s < L.season ? ' · temp. ' + sl(x.m.s) : ''}<br>${esc(tname(x.m.h))} ${score(x)} ${esc(tname(x.m.a))}<br>${esc(m.n)}: <b>${v}</b>`,
        row: [fd(x.m), `${tname(x.m.h)} ${score(x)} ${tname(x.m.a)}`, v] };
    });
    PEND.push({ items, x: o.x, col: s.col, label: `${T(s.c).n}: ${m.n} por partido, más de ${f1(o.x)} en ${k} de ${list.length}` });
    det = `<div class="cmp-detail"><div class="cmp-dhd"><div><span class="cmp-tn">${badge(s.c, 26)}<b>${esc(tname(s.c))} · más de ${f1(o.x)}</b></span>
      <div class="cmp-mut">${k} de ${list.length} partidos (${pct(k, list.length)}%) · del más antiguo al más reciente</div></div>
      <button type="button" class="cmp-x" data-cmp-close aria-label="Cerrar detalle">✕</button></div>
      <div class="cmp-chart" data-c="${PEND.length - 1}"></div>
      <div class="cmp-lgd"><span><i style="background:${s.col}"></i>Supera la línea</span><span><i style="background:var(--cmp-sub)"></i>No la supera</span><span><i class="dash"></i>Línea ${f1(o.x)}</span></div>
      <details><summary>Ver datos de cada partido</summary><div class="cmp-scroll"><table class="cmp-tbl"><thead><tr><th>Fecha</th><th class="l">Partido</th><th>${esc(m.n)}</th></tr></thead>
      <tbody>${items.map(i => `<tr><td>${esc(i.row[0])}</td><td class="l">${esc(i.row[1])}</td><td>${i.v}${i.ok ? ' ✓' : ''}</td></tr>`).join('')}</tbody></table></div></details></div>`;
  }
  const missing = sides.some((s, i) => vals[i].length < s.l.length) ? `<p class="cmp-mut cmp-small">ESPN no tiene este dato en algún partido: se cuentan solo los que lo tienen.</p>` : '';
  return `<article class="cmp-card"><div class="cmp-hd"><h3>${esc(m.n)}</h3>${m.per ? seg(m.k, [['ft', 'Partido'], ['1', '1ª parte'], ['2', '2ª parte']], p, 'Periodo de ' + m.n, 'per') : ''}</div>${top}
    <table class="cmp-thr"><thead><tr><td></td>${sides.map(s => `<th scope="col"><span class="cmp-tn">${badge(s.c, 22)}${esc(T(s.c).a)}</span></th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    ${missing}<p class="cmp-mut cmp-small">Pulsa un porcentaje para verlo partido a partido.</p>${det}</article>`;
}

/* ---------- gráfico partido a partido ---------- */
const barPath = (x, y, w, h, r) => `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
function draw(el) {
  const sp = el._spec, W = el.clientWidth; if (!sp || !W) return;
  const H = el.clientHeight || 236, top = 22, bot = 46, n = sp.items.length, ph = H - top - bot, pad = 4, slot = (W - 2 * pad) / n, bw = Math.min(24, slot * .62);
  const max = Math.max(sp.x + 1, ...sp.items.map(i => i.v)) * 1.1, yy = v => top + ph - ph * v / max;
  let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(sp.label)}">`;
  sp.items.forEach((it, i) => {
    const cx = pad + slot * (i + .5), bh = ph * it.v / max, yb = top + ph - bh;
    s += `<g class="bar" tabindex="0" data-i="${i}" role="img" aria-label="${esc(it.aria)}"><rect class="hit" x="${cx - slot / 2 + 1}" y="2" width="${slot - 2}" height="${H - 4}" rx="6"/>`;
    if (bh > 0) s += `<path d="${barPath(cx - bw / 2, yb, bw, bh, Math.min(4, bh))}" fill="${it.ok ? sp.col : 'var(--cmp-sub)'}"/>`;
    if (slot >= 16) s += `<text class="bv" x="${cx}" y="${yb - 6}">${it.v}</text>`;
    s += `<circle cx="${cx}" cy="${top + ph + 14}" r="${Math.max(3, Math.min(8, slot / 2 - 1))}" fill="${esc(it.col)}" stroke="var(--line)" stroke-width="1.5"/>`;
    if (slot >= it.code.length * 6 + 8) s += `<text class="bx" x="${cx}" y="${top + ph + 39}">${esc(it.code)}</text>`;
    s += '</g>';
  });
  s += `<line class="ax" x1="${pad}" x2="${W - pad}" y1="${top + ph}" y2="${top + ph}"/><line class="ref" x1="${pad}" x2="${W - pad}" y1="${yy(sp.x)}" y2="${yy(sp.x)}"/></svg>`;
  el.innerHTML = s;
}
const ro = new ResizeObserver(es => { for (const e of es) draw(e.target); });
let tip;
function showTip(g) {
  const ch = g.closest('.cmp-chart'), it = ch?._spec?.items[+g.dataset.i]; if (!it) return;
  const dlg = q('#cmpDlg'), host = dlg?.open ? dlg : D.body;
  if (!tip) { tip = D.createElement('div'); tip.className = 'cmp-tip'; tip.setAttribute('role', 'tooltip'); }
  if (tip.parentNode !== host) host.appendChild(tip);
  tip.innerHTML = it.tip; tip.hidden = false;
  const r = g.querySelector('.hit').getBoundingClientRect(), w = tip.offsetWidth, hh = tip.offsetHeight;
  tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  tip.style.top = Math.max(8, r.top - hh + 10) + 'px';
}
const hideTip = () => { if (tip) tip.hidden = true; };

/* ---------- vista ---------- */
function results(A, B, la, lb, h) {
  const figs = `<div class="cmp-figs">${FIG.map(([n, f]) => {
    const one = l => { const r = l.map(f).filter(v => v != null); return r.length ? pct(r.filter(Boolean).length, r.length) : null; };
    const pa = one(la), pb = one(lb);
    return `<div class="cmp-fr"><span>${n}</span><div class="cmp-pb"><b>${pa == null ? '—' : pa + '%'}</b><span><i style="width:${pa || 0}%;background:var(--cmp-a)"></i></span></div><div class="cmp-pb"><b>${pb == null ? '—' : pb + '%'}</b><span><i style="width:${pb || 0}%;background:var(--cmp-b)"></i></span></div></div>`;
  }).join('')}</div>`;
  const mrow = x => `<li><span class="cmp-d">${esc(fd(x.m))}${x.m.s < L.season ? `<br>Temp. ${sl(x.m.s)}` : ''}</span><span class="cmp-tn cmp-wrap">${esc(tname(x.m.h))}<span class="cmp-sc">${score(x)}</span>${esc(tname(x.m.a))}</span>${rs(x.res)}</li>`;
  const bar = (segs, tot) => `<div class="cmp-stk" role="img" aria-label="${esc(segs.map(s => `${s[2]}: ${s[1]}`).join(', '))}">${segs.filter(s => s[1]).map(s => `<i class="${s[0]}" style="flex:${s[1]}">${s[1] / tot >= .1 ? s[1] + ('VED'.includes(s[0]) ? ' ' + s[0] : '') : ''}</i>`).join('')}</div>`;
  if (h) {
    const c = cntR(la), t = la.length;
    return `<article class="cmp-card"><div class="cmp-hd"><div><h2>Enfrentamientos directos</h2><p class="cmp-mut">Partidos de liga desde la temporada ${sl(L.season - 5)}, vistos desde ${esc(tname(A))}</p></div></div>
      ${t ? `${bar([['A', c.V, 'Gana ' + tname(A)], ['E', c.E, 'Empates'], ['B', c.D, 'Gana ' + tname(B)]], t)}
      <div class="cmp-lgd"><span><i style="background:var(--cmp-a)"></i>${esc(tname(A))} ${c.V}</span><span><i style="background:var(--cmp-draw)"></i>Empates ${c.E}</span><span><i style="background:var(--cmp-b)"></i>${esc(tname(B))} ${c.D}</span></div>
      ${figs}<h3 class="cmp-h3">Partidos</h3><ol class="cmp-ml">${la.map(mrow).join('')}</ol>`
        : `<p class="cmp-empty">No hay enfrentamientos en liga entre estos equipos desde la temporada ${sl(L.season - 5)}.</p>`}</article>`;
  }
  const row = (c, l) => { const r = cntR(l); return `<div class="cmp-rrow"><span class="cmp-tn">${badge(c, 28)}<b>${esc(tname(c))}</b></span>${bar([['V', r.V, 'Victorias'], ['E', r.E, 'Empates'], ['D', r.D, 'Derrotas']], l.length || 1)}</div>`; };
  return `<article class="cmp-card"><div class="cmp-hd"><div><h2>Resultados</h2><p class="cmp-mut">Victorias (V), empates (E) y derrotas (D) en los partidos elegidos</p></div></div>
    ${row(A, la)}${row(B, lb)}${figs}
    <details><summary>Ver los partidos de ${esc(tname(A))}</summary><ol class="cmp-ml">${la.map(mrow).join('')}</ol></details>
    <details><summary>Ver los partidos de ${esc(tname(B))}</summary><ol class="cmp-ml">${lb.map(mrow).join('')}</ol></details></article>`;
}

function aggPlayers(c, list) {
  const map = new Map();
  if (!P) return [];
  for (const x of list) {
    const ls = P.matches[x.m.id]?.[x.me]; if (!ls) continue;
    for (const l of ls) {
      let o = map.get(l[0]);
      if (!o) { const inf = P.info[l[0]] ?? ['?', '', '', c]; o = { id: l[0], name: inf[0], pos: inf[1], num: inf[2], pj: 0, tit: 0, g: 0, as: 0, sh: 0, sot: 0, f: 0, y: 0, r: 0 }; map.set(l[0], o); }
      o.pj++; o.tit += l[1]; o.g += l[2]; o.as += l[3]; o.sh += l[4]; o.sot += l[5]; o.f += l[6]; o.y += l[7]; o.r += l[8];
    }
  }
  return [...map.values()];
}
function keyPlayers(A, B) {
  const v = S.venue === 'split' && S.scope === 'all';
  if (!P) return `<article class="cmp-card"><h2>Jugadores clave</h2><p class="cmp-mut">Cargando jugadores…</p></article>`;
  const col = (c, ven) => {
    const l = pick(c, S.n, ven).filter(x => x.m.s === L.season), ag = aggPlayers(c, l);
    return `<div><span class="cmp-tn">${badge(c, 30)}<b class="cmp-big">${esc(tname(c))}</b></span><p class="cmp-mut cmp-small">${l.length} partido${l.length === 1 ? '' : 's'} de esta temporada</p>
      ${[['g', 'Goles'], ['sot', 'Tiros a puerta'], ['y', 'Amarillas']].map(([k, n]) => {
        const top = ag.filter(o => o[k] > 0).sort((a, b) => b[k] - a[k] || a.pj - b.pj).slice(0, 3);
        return `<h4>${n}</h4><ol>${top.length ? top.map(o => `<li><button type="button" class="cmp-lk" data-cmp-p="${esc(o.id)}">${esc(o.name)}</button><span><b>${o[k]}</b> <span class="cmp-mut">en ${o.pj} PJ</span></span></li>`).join('') : '<li class="cmp-mut">Ninguno</li>'}</ol>`;
      }).join('')}</div>`;
  };
  return `<article class="cmp-card"><div class="cmp-hd"><div><h2>Jugadores clave</h2><p class="cmp-mut">${S.n ? `Últimos ${S.n} partidos de cada equipo` : 'Toda la temporada'}${v ? ', con el mismo filtro de casa y fuera' : ''}. Pulsa un nombre para ver su ficha.</p></div></div>
    <div class="cmp-kp">${col(A, v ? 'home' : 'all')}${col(B, v ? 'away' : 'all')}</div></article>`;
}

function render() {
  const root = q('#cmpRoot'); if (!root) return;
  hideTip(); ro.disconnect(); PEND = [];
  const lgBtns = `<div class="cmp-lgs" role="group" aria-label="Liga">${LGS.map(([id, n]) => `<button type="button" data-cmp-lg="${id}" aria-pressed="${S.lg === id}">${n}</button>`).join('')}</div>`;
  if (loadErr) { root.innerHTML = lgBtns + `<p class="cmp-empty">No se han podido cargar los datos (${esc(loadErr)}). Se generan cada día con la tarea automática del repositorio.</p>`; return; }
  if (!L) { root.innerHTML = lgBtns + `<p class="cmp-empty">Cargando datos…</p>`; return; }
  const cur = L.current.filter(id => L.teams[id]).sort((x, y) => T(x).n.localeCompare(T(y).n, 'es'));
  let ab = S.ab[S.lg];
  if (!Array.isArray(ab) || !ab.every(id => cur.includes(id)) || ab[0] === ab[1]) {
    ab = (DEF[S.lg] || []).every(id => cur.includes(id)) ? [...DEF[S.lg]] : cur.slice(0, 2);
    S.ab[S.lg] = ab;
  }
  const [ca, cb] = ab, h = S.scope === 'h2h';
  let la, lb;
  if (h) { let hh = h2h(ca, cb); if (S.venue === 'split') hh = hh.filter(x => x.home); if (S.n) hh = hh.slice(0, S.n); la = hh; lb = hh.map(x => per(x.m, cb)); }
  else { la = pick(ca, S.n, S.venue === 'split' ? 'home' : 'all'); lb = pick(cb, S.n, S.venue === 'split' ? 'away' : 'all'); }
  const opts = cur.map(id => `<option value="${esc(id)}">${esc(T(id).n)}</option>`).join('');
  const win = h ? `${S.n ? `Últimos ${S.n} enfrentamientos` : `Todos los enfrentamientos desde la ${sl(L.season - 5)}`}${S.venue === 'split' ? ` en casa de ${tname(ca)}` : ''} · ${la.length} partido${la.length === 1 ? '' : 's'}`
    : `${S.n ? `Últimos ${S.n} partidos de liga de cada equipo` : `Temporada ${sl(L.season)}`}${S.venue === 'split' ? ` · ${tname(ca)} en casa, ${tname(cb)} fuera` : ''}`;
  const sideH = (c, l, r) => { const k = cntR(l); return `<div class="cmp-side${r ? ' r' : ''}">${badge(c, 52)}<div><b>${esc(T(c).n)}</b><small>${h ? '' : `${l.length} partidos · `}${k.V}V ${k.E}E ${k.D}D</small><div class="cmp-form" aria-label="Resultados, del más antiguo al más reciente">${[...l].reverse().map(x => rs(x.res)).join('')}</div></div></div>`; };
  const drows = DUEL.map(k => {
    const m = MK[k], va = la.map(x => m.f(x, 'ft')).filter(v => v != null), vb = lb.map(x => m.f(x, 'ft')).filter(v => v != null), a = avg(va), b = avg(vb), mx = Math.max(a, b) || 1;
    return `<div class="cmp-drow"><span class="cmp-dv va">${va.length ? f1(a) : '—'}</span><div class="cmp-dt ta" aria-hidden="true"><i style="width:${a / mx * 100}%"></i></div><span class="cmp-dl">${m.n}</span><div class="cmp-dt tb" aria-hidden="true"><i style="width:${b / mx * 100}%"></i></div><span class="cmp-dv vb">${vb.length ? f1(b) : '—'}</span></div>`;
  }).join('');
  const sides = [{ c: ca, l: la, col: 'var(--cmp-a)' }, { c: cb, l: lb, col: 'var(--cmp-b)' }];
  const upd = new Date(CHECKED || L.updated).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  root.innerHTML = `${lgBtns}
    <section class="cmp-hero">
      <h2 class="cmp-title">${esc(T(ca).n)} <span>vs</span> ${esc(T(cb).n)}</h2>
      <div class="cmp-pick"><label><span>Equipo A</span><select id="cmpA">${opts}</select></label>
        <button type="button" class="cmp-swap" id="cmpSwap" aria-label="Intercambiar equipos">⇄</button>
        <label><span>Equipo B</span><select id="cmpB">${opts}</select></label></div>
      <div class="cmp-ctrls">${seg('n', [[5, 'Últimos 5'], [10, 'Últimos 10'], [0, h ? 'Todos' : 'Temporada']], S.n, 'Partidos')}
        ${seg('scope', [['all', 'Contra cualquiera'], ['h2h', 'Entre ellos']], S.scope, 'Rival')}
        ${seg('venue', [['all', 'Casa y fuera'], ['split', h ? `En casa de ${esc(T(ca).a)}` : `${esc(T(ca).a)} en casa · ${esc(T(cb).a)} fuera`]], S.venue, 'Campo')}</div>
      <div class="cmp-card cmp-duel"><div class="cmp-dh">${sideH(ca, la, 0)}${sideH(cb, lb, 1)}</div>
        ${(h && !la.length) ? `<p class="cmp-empty">${esc(T(ca).n)} y ${esc(T(cb).n)} no se han enfrentado en liga desde la temporada ${sl(L.season - 5)}.</p>` : drows}
        <p class="cmp-mut cmp-small">Media por partido · ${win}. Datos de ESPN, última comprobación: ${esc(upd)}.</p></div>
    </section>
    ${results(ca, cb, la, lb, h)}
    <div><h2>Estadísticas</h2><p class="cmp-mut">Elige qué estadísticas quieres ver. Las partes (1ª y 2ª) solo están para goles y tarjetas: ESPN no da córners ni faltas por parte en estos datos.</p>
      <div class="cmp-chips" role="group" aria-label="Estadísticas a mostrar">${MET.map(m => `<button type="button" data-cmp-show="${m.k}" aria-pressed="${S.show.includes(m.k)}">${m.n}</button>`).join('')}</div></div>
    <div class="cmp-grid">${MET.filter(m => S.show.includes(m.k)).map(m => statCard(m, sides, h)).join('') || '<p class="cmp-empty">Elige al menos una estadística.</p>'}</div>
    ${keyPlayers(ca, cb)}`;
  q('#cmpA').value = ca; q('#cmpB').value = cb;
  qa('#cmpRoot .cmp-chart').forEach(el => { el._spec = PEND[+el.dataset.c]; ro.observe(el); draw(el); });
}

/* ---------- ficha de jugador ---------- */
function dlgRender() {
  const dlg = q('#cmpDlg'), info = P?.info[S.pl]; if (!info) { dlg.close(); return; }
  const c = info[3], apps = [];
  for (const m of [...L.matches].filter(m => m.s === L.season).sort((x, y) => y.d.localeCompare(x.d))) {
    const pm = P.matches[m.id]; if (!pm) continue;
    for (const side of ['h', 'a']) { const l = pm[side].find(z => z[0] === S.pl); if (l) apps.push({ x: per(m, side === 'h' ? m.h : m.a), l }); }
  }
  const tot = [0, 0, 0, 0, 0, 0, 0, 0, 0]; for (const a of apps) a.l.forEach((v, i) => { if (i) tot[i] += v; });
  const sp = PST.find(s => s.k === S.dk) || PST[2], last = apps.slice(0, 10), vals = last.map(a => a.l[sp.i]);
  const x = sp.th.includes(S.dx) ? S.dx : sp.th[0], team = apps[0]?.x.c ?? c;
  const rows = sp.th.map(t => { const n = vals.length, k = vals.filter(v => v > t).length, pc = pct(k, n);
    return `<tr><th scope="row">Más de ${f1(t)}</th><td><button type="button" class="cmp-cell${pc >= 70 ? ' hi' : ''}" style="--p:${Math.max(pc, 3)}%" data-cmp-dx="${t}" aria-pressed="${t === x}" ${n ? '' : 'disabled'}>${n ? pc + '%' : '—'}<small>${k}/${n}</small></button></td></tr>`; }).join('');
  const items = [...last].reverse().map(a => { const O = T(a.x.opp), v = a.l[sp.i];
    return { v, ok: v > x, code: O.a, col: O.c || '#555', aria: `${fd(a.x.m)} contra ${O.n}: ${v}`, tip: `<b>${esc(fd(a.x.m))}</b><br>${esc(tname(a.x.m.h))} ${score(a.x)} ${esc(tname(a.x.m.a))}<br>${a.l[1] ? 'Titular' : 'Suplente'} · ${esc(sp.n)}: <b>${v}</b>` }; });
  dlg.innerHTML = `<div class="cmp-dlg"><div class="cmp-dhd"><span class="cmp-tn">${badge(team, 44)}<span><b class="cmp-big">${esc(info[0])}</b><br><span class="cmp-mut">${esc([info[2], POSN[info[1]], T(team).n].filter(Boolean).join(' · '))}</span></span></span><button type="button" class="cmp-x" data-cmp-dclose aria-label="Cerrar ficha">✕</button></div>
    <div class="cmp-tiles">${[['PJ', apps.length], ['Titular', tot[1]], ['Goles', tot[2]], ['Asistencias', tot[3]], ['Tiros a puerta', tot[5]], ['Amarillas', tot[7]]].map(([n, v]) => `<div><span>${n}</span><b>${v}</b></div>`).join('')}</div>
    <p class="cmp-mut cmp-small">Temporada ${sl(L.season)} en liga.</p>
    <div class="cmp-chips" role="group" aria-label="Estadística">${PST.map(s => `<button type="button" data-cmp-dk="${s.k}" aria-pressed="${s.k === sp.k}">${s.n}</button>`).join('')}</div>
    <h3 class="cmp-h3">${esc(sp.n)} en sus últimos ${last.length} partidos</h3>
    ${last.length ? `<table class="cmp-thr" style="max-width:340px"><tbody>${rows}</tbody></table><div class="cmp-chart" id="cmpPChart"></div>
      <div class="cmp-lgd"><span><i style="background:var(--cmp-a)"></i>Supera la línea</span><span><i style="background:var(--cmp-sub)"></i>No la supera</span><span><i class="dash"></i>Línea ${f1(x)}</span></div>` : '<p class="cmp-empty">No ha jugado todavía.</p>'}</div>`;
  const ch = q('#cmpPChart');
  if (ch) { ch._spec = { items, x, col: 'var(--cmp-a)', label: `${info[0]}: ${sp.n} por partido` }; ro.observe(ch); requestAnimationFrame(() => draw(ch)); }
}

/* ---------- carga y eventos ---------- */
async function loadLeague() {
  L = null; P = null; loadErr = null; render();
  const lg = S.lg;
  try {
    const d = await load(`${lg}.json`);
    if (lg !== S.lg) return;
    L = d; render();
    load(`${lg}-players.json`).then(p => { if (lg === S.lg) { P = p; render(); } }).catch(() => {});
  } catch (e) { if (lg === S.lg) { loadErr = e.message; render(); } }
}
const go = () => { save(); render(); };
const num = v => /^-?\d+$/.test(v) ? +v : v;
let started = false;
function start() { if (started) { render(); return; } started = true; loadLeague(); }

D.addEventListener('click', e => {
  const tab = e.target.closest('.tab[data-view="comparar"]'); if (tab) { start(); return; }
  const b = e.target.closest('button'); if (!b || !b.closest('#cmpRoot, #cmpDlg')) return;
  const d = b.dataset, dlg = q('#cmpDlg');
  if (dlg.contains(b)) {
    if ('cmpDclose' in d) dlg.close();
    else if (d.cmpDk) { S.dk = d.cmpDk; S.dx = null; save(); dlgRender(); }
    else if (d.cmpDx) { S.dx = +d.cmpDx; dlgRender(); }
    return;
  }
  if (d.cmpLg) { if (S.lg !== d.cmpLg) { S.lg = d.cmpLg; S.open = null; save(); loadLeague(); } return; }
  if (d.cmpK) { S[d.cmpK] = num(d.v); go(); return; }
  if (d.cmpPer) { S.per[d.cmpPer] = d.v; if (S.open && S.open.k === d.cmpPer) S.open = null; go(); return; }
  if (d.cmpO) { const [k, i, x] = d.cmpO.split('|'), o = { k, i: +i, x: +x }, s = S.open; S.open = s && s.k === o.k && s.i === o.i && s.x === o.x ? null : o; go(); return; }
  if ('cmpClose' in d) { S.open = null; go(); return; }
  if (d.cmpShow) { const k = d.cmpShow; S.show = S.show.includes(k) ? S.show.filter(z => z !== k) : MET.map(m => m.k).filter(z => z === k || S.show.includes(z)); go(); return; }
  if (b.id === 'cmpSwap') { S.ab[S.lg] = [...S.ab[S.lg]].reverse(); S.open = null; go(); return; }
  if (d.cmpP) { if (!P) return; S.pl = d.cmpP; S.dx = null; dlgRender(); if (!dlg.open) dlg.showModal(); }
});
D.addEventListener('change', e => {
  const t = e.target; if (t.id !== 'cmpA' && t.id !== 'cmpB') return;
  const ab = S.ab[S.lg], i = t.id === 'cmpA' ? 0 : 1, j = 1 - i;
  if (t.value === ab[j]) ab[j] = ab[i];
  ab[i] = t.value; S.open = null; go();
});
D.addEventListener('pointerover', e => { const g = e.target.closest?.('.cmp-chart g.bar'); if (g) showTip(g); });
D.addEventListener('pointerout', e => { const g = e.target.closest?.('.cmp-chart g.bar'); if (g && !g.contains(e.relatedTarget)) hideTip(); });
D.addEventListener('focusin', e => { const g = e.target.closest?.('.cmp-chart g.bar'); if (g) showTip(g); else hideTip(); });
addEventListener('scroll', hideTip, { passive: true });
D.addEventListener('DOMContentLoaded', () => {
  const dlg = q('#cmpDlg');
  dlg?.addEventListener('close', () => { S.pl = null; hideTip(); });
  dlg?.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  if (location.hash === '#comparar') q('.tab[data-view="comparar"]')?.click();
  else if (q('#view-comparar')?.classList.contains('active')) start();
});
})();
