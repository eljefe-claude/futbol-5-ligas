# Cuotas reales de jugador de la NBA (DraftKings, vía la API pública de ESPN: odds/100/propBets).
# Genera data/nba-props.json: { updated, provider, games: { eventId: { name, date, props: [ {pid,name,market,line,over,under} ] } } }
import json, urllib.request, datetime, sys

BASE = 'https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events/{e}/competitions/{e}/odds/100/propBets?limit=1000&page={p}'

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json'})
    return json.loads(urllib.request.urlopen(req, timeout=40).read())

def am(v):
    if v is None: return None
    try:
        n = int(str(v).replace('+', ''))
    except Exception:
        return None
    return round(1 + n / 100 if n > 0 else 1 + 100 / -n, 3)

# mercados de jugador que publica la casa (línea + cuota más/menos)
MK = {'Total Points': 'pts', 'Total Rebounds': 'reb', 'Total Assists': 'ast',
      'Total 3-Point Field Goals': 'tp', 'Total Steals': 'stl'}

def props_of(eid):
    items = []
    for p in (1, 2):
        try:
            j = get(BASE.format(e=eid, p=p))
        except Exception:
            break
        items += j.get('items', [])
    out = {}
    for it in items:
        t = it.get('type', {}).get('name')
        if t not in MK or 'athlete' not in it:
            continue
        pid = it['athlete']['$ref'].split('/')[-1].split('?')[0]
        line = it.get('odds', {}).get('total', {}).get('value')
        o = am(it.get('odds', {}).get('american', {}).get('value'))
        if line is None or o is None:
            continue
        k = (pid, MK[t], str(line))
        out.setdefault(k, []).append(o)
    res = []
    for (pid, mk, line), odds in out.items():
        if len(odds) == 2:
            res.append({'pid': pid, 'market': mk, 'line': float(line), 'o1': min(odds), 'o2': max(odds)})
    return res

def main():
    today = datetime.date.today()
    out = {'updated': datetime.datetime.utcnow().isoformat() + 'Z', 'provider': 'DraftKings', 'games': {}}
    for i in range(0, 3):
        d = (today + datetime.timedelta(days=i)).strftime('%Y%m%d')
        try:
            sb = get(f'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates={d}')
        except Exception:
            continue
        for e in sb.get('events', []):
            eid = e['id']
            try:
                pr = props_of(eid)
            except Exception:
                continue
            if pr:
                out['games'][eid] = {'id': eid, 'name': e['name'], 'date': e['date'], 'props': pr}
    json.dump(out, open('futbol-app/data/nba-props.json', 'w'), ensure_ascii=False)
    print('partidos con props:', len(out['games']), '| props:', sum(len(g['props']) for g in out['games'].values()), file=sys.stderr)

main()
