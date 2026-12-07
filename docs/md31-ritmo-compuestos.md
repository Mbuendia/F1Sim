# MD31 — Ritmo de los compuestos en el plan

Antes, en el banco de ES12, una carrera con el coche solo podía quedar hasta 4,4 s lejos de lo que preveía el plan (Mónaco, alternativa 2, con una tanda de 46 vueltas de duro). Por eso MD29.3 se había aflojado a 5 s. MD31 lo vuelve a dejar en 3 s.

## Causa

- **Lo que no era la causa:**
  - Con neumáticos nuevos el motor da la misma diferencia en todos los coches: el duro va 1,0 s más lento que el blando y 0,5 s más que el medio.
  - La temperatura del neumático se queda fija en 105 °C, así que no influye.
  - En tandas sueltas, el modelo lineal se equivoca en la diferencia entre compuestos 0,063 s por vuelta como mucho.
- **La causa real:** en el motor, lo que se pierde por desgaste crece cada vez más rápido. El agarre según la vida que le queda al neumático va por tramos. El plan, en cambio, usaba una recta: una fase plana y luego una degradación fija por vuelta. Con eso se quedaba corto al final de las tandas largas. En las 46 vueltas de duro de Mónaco el error se acumulaba hasta +4,4 s.

## Cambio

- **Plan y banco:** usan la curva de vuelta real que se midió para cada compuesto, en lugar de la recta.
  - La curva sale de `tyreCurveLaps.json` y se guarda como `src/data/tyreShapes.json`: segundos por encima de la mejor vuelta en cada edad, hasta la caída.
  - La genera `node scripts/build-tyre-curves.mjs --shapes`.
- **Desgaste del piloto:** la curva se lee en edad × desgaste del piloto (`shapeScale`), el mismo factor de MD29. Con factor 1 da exactamente la curva medida.
- **Solo donde se pide:** solo `withDriverWear` (la pantalla del plan) y `benchCurves` (el banco) añaden la forma a las curvas. `TYRE_CURVES` no la lleva, así que los rivales y la carrera siguen con la fase plana y la recta. El motor no cambia (MD29.5).
- **Mediciones repetidas** con el modelo nuevo:
  - la tabla de tráfico en paradas (`src/data/stopTraffic.ts`, `docs/md29-paradas.json`);
  - el banco de ES12 (`docs/es12-banco.json`).
- **Prueba nueva:** `scripts/md31-compounds.mjs` mide, con el coche solo, la diferencia real de ritmo entre compuestos de cinco coches (P1, P5, P10, P15, P20) en los cuatro circuitos. El resultado está en `docs/md31-compuestos.json`.

## Antes y después

**Coche solo en el banco de ES12** (real menos previsto, en segundos; estrategias 1 a 4):

| Circuito | Antes | Después |
|---|---|---|
| Mónaco | +0,4 / +4,4 / +0,6 / −1,9 | −1,5 / −1,6 / −3,0 / −2,4 |
| Monza | +1,3 / +2,6 / −0,4 / 0,0 | +1,5 / +1,2 / +1,4 / +2,8 |
| Silverstone | +0,3 / +0,4 / +0,8 / +0,8 | +0,2 / +0,3 / +1,0 / +1,0 |
| Barcelona | −2,2 / −2,2 / −1,8 / −2,6 | −2,1 / −2,1 / −1,5 / −2,1 |

Las 16 quedan a 3 s o menos. El peor caso pasa de 4,4 s a 2,97 s (Mónaco 3).

**Diferencia de ritmo entre compuestos** (el peor error de los cinco coches frente a lo medido en el motor, en s por vuelta; el límite es 0,1):

| Circuito | Recta (antes) | Curva medida (después) |
|---|---|---|
| Mónaco | 0,063 | 0,022 |
| Monza | 0,059 | 0,019 |
| Silverstone | 0,042 | 0,021 |
| Barcelona | 0,042 | 0,032 |

**ES12.3 con la parrilla** (mediana por parejas de la óptima frente a cada alternativa, en segundos; negativo quiere decir que gana la óptima):

| Circuito | Antes | Después |
|---|---|---|
| Mónaco | +4,5 / −7,5 / +0,4 | −8,7 / −8,3 / −14,7 |
| Monza | −3,8 / −2,6 / −4,7 | −2,0 / −5,0 / −3,8 |
| Silverstone | −0,9 / −1,9 / +5,5 | −0,9 / −1,9 / +5,5 |
| Barcelona | +1,6 / −1,9 / −0,3 | +1,6 / −3,1 / +0,1 |

El peor valor sigue en +5,5 s (Silverstone 4). En Mónaco la óptima pasa a ganar a las tres alternativas.

## Lo que queda

- **Consumo de combustible:** en Mónaco el motor gasta unos 1,16 kg por vuelta y el plan supone 1,65.
  - Afecta igual a todas las estrategias, así que no cambia cuál es mejor. Sí puede explicar parte del desfase constante en el tiempo total.
  - No entra en MD31.
