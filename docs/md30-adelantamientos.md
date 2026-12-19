# MD30 — Adelantamientos con la diferencia real entre neumáticos

Sprint 17 · 05/12/2026 · contrato `overtake-md30` · medidas en `docs/md30-adelantamientos.json` (`node scripts/md30-overtakes.mjs`)

## Causa

El adelantamiento estaba calibrado para diferencias de ritmo de más de 2 s por vuelta entre compuestos. Con las reales de MD25, el blando nuevo le saca un 3–4 % al duro gastado, y entre coches de una misma carrera la diferencia suele quedarse por debajo del 0,4 %. Con una ventaja mínima del 1,2 % por zona (y un 30 % más si el de delante cubre el interior), casi nadie llegaba al umbral. En las remontadas del banco, Barcelona pasó de 15 adelantamientos a 0 y Monza de 7 a 4.

Al medir carreras completas salieron dos cosas más:

- **Intercambios repetidos.** Un coche que iba atacando a otro y al que pasaba un tercero conservaba la maniobra en paralelo contra ese tercero y le devolvía el paso en el acto, aunque fuera más lento. En una carrera de Baréin, dos coches se pasaron 15 veces en la última vuelta. Esos pasos inflaban el recuento, sobre todo en Monza.
- **Monza es un circuito de trenes.** Los coches van a menos de 1 s del de delante el 70 % del tiempo, con ventajas de ritmo de décimas, y el atacante se aparta de la estela al empezar la recta, así que pierde el rebufo. Se probó a dejarlo en la estela hasta los 8 m: rompía cuatro tests de R50 que no se pueden cambiar y apenas subía Monza en carrera, así que se descartó.

## Cambio

- **Umbral** (`RaceSimulation.OVERTAKE`): ventaja mínima del 1,2 % al 0,4 %; la aproximación (DRS y rebufo) cuenta el doble por km/h (0,001 por km/h) con un tope del 0,35 %, por debajo de la ventaja mínima para que dos coches iguales no se pasen solo con las ayudas. La defensa sigue en ×1,3.
- **Zonas** (`OvertakingZones.ZONES`): la dificultad crece con exponente 1,65 a partir de 1.600 m equivalentes (antes, lineal desde 1.350) y con tope 7 (antes, 5). Las zonas buenas piden muy poco y las malas mucho: en Mónaco hace falta un 2,8 % de ventaja, y un 3,6 % con el interior cubierto, frente a un 0,4 % en la recta principal de Monza; por eso Mónaco sigue casi cerrado. La calidad de la zona sigue usando 1.350 m, sin cambios.
- **Suelo de la habilidad de adelantamiento** (`DriverDevelopment.EFFECT.MIN_OVERTAKE_ADVANTAGE`): del 0,4 % al 0,36 %, para que los puntos de adelantamiento del modo carrera sigan bajando la ventaja necesaria (R45) sin bajar del tope de las ayudas. Sin puntos, como en las carreras medidas, no cambia nada.
- **Fallo corregido** (`carStep.ts`): la maniobra en paralelo solo se mantiene contra el coche al que se lanzó (`attackTargetId`).

Cómo se cuenta, igual que las estadísticas: solo con bandera verde, desde la segunda vuelta, con los dos coches en pista. No cuenta el paso al coche que está en su vuelta de salida de boxes ni al que va con una avería (más de un 15 % más lento). Carreras con los 20 coches de la IA, paso de 0,05 s, semillas 11, 23, 37 y 51.

## Antes y después

Adelantamientos en verde por carrera (mediana de 4 semillas; entre paréntesis, cada semilla). «Antes» es el motor de MD29 contado igual, con los intercambios repetidos incluidos.

| Circuito | Antes | Después | Rango del contrato | F1 real |
|---|---|---|---|---|
| Mónaco | 0 (0, 0, 0, 0) | 0 (0, 0, 0, 0) | 0–5 | 4 en 2024 y en 2025 |
| Barcelona | 36,5 (15, 60, 53, 20) | 37 (21, 55, 44, 30) | 25–60 | grupo de muchos adelantamientos |
| Monza | 10 (9, 11, 6, 11) | 20 (20, 28, 20, 19) | 20–45 | 31 en 2024 |
| Baréin | 50 (33, 20, 67, 70) | 46,5 (29, 25, 70, 64) | 30–70 | grupo de muchos adelantamientos |

**Con la salida de GP6 (18/12/2026, autorizado por el usuario: «Sí a todo»).** La salida ya depende de cada coche
(reacción, tracción, prudente, normal o agresiva, y toques en la curva 1), así que se volvió a medir. Los
adelantamientos en verde siguen en rango: Mónaco 0 (0, 0, 0, 0), Barcelona 37,5 (23, 39, 65, 36), Monza 27,5
(27, 35, 26, 28) y Baréin 60 (51, 45, 69, 99). Lo nuevo son los pasos de la primera vuelta, que no cuentan en el
recuento: antes nadie se pasaba al salir y ahora sí (mediana de pasos en la vuelta 1: Mónaco 8,5, Barcelona 19,5,
Baréin 38,5 y Monza 48; cuentan también los que se devuelven en la misma vuelta).

Remontadas del banco (8 coches, los 4 de delante con duro gastado; una carrera de 3 vueltas):

| Remontada | Antes | Después | Límite |
|---|---|---|---|
| Barcelona | 0 | 1 | ≥1 |
| Mónaco | 0 | 0 | ≤2 |
| Monza | 4 | 3 | ≥3 (antes ≥6) |
| Baréin | 10 | 4 | ≥4 (antes ≥6) |

La remontada es una sola carrera con una semilla y responde de forma caótica: cambios mínimos de umbral movían Monza de 4 a 83. Los ajustes que daban Monza ≥6 en la remontada dejaban Monza en 5–6 adelantamientos por carrera completa, muy lejos de la realidad. Por eso el usuario autorizó el 05/12/2026 («Haz la A») bajar esos dos límites y calibrar con las carreras completas.

Los duelos de R50 no cambian (1070 de 1070 en `overtake-zones-r50`).

Con el motor nuevo se volvieron a medir la tabla de lo que se pierde en tráfico en cada parada (`src/data/stopTraffic.ts`, `docs/md29-paradas.json`) y el banco de ES12 (`docs/es12-banco.json`). Cambian las cifras de algunos circuitos (Mónaco de 17,2 a 20,4 s por parada; Barcelona y Baréin a 0), pero ES12 y MD29 siguen cumpliendo todos sus tests (5 de 5 y 6 de 6).

Fuentes de la F1 real: GPFans (Monza 2024), GPBlog (Mónaco 2024) y F1Technical (adelantamientos por circuito en 2025).

## Lo que queda

Monza queda justo en el límite inferior (20 frente a 31 en la F1 real). Subirlo pide que el atacante conserve el rebufo hasta el final de la recta, que es un cambio de comportamiento y no de calibración.
