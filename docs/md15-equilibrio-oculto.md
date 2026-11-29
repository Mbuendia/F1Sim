# MD15 — Equilibrio oculto

*Sprint 17 · 29/11/2026*

## Decisión

El 29/11/2026 el usuario aprueba el alcance y el contrato («Sí, adelante»). Al implementarlo, las cifras aprobadas no
cumplían dos cosas:

- el caso 4 del contrato: había rachas de 11 años como el coche más rápido y de 18 como el más lento, y el límite es 8;
- MD14.3: bajaba al 2,7 %, y su mínimo es el 3 %.

Ese mismo día el usuario elige la **opción A** («Opción A»): se mantienen las ayudas aprobadas, el pelotazo sube y se
añaden un cansancio de dinastía y un rescate. Solo cambian las cifras del caso 1 del contrato, con una nota fechada en
el test. El resto del contrato no cambia.

Nada de esto se ve en el juego: ninguna pantalla habla de equilibrio ni de pelotazos.

## Qué hay

- **Pelotazo según el puesto** (`jackpotChance`, `src/data/seasons.ts`): un coche del 5.º puesto para abajo puede ganar
  de golpe bastante ritmo para el año siguiente. Cuanto más abajo, más probable:
  - 7 % para el 5.º y el 6.º;
  - 9 % para el 7.º y el 8.º;
  - 12 % para el 9.º y el 10.º;
  - nada del 1.º al 4.º.
- **El de arriba se gasta**: el coche más rápido conserva el 80 % de su ventaja frente a la media, en vez del 85 % del
  resto.
- **Cansancio de dinastía**: desde su 4.º año seguido como el más rápido, ese coche conserva solo el 40 % de su ventaja.
- **Rescate**: desde su 4.º año seguido como el más lento, ese equipo da el pelotazo seguro.
- **Lo que se guarda**: los años seguidos arriba (`lead`) y abajo (`tail`) van dentro de la fuerza del año de cada
  equipo. Las partidas guardadas de antes no los tienen y empiezan a contar desde cero.
- **La junta del Desafío** (`seasonGoals`, `src/simulation/ChallengeBoard.ts`): con un coche entre los 3 peores
  (8.º, 9.º o 10.º), solo es obligatorio el objetivo de constructores; los otros dos quedan como deseables. Con otro
  coche, todo sigue igual: constructores y uno de los otros dos obligatorios.

Vale en el Desafío y en la carrera profesional, porque las dos usan el mismo coche de cada año. La junta más blanda es
solo del Desafío.

## Lo que dicen las simulaciones (test MD15)

200 partidas de 40 años cada una, desde el coche de 2025:

| | Racha más larga como el más rápido | Racha más larga como el más lento | Un equipo del 5.º para abajo entre los 3 primeros (MD14.3) |
|---|---|---|---|
| Antes de MD15 | 13 años | 20 años | 4,3 % |
| Cifras aprobadas al principio | 11 años | 18 años | 2,7 % |
| **Opción A (lo que queda)** | **7 años** | **4 años** | **4,7 %** |

Además, con la opción A:

- todos los equipos llegan alguna vez entre los 5 primeros en el 100 % de las partidas;
- el mejor coche de 2025 conserva de media el 79 % de su ventaja, frente al 85 % del segundo, y aun así sigue entre los
  3 primeros el 98 % de las veces;
- el 9.º y el 10.º dan el pelotazo más veces que el 5.º y el 6.º.

## Probado en el juego

Empecé un Desafío nuevo con el MonyGramo Haasta Luego, que en 2023 tiene el 10.º coche de la parrilla. Antes de llegar
a la sede salieron dos cartas de evento; elegí una en cada una.

- **La tarjeta de la junta** muestra un solo objetivo obligatorio: «Acabar 10.º o mejor en constructores», con la nota
  «Obligatorio · tu coche es el 10.º de la parrilla». «Instalar 2 mejoras en el coche» y «No pasar de 53,6 M de gasto»
  salen como «Deseable».
- **En el móvil** no hay desplazamiento horizontal.

## Capturas

`docs/md15/`: la tarjeta de la junta con el Haasta Luego, en escritorio (`junta-escritorio.png`) y en móvil
(`junta-movil.png`).
