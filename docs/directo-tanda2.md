# Sprint 22, tanda 2: accidentes que se ven (DC5) y repetición en una ventana (DC6)

Contratos aprobados el 01/01/2027 («Sí, apruébalas»), con cuatro puntos: de fábrica «Más»; tus coches tienen el mismo riesgo que los
demás; un trompo tuyo del que sigues también para la carrera; y permiso para cambiar las pruebas acordadas que se citan al final.
Maqueta: `docs/design/directo-tanda2/`. Pruebas: `accidentes-dc5`, `accidentes-carrera-dc5`, `accidentes-muchos-dc5`, `accidentes-formas-dc5`
(y -2, -3), `accidentes-trompo-dc5`, `humo-dc5`, `repeticion-dc6` y `repeticion-planos-dc6` (y -2, -3).

## DC5 · Accidentes que se ven

- **Por qué no se veían:** el sorteo se hacía cuando el líder cruzaba la meta y dos de cada tres caían en esa recta. Ahora el sorteo de cada
  vuelta es el mismo, pero el error espera a que el coche llegue a una curva o a su frenada (`Bends.ts`, `Accidents.ts`).
- **El ajuste** (`f1sim.accidentes`, en Ajustes): «Realistas», los de siempre; «Más», de fábrica, 1 accidente y 2 sustos de media; «Muchos», 2
  y 4. La media es la misma en 5 vueltas que en un Gran Premio entero. Va en la partida guardada; una de antes de este cambio sigue como
  «Realistas», y en una sala manda el del anfitrión. El plan de carrera avisa con «Más» y «Muchos».
- **Formas nuevas** (`crashWays.ts`): golpe de morro y trasera que se va; y el trompo entero del que se sigue, que pierde entre 4 y 12 s.
- **Humo** (`smokeLayer.ts`): sale detrás del coche desde que falla el motor hasta que la grúa se lo lleva. Caja, electricidad o hidráulica, poco;
  sin combustible, nada.
- Los accidentes que provoca una avería (uno cada once Grandes Premios) pasan donde falla el coche, también en una recta: T3.1 no deja retrasarlos.
- Con Safety Car el motor anula las salidas de pista, así que entonces no hay repeticiones de ellas. No es un fallo.

## DC6 · La repetición

- `Replay.ts` graba los últimos segundos de todos los coches y lleva la cola; `replayCamera.ts` elige dónde se pone el operador;
  `replayLayer.ts` prepara y pinta; `ReplayScreen.tsx` pone el marco, el rótulo y los botones.
- **Un rival:** ventana abajo a la derecha, sin parar la carrera. **Tu coche:** la carrera se para, la repetición ocupa la pista y quedan «Ver otra
  vez» y «Seguir la carrera»; el muro sigue a mano para cambiar la estrategia. En una sala con invitados, tu coche también va en la ventana.
- Sustituye a la toma a pantalla completa de AV8. El ajuste «Toma de los accidentes» pasa a llamarse «Repeticiones» y conserva lo que hubiera
  elegido cada uno.
- **El operador** se pone enfrente del golpe, donde el coche no le pase por encima ni haya nada delante. Hasta que lo ve, la imagen va detrás del
  coche: en los urbanos las casas lo tapaban al principio.

### Medido en el juego

| Pantalla | No tapa el minimapa ni los botones | Nada la tapa | Ventana |
|---|---|---|---|
| 320 × 640 | sí | sí | 164 × 103 |
| 402 × 874 | sí | sí | 200 × 125 |
| 874 × 402 | sí | sí | no se ve: el juego pide «Gira el móvil» y tapa la carrera entera |
| 1440 × 900 | sí | sí | 384 × 216 |

- Fotogramas de la carrera con la ventana abierta, en ordenador: **97 %** (58,2 por segundo; sin ella, 60). En la emulación del móvil, 59,5.
- Parón más largo al abrir la ventana: **45 ms**. Con ella ya abierta se ha visto alguno suelto de 47 a 54 ms.
- Al salir el Safety Car hay un parón de unos 240 ms. Ya estaba: pasa igual con las repeticiones apagadas.
- Memoria en el iPhone simulado, con la ventana de la repetición abierta: **845 MB** (Mónaco).
- Memoria en el iPhone simulado, del menú al podio, con un accidente y una avería con humo: **849 MB**.
- Peso comprimido: la repetición, 6,8 KB en dos trozos propios; el humo, 2,7 KB; el paquete principal, 85 KB, justo en su límite.

### Trampas

- Una niebla nueva (`THREE.Fog`) en cada fotograma obliga a three.js a repasar todos los materiales. Se reutiliza siempre la misma.
- La primera vez que se ve un coche de cerca se suben sus texturas y se para la imagen. `warmUp` lo hace antes, repartido.
- `renderer.compile` no apunta la versión del material, y al pintar lo vuelve a preparar: hay que ponerla a mano (`warmSteps`).
- Para saber si algo tapa, la línea de la vista se corta con los lados de cada cosa (`blocks`, en `crashSite.ts`). Con pasos de 80 cm se colaba el
  cartel de los metros de frenada, que tiene 10 cm de grosor, y en Monza tapaba el coche media repetición.
- Las piezas que comparten los choques y la repetición (`CrashLayer.kit`) se piden a la capa ya cargada. Importarlas las metería en otro trozo.

## Pruebas acordadas que han cambiado, con permiso

- `choques-av8`, punto 5: la toma pasa a ser la ventana, y el nombre del ajuste.
- La huella del motor en once: `ambiente-av2`, `choques-av8`, `clouds-nb1`, `cortinillas-av7`, `fuegos-av6`, `motor-av1`, `muro-av5`, `musica-av3`,
  `plan-gp4`, `practice-gp3` y `previa-gp5`.
- `race-split-pf5` y `track-temp-vs3`, solo Mónaco: su trompo calado cambia de sitio. Comparada con el motor de antes, la carrera es idéntica hasta
  el segundo 1.984, que es cuando ocurría. Monza y Spa no cambian.
