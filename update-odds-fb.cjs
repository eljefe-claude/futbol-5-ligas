/* Cuotas reales de las casas para los próximos partidos de fútbol (Bet365 y, si no está, DraftKings; las dos vía ESPN).
   Lee los partidos de los próximos 8 días de data/<competición>.json y, de cada uno, el resumen de ESPN.
   Escribe data/odds-fb.json: id -> { lg, date, res: {h, x, a, by}, dc: {hx, xa, ha, by}, gt: {line, over, under, by},
   sc: [[jugador, cuota], …] (marca gol en cualquier momento, de Bet365) }. Las cuotas van en decimal y sin enlaces.
   Se ejecuta en la tarea diaria (lo llama update-odds.cjs) y también se puede ejecutar solo: node update-odds-fb.cjs */
const fs = require('fs');
const UA = { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' };
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const DAYS = 8, PAR = 6;

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: UA });
      if (r.ok) return r.json();
      if (r.status < 500) throw new Error('HTTP ' + r.status);
    } catch (e) { if (i === 2) throw e; }
    await new Promise(res => setTimeout(res, 1500 * (i + 1)));
  }
}
const r3 = v => Math.round(v * 1000) / 1000;
// "23/20" -> 2.15; "EVS" -> 2; "1.9" -> 1.9
function frac(f) {
  if (f == null) return null;
  const s = String(f).trim();
  if (/^ev(en)?s?$/i.test(s)) return 2;
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(s);
  if (m) return +m[2] ? r3(1 + m[1] / m[2]) : null;
  const n = Number(s.replace(',', '.'));
  return isFinite(n) && n > 1 ? r3(n) : null;
}
// americana ("-135", 250) -> decimal
function am(v) {
  const n = Number(String(v ?? '').replace('+', ''));
  if (!isFinite(n) || n === 0 || (n > -100 && n < 100)) return null;
  return r3(n > 0 ? 1 + n / 100 : 1 + 100 / -n);
}
const all = (...v) => v.every(x => x != null);

function parse(sum) {
  const odds = sum?.odds ?? [];
  const b = odds.find(o => /bet\s*365/i.test(o?.provider?.name ?? ''));
  const d = odds.find(o => /draftkings/i.test(o?.provider?.name ?? '')) ?? (sum?.pickcenter ?? []).find(o => /draftkings/i.test(o?.provider?.name ?? ''));
  const out = {};
  if (b) {
    const to = b.bettingOdds?.teamOdds ?? {}, v = k => frac(to[k]?.value);
    const res = { h: v('preMatchFullTimeResultHome'), x: v('preMatchFullTimeResultDraw'), a: v('preMatchFullTimeResultAway') };
    if (all(res.h, res.x, res.a)) out.res = { ...res, by: 'Bet365' };
    const dc = { hx: v('preMatchDoubleChanceHomeOrDraw'), xa: v('preMatchDoubleChanceDrawOrAway'), ha: v('preMatchDoubleChanceHomeOrAway') };
    if (all(dc.hx, dc.xa, dc.ha)) out.dc = { ...dc, by: 'Bet365' };
    // solo líneas de x,5 (las de x,0 o x,25 son asiáticas: devuelven el dinero en algunos casos)
    const line = Number(to.preMatchOverUnderHandicap?.value), over = v('preMatchGoalLineOver'), under = v('preMatchGoalLineUnder');
    if (isFinite(line) && Math.abs(line % 1 - .5) < 1e-9 && all(over, under)) out.gt = { line, over, under, by: 'Bet365' };
    const sc = (b.bettingOdds?.playerOdds?.preMatchAnyTimeGoalScorer ?? []).map(x => [String(x.player ?? '').trim(), frac(x.value)]).filter(x => x[0] && x[1] != null);
    if (sc.length) out.sc = sc;
  }
  if (d) {
    if (!out.res) {
      const nest = s => d.moneyline?.[s]?.close?.odds ?? d.moneyline?.[s]?.open?.odds;
      const res = { h: am(d.homeTeamOdds?.moneyLine ?? nest('home')), x: am(d.drawOdds?.moneyLine), a: am(d.awayTeamOdds?.moneyLine ?? nest('away')) };
      if (all(res.h, res.x, res.a)) out.res = { ...res, by: 'DraftKings' };
    }
    if (!out.gt) {
      const line = Number(d.overUnder ?? String(d.total?.over?.close?.line ?? '').replace(/^[ou]/, ''));
      const over = am(d.overOdds ?? d.total?.over?.close?.odds), under = am(d.underOdds ?? d.total?.under?.close?.odds);
      if (isFinite(line) && Math.abs(line % 1 - .5) < 1e-9 && all(over, under)) out.gt = { line, over, under, by: 'DraftKings' };
    }
  }
  return out.res || out.dc || out.gt || out.sc ? out : null;
}

async function run() {
  const idx = JSON.parse(fs.readFileSync('data/index.json', 'utf8'));
  const now = Date.now(), list = [];
  for (const c of idx.comps ?? []) {
    let d; try { d = JSON.parse(fs.readFileSync(`data/${c.id}.json`, 'utf8')); } catch { continue; }
    for (const n of d.next ?? []) {
      const t = Date.parse(n.d);
      if (n.id && t > now - 2 * 36e5 && t < now + DAYS * 864e5) list.push({ lg: c.id, id: String(n.id), date: n.d });
    }
  }
  const out = { updated: new Date().toISOString(), games: {} };
  let i = 0, bad = 0;
  await Promise.all(Array.from({ length: PAR }, async () => {
    while (i < list.length) {
      const f = list[i++];
      try {
        const sum = await get(`${ESPN}/${f.lg}/summary?event=${f.id}`);
        if (sum?.header?.competitions?.[0]?.status?.type?.state !== 'pre') continue;
        const o = parse(sum);
        if (o) out.games[f.id] = { lg: f.lg, date: f.date, ...o };
      } catch (e) { bad++; }
    }
  }));
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync('data/odds-fb.json', JSON.stringify(out));
  const g = Object.values(out.games);
  console.error(`cuotas de fútbol: ${g.length} de ${list.length} partidos (Bet365 en ${g.filter(x => x.res?.by === 'Bet365').length}, goleadores en ${g.filter(x => x.sc).length})${bad ? `, ${bad} sin poder leer` : ''}`);
}
module.exports = { run, parse };
if (require.main === module) run().catch(e => { console.error(e.message); process.exit(1); });
