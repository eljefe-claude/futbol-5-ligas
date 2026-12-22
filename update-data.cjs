// Genera futbol-app/data/teams.json: últimos partidos por equipo con estadísticas,
// goles y tarjetas con minuto, para comparar equipos en la web.
const fs = require('fs');
const LEAGUES = [
  {id:'eng.1', name:'Premier League'},
  {id:'esp.1', name:'LaLiga'},
  {id:'ita.1', name:'Serie A'},
  {id:'ger.1', name:'Bundesliga'},
  {id:'fra.1', name:'Ligue 1'},
];
const UA = {'User-Agent':'Mozilla/5.0','Accept':'application/json'};

async function get(url){
  for(let i=0;i<3;i++){
    try{
      const r = await fetch(url,{headers:UA});
      if(!r.ok) throw new Error('HTTP '+r.status);
      return await r.json();
    }catch(e){ if(i===2) throw e; await new Promise(r=>setTimeout(r,600)); }
  }
}

async function teamSchedule(lg, teamId, season){
  const j = await get(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg}/teams/${teamId}/schedule?season=${season}`);
  return j.events ?? [];
}

function compStats(comp){
  const out = {};
  for(const c of comp.competitors ?? []){
    out[c.homeAway] = Object.fromEntries((c.statistics ?? []).map(s=>[s.name, s.displayValue]));
  }
  return out;
}

function summaryStats(sum, teamId){
  const teams = sum.boxscore?.teams ?? [];
  const mine = teams.find(t=>String(t.team?.id)===String(teamId));
  const other = teams.find(t=>String(t.team?.id)!==String(teamId));
  const pick = t => Object.fromEntries((t?.statistics ?? []).map(x=>[x.name, x.displayValue]));
  return { mine: pick(mine), other: pick(other) };
}

function scoreOf(c){
  if(c == null) return null;
  if(typeof c === 'number') return c;
  if(typeof c === 'string') return Number(c);
  if(typeof c === 'object') return c.value != null ? Number(c.value) : (c.displayValue != null ? Number(c.displayValue) : null);
  return null;
}

function matchSummary(ev, teamId){
  const comp = ev.competitions?.[0] ?? {};
  const home = comp.competitors?.find(c=>c.homeAway==='home') ?? {};
  const away = comp.competitors?.find(c=>c.homeAway==='away') ?? {};
  const st = comp.status?.type ?? {};
  const details = comp.details ?? [];
  const side = id => id === home.team?.id ? 'home' : 'away';
  const mySide = String(home.team?.id) === String(teamId) ? 'home' : 'away';
  const oppSide = mySide === 'home' ? 'away' : 'home';
  const my = mySide === 'home' ? home : away;
  const opp = oppSide === 'home' ? home : away;
  const goals = details.filter(d=>d.scoringPlay).map(d=>({
    min: d.clock?.displayValue ?? '',
    team: side(d.team?.id),
    own: !!d.ownGoal,
    penalty: !!d.penaltyKick,
    player: d.athletes?.[0]?.athlete?.displayName ?? '',
  }));
  const cards = details.filter(d=>d.yellowCard||d.redCard).map(d=>({
    min: d.clock?.displayValue ?? '',
    team: side(d.team?.id),
    yellow: !!d.yellowCard,
    red: !!d.redCard,
    player: d.athletes?.[0]?.athlete?.displayName ?? '',
  }));
  const stats = compStats(comp);
  const s = (sideKey, name) => Number(stats[sideKey]?.[name] ?? 0) || 0;
  return {
    id: ev.id,
    date: ev.date,
    league: ev.league?.abbreviation ?? '',
    status: st.state ?? '',
    completed: !!st.completed,
    home: { id: home.team?.id, name: home.team?.displayName, score: scoreOf(home.score) },
    away: { id: away.team?.id, name: away.team?.displayName, score: scoreOf(away.score) },
    forTeam: mySide,
    gf: scoreOf(my.score),
    ga: scoreOf(opp.score),
    result: (scoreOf(my.score) != null && scoreOf(opp.score) != null)
      ? (scoreOf(my.score) > scoreOf(opp.score) ? 'W' : scoreOf(my.score) < scoreOf(opp.score) ? 'L' : 'D') : '?',
    stats: {}, oppStats: {}, goals, cards,
  };
}

(async ()=>{
  const season = Number(process.argv[2] ?? 2026);
  const limit = Number(process.argv[3] ?? 10);
  const out = { generatedAt: new Date().toISOString(), season, leagues: [], teams: {} };
  for(const lg of LEAGUES){
    let teams = [];
    try{
      const t = await get(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg.id}/teams`);
      teams = (t.sports?.[0]?.leagues?.[0]?.teams ?? []).map(x=>x.team ?? x);
    }catch(e){ console.error('teams', lg.id, e.message); }
    out.leagues.push({id:lg.id, name:lg.name, teams: teams.length});
    for(const tm of teams){
      const key = `${lg.id}:${tm.id}`;
      try{
        const evs = await teamSchedule(lg.id, tm.id, season);
        const played = evs.filter(e=>e.competitions?.[0]?.status?.type?.state === 'post').slice(-limit).reverse();
        const matches = [];
        for(const e of played){
          let m = matchSummary(e, tm.id);
          try{
            const sum = await get(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg.id}/summary?event=${e.id}`);
            const {mine, other} = summaryStats(sum, tm.id);
            const n = (o,k) => Number(o?.[k] ?? 0) || 0;
            m.stats = {
              possession: n(mine,'possessionPct'), shots: n(mine,'totalShots'), onTarget: n(mine,'shotsOnTarget'),
              corners: n(mine,'wonCorners'), fouls: n(mine,'foulsCommitted'),
              yellow: n(mine,'yellowCards'), red: n(mine,'redCards'), offsides: n(mine,'offsides'),
              saves: n(mine,'saves'), passPct: n(mine,'passPct'), passes: n(mine,'totalPasses'),
            };
            m.oppStats = {
              possession: n(other,'possessionPct'), shots: n(other,'totalShots'), onTarget: n(other,'shotsOnTarget'),
              corners: n(other,'wonCorners'), fouls: n(other,'foulsCommitted'),
              yellow: n(other,'yellowCards'), red: n(other,'redCards'), saves: n(other,'saves'),
            };
            // goles y tarjetas con minuto desde el header (summary)
            const det = sum.header?.competitions?.[0]?.details ?? [];
            if(det.length){
              const goles = det.filter(d=>d.scoringPlay).map(d=>({
                min: d.clock?.displayValue ?? '', team: String(d.team?.id)===String(tm.id) ? 'my' : 'opp',
                own: !!d.ownGoal, penalty: !!d.penaltyKick,
                player: d.participants?.[0]?.athlete?.displayName ?? d.athletes?.[0]?.athlete?.displayName ?? '',
              }));
              const tarjetas = det.filter(d=>d.yellowCard||d.redCard).map(d=>({
                min: d.clock?.displayValue ?? '', team: String(d.team?.id)===String(tm.id) ? 'my' : 'opp',
                yellow: !!d.yellowCard, red: !!d.redCard,
                player: d.participants?.[0]?.athlete?.displayName ?? d.athletes?.[0]?.athlete?.displayName ?? '',
              }));
              if(goles.length) m.goals = goles;
              if(tarjetas.length) m.cards = tarjetas;
            }
            // las tarjetas (y los goles que falten) vienen mejor en keyEvents
            const ke = sum.keyEvents ?? [];
            if(ke.length){
              const teamIdOf = t => String(t?.id ?? '');
              const g2 = ke.filter(e=>e.scoringPlay).map(e=>({
                min: e.clock?.displayValue ?? '', team: teamIdOf(e.team)===String(tm.id) ? 'my' : 'opp',
                own: !!e.ownGoal, penalty: !!e.penaltyKick,
                player: e.participants?.[0]?.athlete?.displayName ?? '',
              }));
              const c2 = ke.filter(e=>/yellow-card|red-card/i.test(e.type?.type ?? '')).map(e=>({
                min: e.clock?.displayValue ?? '', team: teamIdOf(e.team)===String(tm.id) ? 'my' : 'opp',
                yellow: /yellow/i.test(e.type?.type ?? ''), red: /red/i.test(e.type?.type ?? ''),
                player: e.participants?.[0]?.athlete?.displayName ?? '',
              }));
              if(g2.length) m.goals = g2;
              if(c2.length) m.cards = c2;
            }
          }catch(err){ /* sin resumen: se queda con marcador */ }
          matches.push(m);
        }
        out.teams[key] = {
          id: String(tm.id), name: tm.displayName, short: tm.shortDisplayName,
          logo: tm.logos?.[0]?.href ?? '', league: lg.id, leagueName: lg.name,
          matches,
        };
      }catch(e){
        console.error('equipo', key, e.message);
        out.teams[key] = { id:String(tm.id), name:tm.displayName, short:tm.shortDisplayName, logo:'', league:lg.id, leagueName:lg.name, matches:[] };
      }
    }
    console.error('ligas hechas:', lg.name);
  }
  fs.mkdirSync('futbol-app/data', {recursive:true});
  fs.writeFileSync('futbol-app/data/teams.json', JSON.stringify(out));
  console.error('equipos:', Object.keys(out.teams).length, '| partidos:', Object.values(out.teams).reduce((n,t)=>n+t.matches.length,0));
})();
