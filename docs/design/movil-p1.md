# Móvil, Prioridad 1: coherencia de datos (causas, 26/12/2026)

Estado: hecha y comprobada el 27/12/2026 en la rama `arreglo/movil-p0`, encima de main con el arreglo del iPhone (caa4644). El usuario aprobó la prueba (`tests/modules/movil-p1.mjs`) ese día.

| Fallo | Causa | ¿Reproducido? |
|---|---|---|
| «Carrera 1 de 24» en 2023 | `SEASON_RACES` (24) fijo en `DevelopmentPanel.tsx:58,82`, `CarWorkshop.tsx:74`, `CarPartsPanel.tsx:68`, `HomeScreen.tsx:1357`, `SponsorsPanel` (fijo por temporada) y `App.tsx:2853` (finanzas). Lo correcto ya existe: `seasonRounds(season)` | En el código |
| «Constructores —» y P7 | `App.tsx:506`: sin clasificación, `constructorsPosition` devuelve 7 de relleno y Desarrollo lo enseña | En el código |
| «Guardado hace 10 s» tras guardar | `savedAt` (`App.tsx:564`) solo cambia con los cambios de la partida; `saveGameNow` no lo toca | Sí: «hace 9 s» justo después de Guardar |
| Patrocinio | Los dos contratos de salida pagan igual (`startSponsors`) y el rótulo «El que más paga» va siempre al primero. `sponsors-pw5` exige un rótulo y que las ofertas nuevas queden en el tercer sitio | En el código |
| Tiempos de FP1 idénticos | En 2026 salen 20 tiempos distintos. Lo idéntico es la columna de vueltas (22 para todos: `LAPS_PER_SESSION`). En 2023 también salen 20 distintos | No |
| «Sin tiempo» sin motivo | La única causa del motor son vueltas borradas por límites de pista; el resumen lo dice, `QualifyingResults.tsx:25` no | En el código |
| Huecos no monótonos | Cada hueco al líder se mide en el último punto común con él, así que dos coches seguidos se miden en momentos distintos (`startAndResult.ts`, `gapSec`) | Sí: 15 de 1.091 muestras en una carrera, hasta 0,5 s |
| Batería 100 y 99 | El texto de la propuesta se escribe una vez por vuelta (`race/wall.ts`, `proposePace`) y el indicador va en directo | Sí: 169 de 314 lecturas distintas, por ejemplo texto 0 e indicador 10 |
| Compañero como rival | `Wall.ts:160` y `WallPanel` («rivalTyres») no miran si el vecino es del mismo equipo | En el código |
| P7 con líder delante y último detrás | Antes de la salida nadie tiene vecinos (`aheadInfo` y `behindInfo` vacíos) y `BottomTelemetryDock` lo lee como «líder» y «último» | Sí, en el motor: P7 sin nadie delante ni detrás |
| Verde antes de la salida | `raceFlagState` vale «green» también parado (`App.tsx:3019`) | Sí, en el motor |
| Tira al 99 % antes de salir | En la parrilla el avance es negativo (−0,001) y `lapStripDots` lo pasa a 0,999 | Sí, en el motor |
| Saldo tres veces | Cabecera, franja de la sede (`HomeScreen.tsx`, `sedeBalance`) y `FinancePanel`. `hub-t43` fija que `HubHeader` enseñe el saldo que recibe: se filtra antes de dárselo | En el código |
| «0 MB» | Sale de `navigator.storage.estimate()` (`offline/persist.ts:32`); en Chrome da 7 a 33 MB; con 0 o menos de medio mega el redondeo enseña «0 MB» | En el código |

## Qué se ha hecho

| Punto | Arreglo | Comprobado |
|---|---|---|
| Rondas | `seasonRounds(season)` en Desarrollo, Piezas, Patrocinio, finanzas y el botón de correr; el número de carrera sale del calendario sin las rondas saltadas (`racedRounds`, `raceNumberAt`) | 402 px, 2023: «Carrera 1 de 22»; fijo de patrocinio 22,7 M en 2023 y 24,7 M en 2026 |
| Constructores | `standingText` (`src/utils/standing.ts`): «Sin carreras» en la cabecera, el Inicio y Desarrollo. El túnel sigue calculándose con el puesto de en medio | 402 px |
| Saldo | Fuera de la cabecera en «Sede y dinero» (`kpisFor`) y fuera de la franja en la pestaña Dinero | 402 px, una vez en cada pestaña |
| Guardado | `saveGameNow` pone la hora; menos de 3 s es «ahora mismo» | 402 px: de «hace 19 s» a «ahora mismo» |
| «0 MB» | Nunca se enseña; si el navegador da 0, se dice. La cifra se vuelve a leer cada 4 s, porque solo se leía al abrir Ajustes y no se movía al descargar | 402 px, con el dato a 0 y luego a 12 MB |
| Patrocinio | Partida nueva: 1,2 / 0,9 / 0,9 del pago medio (la suma no cambia). El rótulo es de quien paga más él solo. Las partidas guardadas conservan sus contratos | 402 px: 0,6 / 0,4 / 0,4 M |
| Libres | Vueltas de los rivales según su programa (`PRACTICE.RIVAL_LAPS`), solo en la tabla: el desgaste de piezas va por sesión, como antes | 402 px: 20 tiempos distintos y de 17 a 27 vueltas |
| «Sin tiempo» | «vueltas anuladas por límites de pista», la única causa del motor | Cabe a 402 px (texto puesto a mano en una fila: en esa clasificación marcaron todos) |
| Huecos | «Hueco al líder» en la cabecera de la tabla; en pantalla nunca baja de un puesto al siguiente (el motor no se toca) | 402 px y prueba |
| Batería | El motivo de la propuesta se reescribe en cada paso con la batería del indicador | Motor: 0 de 459 lecturas distintas (antes, 169 de 314) |
| Compañero | Ni ataque, ni defensa, ni aviso de undercut con tu otro coche; el panel dice que es tu compañero | Prueba |
| Líder y último | Solo P1 y el último; antes de la salida, «Sin huecos hasta la salida» | 402 px |
| Bandera y tira | `raceChip`: PARRILLA, FORMACIÓN, SEMÁFORO, VERDE al apagarse y FINAL; una bandera de verdad manda siempre. La tira empieza en 0 % | 402 px, orden completo de la salida |

La carrera no cambia: con la misma semilla, una carrera completa de Baréin (57 vueltas) deja el mismo estado de los coches con el motor de antes (caa4644) y el de ahora, en tres modos: sin tocar nada, con los dos coches en «Estratega» y aceptando todas las propuestas de ritmo (104). Los tres modos dan resultados distintos entre sí, así que la comparación los ejercita (`scratch/movil/p1-igual2.mjs`; la copia vieja se saca con `git archive caa4644 src`). Lo que cambia es qué te propone el muro.

Memoria en el iPhone imitado (`npm run iphone:memoria`, Mónaco): 1.021 MB en el peor momento; el aviso salta a partir de 1.500.

Suite completa: 10.267 comprobaciones bien y 11 fallos: las diez huellas de abajo y `mundo-mc1`, que la suite corta a los 240 s; pasado sin límite da 20 de 20 (709 s).

**Huella del motor:** el usuario autorizó el 27/12/2026 («Sí, actualízalas») cambiar solo la huella en `ambiente-av2`, `clouds-nb1`, `cortinillas-av7`, `fuegos-av6`, `motor-av1`, `muro-av5`, `musica-av3`, `previa-gp5` (89ac6626… → 618e2993…), `plan-gp4` y `practice-gp3` (1d5e4307… → aa33b9f8…). Las diez pasan enteras. `choques-av8` (PR 60) lleva también la vieja: al juntar las dos ramas habrá que cambiarla.

**Visto de paso, sin tocar:** al dejar la pantalla del plan antes de que el coche 3D termine de prepararse salta un error en la consola (`PlanCar3D.tsx`: desde c56743d se suelta la tarjeta con `compileAsync` a medias). No se ve en pantalla.

Guiones: `scratch/movil/p1-finde.mjs` (con `LOCAL=1`), `p1-libres.mjs`, `p1-huecos.mjs`, `p1-igual2.mjs`, `g1-carrera.mjs` (con 2023 o sin él), `g3-salida.mjs`, `g4-ajustes.mjs`, `g5-sintiempo.mjs`.
