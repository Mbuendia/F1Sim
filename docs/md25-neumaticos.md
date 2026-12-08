# MD25 — Neumáticos más realistas

*Sprint 17 · 03/12/2026 · contrato en `tests/modules/tyres-md25.mjs`*

## Qué cambia

- **Diferencia de ritmo entre compuestos** (`src/simulation/TireModel.ts`, `getCompoundProperties`): el blando pasa de
  ×1,025 a ×1,010 de velocidad (agarre ×1,05 → ×1,02) y el duro de ×0,980 a ×0,990 (agarre ×0,94 → ×0,975). Antes
  el blando sacaba al medio más de 1 s por vuelta; ahora, de 0,28 a 0,53 s según el circuito, y el medio al duro de
  0,26 a 0,65 s, como en la F1. La vida de cada compuesto no cambia.
- **Estrés de neumáticos de cada circuito** (`src/data/circuits.ts`, `tireStressLevel`): antes, «Media» en los 23 y
  sin uso en el motor. Ahora cada circuito tiene el suyo, según la clasificación pública de Pirelli, y el motor
  (`src/simulation/race/carStep.ts`) multiplica con él el desgaste del chasis: Baja ×0,8, Media ×1, Alta ×1,2 y
  Extrema ×1,4 (`TireModel.STRESS_WEAR`). En Baréin el medio cae en la vuelta 26 con «Baja», 21 con «Media» (lo de
  antes) y 18 con «Alta». La ficha del circuito enseña el valor que usa el motor.
- **Lo medido con las curvas, rehecho**: curvas de ES1 (`scripts/build-tyre-curves.mjs`), ganancias de salida de ES5
  (`scripts/build-start-gains.mjs`) y banco de ES12 (`scripts/strategy-bench.mjs`).

| Estrés | Circuitos |
|---|---|
| Baja | Monza, Mónaco, Bakú, Las Vegas, México |
| Media | Spielberg, Interlagos, Melbourne, Miami, Yeda, Singapur, Yas Marina, Hungría, Montreal |
| Alta | Barcelona, Silverstone, Spa, Suzuka, Zandvoort, Baréin, Shanghái, Austin |
| Extrema | Lusail |

## Lo que sale

Antes, la óptima era de tres paradas en 22 de los 23 circuitos. Ahora: 11 a una parada, 11 a dos y uno a tres
(Hungría, con la de dos paradas a 1,1 s).

| Circuito | Estrés | Blando-medio | Medio-duro | Caída B/M/D | Óptima | Paradas |
|---|---|---|---|---|---|---|
| Circuit de Barcelona-Catalunya | Alta | 0,43 s | 0,41 s | 13/22/39 | 2 paradas (medio → medio → duro, vueltas 22, 43) | 2 |
| Autodromo Nazionale Monza | Baja | 0,28 s | 0,30 s | 18/32/55 | 1 parada (blando → duro, vuelta 18) | 1 |
| Silverstone Circuit | Alta | 0,38 s | 0,41 s | 11/19/33 | 1 parada (medio → duro, vuelta 19) | 1 |
| Circuit de Spa-Francorchamps | Alta | 0,35 s | 0,55 s | 9/16/28 | 1 parada (medio → duro, vuelta 16) | 1 |
| Circuit de Monaco | Baja | 0,50 s | 0,50 s | 19/34/58 | 2 paradas (blando → medio → medio, vueltas 19, 49) | 2 |
| Red Bulla Ring | Media | 0,34 s | 0,28 s | 17/30/51 | 1 parada (medio → duro, vuelta 30) | 1 |
| Autódromo José Carlos Pace | Media | 0,35 s | 0,40 s | 16/28/48 | 1 parada (medio → duro, vuelta 28) | 1 |
| Suzuka International Racing Course | Alta | 0,35 s | 0,40 s | 11/19/32 | 2 paradas (blando → duro → medio, vueltas 11, 35) | 2 |
| Circuit Zandvoort | Alta | 0,37 s | 0,44 s | 13/23/40 | 2 paradas (medio → medio → duro, vueltas 23, 46) | 2 |
| Las Vegas Strip Circuit | Baja | 0,32 s | 0,49 s | 15/27/47 | 1 parada (medio → duro, vuelta 24) | 1 |
| Bahrain International Circuit | Alta | 0,49 s | 0,52 s | 10/18/31 | 2 paradas (medio → medio → duro, vueltas 18, 36) | 2 |
| Baku City Circuit | Baja | 0,49 s | 0,55 s | 14/25/42 | 2 paradas (blando → blando → medio, vueltas 14, 28) | 2 |
| Albert Park Circuit | Media | 0,31 s | 0,26 s | 14/25/43 | 1 parada (medio → duro, vuelta 25) | 1 |
| Miami International Autodrome | Media | 0,33 s | 0,46 s | 12/22/39 | 1 parada (medio → duro, vuelta 22) | 1 |
| Shanghai International Circuit | Alta | 0,48 s | 0,54 s | 10/18/30 | 2 paradas (medio → duro → medio, vueltas 18, 38) | 2 |
| Jeddah Corniche Circuit | Media | 0,40 s | 0,34 s | 12/22/38 | 1 parada (medio → duro, vuelta 22) | 1 |
| Marina Bay Street Circuit | Media | 0,53 s | 0,51 s | 12/22/37 | 2 paradas (medio → medio → duro, vueltas 20, 40) | 2 |
| Lusail International Circuit | Extrema | 0,39 s | 0,46 s | 10/18/31 | 2 paradas (medio → medio → duro, vueltas 17, 34) | 2 |
| Yas Marina Circuit | Media | 0,38 s | 0,46 s | 13/23/41 | 1 parada (medio → duro, vuelta 23) | 1 |
| Hungaroring | Media | 0,40 s | 0,53 s | 14/25/44 | 3 paradas (blando → blando → medio → medio, vueltas 14, 28, 49) | 3 |
| Autódromo Hermanos Rodríguez | Baja | 0,42 s | 0,43 s | 17/31/54 | 2 paradas (blando → medio → medio, vueltas 17, 44) | 2 |
| Circuit Gilles-Villeneuve | Media | 0,40 s | 0,40 s | 15/27/47 | 1 parada (medio → duro, vuelta 27) | 1 |
| Circuit of the Americas | Alta | 0,41 s | 0,65 s | 10/17/30 | 2 paradas (medio → medio → duro, vueltas 17, 34) | 2 |

## Tests acordados cambiados con autorización

- **MD25.2** (03/12/2026, «B, cambia el test»): un circuito que no sea «Extrema» puede quedar a 3 paradas si la de 2
  está a menos de 2 s (Hungría). Se probaron antes tres ajustes del modelo y todos sacaban otro circuito del margen.
- **ES9.1** (03/12/2026, «Si»): el rival de Barcelona para en la vuelta 17 (antes, 21); con estrés «Alta» el medio cae
  en la 22 y parar 5 vueltas después de la 21 ya no se puede.
- **ES4.3** (03/12/2026, «Si»): el caso de mucho riesgo es Baréin (antes, Las Vegas, que ahora va a una parada).
- **R27, PF5, VS3, ES10.1 y MD22** (03/12/2026, «Sí, actualízalos»): baseline del banco y huellas del motor nuevas;
  ES10.1 con la vida de 22 vueltas del medio en Barcelona; MD22 admite coches retirados (semilla 2222: fallo de MGU-K).
- **R50** (03/12/2026, «Bajar límites y nueva tarea»): en las remontadas, Barcelona al menos 0 adelantamientos (salen 0,
  antes 15) y Monza al menos 4 (salen 4, antes 7). Recalibrar el adelantamiento queda en MD30.
- **ES12.3** (03/12/2026, «A»): margen de 10 s (antes 5). Buscar por qué la previsión se desvía hasta 7 s según la
  estrategia queda en MD29.
