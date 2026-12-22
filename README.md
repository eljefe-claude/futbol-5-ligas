# Golmetría · estadísticas de fútbol

Web estática (HTML + CSS + JS, sin dependencias ni build) con estadísticas de fútbol para analizar
partidos: goles, córners, tarjetas, faltas, tiros a puerta, resultados y jugadores.

Los datos salen de la API pública de **ESPN** (`site.api.espn.com`, `site.web.api.espn.com`
y `sports.core.api.espn.com`). No hace falta clave ni registro.

## Competiciones

Arriba se elige el país y, en el abanico que aparece debajo, la competición:

| País | Competiciones |
|---|---|
| España | LaLiga, 2ª División (Hypermotion), Copa del Rey, Supercopa |
| Inglaterra | Premier League, Championship, FA Cup, Carabao Cup, Community Shield |
| Alemania | Bundesliga, 2. Bundesliga, DFB-Pokal, Supercopa |
| Italia | Serie A, Serie B, Coppa Italia, Supercoppa |
| Francia | Ligue 1, Ligue 2, Trophée des Champions |
| Portugal | Liga Portugal |
| Turquía | Süper Lig |
| Europa | Champions League, Europa League, Conference League |
| Más ligas | Países Bajos, Bélgica, Escocia, Austria, Grecia, Dinamarca, Suecia y Noruega (ligas de equipos que juegan en Europa; temporada actual y anterior) |

Se guardan la temporada actual y las 5 anteriores (en "Más ligas", la actual y la anterior).

### Calidad de los datos

Solo se guardan datos completos. `update-data.cjs` descarta las temporadas (en las copas, las rondas)
en las que ESPN no tiene córners, faltas y tiros de al menos la mitad de los partidos: por eso no
están las rondas previas entre equipos amateur de la Copa del Rey y la Coppa Italia, ni las temporadas
2021-2023 de Serie B, Ligue 2 y Süper Lig. Se dejaron fuera la **Coupe de France** y la **Taça de
Portugal** porque ESPN no tiene estadísticas de la mayoría de sus partidos. ESPN no ofrece la 2ª
división portuguesa, la Taça da Liga, la Supertaça ni las copas turcas.

Las tarjetas son las de jugadores (ESPN también lista las de entrenadores y banquillo, que no se
cuentan). Si un jugador ve dos amarillas, cuentan su primera amarilla y la roja, como en las casas
de apuestas.

En los partidos con prórroga, las estadísticas y el resultado son los de los 90 minutos; la web
indica el resultado tras la prórroga y los penaltis.

## Qué incluye

La página principal (`index.html`, diseño "Golmetría") tiene cuatro secciones:

- **Comparar** (`#comparar`): dos equipos en sus últimos 5 o 10 partidos, en toda la temporada o en
  sus enfrentamientos directos; casa y fuera o "A en casa · B fuera"; **solo esta competición o todas
  las competiciones** (en las copas, por defecto todas). Medias de goles, córners, tiros a puerta,
  amarillas y faltas; resultados (V/E/D, marca primero, ambos marcan, portería a cero, gana al
  descanso); tablas "Más de X" para 13 estadísticas, con partido completo, 1ª parte y 2ª parte, y
  gráfico partido a partido al pulsar un porcentaje; jugadores clave. Arriba, los próximos partidos de
  la competición: al pulsar uno se comparan sus dos equipos.
- **Clasificación** (`#clasificacion`): la oficial de ESPN, con las zonas (Champions, descenso…) y las
  sanciones de puntos; en las competiciones europeas, la fase liga y las eliminatorias. En las copas
  esta sección se llama **Eliminatorias** y muestra los resultados ronda a ronda de cada edición.
- **Equipos** (`#equipo`): medias y puesto en la competición, estadística frente a la media de la
  competición, lista de partidos, plantilla y "también juega en" para saltar a sus otras competiciones.
- **Jugadores** (`#jugadores`): ranking por goles, asistencias, tiros, tiros a puerta, faltas,
  amarillas o minutos, con ficha de cada jugador (últimos 10 partidos y tablas "Más de X").

`directo.html` es la versión anterior, con los **partidos en directo** de cada día (marcadores,
alineaciones, jugadas por parte, clasificación y buscador), que consulta ESPN al momento.

### Datos por partes

Goles y tarjetas por parte salen de los minutos de cada gol y tarjeta. Córners, faltas y tiros
por parte salen de las jugadas de ESPN, que solo están completas en la temporada actual y en las
competiciones principales (ESPN no tiene jugada a jugada de las segundas divisiones salvo la
Championship, ni de la Süper Lig, la DFB-Pokal o las ligas de "Más ligas"). Se guardan únicamente
cuando la suma de las jugadas coincide con el total oficial del partido. Cuando falta el dato, la web
lo dice y cuenta solo los partidos que lo tienen.

## Estructura

```
index.html       página principal (selector de país y competición, Comparar, Clasificación, Equipos, Jugadores)
web.css, web.js  estilos y lógica de la página principal (lee data/)
directo.html     partidos en directo (versión anterior)
styles.css, app.js  estilos y lógica de directo.html (consulta ESPN al momento)
update-data.cjs  descarga diaria de ESPN → data/
data/            index.json (catálogo de competiciones y equipos), <competición>.json (partidos,
                 clasificación y próximos partidos) y <competición>-players.json (jugadores)
```

## Datos diarios

La tarea de GitHub Actions `.github/workflows/update-data.yml` ejecuta cada día
`node update-data.cjs`, que actualiza `data/`. Es incremental: pide cada competición por año
natural (una petición por año) y solo descarga los detalles de los partidos nuevos (unos segundos).
Se puede lanzar a mano desde la pestaña **Actions → Actualizar datos de ESPN → Run workflow**.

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

- Los datos son los que publica ESPN; la web es un visor y no los inventa ni los completa.
- Los días sin partidos muestran un aviso y el botón de buscar el siguiente día con partidos
  jugados.
- BeSoccer y similares tienen API de pago con sus propios datos; esta web usa la fuente
  pública de ESPN.
