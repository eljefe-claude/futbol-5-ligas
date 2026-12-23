# Golmetría · estadísticas de fútbol y baloncesto

Web estática (HTML + CSS + JS, sin dependencias ni build) con estadísticas para analizar
partidos. Al abrirla se elige deporte:

- **Fútbol** (`index.html#analizar`): goles, córners, tarjetas, faltas, tiros a puerta, resultados y jugadores.
- **Baloncesto** (`nba.html`): la NBA, con puntos, rebotes, asistencias, triples, tiros libres, robos,
  tapones, pérdidas y faltas, del partido, de cada mitad y de cada cuarto (los cuartos se cuentan en la
  jugada a jugada; la 2ª mitad incluye la prórroga y el 4º cuarto no), y los jugadores (puntos, rebotes, asistencias,
  triples, robos, tapones, tiros libres). Las mismas secciones que la de fútbol: Analizar, Apuestas,
  Clasificación (por conferencias), Calendario (por semanas), Equipos, Jugadores y Directo.

Los datos salen de la API pública de **ESPN** (`site.api.espn.com`, `site.web.api.espn.com`
y `sports.core.api.espn.com`). No hace falta clave ni registro.

## Competiciones

Arriba se elige el país y, en el abanico que aparece debajo, la competición. Con **Todos** salen las
16 competiciones juntas, en cualquier sección: primero las que juegan el día más cercano y después el
resto por prestigio (Champions, LaLiga, Premier, Serie A, Bundesliga, Ligue 1, Europa League, Copa del
Rey, Conference, Liga Portugal, Eredivisie, Supercopa, Carabao Cup, Coppa Italia, Supercoppa y Championship).
Al pulsar «Todos», Analizar pasa a la competición que juega antes.

| País | Competiciones |
|---|---|
| España | LaLiga, Copa del Rey, Supercopa |
| Inglaterra | Premier League, Championship, Carabao Cup |
| Alemania | Bundesliga |
| Italia | Serie A, Coppa Italia, Supercoppa Italiana |
| Francia | Ligue 1 |
| Portugal | Liga Portugal |
| Países Bajos | Eredivisie |
| Europa | Champions League, Europa League, Conference League |

Se guardan la temporada actual y las 5 anteriores.

### Solo competiciones con datos completos

Solo están las competiciones en las que ESPN tiene todos los datos que usa la web: resultado,
córners, faltas, tiros, tiros a puerta y tarjetas de cada partido, estadísticas de los jugadores y
córners, faltas y tiros por partes en la gran mayoría de partidos de la temporada (entre el 79 % y el
94 %, como en las grandes ligas; el resto son partidos en los que las jugadas de ESPN no cuadran con
el total oficial y se dejan sin dato por partes).

Dos excepciones en España:

- **Copa del Rey:** solo se guardan los partidos en los que juega algún equipo de LaLiga. En ellos ESPN
  tiene los córners por partes en el 91 % de esta temporada; en los partidos entre equipos de
  categorías inferiores casi nunca los tiene.
- **Supercopa:** ESPN tiene resultado, córners, faltas, tiros, tarjetas y jugadores de todos sus
  partidos, pero no la jugada a jugada, así que no hay córners, faltas ni tiros por partes de sus
  partidos (3 al año). Al analizar, por defecto se usan también los partidos de las demás
  competiciones de cada equipo, que sí los tienen.
- **Supercoppa Italiana:** igual que la Supercopa de España: resultado, córners, faltas, tiros,
  tarjetas y alineaciones de todos sus partidos, pero sin la jugada a jugada desde la edición de
  2024-25, así que no hay córners, faltas ni tiros por partes. Al analizar, por defecto se usan
  también los partidos de Serie A, Coppa Italia y competiciones europeas de cada equipo.

Se dejaron fuera por faltarles datos (comprobado en diciembre de 2026): las segundas divisiones salvo
la Championship, la Süper Lig, la FA Cup, la DFB-Pokal, las supercopas de Inglaterra, Alemania
y Francia, la Coupe de France, la Taça de Portugal y las ligas de Bélgica, Escocia, Austria, Grecia,
Dinamarca, Suecia y Noruega. ESPN no ofrece la 2ª división portuguesa, la Taça da Liga, la Supertaça ni las copas turcas.

Además, `update-data.cjs` descarta las temporadas (en las copas, las rondas) en las que ESPN no tiene
córners, faltas y tiros de al menos la mitad de los partidos, como la ronda previa de la Coppa Italia.
Cada día anota en el registro qué parte de los partidos tiene córners por partes, para vigilar que
ESPN sigue dando el dato.

Las tarjetas son las de jugadores (ESPN también lista las de entrenadores y banquillo, que no se
cuentan). Si un jugador ve dos amarillas, cuentan su primera amarilla y la roja, como en las casas
de apuestas.

En los partidos con prórroga, las estadísticas y el resultado son los de los 90 minutos; la web
indica el resultado tras la prórroga y los penaltis.

Penaltis: el marcador de ESPN solo trae los que acaban en gol. Los fallados, parados o al palo salen
del resumen de cada partido (`keyEvents`), que `update-data.cjs` lee una vez por partido (también
para los partidos antiguos) y guarda como eventos `M`; el campo `pk` del partido indica que ya está
revisado. La tanda de penaltis de las eliminatorias no cuenta.

## Qué incluye

La página principal (`index.html`, diseño "Golmetría") tiene estas secciones:

- **Analizar** (`#analizar`; la ruta antigua `#comparar` sigue valiendo): al abrir una competición salen
  los dos equipos de su **próximo partido**, con dos pestañas: **Estadísticas** y **Jugadores**.
  En Estadísticas se comparan en sus últimos 5 o 10 partidos o en toda la temporada (la opción
  «Entre ellos», solo sus enfrentamientos directos, está quitada por ahora: hay pocos partidos);
  casa y fuera o "A en casa · B fuera"; **solo esta competición o todas
  las competiciones** (en las copas, por defecto todas). Medias de goles, córners, tiros a puerta,
  amarillas y faltas; resultados (V/E/D, marca primero, ambos marcan, portería a cero, gana al
  descanso); 16 estadísticas en recuadros (tres por fila en ordenador y tableta) con partido completo,
  1ª parte y 2ª parte, cada una con una pestaña arriba a la derecha para verla como **Porcentajes**
  (tabla "Más de X" o, con el selector **Más de / Menos de**, "Menos de X") o como **Gráfica** partido a partido (con el escudo del rival bajo cada barra), y
  con su propio selector de **últimos 5, últimos 10 o temporada**, que cambia solo ese recuadro (el
  selector de arriba vuelve a poner todos igual). Al pulsar un porcentaje se abre su gráfica; en la
  gráfica se elige la línea (+0,5, +1,5…) y se ve su porcentaje. **Córners ganados** dice en cuántos
  partidos tuvo cada equipo más córners que su rival, los mismos o menos (también por partes); su
  gráfica enseña la diferencia de córners de cada partido, hacia arriba o hacia abajo. **Goles de
  penalti** cuenta los penaltis que marca cada equipo y **Penaltis en el partido**, los pitados a
  cualquiera de los dos, marcados o fallados.
  Arriba de todo sale **Lo más destacado**: las 8 líneas ("más de X" o "menos de X") que más se
  repiten en los partidos elegidos arriba (partido completo), de mayor a menor porcentaje. Cuenta una línea si se cumple en el
  70% de los partidos o más y al menos 15 puntos más que lo normal en la competición (el porcentaje
  de todos sus equipos esta temporada, que se ve debajo); en las estadísticas del partido (goles,
  córners… de los dos) cuentan los partidos de los dos equipos juntos. Al pulsar una se abre su
  gráfica (el recuadro se pone con esos mismos partidos). Sus recuadros salen siempre los primeros, con la etiqueta «Destacada» (y un punto verde
  en su botón); con los botones se eligen los demás, o se quita una destacada. En la pestaña **Jugadores**, primero los
  **jugadores destacados** de cada equipo, con sus patrones a la vista: cada etiqueta es una línea
  que el jugador supera en 7 de cada 10 partidos o más (por ejemplo «Tiros +0,5 · 80%»); al pulsarla se
  abre su gráfica. Debajo, **todos los jugadores** de los dos equipos (ver «Jugadores»); los que
  tienen un patrón llevan el borde verde y su mejor línea. Arriba, los próximos partidos de la
  competición: al pulsar uno se analizan sus dos equipos.
- **Apuestas** (`#apuestas`): una **cuota aproximada** para cada apuesta de un partido y un **boleto**
  donde se juntan apuestas de partidos y competiciones distintos. Arriba se elige el partido (los
  próximos de la competición o los dos equipos a mano), con cuántos partidos se calcula (últimos 5,
  10 o temporada), casa y fuera o "A en casa · B fuera", y solo esta competición o todas. Mercados,
  en cuatro pestañas: resultado (1X2), doble oportunidad, ambos marcan, goles del partido, de cada
  equipo y de la 1ª parte; córners del partido, de cada equipo, de la 1ª parte y quién saca más;
  amarillas del partido, de cada equipo y de la 1ª parte; faltas, tiros a puerta y si hay penalti.
  En la pestaña **Jugadores**, apuestas de cada jugador: marca gol (o 2 o más), da una asistencia,
  tiros a puerta, tiros y faltas (1, 2 o 3 o más) y tarjeta amarilla. Salen los 10 de cada equipo con
  más probabilidad de los que han jugado alguno de sus 5 últimos partidos (sin porteros); «Ver todos
  los jugadores» enseña los demás con 3 partidos o más.
  Cada botón enseña la **cuota aproximada**, que es fija (no cambia con los botones de arriba), y
  al lado el **porcentaje** de partidos en que se dio (por ejemplo «70%») en los partidos elegidos arriba (últimos 5, 10 o
  temporada; casa y fuera o "A en casa · B fuera"; esta competición o todas), la media de los dos
  equipos. Al pulsarlo se añade al boleto y al pulsarlo otra vez se quita (en un mismo partido solo
  cabe una opción de cada mercado y línea).
  - **Cómo se calcula.** El resultado y los goles salen de los goles que se esperan de cada equipo
    y de la probabilidad de cada marcador (distribución de Poisson). Los goles esperados son en tres
    cuartas partes la **fuerza de cada equipo** en la competición durante el último año, teniendo en
    cuenta contra quién jugó (los partidos más recientes pesan más; a un recién ascendido se le supone
    de entrada algo más flojo), y en una cuarta parte sus 10 últimos partidos. En las
    copas nacionales, si los dos equipos juegan la misma liga, su fuerza se mide en esa liga; en las
    supercopas no hay ventaja de campo. Córners (también los de la 1ª parte y quién saca más),
    amarillas, faltas, tiros a puerta y penaltis se calculan igual: la fuerza de cada equipo en esa
    estadística (lo que hace y lo que concede, teniendo en cuenta contra quién jugó, con los partidos
    recientes pesando más) y la binomial negativa, que es como Poisson pero con la variación de un
    partido a otro que tienen de verdad estos números. Probado con unos 10.800 partidos ya jugados de
    8 ligas, cada uno con los datos de antes del partido: acierta más que contar en cuántos de los 10
    últimos partidos pasó. Las cuotas se calculan siempre con los mismos datos (en las ligas, esa
    liga; en las copas, todas las competiciones de los dos equipos), así que no cambian con los botones. La **cuota justa** es
    1 entre la probabilidad; la **cuota aproximada** que se enseña le quita un 6%, el margen típico de
    una casa. Comparadas con las cuotas de DraftKings (las que da ESPN) en 105 partidos, la
    probabilidad del resultado se queda a unos 4 puntos de media y la de más/menos de 2,5 goles, a
    unos 4 también.
  - **Jugadores.** Su porcentaje es lo que hizo en sus últimos partidos jugados elegidos arriba. La cuota,
    por minuto jugado: lo que hace en sus últimos 15 partidos jugados esta temporada,
    suavizado con lo normal en su posición; la probabilidad es la media de las de sus 6 últimos
    partidos, cada una con los minutos que jugó (unos días juega 90 y otros 20), y en goles,
    asistencias y tiros se ajusta con lo que concede el rival. Se calcula suponiendo que juega (en las
    casas, si el jugador no juega, la apuesta normalmente se anula). Probado con unos 21.000 partidos
    de jugadores ya jugados, cada uno con los datos de antes del partido: acierta más que contar en
    cuántos partidos lo hizo, y las probabilidades salen como luego pasan.
  - **Boleto.** **Combinada** (hay que acertarlas todas: las cuotas se multiplican; enseña la cuota
    total, lo que se cobra y el beneficio, y avisa si hay
    varias apuestas del mismo partido) o **Múltiple** (cada apuesta por separado con el mismo importe:
    total apostado, lo que se cobra si se aciertan todas y cuántas hay que acertar para no perder
    dinero). En cada apuesta se puede escribir la cuota real de la casa: entonces se usa esa y, si paga
    más que la justa, se marca que tiene valor. El boleto se guarda en el navegador; en el móvil, una
    barra abajo lleva al boleto.
- **Directo** (`#directo`, botón rojo de arriba): los partidos de cada día de todas las competiciones,
  de las de un país o de una sola (se elige en la fila de países y competiciones), con marcador y
  minuto. Se cambia de día con las flechas, la tira de días o el **calendario**, que enseña el mes
  entero con el número de partidos de cada día. Cada partido lleva a la derecha un botón **Analizar** que abre ese
  partido en Analizar. Al pulsar un partido se ven sus estadísticas (goles,
  posesión, tiros, tiros a puerta, córners, faltas, tarjetas, fueras de juego y paradas) del partido
  entero, de la 1ª o de la 2ª parte, y sus goles y tarjetas. Se consulta ESPN al momento desde el
  navegador y, mientras hay partidos en juego, se actualiza sola cada 30 segundos.
- La web se abre en **modo oscuro**; el botón del sol/luna, junto a "Directo", cambia a modo claro y
  el navegador lo recuerda.
- **Clasificación** (`#clasificacion`): la oficial de ESPN, con las zonas (Champions, descenso…) y las
  sanciones de puntos; en las competiciones europeas, la fase liga y las eliminatorias. Las copas no
  tienen esta sección.
- **Calendario** (`#calendario`): todos los partidos de la temporada, jugados y pendientes, por jornadas
  (ligas y fase liga europea) o por rondas (copas y eliminatorias). Se abre en la próxima jornada; con
  las flechas o el abanico de números se elige cualquier otra. Los cruces aún sin rival salen como
  «Por decidir» y se rellenan solos cuando ESPN los publica; las rondas sin partidos muestran las fechas
  que da ESPN si son concretas. En las eliminatorias a doble partido se indica la ida y el global. En las
  copas se pueden ver también los resultados de las ediciones anteriores.
- **Equipos** (`#equipo`): medias y puesto en la competición, estadística frente a la media de la
  competición, lista de partidos, todos los jugadores con su ficha, la tabla de la plantilla (plegada) y
  "también juega en" para saltar a sus otras competiciones.
- **Jugadores** (`#jugadores`): ranking por goles, asistencias, tiros, tiros a puerta, faltas,
  amarillas o minutos; al pulsar un nombre se abre la ficha del jugador.

`directo.html` solo redirige a la sección Directo (era la página de directo anterior, independiente).

### Jugadores

La plantilla de cada equipo es la oficial de ESPN (dorsal, posición y fecha de nacimiento), agrupada en
porteros, defensas, centrocampistas y delanteros. Cada jugador se dibuja como su camiseta vista por
detrás, con los colores del equipo, su apellido y su dorsal. Al pulsar un jugador se abre debajo su
ficha: partidos, minutos, goles, asistencias, tiros a puerta y tarjetas de la temporada, y cada
estadística en **Porcentajes** («Más de X») o en **Gráfica** partido a partido, de los últimos 5 o 10
partidos o de toda la temporada.

### Jornadas del calendario

ESPN no publica el número de jornada, así que `update-data.cjs` lo calcula con las fechas: en una liga
cada equipo juega una vez por jornada. La fecha central de cada jornada sale de los partidos de los
equipos; cada partido va a la jornada de su fecha, y los aplazados o adelantados, a la única jornada a la
que les faltan esos dos equipos (si hay varias posibles, se usa que cada pareja se enfrenta una vez en
cada vuelta, cuando la liga lo cumple, y si no, la que queda claramente más cerca en el tiempo). Si el
resultado no cuadra (cada jornada con todos sus partidos y cada equipo una vez), no se numera: la web
agrupa por semanas. Comprobado con aplazamientos reales (Valencia-Real Madrid y Barcelona-Osasuna de
2024/25 en las jornadas 12 y 27; Everton-Liverpool de 2024/25 en la 15) y con las tres últimas
temporadas de todas las ligas.

Cuando ESPN aún no ha fijado la hora de un partido, pone todos los de la jornada el mismo día a la misma
hora; la web lo muestra como «día y hora por confirmar».

### Datos por partes

Goles y tarjetas por parte salen de los minutos de cada gol y tarjeta. Córners, faltas y tiros
por parte salen de las jugadas de ESPN, que solo están completas en la temporada actual. Se guardan únicamente
cuando la suma de las jugadas coincide con el total oficial del partido. Cuando falta el dato, la web
lo dice y cuenta solo los partidos que lo tienen.

## Estructura

```
index.html       portada (elegir deporte) y web de fútbol (selector de país y competición, Analizar,
                 Apuestas, Clasificación, Calendario, Equipos, Jugadores y Directo)
web.css, web.js  estilos (de las dos webs) y lógica de la de fútbol (lee data/)
nba.html, nba.js web de baloncesto (NBA); lee data/nba.json y data/nba-players.json
update-nba.cjs   descarga diaria de la NBA → data/nba.json y data/nba-players.json
directo.html     redirige a la sección Directo
update-data.cjs  descarga diaria de ESPN → data/
data/            index.json (catálogo de competiciones y equipos), <competición>.json (partidos,
                 clasificación, próximos partidos y calendario de la temporada),
                 <competición>-players.json (jugadores y plantillas)
```

## Datos diarios

La tarea de GitHub Actions `.github/workflows/update-data.yml` ejecuta cada día
`node update-data.cjs`, que actualiza `data/`. Es incremental: pide cada competición por año
natural (una petición por año) y solo descarga los detalles de los partidos nuevos (unos segundos).
Después ejecuta `node update-nba.cjs` (la NBA: esta temporada y la anterior, con las
estadísticas de cada partido y de cada jugador; también incremental). Corre dos veces al día
(05:10 y 08:40 UTC) para recoger los partidos de la NBA que acaban de madrugada.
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
