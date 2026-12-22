# Fútbol · 5 Ligas

Web estática (HTML + CSS + JS, sin dependencias ni build) que muestra datos de fútbol de las
cinco grandes ligas europeas: **Premier League, LaLiga, Serie A, Bundesliga y Ligue 1**.

Los datos salen de la API pública de **ESPN** (`site.api.espn.com`, `site.web.api.espn.com`
y `sports.core.api.espn.com`). No hace falta clave ni registro.

## Qué incluye

- **Partidos** por fecha: marcador, hora, estadio, estado (en vivo / final / programado) y
  tarjetas 🟨/🟥 por equipo. Si el día no tiene partidos, un botón busca el siguiente día con
  partidos jugados.
- **Detalle de partido**:
  - *Alineaciones*: 11 titulares y suplentes de cada equipo, formación, dorsal, posición,
    quién entra y quién sale (con minuto), goles, asistencias, tarjetas, faltas, paradas...
    (estadísticas individuales por jugador que publica ESPN).
  - *Por partes*: 1ª parte, 2ª parte y total (marcador y tarjetas de cada mitad).
  - *Jugadas por parte*: play-by-play de ESPN (~1.400 jugadas por partido) agregado en
    1ª parte / 2ª parte / total: goles, amarillas, rojas, tiros, a puerta, córners, faltas,
    fueras de juego y cambios.
  - *Goles y tarjetas* con minuto, jugador y equipo, filtrables por Todo / 1ª parte / 2ª parte.
  - Posesión, tiros, faltas, córners, asistencias, público y estadio.
- **Clasificación** de las 5 ligas: PJ, G, E, P, GF, GC, DG, puntos y puntos por partido,
  con zonas de Champions / Europa / descenso.
- **Estadísticas del día**: goles, amarillas, rojas, tiros, córners y faltas (totales y por
  partido), tabla por liga, tabla por partes, tabla agregada de jugadas por parte y
  goleadores del día.
- **Buscador** de equipos: posición, puntos, forma y diferencia de goles.

## Estructura

```
index.html   estructura y pestañas
styles.css   estilos (tema oscuro, responsive)
app.js       lógica: fetch a ESPN, normalización, render y filtros
```

## Cómo usarla

- Abre `index.html` en un navegador moderno, o sírvela con cualquier servidor estático
  (`python -m http.server`, GitHub Pages, Netlify, Vercel…). No necesita backend.
- El navegador tiene que poder llegar a las APIs de ESPN (CORS abierto para las rutas usadas).

## Enlace público

https://eljefe-claude.github.io/futbol-5-ligas/

## Publicarla

El repositorio ya está inicializado en esta carpeta (rama `main`, con el primer commit hecho).
Solo falta crear el repositorio vacío en GitHub y hacer el push:

```
git remote add origin https://github.com/<usuario>/<repo>.git
git push -u origin main
```

Después, en el repositorio: **Settings → Pages → Deploy from a branch → main / (root)**.
En un par de minutos tendrás una URL pública `https://<usuario>.github.io/<repo>/` que
cualquiera puede abrir.

## Notas

- Los datos son los que publica ESPN; la web es un visor y no los recalcula ni los completa.
- Los días sin partidos muestran un aviso y el botón de buscar el siguiente día con partidos
  jugados.
- BeSoccer y similares tienen API de pago con sus propios datos; esta web usa la fuente
  pública de ESPN.
