# MD27 — El azar al preparar la carrera

Sprint 17. Alcance y contrato aprobados por el usuario el 04/12/2026 (opción A, «sigue con A»). Test: `tests/modules/seed-md27.mjs`.

## De dónde venía

En ES12 se vio que la misma carrera podía salir distinta (hasta ±25 s en el banco): `new RaceSimulation()` prepara la
carrera (reparto, retardo del semáforo…) antes de que haya semilla, con azar sin semilla. El banco lo evita rehaciendo la
preparación con la semilla (`seededPreparation`).

## Lo revisado

| Caso | Cómo queda | Por qué |
|---|---|---|
| Repetir una carrera en el juego | Ya iba con semilla | La aplicación enciende `seededPreparation` y fija la semilla antes de `setCircuit` (empezar desde inicio) o de `initRace` (reiniciar): la preparación se rehace con el flujo «inicio» de la semilla. |
| Partidas guardadas | Sin problema | El snapshot guarda el estado entero y los flujos de azar; cargar no vuelve a preparar. |
| Multijugador | Sin problema | Solo el anfitrión corre el motor; los invitados reciben su estado (`RoomFlow` no prepara con semilla, y no le hace falta). |
| Desafío | **Fallaba la parrilla** | La semilla de cada carrera sale de la de la partida, pero la clasificación se sorteaba con la hora del ordenador. |
| Herramientas (bancos, pruebas) | Sin cambio | Las que no encienden `seededPreparation` preparan con azar sin semilla al crear la simulación; el banco de ES12 la rehace con su semilla y el de ES5 anula a mano lo que pesa (la suerte del día de cada coche). |

## Lo arreglado

- **Clasificación**: `App.tsx` pasaba `Date.now() % 2147483647` a `runQualifying`. Ahora pasa `qualifyingSeed(raceSeed,
  formato)` (`src/simulation/Qualifying.ts`), que sale de la semilla de la carrera y del formato: la misma carrera (también
  la del Desafío) tiene la misma parrilla, y el sprint y el GP de un fin de semana, distinta.
- **Tirada del d20**: el evento llevaba `timestamp: Date.now()` y va en el snapshot, así que dos carreras iguales con una
  tirada activa no daban el mismo estado. Ahora lleva el reloj de la carrera (en MD26 ya se cambió su identificador y el del
  aviso de abandono).

## El azar de reserva sin semilla

Sin semilla, el motor sortea como siempre; son los dos únicos sitios de `src/simulation` con `Math.random()`:

- `src/simulation/Random.ts`: el flujo por defecto, `Math.random`, cuando no hay semilla (pruebas sin semilla).
- `src/simulation/race/teamOrders.ts`: la radio de equipo usa su flujo «team-radio» y, sin semilla, `Math.random`.

En el código de carrera (`RaceSimulation.ts` y `race/`) no queda ningún `Date.now()`. En el juego siempre hay semilla.
