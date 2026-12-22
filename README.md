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
- **Comparar** dos equipos de la misma liga (`#comparar`):
  - Últimos 5, últimos 10 o toda la temporada; contra cualquier rival o solo sus
    enfrentamientos directos (partidos de liga desde la 21/22); casa y fuera o
    "A en casa · B fuera".
  - Medias por partido de goles, córners, tiros a puerta, amarillas y faltas, con forma V/E/D.
  - Resultados: victorias, empates y derrotas, marca primero, ambos marcan, portería a cero
    y gana al descanso.
  - Tablas "Más de X" (% y n/10) para 13 estadísticas a elegir; goles y tarjetas también
    por 1ª y 2ª parte. Al pulsar un porcentaje sale el gráfico partido a partido.
  - Jugadores clave (goles, tiros a puerta, amarillas) y ficha de cada jugador con sus
    últimos 10 partidos.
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
compare.js   pestaña Comparar (lee los archivos de data/)
update-data.cjs  descarga diaria de ESPN → data/
data/        <liga>.json (partidos de 6 temporadas) y <liga>-players.json (jugadores)
```

## Datos diarios

La tarea de GitHub Actions `.github/workflows/update-data.yml` ejecuta cada día
`node update-data.cjs 5`, que guarda en `data/` la temporada actual y las 5 anteriores de
cada liga. Es incremental: solo descarga los partidos nuevos (unos segundos). Se puede
lanzar a mano desde la pestaña **Actions → Actualizar datos de ESPN → Run workflow**.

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
