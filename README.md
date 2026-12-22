# Fútbol · 5 Ligas

Web estática (HTML + CSS + JS, sin dependencias ni build) que muestra datos de fútbol de las
cinco grandes ligas europeas: **Premier League, LaLiga, Serie A, Bundesliga y Ligue 1**.

Los datos salen de la API pública de **ESPN** (`site.api.espn.com`, `site.web.api.espn.com`
y `sports.core.api.espn.com`). No hace falta clave ni registro.

## Qué incluye

La página principal (`index.html`, diseño "Golmetría") tiene cuatro secciones, para las cinco ligas:

- **Comparar** (`#comparar`): dos equipos de la misma liga en sus últimos 5 o 10 partidos, en toda
  la temporada o en sus enfrentamientos directos (desde la 21/22); casa y fuera o "A en casa · B fuera".
  Medias de goles, córners, tiros a puerta, amarillas y faltas; resultados (V/E/D, marca primero,
  ambos marcan, portería a cero, gana al descanso); tablas "Más de X" para 13 estadísticas, con
  partido completo, 1ª parte y 2ª parte, y gráfico partido a partido al pulsar un porcentaje;
  jugadores clave.
- **Clasificación** (`#clasificacion`) calculada con los resultados de liga.
- **Equipos** (`#equipo`): medias y puesto en la liga, estadística frente a la media de la liga,
  lista de partidos y plantilla con las estadísticas de cada jugador.
- **Jugadores** (`#jugadores`): ranking por goles, asistencias, tiros, tiros a puerta, faltas,
  amarillas o minutos, con ficha de cada jugador (últimos 10 partidos y tablas "Más de X").

`directo.html` es la versión anterior, con los **partidos en directo** de cada día (marcadores,
alineaciones, jugadas por parte, clasificación y buscador), que consulta ESPN al momento.

### Datos por partes

Goles y tarjetas por parte salen de los minutos de cada gol y tarjeta. Córners, faltas y tiros
por parte salen de las jugadas de ESPN, que solo están completas en la temporada actual: se guardan
únicamente cuando la suma de las jugadas coincide con el total oficial del partido. Cuando falta
el dato, la web lo dice y cuenta solo los partidos que lo tienen.

## Estructura

```
index.html       página principal (Comparar, Clasificación, Equipos, Jugadores)
web.css, web.js  estilos y lógica de la página principal (lee data/)
directo.html     partidos en directo (versión anterior)
styles.css, app.js  estilos y lógica de directo.html (consulta ESPN al momento)
update-data.cjs  descarga diaria de ESPN → data/
data/            <liga>.json (partidos de 6 temporadas) y <liga>-players.json (jugadores)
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
