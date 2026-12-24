/* Fútbol 5 Ligas — visor de datos públicos de ESPN
   Fuente: site.api.espn.com / site.web.api.espn.com (sin clave) */
'use strict';

const LEAGUES = [
  { id:'eng.1', name:'Premier League', short:'Premier', color:'#8b5cf6' },
  { id:'esp.1', name:'LaLiga',         short:'LaLiga',  color:'#f59e0b' },
  { id:'ita.1', name:'Serie A',        short:'Serie A', color:'#38bdf8' },
  { id:'ger.1', name:'Bundesliga',     short:'Bundes',  color:'#ef4444' },
  { id:'fra.1', name:'Ligue 1',        short:'Ligue 1', color:'#22c55e' },
];

const state = {
  view:'partidos',
  league:'all',
  date: new Date(),
  cache: new Map(),      // url -> {t, data}
  matches: null,         // último snapshot
  standings: new Map(),  // leagueId -> data
  loading:false,
  follow: true,          // si la fecha es "hoy", se refresca sola
  autoTimer: null,
  lastLive: 0,
};

/* ---------- utilidades ---------- */
const $  = (s,r=document)=>r.querySelector(s);
const $$ = (s,r=document)=>[...r.querySelectorAll(s)];
const f2 = v => Number(v).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = s => String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso = d => `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
const isoDash = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const fmtDate = d => d.toLocaleDateString('es-ES',{weekday:'short',day:'numeric',month:'short'});
const fmtTime = s => new Date(s).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});

async function fetchJSON(url, ttl=60000){
  const hit = state.cache.get(url);
  if(hit && Date.now()-hit.t < ttl) return hit.data;
  const res = await fetch(url, {headers:{'Accept':'application/json'}});
  if(!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  state.cache.set(url,{t:Date.now(), data});
  return data;
}

const SB = (lg, date) =>
  `https://site.api.espn.com/apis/site/v2/sports/soccer/${lg}/scoreboard?dates=${iso(date)}`;
const STANDINGS = (lg, season) =>
  `https://site.web.api.espn.com/apis/v2/sports/soccer/${lg}/standings?season=${season}`;
const PLAYS = (lg, ev, page) =>
  `https://sports.core.api.espn.com/v2/sports/soccer/leagues/${lg}/events/${ev}/competitions/${ev}/plays?limit=1000&page=${page}`;
const SUMMARY = (lg, ev) =>
  `https://site.api.espn.com/apis/site/v2/sports/soccer/${lg}/summary?event=${ev}`;

/* ---------- normalización de partidos ---------- */
function parseEvent(ev, leagueId){
  const comp = ev.competitions?.[0] ?? {};
  const home = comp.competitors?.find(c=>c.homeAway==='home') ?? {};
  const away = comp.competitors?.find(c=>c.homeAway==='away') ?? {};
  const st   = comp.status ?? ev.status ?? {};
  const type = st.type ?? {};
  const details = comp.details ?? [];

  const count = (flag, teamId) => details.filter(d=>d[flag] && d.team?.id===teamId).length;
  const stats = side => Object.fromEntries((side.statistics??[]).map(s=>[s.name, s.displayValue]));

  return {
    id: ev.id,
    leagueId,
    date: ev.date,
    status: {
      state: type.state ?? 'pre',            // pre | in | post
      name: type.name ?? '',
      detail: type.shortDetail ?? type.detail ?? '',
      clock: st.displayClock ?? '',
      period: st.period ?? 0,
      completed: !!type.completed,
    },
    home: {
      id: home.team?.id, name: home.team?.displayName ?? 'Local',
      short: home.team?.shortDisplayName ?? home.team?.displayName ?? 'Local',
      logo: home.team?.logo ?? home.team?.logos?.[0]?.href ?? '',
      score: home.score != null ? Number(home.score) : null,
      winner: !!home.winner,
      yellow: count('yellowCard', home.team?.id),
      red: count('redCard', home.team?.id),
      stats: stats(home),
      form: home.form ?? '',
    },
    away: {
      id: away.team?.id, name: away.team?.displayName ?? 'Visitante',
      short: away.team?.shortDisplayName ?? away.team?.displayName ?? 'Visitante',
      logo: away.team?.logo ?? away.team?.logos?.[0]?.href ?? '',
      score: away.score != null ? Number(away.score) : null,
      winner: !!away.winner,
      yellow: count('yellowCard', away.team?.id),
      red: count('redCard', away.team?.id),
      stats: stats(away),
      form: away.form ?? '',
    },
    events: details.map(d=>({
      min: d.clock?.displayValue ?? '',
      period: d.clock?.value != null && d.clock.value > 2700 ? 2 : 1,
      type: d.type?.text ?? '',
      teamId: d.team?.id,
      scoring: !!d.scoringPlay,
      yellow: !!d.yellowCard,
      red: !!d.redCard,
      ownGoal: !!d.ownGoal,
      penalty: !!d.penaltyKick,
      players: (d.athletesInvolved??[]).map(a=>a.displayName ?? a.shortName ?? '').filter(Boolean),
    })),
    venue: comp.venue?.fullName ?? ev.venue?.fullName ?? '',
    attendance: comp.attendance ?? null,
  };
}

async function loadMatches(silent=false){
  state.loading = true;
  if(!silent) renderMatches();
  const out = [];
  const errs = [];
  await Promise.all(LEAGUES.map(async lg=>{
    try{
      const j = await fetchJSON(SB(lg.id, state.date), 30000);
      const list = (j.events??[]).map(e=>parseEvent(e, lg.id));
      out.push({league:lg, matches:list, leagueLogo: j.leagues?.[0]?.logos?.[0]?.href ?? ''});
    }catch(e){
      errs.push(`${lg.name}: ${e.message}`);
      out.push({league:lg, matches:[], leagueLogo:'', error:e.message});
    }
  }));
  state.matches = { at:new Date(), byLeague:out, errs };
  state.loading = false;
  renderMatches();
  renderLiveBar();
  if(state.view==='estadisticas') renderStats();
  if(state.view==='clasificacion') ensureStandings().then(renderStandings);
}

/* ---------- modo en vivo: refresco automático ---------- */
const isToday = d => isoDash(d) === isoDash(new Date());

function liveCount(){
  const snap = state.matches;
  if(!snap) return {live:0, next:0, total:0};
  let live = 0, next = 0, total = 0;
  for(const b of snap.byLeague) for(const m of b.matches){
    total++;
    if(m.status.state === 'in') live++;
    if(m.status.state === 'pre') next++;
  }
  return {live, next, total};
}

function renderLiveBar(){
  const bar = $('#liveBar');
  if(!bar) return;
  const c = liveCount();
  const following = state.follow && isToday(state.date);
  const at = state.matches?.at ? new Date(state.matches.at).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit',second:'2-digit'}) : '—';
  const status = c.live
    ? `<span class="live-dot"></span><strong>${c.live} partido${c.live===1?'':'s'} en vivo</strong>`
    : c.next
      ? `<span class="live-dot off"></span>${c.next} partido${c.next===1?'':'s'} por empezar`
      : `<span class="live-dot off"></span>Sin partidos en juego`;
  bar.innerHTML = `
    ${status}
    <span class="sep">·</span>
    <span>Actualizado a las ${at}</span>
    <button class="btn ghost small" id="followBtn" title="Refrescar automáticamente mientras estás en la página">
      ${following ? '⏸ Seguir en directo: SÍ' : '▶ Seguir en directo: no'}
    </button>`;
  const btn = $('#followBtn', bar);
  if(btn) btn.addEventListener('click', ()=>{
    state.follow = !state.follow;
    if(state.follow){
      state.date = new Date();
      $('#dateInput').value = isoDash(state.date);
      loadMatches(true);
      scheduleAuto();
    }else{
      clearTimeout(state.autoTimer); state.autoTimer = null;
    }
    renderLiveBar();
  });
}

/* cada X segundos: si la fecha es hoy y hay seguimiento activo, refresca en silencio */
function scheduleAuto(){
  clearTimeout(state.autoTimer);
  const c = liveCount();
  // en vivo: 20 s · por empezar: 60 s · terminado: 120 s
  const every = c.live ? 20000 : c.next ? 60000 : 120000;
  state.autoTimer = setTimeout(async ()=>{
    if(!state.follow || !isToday(state.date)) { renderLiveBar(); return; }
    state.cache.clear();          // datos frescos, sin caché
    await loadMatches(true);
    scheduleAuto();
  }, every);
}

/* ---------- render: partidos ---------- */
function matchCard(m){
  const lg = LEAGUES.find(l=>l.id===m.leagueId);
  const live = m.status.state==='in';
  const done = m.status.state==='post';
  const scoreTxt = (m.home.score==null || m.away.score==null) ? 'vs' : `${m.home.score} - ${m.away.score}`;
  const badge = live ? `<span class="badge live">EN VIVO ${esc(m.status.clock)}</span>`
              : done ? `<span class="badge ft">FINAL</span>`
              : `<span class="badge pre">${esc(fmtTime(m.date))}</span>`;
  const pills = [];
  if(m.home.yellow || m.away.yellow)
    pills.push(`<span class="pill y">🟨 ${m.home.yellow} - ${m.away.yellow}</span>`);
  if(m.home.red || m.away.red)
    pills.push(`<span class="pill r">🟥 ${m.home.red} - ${m.away.red}</span>`);

  return `<article class="match" data-id="${esc(m.id)}" data-league="${lg.id}">
    <div class="match-row">
      <div class="team">${m.home.logo?`<img src="${esc(m.home.logo)}" alt="" loading="lazy">`:''}<span>${esc(m.home.short)}</span></div>
      <div class="score ${live?'live':''}">${esc(scoreTxt)}</div>
      <div class="team away"><span>${esc(m.away.short)}</span>${m.away.logo?`<img src="${esc(m.away.logo)}" alt="" loading="lazy">`:''}</div>
    </div>
    <div class="meta">
      ${badge}
      <span>${esc(fmtTime(m.date))}</span>
      ${m.venue?`<span class="dot-sep">·</span><span>${esc(m.venue)}</span>`:''}
      ${pills.join('')}
      <button class="match-link" data-open="${esc(m.id)}" data-league="${lg.id}">Detalles ▸</button>
    </div>
  </article>`;
}

function renderMatches(){
  const wrap = $('#matches');
  if(state.loading && !state.matches){
    wrap.innerHTML = `<div class="loading">Cargando partidos de las 5 ligas…</div>`;
    return;
  }
  const snap = state.matches;
  if(!snap){ wrap.innerHTML = ''; return; }

  const blocks = snap.byLeague.filter(b=> state.league==='all' || b.league.id===state.league);
  const total = blocks.reduce((n,b)=>n+b.matches.length,0);

  let html = '';
  if(snap.errs.length)
    html += `<div class="error">Algunas ligas no respondieron: ${esc(snap.errs.join(' · '))}</div>`;

  if(total===0){
    html += `<div class="empty">No hay partidos de las 5 grandes ligas el ${esc(fmtDate(state.date))}.<br>
      Prueba otra fecha (los fines de semana suele haber más).<br><br>
      <button class="btn ghost" id="findNext">Buscar el siguiente día con partidos jugados</button></div>`;
  }else{
    html += `<div class="grid">` + blocks.map(b=>{
      if(b.matches.length===0) return '';
      const logo = b.leagueLogo || '';
      return `<section class="league-block">
        <div class="league-head">
          ${logo?`<img src="${esc(logo)}" alt="">`:''}
          <h2>${esc(b.league.name)}</h2>
          <span class="count">${b.matches.length} partido${b.matches.length===1?'':'s'}</span>
        </div>
        ${b.matches.map(matchCard).join('')}
      </section>`;
    }).join('') + `</div>`;
  }
  wrap.innerHTML = html;
  const findNext = $('#findNext', wrap);
  if(findNext) findNext.addEventListener('click', findNextMatchDay);
  $$('.match-link', wrap).forEach(btn=>btn.addEventListener('click', ev=>{
    ev.stopPropagation();
    openMatch(btn.dataset.league, btn.dataset.open);
  }));
}

/* busca hacia delante (hasta 14 días) el primer día con partidos */
async function findNextMatchDay(){
  const btn = $('#findNext'); if(btn){ btn.disabled = true; btn.textContent = 'Buscando…'; }
  const base = new Date(state.date);
  for(let i=1;i<=14;i++){
    const d = new Date(base); d.setDate(base.getDate()+i);
    let found = false, played = false;
    for(const lg of LEAGUES){
      try{
        const j = await fetchJSON(SB(lg.id, d), 120000);
        const evs = j.events ?? [];
        if(evs.length) found = true;
        if(evs.some(e=> e.status?.type?.state === 'post')) played = true;
      }catch(e){ /* sigue */ }
    }
    if(found && played){
      state.date = d;
      $('#dateInput').value = isoDash(d);
      loadMatches();
      return;
    }
  }
  if(btn){ btn.disabled = false; btn.textContent = 'Buscar el siguiente día con partidos jugados'; }
  $('#matches').insertAdjacentHTML('beforeend',
    `<div class="empty" style="margin-top:12px">No he encontrado partidos jugados en los próximos 14 días.</div>`);
}

/* ---------- clasificación ---------- */
async function loadStandings(leagueId){
  const season = state.date.getFullYear();
  const j = await fetchJSON(STANDINGS(leagueId, season), 300000);
  const entries = j.children?.[0]?.standings?.entries ?? j.standings?.entries ?? [];
  const rows = entries.map(e=>{
    const st = Object.fromEntries((e.stats??[]).map(s=>[s.name, s]));
    const v = k => st[k]?.value ?? null;
    return {
      rank: v('rank') ?? 0,
      team: e.team?.displayName ?? '',
      logo: e.team?.logos?.[0]?.href ?? '',
      note: e.note?.description ?? '',
      noteColor: e.note?.color ?? '',
      played: v('gamesPlayed') ?? 0,
      wins: v('wins') ?? 0,
      draws: v('ties') ?? 0,
      losses: v('losses') ?? 0,
      gf: v('pointsFor') ?? 0,
      ga: v('pointsAgainst') ?? 0,
      gd: v('pointDifferential') ?? 0,
      points: v('points') ?? 0,
      ppg: (v('ppg') || ((v('gamesPlayed') ? (v('points')??0)/(v('gamesPlayed')||1) : 0))),
    };
  }).sort((a,b)=> a.rank - b.rank || b.points - a.points || b.gd - a.gd);
  return rows;
}

function zoneClass(rank, total, note){
  if(note && /champions/i.test(note)) return 'ucl';
  if(note && /europa|conference|europa league|conference league/i.test(note)) return 'eur';
  if(rank > total - 3) return 'rel';
  if(rank <= 4) return 'ucl';
  return '';
}

function renderStandings(){
  const wrap = $('#tableWrap');
  const show = LEAGUES.filter(l=> state.league==='all' || l.id===state.league);
  wrap.innerHTML = show.map(l=>{
    const s = state.standings.get(l.id);
    if(!s) return `<section class="league-block" style="margin-bottom:16px"><div class="league-head"><h2>${esc(l.name)}</h2><span class="count">cargando…</span></div></section>`;
    if(s.error) return `<section class="league-block" style="margin-bottom:16px"><div class="league-head"><h2>${esc(l.name)}</h2></div><div class="empty">No se pudo cargar: ${esc(s.error)}</div></section>`;
    const rows = s.rows;
    return `<section class="league-block" style="margin-bottom:16px">
      <div class="league-head"><h2>${esc(l.name)}</h2><span class="count">${rows.length} equipos</span></div>
      <div class="table-wrap" style="border:0;border-radius:0">
      <table>
        <thead><tr><th>#</th><th style="text-align:left">Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF</th><th>GC</th><th>DG</th><th>Pts</th><th>PPP</th></tr></thead>
        <tbody>
        ${rows.map(r=>{
          const z = zoneClass(r.rank, rows.length, r.note);
          return `<tr class="zone-${z||'none'}">
            <td class="pos ${z}">${r.rank}</td>
            <td class="team-cell">${r.logo?`<img src="${esc(r.logo)}" alt="" loading="lazy">`:''}<span>${esc(r.team)}</span></td>
            <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
            <td>${r.gf}</td><td>${r.ga}</td>
            <td class="${r.gd>0?'gd-pos':r.gd<0?'gd-neg':''}">${r.gd>0?'+':''}${r.gd}</td>
            <td><b>${r.points}</b></td><td>${Number(r.ppg).toFixed(2)}</td>
          </tr>`;
        }).join('')}
        </tbody>
      </table></div>
    </section>`;
  }).join('');
}

async function ensureStandings(){
  const need = LEAGUES.filter(l=>(state.league==='all'||l.id===state.league) && !state.standings.has(l.id));
  await Promise.all(need.map(async l=>{
    try{ state.standings.set(l.id, {rows: await loadStandings(l.id)}); }
    catch(e){ state.standings.set(l.id, {error:e.message}); }
  }));
}

/* ---------- estadísticas agregadas del día ---------- */
function aggFor(matches){
  let goals=0, yellow=0, red=0, shots=0, onTarget=0, corners=0, fouls=0, played=0;
  const rows = [];
  for(const m of matches){
    const s = m.home.stats, a = m.away.stats;
    if(m.home.score!=null && m.away.score!=null){ goals += m.home.score + m.away.score; played++; }
    yellow += m.home.yellow + m.away.yellow;
    red += m.home.red + m.away.red;
    const num = (o,k)=> Number(o?.[k] ?? 0) || 0;
    shots += num(s,'totalShots') + num(a,'totalShots');
    onTarget += num(s,'shotsOnTarget') + num(a,'shotsOnTarget');
    corners += num(s,'wonCorners') + num(a,'wonCorners');
    fouls += num(s,'foulsCommitted') + num(a,'foulsCommitted');
    rows.push(m);
  }
  return {goals,yellow,red,shots,onTarget,corners,fouls,played, rows};
}

function renderStats(){
  const wrap = $('#statsWrap');
  const snap = state.matches;
  if(!snap){ wrap.innerHTML = `<div class="empty">Carga los partidos del día para ver las estadísticas.</div>`; return; }
  const blocks = snap.byLeague.filter(b=> state.league==='all' || b.league.id===state.league);
  const all = blocks.flatMap(b=>b.matches);
  const g = aggFor(all);

  const cards = [
    ['Goles', g.goals, `${g.played} partidos · ${g.played? (g.goals/g.played).toFixed(2):'0.00'} por partido`, '#2fbf71'],
    ['Amarillas', g.yellow, `${g.played? (g.yellow/g.played).toFixed(2):'0.00'} por partido`, '#f2c14e'],
    ['Rojas', g.red, `${g.played? (g.red/g.played).toFixed(2):'0.00'} por partido`, '#e0533d'],
    ['Tiros', g.shots, `${g.onTarget} a puerta`, '#4aa8ff'],
    ['Córners', g.corners, `${g.played? (g.corners/g.played).toFixed(2):'0.00'} por partido`, '#a78bfa'],
    ['Faltas', g.fouls, `${g.played? (g.fouls/g.played).toFixed(2):'0.00'} por partido`, '#94a3b8'],
  ];

  const byLeague = blocks.map(b=>{
    const a = aggFor(b.matches);
    return `<tr>
      <td style="text-align:left;font-weight:700">${esc(b.league.name)}</td>
      <td>${b.matches.length}</td><td>${a.goals}</td><td>${a.yellow}</td><td>${a.red}</td>
      <td>${a.shots}</td><td>${a.onTarget}</td><td>${a.corners}</td><td>${a.fouls}</td>
    </tr>`;
  }).join('');

  // goles y tarjetas por parte (a partir de los eventos del marcador)
  const hp = {1:{goals:0,yellow:0,red:0}, 2:{goals:0,yellow:0,red:0}};
  for(const m of all) for(const e of m.events){
    const h = e.period===2 ? 2 : 1;
    if(e.scoring) hp[h].goals++;
    if(e.yellow) hp[h].yellow++;
    if(e.red) hp[h].red++;
  }
  const halvesTable = `<div class="league-block" style="margin-top:16px">
      <div class="league-head"><h2>Por partes · goles y tarjetas</h2><span class="count">${esc(fmtDate(state.date))}</span></div>
      <div class="table-wrap" style="border:0;border-radius:0">
      <table><thead><tr><th style="text-align:left">Parte</th><th>Goles</th><th>🟨 Amarillas</th><th>🟥 Rojas</th></tr></thead>
      <tbody>
        <tr><td style="text-align:left;font-weight:700">1ª parte</td><td>${hp[1].goals}</td><td>${hp[1].yellow}</td><td>${hp[1].red}</td></tr>
        <tr><td style="text-align:left;font-weight:700">2ª parte</td><td>${hp[2].goals}</td><td>${hp[2].yellow}</td><td>${hp[2].red}</td></tr>
        <tr><td style="text-align:left;font-weight:700">Total</td><td>${hp[1].goals+hp[2].goals}</td><td>${hp[1].yellow+hp[2].yellow}</td><td>${hp[1].red+hp[2].red}</td></tr>
      </tbody></table></div>
    </div>
    <div class="league-block" style="margin-top:16px">
      <div class="league-head"><h2>Jugadas por parte (play-by-play)</h2><span class="count">se carga aparte</span></div>
      <div id="playsAgg" class="empty" style="margin:0;border:0;border-radius:0">Cargando jugadas de los partidos…</div>
    </div>`;

  const scorers = all.flatMap(m=>m.events.filter(e=>e.scoring).map(e=>({m,e})))
    .slice(0,12)
    .map(({m,e})=>{
      const team = e.teamId===m.home.id ? m.home : m.away;
      return `<tr><td>${esc(e.min)}</td><td style="text-align:left;font-weight:700">${esc(e.players.join(', ')||'—')}</td><td style="text-align:left">${esc(team.short)}</td><td style="text-align:left;color:var(--dim)">${esc((LEAGUES.find(l=>l.id===m.leagueId)||{}).name || m.leagueId)}</td></tr>`;
    }).join('');

  wrap.innerHTML = `
    <div class="cards-row">
      ${cards.map(([t,v,sub,c])=>`<div class="stat-card">
        <h3>${t}</h3>
        <div class="big" style="color:${c}">${v}</div>
        <div class="hint" style="margin-top:2px">${esc(sub)}</div>
      </div>`).join('')}
    </div>
    <div class="league-block" style="margin-top:16px">
      <div class="league-head"><h2>Por liga · ${esc(fmtDate(state.date))}</h2></div>
      <div class="table-wrap" style="border:0;border-radius:0">
      <table><thead><tr><th style="text-align:left">Liga</th><th>Partidos</th><th>Goles</th><th>🟨</th><th>🟥</th><th>Tiros</th><th>A puerta</th><th>Córners</th><th>Faltas</th></tr></thead>
      <tbody>${byLeague}</tbody></table></div>
    </div>
    ${halvesTable}
    ${scorers?`<div class="league-block" style="margin-top:16px">
      <div class="league-head"><h2>Goles del día</h2></div>
      <div class="table-wrap" style="border:0;border-radius:0">
      <table><thead><tr><th>Min</th><th style="text-align:left">Jugador</th><th style="text-align:left">Equipo</th><th style="text-align:left">Liga</th></tr></thead>
      <tbody>${scorers}</tbody></table></div>
    </div>`:''}
  `;

  loadPlaysAgg(blocks);
}

/* suma las jugadas de todos los partidos del día, separadas por 1ª/2ª parte */
async function loadPlaysAgg(blocks){
  const box = $('#playsAgg');
  if(!box) return;
  const matches = blocks.flatMap(b=>b.matches);
  if(!matches.length){ box.textContent = 'Sin partidos.'; return; }
  const acc = {1:{goals:0,yellow:0,red:0,shots:0,onTarget:0,corners:0,fouls:0,offsides:0,subs:0},
               2:{goals:0,yellow:0,red:0,shots:0,onTarget:0,corners:0,fouls:0,offsides:0,subs:0}};
  let done = 0;
  const queue = matches.slice();
  const METRICS = [
    ['Goles','goals'],['🟨','yellow'],['🟥','red'],['Tiros','shots'],
    ['A puerta','onTarget'],['Córners','corners'],['Faltas','fouls'],
    ['F. juego','offsides'],['Cambios','subs'],
  ];
  const paint = ()=>{
    if(!document.body.contains(box)) return;
    if(done < matches.length){
      box.textContent = `Cargando jugadas… ${done}/${matches.length} partidos`;
      return;
    }
    const body = METRICS.map(([label,k])=>`<tr>
        <td style="text-align:left;font-weight:700">${label}</td>
        <td>${acc[1][k]}</td><td>${acc[2][k]}</td><td><b>${acc[1][k]+acc[2][k]}</b></td>
      </tr>`).join('');
    box.className = '';
    box.style.cssText = 'border:0;border-radius:0';
    box.innerHTML = `<div class="table-wrap" style="border:0;border-radius:0">
      <table><thead><tr><th style="text-align:left">Jugada</th><th>1ª parte</th><th>2ª parte</th><th>Total</th></tr></thead>
      <tbody>${body}</tbody></table></div>`;
  };
  const worker = async ()=>{
    while(queue.length){
      const m = queue.shift();
      try{
        const items = await loadPlays(m.leagueId, m.id);
        for(const p of items){
          const h = playHalf(p);
          const tl = ((p.type?.type ?? '') + ' ' + (p.type?.text ?? '')).toLowerCase();
          if(p.scoringPlay) acc[h].goals++;
          if(p.yellowCard) acc[h].yellow++;
          if(p.redCard) acc[h].red++;
          if(tl.includes('corner')) acc[h].corners++;
          if(tl.includes('shot') || tl.includes('goal')) acc[h].shots++;
          if(tl.includes('shot-on-target') || tl.includes('goal')) acc[h].onTarget++;
          if(tl.includes('foul')) acc[h].fouls++;
          if(tl.includes('offside')) acc[h].offsides++;
          if(p.substitution) acc[h].subs++;
        }
      }catch(e){ /* partido sin play-by-play */ }
      done++;
      if(done % 4 === 0 || done === matches.length) paint();
    }
  };
  paint();
  await Promise.all([worker(), worker(), worker(), worker()]);
  paint();
}

/* ---------- resumen del partido: alineaciones y estadísticas por jugador ---------- */
const summaryCache = new Map();   // "lg|id" -> summary

async function loadSummary(leagueId, id){
  const key = `${leagueId}|${id}`;
  if(summaryCache.has(key)) return summaryCache.get(key);
  // las cuotas de la casa cambian hasta el inicio del partido: se refrescan cada 60 s
  const j = await fetchJSON(SUMMARY(leagueId, id), 60000);
  summaryCache.set(key, j);
  return j;
}


/* ---------- cuotas reales de la casa (Bet365, vía ESPN) ---------- */
// Las cuotas de Bet365 vienen en fracciones inglesas ("23/20", "9/4") y el resumen del partido las trae en `odds`
// (junto a las de DraftKings). Se pasan a decimal y a probabilidad "justa" quitando el margen de la casa.
function fracToDec(f){
  if(f == null) return null;
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(String(f).trim());
  if(m) return 1 + Number(m[1]) / Number(m[2]);
  const n = Number(String(f).replace(',', '.'));
  return isFinite(n) && n > 0 ? n : null;
}
const b365block = sum => (sum?.odds ?? []).find(o => /bet\s*365/i.test(o?.provider?.name ?? '')) ?? null;
// probabilidad justa de un mercado (1X2 o doble oportunidad) quitando el margen
function fairOf(decs){
  const ok = decs.map(d => d == null ? null : 1 / d);
  if(ok.some(v => v == null)) return null;
  const s = ok.reduce((a, b) => a + b, 0);
  return ok.map(v => v / s);
}
// mercados de equipo que publica Bet365 en el resumen (claves de bettingOdds.teamOdds)
const B365_MK = [
  ['preMatchFullTimeResultHome', 'Gana el local', '1'],
  ['preMatchFullTimeResultDraw', 'Empate', 'X'],
  ['preMatchFullTimeResultAway', 'Gana el visitante', '2'],
  ['preMatchDoubleChanceHomeOrDraw', 'Local o empate', '1X'],
  ['preMatchDoubleChanceHomeOrAway', 'Local o visitante', '12'],
  ['preMatchDoubleChanceDrawOrAway', 'Empate o visitante', 'X2'],
];
function b365Odds(sum, m){
  const b = b365block(sum); if(!b) return null;
  const to = b.bettingOdds?.teamOdds ?? {};
  const pick = k => fracToDec(to[k]?.value);
  const rows = B365_MK.map(([k, lab, tag]) => ({ lab, tag, odd: pick(k) })).filter(r => r.odd != null);
  const ou = fracToDec(to.preMatchGoalLineOver?.value), un = fracToDec(to.preMatchGoalLineUnder?.value);
  const line = Number(to.preMatchOverUnderHandicap?.value);
  if(isFinite(line) && (ou != null || un != null)) rows.push({ lab: `Más de ${line} goles`, tag: 'o' + line, odd: ou }, { lab: `Menos de ${line} goles`, tag: 'u' + line, odd: un });
  // probabilidades justas por mercado
  const f1x2 = fairOf([pick('preMatchFullTimeResultHome'), pick('preMatchFullTimeResultDraw'), pick('preMatchFullTimeResultAway')]);
  const fdc = [['preMatchDoubleChanceHomeOrDraw', 'preMatchDoubleChanceHomeOrAway'], ['preMatchDoubleChanceHomeOrDraw', 'preMatchDoubleChanceDrawOrAway'], ['preMatchDoubleChanceHomeOrAway', 'preMatchDoubleChanceDrawOrAway']]
    .map(([a, c]) => fairOf([pick(a), pick(c)]));
  const fgo = fairOf([ou, un]);
  const pOf = tag => {
    const i = ['1', 'X', '2'].indexOf(tag);
    if(i >= 0) return f1x2 ? f1x2[i] : null;
    if(tag === '1X') return fdc[0] ? fdc[0][0] : null;
    if(tag === '12') return fdc[1] ? fdc[1][0] : null;
    if(tag === 'X2') return fdc[2] ? fdc[2][0] : null;
    if(tag[0] === 'o') return fgo ? fgo[0] : null;
    if(tag[0] === 'u') return fgo ? fgo[1] : null;
    return null;
  };
  rows.forEach(r => { r.p = pOf(r.tag); });
  // jugadores: Bet365 publica goleador en cualquier momento, primer goleador y último goleador
  const pg = b.bettingOdds?.playerOdds ?? {};
  const scorers = key => (pg[key] ?? []).filter(x => x.value).map(x => ({ name: x.player, odd: fracToDec(x.value) }))
    .filter(x => x.odd != null).sort((a, b) => a.odd - b.odd);
  return { provider: b.provider?.name ?? 'Bet365', rows,
    any: scorers('preMatchAnyTimeGoalScorer'), first: scorers('preMatchFirstGoalScorer'), last: scorers('preMatchLastGoalScorer') };
}
// pinta el bloque de cuotas en la ficha del partido
function renderOdds(sum){
  const box = $('#oddsBox'); if(!box) return;
  const o = b365Odds(sum);
  if(!o || (!o.rows.length && !o.any.length && !o.first.length)){
    box.innerHTML = `<h3 class="odds-h">Cuotas</h3><p class="sub">Este partido no tiene cuotas publicadas todavía.</p>`;
    return;
  }
  const row = r => `<div class="orow"><span>${esc(r.lab)}</span><b class="num">${f2(r.odd)}</b><small>${r.p == null ? '' : Math.round(r.p * 100) + '%'}</small></div>`;
  const pRow = x => `<div class="orow"><span>${esc(x.name)}</span><b class="num">${f2(x.odd)}</b><small>${Math.round(100 / x.odd)}%</small></div>`;
  const players = (title, arr) => arr.length ? `<h4 class="odds-h2">${title} <span class="mut">(${arr.length})</span></h4><div class="ogrid">${arr.map(pRow).join('')}</div>` : '';
  box.innerHTML = `<h3 class="odds-h">Cuotas de ${esc(o.provider)}</h3>
    <p class="sub">Cuotas reales de la casa, tal como las publica ESPN. El porcentaje es la probabilidad que dan quitando su margen.</p>
    <div class="ogrid">${o.rows.map(row).join('')}</div>
    ${players('Goleador en cualquier momento', o.any)}
    ${players('Primer goleador', o.first)}
    ${players('Último goleador', o.last)}`;
}

/* alineaciones y stats individuales desde el summary */
function squadsFromSummary(sum){
  const out = [];
  for(const r of (sum.rosters ?? [])){
    const players = (r.roster ?? []).map(p=>{
      const st = Object.fromEntries((p.stats ?? []).map(x=>[x.name, x.displayValue]));
      const plays = (p.plays ?? []).map(pl=>({
        min: pl.clock?.displayValue ?? '',
        goal: !!pl.scoringPlay && (!!pl.didScore || !!pl.ownGoal),
        assist: !!pl.didAssist,
        yellow: !!pl.yellowCard,
        red: !!pl.redCard,
        sub: !!pl.substitution,
        ownGoal: !!pl.ownGoal,
        penalty: !!pl.penaltyKick,
      }));
      return {
        id: p.athlete?.id,
        name: p.athlete?.displayName ?? '',
        short: p.athlete?.shortName ?? '',
        headshot: p.athlete?.headshot?.href ?? '',
        jersey: p.jersey ?? '',
        position: p.position?.displayName ?? p.position?.abbreviation ?? '',
        starter: !!p.starter,
        subIn: !!p.subbedIn,
        subOut: !!p.subbedOut,
        active: p.active !== false,
        stats: st,
        plays,
      };
    });
    out.push({
      homeAway: r.homeAway,
      team: r.team?.displayName ?? '',
      logo: r.team?.logo ?? r.team?.logos?.[0]?.href ?? '',
      formation: r.formation ?? '',
      players,
    });
  }
  return out;
}

/* ---------- jugadas (play-by-play) para separar por partes ---------- */
/* la parte de una jugada: primero period; si falta, se deduce del reloj (2700 s = 45') */
function playHalf(p){
  const per = p.period?.number;
  if(per === 2 || per >= 2) return 2;
  if(per === 1) return 1;
  const v = p.clock?.value;
  return (v != null && v >= 2700) ? 2 : 1;
}
const playsCache = new Map();   // "lg|id" -> items[]

async function loadPlays(leagueId, id){
  const key = `${leagueId}|${id}`;
  if(playsCache.has(key)) return playsCache.get(key);
  const first = await fetchJSON(PLAYS(leagueId, id, 1), 300000);
  const pages = first.pageCount ?? 1;
  let items = first.items ?? [];
  for(let p=2; p<=Math.min(pages, 8); p++){
    const j = await fetchJSON(PLAYS(leagueId, id, p), 300000);
    items = items.concat(j.items ?? []);
  }
  playsCache.set(key, items);
  return items;
}

/* resumen de una lista de jugadas: goles, tarjetas, córners, tiros, faltas, fuera de juego */
function playsSummary(items){
  const s = {goals:0, yellow:0, red:0, corners:0, shots:0, onTarget:0, fouls:0, offsides:0, subs:0};
  for(const p of items){
    const t = (p.type?.type ?? '') + ' ' + (p.type?.text ?? '');
    const tl = t.toLowerCase();
    if(p.scoringPlay) s.goals++;
    if(p.yellowCard) s.yellow++;
    if(p.redCard) s.red++;
    if(tl.includes('corner')) s.corners++;
    if(tl.includes('shot') || tl.includes('goal')) s.shots++;
    if(tl.includes('shot-on-target') || tl.includes('goal')) s.onTarget++;
    if(tl.includes('foul')) s.fouls++;
    if(tl.includes('offside')) s.offsides++;
    if(p.substitution) s.subs++;
  }
  return s;
}

/* ---------- detalle de partido ---------- */
function statLine(label, hv, av){
  const h = Number(hv)||0, a = Number(av)||0, tot = h+a || 1;
  return `<div class="stat-line">
    <div class="v">${esc(hv ?? '—')}</div>
    <div>
      <div class="nm">${esc(label)}</div>
      <div class="stat-bar"><i class="h" style="width:${(h/tot*100).toFixed(1)}%"></i><i class="a" style="width:${(a/tot*100).toFixed(1)}%"></i></div>
    </div>
    <div class="v right">${esc(av ?? '—')}</div>
  </div>`;
}

function eventRow(m, e){
  const team = e.teamId===m.home.id ? m.home : m.away;
  const kind = e.red ? 'red' : e.yellow ? 'yellow' : e.scoring ? 'goal' : '';
  const what = e.red ? 'Tarjeta roja' : e.yellow ? 'Tarjeta amarilla'
    : e.scoring ? (e.ownGoal ? 'Gol en propia' : e.penalty ? 'Gol de penalti' : 'Gol') : (e.type || '');
  // si el play-by-play no trae el jugador en participants, se saca del texto
  let who = e.players.join(', ');
  if(!who && e.text){
    const mm = e.text.match(/^(?:Goal!|Penalty - Scored|Yellow Card|Red Card|Goal - Header)?\s*[^.]*?([A-ZÁÉÍÓÚÑ][\w'\-áéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][\w'\-áéíóúñ]+){0,2})\s*\(/);
    who = mm ? mm[1] : '';
  }
  return `<div class="ev ${kind}">
    <div class="min">${esc(e.min)}</div>
    <div><div class="who">${esc(who||'—')}</div><div class="what">${esc(what)}</div></div>
    <div class="who" style="text-align:right">${esc(team.short)}</div>
  </div>`;
}

async function openMatch(leagueId, id){
  const block = state.matches?.byLeague.find(b=>b.league.id===leagueId);
  let m = block?.matches.find(x=>String(x.id)===String(id));
  if(!m) return;
  const lg = LEAGUES.find(l=>l.id===leagueId);
  const evs = m.events;
  const st = m.home.stats, at = m.away.stats;
  const pairs = [
    ['Posesión %','possessionPct'],['Tiros','totalShots'],['Tiros a puerta','shotsOnTarget'],
    ['Faltas','foulsCommitted'],['Córners','wonCorners'],['Asistencias','goalAssists'],
  ].filter(([,k])=> st?.[k]!=null || at?.[k]!=null);

  const modal = $('#modal');
  $('#modalCard').innerHTML = `
    <div class="modal-head">
      <h2>${esc(m.home.name)} vs ${esc(m.away.name)}</h2>
      <button class="close" id="modalClose">Cerrar ✕</button>
    </div>
    <p class="sub">${esc(lg.name)} · ${esc(fmtDate(new Date(m.date)))} · ${esc(fmtTime(m.date))}${m.venue?` · ${esc(m.venue)}`:''}${m.attendance?` · ${m.attendance.toLocaleString('es-ES')} espectadores`:''}</p>
    <div class="modal-score">
      <div class="team away">${m.home.logo?`<img src="${esc(m.home.logo)}" alt="">`:''}<span>${esc(m.home.name)}</span></div>
      <div class="score">${m.home.score==null?'vs':`${m.home.score} - ${m.away.score}`}</div>
      <div class="team">${m.away.logo?`<img src="${esc(m.away.logo)}" alt="">`:''}<span>${esc(m.away.name)}</span></div>
    </div>
    <div class="legend">
      <span>🟨 ${m.home.yellow} - ${m.away.yellow}</span>
      <span>🟥 ${m.home.red} - ${m.away.red}</span>
      <span>Estado: ${esc(m.status.detail || m.status.name)}</span>
    </div>
    <div id="oddsBox"></div>
    <div id="squadsBox"></div>
    <div id="halvesBox"></div>
    <div id="halfTabs"></div>
    <div id="evList"></div>
    ${pairs.length?`<h3 style="margin:18px 0 8px;font-size:13px;color:var(--dim);text-transform:uppercase;letter-spacing:.6px">Estadísticas</h3>
      <div class="stat-grid">${pairs.map(([l,k])=>statLine(l, st?.[k], at?.[k])).join('')}</div>`:''}
    <p class="sub" style="margin-top:16px">Resumen: ${evs.filter(e=>e.scoring).length} goles · ${evs.filter(e=>e.yellow).length} amarillas · ${evs.filter(e=>e.red).length} roja${evs.filter(e=>e.red).length===1?'':'s'}</p>
  `;
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  $('#modalClose').onclick = closeModal;

  // --- alineaciones y estadísticas individuales (summary) ---
  $('#squadsBox').innerHTML = `<div class="empty" style="margin:14px 0">Cargando alineaciones y estadísticas de los jugadores…</div>`;
  $('#oddsBox').innerHTML = `<div class="empty" style="margin:14px 0">Cargando cuotas de la casa…</div>`;
  loadSummary(leagueId, id).then(sum=>{
    if(document.body.contains($('#oddsBox'))) renderOdds(sum);
    if(!document.body.contains($('#squadsBox'))) return;
    renderSquads(m, sum);
  }).catch(()=>{
    if($('#oddsBox')) $('#oddsBox').innerHTML = `<h3 class="odds-h">Cuotas</h3><p class="sub">No se pudieron cargar las cuotas de este partido.</p>`;
    if($('#squadsBox')) $('#squadsBox').innerHTML = `<div class="empty" style="margin:14px 0">No se pudo cargar la alineación de este partido.</div>`;
  });

  // --- separar por partes: primero con los datos del marcador, luego con el play-by-play ---
  renderHalves(m, null);
  loadPlays(leagueId, id).then(items=>{
    if(!document.body.contains($('#halvesBox'))) return;
    renderHalves(m, items);
  }).catch(()=>{ /* sin play-by-play: se queda el desglose por marcador */ });
}

/* alineaciones, cambios y estadísticas individuales */
function statVal(st, k){
  const v = st?.[k];
  return (v === undefined || v === null || v === '') ? '0' : v;
}

function playerRow(p){
  const st = p.stats || {};
  const goals = statVal(st,'totalGoals'), assists = statVal(st,'goalAssists');
  const yel = statVal(st,'yellowCards'), red = statVal(st,'redCards');
  const subMin = (p.plays||[]).find(pl=>pl.sub)?.min ?? '';
  const sub = p.starter ? (p.subOut ? `Sale ${subMin}` : '') : (p.subIn ? `Entra ${subMin}` : 'Suplente');
  return `<tr>
    <td class="pos">${esc(p.jersey)}</td>
    <td style="text-align:left;font-weight:700">${esc(p.name)}</td>
    <td style="text-align:left;color:var(--dim)">${esc(p.position)}</td>
    <td>${p.starter?'Titular':'Suplente'}</td>
    <td>${sub||'—'}</td>
    <td>${goals}</td><td>${assists}</td>
    <td>${statVal(st,'totalShots')}</td><td>${statVal(st,'shotsOnTarget')}</td>
    <td>${yel}</td><td>${red}</td>
    <td>${statVal(st,'foulsCommitted')}</td><td>${statVal(st,'foulsSuffered')}</td>
    <td>${statVal(st,'saves')}</td><td>${statVal(st,'goalsConceded')}</td>
  </tr>`;
}

function renderSquads(m, sum){
  const box = $('#squadsBox');
  if(!box) return;
  const squads = squadsFromSummary(sum);
  if(!squads.length){
    box.innerHTML = `<div class="empty" style="margin:14px 0">Sin alineación publicada para este partido.</div>`;
    return;
  }
  box.innerHTML = squads.map(sq=>{
    const starters = sq.players.filter(p=>p.starter);
    const subs = sq.players.filter(p=>!p.starter);
    const rows = (list)=>list.map(playerRow).join('');
    const evs = sq.players.flatMap(p=>p.plays.filter(pl=>pl.goal||pl.assist||pl.yellow||pl.red||pl.sub).map(pl=>({p,pl})))
      .sort((a,b)=>String(a.pl.min).localeCompare(String(b.pl.min),'es',{numeric:true}));
    return `<div class="league-block" style="margin-top:14px">
      <div class="league-head">
        ${sq.logo?`<img src="${esc(sq.logo)}" alt="">`:''}
        <h2>${esc(sq.team)}</h2>
        <span class="count">${sq.formation?`${esc(sq.formation)} · `:''}${starters.length} titulares · ${subs.length} suplentes</span>
      </div>
      <div class="table-wrap" style="border:0;border-radius:0">
        <table>
          <thead><tr>
            <th>#</th><th style="text-align:left">Jugador</th><th style="text-align:left">Posición</th><th>Estado</th><th>Cambio</th>
            <th>G</th><th>A</th><th>Tiros</th><th>A puerta</th><th>🟨</th><th>🟥</th><th>Faltas</th><th>Recibidas</th><th>Paradas</th><th>GC</th>
          </tr></thead>
          <tbody>${rows(starters)}</tbody>
        </table>
      </div>
      <div class="table-wrap" style="border:0;border-top:1px solid var(--line);border-radius:0">
        <table>
          <thead><tr><th>#</th><th style="text-align:left">Suplentes</th><th style="text-align:left">Posición</th><th>Estado</th><th>Cambio</th><th>G</th><th>A</th><th>Tiros</th><th>A puerta</th><th>🟨</th><th>🟥</th><th>Faltas</th><th>Recibidas</th><th>Paradas</th><th>GC</th></tr></thead>
          <tbody>${rows(subs)}</tbody>
        </table>
      </div>
      ${evs.length?`<div style="padding:10px 14px 14px">
        <div class="legend">${evs.map(({p,pl})=>`<span>${esc(pl.min)} · ${esc(p.short||p.name)} · ${pl.goal?'Gol':pl.assist?'Asistencia':pl.yellow?'🟨':pl.red?'🟥':'Cambio'}</span>`).join('')}</div>
      </div>`:''}
    </div>`;
  }).join('');
}

/* pinta el desglose 1ª parte / 2ª parte y el selector de eventos */
function renderHalves(m, items){
  const box = $('#halvesBox'); const tabs = $('#halfTabs'); const list = $('#evList');
  if(!box) return;

  // goles y tarjetas por parte
  const byHalf = {1:{goals:0, yellow:0, red:0, home:0, away:0}, 2:{goals:0, yellow:0, red:0, home:0, away:0}};
  const evByHalf = {1:[], 2:[]};
  for(const e of m.events){
    const h = e.period === 2 ? 2 : 1;
    evByHalf[h].push(e);
    if(e.scoring){ byHalf[h].goals++; }
    if(e.yellow) byHalf[h].yellow++;
    if(e.red) byHalf[h].red++;
  }
  const scoreAtHalf = (h)=>{
    const upto = m.events.filter(e=>e.scoring && (h===2 || e.period!==2));
    let home=0, away=0;
    for(const e of upto){ if(e.teamId===m.home.id) home++; else away++; }
    return {home, away};
  };
  const h1 = scoreAtHalf(1), h2 = scoreAtHalf(2);

  let html = '';
  if(m.home.score!=null){
    html += `<h3 style="margin:18px 0 8px;font-size:13px;color:var(--dim);text-transform:uppercase;letter-spacing:.6px">Por partes</h3>
      <div class="halves">
        <div class="half"><span>1ª parte</span><b>${h1.home} - ${h1.away}</b><span style="text-align:right">🟨 ${byHalf[1].yellow} · 🟥 ${byHalf[1].red}</span></div>
        <div class="half"><span>2ª parte</span><b>${h2.home-h1.home} - ${h2.away-h1.away}</b><span style="text-align:right">🟨 ${byHalf[2].yellow} · 🟥 ${byHalf[2].red}</span></div>
        <div class="half"><span>Total</span><b>${m.home.score} - ${m.away.score}</b><span style="text-align:right">🟨 ${m.home.yellow+m.away.yellow} · 🟥 ${m.home.red+m.away.red}</span></div>
      </div>`;
  }

  // estadísticas por parte desde el play-by-play
  if(items && items.length){
    const s1 = playsSummary(items.filter(p=>playHalf(p)===1));
    const s2 = playsSummary(items.filter(p=>playHalf(p)===2));
    html += `<h3 style="margin:14px 0 8px;font-size:13px;color:var(--dim);text-transform:uppercase;letter-spacing:.6px">Jugadas por parte</h3>
      <div class="table-wrap" style="border:0">
      <table><thead><tr><th style="text-align:left">Parte</th><th>Goles</th><th>🟨</th><th>🟥</th><th>Tiros</th><th>A puerta</th><th>Córners</th><th>Faltas</th><th>F. juego</th><th>Cambios</th></tr></thead>
      <tbody>
        <tr><td style="text-align:left;font-weight:700">1ª parte</td><td>${s1.goals}</td><td>${s1.yellow}</td><td>${s1.red}</td><td>${s1.shots}</td><td>${s1.onTarget}</td><td>${s1.corners}</td><td>${s1.fouls}</td><td>${s1.offsides}</td><td>${s1.subs}</td></tr>
        <tr><td style="text-align:left;font-weight:700">2ª parte</td><td>${s2.goals}</td><td>${s2.yellow}</td><td>${s2.red}</td><td>${s2.shots}</td><td>${s2.onTarget}</td><td>${s2.corners}</td><td>${s2.fouls}</td><td>${s2.offsides}</td><td>${s2.subs}</td></tr>
        <tr><td style="text-align:left;font-weight:700">Total</td><td>${s1.goals+s2.goals}</td><td>${s1.yellow+s2.yellow}</td><td>${s1.red+s2.red}</td><td>${s1.shots+s2.shots}</td><td>${s1.onTarget+s2.onTarget}</td><td>${s1.corners+s2.corners}</td><td>${s1.fouls+s2.fouls}</td><td>${s1.offsides+s2.offsides}</td><td>${s1.subs+s2.subs}</td></tr>
      </tbody></table></div>`;
  }
  box.innerHTML = html;

  // selector 1ª / 2ª / todo
  const sel = {v:'all'};
  tabs.innerHTML = '';
  const drawList = ()=>{
    // desde el play-by-play (con parte exacta) si está; si no, los eventos del marcador
    const fromPlays = items && items.length
      ? items.filter(p=>p.scoringPlay || p.yellowCard || p.redCard)
          .map(p=>({
            min: p.clock?.displayValue || (p.clock?.value!=null ? `${Math.floor(p.clock.value/60)}'` : ''),
            period: playHalf(p),
            type: p.type?.text ?? '',
            teamId: p.team?.id,
            scoring: !!p.scoringPlay, yellow: !!p.yellowCard, red: !!p.redCard,
            ownGoal: !!p.ownGoal, penalty: !!p.penaltyKick,
            players: (p.participants??[]).map(x=>x.athlete?.displayName).filter(Boolean),
            text: p.text || p.alternativeText || '',
          }))
      : null;
    const src = fromPlays ?? m.events;
    const evs = sel.v==='all' ? src : src.filter(e=>(e.period===2?2:1)===Number(sel.v));
    list.innerHTML = evs.length
      ? `<h3 style="margin:18px 0 8px;font-size:13px;color:var(--dim);text-transform:uppercase;letter-spacing:.6px">Goles y tarjetas</h3><div class="ev-list">${evs.map(e=>eventRow(m,e)).join('')}</div>`
      : `<div class="empty" style="margin-top:14px">${sel.v==='all' ? 'Sin goles ni tarjetas.' : `Sin goles ni tarjetas en la ${sel.v==='1'?'1ª':'2ª'} parte.`}</div>`;
    $$('#halfTabs .chip', tabs).forEach(c=>c.classList.toggle('active', c.dataset.half===sel.v));
  };
  tabs.innerHTML = `<div class="league-filter" style="margin:16px 0 0">
      <button class="chip active" data-half="all">Todo</button>
      <button class="chip" data-half="1">1ª parte</button>
      <button class="chip" data-half="2">2ª parte</button>
    </div>`;
  $$('#halfTabs .chip', tabs).forEach(c=>c.addEventListener('click', ()=>{ sel.v = c.dataset.half; drawList(); }));
  drawList();
}

function closeModal(){
  $('#modal').hidden = true;
  document.body.style.overflow = '';
}
$('#modal').addEventListener('click', e=>{ if(e.target.id==='modal') closeModal(); });
document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeModal(); });

/* ---------- buscador de equipos ---------- */
let allTeams = null;
async function buildTeamIndex(){
  if(allTeams) return allTeams;
  const teams = new Map();
  for(const lg of LEAGUES){
    try{
      const rows = await loadStandings(lg.id);
      for(const r of rows){
        const key = `${r.team.toLowerCase()}|${lg.id}`;
        teams.set(key, {...r, league:lg});
      }
    }catch(e){ /* liga sin datos */ }
  }
  allTeams = [...teams.values()];
  return allTeams;
}

async function runSearch(q){
  const box = $('#searchResults'), hint = $('#searchHint');
  q = q.trim().toLowerCase();
  if(!q){ box.innerHTML=''; hint.textContent=''; return; }
  hint.textContent = 'buscando…';
  try{
    const all = await buildTeamIndex();
    const hits = all.filter(t=> t.team.toLowerCase().includes(q)).slice(0,12);
    hint.textContent = `${hits.length} equipo(s)`;
    if(!hits.length){ box.innerHTML = `<div class="empty">Sin resultados para “${esc(q)}”.</div>`; return; }
    box.innerHTML = `<div class="grid">${hits.map(t=>`
      <section class="league-block">
        <div class="league-head">
          ${t.logo?`<img src="${esc(t.logo)}" alt="">`:''}
          <h2>${esc(t.team)}</h2>
          <span class="count">${esc(t.league.name)}</span>
        </div>
        <div class="match">
          <div class="meta" style="margin-top:0">
            <span class="pill g">${t.rank}º</span>
            <span class="pill">${t.points} pts</span>
            <span class="pill">${t.played} PJ</span>
            <span class="pill">${t.wins}G ${t.draws}E ${t.losses}P</span>
            <span class="pill">${t.gf}:${t.ga}</span>
            <span class="pill ${t.gd>=0?'g':'r'}">DG ${t.gd>0?'+':''}${t.gd}</span>
          </div>
        </div>
      </section>`).join('')}</div>`;
  }catch(e){
    hint.textContent = '';
    box.innerHTML = `<div class="error">No se pudo buscar: ${esc(e.message)}</div>`;
  }
}

/* ---------- filtros y navegación ---------- */
function leagueChips(container, onPick){
  const html = [`<button class="chip ${state.league==='all'?'active':''}" data-league="all">Todas</button>`]
    .concat(LEAGUES.map(l=>`<button class="chip ${state.league===l.id?'active':''}" data-league="${l.id}">
      <span class="dot" style="color:${l.color}"></span>${esc(l.short)}</button>`));
  container.innerHTML = html.join('');
  $$('.chip', container).forEach(c=>c.addEventListener('click', ()=>{
    state.league = c.dataset.league;
    onPick();
  }));
}

function renderAllChips(){
  leagueChips($('#leagueFilter'), ()=>{ renderAllChips(); renderMatches(); });
  leagueChips($('#leagueFilterTable'), ()=>{ renderAllChips(); ensureStandings().then(renderStandings); });
  leagueChips($('#leagueFilterStats'), ()=>{ renderAllChips(); renderStats(); });
}

function showView(v){
  state.view = v;
  $$('.tab').forEach(t=>t.classList.toggle('active', t.dataset.view===v));
  $$('.view').forEach(s=>s.classList.toggle('active', s.id===`view-${v}`));
  if(v==='clasificacion') ensureStandings().then(renderStandings);
  if(v==='estadisticas') renderStats();
  if(v==='buscador') $('#searchInput').focus();
}

/* ---------- arranque ---------- */
function init(){
  $('#dateInput').value = isoDash(state.date);
  $('#dateInput').addEventListener('change', e=>{
    const v = e.target.value;
    if(!v) return;
    const [y,m,d] = v.split('-').map(Number);
    state.date = new Date(y, m-1, d);
    state.standings.clear(); allTeams = null;
    loadMatches();
  });
  $('#todayBtn').addEventListener('click', ()=>{
    state.date = new Date();
    $('#dateInput').value = isoDash(state.date);
    loadMatches();
  });
  $('#refreshBtn').addEventListener('click', ()=>{
    state.cache.clear(); state.standings.clear(); allTeams = null;
    loadMatches();
    if(state.view==='clasificacion') ensureStandings().then(renderStandings);
  });
  $$('.tab').forEach(t=>t.addEventListener('click', ()=>showView(t.dataset.view)));
  let timer;
  $('#searchInput').addEventListener('input', e=>{
    clearTimeout(timer);
    timer = setTimeout(()=>runSearch(e.target.value), 220);
  });

  renderAllChips();
  loadMatches().then(()=>scheduleAuto());
  document.addEventListener('visibilitychange', ()=>{
    if(document.visibilityState === 'visible' && state.follow && isToday(state.date)){
      state.cache.clear();
      loadMatches(true).then(()=>scheduleAuto());
    }
  });
  // si el usuario cambia de fecha, el seguimiento sigue activo solo si vuelve a hoy
}
document.addEventListener('DOMContentLoaded', init);
