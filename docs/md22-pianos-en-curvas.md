# MD22 — Pianos en las curvas, no en las rectas

*Sprint 17 · 30/11/2026*

## Decisión

El 30/11/2026 el usuario elige la opción A («Sí, adelante»): los pianos se calculan con la forma real de cada curva en
los 23 circuitos.

El origen es lo que dijo el 19/11/2026: «Normalmente los pianos tienen que estar en curva».

## Qué había

En 21 circuitos los pianos salían de unos «centros de curva» aproximados, marcados a mano. En cada centro se ponía un
tramo a los dos lados de la pista, sin mirar la curva. Muchos caían en las rectas, como en la recta antes de la
primera chicane de Monza. En otras curvas no había ninguno, como en Luffield, en Silverstone.

Barcelona y Mónaco tenían los suyos puestos a mano.

## Qué hay

- **Las curvas** (`src/utils/cornerKerbs.ts`):
  - salen del trazado del juego midiendo cuánto gira la pista en cada punto;
  - la medida se suaviza para quitar las ondulaciones pequeñas;
  - una curva es un tramo con radio por debajo de 250 m que gira al menos 20°;
  - dos tramos del mismo sentido separados por menos de 15 m cuentan como la misma curva.

  En los 23 circuitos salen 339 curvas, con 678 pianos.
- **En cada curva:**
  - un piano interior en el vértice (el punto más cerrado), por dentro. Mide entre 24 y 90 m, según el largo de la curva;
  - un piano exterior a la salida, por fuera, desde medio camino entre el vértice y el final de la curva. Sigue en la
    recta entre 15 y 60 m, como prolongación de esa salida, y es lo único que toca una recta.
- **Las chicanes** alternan solas, porque cada curva lleva sus pianos en su lado.
- **Los urbanos** llevan pianos planos, como antes.
- **Dónde está la regla:** `scripts/build-kerbs.mjs` la aplica y escribe los pianos:
  - los 21 circuitos del calendario los llevan en una tabla compacta (`src/data/cornerKerbTable.ts`, 7,5 KB) que lee
    `scenarioCalendar.ts`;
  - Barcelona y Mónaco los llevan en su escenario.

  Los tests de escenarios piden que cada escenario lleve sus pianos escritos, y así el juego no calcula nada.
- **Las excepciones a mano:** no ha hecho falta ninguna. En las capturas la regla acierta en las chicanes, las
  horquillas y las curvas largas.
- **El mapa 2D y la carrera 3D** usan los mismos pianos (`buildScenarioGeometry`).
- **Lo que no cambia:**
  - las escapatorias y las barreras;
  - la carrera, que no lee los pianos (son decorado);
  - la instalación sigue dentro de su límite (la tabla pesa 7,5 KB).

## Lo que dicen los tests (test MD22)

- **Ningún piano en una recta:** en los 23 circuitos, todos los pianos están en una curva. El interior no pisa más recta
  que su medio largo. El exterior pisa como mucho su prolongación (60 m más un margen de 15 m).
- **Cada curva clara tiene sus pianos:** son las 320 curvas con radio por debajo de 150 m que giran al menos 30°. Cada
  una tiene el interior en su vértice y el exterior en su salida.
- **El lado:** el interior va hacia donde gira la curva y el exterior al lado contrario, con el mismo convenio de lado
  que usa el dibujo. En las 85 chicanes los interiores alternan.
- **Los mismos en el mapa y en la carrera:**
  - los 21 del calendario usan la regla;
  - lo escrito en Barcelona y Mónaco coincide con ella;
  - la geometría sale de esos pianos, siempre igual;
  - siguen pasando los tests de escenarios, del kit, del escenario 3D y de la pista.
- **La carrera no cambia:** ningún archivo de la simulación lee los pianos. Una carrera sprint en Monza con la misma
  semilla da exactamente el mismo orden y los mismos tiempos.

## Probado en el juego

Usé la página de revisión con el lienzo de carrera real (`?revision=puente`), con los coches en cada curva, en el mapa
2D y con la cámara helicóptero, antes y después del cambio:

- **Monza, primera chicane:** la recta de llegada se queda sin pianos. En la chicane, el interior y el exterior alternan
  de lado.
- **Silverstone, Luffield:** antes no tenía pianos y ahora tiene el interior en el vértice y el exterior a la salida.
- **Mónaco, horquilla:** pianos planos en cada curva, por dentro y por fuera a la salida.
- **Las Vegas:** desaparecen los pianos que seguían las rectas a los dos lados y quedan los de las curvas.

## Capturas

`docs/md22/` contiene:

- de cada uno de los cuatro sitios, el mapa (`*-mapa-antes.png` y `*-mapa-despues.png`) y la carrera 3D
  (`*-3d-antes.png` y `*-3d-despues.png`);
- todo junto, con el antes a la izquierda (`comparativa.png`).
