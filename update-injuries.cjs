// Parte de lesiones de la NBA (API pública de ESPN) -> data/injuries.json
// { updated, nba: { idJugador: [estado, idEquipo, fecha, vuelta prevista, zona] } }
// estado: O baja, D duda (poco probable), Q duda, G duda «día a día», P probable que juegue, S sancionado.
// Solo se guarda eso (sin los comentarios de las noticias). De fútbol, ESPN no publica bajas.
const fs = require('fs');
const UA = { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' };
const ST = s => /susp/i.test(s) ? 'S' : /^out/i.test(s) ? 'O' : /doubt/i.test(s) ? 'D' : /question/i.test(s) ? 'Q' : /day/i.test(s) ? 'G' : /probable/i.test(s) ? 'P' : null;

async function getJSON(u) {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(u, { headers: UA }); if (r.ok) return r.json(); if (r.status < 500) throw new Error('HTTP ' + r.status); }
    catch (e) { if (i === 2) throw e; }
    await new Promise(res => setTimeout(res, 1500 * (i + 1)));
  }
}

(async () => {
  const j = await getJSON('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries');
  const nba = {};
  for (const t of j.injuries ?? []) for (const x of t.injuries ?? []) {
    const a = x.athlete ?? {}, pid = (a.links ?? []).map(l => /\/id\/(\d+)/.exec(l.href ?? '')?.[1]).find(Boolean), st = ST(x.status ?? '');
    if (!pid || !st) continue;
    const d = x.details ?? {};
    nba[pid] = [st, String(a.team?.id ?? t.id ?? ''), (x.date ?? '').slice(0, 10), d.returnDate ?? '', d.type ?? ''];
  }
  if (!Object.keys(nba).length) throw new Error('el parte de lesiones de la NBA ha llegado vacío');
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync('data/injuries.json', JSON.stringify({ updated: new Date().toISOString(), nba }));
  console.error('lesiones de la NBA:', Object.keys(nba).length, 'jugadores');
})().catch(e => { console.error(e.message); process.exit(1); });
