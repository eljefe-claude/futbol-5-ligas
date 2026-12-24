/* Cuotas reales de las casas (DraftKings vía ESPN) para los partidos próximos de la NBA.
   Al acabar, también las de fútbol (update-odds-fb.cjs, en data/odds-fb.json).
   Escribe data/odds.json: id -> {provider, date, ml:{h,a}, spread:{line,hOdds,aOdds}, total:{line,over,under}}
   Se ejecuta en la tarea diaria, antes de guardar los cambios. */
const fs = require('fs');
const UA = {'User-Agent':'Mozilla/5.0','Accept':'application/json'};
async function get(url){
  const r = await fetch(url, {headers:UA});
  if(!r.ok) throw new Error('HTTP '+r.status);
  return r.json();
}
const am = s => s == null ? null : (Number(String(s).replace('+','')) || null);
const num = s => { const n = parseFloat(String(s).replace(/[ou]/g,'').replace('+','')); return isFinite(n) ? n : null; };

(async ()=>{
  const out = {updated: new Date().toISOString(), provider:'DraftKings', games:{}};
  const today = new Date();
  for(let i=0;i<8;i++){
    const d = new Date(today.getTime()+i*864e5);
    const key = d.toISOString().slice(0,10).replace(/-/g,'');
    try{
      const j = await get(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${key}`);
      for(const e of j.events ?? []){
        const c = e.competitions?.[0] ?? {}, o = (c.odds ?? [])[0];
        if(!o) continue;
        const ml = o.moneyline ?? {}, ps = o.pointSpread ?? {}, tot = o.total ?? {};
        out.games[e.id] = {
          id: e.id, date: e.date, name: e.name, provider: o.provider?.name ?? 'DraftKings',
          ml: { h: am(ml.home?.close?.odds), a: am(ml.away?.close?.odds) },
          spread: { line: num(ps.home?.close?.line), hOdds: am(ps.home?.close?.odds), aOdds: am(ps.away?.close?.odds) },
          total: { line: num(tot.over?.close?.line), over: am(tot.over?.close?.odds), under: am(tot.under?.close?.odds) },
        };
      }
    }catch(e){ /* día sin datos */ }
  }
  try{
    const h = await get('https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=basketball&league=nba');
    for(const e of h.sports?.[0]?.leagues?.[0]?.events ?? []){
      const o = e.odds; if(!o || !e.id) continue;
      const g = out.games[e.id] ?? {id:String(e.id), date:e.date, name:e.name};
      g.provider = o.provider?.name ?? g.provider ?? 'DraftKings';
      g.ml = { h: am(o.home?.moneyLine), a: am(o.away?.moneyLine) };
      g.spread = { line: num(o.spread), hOdds: am(o.homeTeamOdds?.spreadOdds), aOdds: am(o.awayTeamOdds?.spreadOdds) };
      g.total = { line: num(o.overUnder), over: am(o.overOdds), under: am(o.underOdds) };
      out.games[String(e.id)] = g;
    }
  }catch(e){ console.error('header', e.message); }
  fs.mkdirSync('data', {recursive:true});
  fs.writeFileSync('data/odds.json', JSON.stringify(out));
  console.error('cuotas:', Object.keys(out.games).length, 'partidos');
})().catch(e=>{ console.error(e.message); process.exitCode = 1; })
  // y después, las de fútbol (data/odds-fb.json)
  .then(()=>require('./update-odds-fb.cjs').run())
  .catch(e=>{ console.error('fútbol:', e.message); process.exitCode = 1; });
